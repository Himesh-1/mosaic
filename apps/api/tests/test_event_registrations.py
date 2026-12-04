from datetime import datetime, timedelta, timezone
import uuid

import pytest
from httpx import AsyncClient
def event_payload(**overrides):
    starts = datetime.now(timezone.utc) + timedelta(days=8)
    payload = {
        "title": "Registration Privacy Workshop",
        "short_description": "A free event with attendee privacy.",
        "description": "A practical session for local organizers.",
        "category": "Workshop",
        "tags": ["community"],
        "starts_at": starts.isoformat(),
        "ends_at": (starts + timedelta(hours=2)).isoformat(),
        "time_zone": "Asia/Kolkata",
        "venue_name": "Community Hall",
        "city": "Pune",
        "country": "India",
        "visibility": "public",
        "registration_policy": "open",
    }
    payload.update(overrides)
    return payload


async def signup(client: AsyncClient, label: str):
    email = f"{label.lower().replace(' ', '-')}-{uuid.uuid4().hex[:8]}@example.com"
    response = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "strongpassword123", "display_name": label},
    )
    assert response.status_code == 201
    return {"id": response.json()["user"]["id"], "email": email}


async def create_published_event(client: AsyncClient, payload=None):
    event = await client.post(
        "/api/v1/events",
        json=payload or event_payload(),
        headers={"X-Client-Mutation-Id": str(uuid.uuid4())},
    )
    assert event.status_code == 201, event.text
    published = await client.post(
        f"/api/v1/events/{event.json()['id']}/publish",
        headers={"X-Client-Mutation-Id": str(uuid.uuid4())},
    )
    assert published.status_code == 200, published.text
    return published.json()


@pytest.mark.asyncio
async def test_open_registration_requires_publication_and_is_unique(client: AsyncClient):
    host = await signup(client, "Event Host")
    event = await client.post(
        "/api/v1/events",
        json=event_payload(),
        headers={"X-Client-Mutation-Id": "open-event-create"},
    )
    assert event.status_code == 201
    event_id = event.json()["id"]

    await client.post("/api/v1/auth/logout")
    unauthenticated = await client.post(
        f"/api/v1/events/{event_id}/registrations",
        headers={"X-Client-Mutation-Id": "unauthenticated-registration"},
    )
    assert unauthenticated.status_code == 401
    attendee = await signup(client, "First Attendee")
    draft_attempt = await client.post(
        f"/api/v1/events/{event_id}/registrations",
        headers={"X-Client-Mutation-Id": "draft-registration"},
    )
    assert draft_attempt.status_code == 404

    await client.post("/api/v1/auth/logout")
    await client.post("/api/v1/auth/login", json={"email": host["email"], "password": "strongpassword123"})
    published = await client.post(
        f"/api/v1/events/{event_id}/publish",
        headers={"X-Client-Mutation-Id": "open-event-publish"},
    )
    assert published.status_code == 200
    assert published.json()["registration_open"] is True

    await client.post("/api/v1/auth/logout")
    attendee_login = await client.post(
        "/api/v1/auth/login",
        json={"email": attendee["email"], "password": "strongpassword123"},
    )
    assert attendee_login.status_code == 200
    mutation_id = "attendee-open-registration"
    created = await client.post(
        f"/api/v1/events/{event_id}/registrations",
        headers={"X-Client-Mutation-Id": mutation_id},
    )
    assert created.status_code == 201
    assert created.json()["status"] == "registered"
    replay = await client.post(
        f"/api/v1/events/{event_id}/registrations",
        headers={"X-Client-Mutation-Id": mutation_id},
    )
    assert replay.status_code == 201
    assert replay.json()["id"] == created.json()["id"]
    duplicate = await client.post(
        f"/api/v1/events/{event_id}/registrations",
        headers={"X-Client-Mutation-Id": "attendee-open-registration-new-key"},
    )
    assert duplicate.status_code == 409
    assert (await client.get(f"/api/v1/events/{event_id}/registration")).json()["id"] == created.json()["id"]


@pytest.mark.asyncio
async def test_approval_privacy_cancellation_and_space_separation(client: AsyncClient):
    host = await signup(client, "Approval Host")
    space = await client.post("/api/v1/spaces", json={"title": "Private Event Planning"})
    assert space.status_code == 201
    space_id = space.json()["id"]
    event = await create_published_event(
        client,
        event_payload(title="Approval Workshop", registration_policy="approval", associated_space_id=space_id),
    )
    event_id = event["id"]

    await client.post("/api/v1/auth/logout")
    attendee = await signup(client, "Private Attendee")
    created = await client.post(
        f"/api/v1/events/{event_id}/registrations",
        headers={"X-Client-Mutation-Id": "approval-registration"},
    )
    assert created.status_code == 201
    assert created.json()["status"] == "pending"
    plans = await client.get("/api/v1/events/my-registrations")
    assert plans.status_code == 200
    assert plans.json()["total"] == 1
    assert plans.json()["items"][0]["registration"]["status"] == "pending"
    assert plans.json()["items"][0]["registration"]["associated_space_id"] == space_id
    assert "Private Event Planning" not in plans.text
    assert (await client.get(f"/api/v1/events/{event_id}/registration")).json()["id"] == created.json()["id"]

    await client.post("/api/v1/auth/logout")
    await client.post(
        "/api/v1/auth/login",
        json={"email": attendee["email"], "password": "strongpassword123"},
    )
    private_space = await client.get(f"/api/v1/spaces/{space_id}")
    assert private_space.status_code in {403, 404}

    await client.post("/api/v1/auth/logout")
    outsider = await signup(client, "Unrelated Visitor")
    hidden_own_record = await client.get(f"/api/v1/events/{event_id}/registration")
    assert hidden_own_record.status_code == 200
    assert hidden_own_record.json() is None
    forbidden_list = await client.get(f"/api/v1/events/{event_id}/registrations")
    assert forbidden_list.status_code == 404
    assert outsider["email"] not in forbidden_list.text

    await client.post("/api/v1/auth/logout")
    await client.post("/api/v1/auth/login", json={"email": host["email"], "password": "strongpassword123"})
    organizer_list = await client.get(f"/api/v1/events/{event_id}/registrations")
    assert organizer_list.status_code == 200
    assert organizer_list.json()["counts"]["pending"] == 1
    registration_item = organizer_list.json()["items"][0]
    assert registration_item["attendee_name"] == "Private Attendee"
    assert "email" not in registration_item
    assert "user_id" not in registration_item

    approved = await client.post(
        f"/api/v1/events/{event_id}/registrations/{created.json()['id']}/approve",
        headers={"X-Client-Mutation-Id": "approve-attendee"},
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "registered"
    assert approved.json()["associated_space_id"] == space_id
    invalid_transition = await client.post(
        f"/api/v1/events/{event_id}/registrations/{created.json()['id']}/reject",
        headers={"X-Client-Mutation-Id": "reject-after-approve"},
    )
    assert invalid_transition.status_code == 409

    await client.post("/api/v1/auth/logout")
    await client.post(
        "/api/v1/auth/login",
        json={"email": attendee["email"], "password": "strongpassword123"},
    )
    approved_space = await client.get(f"/api/v1/spaces/{space_id}")
    assert approved_space.status_code == 200
    cancelled = await client.post(
        f"/api/v1/events/{event_id}/registration/cancel",
        headers={"X-Client-Mutation-Id": "attendee-cancel"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    plans_after_cancel = await client.get("/api/v1/events/my-registrations")
    assert plans_after_cancel.json()["items"][0]["registration"]["status"] == "cancelled"
    cannot_reopen = await client.post(
        f"/api/v1/events/{event_id}/registrations",
        headers={"X-Client-Mutation-Id": "registration-after-cancel"},
    )
    assert cannot_reopen.status_code == 409


@pytest.mark.asyncio
async def test_disabled_cancelled_and_started_events_reject_registration(client: AsyncClient):
    await signup(client, "Policy Host")
    disabled = await create_published_event(
        client,
        event_payload(title="No Registration Event", registration_policy="disabled"),
    )
    cancelled = await create_published_event(
        client,
        event_payload(title="Cancelled Registration Event", registration_policy="open"),
    )
    await client.post(
        f"/api/v1/events/{cancelled['id']}/cancel",
        headers={"X-Client-Mutation-Id": "cancel-open-event"},
    )
    past_start = datetime.now(timezone.utc) - timedelta(days=2)
    started = await create_published_event(
        client,
        event_payload(
            title="Past Registration Event",
            registration_policy="open",
            starts_at=past_start.isoformat(),
            ends_at=(past_start + timedelta(hours=2)).isoformat(),
        ),
    )
    await client.post("/api/v1/auth/logout")
    await signup(client, "Policy Attendee")
    for event, expected in ((disabled, "closed"), (cancelled, "cancelled"), (started, "started")):
        response = await client.post(
            f"/api/v1/events/{event['id']}/registrations",
            headers={"X-Client-Mutation-Id": f"closed-{event['id']}"},
        )
        assert response.status_code == 409
        assert expected in response.json()["error"]["message"].lower()
