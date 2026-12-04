import os
import sys

# On Windows in sandboxed environments, socket.socketpair() hangs trying to connect to 127.0.0.1.
# Patch ProactorEventLoop self-pipe using an OS pipe and Overlapped completion posting.
if os.name == "nt":
    try:
        import _overlapped
        from asyncio.proactor_events import BaseProactorEventLoop

        class _PipeSocket:
            def __init__(self, fd):
                self.fd = fd
            def fileno(self):
                return self.fd
            def setblocking(self, b):
                pass
            def send(self, data):
                return os.write(self.fd, data)
            def recv(self, n):
                return os.read(self.fd, n)
            def close(self):
                try:
                    os.close(self.fd)
                except OSError:
                    pass

        def _dummy_make_self_pipe(self):
            r, w = os.pipe()
            self._ssock = _PipeSocket(r)
            self._csock = _PipeSocket(w)
            self._internal_fds += 1

        def _dummy_write_to_self(self):
            if hasattr(self, "_proactor") and hasattr(self._proactor, "_iocp"):
                try:
                    ov = _overlapped.Overlapped()
                    _overlapped.PostQueuedCompletionStatus(self._proactor._iocp, 0, 0, ov.address)
                except OSError:
                    pass

        BaseProactorEventLoop._make_self_pipe = _dummy_make_self_pipe
        BaseProactorEventLoop._close_self_pipe = lambda self: None
        BaseProactorEventLoop._loop_self_reading = lambda self, f=None: None
        BaseProactorEventLoop._write_to_self = _dummy_write_to_self
    except Exception:
        pass

import pytest
from typing import AsyncGenerator
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Set test environment
os.environ["ENVIRONMENT"] = "test"
os.environ["USE_SQLITE"] = "true"

from apps.api.src.database import Base, get_db
from apps.api.src.main import app

from sqlalchemy.pool import StaticPool

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

test_engine = create_async_engine(
    TEST_DATABASE_URL,
    echo=False,
    poolclass=StaticPool,
    connect_args={"check_same_thread": False},
)
TestSessionLocal = async_sessionmaker(
    bind=test_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


@pytest.fixture(scope="session")
def anyio_backend():
    return "asyncio"


from apps.api.src.middleware.security import RateLimiterMiddleware


@pytest.fixture(autouse=True)
async def init_test_db():
    RateLimiterMiddleware.reset_all()
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    try:
        async with test_engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)
    except Exception:
        pass


async def override_get_db() -> AsyncGenerator[AsyncSession, None]:
    async with TestSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


import apps.api.src.database as db_module
db_module.AsyncSessionLocal = TestSessionLocal

app.dependency_overrides[get_db] = override_get_db


@pytest.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
