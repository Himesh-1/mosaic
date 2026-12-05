import pytest
from httpx import AsyncClient


async def _register_user(client: AsyncClient, email: str, display_name: str):
    res = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "display_name": display_name},
    )
    assert res.status_code in (200, 201), res.text
    return res.json()


@pytest.mark.asyncio
async def test_stories_moments_archive_and_recap(client: AsyncClient):
    # User A registers & posts a Story (moment snap)
    await _register_user(client, "alice_story@example.com", "Alice Story")

    story_res = await client.post(
        "/api/v1/social/stories",
        json={
            "media_url": "data:image/png;base64,iVBORw0KGgo=",
            "mime_type": "image/png",
            "caption": "Coffee break",
            "visibility": "public",
            "story_kind": "instant",
            "is_archived": True,
        },
    )
    assert story_res.status_code == 201, story_res.text
    story = story_res.json()
    assert story["story_kind"] == "instant"
    assert story["caption"] == "Coffee break"

    # Second story so we can compile a Moments Recap post
    story2_res = await client.post(
        "/api/v1/social/stories",
        json={
            "media_url": "data:image/png;base64,iVBORw0KGgo2=",
            "caption": "Sunset walk",
            "visibility": "public",
            "story_kind": "story",
        },
    )
    assert story2_res.status_code == 201
    story2 = story2_res.json()

    # Archive returns both
    arch_res = await client.get("/api/v1/social/moments/archive")
    assert arch_res.status_code == 200
    assert len(arch_res.json()) >= 2

    # Compile into a Moments Recap post
    recap_res = await client.post(
        "/api/v1/social/moments/recap",
        json={
            "story_ids": [story["id"], story2["id"]],
            "title": "Weekend Moments",
            "body": "Best snapshots from today",
            "visibility": "public",
        },
    )
    assert recap_res.status_code == 201, recap_res.text
    assert recap_res.json()["media_count"] == 2

    # User B logs in & creates User B Story, checks visibility, view & like
    me_a = (await client.get("/api/v1/me")).json()
    alice_id = me_a["user"]["id"]

    await client.post("/api/v1/auth/logout")
    await _register_user(client, "bob_story@example.com", "Bob Viewer")
    # Bob follows Alice so feed scope shows Alice's stories
    f_res = await client.post(f"/api/v1/users/{alice_id}/follow")
    assert f_res.status_code in (200, 201)

    feed_stories = await client.get("/api/v1/social/stories?scope=feed")
    assert feed_stories.status_code == 200
    groups = feed_stories.json()
    assert any(g["user"] and g["user"]["id"] == alice_id for g in groups)

    view_res = await client.post(f"/api/v1/social/stories/{story['id']}/view")
    assert view_res.status_code == 200
    assert view_res.json()["views_count"] == 1

    like_res = await client.post(f"/api/v1/social/stories/{story['id']}/like")
    assert like_res.status_code == 200
    assert like_res.json()["liked"] is True


@pytest.mark.asyncio
async def test_space_highlights_and_authorization_boundary(client: AsyncClient):
    await _register_user(client, "host_hl@example.com", "Host HL")
    sp_res = await client.post(
        "/api/v1/spaces",
        json={"title": "Trek Highlights Space", "template": "trip"},
    )
    assert sp_res.status_code == 201
    space_id = sp_res.json()["id"]

    st_res = await client.post(
        "/api/v1/social/stories",
        json={
            "space_id": space_id,
            "media_url": "data:image/png;base64,trek123=",
            "caption": "Trailhead!",
        },
    )
    assert st_res.status_code == 201
    story_id = st_res.json()["id"]

    hl_res = await client.post(
        "/api/v1/social/highlights",
        json={"title": "Day 1", "space_id": space_id, "story_ids": [story_id]},
    )
    assert hl_res.status_code == 201, hl_res.text
    hl = hl_res.json()
    assert hl["title"] == "Day 1"
    assert len(hl["items"]) == 1

    # Outsider cannot read Space Highlights or Space Stories
    await client.post("/api/v1/auth/logout")
    await _register_user(client, "outsider_hl@example.com", "Outsider")
    deny_hl = await client.get(f"/api/v1/social/highlights?space_id={space_id}")
    assert deny_hl.status_code == 403
    deny_st = await client.get(f"/api/v1/social/stories?space_id={space_id}")
    assert deny_st.status_code == 403


@pytest.mark.asyncio
async def test_status_notes_and_dm_view_once_snap(client: AsyncClient):
    u1 = await _register_user(client, "snap_sender@example.com", "Snap Sender")
    u1_id = u1["user"]["id"]
    await client.post("/api/v1/auth/logout")

    u2 = await _register_user(client, "snap_rcpt@example.com", "Snap Rcpt")
    u2_id = u2["user"]["id"]

    # Create DM between Snap Rcpt and Snap Sender
    conv_res = await client.post(
        "/api/v1/conversations",
        json={"type": "direct", "participant_ids": [u1_id]},
    )
    assert conv_res.status_code == 200, conv_res.text
    conv_id = conv_res.json()["id"]

    # Status note by Rcpt visible in notes list
    note_res = await client.put(
        "/api/v1/social/notes/me",
        json={"note_text": "Coding late tonight", "emoji": "💻"},
    )
    assert note_res.status_code == 200

    # Sender logs back in and sends a View-Once Snap
    await client.post("/api/v1/auth/logout")
    await client.post(
        "/api/v1/auth/login",
        json={"email": "snap_sender@example.com", "password": "Password123!"},
    )
    notes_list = await client.get("/api/v1/social/notes")
    assert notes_list.status_code == 200
    assert any(n["user_id"] == u2_id and n["note_text"] == "Coding late tonight" for n in notes_list.json())

    msg_res = await client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        json={
            "body": "Secret snap!",
            "media_asset_ids": ["data:image/jpeg;base64,SNAPDATA"],
            "snap_mode": "view_once",
        },
    )
    assert msg_res.status_code == 200
    msg_id = msg_res.json()["id"]

    # Recipient fetches messages -> media_asset_ids MUST be masked until open-snap
    await client.post("/api/v1/auth/logout")
    await client.post(
        "/api/v1/auth/login",
        json={"email": "snap_rcpt@example.com", "password": "Password123!"},
    )
    msgs_res = await client.get(f"/api/v1/conversations/{conv_id}/messages")
    assert msgs_res.status_code == 200
    snap_msg = [m for m in msgs_res.json() if m["id"] == msg_id][0]
    assert snap_msg["snap_mode"] == "view_once"
    assert snap_msg["media_asset_ids"] == []
    assert snap_msg["snap_expired"] is False

    # Open once -> returns payload and marks consumed
    open_res = await client.post(f"/api/v1/conversations/{conv_id}/messages/{msg_id}/open-snap")
    assert open_res.status_code == 200
    assert open_res.json()["media_asset_ids"] == ["data:image/jpeg;base64,SNAPDATA"]
    assert open_res.json()["snap_expired"] is True

    # Second open fails with 410 Gone
    open2_res = await client.post(f"/api/v1/conversations/{conv_id}/messages/{msg_id}/open-snap")
    assert open2_res.status_code == 410
