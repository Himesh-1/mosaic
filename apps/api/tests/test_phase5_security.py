import pytest
import uuid
from datetime import datetime, timezone, timedelta
from httpx import AsyncClient, ASGITransport
from apps.api.src.main import app
from sqlalchemy import select
import apps.api.src.database as db_module
from apps.api.src.models.membership import Membership
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.user import User
from apps.worker.tasks.cleanup import (
    cleanup_expired_invites,
    cleanup_expired_sessions,
    cleanup_expired_spaces,
    cleanup_orphaned_storage,
)


@pytest.mark.asyncio
async def test_device_registration_and_lifecycle(client: AsyncClient):
    # 1. Register user
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "device_user@example.com", "password": "password1234", "display_name": "Device User"},
    )
    assert reg_resp.status_code == 201

    # 2. Register Device
    device_id = str(uuid.uuid4())
    dev_resp = await client.post(
        "/api/v1/devices",
        json={
            "device_id": device_id,
            "device_label": "Work Laptop - Chrome",
            "client_type": "browser",
            "app_version": "1.0.0",
        },
    )
    assert dev_resp.status_code == 200
    dev_data = dev_resp.json()
    assert dev_data["id"] == device_id
    assert dev_data["device_label"] == "Work Laptop - Chrome"
    assert dev_data["status"] == "active"

    # 3. List Devices
    list_resp = await client.get("/api/v1/devices")
    assert list_resp.status_code == 200
    devices = list_resp.json()["devices"]
    assert any(d["id"] == device_id for d in devices)

    # 4. Update Device Label
    update_resp = await client.patch(
        f"/api/v1/devices/{device_id}",
        json={"device_label": "Home Office PC"},
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["device_label"] == "Home Office PC"

    # 5. Revoke Device (revokes all sessions on this device)
    revoke_resp = await client.delete(f"/api/v1/devices/{device_id}")
    assert revoke_resp.status_code == 204

    # 6. Current session was revoked with the device, so subsequent requests get 401
    unauth_resp = await client.get("/api/v1/devices")
    assert unauth_resp.status_code == 401

    # 7. Log back in (new session) and verify device is listed as revoked
    login_resp = await client.post(
        "/api/v1/auth/login",
        json={"email": "device_user@example.com", "password": "password1234"},
    )
    assert login_resp.status_code == 200
    list_after_login = await client.get("/api/v1/devices")
    target_device = next(d for d in list_after_login.json()["devices"] if d["id"] == device_id)
    assert target_device["status"] == "revoked"
    assert target_device["revoked_at"] is not None


@pytest.mark.asyncio
async def test_session_listing_and_revocation(client: AsyncClient):
    # 1. Register user
    await client.post(
        "/api/v1/auth/register",
        json={"email": "session_user@example.com", "password": "password1234", "display_name": "Session User"},
    )

    # 2. List sessions (should have current session)
    sessions_resp = await client.get("/api/v1/auth/sessions")
    assert sessions_resp.status_code == 200
    sessions_data = sessions_resp.json()
    assert sessions_data["total_count"] >= 1
    curr_sess = next((s for s in sessions_data["sessions"] if s["is_current"]), None)
    assert curr_sess is not None

    # 3. Revoke current session
    revoke_resp = await client.delete(f"/api/v1/auth/sessions/{curr_sess['id']}")
    assert revoke_resp.status_code == 204

    # 4. Subsequent requests using revoked session must be rejected with 401
    me_resp = await client.get("/api/v1/auth/me")
    assert me_resp.status_code == 401


@pytest.mark.asyncio
async def test_invite_listing_and_revocation(client: AsyncClient):
    # 1. Register host and create space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "invite_host@example.com", "password": "password1234", "display_name": "Invite Host"},
    )
    space_resp = await client.post("/api/v1/spaces", json={"title": "Invite Test Space"})
    space_id = space_resp.json()["id"]

    # 2. Host creates invite
    inv_create = await client.post(
        f"/api/v1/spaces/{space_id}/invites",
        json={"mode": "link", "role_on_join": "member", "max_uses": 5},
    )
    assert inv_create.status_code == 201
    invite_id = inv_create.json()["id"]
    invite_token = inv_create.json()["token"]

    # 3. Host lists invites
    list_inv = await client.get(f"/api/v1/spaces/{space_id}/invites")
    assert list_inv.status_code == 200
    invites = list_inv.json()["invites"]
    assert any(inv["id"] == invite_id for inv in invites)

    # 4. Host revokes invite
    rev_resp = await client.delete(f"/api/v1/spaces/{space_id}/invites/{invite_id}")
    assert rev_resp.status_code == 204

    # 5. Attempt to preview revoked invite
    preview_resp = await client.post(f"/api/v1/invites/{invite_token}/preview")
    assert preview_resp.status_code == 200
    assert preview_resp.json()["is_valid"] is False
    assert preview_resp.json()["status_reason"] == "revoked"

    # 6. Attempt to join using revoked invite
    join_resp = await client.post(
        f"/api/v1/invites/{invite_token}/join",
        json={"display_name": "Late Joiner"},
    )
    assert join_resp.status_code == 400


@pytest.mark.asyncio
async def test_single_use_invite_limit(client: AsyncClient):
    # 1. Register host and create space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "single_host@example.com", "password": "password1234", "display_name": "Single Host"},
    )
    space_resp = await client.post("/api/v1/spaces", json={"title": "Single-Use Space"})
    space_id = space_resp.json()["id"]

    # 2. Create single-use invite (max_uses=1)
    inv_create = await client.post(
        f"/api/v1/spaces/{space_id}/invites",
        json={"mode": "link", "role_on_join": "member", "max_uses": 1},
    )
    token = inv_create.json()["token"]

    # 3. First joiner succeeds in their own browser session
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as joiner1_client:
        join1 = await joiner1_client.post(
            f"/api/v1/invites/{token}/join",
            json={"display_name": "Joiner One"},
        )
        assert join1.status_code == 200

    # 4. Second joiner fails due to max_uses reached
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as joiner2_client:
        join2 = await joiner2_client.post(
            f"/api/v1/invites/{token}/join",
            json={"display_name": "Joiner Two"},
        )
        assert join2.status_code == 400
        assert "limit" in join2.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_space_deletion_cascade(client: AsyncClient):
    # 1. Register host and create space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "delete_host@example.com", "password": "password1234", "display_name": "Delete Host"},
    )
    space_resp = await client.post("/api/v1/spaces", json={"title": "Space To Delete"})
    space_id = space_resp.json()["id"]

    # 2. Host deletes space
    del_resp = await client.delete(f"/api/v1/spaces/{space_id}")
    assert del_resp.status_code == 204

    # 3. Getting space must return 403 or 404 (access completely severed)
    get_resp = await client.get(f"/api/v1/spaces/{space_id}")
    assert get_resp.status_code in (403, 404)

    # 4. Space no longer in my spaces
    my_spaces = (await client.get("/api/v1/spaces")).json()
    assert not any(s["id"] == space_id for s in my_spaces)


@pytest.mark.asyncio
async def test_storage_download_authorization(client: AsyncClient):
    # 1. Host registers and creates space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "storage_host@example.com", "password": "password1234", "display_name": "Storage Host"},
    )
    space_resp = await client.post("/api/v1/spaces", json={"title": "Storage Space"})
    space_id = space_resp.json()["id"]

    # 2. Sign upload & complete upload
    sign_resp = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/sign",
        json={"original_name": "private_doc.pdf", "mime_type": "application/pdf", "size_bytes": 1024},
    )
    assert sign_resp.status_code == 200
    asset_id = sign_resp.json()["asset_id"]
    upload_url = sign_resp.json()["upload_url"]
    storage_key = upload_url.split("/storage/upload/")[-1]

    # Upload local file bytes via fallback
    upload_bytes_resp = await client.put(f"/api/v1/storage/upload/{storage_key}", content=b"%PDF-1.4 test bytes")
    assert upload_bytes_resp.status_code == 200

    # Complete upload
    comp_resp = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/{asset_id}/complete",
        json={"client_mutation_id": str(uuid.uuid4())},
    )
    assert comp_resp.status_code == 200
    assert comp_resp.json()["storage_key"] == storage_key

    # 3. Authorized host downloads file -> 200
    dl_resp = await client.get(f"/api/v1/storage/download/{storage_key}")
    assert dl_resp.status_code == 200

    # 4. Unauthenticated client attempting download -> 401
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as unauth_client:
        unauth_dl = await unauth_client.get(f"/api/v1/storage/download/{storage_key}")
        assert unauth_dl.status_code == 401

    # 5. Other registered user NOT member of space attempting download -> 403
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as other_client:
        await other_client.post(
            "/api/v1/auth/register",
            json={"email": "outsider@example.com", "password": "password1234", "display_name": "Outsider"},
        )
        forbidden_dl = await other_client.get(f"/api/v1/storage/download/{storage_key}")
        assert forbidden_dl.status_code == 403


@pytest.mark.asyncio
async def test_space_expiration_behavior(client: AsyncClient):
    # 1. Register host and create space that ended in the past
    await client.post(
        "/api/v1/auth/register",
        json={"email": "expired_host@example.com", "password": "password1234", "display_name": "Expired Host"},
    )
    past_date = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Expired Space", "ends_at": past_date},
    )
    space_id = space_resp.json()["id"]

    # 2. Attempting to add an artifact/message should be rejected as expired
    msg_resp = await client.post(
        f"/api/v1/spaces/{space_id}/messages",
        json={"text": "This should fail"},
        headers={"X-Client-Mutation-Id": str(uuid.uuid4())},
    )
    assert msg_resp.status_code == 400
    assert "read-only" in msg_resp.json()["error"]["message"].lower() or "expired" in msg_resp.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_account_deletion(client: AsyncClient):
    suffix = uuid.uuid4().hex[:6]
    # 1. Register user
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": f"to_delete_{suffix}@example.com", "password": "password1234", "display_name": "Delete Me"},
    )
    assert reg.status_code == 201
    user_id = reg.json()["user"]["id"]

    # 2. User creates a Space (creates host membership)
    sp_resp = await client.post("/api/v1/spaces", json={"title": f"Space To Delete {suffix}"})
    assert sp_resp.status_code == 201
    space_id = sp_resp.json()["id"]

    # Verify membership is active before deletion
    async with db_module.AsyncSessionLocal() as db:
        m_stmt = select(Membership).where(Membership.user_id == user_id, Membership.space_id == space_id)
        m_res = await db.execute(m_stmt)
        mem = m_res.scalars().first()
        assert mem is not None
        assert mem.removed_at is None

    # 3. Delete account
    del_resp = await client.delete("/api/v1/auth/me")
    assert del_resp.status_code == 204

    # 4. Verify in database:
    # - Memberships deactivated (removed_at is set)
    # - Sessions revoked (revoked_at is set)
    # - User record status is 'deleted' and PII redacted
    async with db_module.AsyncSessionLocal() as db:
        m_stmt = select(Membership).where(Membership.user_id == user_id)
        m_res = await db.execute(m_stmt)
        mems = m_res.scalars().all()
        assert len(mems) > 0
        for m in mems:
            assert m.removed_at is not None

        s_stmt = select(DeviceSession).where(DeviceSession.user_id == user_id)
        s_res = await db.execute(s_stmt)
        sessions = s_res.scalars().all()
        assert len(sessions) > 0
        for s in sessions:
            assert s.revoked_at is not None

        u = await db.get(User, user_id)
        assert u is not None
        assert u.status == "deleted"
        assert u.email is None
        assert u.hashed_password is None

    # 5. Subsequent request must be rejected with 401
    me_resp = await client.get("/api/v1/auth/me")
    assert me_resp.status_code == 401

    # 6. Repeated deletion request must safely be rejected with 401 (session revoked)
    repeat_del = await client.delete("/api/v1/auth/me")
    assert repeat_del.status_code == 401


@pytest.mark.asyncio
async def test_worker_cleanup_tasks():
    # Verify cleanup routines execute safely and idempotently without raising errors
    sess_count = await cleanup_expired_sessions()
    inv_count = await cleanup_expired_invites()
    sp_count = await cleanup_expired_spaces()
    storage_count = await cleanup_orphaned_storage()
    assert isinstance(sess_count, int)
    assert isinstance(inv_count, int)
    assert isinstance(sp_count, int)
    assert isinstance(storage_count, int)
