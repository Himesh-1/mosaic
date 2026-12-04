from datetime import datetime, timedelta, timezone
import uuid

import pytest
from httpx import AsyncClient


def event_payload(**overrides):
    starts = datetime.now(timezone.utc) + timedelta(days=7)
    payload = {
        "title": "Community Garden Workshop",
        "short_description": "Learn to grow food together.",
        "description": "A hands-on afternoon at the community garden.",
        "category": "Workshop",
        "tags": ["gardening", "community"],
        "starts_at": starts.isoformat(),
        "ends_at": (starts + timedelta(hours=2)).isoformat(),
        "time_zone": "Asia/Kolkata",
        "venue_name": "Green Corner",
        "address": "12 Garden Lane",
        "city": "Pune",
        "region": "Maharashtra",
        "country": "India",
        "visibility": "public",
    }
    payload.update(overrides)
    return payload


async def register(client: AsyncClient, label: str):
    clean_label = label.lower().replace(" ", "-")
    response = await client.post(
        "/api/v1/auth/register",
        json={
            "email": f"{clean_label}-{uuid.uuid4().hex[:8]}@example.com",
            "password": "strongpassword123",
            "display_name": label,
        },
    )
    assert response.status_code == 201
    return response.json()["user"]["id"]


@pytest.mark.asyncio
async def test_public_event_draft_publish_search_privacy_and_unpublish(client: AsyncClient):
    await register(client, "Garden Host")
    space = await client.post("/api/v1/spaces", json={"title": "Private Planning Space"})
    assert space.status_code == 201
    space_id = space.json()["id"]

    payload = event_payload(associated_space_id=space_id)
    create = await client.post(
        "/api/v1/events",
        json=payload,
        headers={"X-Client-Mutation-Id": "public-event-create-1"},
    )
    assert create.status_code == 201
    draft = create.json()
    assert draft["publication_status"] == "draft"
    assert draft["associated_space_id"] == space_id
    assert "associated_space_id" not in (await client.get("/api/v1/events")).text
    assert (await client.get(f"/api/v1/events/by-slug/{draft['slug']}")).status_code == 404

    # The same stable mutation key returns the created draft instead of making a duplicate.
    replay = await client.post(
        "/api/v1/events",
        json=payload,
        headers={"X-Client-Mutation-Id": "public-event-create-1"},
    )
    assert replay.status_code == 201
    assert replay.json()["id"] == draft["id"]
    changed_replay = await client.post(
        "/api/v1/events",
        json=event_payload(title="Changed Event With Reused Key", associated_space_id=space_id),
        headers={"X-Client-Mutation-Id": "public-event-create-1"},
    )
    assert changed_replay.status_code == 409

    publish = await client.post(
        f"/api/v1/events/{draft['id']}/publish",
        headers={"X-Client-Mutation-Id": "public-event-publish-1"},
    )
    assert publish.status_code == 200
    assert publish.json()["publication_status"] == "published"

    listing = await client.get("/api/v1/events", params={"q": "grow food", "city": "Pun", "category": "workshop"})
    assert listing.status_code == 200
    listing_data = listing.json()
    assert listing_data["total"] == 1
    assert listing_data["items"][0]["title"] == "Community Garden Workshop"
    assert listing_data["categories"] == ["Workshop"]
    public_detail = await client.get(f"/api/v1/events/by-slug/{draft['slug']}")
    assert public_detail.status_code == 200
    assert public_detail.json()["status"] == "upcoming"
    assert space_id not in public_detail.text
    assert "associated_space_id" not in public_detail.json()
    assert "membership" not in public_detail.text.lower()

    update = await client.patch(
        f"/api/v1/events/{draft['id']}",
        json={"title": "Community Seed Starting Workshop"},
        headers={"X-Client-Mutation-Id": "public-event-update-1"},
    )
    assert update.status_code == 200
    assert (await client.get(f"/api/v1/events/by-slug/{draft['slug']}")).json()["title"] == "Community Seed Starting Workshop"

    unpublish = await client.post(
        f"/api/v1/events/{draft['id']}/unpublish",
        headers={"X-Client-Mutation-Id": "public-event-unpublish-1"},
    )
    assert unpublish.status_code == 200
    assert unpublish.json()["publication_status"] == "unpublished"
    assert (await client.get(f"/api/v1/events/by-slug/{draft['slug']}")).status_code == 404
    assert (await client.get("/api/v1/events")).json()["total"] == 0

    private = await client.post(
        "/api/v1/events",
        json=event_payload(title="Private Organizer Event", visibility="private", associated_space_id=None),
        headers={"X-Client-Mutation-Id": "private-event-create"},
    )
    assert private.status_code == 201
    await client.post(f"/api/v1/events/{private.json()['id']}/publish", headers={"X-Client-Mutation-Id": "private-event-publish"})
    assert (await client.get(f"/api/v1/events/by-slug/{private.json()['slug']}")).status_code == 404
    assert (await client.get("/api/v1/events", params={"q": "Private Organizer"})).json()["total"] == 0


@pytest.mark.asyncio
async def test_public_event_owner_authorization_cancelled_completed_and_pagination(client: AsyncClient):
    await register(client, "First Organizer")
    first = await client.post(
        "/api/v1/events",
        json=event_payload(title="First Public Meetup", category="Meetup"),
        headers={"X-Client-Mutation-Id": "first-event-create"},
    )
    second = await client.post(
        "/api/v1/events",
        json=event_payload(title="Second Public Meetup", category="Meetup", city="Mumbai"),
        headers={"X-Client-Mutation-Id": "second-event-create"},
    )
    assert first.status_code == second.status_code == 201

    await client.post(f"/api/v1/events/{first.json()['id']}/publish", headers={"X-Client-Mutation-Id": "first-publish"})
    await client.post(f"/api/v1/events/{second.json()['id']}/publish", headers={"X-Client-Mutation-Id": "second-publish"})

    page1 = await client.get("/api/v1/events", params={"limit": 1, "offset": 0})
    page2 = await client.get("/api/v1/events", params={"limit": 1, "offset": 1})
    assert page1.json()["total"] == 2
    assert len(page1.json()["items"]) == len(page2.json()["items"]) == 1
    assert page1.json()["items"][0]["id"] != page2.json()["items"][0]["id"]

    await client.post("/api/v1/auth/logout")
    await register(client, "Other Organizer")
    unauthorized = await client.patch(
        f"/api/v1/events/{first.json()['id']}",
        json={"title": "Unauthorized change"},
        headers={"X-Client-Mutation-Id": "other-organizer-edit"},
    )
    assert unauthorized.status_code == 404

    # Cancellation stays visible on detail but not upcoming lists.
    cancelled = await client.post(
        "/api/v1/events",
        json=event_payload(title="Cancelled Outdoor Meetup"),
        headers={"X-Client-Mutation-Id": "cancelled-event-create"},
    )
    # Current user is the other organizer after the prior registration.
    assert cancelled.status_code == 201
    await client.post(f"/api/v1/events/{cancelled.json()['id']}/publish", headers={"X-Client-Mutation-Id": "cancelled-event-publish"})
    cancel = await client.post(
        f"/api/v1/events/{cancelled.json()['id']}/cancel",
        headers={"X-Client-Mutation-Id": "cancelled-event-cancel"},
    )
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "cancelled"
    assert (await client.get("/api/v1/events", params={"q": "Cancelled Outdoor"})).json()["total"] == 0
    assert (await client.get(f"/api/v1/events/by-slug/{cancelled.json()['slug']}")).json()["status"] == "cancelled"

    past_start = datetime.now(timezone.utc) - timedelta(days=2)
    completed = await client.post(
        "/api/v1/events",
        json=event_payload(
            title="Completed Community Meetup",
            starts_at=past_start.isoformat(),
            ends_at=(past_start + timedelta(hours=2)).isoformat(),
        ),
        headers={"X-Client-Mutation-Id": "completed-event-create"},
    )
    assert completed.status_code == 201
    await client.post(f"/api/v1/events/{completed.json()['id']}/publish", headers={"X-Client-Mutation-Id": "completed-event-publish"})
    assert (await client.get(f"/api/v1/events/by-slug/{completed.json()['slug']}")).json()["status"] == "completed"


@pytest.mark.asyncio
async def test_public_event_requires_stable_mutation_id_and_host_for_space_link(client: AsyncClient):
    await register(client, "Space Organizer")
    space = await client.post("/api/v1/spaces", json={"title": "Organizer's Private Space"})
    payload = event_payload(associated_space_id=space.json()["id"])
    missing_key = await client.post("/api/v1/events", json=payload)
    assert missing_key.status_code == 422

    await client.post("/api/v1/auth/logout")
    await register(client, "Non Host")
    forbidden = await client.post(
        "/api/v1/events",
        json=payload,
        headers={"X-Client-Mutation-Id": "bad-space-link-create"},
    )
    assert forbidden.status_code == 403

    # A public Event without an explicit associated Space auto-provisions one upon creation.
    independent = await client.post(
        "/api/v1/events",
        json=event_payload(title="Independent Event", associated_space_id=None),
        headers={"X-Client-Mutation-Id": "independent-event-create"},
    )
    assert independent.status_code == 201
    assert independent.json()["associated_space_id"] is not None

    invalid_range = event_payload(title="Invalid Time Range")
    invalid_range["ends_at"] = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    invalid = await client.post(
        "/api/v1/events",
        json=invalid_range,
        headers={"X-Client-Mutation-Id": "invalid-event-range"},
    )
    assert invalid.status_code == 422
