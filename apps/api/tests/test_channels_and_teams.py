import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_channels_and_announcement_permissions(client: AsyncClient):
    # 1. Register Host User
    host_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "host@hackathon.org",
            "password": "password1234",
            "display_name": "Event Host",
        },
    )
    assert host_res.status_code == 201

    # 2. Create Event Space
    create_res = await client.post(
        "/api/v1/spaces",
        json={
            "title": "HackIndia 2027",
            "template": "event",
            "space_type": "event",
            "description": "Annual Hackathon",
        },
    )
    assert create_res.status_code == 201
    space = create_res.json()
    space_id = space["id"]

    # 3. List Channels - should have default event channels seeded
    channels_res = await client.get(f"/api/v1/spaces/{space_id}/channels")
    assert channels_res.status_code == 200
    channels = channels_res.json()
    channel_names = [c["name"] for c in channels]
    assert "announcements" in channel_names
    assert "general" in channel_names
    assert "team-formation" in channel_names
    assert "resources" in channel_names
    assert "voice-lounge" in channel_names

    announcements_ch = next(c for c in channels if c["name"] == "announcements")
    assert announcements_ch["type"] == "announcement"
    voice_ch = next(c for c in channels if c["name"] == "voice-lounge")
    assert voice_ch["type"] == "voice"
    general_ch = next(c for c in channels if c["name"] == "general")

    # 4. Host creates a custom channel
    custom_ch_res = await client.post(
        f"/api/v1/spaces/{space_id}/channels",
        json={
            "name": "#mentors-help",
            "topic": "Ask mentors for technical help",
        },
    )
    assert custom_ch_res.status_code == 201
    custom_ch = custom_ch_res.json()
    assert custom_ch["name"] == "mentors-help"
    assert custom_ch["topic"] == "Ask mentors for technical help"

    # 5. Host posts in announcements channel
    announce_post_res = await client.post(
        f"/api/v1/spaces/{space_id}/channels/{announcements_ch['id']}/messages",
        json={"body": "Welcome everyone! Opening ceremony begins at 10 AM."},
    )
    assert announce_post_res.status_code == 201
    announce_msg = announce_post_res.json()
    assert announce_msg["body"] == "Welcome everyone! Opening ceremony begins at 10 AM."
    assert announce_msg["sender"]["display_name"] == "Event Host"

    # 6. Register a regular attendee/member
    attendee_client = AsyncClient(transport=client._transport, base_url=str(client.base_url))
    att_res = await attendee_client.post(
        "/api/v1/auth/register",
        json={
            "email": "hacker1@example.com",
            "password": "password1234",
            "display_name": "Alice Hacker",
        },
    )
    assert att_res.status_code == 201
    attendee_id = att_res.json()["user"]["id"]

    # Get invite code for the space
    invite_res = await client.post(
        f"/api/v1/spaces/{space_id}/invites",
        json={"mode": "link"},
    )
    assert invite_res.status_code in (200, 201)
    invite_token = invite_res.json()["token"]

    # Attendee joins space
    join_res = await attendee_client.post(
        f"/api/v1/invites/{invite_token}/join",
        json={"display_name": "Alice Hacker"},
    )
    assert join_res.status_code == 200

    # 7. Attendee posts in general channel - should succeed
    gen_post_res = await attendee_client.post(
        f"/api/v1/spaces/{space_id}/channels/{general_ch['id']}/messages",
        json={"body": "Hello everyone from Delhi!"},
    )
    assert gen_post_res.status_code == 201
    gen_msg = gen_post_res.json()
    assert gen_msg["body"] == "Hello everyone from Delhi!"

    # 8. Attendee attempts to post in announcements channel - MUST FAIL (403 Forbidden)
    illegal_post = await attendee_client.post(
        f"/api/v1/spaces/{space_id}/channels/{announcements_ch['id']}/messages",
        json={"body": "Spam in announcements"},
    )
    assert illegal_post.status_code == 403
    assert "Only event organizers and hosts can post announcements" in illegal_post.json()["error"]["message"]

    # 9. List messages in general channel
    msgs_res = await attendee_client.get(f"/api/v1/spaces/{space_id}/channels/{general_ch['id']}/messages")
    assert msgs_res.status_code == 200
    msgs = msgs_res.json()
    assert len(msgs) == 1
    assert msgs[0]["body"] == "Hello everyone from Delhi!"
    assert msgs[0]["sender"]["display_name"] == "Alice Hacker"

    # 10. Reactions toggle test
    msg_id = gen_msg["id"]
    react_res = await attendee_client.post(
        f"/api/v1/spaces/{space_id}/channels/{general_ch['id']}/messages/{msg_id}/reactions",
        json={"emoji": "🚀"},
    )
    assert react_res.status_code == 200
    reactions = react_res.json()["reactions"]
    assert "🚀" in reactions
    assert attendee_id in reactions["🚀"]

    # Toggle off
    react_off_res = await attendee_client.post(
        f"/api/v1/spaces/{space_id}/channels/{general_ch['id']}/messages/{msg_id}/reactions",
        json={"emoji": "🚀"},
    )
    assert react_off_res.status_code == 200
    reactions_off = react_off_res.json()["reactions"]
    assert "🚀" not in reactions_off


@pytest.mark.asyncio
async def test_team_formation_and_detachment_safety(client: AsyncClient):
    # 1. Register Host and Event Space
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "organizer@hackathon.org",
            "password": "password1234",
            "display_name": "Hack Organizer",
        },
    )
    event_res = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Global AI Hackathon",
            "template": "event",
            "space_type": "event",
        },
    )
    assert event_res.status_code == 201
    event_space_id = event_res.json()["id"]

    # 2. Register Teammate
    teammate_client = AsyncClient(transport=client._transport, base_url=str(client.base_url))
    tm_res = await teammate_client.post(
        "/api/v1/auth/register",
        json={
            "email": "bob@coder.org",
            "password": "password1234",
            "display_name": "Bob Builder",
        },
    )
    teammate_id = tm_res.json()["user"]["id"]

    # 3. Form a Team Space linked to the parent event space
    team_payload = {
        "title": "ByteForge",
        "description": "Building an autonomous agent swarm",
        "member_ids": [teammate_id],
    }
    create_team_res = await client.post(
        f"/api/v1/spaces/{event_space_id}/teams",
        json=team_payload,
    )
    assert create_team_res.status_code == 201
    team_data = create_team_res.json()
    team_space_id = team_data["id"]
    assert team_data["title"] == "ByteForge"
    assert team_data["parent_space_id"] == event_space_id
    assert team_data["space_type"] == "team"
    assert len(team_data["members"]) == 2  # creator (host) + Bob (member)

    # 4. Check that #team-chat channel was seeded for the child team space
    team_ch_res = await client.get(f"/api/v1/spaces/{team_space_id}/channels")
    assert team_ch_res.status_code == 200
    team_channels = team_ch_res.json()
    assert any(c["name"] == "team-chat" for c in team_channels)

    # 5. List Teams formed within the Event Space
    list_teams_res = await client.get(f"/api/v1/spaces/{event_space_id}/teams")
    assert list_teams_res.status_code == 200
    teams_list = list_teams_res.json()
    assert len(teams_list) == 1
    assert teams_list[0]["id"] == team_space_id
    assert teams_list[0]["title"] == "ByteForge"
    assert any(m["display_name"] == "Bob Builder" for m in teams_list[0]["members"])

    # 6. Parent-Child Deletion Safety:
    # Delete parent event space
    del_res = await client.delete(f"/api/v1/spaces/{event_space_id}")
    assert del_res.status_code == 204

    # Parent space should now be gone
    parent_check = await client.get(f"/api/v1/spaces/{event_space_id}")
    assert parent_check.status_code == 404

    # Child Team space MUST still exist, detached and converted to personal space!
    team_check = await client.get(f"/api/v1/spaces/{team_space_id}")
    assert team_check.status_code == 200
    detached_team = team_check.json()
    assert detached_team["id"] == team_space_id
    assert detached_team["title"] == "ByteForge"
    assert detached_team.get("parent_space_id") is None
    assert detached_team.get("space_type") == "personal"


@pytest.mark.asyncio
async def test_channels_edge_cases(client: AsyncClient):
    # Register user & space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "h1@test.com", "password": "password1234", "display_name": "Host One"},
    )
    space_res = await client.post("/api/v1/spaces", json={"title": "Test Personal Space"})
    space_id = space_res.json()["id"]

    # 1. Default channels for personal space are #general and #voice-room
    chans = (await client.get(f"/api/v1/spaces/{space_id}/channels")).json()
    chan_names = [c["name"] for c in chans]
    assert "general" in chan_names
    assert "voice-room" in chan_names
    gen_ch = next(c for c in chans if c["name"] == "general")
    voice_ch = next(c for c in chans if c["name"] == "voice-room")
    assert voice_ch["type"] == "voice"
    gen_id = gen_ch["id"]

    # 2. Empty channel name rejected (400 or 422)
    bad_ch = await client.post(f"/api/v1/spaces/{space_id}/channels", json={"name": ""})
    assert bad_ch.status_code in (400, 422)

    # 3. Empty message body rejected
    bad_msg = await client.post(f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages", json={"body": "   "})
    assert bad_msg.status_code == 400

    # 4. Post with reply_to
    m1 = (await client.post(f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages", json={"body": "First message"})).json()
    m2 = (await client.post(f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages", json={"body": "Reply message", "reply_to_id": m1["id"]})).json()
    assert m2["reply_to_id"] == m1["id"]

    # 5. Non-member access checks
    outsider = AsyncClient(transport=client._transport, base_url=str(client.base_url))
    await outsider.post(
        "/api/v1/auth/register",
        json={"email": "out@test.com", "password": "password1234", "display_name": "Outsider"},
    )
    # Outsider cannot post to personal space channel
    out_post = await outsider.post(f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages", json={"body": "intruder"})
    assert out_post.status_code in (403, 404)

    # 6. Duplicate channel name rejected (409 Conflict)
    dup_res = await client.post(f"/api/v1/spaces/{space_id}/channels", json={"name": "general"})
    assert dup_res.status_code == 409

    # 7. Non-host cannot create announcement channel
    non_host_announce = await outsider.post(
        f"/api/v1/spaces/{space_id}/channels",
        json={"name": "my-announcements", "type": "announcement"},
    )
    assert non_host_announce.status_code in (403, 404)

    # 8. Empty emoji rejected
    bad_emoji = await client.post(
        f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages/{m1['id']}/reactions",
        json={"emoji": "   "},
    )
    assert bad_emoji.status_code == 400


@pytest.mark.asyncio
async def test_channel_message_pagination_and_recent_order(client: AsyncClient):
    # Register host & space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "paghost@test.com", "password": "password1234", "display_name": "Pag Host"},
    )
    space_res = await client.post("/api/v1/spaces", json={"title": "Pagination Space"})
    space_id = space_res.json()["id"]

    chans = (await client.get(f"/api/v1/spaces/{space_id}/channels")).json()
    gen_ch = chans[0]["id"]

    # Post 15 messages
    created_ids = []
    for i in range(15):
        res = await client.post(
            f"/api/v1/spaces/{space_id}/channels/{gen_ch}/messages",
            json={"body": f"Msg {i+1}"},
        )
        assert res.status_code == 201
        created_ids.append(res.json()["id"])

    # Fetch with limit=5: must return the 5 MOST RECENT messages (Msg 11 to Msg 15) in chronological order
    recent_res = await client.get(f"/api/v1/spaces/{space_id}/channels/{gen_ch}/messages?limit=5")
    assert recent_res.status_code == 200
    recent_msgs = recent_res.json()
    assert len(recent_msgs) == 5
    assert [m["body"] for m in recent_msgs] == ["Msg 11", "Msg 12", "Msg 13", "Msg 14", "Msg 15"]

    # Fetch messages before Msg 11 (using before cursor)
    before_cursor = recent_msgs[0]["id"]  # Msg 11
    older_res = await client.get(f"/api/v1/spaces/{space_id}/channels/{gen_ch}/messages?limit=5&before={before_cursor}")
    assert older_res.status_code == 200
    older_msgs = older_res.json()
    assert len(older_msgs) == 5
    assert [m["body"] for m in older_msgs] == ["Msg 6", "Msg 7", "Msg 8", "Msg 9", "Msg 10"]


@pytest.mark.asyncio
async def test_completed_space_channel_and_team_restrictions(client: AsyncClient):
    # Register host & event space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "complhost@test.com", "password": "password1234", "display_name": "Compl Host"},
    )
    space_res = await client.post(
        "/api/v1/spaces",
        json={"title": "Finished Hackathon", "template": "event", "space_type": "event"},
    )
    space_id = space_res.json()["id"]

    chans = (await client.get(f"/api/v1/spaces/{space_id}/channels")).json()
    gen_ch = chans[0]["id"]

    # Mark space completed
    comp_res = await client.post(
        f"/api/v1/spaces/{space_id}/complete",
        json={"summary": "Hackathon completed successfully!"},
    )
    assert comp_res.status_code == 200

    # 1. Post message in completed space must fail (400)
    msg_fail = await client.post(
        f"/api/v1/spaces/{space_id}/channels/{gen_ch}/messages",
        json={"body": "Posting after event is over"},
    )
    assert msg_fail.status_code == 400
    assert "completed" in msg_fail.json()["error"]["message"].lower()

    # 2. Create channel in completed space must fail (400)
    ch_fail = await client.post(
        f"/api/v1/spaces/{space_id}/channels",
        json={"name": "late-channel"},
    )
    assert ch_fail.status_code == 400

    # 3. Form team in completed space must fail (400)
    team_fail = await client.post(
        f"/api/v1/spaces/{space_id}/teams",
        json={"title": "Late Team"},
    )
    assert team_fail.status_code == 400


@pytest.mark.asyncio
async def test_team_formation_membership_enforcement(client: AsyncClient):
    # 1. Host creates event space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "evhost@test.com", "password": "password1234", "display_name": "Ev Host"},
    )
    space_res = await client.post(
        "/api/v1/spaces",
        json={"title": "CodeFest", "template": "event", "space_type": "event"},
    )
    space_id = space_res.json()["id"]

    # 2. Outsider (not joined to event space) attempts to form a team -> 403 Forbidden
    outsider = AsyncClient(transport=client._transport, base_url=str(client.base_url))
    await outsider.post(
        "/api/v1/auth/register",
        json={"email": "nonmember@test.com", "password": "password1234", "display_name": "Non Member"},
    )
    out_team = await outsider.post(
        f"/api/v1/spaces/{space_id}/teams",
        json={"title": "Unauthorized Team"},
    )
    assert out_team.status_code == 403

    # 3. Empty title rejected
    empty_team = await client.post(
        f"/api/v1/spaces/{space_id}/teams",
        json={"title": "   "},
    )
    assert empty_team.status_code in (400, 422)


@pytest.mark.asyncio
async def test_voice_channels_seeding_and_types(client: AsyncClient):
    # 1. Register User
    await client.post(
        "/api/v1/auth/register",
        json={"email": "voice_tester@test.com", "password": "password1234", "display_name": "Voice Tester"},
    )

    # 2. Event Space seeds #voice-lounge (type='voice')
    ev_res = await client.post(
        "/api/v1/spaces",
        json={"title": "Voice Event", "space_type": "event"},
    )
    assert ev_res.status_code == 201
    ev_space_id = ev_res.json()["id"]
    ev_channels = (await client.get(f"/api/v1/spaces/{ev_space_id}/channels")).json()
    ev_voice = next((c for c in ev_channels if c["name"] == "voice-lounge"), None)
    assert ev_voice is not None
    assert ev_voice["type"] == "voice"

    # 3. Team Space seeds #team-voice (type='voice')
    team_res = await client.post(
        "/api/v1/spaces",
        json={"title": "Voice Team", "space_type": "team"},
    )
    assert team_res.status_code == 201
    team_space_id = team_res.json()["id"]
    team_channels = (await client.get(f"/api/v1/spaces/{team_space_id}/channels")).json()
    team_voice = next((c for c in team_channels if c["name"] == "team-voice"), None)
    assert team_voice is not None
    assert team_voice["type"] == "voice"

    # 4. Personal/Default Space seeds #voice-room (type='voice')
    p_res = await client.post(
        "/api/v1/spaces",
        json={"title": "Personal Space", "space_type": "personal"},
    )
    assert p_res.status_code == 201
    p_space_id = p_res.json()["id"]
    p_channels = (await client.get(f"/api/v1/spaces/{p_space_id}/channels")).json()
    p_voice = next((c for c in p_channels if c["name"] == "voice-room"), None)
    assert p_voice is not None
    assert p_voice["type"] == "voice"


def test_voice_websocket_signaling():
    from starlette.testclient import TestClient
    from apps.api.src.main import app

    tc = TestClient(app)
    reg_resp = tc.post(
        "/api/v1/auth/register",
        json={"email": "ws_voice_user@test.com", "password": "password1234", "display_name": "WS Voice User"},
    )
    assert reg_resp.status_code == 201
    user_id = reg_resp.json()["user"]["id"]

    space_resp = tc.post("/api/v1/spaces", json={"title": "WS Voice Space", "space_type": "event"})
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    channels_resp = tc.get(f"/api/v1/spaces/{space_id}/channels")
    voice_ch = next(c for c in channels_resp.json() if c["type"] == "voice")
    voice_ch_id = voice_ch["id"]

    with tc.websocket_connect("/api/v1/realtime") as ws:
        welcome = ws.receive_json()
        assert welcome["type"] == "welcome"

        ws.send_json({"type": "subscribe", "space_id": space_id, "after_sequence": 0})
        sub_ack = ws.receive_json()
        assert sub_ack["type"] == "subscribed"
        # Skip replay event
        ws.receive_json()

        # Send voice.join
        ws.send_json({
            "type": "voice.join",
            "space_id": space_id,
            "channel_id": voice_ch_id,
            "is_muted": False,
            "is_deafened": False,
        })
        join_broadcast = ws.receive_json()
        assert join_broadcast["type"] == "voice.user_joined"
        assert join_broadcast["channel_id"] == voice_ch_id
        assert join_broadcast["user_id"] == user_id

        # Send voice.state (speaking)
        ws.send_json({
            "type": "voice.state",
            "space_id": space_id,
            "channel_id": voice_ch_id,
            "is_muted": False,
            "is_deafened": False,
            "is_speaking": True,
        })
        state_broadcast = ws.receive_json()
        assert state_broadcast["type"] == "voice.state_changed"
        assert state_broadcast["is_speaking"] is True

        # Send voice.leave
        ws.send_json({
            "type": "voice.leave",
            "space_id": space_id,
            "channel_id": voice_ch_id,
        })
        leave_broadcast = ws.receive_json()
        assert leave_broadcast["type"] == "voice.user_left"
        assert leave_broadcast["user_id"] == user_id


@pytest.mark.asyncio
async def test_delete_channel_message_authorization(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "ch_del_host@test.com", "password": "password1234", "display_name": "Host"},
    )
    space_res = await client.post("/api/v1/spaces", json={"title": "Delete Test Space"})
    space_id = space_res.json()["id"]
    chans = (await client.get(f"/api/v1/spaces/{space_id}/channels")).json()
    gen_id = next(c["id"] for c in chans if c["name"] == "general")

    inv_res = await client.post(f"/api/v1/spaces/{space_id}/invites", json={"mode": "link"})
    token = inv_res.json()["token"]

    m1_client = AsyncClient(transport=client._transport, base_url=str(client.base_url))
    m2_client = AsyncClient(transport=client._transport, base_url=str(client.base_url))
    try:
        await m1_client.post(f"/api/v1/invites/{token}/join", json={"display_name": "Member One"})
        await m2_client.post(f"/api/v1/invites/{token}/join", json={"display_name": "Member Two"})

        msg_res = await m1_client.post(
            f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages",
            json={"body": "Message from Member One"},
        )
        assert msg_res.status_code == 201
        msg_id = msg_res.json()["id"]

        # Another non-host member cannot delete Member One's message
        forbidden = await m2_client.delete(f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages/{msg_id}")
        assert forbidden.status_code == 403

        # Author can delete their own message
        ok = await m1_client.delete(f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages/{msg_id}")
        assert ok.status_code == 204

        msgs = (await client.get(f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages")).json()
        assert all(m["id"] != msg_id for m in msgs)

        # Host can delete another member's message
        msg2_res = await m2_client.post(
            f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages",
            json={"body": "Message from Member Two"},
        )
        msg2_id = msg2_res.json()["id"]
        host_ok = await client.delete(f"/api/v1/spaces/{space_id}/channels/{gen_id}/messages/{msg2_id}")
        assert host_ok.status_code == 204
    finally:
        await m1_client.aclose()
        await m2_client.aclose()
