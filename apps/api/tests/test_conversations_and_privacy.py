import pytest
from httpx import ASGITransport, AsyncClient
from apps.api.src.main import app


async def create_user_client(email: str, display_name: str, username: str) -> tuple[AsyncClient, dict]:
    client = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": display_name},
    )
    assert reg_res.status_code in (200, 201), reg_res.text
    user_data = reg_res.json()["user"]

    # Claim username
    up_res = await client.patch(
        "/api/v1/users/profile",
        json={"username": username},
    )
    assert up_res.status_code == 200, up_res.text
    user_data["username"] = username
    return client, user_data


@pytest.mark.asyncio
async def test_direct_message_lifecycle_and_deduplication():
    alice_client, alice = await create_user_client("alice@mosaic.xyz", "Alice Liddell", "alice_dm")
    bob_client, bob = await create_user_client("bob@mosaic.xyz", "Bob Builder", "bob_dm")

    try:
        # 1. Alice creates 1:1 DM with Bob
        dm_res = await alice_client.post(
            "/api/v1/conversations",
            json={"type": "direct", "participant_ids": [bob["id"]]},
        )
        assert dm_res.status_code == 200, dm_res.text
        conv = dm_res.json()
        conv_id = conv["id"]
        assert conv["type"] == "direct"
        assert len(conv["participants"]) == 2
        assert conv["unread_count"] == 0

        # 2. Deduplication check: Alice requests DM with Bob again by username
        dm_res2 = await alice_client.post(
            "/api/v1/conversations",
            json={"type": "direct", "participant_ids": ["@bob_dm"]},
        )
        assert dm_res2.status_code == 200
        assert dm_res2.json()["id"] == conv_id

        # Also Bob requesting DM with Alice gets the same conversation
        dm_res3 = await bob_client.post(
            "/api/v1/conversations",
            json={"type": "direct", "participant_ids": [alice["id"]]},
        )
        assert dm_res3.status_code == 200
        assert dm_res3.json()["id"] == conv_id

        # 3. Alice sends a message
        msg1_res = await alice_client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            json={"body": "Hey Bob! Ready for the event tomorrow?"},
        )
        assert msg1_res.status_code == 200
        msg1 = msg1_res.json()
        assert msg1["body"] == "Hey Bob! Ready for the event tomorrow?"
        assert msg1["sender"]["id"] == alice["id"]

        # 4. Bob creates a post and shares it in DM
        post_res = await bob_client.post(
            "/api/v1/posts",
            json={
                "type": "post",
                "visibility": "public",
                "body": "Here is the venue map for HackIndia 2027!",
            },
        )
        assert post_res.status_code == 201
        shared_post_id = post_res.json()["id"]

        msg2_res = await bob_client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            json={
                "body": "Check this map out:",
                "shared_post_id": shared_post_id,
            },
        )
        assert msg2_res.status_code == 200
        msg2 = msg2_res.json()
        assert msg2["shared_post_id"] == shared_post_id
        assert msg2["shared_post"]["body"] == "Here is the venue map for HackIndia 2027!"

        # 5. Fetch message history
        history_res = await alice_client.get(f"/api/v1/conversations/{conv_id}/messages")
        assert history_res.status_code == 200
        messages = history_res.json()
        assert len(messages) == 2
        assert messages[0]["id"] == msg1["id"]
        assert messages[1]["id"] == msg2["id"]

        # Pagination with before cursor
        cursor_res = await alice_client.get(
            f"/api/v1/conversations/{conv_id}/messages?before={msg2['id']}&limit=10"
        )
        assert cursor_res.status_code == 200
        cursor_msgs = cursor_res.json()
        assert len(cursor_msgs) == 1
        assert cursor_msgs[0]["id"] == msg1["id"]

    finally:
        await alice_client.aclose()
        await bob_client.aclose()


@pytest.mark.asyncio
async def test_group_dm_lifecycle():
    alice_client, alice = await create_user_client("alice_grp@mosaic.xyz", "Alice Group", "alice_grp")
    bob_client, bob = await create_user_client("bob_grp@mosaic.xyz", "Bob Group", "bob_grp")
    charlie_client, charlie = await create_user_client("charlie_grp@mosaic.xyz", "Charlie Group", "charlie_grp")

    try:
        # Alice creates a group DM
        grp_res = await alice_client.post(
            "/api/v1/conversations",
            json={
                "type": "group",
                "participant_ids": [bob["id"], charlie["id"]],
                "title": "Team Mosaic Hackers",
            },
        )
        assert grp_res.status_code == 200
        conv = grp_res.json()
        conv_id = conv["id"]
        assert conv["type"] == "group"
        assert conv["title"] == "Team Mosaic Hackers"
        assert len(conv["participants"]) == 3

        # Charlie sends a message to group
        c_msg = await charlie_client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            json={"body": "Hello everyone! Happy to collaborate."},
        )
        assert c_msg.status_code == 200
        assert c_msg.json()["sender"]["username"] == "charlie_grp"

        # Bob verifies conversation in list
        b_list = await bob_client.get("/api/v1/conversations")
        assert b_list.status_code == 200
        b_convs = b_list.json()
        assert any(c["id"] == conv_id for c in b_convs)

        # Edge case: If Bob blocks Charlie, creating a new group with both must be rejected with 403
        b_blk_c = await bob_client.post(f"/api/v1/users/{charlie['id']}/block")
        assert b_blk_c.status_code == 200
        assert b_blk_c.json()["blocked"] is True

        new_grp = await alice_client.post(
            "/api/v1/conversations",
            json={
                "type": "group",
                "participant_ids": [bob["id"], charlie["id"]],
                "title": "Blocked Group",
            },
        )
        assert new_grp.status_code == 403

    finally:
        await alice_client.aclose()
        await bob_client.aclose()
        await charlie_client.aclose()


@pytest.mark.asyncio
async def test_blocking_enforcement():
    alice_client, alice = await create_user_client("alice_blk@mosaic.xyz", "Alice Blk", "alice_blk")
    bob_client, bob = await create_user_client("bob_blk@mosaic.xyz", "Bob Blk", "bob_blk")

    try:
        # 1. Alice blocks Bob
        blk_res = await alice_client.post(f"/api/v1/users/{bob['id']}/block")
        assert blk_res.status_code == 200
        assert blk_res.json()["blocked"] is True

        # Check Alice's view of Bob's profile shows is_blocked = True
        prof_res = await alice_client.get(f"/api/v1/users/{bob['username']}")
        assert prof_res.status_code == 200
        assert prof_res.json()["is_blocked"] is True

        # Alice sets her profile to private
        await alice_client.patch("/api/v1/users/profile", json={"is_private": True})

        # Blocked user (Bob) cannot view Alice's private profile (403 Forbidden)
        bob_view_alice = await bob_client.get(f"/api/v1/users/{alice['username']}")
        assert bob_view_alice.status_code == 403, bob_view_alice.text

        # 2. Blocked user (Bob) cannot follow Alice
        f_res = await bob_client.post(f"/api/v1/users/{alice['id']}/follow")
        assert f_res.status_code == 403

        # Alice cannot follow Bob while blocked either
        f_res2 = await alice_client.post(f"/api/v1/users/{bob['id']}/follow")
        assert f_res2.status_code == 403

        # 3. Bob cannot initiate DM with Alice
        dm_res = await bob_client.post(
            "/api/v1/conversations",
            json={"type": "direct", "participant_ids": [alice["id"]]},
        )
        assert dm_res.status_code == 403

        # Alice cannot initiate DM with Bob either
        dm_res2 = await alice_client.post(
            "/api/v1/conversations",
            json={"type": "direct", "participant_ids": [bob["id"]]},
        )
        assert dm_res2.status_code == 403

        # 4. Unblock Bob
        unblk_res = await alice_client.post(f"/api/v1/users/{bob['id']}/block")
        assert unblk_res.status_code == 200
        assert unblk_res.json()["blocked"] is False

        # Now Alice can initiate DM with Bob
        dm_ok = await alice_client.post(
            "/api/v1/conversations",
            json={"type": "direct", "participant_ids": [bob["id"]]},
        )
        assert dm_ok.status_code == 200
        conv_id = dm_ok.json()["id"]

        # Now Bob blocks Alice
        bob_blk = await bob_client.post(f"/api/v1/users/{alice['id']}/block")
        assert bob_blk.status_code == 200
        assert bob_blk.json()["blocked"] is True

        # Alice tries to send message in existing conversation -> 403 Forbidden
        msg_fail = await alice_client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            json={"body": "Can you hear me now?"},
        )
        assert msg_fail.status_code == 403

    finally:
        await alice_client.aclose()
        await bob_client.aclose()


@pytest.mark.asyncio
async def test_private_profile_follow_requests():
    dana_client, dana = await create_user_client("dana_priv@mosaic.xyz", "Dana Private", "dana_priv")
    eve_client, eve = await create_user_client("eve_priv@mosaic.xyz", "Eve Stalker", "eve_priv")

    try:
        # Dana sets profile to private
        set_priv = await dana_client.patch(
            "/api/v1/users/profile",
            json={"is_private": True},
        )
        assert set_priv.status_code == 200
        assert set_priv.json()["is_private"] is True

        # Eve follows Dana -> status should be 'pending'
        follow_res = await eve_client.post(f"/api/v1/users/{dana['id']}/follow")
        assert follow_res.status_code == 200
        assert follow_res.json()["status"] == "pending"
        assert follow_res.json()["following"] is False

        # Dana lists follow requests
        req_res = await dana_client.get("/api/v1/users/follow-requests")
        assert req_res.status_code == 200
        reqs = req_res.json()
        assert len(reqs) == 1
        assert reqs[0]["follower_id"] == eve["id"]
        assert reqs[0]["username"] == "eve_priv"

        # Dana rejects Eve's request
        rej_res = await dana_client.post(f"/api/v1/users/follow-requests/{eve['id']}/reject")
        assert rej_res.status_code == 200
        assert rej_res.json()["status"] == "rejected"

        # Verify requests list is now empty
        req_res2 = await dana_client.get("/api/v1/users/follow-requests")
        assert req_res2.status_code == 200
        assert len(req_res2.json()) == 0

        # Eve requests to follow again
        follow_again = await eve_client.post(f"/api/v1/users/{dana['id']}/follow")
        assert follow_again.status_code == 200
        assert follow_again.json()["status"] == "pending"

        # Dana accepts Eve's request
        acc_res = await dana_client.post(f"/api/v1/users/follow-requests/{eve['id']}/accept")
        assert acc_res.status_code == 200
        assert acc_res.json()["status"] == "accepted"

        # Eve views Dana's profile -> is_following is True
        prof_res = await eve_client.get(f"/api/v1/users/{dana['username']}")
        assert prof_res.status_code == 200
        prof = prof_res.json()
        assert prof["is_following"] is True
        assert prof["follow_status"] == "accepted"

    finally:
        await dana_client.aclose()
        await eve_client.aclose()


@pytest.mark.asyncio
async def test_read_state_and_unread_counts():
    alice_client, alice = await create_user_client("alice_read@mosaic.xyz", "Alice Read", "alice_read")
    bob_client, bob = await create_user_client("bob_read@mosaic.xyz", "Bob Read", "bob_read")

    try:
        # Create 1:1 conversation
        dm_res = await alice_client.post(
            "/api/v1/conversations",
            json={"type": "direct", "participant_ids": [bob["id"]]},
        )
        assert dm_res.status_code == 200
        conv_id = dm_res.json()["id"]

        # Alice sends 3 messages
        m1 = await alice_client.post(f"/api/v1/conversations/{conv_id}/messages", json={"body": "Msg 1"})
        assert m1.status_code == 200
        m1_id = m1.json()["id"]

        m2 = await alice_client.post(f"/api/v1/conversations/{conv_id}/messages", json={"body": "Msg 2"})
        assert m2.status_code == 200
        m2_id = m2.json()["id"]

        m3 = await alice_client.post(f"/api/v1/conversations/{conv_id}/messages", json={"body": "Msg 3"})
        assert m3.status_code == 200
        m3_id = m3.json()["id"]

        # Bob checks conversation list -> unread_count must be 3
        b_list1 = await bob_client.get("/api/v1/conversations")
        assert b_list1.status_code == 200
        b_conv1 = next(c for c in b_list1.json() if c["id"] == conv_id)
        assert b_conv1["unread_count"] == 3

        # Bob marks read up to m2
        read_res = await bob_client.post(
            f"/api/v1/conversations/{conv_id}/read",
            json={"last_read_message_id": m2_id},
        )
        assert read_res.status_code == 200

        # Bob checks conversation list again -> unread_count must be 1 (only Msg 3 unread)
        b_list2 = await bob_client.get("/api/v1/conversations")
        b_conv2 = next(c for c in b_list2.json() if c["id"] == conv_id)
        assert b_conv2["unread_count"] == 1

        # Bob marks read without specific ID (marks all as read)
        read_all = await bob_client.post(f"/api/v1/conversations/{conv_id}/read")
        assert read_all.status_code == 200
        assert read_all.json()["last_read_message_id"] == m3_id

        # Bob checks unread count -> 0
        b_list3 = await bob_client.get("/api/v1/conversations")
        b_conv3 = next(c for c in b_list3.json() if c["id"] == conv_id)
        assert b_conv3["unread_count"] == 0

        # Alice checks her unread count -> 0 (she sent all messages)
        a_list = await alice_client.get("/api/v1/conversations")
        a_conv = next(c for c in a_list.json() if c["id"] == conv_id)
        assert a_conv["unread_count"] == 0

    finally:
        await alice_client.aclose()
        await bob_client.aclose()


@pytest.mark.asyncio
async def test_conversations_validation_and_robustness():
    user1_client, user1 = await create_user_client("u1_rob@mosaic.xyz", "User One", "user1_rob")
    user2_client, user2 = await create_user_client("u2_rob@mosaic.xyz", "User Two", "user2_rob")

    try:
        # 1. Invalid conversation type returns 400 Bad Request
        inv_type = await user1_client.post(
            "/api/v1/conversations",
            json={"type": "unsupported_type", "participant_ids": [user2["id"]]},
        )
        assert inv_type.status_code == 400

        # 2. Valid DM creation
        dm_res = await user1_client.post(
            "/api/v1/conversations",
            json={"type": "direct", "participant_ids": [user2["id"]]},
        )
        assert dm_res.status_code == 200
        conv_id = dm_res.json()["id"]

        # 3. Message with non-existent shared_post_id returns 404
        bogus_post = await user1_client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            json={"body": "Check this", "shared_post_id": "non-existent-uuid-1234"},
        )
        assert bogus_post.status_code == 404

        # 4. Message with non-existent shared_event_id returns 404
        bogus_event = await user1_client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            json={"body": "Check this event", "shared_event_id": "non-existent-uuid-5678"},
        )
        assert bogus_event.status_code == 404

        # 5. Follow request acceptance via @username
        await user2_client.patch("/api/v1/users/profile", json={"is_private": True})
        req_res = await user1_client.post(f"/api/v1/users/{user2['id']}/follow")
        assert req_res.status_code == 200
        assert req_res.json()["status"] == "pending"

        # User2 accepts request using @username
        acc_handle = await user2_client.post(f"/api/v1/users/follow-requests/@{user1['username']}/accept")
        assert acc_handle.status_code == 200
        assert acc_handle.json()["status"] == "accepted"

        # 6. Sender can delete own conversation message; recipient gets 403
        sent = await user1_client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            json={"body": "Temp DM message"},
        )
        assert sent.status_code == 200
        dm_msg_id = sent.json()["id"]

        other_del = await user2_client.delete(f"/api/v1/conversations/{conv_id}/messages/{dm_msg_id}")
        assert other_del.status_code == 403

        own_del = await user1_client.delete(f"/api/v1/conversations/{conv_id}/messages/{dm_msg_id}")
        assert own_del.status_code == 204

        msgs = (await user1_client.get(f"/api/v1/conversations/{conv_id}/messages")).json()
        assert all(m["id"] != dm_msg_id for m in msgs)

    finally:
        await user1_client.aclose()
        await user2_client.aclose()
