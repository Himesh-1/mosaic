import pytest
import uuid
from datetime import datetime, timezone, timedelta
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_recall_search_across_artifacts_and_assets(client: AsyncClient):
    # 1. Register host and create space
    email = f"host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Recall Host"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Himalayan Expedition 2026", "template": "adventure"},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 2. Add a message artifact (e.g. gate pass code)
    msg_resp = await client.post(
        f"/api/v1/spaces/{space_id}/messages",
        json={
            "text": "Remember the gate pass code is 4920 for the basecamp entry.",
        },
    )
    assert msg_resp.status_code == 201

    # 3. Add a checklist artifact
    task_resp = await client.post(
        f"/api/v1/spaces/{space_id}/checklists",
        json={
            "title": "Trail Supplies",
            "items": ["Buy premium coffee beans and snacks for trail"],
        },
    )
    assert task_resp.status_code == 201

    # 4. Add a schedule item via Event OS endpoint
    now = datetime.now(timezone.utc)
    sched_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/schedule",
        json={
            "title": "Opening Keynote & Route Briefing",
            "description": "Briefing begins at alpine hut",
            "start_time": (now + timedelta(hours=1)).isoformat(),
            "end_time": (now + timedelta(hours=2)).isoformat(),
            "location_name": "Basecamp Pavilion",
        },
    )
    assert sched_resp.status_code == 201

    # 5. Add a Knowledge Item via Collective Brain endpoint
    brain_resp = await client.post(
        f"/api/v1/spaces/{space_id}/brain/items",
        json={
            "title": "Basecamp Wifi Access Credentials",
            "category": "reference",
            "content": "SSID: MountainResort, Key: alpine2026",
            "tags": ["wifi", "credentials", "basecamp"],
        },
    )
    assert brain_resp.status_code == 201

    # 6. Test Recall search for "gate pass code"
    search_code = await client.get(f"/api/v1/spaces/{space_id}/recall/search?q=gate pass code")
    assert search_code.status_code == 200
    res_code = search_code.json()
    assert res_code["total_count"] >= 1
    assert any("4920" in r["title"] or "4920" in (r.get("snippet") or "") for r in res_code["results"])
    assert res_code["grounded_summary"] is not None
    assert "4920" in res_code["grounded_summary"]
    # Verify provenance
    top_hit = res_code["results"][0]
    assert top_hit["provenance_url"].startswith(f"/spaces/{space_id}")
    assert top_hit["confidence_score"] > 0.0

    # 7. Test Recall search for "coffee beans"
    search_coffee = await client.get(f"/api/v1/spaces/{space_id}/recall/search?q=coffee beans")
    assert search_coffee.status_code == 200
    res_coffee = search_coffee.json()
    assert res_coffee["total_count"] >= 1
    assert any("coffee" in (r["title"] + " " + r.get("snippet", "")).lower() for r in res_coffee["results"])

    # 8. Test Recall search for "alpine2026"
    search_wifi = await client.get(f"/api/v1/spaces/{space_id}/recall/search?q=alpine2026")
    assert search_wifi.status_code == 200
    res_wifi = search_wifi.json()
    assert res_wifi["total_count"] >= 1
    assert any(r["source_type"] == "knowledge_item" for r in res_wifi["results"])

    # 9. Test filtering by source_type
    filtered_search = await client.get(f"/api/v1/spaces/{space_id}/recall/search?q=basecamp&source_type=knowledge_item")
    assert filtered_search.status_code == 200
    res_filt = filtered_search.json()
    for r in res_filt["results"]:
        assert r["source_type"] == "knowledge_item"

    # 10. Test validation: empty query
    empty_resp = await client.get(f"/api/v1/spaces/{space_id}/recall/search?q=")
    assert empty_resp.status_code == 422 or empty_resp.status_code == 400


@pytest.mark.asyncio
async def test_collective_brain_lifecycle(client: AsyncClient):
    # 1. Register host and create space
    email = f"host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Brain Curator"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Hackathon Brain Space", "template": "hackathon"},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 2. Create Knowledge Item (explicit decision/note)
    item_req = {
        "title": "Official Project Repository URL",
        "category": "link",
        "content": "Repository is hosted at https://github.com/mosaic/mosaic-collective",
        "tags": ["repo", "github", "vcs"],
    }
    create_resp = await client.post(f"/api/v1/spaces/{space_id}/brain/items", json=item_req)
    assert create_resp.status_code == 201
    item_data = create_resp.json()
    item_id = item_data["id"]
    assert item_data["title"] == "Official Project Repository URL"
    assert item_data["category"] == "link"
    assert item_data["is_confirmed"] is True
    assert "github" in item_data["tags"]

    # 3. List Knowledge Items
    list_resp = await client.get(f"/api/v1/spaces/{space_id}/brain/items")
    assert list_resp.status_code == 200
    items = list_resp.json()
    assert len(items) == 1
    assert items[0]["id"] == item_id

    # 4. Filter by category
    link_list = await client.get(f"/api/v1/spaces/{space_id}/brain/items?category=link")
    assert link_list.status_code == 200
    assert len(link_list.json()) == 1

    empty_cat_list = await client.get(f"/api/v1/spaces/{space_id}/brain/items?category=decision")
    assert empty_cat_list.status_code == 200
    assert len(empty_cat_list.json()) == 0

    # 5. Update Knowledge Item
    update_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/brain/items/{item_id}",
        json={
            "content": "Updated repo URL: https://github.com/mosaic/mosaic-v2",
            "tags": ["repo", "github", "v2"],
        },
    )
    assert update_resp.status_code == 200
    updated = update_resp.json()
    assert "mosaic-v2" in updated["content"]
    assert "v2" in updated["tags"]

    # 6. Delete Knowledge Item
    del_resp = await client.delete(f"/api/v1/spaces/{space_id}/brain/items/{item_id}")
    assert del_resp.status_code == 200

    # Verify listing is now empty
    list_after_del = await client.get(f"/api/v1/spaces/{space_id}/brain/items")
    assert list_after_del.status_code == 200
    assert len(list_after_del.json()) == 0


@pytest.mark.asyncio
async def test_memorybox_curation_and_export(client: AsyncClient):
    # 1. Register host and create space
    email = f"host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Memory Curator"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Graduation Celebration 2026", "template": "celebration"},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 2. Create Memory Collection
    create_coll_resp = await client.post(
        f"/api/v1/spaces/{space_id}/memorybox/collections",
        json={
            "title": "Ceremony Highlights",
            "description": "Curated selection of best photos, speeches, and milestones",
            "visibility": "space",
            "items": [
                {
                    "item_id": str(uuid.uuid4()),
                    "type": "message",
                    "title": "Valedictorian Speech Quote",
                    "description": "Never stop building together.",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "caption": "Opening ceremony closing remarks",
                },
                {
                    "item_id": str(uuid.uuid4()),
                    "type": "photo",
                    "title": "Group Cap Toss",
                    "description": "All 15 members throwing caps on the quad.",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "caption": "Sunny afternoon outside the hall",
                },
            ],
        },
    )
    assert create_coll_resp.status_code == 201
    coll_data = create_coll_resp.json()
    coll_id = coll_data["id"]
    assert coll_data["title"] == "Ceremony Highlights"
    assert coll_data["item_count"] == 2
    assert len(coll_data["items"]) == 2

    # 3. List Memory Collections
    list_resp = await client.get(f"/api/v1/spaces/{space_id}/memorybox/collections")
    assert list_resp.status_code == 200
    collections = list_resp.json()
    assert len(collections) == 1
    assert collections[0]["id"] == coll_id

    # 4. Get specific collection
    get_resp = await client.get(f"/api/v1/spaces/{space_id}/memorybox/collections/{coll_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["title"] == "Ceremony Highlights"

    # 5. Update collection
    update_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/memorybox/collections/{coll_id}",
        json={"title": "Official Ceremony Highlights (Expanded)"},
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["title"] == "Official Ceremony Highlights (Expanded)"

    # 6. Export sanitized collection
    export_resp = await client.get(f"/api/v1/spaces/{space_id}/memorybox/collections/{coll_id}/export")
    assert export_resp.status_code == 200
    export_data = export_resp.json()
    assert export_data["collection_id"] == coll_id
    assert export_data["space_title"] == "Graduation Celebration 2026"
    assert export_data["item_count"] == 2
    assert export_data["export_format"] == "json"
    assert len(export_data["items"]) == 2

    # 7. Delete collection
    del_resp = await client.delete(f"/api/v1/spaces/{space_id}/memorybox/collections/{coll_id}")
    assert del_resp.status_code == 200

    # Verify listing is empty
    list_after = await client.get(f"/api/v1/spaces/{space_id}/memorybox/collections")
    assert list_after.status_code == 200
    assert len(list_after.json()) == 0


@pytest.mark.asyncio
async def test_cross_space_isolation_and_authorization(client: AsyncClient):
    # Register User A and create Space A
    email_a = f"usera_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_a, "password": "password1234", "display_name": "User Alpha"},
    )
    space_a_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Space Alpha Secret", "template": "gathering"},
    )
    space_a_id = space_a_resp.json()["id"]

    # User A adds a secret knowledge item
    await client.post(
        f"/api/v1/spaces/{space_a_id}/brain/items",
        json={
            "title": "Vault combination",
            "category": "secret",
            "content": "Secret code is 998877",
        },
    )

    # Register User B (automatically logs in as User B)
    email_b = f"userb_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_b, "password": "password1234", "display_name": "User Beta"},
    )

    # User B attempts to access Space A Recall
    recall_resp = await client.get(f"/api/v1/spaces/{space_a_id}/recall/search?q=Vault")
    assert recall_resp.status_code == 403

    # User B attempts to access Space A Brain items
    brain_resp = await client.get(f"/api/v1/spaces/{space_a_id}/brain/items")
    assert brain_resp.status_code == 403

    # User B attempts to access Space A MemoryBox
    memory_resp = await client.get(f"/api/v1/spaces/{space_a_id}/memorybox/collections")
    assert memory_resp.status_code == 403


async def test_recall_search_poll_option_correctness(client: AsyncClient):
    """Regression test for Work Package 2: Poll option details in Recall search."""
    # 1. Register Host
    email = f"recall_poll_host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Poll Recall Host"},
    )

    # 2. Create Space
    s_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Camp Planning Space", "template": "gathering"},
    )
    space_id = s_resp.json()["id"]

    # 3. Create Poll with distinct options
    poll_resp = await client.post(
        f"/api/v1/spaces/{space_id}/polls",
        json={
            "question": "What is our primary campsite location?",
            "options": ["Eagle Peak Meadow", "Lake Shore Ridge", "Pine Valley Pass"],
            "allow_multiple": False,
        },
    )
    assert poll_resp.status_code == 201
    poll_data = poll_resp.json()
    poll_id = poll_data["id"]
    first_opt_id = poll_data["content"]["options"][0]["id"]

    # 4. Cast a vote on the first option
    vote_resp = await client.post(
        f"/api/v1/spaces/{space_id}/polls/{poll_id}/vote",
        json={"option_ids": [first_opt_id]},
    )
    assert vote_resp.status_code == 200

    # 5. Search Recall by question keyword "campsite"
    search_q = await client.get(f"/api/v1/spaces/{space_id}/recall/search?q=campsite")
    assert search_q.status_code == 200
    res_data = search_q.json()
    assert res_data["total_matches"] >= 1
    poll_match = next((m for m in res_data["results"] if m["source_id"] == poll_id), None)
    assert poll_match is not None
    assert "Eagle Peak Meadow" in poll_match["snippet"]
    assert "Lake Shore Ridge" in poll_match["snippet"]
    assert "Pine Valley Pass" in poll_match["snippet"]
    assert "1 vote" in poll_match["snippet"]
    assert "tab=organize" in poll_match["provenance_url"]

    # 6. Search Recall by option text "Lake Shore Ridge"
    search_opt = await client.get(f"/api/v1/spaces/{space_id}/recall/search?q=Lake Shore Ridge")
    assert search_opt.status_code == 200
    res_opt_data = search_opt.json()
    assert res_opt_data["total_matches"] >= 1
    poll_opt_match = next((m for m in res_opt_data["results"] if m["source_id"] == poll_id), None)
    assert poll_opt_match is not None
    assert poll_opt_match["source_type"] == "poll"

    # 7. Create Checklist and verify non-poll artifact recall
    chk_resp = await client.post(
        f"/api/v1/spaces/{space_id}/checklists",
        json={
            "title": "Camp Gear List",
            "items": ["Water filter kit", "Thermal sleeping bag"],
        },
    )
    assert chk_resp.status_code == 201
    chk_id = chk_resp.json()["id"]

    search_chk = await client.get(f"/api/v1/spaces/{space_id}/recall/search?q=Water filter")
    assert search_chk.status_code == 200
    chk_match = next((m for m in search_chk.json()["results"] if m["source_id"] == chk_id), None)
    assert chk_match is not None
    assert chk_match["source_type"] == "checklist"
    assert "Water filter kit" in chk_match["snippet"]
    assert "tab=organize" in chk_match["provenance_url"]

