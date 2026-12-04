import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_event_platform_lifecycle(client: AsyncClient):
    # 1. Register Organizer
    org_resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "organizer@hackfest.org",
            "password": "secure_password_123",
            "display_name": "Campus Lead",
        },
    )
    assert org_resp.status_code == 201

    # 2. Create Event Space with custom vanity slug and entry PIN
    create_resp = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Annual University HackFest 2026",
            "template": "team",
            "custom_slug": "hackfest26",
            "entry_pin": "FEST26",
            "event_type": "hackathon",
            "description": "500 hackers building together on campus.",
        },
    )
    assert create_resp.status_code == 201
    space_data = create_resp.json()
    assert space_data["custom_slug"] == "hackfest26"
    assert space_data["entry_pin"] == "FEST26"
    assert space_data["event_type"] == "hackathon"
    space_id = space_data["id"]

    # 3. Lookup event by entry PIN (#FEST26)
    lookup_pin = await client.get("/api/v1/spaces/lookup/%23FEST26")
    assert lookup_pin.status_code == 200
    pin_preview = lookup_pin.json()
    assert pin_preview["space_id"] == space_id
    assert pin_preview["space_title"] == "Annual University HackFest 2026"
    assert pin_preview["entry_pin"] == "FEST26"
    assert pin_preview["token"] is not None
    join_token = pin_preview["token"]

    # 4. Lookup event by vanity slug (hackfest26)
    lookup_slug = await client.get("/api/v1/spaces/lookup/hackfest26")
    assert lookup_slug.status_code == 200
    assert lookup_slug.json()["space_id"] == space_id

    # 5. Join as a new guest attendee using role_tag (e.g. Lead Hacker)
    client.cookies.clear()
    join_resp = await client.post(
        f"/api/v1/invites/{join_token}/join",
        json={
            "display_name": "Alex Hacker",
            "role_tag": "Lead Hacker",
        },
    )
    assert join_resp.status_code == 200

    # 6. Verify attendee badge role_tag appears in space members list
    members_resp = await client.get(f"/api/v1/spaces/{space_id}/members")
    assert members_resp.status_code == 200
    members = members_resp.json()["members"]
    attendee = next((m for m in members if m["display_name"] == "Alex Hacker"), None)
    assert attendee is not None
    assert attendee["role_tag"] == "Lead Hacker"

    # 7. Test slug uniqueness conflict
    duplicate_slug_resp = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Conflicting Fest",
            "custom_slug": "hackfest26",
        },
    )
    assert duplicate_slug_resp.status_code == 400


@pytest.mark.asyncio
async def test_live_qa_and_stage_pinning(client: AsyncClient):
    # 1. Register Host
    host_resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "host_qa@hackfest.org",
            "password": "secure_password_123",
            "display_name": "Stage Host",
        },
    )
    assert host_resp.status_code == 201

    # 2. Create Space
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Live Keynote & AMA", "template": "event"},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 3. Create Invite
    invite_resp = await client.post(f"/api/v1/spaces/{space_id}/invites", json={})
    assert invite_resp.status_code == 201
    token = invite_resp.json()["token"]

    # 4. Join as Attendee 1
    client.cookies.clear()
    join1 = await client.post(
        f"/api/v1/invites/{token}/join",
        json={"display_name": "Audience Member 1", "role_tag": "Hacker"},
    )
    assert join1.status_code == 200

    # 5. Attendee 1 posts a question
    q_resp = await client.post(
        f"/api/v1/spaces/{space_id}/questions",
        json={
            "question": "What is the judging criteria for AI projects?",
            "is_anonymous": False,
        },
    )
    assert q_resp.status_code == 201
    q_data = q_resp.json()
    assert q_data["type"] == "question"
    assert q_data["content"]["question"] == "What is the judging criteria for AI projects?"
    assert q_data["content"]["upvote_count"] == 1
    assert q_data["content"]["is_pinned"] is False
    q1_id = q_data["id"]

    # 6. Join as Attendee 2 and upvote the question
    client.cookies.clear()
    join2 = await client.post(
        f"/api/v1/invites/{token}/join",
        json={"display_name": "Audience Member 2", "role_tag": "Mentor"},
    )
    assert join2.status_code == 200

    upvote_resp = await client.post(f"/api/v1/spaces/{space_id}/questions/{q1_id}/upvote")
    assert upvote_resp.status_code == 200
    assert upvote_resp.json()["content"]["upvote_count"] == 2

    # 7. Non-host attempts to pin question to stage -> 403 Forbidden
    forbidden_pin = await client.patch(
        f"/api/v1/spaces/{space_id}/questions/{q1_id}/status",
        json={"is_pinned": True},
    )
    assert forbidden_pin.status_code == 403

    # 8. Host logs in and pins question to stage
    client.cookies.clear()
    login_resp = await client.post(
        "/api/v1/auth/login",
        json={"email": "host_qa@hackfest.org", "password": "secure_password_123"},
    )
    assert login_resp.status_code == 200

    pin_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/questions/{q1_id}/status",
        json={"is_pinned": True},
    )
    assert pin_resp.status_code == 200
    assert pin_resp.json()["content"]["is_pinned"] is True

    # 9. List questions
    list_resp = await client.get(f"/api/v1/spaces/{space_id}/artifacts?type=question")
    assert list_resp.status_code == 200
    questions = list_resp.json()["artifacts"]
    assert len(questions) == 1
    assert questions[0]["id"] == q1_id

