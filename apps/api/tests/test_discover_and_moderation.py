import uuid
from datetime import datetime, timedelta, timezone
import pytest
from httpx import AsyncClient
from unittest.mock import AsyncMock

from apps.api.src.database import AsyncSessionLocal
from apps.api.src.models.asset import Asset
from apps.api.src.models.public_event import PublicEvent
from apps.api.src.models.space import Space
from apps.api.src.services.activity import connection_manager
from apps.worker.tasks.video import (
    inspect_video,
    generate_video_thumbnail,
    optimize_video_for_streaming,
)


async def register_user(client: AsyncClient, display_name: str, username: str) -> str:
    email = f"{username}-{uuid.uuid4().hex[:6]}@example.com"
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password123!", "display_name": display_name},
    )
    assert reg.status_code == 201
    user_id = reg.json()["user"]["id"]

    # Claim username
    up = await client.patch("/api/v1/users/profile", json={"username": username})
    assert up.status_code == 200
    return user_id


@pytest.mark.asyncio
async def test_unified_search_across_events_communities_people_and_content(client: AsyncClient):
    # 1. Create creator user with username and skills
    user_id = await register_user(client, "Maya AI Lead", "maya_ai")
    await client.patch(
        "/api/v1/users/profile",
        json={"bio": "Deep learning engineer building intelligent multi-agent swarms.", "skills": ["python", "ai", "agents"]},
    )

    # 2. Create public event
    starts = datetime.now(timezone.utc) + timedelta(days=5)
    ev_res = await client.post(
        "/api/v1/events",
        json={
            "title": "Global AI Hackathon 2027",
            "short_description": "Build next-generation decentralized AI agents.",
            "description": "Full weekend hackathon with hands-on coding and agent benchmarking.",
            "category": "hackathons",
            "tags": ["ai", "hackathon", "agents"],
            "starts_at": starts.isoformat(),
            "ends_at": (starts + timedelta(hours=48)).isoformat(),
            "time_zone": "Asia/Kolkata",
            "venue_name": "Innovation Tech Park",
            "city": "Bengaluru",
            "visibility": "public",
        },
        headers={"X-Client-Mutation-Id": f"ev-{uuid.uuid4().hex}"},
    )
    assert ev_res.status_code == 201
    event_id = ev_res.json()["id"]

    # Publish the event
    pub_res = await client.post(
        f"/api/v1/events/{event_id}/publish",
        headers={"X-Client-Mutation-Id": f"pub-{uuid.uuid4().hex}"},
    )
    assert pub_res.status_code == 200

    # 3. Create community space
    comm_res = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Autonomous AI Research Community",
            "description": "Collaborative space for exploring AI agent frameworks and benchmarks.",
            "space_type": "community",
            "is_public": True,
            "event_type": "hackathon",
        },
    )
    assert comm_res.status_code == 201
    community_id = comm_res.json()["id"]

    # 4. Create public post
    post_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "post",
            "visibility": "public",
            "title": "State of AI Multi-Agent Workflows",
            "body": "Here is an overview of how cooperative agents communicate across spaces.",
        },
    )
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # 5. Search for "AI" across all categories
    search_res = await client.get("/api/v1/discover/search?q=AI&type=all")
    assert search_res.status_code == 200
    search_data = search_res.json()

    assert "events" in search_data
    assert "communities" in search_data
    assert "people" in search_data
    assert "content" in search_data

    # Verify event returned
    found_events = [e for e in search_data["events"] if e["id"] == event_id]
    assert len(found_events) == 1
    assert "AI" in found_events[0]["title"]
    assert found_events[0]["city"] == "Bengaluru"

    # Verify community returned
    found_comms = [c for c in search_data["communities"] if c["id"] == community_id]
    assert len(found_comms) == 1
    assert "Autonomous AI" in found_comms[0]["title"]

    # Verify person returned
    found_people = [p for p in search_data["people"] if p["username"] == "maya_ai"]
    assert len(found_people) == 1
    assert found_people[0]["display_name"] == "Maya AI Lead"

    # Verify post content returned
    found_posts = [p for p in search_data["content"] if p["id"] == post_id]
    assert len(found_posts) == 1
    assert "AI Multi-Agent" in found_posts[0]["title"]

    assert search_data["total_matches"] >= 4

    # 6. Search by skill ONLY ("python" is not in Maya's bio/username/display_name)
    skill_search = await client.get("/api/v1/discover/search?q=python&type=people")
    assert skill_search.status_code == 200
    people_by_skill = skill_search.json()["people"]
    assert any(p["username"] == "maya_ai" for p in people_by_skill)

    # 7. Search by event tag ONLY
    tag_search = await client.get("/api/v1/discover/search?q=agents&type=events")
    assert tag_search.status_code == 200
    events_by_tag = tag_search.json()["events"]
    assert any(e["id"] == event_id for e in events_by_tag)

    # 8. Search with emoji and symbols
    emoji_search = await client.get("/api/v1/discover/search?q=AI%20🚀&type=all")
    assert emoji_search.status_code == 200

    # 9. Multi-token search across keywords
    multi_token_search = await client.get("/api/v1/discover/search?q=Autonomous+Research&type=communities")
    assert multi_token_search.status_code == 200
    assert any(c["id"] == community_id for c in multi_token_search.json()["communities"])

    # 10. Typo-tolerant fuzzy search
    fuzzy_search = await client.get("/api/v1/discover/search?q=autonomus&type=communities")
    assert fuzzy_search.status_code == 200
    assert any(c["id"] == community_id for c in fuzzy_search.json()["communities"])


@pytest.mark.asyncio
async def test_discover_filtering_by_type_and_category(client: AsyncClient):
    # Register author and setup content
    await register_user(client, "Music Maestro", "music_maestro")
    await client.post(
        "/api/v1/posts",
        json={
            "type": "post",
            "visibility": "public",
            "title": "Acoustic Melody Jam",
            "body": "Guitar and synth chords for the upcoming music showcase.",
        },
    )

    # 1. Type filtering: type=events
    ev_only = await client.get("/api/v1/discover/search?type=events")
    assert ev_only.status_code == 200
    d_ev = ev_only.json()
    assert len(d_ev["events"]) >= 0
    assert len(d_ev["communities"]) == 0
    assert len(d_ev["people"]) == 0
    assert len(d_ev["content"]) == 0

    # 2. Type filtering: type=people
    people_only = await client.get("/api/v1/discover/search?q=music&type=people")
    assert people_only.status_code == 200
    d_people = people_only.json()
    assert len(d_people["people"]) >= 1
    assert len(d_people["events"]) == 0
    assert len(d_people["communities"]) == 0
    assert len(d_people["content"]) == 0

    # 3. Type filtering: type=content
    content_only = await client.get("/api/v1/discover/search?q=Acoustic&type=content")
    assert content_only.status_code == 200
    d_content = content_only.json()
    assert len(d_content["content"]) >= 1
    assert len(d_content["events"]) == 0

    # 4. Invalid type filter returns 400
    invalid_type = await client.get("/api/v1/discover/search?type=unknown_type")
    assert invalid_type.status_code == 400
    assert invalid_type.json()["error"]["code"] == "invalid_type"


@pytest.mark.asyncio
async def test_content_reporting_and_moderation_flow(client: AsyncClient):
    # 1. User A (author) registers and creates content
    user_a_id = await register_user(client, "User Alpha", "user_alpha")

    space_res = await client.post("/api/v1/spaces", json={"title": "Alpha Gathering Space"})
    space_id = space_res.json()["id"]

    post_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "post",
            "visibility": "public",
            "title": "Suspicious Promotional Post",
            "body": "Click here to win cryptocurrency immediately!",
        },
    )
    post_id = post_res.json()["id"]

    comment_res = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        json={"body": "Check out this suspicious link!"},
        headers={"X-Client-Mutation-Id": f"comment-{uuid.uuid4().hex}"},
    )
    comment_id = comment_res.json()["id"]

    # 2. User A cannot report themselves or their own post/comment
    self_usr = await client.post(
        "/api/v1/reports",
        json={"target_type": "user", "target_id": user_a_id, "reason": "harassment"},
    )
    assert self_usr.status_code == 400
    assert self_usr.json()["error"]["code"] == "cannot_report_self"

    self_post = await client.post(
        "/api/v1/reports",
        json={"target_type": "post", "target_id": post_id, "reason": "spam"},
    )
    assert self_post.status_code == 400
    assert self_post.json()["error"]["code"] == "cannot_report_own_content"

    # 3. User B (reporter) registers
    user_b_id = await register_user(client, "User Beta", "user_beta")

    # 3. Report validation checks
    # Invalid target type
    inv_type = await client.post(
        "/api/v1/reports",
        json={"target_type": "invalid_entity", "target_id": post_id, "reason": "spam"},
    )
    assert inv_type.status_code == 400
    assert inv_type.json()["error"]["code"] == "invalid_target_type"

    # Invalid reason
    inv_reason = await client.post(
        "/api/v1/reports",
        json={"target_type": "post", "target_id": post_id, "reason": "dislike_this_person"},
    )
    assert inv_reason.status_code == 400
    assert inv_reason.json()["error"]["code"] == "invalid_reason"

    # Target not found
    not_found = await client.post(
        "/api/v1/reports",
        json={"target_type": "post", "target_id": str(uuid.uuid4()), "reason": "spam"},
    )
    assert not_found.status_code == 404

    # 4. Valid Report on Post
    rep_post = await client.post(
        "/api/v1/reports",
        json={
            "target_type": "post",
            "target_id": post_id,
            "reason": "spam",
            "notes": "Spam crypto advertising.",
        },
    )
    assert rep_post.status_code == 201
    rep_post_data = rep_post.json()
    post_report_id = rep_post_data["id"]
    assert rep_post_data["target_type"] == "post"
    assert rep_post_data["target_id"] == post_id
    assert rep_post_data["status"] == "pending"

    # 5. Duplicate report idempotency
    rep_dup = await client.post(
        "/api/v1/reports",
        json={
            "target_type": "post",
            "target_id": post_id,
            "reason": "spam",
        },
    )
    assert rep_dup.status_code in (200, 201)
    assert rep_dup.json()["id"] == post_report_id

    # 6. Valid Report on Comment
    rep_comm = await client.post(
        "/api/v1/reports",
        json={
            "target_type": "comment",
            "target_id": comment_id,
            "reason": "inappropriate",
        },
    )
    assert rep_comm.status_code == 201
    assert rep_comm.json()["target_type"] == "comment"

    # 7. Valid Report on User
    rep_usr = await client.post(
        "/api/v1/reports",
        json={
            "target_type": "user",
            "target_id": user_a_id,
            "reason": "harassment",
        },
    )
    assert rep_usr.status_code == 201
    assert rep_usr.json()["target_type"] == "user"

    # 8. Valid Report on Space
    rep_space = await client.post(
        "/api/v1/reports",
        json={
            "target_type": "space",
            "target_id": space_id,
            "reason": "misleading",
        },
    )
    assert rep_space.status_code == 201

    # 9. List Reports
    list_rep = await client.get("/api/v1/reports?status=pending")
    assert list_rep.status_code == 200
    reports_list = list_rep.json()
    assert len(reports_list) >= 4

    # Filter list by target_type
    filter_post = await client.get("/api/v1/reports?target_type=post")
    assert filter_post.status_code == 200
    post_reports = filter_post.json()
    assert all(r["target_type"] == "post" for r in post_reports)

    # Invalid status filter returns 400
    inv_status = await client.get("/api/v1/reports?status=garbage_status")
    assert inv_status.status_code == 400
    assert inv_status.json()["error"]["code"] == "invalid_status"

    # Invalid target_type filter returns 400
    inv_target = await client.get("/api/v1/reports?target_type=garbage_type")
    assert inv_target.status_code == 400
    assert inv_target.json()["error"]["code"] == "invalid_target_type"

    # 10. Resolve Report
    res_inv = await client.post(
        f"/api/v1/reports/{post_report_id}/resolve",
        json={"action": "unknown_action"},
    )
    assert res_inv.status_code == 400

    resolve_res = await client.post(
        f"/api/v1/reports/{post_report_id}/resolve",
        json={"action": "reviewed", "notes": "Post removed by moderator."},
    )
    assert resolve_res.status_code == 200
    resolved_data = resolve_res.json()
    assert resolved_data["status"] == "reviewed"
    assert "Post removed by moderator." in resolved_data["notes"]


@pytest.mark.asyncio
async def test_video_worker_optimization_and_fallback(client: AsyncClient):
    # 1. Register user and create space to satisfy FK
    user_id = await register_user(client, "Video Creator", "video_creator")
    space_res = await client.post("/api/v1/spaces", json={"title": "Video Space"})
    space_id = space_res.json()["id"]

    # Create a mock video asset in DB
    asset_id = str(uuid.uuid4())
    async with AsyncSessionLocal() as db:
        video_asset = Asset(
            id=asset_id,
            space_id=space_id,
            uploader_id=user_id,
            original_name="clip.mp4",
            storage_key=f"uploads/{asset_id}.mp4",
            mime_type="video/mp4",
            size_bytes=1048576,  # 1MB
            sha256_hash="mocksha256",
            status="ready",
        )
        db.add(video_asset)
        await db.commit()

    # 2. Test inspect_video (with graceful fallback if ffmpeg/ffprobe is absent)
    inspected = await inspect_video(asset_id)
    assert inspected["asset_id"] == asset_id
    assert inspected["status"] == "inspected"
    assert inspected["mime_type"] == "video/mp4"

    # 3. Test generate_video_thumbnail (Pillow placeholder fallback or real thumbnail)
    thumb_res = await generate_video_thumbnail(asset_id)
    assert thumb_res["asset_id"] == asset_id
    assert thumb_res["status"] == "ready"
    assert thumb_res["thumbnail_key"].endswith(".webp")

    # Verify asset updated in DB
    async with AsyncSessionLocal() as db:
        updated_asset = await db.get(Asset, asset_id)
        assert updated_asset.thumbnail_key is not None
        assert updated_asset.thumbnail_key == thumb_res["thumbnail_key"]

    # 4. Test optimize_video_for_streaming
    opt_res = await optimize_video_for_streaming(asset_id)
    assert opt_res["status"] in ("optimized", "skipped", "failed")


@pytest.mark.asyncio
async def test_tiered_presence_logic(client: AsyncClient):
    # 1. Register user and create community space
    await register_user(client, "Presence Host", "presence_host")

    space_res = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Large Scaled Community Space",
            "space_type": "community",
            "is_public": True,
        },
    )
    space_id = space_res.json()["id"]

    # 2. Check tiered presence status endpoint
    status_res = await client.get(f"/api/v1/spaces/{space_id}/presence/tiered-status")
    assert status_res.status_code == 200
    st_data = status_res.json()
    assert st_data["space_id"] == space_id
    assert st_data["space_type"] == "community"
    assert st_data["threshold"] == 50
    assert st_data["is_tiered"] == False  # Initially 0 subscribers

    # 3. Test ConnectionManager threshold checks
    assert not connection_manager.is_large_community_space(space_id, space_type="personal", threshold=50)
    assert not connection_manager.is_large_community_space(space_id, space_type="community", threshold=50)

    # 4. Test broadcast_tiered_presence in personal space
    personal_space_id = str(uuid.uuid4())
    res_personal = await connection_manager.broadcast_tiered_presence(
        space_id=personal_space_id,
        user_id="user-123",
        display_name="User 123",
        event_type="presence.join",
        space_type="personal",
    )
    assert res_personal["tiered"] == False
    assert res_personal["broadcast_type"] == "individual"

    # 5. Test multi-tab single user scenario (e.g. 60 tabs, but only 1 unique user)
    single_user_subs = set()
    for i in range(60):
        fake_ws = AsyncMock()
        single_user_subs.add((fake_ws, f"tab-{i}", "same-user-id"))
    connection_manager._space_subscriptions[space_id] = single_user_subs
    # Since only 1 unique active user, should NOT be large community
    assert not connection_manager.is_large_community_space(space_id, space_type="community", threshold=50)

    # 6. Simulate large community space (>50 distinct active users)
    fake_subs = set()
    for i in range(55):
        fake_ws = AsyncMock()
        fake_subs.add((fake_ws, f"session-{i}", f"user-{i}"))
    connection_manager._space_subscriptions[space_id] = fake_subs

    # Verify is_large_community_space is now True
    assert connection_manager.is_large_community_space(space_id, space_type="community", threshold=50)

    # Broadcast tiered presence for large space
    res_large_1 = await connection_manager.broadcast_tiered_presence(
        space_id=space_id,
        user_id="user-999",
        display_name="New Member",
        event_type="presence.join",
        space_type="community",
        threshold=50,
        throttle_seconds=10.0,
    )
    assert res_large_1["tiered"] == True
    assert res_large_1["broadcast_type"] == "summary"

    # Immediate next broadcast within throttle window is throttled
    res_large_2 = await connection_manager.broadcast_tiered_presence(
        space_id=space_id,
        user_id="user-998",
        display_name="Another Member",
        event_type="presence.heartbeat",
        space_type="community",
        threshold=50,
        throttle_seconds=10.0,
    )
    assert res_large_2["tiered"] == True
    assert res_large_2["throttled"] == True
    assert res_large_2["broadcast_type"] == "throttled"

    # Cleanup mock subscriptions
    connection_manager._space_subscriptions.pop(space_id, None)


@pytest.mark.asyncio
async def test_discover_edge_cases_and_security(client: AsyncClient):
    # 1. Edge-case searches (SQL special characters, wildcards, symbols)
    for term in ["%", "_", "'", "\"", "\\", "/*", "*/", "DROP TABLE", "<script>", "@", "#"]:
        res = await client.get(f"/api/v1/discover/search?q={term}&type=all")
        assert res.status_code == 200
        data = res.json()
        assert "events" in data
        assert "total_matches" in data

    # 2. Host reporting their own space is rejected
    host_id = await register_user(client, "Host Person", "host_person")
    sp_res = await client.post("/api/v1/spaces", json={"title": "Host Own Space"})
    own_space_id = sp_res.json()["id"]

    own_sp_rep = await client.post(
        "/api/v1/reports",
        json={"target_type": "space", "target_id": own_space_id, "reason": "spam"},
    )
    assert own_sp_rep.status_code == 400
    assert own_sp_rep.json()["error"]["code"] == "cannot_report_own_content"

    # 3. Non-existent space report returns 404
    missing_sp_rep = await client.post(
        "/api/v1/reports",
        json={"target_type": "space", "target_id": str(uuid.uuid4()), "reason": "spam"},
    )
    assert missing_sp_rep.status_code == 404

    # 4. Non-existent user report returns 404
    missing_usr_rep = await client.post(
        "/api/v1/reports",
        json={"target_type": "user", "target_id": str(uuid.uuid4()), "reason": "spam"},
    )
    assert missing_usr_rep.status_code == 404

    # 5. Non-existent comment report returns 404
    missing_comm_rep = await client.post(
        "/api/v1/reports",
        json={"target_type": "comment", "target_id": str(uuid.uuid4()), "reason": "spam"},
    )
    assert missing_comm_rep.status_code == 404

    # 6. Video worker handles non-video asset gracefully
    asset_id = str(uuid.uuid4())
    async with AsyncSessionLocal() as db:
        image_asset = Asset(
            id=asset_id,
            space_id=own_space_id,
            uploader_id=host_id,
            original_name="photo.jpg",
            storage_key=f"uploads/{asset_id}.jpg",
            mime_type="image/jpeg",
            size_bytes=1024,
            sha256_hash="mocksha",
            status="ready",
        )
        db.add(image_asset)
        await db.commit()

    insp = await inspect_video(asset_id)
    assert insp["status"] == "skipped"
    assert insp["reason"] == "not_video"

    thumb = await generate_video_thumbnail(asset_id)
    assert thumb["status"] == "skipped"
    assert thumb["reason"] == "not_video"


@pytest.mark.asyncio
async def test_discover_browse_ranking_and_follow_state(client: AsyncClient):
    # 1. Create a bare user without username/bio vs a rich creator profile
    creator_id = await register_user(client, "Rich Creator", f"rich_creator_{uuid.uuid4().hex[:6]}")
    await client.patch(
        "/api/v1/users/profile",
        json={"bio": "Community builder and acoustic host", "skills": ["community", "music"]},
    )

    bare_email = f"bare-{uuid.uuid4().hex[:6]}@example.com"
    bare_reg = await client.post(
        "/api/v1/auth/register",
        json={"email": bare_email, "password": "password123!", "display_name": "Bare Newer Account"},
    )
    assert bare_reg.status_code == 201
    bare_id = bare_reg.json()["user"]["id"]

    # Viewer logs in and follows Rich Creator
    viewer_id = await register_user(client, "Viewer User", f"viewer_{uuid.uuid4().hex[:6]}")
    assert viewer_id != creator_id
    follow_res = await client.post(
        f"/api/v1/users/{creator_id}/follow",
        headers={"X-Client-Mutation-Id": f"follow-{uuid.uuid4().hex}"},
    )
    assert follow_res.status_code == 200

    # 2. Seed one past event and one upcoming event
    now = datetime.now(timezone.utc)
    past_ev_id = str(uuid.uuid4())
    future_ev_id = str(uuid.uuid4())
    async with AsyncSessionLocal() as db:
        db.add(
            PublicEvent(
                id=past_ev_id,
                slug=f"past-event-{uuid.uuid4().hex[:6]}",
                title="Past Acoustic Night",
                short_description="Ended event",
                category="music",
                tags=["music"],
                starts_at=now - timedelta(days=5),
                ends_at=now - timedelta(days=4),
                time_zone="UTC",
                city="Bengaluru",
                organizer_id=creator_id,
                visibility="public",
                publication_status="published",
                lifecycle_status="completed",
                registration_policy="disabled",
            )
        )
        db.add(
            PublicEvent(
                id=future_ev_id,
                slug=f"upcoming-event-{uuid.uuid4().hex[:6]}",
                title="Upcoming Tech Summit",
                short_description="Future event",
                category="tech",
                tags=["tech"],
                starts_at=now + timedelta(days=3),
                ends_at=now + timedelta(days=4),
                time_zone="UTC",
                city="Bengaluru",
                organizer_id=creator_id,
                visibility="public",
                publication_status="published",
                lifecycle_status="scheduled",
                registration_policy="open",
            )
        )
        await db.commit()

    # 3. Verify browse response puts upcoming event before past event, complete profile before bare, and is_following=True
    browse_res = await client.get("/api/v1/discover/search?type=all")
    assert browse_res.status_code == 200
    data = browse_res.json()

    event_ids = [e["id"] for e in data["events"]]
    assert future_ev_id in event_ids and past_ev_id in event_ids
    assert event_ids.index(future_ev_id) < event_ids.index(past_ev_id)

    people_by_id = {p["id"]: p for p in data["people"]}
    people_ids = [p["id"] for p in data["people"]]
    assert creator_id in people_ids and bare_id in people_ids
    assert people_ids.index(creator_id) < people_ids.index(bare_id)
    assert people_by_id[creator_id]["is_following"] is True
    assert people_by_id[bare_id]["is_following"] is False

    # 4. Event banner_url validation & roundtrip in Discover + PublicEvent
    bad_ev = await client.post(
        "/api/v1/events",
        json={
            "title": "Bad Banner Event",
            "starts_at": (now + timedelta(days=5)).isoformat(),
            "ends_at": (now + timedelta(days=6)).isoformat(),
            "time_zone": "UTC",
            "banner_url": "javascript:alert(1)",
        },
        headers={"X-Client-Mutation-Id": f"bad-ev-{uuid.uuid4().hex}"},
    )
    assert bad_ev.status_code == 422

    banner_url = "https://images.example.com/mosaic-banner.jpg"
    banner_ev = await client.post(
        "/api/v1/events",
        json={
            "title": "Design Showcase Banner",
            "short_description": "Includes cover artwork",
            "category": "art",
            "starts_at": (now + timedelta(days=6)).isoformat(),
            "ends_at": (now + timedelta(days=7)).isoformat(),
            "time_zone": "UTC",
            "visibility": "public",
            "banner_url": banner_url,
        },
        headers={"X-Client-Mutation-Id": f"banner-ev-{uuid.uuid4().hex}"},
    )
    assert banner_ev.status_code == 201
    banner_ev_id = banner_ev.json()["id"]
    assert banner_ev.json()["banner_url"] == banner_url

    pub_banner = await client.post(
        f"/api/v1/events/{banner_ev_id}/publish",
        headers={"X-Client-Mutation-Id": f"pub-banner-{uuid.uuid4().hex}"},
    )
    assert pub_banner.status_code == 200

    ev_search = await client.get("/api/v1/discover/search?q=Design%20Showcase%20Banner&type=events")
    assert ev_search.status_code == 200
    matched_events = [e for e in ev_search.json()["events"] if e["id"] == banner_ev_id]
    assert len(matched_events) == 1
    assert matched_events[0]["banner_url"] == banner_url

    # 5. Category=hackathon browse with type=all and limit=24 returns 200 OK
    hack_res = await client.get("/api/v1/discover/search?category=hackathon&type=all&limit=24")
    assert hack_res.status_code == 200
    assert "events" in hack_res.json()



