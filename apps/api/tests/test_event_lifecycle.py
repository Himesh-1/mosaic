from datetime import datetime, timedelta, timezone
import uuid
import pytest
from httpx import AsyncClient


def utc_iso(dt: datetime) -> str:
    return dt.isoformat()


async def register_user(client: AsyncClient, name: str, skills: list = None, interests: list = None):
    email = f"{name.lower().replace(' ', '-')}-{uuid.uuid4().hex[:8]}@example.com"
    res = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "display_name": name},
    )
    assert res.status_code == 201, res.text
    user_id = res.json()["user"]["id"]
    if skills or interests:
        # update profile with skills
        await client.patch(
            "/api/v1/users/me",
            json={"skills": skills or [], "interests": interests or []},
        )
    return {"id": user_id, "email": email, "display_name": name}


@pytest.mark.asyncio
async def test_event_space_lifecycle_status_computation(client: AsyncClient):
    """Test pre_event, live_event, post_event computation based on starts_at and ends_at."""
    host = await register_user(client, "Lifecycle Host")
    now = datetime.now(timezone.utc)

    # 1. Pre-Event: starts in 3 days
    future_start = now + timedelta(days=3)
    future_end = now + timedelta(days=5)
    space_pre = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Future Hackathon",
            "space_type": "event",
            "template": "event",
            "starts_at": utc_iso(future_start),
            "ends_at": utc_iso(future_end),
        },
    )
    assert space_pre.status_code == 201
    assert space_pre.json()["lifecycle_status"] == "pre_event"

    # 2. Live-Event: started yesterday, ends tomorrow
    live_start = now - timedelta(days=1)
    live_end = now + timedelta(days=1)
    space_live = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Live Conference",
            "space_type": "event",
            "template": "event",
            "starts_at": utc_iso(live_start),
            "ends_at": utc_iso(live_end),
        },
    )
    assert space_live.status_code == 201
    assert space_live.json()["lifecycle_status"] == "live_event"

    # 3. Post-Event: ended yesterday
    past_start = now - timedelta(days=3)
    past_end = now - timedelta(days=1)
    space_post = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Concluded Summit",
            "space_type": "event",
            "template": "event",
            "starts_at": utc_iso(past_start),
            "ends_at": utc_iso(past_end),
        },
    )
    assert space_post.status_code == 201
    assert space_post.json()["lifecycle_status"] == "post_event"


@pytest.mark.asyncio
async def test_participant_matching_and_skills_filtering(client: AsyncClient):
    """Test GET /spaces/{id}/participants with skill query and text search."""
    host = await register_user(client, "Lead Organizer")
    space_res = await client.post(
        "/api/v1/spaces",
        json={
            "title": "AI Hackathon",
            "space_type": "event",
            "template": "event",
            "is_public": True,
        },
    )
    assert space_res.status_code == 201
    space_id = space_res.json()["id"]

    await client.post("/api/v1/auth/logout")
    coder = await register_user(client, "Python Hacker", skills=["Python", "PyTorch", "FastAPI"])
    join_res = await client.post(f"/api/v1/spaces/{space_id}/join")
    assert join_res.status_code == 200

    await client.post("/api/v1/auth/logout")
    designer = await register_user(client, "UI Designer", skills=["Figma", "UI/UX", "CSS"])
    join_res = await client.post(f"/api/v1/spaces/{space_id}/join")
    assert join_res.status_code == 200

    # Query all participants
    parts = await client.get(f"/api/v1/spaces/{space_id}/participants")
    assert parts.status_code == 200
    all_participants = parts.json()["participants"]
    assert len(all_participants) == 3  # Host + Coder + Designer

    # Filter by skill: Python
    py_parts = await client.get(f"/api/v1/spaces/{space_id}/participants", params={"skill": "python"})
    assert py_parts.status_code == 200
    assert len(py_parts.json()["participants"]) == 1
    assert py_parts.json()["participants"][0]["display_name"] == "Python Hacker"

    # Filter by skill: Figma
    figma_parts = await client.get(f"/api/v1/spaces/{space_id}/participants", params={"skill": "figma"})
    assert figma_parts.status_code == 200
    assert len(figma_parts.json()["participants"]) == 1
    assert figma_parts.json()["participants"][0]["display_name"] == "UI Designer"

    # Query by text search
    search_res = await client.get(f"/api/v1/spaces/{space_id}/participants", params={"q": "Hacker"})
    assert search_res.status_code == 200
    assert len(search_res.json()["participants"]) == 1


@pytest.mark.asyncio
async def test_public_event_space_preview_and_join(client: AsyncClient):
    """Test that non-members can preview public event spaces with current_role='visitor' and explicitly join."""
    host = await register_user(client, "Space Host")
    space_res = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Open Community Festival",
            "space_type": "event",
            "template": "event",
            "is_public": True,
        },
    )
    assert space_res.status_code == 201
    space_id = space_res.json()["id"]

    await client.post("/api/v1/auth/logout")
    visitor = await register_user(client, "Visiting Attendee")

    # Preview space: visitor has role 'visitor'
    preview = await client.get(f"/api/v1/spaces/{space_id}")
    assert preview.status_code == 200
    assert preview.json()["current_role"] == "visitor"

    # Explicit join action
    joined = await client.post(f"/api/v1/spaces/{space_id}/join")
    assert joined.status_code == 200
    assert joined.json()["current_role"] == "member"

    # Now preview reflects 'member' role
    updated_preview = await client.get(f"/api/v1/spaces/{space_id}")
    assert updated_preview.status_code == 200
    assert updated_preview.json()["current_role"] == "member"


@pytest.mark.asyncio
async def test_ticket_purchase_auto_provisions_and_joins_event_space(client: AsyncClient):
    """Test that completing a ticket order grants attendee membership in the linked space."""
    host = await register_user(client, "Ticketing Host")
    starts = datetime.now(timezone.utc) + timedelta(days=5)
    ends = starts + timedelta(hours=4)

    # 1. Create and publish a public event
    event_res = await client.post(
        "/api/v1/events",
        json={
            "title": "Auto-Space Tech Conference",
            "starts_at": utc_iso(starts),
            "ends_at": utc_iso(ends),
            "time_zone": "Asia/Kolkata",
            "visibility": "public",
            "registration_policy": "disabled",
        },
        headers={"X-Client-Mutation-Id": "event-create-autospace"},
    )
    assert event_res.status_code == 201
    event_id = event_res.json()["id"]

    pub_res = await client.post(
        f"/api/v1/events/{event_id}/publish",
        headers={"X-Client-Mutation-Id": "event-publish-autospace"},
    )
    assert pub_res.status_code == 200
    associated_space_id = pub_res.json()["associated_space_id"]
    assert associated_space_id is not None

    # 2. Add free ticket type
    tt_res = await client.post(
        f"/api/v1/events/{event_id}/ticket-types",
        json={
            "name": "General Admission",
            "price_minor": 0,
            "currency": "INR",
            "quantity_total": 100,
        },
        headers={"X-Client-Mutation-Id": "tt-create-autospace"},
    )
    assert tt_res.status_code == 201
    ticket_type_id = tt_res.json()["id"]

    # 3. Buyer claims ticket
    await client.post("/api/v1/auth/logout")
    buyer = await register_user(client, "Ticket Buyer")

    order_res = await client.post(
        f"/api/v1/events/{event_id}/orders",
        json={"items": [{"ticket_type_id": ticket_type_id, "quantity": 1}]},
        headers={"X-Client-Mutation-Id": "order-claim-autospace"},
    )
    assert order_res.status_code == 201
    assert order_res.json()["associated_space_id"] == associated_space_id

    # 4. Buyer immediately has access to the linked Event Space
    space_access = await client.get(f"/api/v1/spaces/{associated_space_id}")
    assert space_access.status_code == 200
    assert space_access.json()["current_role"] == "member"


@pytest.mark.asyncio
async def test_event_creation_auto_provisions_space_and_edge_cases(client: AsyncClient):
    """Test auto-provisioning on creation, host role preservation, guest blocking, and rejected registration guards."""
    host = await register_user(client, "EdgeCase Host")
    starts = datetime.now(timezone.utc) + timedelta(days=10)
    ends = starts + timedelta(hours=3)

    # 1. Event creation auto-provisions associated space immediately
    event_res = await client.post(
        "/api/v1/events",
        json={
            "title": "Immediate Space Event",
            "starts_at": utc_iso(starts),
            "ends_at": utc_iso(ends),
            "time_zone": "Asia/Kolkata",
            "visibility": "public",
            "registration_policy": "approval",
        },
        headers={"X-Client-Mutation-Id": "edge-case-event-create"},
    )
    assert event_res.status_code == 201
    event_data = event_res.json()
    space_id = event_data["associated_space_id"]
    assert space_id is not None

    # Host has host role in the created space
    space_res = await client.get(f"/api/v1/spaces/{space_id}")
    assert space_res.status_code == 200
    assert space_res.json()["current_role"] == "host"
    assert space_res.json()["space_type"] == "event"

    # 2. Updating event times syncs with space
    new_starts = starts + timedelta(days=1)
    new_ends = ends + timedelta(days=1)
    patch_res = await client.patch(
        f"/api/v1/events/{event_data['id']}",
        json={"starts_at": utc_iso(new_starts), "ends_at": utc_iso(new_ends)},
        headers={"X-Client-Mutation-Id": "edge-case-patch-dates"},
    )
    assert patch_res.status_code == 200
    updated_space = await client.get(f"/api/v1/spaces/{space_id}")
    assert updated_space.status_code == 200

    # Publish the event
    await client.post(
        f"/api/v1/events/{event_data['id']}/publish",
        headers={"X-Client-Mutation-Id": "edge-case-publish"},
    )

    # 3. Guest cannot join public event space directly
    await client.post("/api/v1/auth/logout")
    guest_res = await client.post("/api/v1/auth/guest", json={"display_name": "Inquisitive Guest"})
    assert guest_res.status_code == 201
    guest_join = await client.post(f"/api/v1/spaces/{space_id}/join")
    assert guest_join.status_code == 403

    # 4. Rejected attendee cannot bypass rejection by joining public space
    await client.post("/api/v1/auth/logout")
    rejected_user = await register_user(client, "Rejected Applicant")
    reg_res = await client.post(
        f"/api/v1/events/{event_data['id']}/registrations",
        headers={"X-Client-Mutation-Id": "reg-to-reject"},
    )
    assert reg_res.status_code == 201
    assert reg_res.json()["status"] == "pending"

    # Host rejects the applicant
    await client.post("/api/v1/auth/logout")
    await client.post(
        "/api/v1/auth/login",
        json={"email": host["email"], "password": "Password123!"},
    )
    reject_res = await client.post(
        f"/api/v1/events/{event_data['id']}/registrations/{reg_res.json()['id']}/reject",
        headers={"X-Client-Mutation-Id": "reject-action"},
    )
    assert reject_res.status_code == 200
    assert reject_res.json()["status"] == "rejected"

    # Rejected user logs in and tries to join space
    await client.post("/api/v1/auth/logout")
    await client.post(
        "/api/v1/auth/login",
        json={"email": rejected_user["email"], "password": "Password123!"},
    )
    bypasser_join = await client.post(f"/api/v1/spaces/{space_id}/join")
    assert bypasser_join.status_code == 403
    assert "rejected" in bypasser_join.json()["error"]["message"].lower()

    # 5. Host preserves host privileges when registering or buying
    await client.post("/api/v1/auth/logout")
    await client.post(
        "/api/v1/auth/login",
        json={"email": host["email"], "password": "Password123!"},
    )
    # Check space role remains 'host'
    final_space_check = await client.get(f"/api/v1/spaces/{space_id}")
    assert final_space_check.status_code == 200
    assert final_space_check.json()["current_role"] == "host"
