import asyncio
import os
import sys
from logging.config import fileConfig
from sqlalchemy import pool, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config
from alembic import context

# Add repository root to path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../../..")))

from apps.api.src.config import get_settings
from apps.api.src.database import Base, normalize_async_database_url
from apps.api.src.models import *

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

settings = get_settings()
db_url = settings.DATABASE_URL
if os.environ.get("USE_SQLITE", "false").lower() == "true":
    db_url = "sqlite+aiosqlite:///./mosaic_dev.db"
else:
    db_url = normalize_async_database_url(db_url)

config.set_main_option("sqlalchemy.url", db_url)


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)

    with context.begin_transaction():
        context.run_migrations()


def _ensure_postgres_alembic_version_column(connection: Connection) -> None:
    # Several migration revision IDs (0010, 0016-0018) exceed Alembic's default VARCHAR(32) limit.
    if connection.dialect.name == "postgresql":
        connection.execute(
            text(
                "CREATE TABLE IF NOT EXISTS alembic_version ("
                "version_num VARCHAR(128) NOT NULL, "
                "CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num))"
            )
        )
        connection.execute(
            text("ALTER TABLE alembic_version ALTER COLUMN version_num TYPE VARCHAR(128)")
        )


async def run_async_migrations() -> None:
    configuration = config.get_section(config.config_ini_section, {})
    configuration["sqlalchemy.url"] = db_url

    engine_args: dict = {"prefix": "sqlalchemy.", "poolclass": pool.NullPool}
    if "sqlite" not in db_url:
        # Disable asyncpg & SQLAlchemy prepared statement caches for PgBouncer / Neon pooler
        engine_args["connect_args"] = {
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
        }

    connectable = async_engine_from_config(configuration, **engine_args)

    # Run alembic_version DDL in its own committed transaction before opening the migration connection
    async with connectable.begin() as ddl_conn:
        await ddl_conn.run_sync(_ensure_postgres_alembic_version_column)

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
