import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_member_custom_role_and_badge_assignment(client: AsyncClient):
    # 1. Register host
    host_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "community_host@example.com", "password": "password1234", "display_name": "Host Lead"},
    )
    assert host_resp.status_code == 201

    # Create community space
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Hackathon & Builder Fest", "template": "event", "event_type": "hackathon"},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 2. Register member
    client.cookies.clear()
    member_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "guest_judge@example.com", "password": "password1234", "display_name": "Dr. Sarah Chen"},
    )
    assert member_resp.status_code == 201
    judge_user_id = member_resp.json()["user"]["id"]

    # Host creates invite
    await client.post("/api/v1/auth/login", json={"email": "community_host@example.com", "password": "password1234"})
    inv_resp = await client.post(f"/api/v1/spaces/{space_id}/invites")
    token = inv_resp.json()["token"]

    # Member joins
    await client.post("/api/v1/auth/login", json={"email": "guest_judge@example.com", "password": "password1234"})
    join_resp = await client.post(f"/api/v1/invites/{token}/join", json={"display_name": "Dr. Sarah Chen"})
    assert join_resp.status_code == 200

    # 3. Host assigns custom role_tag ("Judge") and role ("curator")
    await client.post("/api/v1/auth/login", json={"email": "community_host@example.com", "password": "password1234"})
    role_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/members/{judge_user_id}/role",
        json={"role": "curator", "role_tag": "Lead AI Judge"},
    )
    assert role_resp.status_code == 200
    data = role_resp.json()
    assert data["role"] == "curator"
    assert data["role_tag"] == "Lead AI Judge"

    # 4. Verify in space members list
    members_resp = await client.get(f"/api/v1/spaces/{space_id}/members")
    assert members_resp.status_code == 200
    members = members_resp.json()["members"]
    judge_m = next(m for m in members if m["user_id"] == judge_user_id)
    assert judge_m["role"] == "curator"
    assert judge_m["role_tag"] == "Lead AI Judge"


@pytest.mark.asyncio
async def test_follow_and_dm_notifications_delivery(client: AsyncClient):
    # 1. Register User A and User B
    client.cookies.clear()
    res_a = await client.post(
        "/api/v1/auth/register",
        json={"email": "user_alice_notif@example.com", "password": "password1234", "display_name": "Alice Developer"},
    )
    alice_id = res_a.json()["user"]["id"]

    client.cookies.clear()
    res_b = await client.post(
        "/api/v1/auth/register",
        json={"email": "user_bob_notif@example.com", "password": "password1234", "display_name": "Bob Designer"},
    )
    bob_id = res_b.json()["user"]["id"]

    # 2. Alice follows Bob
    await client.post("/api/v1/auth/login", json={"email": "user_alice_notif@example.com", "password": "password1234"})
    follow_resp = await client.post(f"/api/v1/users/{bob_id}/follow")
    assert follow_resp.status_code == 200

    # 3. Check Bob's notifications -> should have a "follow" notification
    await client.post("/api/v1/auth/login", json={"email": "user_bob_notif@example.com", "password": "password1234"})
    notif_resp = await client.get("/api/v1/notifications")
    assert notif_resp.status_code == 200
    notifs = notif_resp.json()["notifications"]
    assert len(notifs) >= 1
    follow_notif = next(n for n in notifs if n["type"] == "follow")
    assert "Alice Developer started following you" in follow_notif["title"]
    assert follow_notif["is_read"] is False

    # 4. Alice sends Bob a direct message
    await client.post("/api/v1/auth/login", json={"email": "user_alice_notif@example.com", "password": "password1234"})
    conv_resp = await client.post("/api/v1/conversations", json={"participant_ids": [bob_id]})
    assert conv_resp.status_code in (200, 201)
    conv_id = conv_resp.json()["id"]

    msg_resp = await client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        json={"body": "Hey Bob! Loved your design presentation at the demo."},
    )
    assert msg_resp.status_code == 200

    # 5. Check Bob's notifications -> should now also have a "direct_message" notification
    await client.post("/api/v1/auth/login", json={"email": "user_bob_notif@example.com", "password": "password1234"})
    notif_resp2 = await client.get("/api/v1/notifications")
    assert notif_resp2.status_code == 200
    notifs2 = notif_resp2.json()["notifications"]
    dm_notif = next(n for n in notifs2 if n["type"] == "direct_message")
    assert "New message from Alice Developer" in dm_notif["title"]
    assert "Loved your design presentation" in dm_notif["body"]

    # 6. Bob marks all notifications as read
    mark_all_resp = await client.post("/api/v1/notifications/mark-all-read")
    assert mark_all_resp.status_code == 200
    assert mark_all_resp.json()["success"] is True

    # Verify unread count is now 0
    notif_resp3 = await client.get("/api/v1/notifications")
    assert notif_resp3.json()["unread_count"] == 0
