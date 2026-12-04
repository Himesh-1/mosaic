import pytest
from httpx import AsyncClient, ASGITransport
from apps.api.src.services.email import email_service
from apps.api.src.main import app


@pytest.mark.asyncio
async def test_password_reset_and_email_verification(client: AsyncClient):
    # 1. Register user
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "reset_user@example.com",
            "password": "initial_password_123",
            "display_name": "Reset User",
        },
    )
    assert reg_resp.status_code == 201

    # 2. Request Password Reset
    req_reset_resp = await client.post(
        "/api/v1/auth/password-reset/request",
        json={"email": "reset_user@example.com"},
    )
    assert req_reset_resp.status_code == 200
    assert email_service.last_sent is not None
    assert email_service.last_sent["type"] == "password_reset"
    reset_token = email_service.last_sent["token"]

    # 3. Confirm Password Reset
    confirm_resp = await client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"token": reset_token, "new_password": "new_super_secret_456"},
    )
    assert confirm_resp.status_code == 200

    # 4. Login with new password
    login_resp = await client.post(
        "/api/v1/auth/login",
        json={"email": "reset_user@example.com", "password": "new_super_secret_456"},
    )
    assert login_resp.status_code == 200

    # 5. Request Email Verification
    req_verify_resp = await client.post("/api/v1/auth/verify-email/request", json={})
    assert req_verify_resp.status_code == 200
    assert email_service.last_sent is not None
    assert email_service.last_sent["type"] == "verification"
    verify_token = email_service.last_sent["token"]

    # 6. Confirm Email Verification
    confirm_verify_resp = await client.post(
        "/api/v1/auth/verify-email/confirm",
        json={"token": verify_token},
    )
    assert confirm_verify_resp.status_code == 200

    me_resp = await client.get("/api/v1/auth/me")
    assert me_resp.status_code == 200
    assert me_resp.json()["user"]["email_verified"] is True


@pytest.mark.asyncio
async def test_message_edit_soft_delete_and_reactions(client: AsyncClient):
    # Register & login user A (Host)
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "chathost@example.com",
            "password": "password1234",
            "display_name": "Chat Host",
        },
    )

    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Chat Space", "template": "trip"},
    )
    space_id = space_resp.json()["id"]

    # Send message
    msg_resp = await client.post(
        f"/api/v1/spaces/{space_id}/messages",
        json={"text": "Original message text", "client_mutation_id": "mut-msg-1"},
    )
    assert msg_resp.status_code == 201
    msg = msg_resp.json()
    msg_id = msg["id"]
    assert msg["content"]["text"] == "Original message text"

    # Edit message
    edit_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/messages/{msg_id}",
        json={"text": "Edited message text"},
    )
    assert edit_resp.status_code == 200
    edited = edit_resp.json()
    assert edited["content"]["text"] == "Edited message text"
    assert edited["content"]["is_edited"] is True

    # Add reaction
    react_resp = await client.post(
        f"/api/v1/spaces/{space_id}/messages/{msg_id}/reactions",
        json={"emoji": "❤️"},
    )
    assert react_resp.status_code == 200
    reactions = react_resp.json()["content"]["reactions"]
    assert "❤️" in reactions
    assert len(reactions["❤️"]) == 1

    # Remove reaction
    unreact_resp = await client.delete(
        f"/api/v1/spaces/{space_id}/messages/{msg_id}/reactions/%E2%9D%A4%EF%B8%8F"
    )
    assert unreact_resp.status_code == 200
    assert "❤️" not in unreact_resp.json()["content"]["reactions"]

    # Soft delete message
    del_resp = await client.delete(f"/api/v1/spaces/{space_id}/messages/{msg_id}")
    assert del_resp.status_code == 204

    # Verify message is tombstoned
    list_resp = await client.get(f"/api/v1/spaces/{space_id}/artifacts?type=message")
    assert list_resp.status_code == 200
    deleted_msg = [a for a in list_resp.json()["artifacts"] if a["id"] == msg_id][0]
    assert deleted_msg["content"]["is_deleted"] is True
    assert deleted_msg["content"]["text"] == "This message was deleted"


@pytest.mark.asyncio
async def test_announcements_decisions_and_notifications(client: AsyncClient):
    # Register host
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "organizer@example.com",
            "password": "password1234",
            "display_name": "Organizer",
        },
    )

    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Organized Event", "template": "event"},
    )
    space_id = space_resp.json()["id"]

    # Host creates invite
    invite_resp = await client.post(f"/api/v1/spaces/{space_id}/invites", json={})
    invite_token = invite_resp.json()["token"]

    # Register member using a separate AsyncClient instance with ASGITransport
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as member_client:
        await member_client.post(
            "/api/v1/auth/register",
            json={
                "email": "attendee@example.com",
                "password": "password1234",
                "display_name": "Attendee",
            },
        )

        # Member joins
        join_resp = await member_client.post(f"/api/v1/invites/{invite_token}/join", json={})
        assert join_resp.status_code == 200

        # Host posts announcement
        ann_resp = await client.post(
            f"/api/v1/spaces/{space_id}/announcements",
            json={
                "title": "Welcome Meeting",
                "body": "We start tomorrow at 9 AM in the main hall.",
                "client_mutation_id": "mut-ann-1",
            },
        )
        assert ann_resp.status_code == 201
        assert ann_resp.json()["type"] == "announcement"

        # Member checks notifications
        notif_resp = await member_client.get(f"/api/v1/notifications?space_id={space_id}")
        assert notif_resp.status_code == 200
        notifs = notif_resp.json()["notifications"]
        assert len(notifs) >= 1
        ann_notif = [n for n in notifs if n["type"] == "announcement"][0]
        assert ann_notif["title"] == "Announcement: Welcome Meeting"
        assert ann_notif["is_read"] is False

        # Mark notification read
        mark_resp = await member_client.patch(f"/api/v1/notifications/{ann_notif['id']}/read")
        assert mark_resp.status_code == 200
        assert mark_resp.json()["is_read"] is True

    # Host records a decision
    dec_resp = await client.post(
        f"/api/v1/spaces/{space_id}/decisions",
        json={
            "title": "Location Finalized",
            "outcome": "Grand Hotel Hall B",
            "client_mutation_id": "mut-dec-1",
        },
    )
    assert dec_resp.status_code == 201
    assert dec_resp.json()["type"] == "decision"

    # Check Space summary includes decision_count
    summary_resp = await client.get(f"/api/v1/spaces/{space_id}/summary")
    assert summary_resp.status_code == 200
    assert summary_resp.json()["decision_count"] == 1

    # Check export includes decisions
    export_resp = await client.get(f"/api/v1/spaces/{space_id}/export")
    assert export_resp.status_code == 200
    assert len(export_resp.json()["decisions"]) == 1
    assert export_resp.json()["decisions"][0]["title"] == "Location Finalized"
