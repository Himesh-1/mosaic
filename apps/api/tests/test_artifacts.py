import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_message_creation_and_idempotency(client: AsyncClient):
    # 1. Register host and create space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "artifact_host@example.com", "password": "password1234", "display_name": "Artifact Host"},
    )
    space_resp = await client.post("/api/v1/spaces", json={"title": "Beach Trip"})
    space_id = space_resp.json()["id"]

    # 2. Create message with X-Client-Mutation-Id
    mutation_id = "mutation-msg-001"
    msg_resp = await client.post(
        f"/api/v1/spaces/{space_id}/messages",
        json={"text": "Hey everyone, don't forget your sunscreen!"},
        headers={"X-Client-Mutation-Id": mutation_id},
    )
    assert msg_resp.status_code == 201
    msg_data = msg_resp.json()
    assert msg_data["type"] == "message"
    assert msg_data["content"]["text"] == "Hey everyone, don't forget your sunscreen!"
    msg_id = msg_data["id"]

    # 3. Retry identical request with same mutation_id -> should return cached receipt
    retry_resp = await client.post(
        f"/api/v1/spaces/{space_id}/messages",
        json={"text": "Hey everyone, don't forget your sunscreen!"},
        headers={"X-Client-Mutation-Id": mutation_id},
    )
    assert retry_resp.status_code == 200 or retry_resp.status_code == 201
    assert retry_resp.json()["id"] == msg_id

    # Verify only 1 message artifact exists
    list_resp = await client.get(f"/api/v1/spaces/{space_id}/artifacts?type=message")
    assert list_resp.status_code == 200
    assert len(list_resp.json()["artifacts"]) == 1

    # 4. Conflict on reusing mutation_id with different payload
    conflict_resp = await client.post(
        f"/api/v1/spaces/{space_id}/messages",
        json={"text": "A completely different message with same mutation key!"},
        headers={"X-Client-Mutation-Id": mutation_id},
    )
    assert conflict_resp.status_code == 409


@pytest.mark.asyncio
async def test_poll_creation_and_voting(client: AsyncClient):
    # Host creates space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "poll_host@example.com", "password": "password1234", "display_name": "Poll Host"},
    )
    space_resp = await client.post("/api/v1/spaces", json={"title": "Dinner Choices"})
    space_id = space_resp.json()["id"]

    # Create Poll
    poll_resp = await client.post(
        f"/api/v1/spaces/{space_id}/polls",
        json={
            "question": "Where should we eat tonight?",
            "options": ["Italian Bistro", "Sushi Bar", "Taco Stand"],
            "allow_multiple": False,
        },
    )
    assert poll_resp.status_code == 201
    poll_data = poll_resp.json()
    assert poll_data["type"] == "poll"
    poll_id = poll_data["id"]
    options = poll_data["content"]["options"]
    assert len(options) == 3

    # Vote for Option 2 (Sushi Bar)
    vote_resp = await client.post(
        f"/api/v1/spaces/{space_id}/polls/{poll_id}/vote",
        json={"option_ids": ["2"]},
    )
    assert vote_resp.status_code == 200
    updated_options = vote_resp.json()["content"]["options"]
    assert len(updated_options[1]["votes"]) == 1
    assert len(updated_options[0]["votes"]) == 0


@pytest.mark.asyncio
async def test_checklist_creation_and_toggle(client: AsyncClient):
    # Host creates space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "checklist_host@example.com", "password": "password1234", "display_name": "Checklist Host"},
    )
    space_resp = await client.post("/api/v1/spaces", json={"title": "Camping Gear"})
    space_id = space_resp.json()["id"]

    # Create Checklist
    chk_resp = await client.post(
        f"/api/v1/spaces/{space_id}/checklists",
        json={
            "title": "Essentials",
            "items": ["Tent", "Sleeping Bags", "First Aid Kit"],
        },
    )
    assert chk_resp.status_code == 201
    chk_data = chk_resp.json()
    assert chk_data["type"] == "checklist"
    chk_id = chk_data["id"]
    assert len(chk_data["content"]["items"]) == 3

    # Toggle item 1 to completed
    toggle_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/checklists/{chk_id}/items/1",
        json={"completed": True},
    )
    assert toggle_resp.status_code == 200
    items = toggle_resp.json()["content"]["items"]
    assert items[0]["completed"] is True
    assert items[1]["completed"] is False


@pytest.mark.asyncio
async def test_secret_santa_flow_and_cyclic_derangement(client: AsyncClient):
    # 1. Host registers, creates space, and creates invite
    host_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "santa_host@example.com", "password": "password1234", "display_name": "Santa Host"},
    )
    host_id = host_resp.json()["user"]["id"]
    space_resp = await client.post("/api/v1/spaces", json={"title": "Holiday Gala 2026"})
    space_id = space_resp.json()["id"]

    invite_resp = await client.post(
        f"/api/v1/spaces/{space_id}/invites",
        json={"mode": "link", "max_uses": 10, "expires_in_hours": 24},
    )
    assert invite_resp.status_code == 201
    token = invite_resp.json()["token"]

    # 2. Member 2 registers and joins space via invite
    m2_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "santa_m2@example.com", "password": "password1234", "display_name": "Santa Member 2"},
    )
    m2_id = m2_resp.json()["user"]["id"]
    join2_resp = await client.post(
        f"/api/v1/invites/{token}/join",
        json={"display_name": "Santa Member 2", "device_label": "Member 2 Laptop"},
    )
    assert join2_resp.status_code == 200

    # 3. Member 3 registers and joins space via invite
    m3_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "santa_m3@example.com", "password": "password1234", "display_name": "Santa Member 3"},
    )
    m3_id = m3_resp.json()["user"]["id"]
    join3_resp = await client.post(
        f"/api/v1/invites/{token}/join",
        json={"display_name": "Santa Member 3", "device_label": "Member 3 Phone"},
    )
    assert join3_resp.status_code == 200

    # Switch back to host to create exchange
    await client.post(
        "/api/v1/auth/login",
        json={"email": "santa_host@example.com", "password": "password1234"},
    )
    santa_resp = await client.post(
        f"/api/v1/spaces/{space_id}/secret-santa",
        json={
            "title": "Cabin Holiday Gift Swap",
            "budget_limit": "$25",
            "exchange_date": "2026-12-25",
            "rules_note": "Bring something wrapped and festive!",
            "my_wishlist": "Cozy knit socks or warm ground coffee beans",
        },
    )
    assert santa_resp.status_code == 201
    santa_data = santa_resp.json()
    santa_id = santa_data["id"]
    content = santa_data["content"]
    assert content["status"] == "open"
    assert len(content["participants"]) == 1
    assert content["participants"][0]["user_id"] == host_id
    assert content["participants"][0]["wishlist"] == "Cozy knit socks or warm ground coffee beans"

    # Member 2 logs in and joins
    await client.post(
        "/api/v1/auth/login",
        json={"email": "santa_m2@example.com", "password": "password1234"},
    )
    m2_join_resp = await client.post(
        f"/api/v1/spaces/{space_id}/secret-santa/{santa_id}/join",
        json={"wishlist": "Ceramic travel mug or artisanal chocolate"},
    )
    assert m2_join_resp.status_code == 200
    assert len(m2_join_resp.json()["content"]["participants"]) == 2

    # Member 3 logs in and joins
    await client.post(
        "/api/v1/auth/login",
        json={"email": "santa_m3@example.com", "password": "password1234"},
    )
    m3_join_resp = await client.post(
        f"/api/v1/spaces/{space_id}/secret-santa/{santa_id}/join",
        json={"wishlist": "Desk succulent or funny novelty pins"},
    )
    assert m3_join_resp.status_code == 200
    assert len(m3_join_resp.json()["content"]["participants"]) == 3

    # Switch back to host to trigger draw
    await client.post(
        "/api/v1/auth/login",
        json={"email": "santa_host@example.com", "password": "password1234"},
    )
    draw_resp = await client.post(f"/api/v1/spaces/{space_id}/secret-santa/{santa_id}/draw")
    assert draw_resp.status_code == 200
    drawn_content = draw_resp.json()["content"]
    assert drawn_content["status"] == "drawn"
    assignments = drawn_content["assignments"]
    assert len(assignments) == 3

    # Verify cyclic derangement
    givers = list(assignments.keys())
    recipients = [a["recipient_id"] for a in assignments.values()]
    assert set(givers) == {host_id, m2_id, m3_id}
    assert set(recipients) == {host_id, m2_id, m3_id}
    for giver_id, assign in assignments.items():
        # Zero self-assignments
        assert giver_id != assign["recipient_id"]

    # Reset exchange
    reset_resp = await client.post(f"/api/v1/spaces/{space_id}/secret-santa/{santa_id}/reset")
    assert reset_resp.status_code == 200
    assert reset_resp.json()["content"]["status"] == "open"
    assert len(reset_resp.json()["content"]["assignments"]) == 0

    # Complete exchange
    comp_resp = await client.post(f"/api/v1/spaces/{space_id}/secret-santa/{santa_id}/complete")
    assert comp_resp.status_code == 200
    assert comp_resp.json()["content"]["status"] == "completed"

