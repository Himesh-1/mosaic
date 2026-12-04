import pytest
from httpx import AsyncClient
from apps.api.src.routers.spaces import CORE_SPACE_CAPABILITIES, TEMPLATE_DEFAULT_CAPABILITIES


@pytest.mark.asyncio
async def test_space_template_default_capabilities(client: AsyncClient):
    """Test that creating spaces with different templates yields correct tailored default capabilities."""
    # 0. Register Host
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "template_host@example.com", "password": "password1234", "display_name": "Template Host"},
    )
    assert reg_resp.status_code == 201

    # 1. Wedding Template
    resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Aarav & Diya Wedding", "template": "wedding"},
    )
    assert resp.status_code == 201
    wedding_space = resp.json()
    assert wedding_space["template"] == "wedding"
    assert wedding_space["event_type"] == "wedding"
    assert "wedding_suite" in wedding_space["enabled_capabilities"]
    assert "guestbook" in wedding_space["enabled_capabilities"]
    for core_cap in CORE_SPACE_CAPABILITIES:
        assert core_cap in wedding_space["enabled_capabilities"]

    # 2. Hackathon Template
    resp = await client.post(
        "/api/v1/spaces",
        json={"title": "AI HackSprint 2027", "template": "hackathon"},
    )
    assert resp.status_code == 201
    hack_space = resp.json()
    assert hack_space["template"] == "hackathon"
    assert hack_space["event_type"] == "hackathon"
    assert "teams" in hack_space["enabled_capabilities"]
    assert "expo" in hack_space["enabled_capabilities"]
    assert "focus" in hack_space["enabled_capabilities"]
    for core_cap in CORE_SPACE_CAPABILITIES:
        assert core_cap in hack_space["enabled_capabilities"]

    # 3. Trip Template
    resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Himalayan Expedition", "template": "trip"},
    )
    assert resp.status_code == 201
    trip_space = resp.json()
    assert trip_space["template"] == "trip"
    assert "bills" in trip_space["enabled_capabilities"]
    assert "foodrun" in trip_space["enabled_capabilities"]
    # Heavy stage tools should NOT be enabled by default
    assert "expo" not in trip_space["enabled_capabilities"]
    assert "sponsors" not in trip_space["enabled_capabilities"]
    for core_cap in CORE_SPACE_CAPABILITIES:
        assert core_cap in trip_space["enabled_capabilities"]


@pytest.mark.asyncio
async def test_space_custom_modular_capabilities_and_patch(client: AsyncClient):
    """Test creating a space with a custom selection of capabilities and dynamically updating them via PATCH."""
    # 0. Register Host
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "custom_host@example.com", "password": "password1234", "display_name": "Custom Host"},
    )
    assert reg_resp.status_code == 201

    # 1. Create with custom selection box choices: core + only 'qa' and 'bills'
    resp = await client.post(
        "/api/v1/spaces",
        json={
            "title": "Minimal Townhall",
            "template": "custom",
            "enabled_capabilities": ["qa", "bills"],
        },
    )
    assert resp.status_code == 201
    space = resp.json()
    space_id = space["id"]
    # Core capabilities must be automatically preserved
    for core_cap in CORE_SPACE_CAPABILITIES:
        assert core_cap in space["enabled_capabilities"]
    assert "qa" in space["enabled_capabilities"]
    assert "bills" in space["enabled_capabilities"]
    assert "games" not in space["enabled_capabilities"]
    assert "wedding_suite" not in space["enabled_capabilities"]

    # 2. Host adds 'games' and 'foodrun' via in-space module selection
    new_caps = list(space["enabled_capabilities"]) + ["games", "foodrun"]
    patch_resp = await client.patch(
        f"/api/v1/spaces/{space_id}",
        json={"enabled_capabilities": new_caps},
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert "games" in updated["enabled_capabilities"]
    assert "foodrun" in updated["enabled_capabilities"]
    assert "qa" in updated["enabled_capabilities"]

    # 3. Host removes 'qa' from active modules
    removed_caps = [c for c in updated["enabled_capabilities"] if c != "qa"]
    patch_resp2 = await client.patch(
        f"/api/v1/spaces/{space_id}",
        json={"enabled_capabilities": removed_caps},
    )
    assert patch_resp2.status_code == 200
    updated2 = patch_resp2.json()
    assert "qa" not in updated2["enabled_capabilities"]
    # Core capabilities still inviolate
    for core_cap in CORE_SPACE_CAPABILITIES:
        assert core_cap in updated2["enabled_capabilities"]
