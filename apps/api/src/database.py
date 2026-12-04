import os
import urllib.parse
from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from apps.api.src.config import get_settings

settings = get_settings()


def normalize_async_database_url(url: str) -> str:
    """Normalize PostgreSQL URLs for asyncpg + PgBouncer (Neon) compatibility."""
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://"):]
    elif url.startswith("postgresql+psycopg2://"):
        url = "postgresql+asyncpg://" + url[len("postgresql+psycopg2://"):]
    elif url.startswith("postgres+asyncpg://"):
        url = "postgresql+asyncpg://" + url[len("postgres+asyncpg://"):]

    if "asyncpg" in url:
        parsed = urllib.parse.urlsplit(url)
        query = urllib.parse.parse_qs(parsed.query, keep_blank_values=True)
        # asyncpg expects `ssl=require` instead of libpq's `sslmode` / `channel_binding`
        if "sslmode" in query:
            sslmode_val = query.pop("sslmode")[0]
            if sslmode_val and "ssl" not in query:
                query["ssl"] = [sslmode_val]
        query.pop("channel_binding", None)
        new_query = urllib.parse.urlencode(query, doseq=True)
        url = urllib.parse.urlunsplit(
            (parsed.scheme, parsed.netloc, parsed.path, new_query, parsed.fragment)
        )
    return url


# Fallback to local SQLite async DB if PostgreSQL is not reachable in local dev
database_url = settings.DATABASE_URL
if os.environ.get("USE_SQLITE", "false").lower() == "true":
    database_url = "sqlite+aiosqlite:///./mosaic_dev.db"
else:
    database_url = normalize_async_database_url(database_url)

engine_kwargs: dict = {
    "echo": (settings.LOG_LEVEL.upper() == "DEBUG"),
    "future": True,
}

if "sqlite" not in database_url:
    engine_kwargs.update({
        "pool_size": 10,
        "max_overflow": 10,
        "pool_recycle": 300,
        "pool_pre_ping": True,
        # Required for PgBouncer / Neon pooler compatibility with asyncpg
        "connect_args": {
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
            "timeout": 15,
        },
    })

engine = create_async_engine(
    database_url,
    **engine_kwargs,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)
async_session_factory = AsyncSessionLocal



class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
