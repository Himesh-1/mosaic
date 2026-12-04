import os
import tempfile
import pytest
from httpx import AsyncClient
from sqlalchemy import create_engine
from alembic.config import Config
from alembic import command
from alembic.migration import MigrationContext
from alembic.autogenerate import compare_metadata

from apps.api.src.config import get_settings
from apps.api.src.database import Base, normalize_async_database_url
from apps.api.src.middleware.security import RateLimiterMiddleware
import apps.api.src.models  # noqa: F401


def test_alembic_migrations_match_orm_metadata():
    """Ensure Alembic migrations 0001..head produce the exact schema expected by SQLAlchemy models."""
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    os.remove(path)

    prev_use_sqlite = os.environ.get("USE_SQLITE")
    prev_db_url = os.environ.get("DATABASE_URL")
    try:
        os.environ["USE_SQLITE"] = "false"
        os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///" + path.replace("\\", "/")
        get_settings.cache_clear()

        cfg = Config("apps/api/alembic.ini")
        command.upgrade(cfg, "head")

        engine = create_engine("sqlite:///" + path.replace("\\", "/"))
        try:
            with engine.connect() as conn:
                mc = MigrationContext.configure(conn)
                diffs = compare_metadata(mc, Base.metadata)
                assert diffs == [], f"Schema drift detected between Alembic head and ORM models: {diffs}"
        finally:
            engine.dispose()

        # Verify downgrade & re-upgrade across 0020..0022 works cleanly
        command.downgrade(cfg, "0019_wedding_memories_expansion")
        command.upgrade(cfg, "head")
    finally:
        if prev_use_sqlite is None:
            os.environ.pop("USE_SQLITE", None)
        else:
            os.environ["USE_SQLITE"] = prev_use_sqlite
        if prev_db_url is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = prev_db_url
        get_settings.cache_clear()
        if os.path.exists(path):
            os.remove(path)


def test_normalize_async_database_url():
    assert normalize_async_database_url(
        "postgres://user:pass@ep-cool.neon.tech/neondb?sslmode=require&channel_binding=require"
    ) == "postgresql+asyncpg://user:pass@ep-cool.neon.tech/neondb?ssl=require"

    assert normalize_async_database_url(
        "postgresql://user:pass@localhost:5432/mosaic"
    ) == "postgresql+asyncpg://user:pass@localhost:5432/mosaic"

    assert normalize_async_database_url(
        "postgresql+psycopg2://user:pass@localhost:5432/mosaic?sslmode=verify-full"
    ) == "postgresql+asyncpg://user:pass@localhost:5432/mosaic?ssl=verify-full"


@pytest.mark.asyncio
async def test_space_summary_and_event_recap_with_ready_assets(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "summary_host@example.com", "password": "password1234", "display_name": "Summary Host"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Summit Summary Test", "template": "event"},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # Sign & complete upload (without author_name to also test async user lookup)
    sign_resp = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/sign",
        json={"original_name": "banner.png", "mime_type": "image/png", "size_bytes": 1234},
    )
    assert sign_resp.status_code == 200
    asset_id = sign_resp.json()["asset_id"]

    comp_resp = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/{asset_id}/complete",
        json={},
    )
    assert comp_resp.status_code == 200

    # Summary endpoint must compute presigned URLs instead of crashing on Asset.thumbnail_url
    summary_resp = await client.get(f"/api/v1/spaces/{space_id}/summary")
    assert summary_resp.status_code == 200
    summary = summary_resp.json()
    assert summary["asset_count"] == 1
    assert len(summary["media_previews"]) == 1
    assert summary["media_previews"][0]["download_url"]
    assert summary["media_previews"][0]["thumbnail_url"]

    # Event recap endpoint must also succeed cleanly
    recap_resp = await client.get(f"/api/v1/spaces/{space_id}/event/recap")
    assert recap_resp.status_code == 200
    recap = recap_resp.json()
    assert recap["total_media_count"] == 1
    assert len(recap["media_previews"]) == 1
    assert recap["media_previews"][0]["download_url"]


@pytest.mark.asyncio
async def test_deleting_wedding_function_preserves_linked_assets(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "wedding_host@example.com", "password": "password1234", "display_name": "Wedding Host"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Royal Wedding", "template": "wedding"},
    )
    space_id = space_resp.json()["id"]

    fn_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/functions",
        json={"name": "Sangeet Night", "slug": "sangeet"},
    )
    assert fn_resp.status_code == 200
    fn_id = fn_resp.json()["id"]

    sign_resp = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/sign",
        json={
            "original_name": "dance.jpg",
            "mime_type": "image/jpeg",
            "size_bytes": 4096,
            "function_id": fn_id,
        },
    )
    assert sign_resp.status_code == 200
    asset_id = sign_resp.json()["asset_id"]
    await client.post(f"/api/v1/spaces/{space_id}/uploads/{asset_id}/complete", json={})

    # Delete the ceremony function
    del_resp = await client.delete(f"/api/v1/spaces/{space_id}/wedding/functions/{fn_id}")
    assert del_resp.status_code == 200

    # Photo must still be preserved in the gallery with function_id cleared
    assets_resp = await client.get(f"/api/v1/spaces/{space_id}/assets")
    assert assets_resp.status_code == 200
    assets = assets_resp.json()["assets"]
    assert len(assets) == 1
    assert assets[0]["id"] == asset_id
    assert assets[0]["function_id"] is None


@pytest.mark.asyncio
async def test_guest_invite_join_returns_session_token_and_bearer_space_endpoints(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "space_creator@example.com", "password": "password1234", "display_name": "Creator"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Campfire Circle", "template": "trip", "entry_pin": "CAMP99"},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    inv_resp = await client.post(f"/api/v1/spaces/{space_id}/invites", json={"mode": "link"})
    token = inv_resp.json()["token"]

    await client.post("/api/v1/auth/logout")
    client.cookies.clear()

    join_resp = await client.post(
        f"/api/v1/invites/{token}/join",
        json={"display_name": "Guest Sam", "role_tag": "Camper"},
    )
    assert join_resp.status_code == 200
    joined = join_resp.json()
    assert joined["id"] == space_id
    assert joined["entry_pin"] == "CAMP99"
    assert joined["session_token"]

    # Simulate browser blocking third-party cookies: clear cookies and use Bearer auth
    client.cookies.clear()
    headers = {"Authorization": f"Bearer {joined['session_token']}"}
    for ep in [
        f"/api/v1/spaces/{space_id}",
        f"/api/v1/spaces/{space_id}/members",
        f"/api/v1/spaces/{space_id}/artifacts",
        f"/api/v1/spaces/{space_id}/activity",
        f"/api/v1/spaces/{space_id}/assets",
    ]:
        r = await client.get(ep, headers=headers)
        assert r.status_code == 200, f"Endpoint {ep} failed with {r.status_code}: {r.text}"


@pytest.mark.asyncio
async def test_rate_limiter_separates_proxied_client_ips(client: AsyncClient):
    RateLimiterMiddleware.reset_all()
    # Lower threshold temporarily on middleware instance to test cleanly
    for inst in RateLimiterMiddleware._instances:
        orig_max = inst.max_requests
        inst.max_requests = 2
    try:
        for _ in range(2):
            r = await client.post(
                "/api/v1/auth/login",
                json={"email": "nobody@example.com", "password": "wrong"},
                headers={"X-Forwarded-For": "203.0.113.10, 10.0.0.1"},
            )
            assert r.status_code == 401

        # 3rd request from first IP is rate limited
        r3 = await client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "wrong"},
            headers={"X-Forwarded-For": "203.0.113.10, 10.0.0.1"},
        )
        assert r3.status_code == 429

        # Different client IP behind same proxy is NOT blocked
        r_other = await client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "wrong"},
            headers={"X-Forwarded-For": "203.0.113.20, 10.0.0.1"},
        )
        assert r_other.status_code == 401
    finally:
        for inst in RateLimiterMiddleware._instances:
            inst.max_requests = orig_max
        RateLimiterMiddleware.reset_all()


@pytest.mark.asyncio
async def test_storage_upload_blocks_path_traversal(client: AsyncClient):
    r = await client.put("/api/v1/storage/upload/spaces/%2e%2e/%2e%2e/etc/passwd", content=b"evil")
    assert r.status_code == 400


def test_websocket_unauthorized_disconnect_does_not_leak_connections():
    from starlette.testclient import TestClient
    from apps.api.src.main import app
    from apps.api.src.services.activity import connection_manager

    before_count = len(connection_manager._active_sockets)
    with TestClient(app) as sync_client:
        with sync_client.websocket_connect("/api/v1/realtime?token=invalid-token-123") as ws:
            msg = ws.receive_json()
            assert msg["type"] == "error"
            assert msg["code"] == "unauthorized"
    assert len(connection_manager._active_sockets) == before_count


def test_alembic_handles_percent_encoded_database_url():
    """Ensure percent-encoded passwords in DATABASE_URL do not break alembic/env.py ConfigParser."""
    from urllib.parse import quote
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    os.remove(path)

    prev_use_sqlite = os.environ.get("USE_SQLITE")
    prev_db_url = os.environ.get("DATABASE_URL")
    try:
        # Include %20 in query string (valid SQLite URI parameter style or encoded path) to exercise % escaping
        encoded_path = path.replace("\\", "/")
        os.environ["USE_SQLITE"] = "false"
        os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{encoded_path}?check_same_thread=false&x={quote('a@b')}"
        get_settings.cache_clear()

        cfg = Config("apps/api/alembic.ini")
        command.upgrade(cfg, "head")
    finally:
        if prev_use_sqlite is None:
            os.environ.pop("USE_SQLITE", None)
        else:
            os.environ["USE_SQLITE"] = prev_use_sqlite
        if prev_db_url is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = prev_db_url
        get_settings.cache_clear()
        if os.path.exists(path):
            os.remove(path)


@pytest.mark.asyncio
async def test_stale_cookie_falls_back_to_valid_bearer_token(client: AsyncClient):
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "bearer_fallback@example.com", "password": "password1234", "display_name": "Bearer User"},
    )
    assert reg.status_code == 201
    token = reg.json()["session"]["token"]

    # Overwrite cookie with an invalid/revoked session token while sending valid Bearer header
    client.cookies.set("mosaic_session", "revoked-stale-cookie-value")
    me_resp = await client.get("/api/v1/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["user"]["email"] == "bearer_fallback@example.com"


def test_websocket_stale_cookie_and_malformed_messages():
    from starlette.testclient import TestClient
    from apps.api.src.main import app

    with TestClient(app) as sync_client:
        reg = sync_client.post(
            "/api/v1/auth/register",
            json={"email": "ws_fallback@example.com", "password": "password1234", "display_name": "WS Fallback"},
        )
        assert reg.status_code == 201
        token = reg.json()["session"]["token"]
        space = sync_client.post("/api/v1/spaces", json={"title": "WS Resilience Space"})
        assert space.status_code == 201
        space_id = space.json()["id"]

        # Set stale cookie in client jar while passing valid ?token=
        sync_client.cookies.set("mosaic_session", "stale-cookie-token")
        with sync_client.websocket_connect(f"/api/v1/realtime?token={token}") as ws:
            welcome = ws.receive_json()
            assert welcome["type"] == "welcome"

            # Send non-dict JSON payloads (must not crash socket)
            ws.send_text("null")
            ws.send_text("[1, 2, 3]")

            # Send subscribe with non-numeric after_sequence (must coerce cleanly, not crash)
            ws.send_json({"type": "subscribe", "space_id": space_id, "after_sequence": "not-an-int"})
            sub_ack = ws.receive_json()
            assert sub_ack["type"] == "subscribed"
            assert sub_ack["space_id"] == space_id


@pytest.mark.asyncio
async def test_delete_post_and_delete_space_no_missing_greenlet(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "deleter@example.com", "password": "password1234", "display_name": "Deleter"},
    )
    post_resp = await client.post(
        "/api/v1/posts",
        json={"type": "post", "visibility": "public", "title": "Delete Me", "body": "Testing delete cascade"},
    )
    assert post_resp.status_code == 201
    post_id = post_resp.json()["id"]

    # Add a comment and interaction before deleting
    c_resp = await client.post(f"/api/v1/posts/{post_id}/comments", json={"body": "Nice post"})
    assert c_resp.status_code == 201
    i_resp = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "like"})
    assert i_resp.status_code == 200

    del_post = await client.delete(f"/api/v1/posts/{post_id}")
    assert del_post.status_code == 200

    # Create parent space and child team space, then delete parent space
    parent_resp = await client.post("/api/v1/spaces", json={"title": "Parent Event"})
    assert parent_resp.status_code == 201
    parent_id = parent_resp.json()["id"]

    child_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Child Team", "space_type": "team", "parent_space_id": parent_id},
    )
    assert child_resp.status_code == 201
    child_id = child_resp.json()["id"]

    del_space = await client.delete(f"/api/v1/spaces/{parent_id}")
    assert del_space.status_code == 204

    child_check = await client.get(f"/api/v1/spaces/{child_id}")
    assert child_check.status_code == 200
    assert child_check.json()["parent_space_id"] is None


@pytest.mark.asyncio
async def test_upload_sanitizes_filename_and_validates_function_id(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "uploader_edge@example.com", "password": "password1234", "display_name": "Uploader Edge"},
    )
    space_resp = await client.post("/api/v1/spaces", json={"title": "Upload Edge Space", "template": "wedding"})
    space_id = space_resp.json()["id"]

    # Invalid function_id must return 404, not 500 FK violation
    bad_fn = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/sign",
        json={"original_name": "pic.jpg", "mime_type": "image/jpeg", "size_bytes": 100, "function_id": "missing-fn"},
    )
    assert bad_fn.status_code == 404

    # Double dots & path separators in original_name must sanitize cleanly and allow local upload
    sign_resp = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/sign",
        json={"original_name": "my..photo/sub\\pic.png", "mime_type": "image/png", "size_bytes": 12, "function_id": ""},
    )
    assert sign_resp.status_code == 200
    upload_url = sign_resp.json()["upload_url"]
    asset_id = sign_resp.json()["asset_id"]
    assert ".." not in upload_url

    # Extract relative path for test client PUT
    path_idx = upload_url.index("/api/v1/storage/upload/")
    put_resp = await client.put(upload_url[path_idx:], content=b"pngbyteshere")
    assert put_resp.status_code == 200

    comp_resp = await client.post(f"/api/v1/spaces/{space_id}/uploads/{asset_id}/complete", json={})
    assert comp_resp.status_code == 200
    assert comp_resp.json()["function_id"] is None


@pytest.mark.asyncio
async def test_mentions_and_update_space_and_wedding_wish_fk_safety(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "fk_safety@example.com", "password": "password1234", "display_name": "FK Safety"},
    )
    s1 = await client.post(
        "/api/v1/spaces",
        json={"title": "Space One", "custom_slug": "slug-one", "entry_pin": "PIN111", "template": "wedding"},
    )
    assert s1.status_code == 201
    s1_id = s1.json()["id"]

    s2 = await client.post(
        "/api/v1/spaces",
        json={"title": "Space Two", "custom_slug": "slug-two", "entry_pin": "PIN222"},
    )
    assert s2.status_code == 201
    s2_id = s2.json()["id"]

    # Updating s2 to duplicate s1's custom_slug or entry_pin returns 400 instead of 500 IntegrityError
    dup_slug = await client.patch(f"/api/v1/spaces/{s2_id}", json={"custom_slug": "slug-one"})
    assert dup_slug.status_code == 400
    dup_pin = await client.patch(f"/api/v1/spaces/{s2_id}", json={"entry_pin": "PIN111"})
    assert dup_pin.status_code == 400

    # Message with nonexistent mention user ID must not crash with FK 500
    msg_resp = await client.post(
        f"/api/v1/spaces/{s1_id}/messages",
        json={"text": "Hello @ghost", "mentions": ["nonexistent-user-id"]},
    )
    assert msg_resp.status_code == 201

    # Wedding wish with empty strings normalizes to None, invalid FK returns 404
    wish_ok = await client.post(
        f"/api/v1/spaces/{s1_id}/wedding/guestbook",
        json={"author_name": "Auntie", "message": "Blessings!", "function_id": "", "media_asset_id": ""},
    )
    assert wish_ok.status_code == 200
    assert wish_ok.json()["function_id"] is None

    wish_bad = await client.post(
        f"/api/v1/spaces/{s1_id}/wedding/guestbook",
        json={"author_name": "Auntie", "message": "Blessings!", "function_id": "nonexistent-fn"},
    )
    assert wish_bad.status_code == 404


def test_unhandled_exception_returns_json_with_cors_headers():
    from starlette.testclient import TestClient
    from apps.api.src.main import app

    route_path = "/api/v1/_test_unhandled_boom"
    if not any(getattr(r, "path", None) == route_path for r in app.routes):
        @app.get(route_path)
        async def _boom():
            raise RuntimeError("simulated crash")

    with TestClient(app, raise_server_exceptions=False) as sync_client:
        r = sync_client.get(route_path, headers={"Origin": "https://preview.vercel.app"})
        assert r.status_code == 500
        assert r.headers.get("access-control-allow-origin") == "https://preview.vercel.app"
        body = r.json()
        assert body["error"]["code"] == "internal_server_error"
        assert "X-Request-Id" in r.headers


def test_storage_url_no_double_slash_and_cleanup_dir():
    from pathlib import Path
    from apps.api.src.services.storage import StorageService, settings as storage_settings
    from apps.worker.tasks.cleanup import LOCAL_STORAGE_DIR

    orig_origin = storage_settings.API_ORIGIN
    try:
        storage_settings.API_ORIGIN = "https://api.example.com/"
        svc = StorageService()
        svc._s3_available_cache = False
        svc._s3_checked_at = 1e18
        up = svc.generate_presigned_upload_url("spaces/1/a.png", "image/png")
        dl = svc.generate_presigned_download_url("spaces/1/a.png", 'my"pic.png')
        assert "//api/v1/" not in up["upload_url"]
        assert "//api/v1/" not in dl
    finally:
        storage_settings.API_ORIGIN = orig_origin

    repo_root = Path(__file__).resolve().parents[3]
    assert LOCAL_STORAGE_DIR == repo_root / ".storage"


