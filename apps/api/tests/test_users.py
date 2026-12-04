import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_check_username_endpoint(client: AsyncClient):
    # Valid and available username
    res = await client.get("/api/v1/users/check-username?username=cool_coder99")
    assert res.status_code == 200
    data = res.json()
    assert data["valid"] is True
    assert data["available"] is True

    # Valid with @ prefix
    res = await client.get("/api/v1/users/check-username?username=@cool_coder99")
    assert res.status_code == 200
    data = res.json()
    assert data["valid"] is True
    assert data["available"] is True

    # Reserved username
    res = await client.get("/api/v1/users/check-username?username=admin")
    assert res.status_code == 200
    data = res.json()
    assert data["valid"] is False
    assert data["available"] is False
    assert "reserved" in data["message"]

    # Invalid regex (too short, uppercase, or invalid characters)
    res = await client.get("/api/v1/users/check-username?username=ab")
    assert res.status_code == 200
    data = res.json()
    assert data["valid"] is False
    assert data["available"] is False

    res = await client.get("/api/v1/users/check-username?username=CoolUser!")
    assert res.status_code == 200
    data = res.json()
    assert data["valid"] is False
    assert data["available"] is False


@pytest.mark.asyncio
async def test_user_profile_claim_and_follow_flow(client: AsyncClient):
    # 1. Register User 1
    u1_reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "alice@example.com", "password": "password123", "display_name": "Alice"},
    )
    assert u1_reg.status_code in (200, 201)
    u1_id = u1_reg.json()["user"]["id"]
    u1_cookie = u1_reg.headers.get("set-cookie")

    # 2. Register User 2
    u2_reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "bob@example.com", "password": "password123", "display_name": "Bob"},
    )
    assert u2_reg.status_code in (200, 201)
    u2_id = u2_reg.json()["user"]["id"]
    u2_cookie = u2_reg.headers.get("set-cookie")

    # 3. User 1 claims username and updates profile
    headers_u1 = {"Cookie": u1_cookie} if u1_cookie else {}
    headers_u2 = {"Cookie": u2_cookie} if u2_cookie else {}

    patch_res = await client.patch(
        "/api/v1/users/me",
        headers=headers_u1,
        json={
            "username": "alice_dev",
            "bio": "Building the future of shared experiences",
            "skills": ["React", "Python", "FastAPI"],
            "interests": ["Hackathons", "Travel"],
            "links": ["https://github.com/alice"],
            "is_private": False,
        },
    )
    assert patch_res.status_code == 200
    profile_data = patch_res.json()
    assert profile_data["username"] == "alice_dev"
    assert profile_data["bio"] == "Building the future of shared experiences"
    assert "React" in profile_data["skills"]

    # Verify check-username now shows taken for alice_dev
    chk_res = await client.get("/api/v1/users/check-username?username=alice_dev", headers=headers_u2)
    assert chk_res.status_code == 200
    assert chk_res.json()["available"] is False

    # 4. User 2 cannot claim alice_dev
    dup_res = await client.patch(
        "/api/v1/users/me",
        headers=headers_u2,
        json={"username": "alice_dev"},
    )
    assert dup_res.status_code == 400

    # User 2 claims bob_builder
    u2_claim = await client.patch(
        "/api/v1/users/me",
        headers=headers_u2,
        json={"username": "bob_builder", "bio": "Software Craftsman"},
    )
    assert u2_claim.status_code == 200
    assert u2_claim.json()["username"] == "bob_builder"

    # 5. Fetch Alice's public profile by username (both with and without @)
    pub_res = await client.get("/api/v1/users/alice_dev", headers=headers_u2)
    assert pub_res.status_code == 200
    pub_data = pub_res.json()
    assert pub_data["username"] == "alice_dev"
    assert pub_data["followers_count"] == 0
    assert pub_data["is_following"] is False

    pub_res_at = await client.get("/api/v1/users/@alice_dev", headers=headers_u2)
    assert pub_res_at.status_code == 200
    assert pub_res_at.json()["username"] == "alice_dev"

    # 6. Bob follows Alice using handle with @ and idempotency mutation ID
    mutation_id = "mutation-follow-12345"
    headers_u2_mutation = {**headers_u2, "X-Client-Mutation-Id": mutation_id}

    follow_res = await client.post(f"/api/v1/users/@alice_dev/follow", headers=headers_u2_mutation)
    assert follow_res.status_code == 200
    follow_data = follow_res.json()
    assert follow_data["following"] is True
    assert follow_data["status"] == "accepted"
    assert follow_data["followers_count"] == 1

    # Idempotent retry: re-sending the same mutation ID must return prior outcome without toggling off!
    follow_retry = await client.post(f"/api/v1/users/@alice_dev/follow", headers=headers_u2_mutation)
    assert follow_retry.status_code == 200
    assert follow_retry.json()["following"] is True
    assert follow_retry.json()["followers_count"] == 1

    # Fetch Alice's profile again -> should show Bob is following
    pub_res2 = await client.get("/api/v1/users/alice_dev", headers=headers_u2)
    assert pub_res2.status_code == 200
    assert pub_res2.json()["followers_count"] == 1
    assert pub_res2.json()["is_following"] is True

    # 7. Unfollow toggle (without mutation ID)
    unfollow_res = await client.post(f"/api/v1/users/{u1_id}/follow", headers=headers_u2)
    assert unfollow_res.status_code == 200
    assert unfollow_res.json()["following"] is False
    assert unfollow_res.json()["followers_count"] == 0

    # Cannot follow self
    self_follow = await client.post(f"/api/v1/users/{u2_id}/follow", headers=headers_u2)
    assert self_follow.status_code == 400


@pytest.mark.asyncio
async def test_private_profile_and_event_visibility(client: AsyncClient):
    # 1. Register private user
    priv_reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "private@example.com", "password": "password123", "display_name": "PrivateUser"},
    )
    priv_cookie = priv_reg.headers.get("set-cookie")
    priv_headers = {"Cookie": priv_cookie} if priv_cookie else {}

    # Update to private
    patch_res = await client.patch(
        "/api/v1/users/me",
        headers=priv_headers,
        json={"username": "secret_agent", "is_private": True, "skills": ["Stealth", "Python"]},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["is_private"] is True

    # 2. Register viewer
    viewer_reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "viewer@example.com", "password": "password123", "display_name": "Viewer"},
    )
    viewer_cookie = viewer_reg.headers.get("set-cookie")
    viewer_headers = {"Cookie": viewer_cookie} if viewer_cookie else {}

    # Viewer follows private user -> should be pending
    follow_res = await client.post("/api/v1/users/@secret_agent/follow", headers=viewer_headers)
    assert follow_res.status_code == 200
    assert follow_res.json()["following"] is False
    assert follow_res.json()["status"] == "pending"

    # Viewer checks profile -> is_following is False, follow_status is pending
    profile_res = await client.get("/api/v1/users/secret_agent", headers=viewer_headers)
    assert profile_res.status_code == 200
    data = profile_res.json()
    assert data["is_private"] is True
    assert data["is_following"] is False
    assert data["follow_status"] == "pending"
    assert data["attended_events"] == []


@pytest.mark.asyncio
async def test_space_types_and_capabilities(client: AsyncClient):
    # Register host
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "host@example.com", "password": "password123", "display_name": "Host"},
    )
    cookie = reg.headers.get("set-cookie")
    headers = {"Cookie": cookie} if cookie else {}

    # Create personal trip space
    trip_res = await client.post(
        "/api/v1/spaces",
        headers=headers,
        json={
            "title": "Goa Roadtrip",
            "template": "trip",
            "space_type": "personal",
        },
    )
    assert trip_res.status_code == 201
    trip_data = trip_res.json()
    assert trip_data["space_type"] == "personal"
    assert "timeline" in trip_data["enabled_capabilities"]
    assert "bills" in trip_data["enabled_capabilities"]
    assert trip_data["is_public"] is False

    # Create event hackathon space
    event_res = await client.post(
        "/api/v1/spaces",
        headers=headers,
        json={
            "title": "HackIndia 2027",
            "template": "event",
            "space_type": "event",
            "is_public": True,
        },
    )
    assert event_res.status_code == 201
    event_data = event_res.json()
    assert event_data["space_type"] == "event"
    assert event_data["is_public"] is True
    assert "expo" in event_data["enabled_capabilities"]
    assert "orchestra" in event_data["enabled_capabilities"]
