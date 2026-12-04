import pytest
from httpx import AsyncClient
from apps.api.src.services.conflict import merge_checklist_3way, apply_poll_vote_union


@pytest.mark.asyncio
async def test_checklist_3way_merge_unit():
    """Unit test 3-way checklist merge preserves tombstones and merges concurrent additions."""
    base_items = [
        {"id": "1", "text": "Pack tent", "completed": False},
        {"id": "2", "text": "Buy food", "completed": False},
    ]

    # Client A toggles item 1 and adds item 3
    client_a_items = [
        {"id": "1", "text": "Pack tent", "completed": True, "completed_by": "user-a"},
        {"id": "2", "text": "Buy food", "completed": False},
        {"id": "3", "text": "Bring stove", "completed": False},
    ]

    # Client B deletes item 2 (tombstone) and adds item 4
    client_b_items = [
        {"id": "1", "text": "Pack tent", "completed": False},
        {"id": "2", "text": "Buy food", "completed": False, "is_deleted": True, "deleted_at": "2026-10-10T00:00:00Z"},
        {"id": "4", "text": "Water bottles", "completed": False},
    ]

    merged = merge_checklist_3way(client_a_items, base_items, client_b_items)

    ids = [it["id"] for it in merged]
    assert "1" in ids
    assert "2" in ids
    assert "3" in ids
    assert "4" in ids

    # Item 1 should have Client A's completion
    item_1 = next(it for it in merged if it["id"] == "1")
    assert item_1["completed"] is True

    # Item 2 should preserve tombstone deletion
    item_2 = next(it for it in merged if it["id"] == "2")
    assert item_2["is_deleted"] is True


@pytest.mark.asyncio
async def test_space_entity_version_and_occ(client: AsyncClient):
    """Test space entity version tracking, OCC conflict detection, and idempotency."""
    # 1. Register Host
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "host_occ@test.com", "password": "password123", "display_name": "Host OCC"},
    )
    assert reg_resp.status_code == 201

    # 2. Create Space -> initial version = 1
    create_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Camping 2026", "template": "hangout"},
    )
    assert create_resp.status_code == 201
    space_data = create_resp.json()
    space_id = space_data["id"]
    assert space_data["version"] == 1

    # 3. Update Space with base_version=1 -> version becomes 2
    update_resp = await client.patch(
        f"/api/v1/spaces/{space_id}",
        json={"title": "Camping Trip 2026", "base_version": 1},
    )
    assert update_resp.status_code == 200
    updated_data = update_resp.json()
    assert updated_data["version"] == 2
    assert updated_data["title"] == "Camping Trip 2026"

    # 4. Concurrent update with stale base_version=1 and conflicting title -> 409 Conflict
    conflict_resp = await client.patch(
        f"/api/v1/spaces/{space_id}",
        json={"title": "Cabin Trip 2026", "base_version": 1},
    )
    assert conflict_resp.status_code == 409
    conflict_json = conflict_resp.json()
    assert conflict_json["error"]["code"] == "version_conflict"
    assert conflict_json["error"]["details"]["current_version"] == 2
    assert conflict_json["error"]["details"]["base_version"] == 1

    # 5. Idempotent replay with same mutation key
    mutation_id = "space-mut-001"
    mut_resp1 = await client.patch(
        f"/api/v1/spaces/{space_id}",
        headers={"X-Client-Mutation-Id": mutation_id},
        json={"description": "Packing list & campfire"},
    )
    assert mut_resp1.status_code == 200
    v3 = mut_resp1.json()["version"]

    # Replay identical payload
    mut_resp2 = await client.patch(
        f"/api/v1/spaces/{space_id}",
        headers={"X-Client-Mutation-Id": mutation_id},
        json={"description": "Packing list & campfire"},
    )
    assert mut_resp2.status_code == 200
    assert mut_resp2.json()["version"] == v3  # Not double incremented!


@pytest.mark.asyncio
async def test_message_occ_conflict_and_tombstones(client: AsyncClient):
    """Test message OCC version check, 409 conflict, and soft deletion tombstone."""
    # 1. Register & Create Space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "alice_sync@test.com", "password": "password123", "display_name": "Alice"},
    )
    s_resp = await client.post("/api/v1/spaces", json={"title": "Alice Space"})
    space_id = s_resp.json()["id"]

    # 2. Create Message -> version = 1
    msg_resp = await client.post(
        f"/api/v1/spaces/{space_id}/messages",
        json={"text": "Initial message text"},
    )
    assert msg_resp.status_code == 201
    msg_data = msg_resp.json()
    msg_id = msg_data["id"]
    assert msg_data["version"] == 1

    # 3. Edit Message with base_version=1 -> version = 2
    edit_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/messages/{msg_id}",
        json={"text": "Updated message text", "base_version": 1},
    )
    assert edit_resp.status_code == 200
    assert edit_resp.json()["version"] == 2

    # 4. Concurrent edit with stale base_version=1 -> 409 Conflict
    stale_edit_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/messages/{msg_id}",
        json={"text": "Conflicting offline edit", "base_version": 1},
    )
    assert stale_edit_resp.status_code == 409
    err_body = stale_edit_resp.json()
    assert err_body["error"]["code"] == "version_conflict"

    # 5. Delete Message -> tombstone version bump
    del_resp = await client.delete(f"/api/v1/spaces/{space_id}/messages/{msg_id}")
    assert del_resp.status_code == 204

    # Verify activity event has tombstone payload and bumped version
    act_resp = await client.get(f"/api/v1/spaces/{space_id}/activity")
    assert act_resp.status_code == 200
    events = act_resp.json()["events"]
    del_event = next(e for e in events if e["type"] == "message.deleted")
    assert del_event["data"]["is_deleted"] is True
    assert del_event["data"]["version"] == 3


@pytest.mark.asyncio
async def test_checklist_tombstones_and_safe_rejection(client: AsyncClient):
    """Test checklist item deletion tombstone and rejection of stale modifications."""
    await client.post(
        "/api/v1/auth/register",
        json={"email": "bob_sync@test.com", "password": "password123", "display_name": "Bob"},
    )
    s_resp = await client.post("/api/v1/spaces", json={"title": "Checklist Space"})
    space_id = s_resp.json()["id"]

    # 1. Create Checklist with 2 items
    chk_resp = await client.post(
        f"/api/v1/spaces/{space_id}/checklists",
        json={"title": "Trip Essentials", "items": ["Tents", "Lanterns"]},
    )
    assert chk_resp.status_code == 201
    checklist_id = chk_resp.json()["id"]
    assert chk_resp.json()["version"] == 1

    # 2. Toggle Item 1 -> version = 2
    toggle_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/checklists/{checklist_id}/items/1",
        json={"completed": True, "base_version": 1},
    )
    assert toggle_resp.status_code == 200
    assert toggle_resp.json()["version"] == 2

    # 3. Delete Item 2 via tombstone endpoint -> version = 3
    del_item_resp = await client.delete(
        f"/api/v1/spaces/{space_id}/checklists/{checklist_id}/items/2",
    )
    assert del_item_resp.status_code == 200
    del_data = del_item_resp.json()
    assert del_data["version"] == 3
    item_2 = next(it for it in del_data["content"]["items"] if it["id"] == "2")
    assert item_2["is_deleted"] is True
    assert "deleted_at" in item_2

    # 4. Stale offline client tries to toggle deleted item 2 -> 409 item_deleted_conflict
    stale_toggle_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/checklists/{checklist_id}/items/2",
        json={"completed": True, "base_version": 1},
    )
    assert stale_toggle_resp.status_code == 409
    err = stale_toggle_resp.json()
    assert err["error"]["code"] == "item_deleted_conflict"


@pytest.mark.asyncio
async def test_poll_vote_union_merge(client: AsyncClient):
    """Test poll votes merge without losing concurrent votes."""
    # 1. Register User 1
    u1_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "voter1@test.com", "password": "password123", "display_name": "Voter 1"},
    )
    assert u1_resp.status_code == 201
    u1_id = u1_resp.json()["user"]["id"]

    s_resp = await client.post("/api/v1/spaces", json={"title": "Poll Space"})
    space_id = s_resp.json()["id"]

    # Create invite while logged in as host
    inv_resp = await client.post(f"/api/v1/spaces/{space_id}/invites")
    assert inv_resp.status_code == 201
    token = inv_resp.json()["token"]

    # 2. Create Poll
    poll_resp = await client.post(
        f"/api/v1/spaces/{space_id}/polls",
        json={"question": "Where to camp?", "options": ["Lake", "Mountain"], "allow_multiple": False},
    )
    assert poll_resp.status_code == 201
    poll_id = poll_resp.json()["id"]

    # 3. User 1 votes for Option 1 ("Lake")
    vote1_resp = await client.post(
        f"/api/v1/spaces/{space_id}/polls/{poll_id}/vote",
        json={"option_ids": ["1"], "base_version": 1},
    )
    assert vote1_resp.status_code == 200
    v1_data = vote1_resp.json()
    assert v1_data["version"] == 2
    opt_1 = next(o for o in v1_data["content"]["options"] if o["id"] == "1")
    assert u1_id in opt_1["votes"]

    # 4. Register and Login User 2
    u2_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "voter2@test.com", "password": "password123", "display_name": "Voter 2"},
    )
    assert u2_resp.status_code == 201
    u2_id = u2_resp.json()["user"]["id"]

    # Join Space
    join_resp = await client.post(f"/api/v1/invites/{token}/join", json={})
    assert join_resp.status_code == 200

    # User 2 votes for Option 2 ("Mountain") concurrently
    vote2_resp = await client.post(
        f"/api/v1/spaces/{space_id}/polls/{poll_id}/vote",
        json={"option_ids": ["2"], "base_version": 1},  # Started from base version 1
    )
    assert vote2_resp.status_code == 200
    v2_data = vote2_resp.json()
    assert v2_data["version"] == 3

    # Both votes are intact
    opts = v2_data["content"]["options"]
    lake = next(o for o in opts if o["id"] == "1")
    mountain = next(o for o in opts if o["id"] == "2")
    assert u1_id in lake["votes"]
    assert u2_id in mountain["votes"]
