import asyncio
import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from apps.api.src.config import get_settings
from apps.api.src.database import Base, engine
from apps.api.src.middleware.request_id import RequestIdMiddleware
from apps.worker.main import run_worker

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("mosaic.api")
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    from sqlalchemy import text
    logger.info("Initializing database connection...")
    async with engine.begin() as conn:
        # SQLite local dev initializes via metadata; PostgreSQL production relies on Alembic migrations
        if conn.dialect.name == "sqlite":
            await conn.run_sync(Base.metadata.create_all)
        else:
            await conn.execute(text("SELECT 1"))
        # Check SQLite table columns and add missing columns safely (PostgreSQL uses Alembic)
        if conn.dialect.name == "sqlite":
            try:
                from sqlalchemy import text
                # spaces table
                res = await conn.execute(text("PRAGMA table_info(spaces)"))
                cols = {row[1] for row in res.fetchall()}
                if "custom_slug" not in cols:
                    await conn.execute(text("ALTER TABLE spaces ADD COLUMN custom_slug VARCHAR(100)"))
                if "entry_pin" not in cols:
                    await conn.execute(text("ALTER TABLE spaces ADD COLUMN entry_pin VARCHAR(16)"))
                if "event_type" not in cols:
                    await conn.execute(text("ALTER TABLE spaces ADD COLUMN event_type VARCHAR(50) DEFAULT 'gathering'"))
                if "sponsors" not in cols:
                    await conn.execute(text("ALTER TABLE spaces ADD COLUMN sponsors JSON DEFAULT '[]'"))
                if "space_type" not in cols:
                    await conn.execute(text("ALTER TABLE spaces ADD COLUMN space_type VARCHAR(30) DEFAULT 'personal'"))
                if "parent_space_id" not in cols:
                    await conn.execute(text("ALTER TABLE spaces ADD COLUMN parent_space_id VARCHAR(36)"))
                if "is_public" not in cols:
                    await conn.execute(text("ALTER TABLE spaces ADD COLUMN is_public BOOLEAN DEFAULT 0"))
                if "enabled_capabilities" not in cols:
                    await conn.execute(text("ALTER TABLE spaces ADD COLUMN enabled_capabilities JSON DEFAULT '[\"timeline\", \"chat\", \"gallery\", \"organize\", \"bills\"]'"))
                # users table
                res_u = await conn.execute(text("PRAGMA table_info(users)"))
                cols_u = {row[1] for row in res_u.fetchall()}
                if "username" not in cols_u:
                    await conn.execute(text("ALTER TABLE users ADD COLUMN username VARCHAR(40)"))
                if "bio" not in cols_u:
                    await conn.execute(text("ALTER TABLE users ADD COLUMN bio TEXT"))
                if "skills" not in cols_u:
                    await conn.execute(text("ALTER TABLE users ADD COLUMN skills JSON DEFAULT '[]'"))
                if "interests" not in cols_u:
                    await conn.execute(text("ALTER TABLE users ADD COLUMN interests JSON DEFAULT '[]'"))
                if "links" not in cols_u:
                    await conn.execute(text("ALTER TABLE users ADD COLUMN links JSON DEFAULT '[]'"))
                if "is_private" not in cols_u:
                    await conn.execute(text("ALTER TABLE users ADD COLUMN is_private BOOLEAN DEFAULT 0"))
                # memberships table
                res_m = await conn.execute(text("PRAGMA table_info(memberships)"))
                cols_m = {row[1] for row in res_m.fetchall()}
                if "role_tag" not in cols_m:
                    await conn.execute(text("ALTER TABLE memberships ADD COLUMN role_tag VARCHAR(50)"))
                # follows table and case-insensitive indexes
                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS follows (
                        follower_id VARCHAR(36) NOT NULL,
                        following_id VARCHAR(36) NOT NULL,
                        status VARCHAR(20) DEFAULT 'accepted' NOT NULL,
                        created_at TIMESTAMP NOT NULL,
                        PRIMARY KEY (follower_id, following_id),
                        FOREIGN KEY(follower_id) REFERENCES users (id) ON DELETE CASCADE,
                        FOREIGN KEY(following_id) REFERENCES users (id) ON DELETE CASCADE
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_follows_following_status ON follows (following_id, status)"))
                await conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username_lower ON users (lower(username))"))

                # channels & channel_messages tables
                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS channels (
                        id VARCHAR(36) PRIMARY KEY,
                        space_id VARCHAR(36) NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
                        name VARCHAR(100) NOT NULL,
                        type VARCHAR(30) DEFAULT 'chat' NOT NULL,
                        topic TEXT,
                        position INTEGER DEFAULT 0 NOT NULL,
                        is_private BOOLEAN DEFAULT 0 NOT NULL,
                        created_at TIMESTAMP NOT NULL
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_channels_space_id ON channels (space_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_channels_space_position ON channels (space_id, position)"))

                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS channel_messages (
                        id VARCHAR(36) PRIMARY KEY,
                        channel_id VARCHAR(36) NOT NULL REFERENCES channels (id) ON DELETE CASCADE,
                        sender_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        body TEXT NOT NULL,
                        media_asset_ids JSON DEFAULT '[]' NOT NULL,
                        reactions JSON DEFAULT '{}' NOT NULL,
                        reply_to_id VARCHAR(36) REFERENCES channel_messages (id) ON DELETE SET NULL,
                        created_at TIMESTAMP NOT NULL,
                        updated_at TIMESTAMP NOT NULL
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_channel_messages_channel_id ON channel_messages (channel_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_channel_messages_sender_id ON channel_messages (sender_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_channel_messages_channel_created ON channel_messages (channel_id, created_at)"))

                # posts, comments & post_interactions tables
                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS posts (
                        id VARCHAR(36) PRIMARY KEY,
                        author_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        type VARCHAR(20) DEFAULT 'post' NOT NULL,
                        visibility VARCHAR(20) DEFAULT 'public' NOT NULL,
                        target_space_id VARCHAR(36) REFERENCES spaces (id) ON DELETE SET NULL,
                        title VARCHAR(200),
                        body TEXT,
                        media_asset_ids JSON DEFAULT '[]' NOT NULL,
                        video_asset_id VARCHAR(36) REFERENCES assets (id) ON DELETE SET NULL,
                        thumbnail_asset_id VARCHAR(36) REFERENCES assets (id) ON DELETE SET NULL,
                        likes_count INTEGER DEFAULT 0 NOT NULL,
                        upvotes_count INTEGER DEFAULT 0 NOT NULL,
                        downvotes_count INTEGER DEFAULT 0 NOT NULL,
                        comments_count INTEGER DEFAULT 0 NOT NULL,
                        created_at TIMESTAMP NOT NULL
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_posts_author_id ON posts (author_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_posts_type ON posts (type)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_posts_visibility ON posts (visibility)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_posts_target_space_id ON posts (target_space_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_posts_created_at ON posts (created_at)"))

                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS comments (
                        id VARCHAR(36) PRIMARY KEY,
                        post_id VARCHAR(36) NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
                        author_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        parent_comment_id VARCHAR(36) REFERENCES comments (id) ON DELETE CASCADE,
                        body TEXT NOT NULL,
                        upvotes_count INTEGER DEFAULT 0 NOT NULL,
                        created_at TIMESTAMP NOT NULL
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_comments_post_id ON comments (post_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_comments_author_id ON comments (author_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_comments_parent_comment_id ON comments (parent_comment_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_comments_post_created ON comments (post_id, created_at)"))

                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS post_interactions (
                        user_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        post_id VARCHAR(36) NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
                        type VARCHAR(20) NOT NULL,
                        created_at TIMESTAMP NOT NULL,
                        PRIMARY KEY (user_id, post_id, type)
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_post_interactions_post_id ON post_interactions (post_id)"))

                # conversations, conversation_participants, conversation_messages
                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS conversations (
                        id VARCHAR(36) PRIMARY KEY,
                        type VARCHAR(20) DEFAULT 'direct' NOT NULL,
                        title VARCHAR(100),
                        created_by VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        last_message_at TIMESTAMP,
                        created_at TIMESTAMP NOT NULL
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conversations_last_message_at ON conversations (last_message_at)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conversations_created_at ON conversations (created_at)"))

                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS conversation_participants (
                        conversation_id VARCHAR(36) NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
                        user_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        role VARCHAR(20) DEFAULT 'member' NOT NULL,
                        last_read_message_id VARCHAR(36),
                        joined_at TIMESTAMP NOT NULL,
                        PRIMARY KEY (conversation_id, user_id)
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conversation_participants_user_id ON conversation_participants (user_id)"))

                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS conversation_messages (
                        id VARCHAR(36) PRIMARY KEY,
                        conversation_id VARCHAR(36) NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
                        sender_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        body TEXT NOT NULL,
                        media_asset_ids JSON DEFAULT '[]' NOT NULL,
                        shared_post_id VARCHAR(36) REFERENCES posts (id) ON DELETE SET NULL,
                        shared_event_id VARCHAR(36) REFERENCES spaces (id) ON DELETE SET NULL,
                        created_at TIMESTAMP NOT NULL
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conversation_messages_conversation_id ON conversation_messages (conversation_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conversation_messages_sender_id ON conversation_messages (sender_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conversation_messages_shared_post_id ON conversation_messages (shared_post_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conversation_messages_shared_event_id ON conversation_messages (shared_event_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conversation_messages_conv_created ON conversation_messages (conversation_id, created_at)"))

                res_cm = await conn.execute(text("PRAGMA table_info(conversation_messages)"))
                cols_cm = {row[1] for row in res_cm.fetchall()}
                if "snap_mode" not in cols_cm:
                    await conn.execute(text("ALTER TABLE conversation_messages ADD COLUMN snap_mode VARCHAR(20) DEFAULT 'none' NOT NULL"))
                if "snap_view_count" not in cols_cm:
                    await conn.execute(text("ALTER TABLE conversation_messages ADD COLUMN snap_view_count INTEGER DEFAULT 0 NOT NULL"))
                if "snap_viewed_at" not in cols_cm:
                    await conn.execute(text("ALTER TABLE conversation_messages ADD COLUMN snap_viewed_at TIMESTAMP"))

                # user_blocks & user_mutes
                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS user_blocks (
                        blocker_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        blocked_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        created_at TIMESTAMP NOT NULL,
                        PRIMARY KEY (blocker_id, blocked_id)
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_user_blocks_blocked_id ON user_blocks (blocked_id)"))

                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS user_mutes (
                        muter_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        muted_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        created_at TIMESTAMP NOT NULL,
                        PRIMARY KEY (muter_id, muted_id)
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_user_mutes_muted_id ON user_mutes (muted_id)"))

                # reports table
                await conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS reports (
                        id VARCHAR(36) PRIMARY KEY,
                        reporter_id VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                        target_type VARCHAR(30) NOT NULL,
                        target_id VARCHAR(36) NOT NULL,
                        reason VARCHAR(50) NOT NULL,
                        notes TEXT,
                        status VARCHAR(20) DEFAULT 'pending' NOT NULL,
                        created_at TIMESTAMP NOT NULL
                    )
                """))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_reports_reporter_id ON reports (reporter_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_reports_status ON reports (status)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_reports_target ON reports (target_type, target_id)"))
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_reports_created_at ON reports (created_at)"))
            except Exception as e:
                logger.warning(f"Column migration check note: {e}")
    logger.info("Database initialized.")

    # Start background worker task
    worker_task = asyncio.create_task(run_worker())

    yield

    logger.info("Shutting down API service...")
    worker_task.cancel()
    try:
        await worker_task
    except (asyncio.CancelledError, Exception) as exc:
        logger.debug(f"Worker task terminated: {exc}")

    await engine.dispose()



app = FastAPI(
    title="Mosaic API",
    description="Backend API service for Mosaic temporary digital spaces",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# Request ID & Error formatting middleware
app.add_middleware(RequestIdMiddleware)

from apps.api.src.middleware.security import SecurityHeadersMiddleware, RateLimiterMiddleware

# Security Headers & Rate Limiting
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimiterMiddleware, max_requests=60, window_seconds=60)

# CORS configuration
import os as _os
_render_origin = _os.environ.get("RENDER_EXTERNAL_URL", "").strip().rstrip("/")
origins = list(dict.fromkeys(
    [o.strip().rstrip("/") for o in settings.APP_ORIGIN.split(",") if o.strip()]
    + ([_render_origin] if _render_origin else [])
    + ["http://localhost:3000", "http://127.0.0.1:3000"]
))

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"^https:\/\/.*\.(vercel\.app|onrender\.com)$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-Id"],
)


from starlette.exceptions import HTTPException as StarletteHTTPException
from apps.api.src.routers.health import router as health_router
from apps.api.src.routers.auth import router as auth_router, get_me
from apps.api.src.routers.spaces import router as spaces_router
from apps.api.src.routers.invites import router as invites_router
from apps.api.src.routers.activity import router as activity_router
from apps.api.src.routers.realtime import router as realtime_router
from apps.api.src.routers.artifacts import router as artifacts_router
from apps.api.src.routers.uploads import router as uploads_router
from apps.api.src.routers.transfers import router as transfers_router
from apps.api.src.routers.storage import router as storage_router
from apps.api.src.routers.notifications import router as notifications_router
from apps.api.src.routers.devices import router as devices_router
from apps.api.src.routers.events import router as events_router
from apps.api.src.routers.public_events import router as public_events_router
from apps.api.src.routers.ticketing import router as ticketing_router
from apps.api.src.routers.intelligence import router as intelligence_router
from apps.api.src.routers.games import router as games_router
from apps.api.src.routers.orchestra import router as orchestra_router
from apps.api.src.routers.gamemesh import router as gamemesh_router
from apps.api.src.routers.creator import router as creator_router
from apps.api.src.routers.users import router as users_router
from apps.api.src.routers.channels import router as channels_router
from apps.api.src.routers.posts import router as posts_router
from apps.api.src.routers.conversations import router as conversations_router
from apps.api.src.routers.discover import router as discover_router
from apps.api.src.routers.reports import router as reports_router
from apps.api.src.routers.wedding import router as wedding_router
from apps.api.src.routers.social import router as social_router
from apps.api.src.schemas.auth import MeResponse



# Exception Handlers ensuring standardized error envelope
@app.exception_handler(StarletteHTTPException)
async def starlette_http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    request_id = getattr(request.state, "request_id", None)
    if isinstance(exc.detail, dict):
        err_code = exc.detail.get("code", f"http_{exc.status_code}")
        err_msg = exc.detail.get("message", "Request error.")
        err_details = exc.detail.get("details", exc.detail)
    else:
        err_code = f"http_{exc.status_code}"
        err_msg = str(exc.detail)
        err_details = None

    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": err_code,
                "message": err_msg,
                "details": err_details,
                "request_id": request_id,
            }
        },
        headers={"X-Request-Id": request_id} if request_id else {},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    request_id = getattr(request.state, "request_id", None)
    if isinstance(exc.detail, dict):
        err_code = exc.detail.get("code", f"http_{exc.status_code}")
        err_msg = exc.detail.get("message", "Request error.")
        err_details = exc.detail.get("details", exc.detail)
    else:
        err_code = f"http_{exc.status_code}"
        err_msg = str(exc.detail)
        err_details = None

    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": err_code,
                "message": err_msg,
                "details": err_details,
                "request_id": request_id,
            }
        },
        headers={"X-Request-Id": request_id} if request_id else {},
    )


from fastapi.encoders import jsonable_encoder

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    request_id = getattr(request.state, "request_id", None)
    return JSONResponse(
        status_code=getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422),
        content={
            "error": {
                "code": "validation_error",
                "message": "Invalid request payload.",
                "details": jsonable_encoder(exc.errors()),
                "request_id": request_id,
            }
        },
        headers={"X-Request-Id": request_id} if request_id else {},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    request_id = getattr(request.state, "request_id", None)
    logger.exception("Unhandled exception on %s %s (request_id=%s)", request.method, request.url.path, request_id)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": {
                "code": "internal_server_error",
                "message": "An unexpected internal error occurred.",
                "details": None,
                "request_id": request_id,
            }
        },
        headers={"X-Request-Id": request_id} if request_id else {},
    )



# Mount routers under /api/v1
api_v1_prefix = settings.API_V1_PREFIX
app.include_router(health_router, prefix=api_v1_prefix)
app.include_router(auth_router, prefix=api_v1_prefix)
app.include_router(spaces_router, prefix=api_v1_prefix)
app.include_router(invites_router, prefix=api_v1_prefix)
app.include_router(activity_router, prefix=api_v1_prefix)
app.include_router(realtime_router, prefix=api_v1_prefix)
app.include_router(artifacts_router, prefix=api_v1_prefix)
app.include_router(uploads_router, prefix=api_v1_prefix)
app.include_router(transfers_router, prefix=api_v1_prefix)
app.include_router(storage_router, prefix=api_v1_prefix)
app.include_router(notifications_router, prefix=api_v1_prefix)
app.include_router(devices_router, prefix=api_v1_prefix)
app.include_router(events_router, prefix=api_v1_prefix)
app.include_router(public_events_router, prefix=api_v1_prefix)
app.include_router(ticketing_router, prefix=api_v1_prefix)
app.include_router(intelligence_router, prefix=api_v1_prefix)
app.include_router(games_router, prefix=api_v1_prefix)
app.include_router(orchestra_router, prefix=api_v1_prefix)
app.include_router(gamemesh_router, prefix=api_v1_prefix)
app.include_router(creator_router, prefix=api_v1_prefix)
app.include_router(users_router, prefix=api_v1_prefix)
app.include_router(channels_router, prefix=api_v1_prefix)
app.include_router(posts_router, prefix=api_v1_prefix)
app.include_router(conversations_router, prefix=api_v1_prefix)
app.include_router(discover_router, prefix=api_v1_prefix)
app.include_router(reports_router, prefix=api_v1_prefix)
app.include_router(wedding_router, prefix=api_v1_prefix)
app.include_router(social_router, prefix=api_v1_prefix)
app.add_api_route(f"{api_v1_prefix}/me", get_me, methods=["GET"], response_model=MeResponse, tags=["Auth"])




@app.get("/")
async def root() -> dict:
    return {
        "name": "Mosaic API",
        "version": "0.1.0",
        "docs": "/docs",
        "api_v1": api_v1_prefix,
    }
