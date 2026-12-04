import pytest
import uuid
from datetime import datetime, timezone, timedelta
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_event_overview_lifecycle(client: AsyncClient):
    # 1. Register host and create event Space
    email = f"host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Event Host"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Summer Hackathon 2026",
            "description": "Annual 48-hour builder retreat",
            "template": "hackathon",
            "cover_color": "#10B981",
        },
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 2. Query Event Overview
    overview_resp = await client.get(f"/api/v1/spaces/{space_id}/event/overview")
    assert overview_resp.status_code == 200
    overview = overview_resp.json()
    assert overview["space_id"] == space_id
    assert overview["title"] == "Summer Hackathon 2026"
    assert overview["template"] == "hackathon"
    assert overview["status"] == "active"
    assert overview["member_count"] == 1
    assert overview["next_schedule_item"] is None
    assert overview["pending_tasks_count"] == 0
    assert overview["active_location_shares_count"] == 0


@pytest.mark.asyncio
async def test_schedule_management_and_validation(client: AsyncClient):
    # Register and create space
    email = f"host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Schedule Planner"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Team Mountain Trek", "template": "adventure"},
    )
    space_id = space_resp.json()["id"]

    now = datetime.now(timezone.utc)
    t1 = now + timedelta(hours=2)
    t2 = now + timedelta(hours=4)

    # 1. Reject invalid time range (end_time < start_time)
    invalid_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/schedule",
        json={
            "title": "Summit Hike",
            "start_time": t2.isoformat(),
            "end_time": t1.isoformat(),  # end before start
        },
    )
    assert invalid_resp.status_code == 422

    # 2. Create valid schedule item
    create_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/schedule",
        json={
            "title": "Basecamp Briefing",
            "description": "Gear check and route briefing",
            "start_time": t1.isoformat(),
            "end_time": t2.isoformat(),
            "venue_name": "Camp Alpha",
            "venue_address": "Mile Marker 14, Trailhead",
        },
    )
    assert create_resp.status_code == 201
    item = create_resp.json()
    item_id = item["id"]
    assert item["title"] == "Basecamp Briefing"
    assert item["venue_name"] == "Camp Alpha"
    assert item["status"] == "scheduled"

    # 3. List schedule items
    list_resp = await client.get(f"/api/v1/spaces/{space_id}/event/schedule")
    assert list_resp.status_code == 200
    items = list_resp.json()
    assert len(items) == 1
    assert items[0]["id"] == item_id

    # 4. Update schedule item
    t3 = now + timedelta(hours=5)
    update_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/event/schedule/{item_id}",
        json={"status": "in_progress", "end_time": t3.isoformat()},
    )
    assert update_resp.status_code == 200
    updated = update_resp.json()
    assert updated["status"] == "in_progress"
    assert updated["version"] == 2

    # 5. Delete schedule item
    del_resp = await client.delete(f"/api/v1/spaces/{space_id}/event/schedule/{item_id}")
    assert del_resp.status_code == 204

    # Confirm deletion
    list_after = await client.get(f"/api/v1/spaces/{space_id}/event/schedule")
    assert len(list_after.json()) == 0


@pytest.mark.asyncio
async def test_itinerary_and_reorder(client: AsyncClient):
    # Setup
    email = f"trip_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Trip Lead"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Kyoto Vacation", "template": "trip"},
    )
    space_id = space_resp.json()["id"]

    # 1. Create 3 itinerary stops on day 1
    s1 = await client.post(
        f"/api/v1/spaces/{space_id}/event/itinerary",
        json={"day_number": 1, "order_index": 0, "title": "Arrive at Station", "destination": "Kyoto Station", "transport_mode": "train"},
    )
    s2 = await client.post(
        f"/api/v1/spaces/{space_id}/event/itinerary",
        json={"day_number": 1, "order_index": 1, "title": "Check in at Ryokan", "destination": "Gion Ryokan", "transport_mode": "taxi"},
    )
    s3 = await client.post(
        f"/api/v1/spaces/{space_id}/event/itinerary",
        json={"day_number": 1, "order_index": 2, "title": "Dinner", "destination": "Pontocho Alley", "transport_mode": "walk"},
    )
    assert s1.status_code == 201
    assert s2.status_code == 201
    assert s3.status_code == 201

    id1, id2, id3 = s1.json()["id"], s2.json()["id"], s3.json()["id"]

    # 2. Reorder stops: dinner first, then station, then ryokan
    reorder_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/itinerary/reorder",
        json={"day_number": 1, "stop_ids": [id3, id1, id2]},
    )
    assert reorder_resp.status_code == 200
    reordered = reorder_resp.json()
    assert reordered[0]["id"] == id3
    assert reordered[0]["order_index"] == 0
    assert reordered[1]["id"] == id1
    assert reordered[1]["order_index"] == 1
    assert reordered[2]["id"] == id2
    assert reordered[2]["order_index"] == 2


@pytest.mark.asyncio
async def test_expense_deterministic_integer_split_and_settlement(client: AsyncClient):
    # 1. Register Host and 2 participants
    host_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": f"h_{uuid.uuid4().hex[:6]}@example.com", "password": "password1234", "display_name": "Alice"},
    )
    host_user = host_resp.json()["user"]
    host_id = host_user["id"]

    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Road Trip to Vegas", "template": "trip"},
    )
    space_id = space_resp.json()["id"]

    # Create invite token
    inv_resp = await client.post(f"/api/v1/spaces/{space_id}/invites", json={"max_uses": 10})
    invite_token = inv_resp.json()["token"]

    # Register Bob & Charlie and join space
    bob_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": f"b_{uuid.uuid4().hex[:6]}@example.com", "password": "password1234", "display_name": "Bob"},
    )
    bob_id = bob_resp.json()["user"]["id"]
    await client.post(f"/api/v1/invites/{invite_token}/join", json={})


    charlie_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": f"c_{uuid.uuid4().hex[:6]}@example.com", "password": "password1234", "display_name": "Charlie"},
    )
    charlie_id = charlie_resp.json()["user"]["id"]
    await client.post(f"/api/v1/invites/{invite_token}/join", json={})



    # Switch back to Alice (login)
    await client.post(
        "/api/v1/auth/login",
        json={"email": host_user["email"], "password": "password1234"},
    )


    # 2. Record Expense: Alice paid $10.00 (1000 minor units), split equally among [Alice, Bob, Charlie]
    # 1000 // 3 = 333, remainder = 1.
    # Deterministic remainder goes to first sorted user.
    exp_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/expenses",
        json={
            "description": "Highway Gas & Snacks",
            "amount_minor": 1000,
            "currency": "USD",
            "payer_id": host_id,
            "split_method": "equal",
            "participants": [host_id, bob_id, charlie_id],
            "category": "transport",
        },
    )
    assert exp_resp.status_code == 201
    exp_data = exp_resp.json()
    shares = exp_data["shares"]
    assert sum(shares.values()) == 1000, "Deterministic integer split must strictly sum to amount_minor"
    sorted_ids = sorted([host_id, bob_id, charlie_id])
    assert shares[sorted_ids[0]] == 334
    assert shares[sorted_ids[1]] == 333
    assert shares[sorted_ids[2]] == 333

    # 3. Query Expense Summary & Suggested Settlements
    summary_resp = await client.get(f"/api/v1/spaces/{space_id}/event/expenses/summary?currency=USD")
    assert summary_resp.status_code == 200
    summary = summary_resp.json()
    assert summary["total_expenses_minor"] == 1000
    assert len(summary["balances"]) >= 3

    # Alice paid 1000, owed shares[host_id]. Net balance = 1000 - shares[host_id] (positive)
    alice_bal = next(b for b in summary["balances"] if b["user_id"] == host_id)
    assert alice_bal["total_paid_minor"] == 1000
    assert alice_bal["net_balance_minor"] > 0

    # Suggested settlements must reconcile all debts
    settlements = summary["suggested_settlements"]
    assert len(settlements) >= 1
    total_settled = sum(s["amount_minor"] for s in settlements)
    # Total settlements should equal the net credit of Alice
    assert total_settled == alice_bal["net_balance_minor"]


@pytest.mark.asyncio
async def test_meeting_points_and_check_ins(client: AsyncClient):
    # Setup
    email = f"lead_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Coordinator"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Campus Music Fest", "template": "college"},
    )
    space_id = space_resp.json()["id"]

    # 1. Create Meeting Point
    mp_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/meeting-points",
        json={
            "name": "North Gate Tent",
            "description": "Near the acoustic stage entrance",
            "address": "100 University Ave",
            "latitude": 37.7749,
            "longitude": -122.4194,
            "instructions": "Look for the green Mosaic flag",
        },
    )
    assert mp_resp.status_code == 201
    mp = mp_resp.json()
    mp_id = mp["id"]
    assert mp["name"] == "North Gate Tent"

    # 2. Check-in at meeting point
    ci_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/check-ins",
        json={"meeting_point_id": mp_id, "note": "Arrived with sound gear"},
    )
    assert ci_resp.status_code == 201
    ci = ci_resp.json()
    assert ci["meeting_point_id"] == mp_id
    assert ci["note"] == "Arrived with sound gear"

    # 3. List check-ins
    list_ci = await client.get(f"/api/v1/spaces/{space_id}/event/check-ins")
    assert list_ci.status_code == 200
    assert len(list_ci.json()) == 1


@pytest.mark.asyncio
async def test_location_session_consent_and_revocation(client: AsyncClient):
    # Setup
    email = f"loc_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Walker"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Walking Tour", "template": "adventure"},
    )
    space_id = space_resp.json()["id"]

    # 1. Reject starting session without explicit consent
    no_consent_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/location/start",
        json={"consent_given": False, "duration_minutes": 60},
    )
    assert no_consent_resp.status_code == 422

    # 2. Start valid location sharing session
    start_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/location/start",
        json={"consent_given": True, "duration_minutes": 120, "initial_latitude": 40.7128, "initial_longitude": -74.0060},
    )
    assert start_resp.status_code == 200
    loc_session = start_resp.json()
    assert loc_session["active"] is True
    assert loc_session["latitude"] == 40.7128

    # 3. List active sessions (should show 1)
    active_resp = await client.get(f"/api/v1/spaces/{space_id}/event/location/active")
    assert active_resp.status_code == 200
    assert len(active_resp.json()) == 1

    # 4. Update coordinates
    upd_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/location/update",
        json={"latitude": 40.7135, "longitude": -74.0055},
    )
    assert upd_resp.status_code == 200
    assert upd_resp.json()["latitude"] == 40.7135

    # 5. Revoke / Stop location sharing
    stop_resp = await client.post(f"/api/v1/spaces/{space_id}/event/location/stop")
    assert stop_resp.status_code == 200
    stopped = stop_resp.json()
    assert stopped["active"] is False
    assert stopped["revoked_at"] is not None

    # 6. Active list is now empty
    active_after = await client.get(f"/api/v1/spaces/{space_id}/event/location/active")
    assert len(active_after.json()) == 0

    # 7. Updating location after revocation returns 400
    failed_upd = await client.post(
        f"/api/v1/spaces/{space_id}/event/location/update",
        json={"latitude": 40.7140, "longitude": -74.0050},
    )
    assert failed_upd.status_code == 400


@pytest.mark.asyncio
async def test_emergency_plan_and_recap(client: AsyncClient):
    # Setup
    email = f"lead_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Camp Leader"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Wilderness Expedition", "description": "Call ranger if lost", "template": "adventure"},
    )
    space_id = space_resp.json()["id"]

    # Add meeting point
    await client.post(
        f"/api/v1/spaces/{space_id}/event/meeting-points",
        json={"name": "Ranger Station", "address": "Route 9 Entrance", "instructions": "Shelter in main cabin"},
    )

    # 1. Query Emergency Plan
    em_resp = await client.get(f"/api/v1/spaces/{space_id}/event/emergency")
    assert em_resp.status_code == 200
    em_data = em_resp.json()
    assert em_data["space_id"] == space_id
    assert len(em_data["primary_meeting_points"]) == 1
    assert len(em_data["essential_contacts"]) >= 1
    assert any("Ranger Station" in note for note in em_data["emergency_notes"])

    # 2. Query Event Recap
    recap_resp = await client.get(f"/api/v1/spaces/{space_id}/event/recap")
    assert recap_resp.status_code == 200
    recap = recap_resp.json()
    assert recap["space_id"] == space_id
    assert recap["title"] == "Wilderness Expedition"
    assert recap["status"] == "active"


@pytest.mark.asyncio
async def test_cross_space_isolation(client: AsyncClient):
    # User A in Space A
    await client.post(
        "/api/v1/auth/register",
        json={"email": f"a_{uuid.uuid4().hex[:6]}@example.com", "password": "password1234", "display_name": "User A"},
    )
    space_a = (await client.post("/api/v1/spaces", json={"title": "Space A"})).json()["id"]

    # User B in Space B
    await client.post(
        "/api/v1/auth/register",
        json={"email": f"b_{uuid.uuid4().hex[:6]}@example.com", "password": "password1234", "display_name": "User B"},
    )
    space_b = (await client.post("/api/v1/spaces", json={"title": "Space B"})).json()["id"]

    # User B cannot access Space A's event schedule
    resp = await client.get(f"/api/v1/spaces/{space_a}/event/schedule")
    assert resp.status_code in (403, 404)

    # User B cannot post an expense to Space A
    now = datetime.now(timezone.utc)
    post_resp = await client.post(
        f"/api/v1/spaces/{space_a}/event/schedule",
        json={"title": "Unauthorized Hike", "start_time": now.isoformat(), "end_time": (now + timedelta(hours=1)).isoformat()},
    )
    assert post_resp.status_code in (403, 404)


@pytest.mark.asyncio
async def test_schedule_rsvp_attendance_lifecycle(client: AsyncClient):
    # Register host and create space
    email = f"rsvp_host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "RSVP Organizer"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Team Alpine Weekend", "template": "trip"},
    )
    space_id = space_resp.json()["id"]

    now = datetime.now(timezone.utc)
    st = now + timedelta(hours=2)
    et = now + timedelta(hours=5)

    # 1. Create schedule item with rsvp_enabled=True
    create_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/schedule",
        json={
            "title": "Summit Dinner",
            "start_time": st.isoformat(),
            "end_time": et.isoformat(),
            "venue_name": "Timberline Lodge",
            "rsvp_enabled": True,
        },
    )
    assert create_resp.status_code == 201
    item = create_resp.json()
    item_id = item["id"]
    assert item["rsvp_enabled"] is True
    assert item["rsvp_summary"]["total"] == 0

    # 2. Submit RSVP "going"
    rsvp_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/schedule/{item_id}/rsvp",
        json={"status": "going"},
    )
    assert rsvp_resp.status_code == 200
    res_data = rsvp_resp.json()
    assert res_data["rsvp_summary"]["going"] == 1
    assert res_data["rsvp_summary"]["total"] == 1
    assert res_data["my_rsvp"] == "going"
    assert len(res_data["rsvps"]) == 1
    assert res_data["rsvps"][0]["status"] == "going"

    # 3. Update response to "maybe" (deduplicates and mutates in place)
    rsvp_resp2 = await client.post(
        f"/api/v1/spaces/{space_id}/event/schedule/{item_id}/rsvp",
        json={"status": "maybe"},
    )
    assert rsvp_resp2.status_code == 200
    res_data2 = rsvp_resp2.json()
    assert res_data2["rsvp_summary"]["going"] == 0
    assert res_data2["rsvp_summary"]["maybe"] == 1
    assert res_data2["rsvp_summary"]["total"] == 1
    assert res_data2["my_rsvp"] == "maybe"

    # 4. Create item with rsvp_enabled=False and verify rejection
    disabled_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/schedule",
        json={
            "title": "Solo Gear Prep",
            "start_time": st.isoformat(),
            "end_time": et.isoformat(),
            "rsvp_enabled": False,
        },
    )
    disabled_id = disabled_resp.json()["id"]
    reject_resp = await client.post(
        f"/api/v1/spaces/{space_id}/event/schedule/{disabled_id}/rsvp",
        json={"status": "going"},
    )
    assert reject_resp.status_code == 400
    err_body = reject_resp.json()
    assert "rsvp_disabled" in err_body.get("detail", err_body.get("error", {}).get("message", ""))


@pytest.mark.asyncio
async def test_event_recap_and_space_summary_highlights(client: AsyncClient):
    # Register host and create space
    email = f"recap_host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password1234", "display_name": "Recap Host"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Retreat Recap Test", "template": "retreat"},
    )
    space_id = space_resp.json()["id"]

    # Create a checklist with completed item
    chk_resp = await client.post(
        f"/api/v1/spaces/{space_id}/checklists",
        json={
            "title": "Launch Tasks",
            "items": ["Prepare tent", "Setup campfire"],
        },
    )
    assert chk_resp.status_code == 201
    chk_id = chk_resp.json()["id"]
    await client.patch(
        f"/api/v1/spaces/{space_id}/checklists/{chk_id}/items/1",
        json={"completed": True},
    )

    # Create a poll
    poll_resp = await client.post(
        f"/api/v1/spaces/{space_id}/polls",
        json={
            "question": "Dinner spot?",
            "options": ["Campfire BBQ", "Lodge Restaurant"],
        },
    )
    assert poll_resp.status_code == 201

    # Fetch event recap
    recap_resp = await client.get(f"/api/v1/spaces/{space_id}/event/recap")
    assert recap_resp.status_code == 200
    recap = recap_resp.json()
    assert recap["space_id"] == space_id
    assert "Prepare tent" in recap["completed_tasks"]
    assert len(recap["poll_results"]) == 1
    assert recap["poll_results"][0]["question"] == "Dinner spot?"

    # Fetch space summary
    summary_resp = await client.get(f"/api/v1/spaces/{space_id}/summary")
    assert summary_resp.status_code == 200
    summary = summary_resp.json()
    assert "Prepare tent" in summary["key_tasks"]
