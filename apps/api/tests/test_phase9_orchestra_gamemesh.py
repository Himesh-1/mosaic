import pytest
import uuid
from httpx import AsyncClient

from apps.api.src.services.creator_validator import (
    validate_game_configuration,
    get_all_creator_templates,
)


def test_creator_validator_reachability_and_cycle_detection():
    # 1. Valid configuration
    valid_stages = [
        {
            "id": "s1",
            "title": "Stage 1",
            "challenges": [{"id": "c1", "title": "C1"}],
        }
    ]
    valid_rules = [
        {
            "id": "r1",
            "trigger": {"event": "challenge_completed"},
            "conditions": [{"field": "points", "operator": ">=", "value": 10}],
            "actions": [{"action_type": "advance_stage"}],
        }
    ]
    res = validate_game_configuration(valid_stages, valid_rules)
    assert res.is_valid is True
    assert len(res.errors) == 0

    # 2. Cycle detection: action triggers exact same event
    cycle_rules = [
        {
            "id": "r2",
            "trigger": {"event": "custom_loop"},
            "actions": [{"action_type": "trigger_event", "event": "custom_loop"}],
        }
    ]
    res_cycle = validate_game_configuration(valid_stages, cycle_rules)
    assert res_cycle.is_valid is False
    assert any("cycle" in e.message.lower() for e in res_cycle.errors)

    # 3. Invalid action allowlist
    bad_action_rules = [
        {
            "id": "r3",
            "trigger": {"event": "start"},
            "actions": [{"action_type": "execute_arbitrary_python_code"}],
        }
    ]
    res_bad = validate_game_configuration(valid_stages, bad_action_rules)
    assert res_bad.is_valid is False
    assert any("not allowed" in e.message.lower() for e in res_bad.errors)


@pytest.mark.asyncio
async def test_device_capability_registry_and_orchestra_lifecycle(client: AsyncClient):
    # 1. Register User A and create a space
    email_a = f"orchestra_host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_a, "password": "password1234", "display_name": "Orchestra Maestro"},
    )

    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Orchestra Test Space", "template": "gathering"},
        headers={"X-Client-Mutation-Id": str(uuid.uuid4())},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 2. Register device capability
    reg_cap_resp = await client.post(
        f"/api/v1/spaces/{space_id}/orchestra/capabilities",
        json={
            "device_id": "phone-alpha-123",
            "device_label": "Pixel 8 Pro",
            "client_type": "mobile_browser",
            "capabilities": {
                "display": {"supported": True, "permitted": True, "status": "ready"},
                "vibrate": {"supported": True, "permitted": True, "status": "ready"},
                "audio": {"supported": True, "permitted": True, "status": "ready"},
            },
        },
    )
    assert reg_cap_resp.status_code == 200
    cap_data = reg_cap_resp.json()
    assert cap_data["device_id"] == "phone-alpha-123"
    assert "vibrate" in cap_data["capabilities"]

    # 3. List capabilities in space
    list_cap_resp = await client.get(f"/api/v1/spaces/{space_id}/orchestra/capabilities")
    assert list_cap_resp.status_code == 200
    assert list_cap_resp.json()["total_count"] >= 1

    # 4. Create Orchestra session with action plan
    session_resp = await client.post(
        f"/api/v1/spaces/{space_id}/orchestra/sessions",
        json={
            "title": "Midnight Synchronized Cue",
            "description": "Simultaneous flash and audio cue across all phones",
            "action_plan": [
                {
                    "id": "act-flash-1",
                    "action_type": "visual_cue",
                    "target_type": "all",
                    "parameters": {"color": "#FFD700", "duration_ms": 1500},
                    "sequence": 1,
                    "timeout_seconds": 30,
                },
                {
                    "id": "act-audio-2",
                    "action_type": "audio_chime",
                    "target_type": "all",
                    "parameters": {"sound": "bell", "volume": 0.8},
                    "sequence": 2,
                    "timeout_seconds": 30,
                },
            ],
        },
    )
    assert session_resp.status_code == 201
    session_data = session_resp.json()
    session_id = session_data["id"]
    assert session_data["status"] == "ready"
    assert len(session_data["action_plan"]) == 2

    # 5. Dispatch first action
    dispatch_resp = await client.post(f"/api/v1/spaces/{space_id}/orchestra/sessions/{session_id}/dispatch?action_index=0")
    assert dispatch_resp.status_code == 200
    assert dispatch_resp.json()["status"] == "running"

    # 6. Acknowledge action from device
    ack_resp = await client.post(
        f"/api/v1/spaces/{space_id}/orchestra/sessions/{session_id}/actions/act-flash-1/ack",
        json={"device_id": "phone-alpha-123", "status": "executed"},
    )
    assert ack_resp.status_code == 200
    assert ack_resp.json()["status"] == "executed"

    # 7. Check session state reflects execution
    get_session_resp = await client.get(f"/api/v1/spaces/{space_id}/orchestra/sessions/{session_id}")
    assert get_session_resp.status_code == 200
    states = get_session_resp.json()["action_states"]
    assert states.get("act-flash-1", {}).get("phone-alpha-123") == "executed"

    # 8. Complete session
    status_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/orchestra/sessions/{session_id}/status",
        json={"status": "completed"},
    )
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "completed"


@pytest.mark.asyncio
async def test_gamemesh_multiplayer_session_and_reconciliation(client: AsyncClient):
    # Register host and create space & game
    email_host = f"mesh_host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_host, "password": "password1234", "display_name": "Arena Master"},
    )

    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "GameMesh Space", "template": "gathering"},
        headers={"X-Client-Mutation-Id": str(uuid.uuid4())},
    )
    space_id = space_resp.json()["id"]

    # Create game definition in space
    game_resp = await client.post(
        f"/api/v1/spaces/{space_id}/creator/games",
        json={
            "title": "Arena Battle Game",
            "template_type": "trivia_trail",
            "stages": [
                {
                    "id": "stg-arena-1",
                    "title": "The Grand Arena Gate",
                    "challenges": [
                        {
                            "id": "chal-gate-pass",
                            "title": "Passphrase",
                            "challenge_type": "text",
                            "question": "Speak the password to open the iron gate.",
                            "secret_answer": "opensesame",
                            "points": 50,
                            "clue": "An Arabian Nights phrase",
                        }
                    ],
                }
            ],
            "rules": [],
        },
    )
    assert game_resp.status_code == 201
    game_id = game_resp.json()["id"]

    # Create GameMesh multiplayer session
    create_session_resp = await client.post(
        f"/api/v1/spaces/{space_id}/gamemesh/sessions",
        json={
            "game_id": game_id,
            "game_version": "v1.0",
            "title": "Tournament Round 1",
            "team_mode": True,
            "teams": ["Red Dragons", "Blue Titans"],
        },
    )
    assert create_session_resp.status_code == 201
    session_data = create_session_resp.json()
    session_id = session_data["id"]
    assert session_data["state_version"] == 1
    assert "Red Dragons" in session_data["team_scores"]

    # Host joins Red Dragons
    join_resp = await client.post(
        f"/api/v1/spaces/{space_id}/gamemesh/sessions/{session_id}/join",
        json={"team": "Red Dragons", "role": "captain", "device_id": "dev-host-01"},
    )
    assert join_resp.status_code == 200
    assert join_resp.json()["state_version"] == 2
    assert len(join_resp.json()["participants"]) == 1

    # Activate session
    activate_resp = await client.patch(
        f"/api/v1/spaces/{space_id}/gamemesh/sessions/{session_id}/status",
        json={"status": "active"},
    )
    assert activate_resp.status_code == 200
    assert activate_resp.json()["status"] == "active"

    # Submit incorrect action
    wrong_action = await client.post(
        f"/api/v1/spaces/{space_id}/gamemesh/sessions/{session_id}/action",
        json={"action_type": "submit_answer", "target_id": "chal-gate-pass", "payload": {"answer": "wrongpass"}},
    )
    assert wrong_action.status_code == 200
    assert wrong_action.json()["success"] is False

    # Submit correct action
    mutation_id = str(uuid.uuid4())
    correct_action = await client.post(
        f"/api/v1/spaces/{space_id}/gamemesh/sessions/{session_id}/action",
        json={
            "action_type": "submit_answer",
            "target_id": "chal-gate-pass",
            "payload": {"answer": "opensesame"},
            "client_mutation_id": mutation_id,
        },
    )
    assert correct_action.status_code == 200
    action_data = correct_action.json()
    assert action_data["success"] is True
    assert action_data["points_awarded"] == 50
    assert action_data["unlocked_clue"] == "An Arabian Nights phrase"

    # Verify idempotency retry
    retry_action = await client.post(
        f"/api/v1/spaces/{space_id}/gamemesh/sessions/{session_id}/action",
        json={
            "action_type": "submit_answer",
            "target_id": "chal-gate-pass",
            "payload": {"answer": "opensesame"},
            "client_mutation_id": mutation_id,
        },
    )
    assert retry_action.status_code == 200
    assert retry_action.json()["points_awarded"] == 50

    # Verify state version and team score updated
    session_check = await client.get(f"/api/v1/spaces/{space_id}/gamemesh/sessions/{session_id}")
    assert session_check.status_code == 200
    updated_session = session_check.json()
    assert updated_session["team_scores"]["Red Dragons"] == 50
    assert updated_session["participants"][0]["score"] == 50
    state_version = updated_session["state_version"]

    # Reconcile state
    reconcile_resp = await client.post(
        f"/api/v1/spaces/{space_id}/gamemesh/sessions/{session_id}/reconcile",
        json={"known_state_version": state_version},
    )
    assert reconcile_resp.status_code == 200
    assert reconcile_resp.json()["is_in_sync"] is True


@pytest.mark.asyncio
async def test_creator_platform_templates_validation_and_publishing(client: AsyncClient):
    # 1. List verified creator templates
    templates_resp = await client.get("/api/v1/creator/templates")
    assert templates_resp.status_code == 200
    templates = templates_resp.json()
    assert len(templates) >= 6
    template_types = [t["template_type"] for t in templates]
    assert "scavenger_hunt" in template_types
    assert "team_competition" in template_types
    assert "photo_challenge" in template_types

    # 2. Register & create space
    email_creator = f"creator_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_creator, "password": "password1234", "display_name": "Game Creator"},
    )

    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Creator Studio Space", "template": "gathering"},
        headers={"X-Client-Mutation-Id": str(uuid.uuid4())},
    )
    space_id = space_resp.json()["id"]

    # 3. Create draft from template
    draft_resp = await client.post(
        f"/api/v1/spaces/{space_id}/creator/games",
        json={
            "title": "Alpine Scavenger Adventure",
            "description": "High altitude waypoint quest",
            "template_type": "scavenger_hunt",
            "visibility": "community",
        },
    )
    assert draft_resp.status_code == 201
    draft_data = draft_resp.json()
    game_id = draft_data["id"]
    assert len(draft_data["stages"]) >= 1

    # 4. Validate valid draft
    validate_resp = await client.post(f"/api/v1/spaces/{space_id}/creator/games/{game_id}/validate")
    assert validate_resp.status_code == 200
    val_data = validate_resp.json()
    assert val_data["is_valid"] is True
    assert len(val_data["errors"]) == 0

    # 5. Publish version
    publish_resp = await client.post(
        f"/api/v1/spaces/{space_id}/creator/games/{game_id}/publish",
        json={"version_tag": "v1.0", "release_notes": "Initial launch of Alpine Hunt"},
    )
    assert publish_resp.status_code == 200
    pub_data = publish_resp.json()
    assert pub_data["version_tag"] == "v1.0"
    assert pub_data["version_hash"] is not None

    # 6. List published versions
    versions_resp = await client.get(f"/api/v1/spaces/{space_id}/creator/games/{game_id}/versions")
    assert versions_resp.status_code == 200
    assert len(versions_resp.json()) == 1
    assert versions_resp.json()[0]["version_tag"] == "v1.0"

    # 7. Discover community games
    discover_resp = await client.get("/api/v1/creator/games/discover")
    assert discover_resp.status_code == 200
    items = discover_resp.json()
    assert any(item["game_id"] == game_id for item in items)


@pytest.mark.asyncio
async def test_creator_cloning_and_space_authorization(client: AsyncClient):
    # User A creates space A and a game
    email_user_a = f"usera_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_user_a, "password": "password1234", "display_name": "User Alpha"},
    )

    space_a = (
        await client.post(
            "/api/v1/spaces",
            json={"title": "Space A Source", "template": "gathering"},
            headers={"X-Client-Mutation-Id": str(uuid.uuid4())},
        )
    ).json()["id"]

    draft_resp = await client.post(
        f"/api/v1/spaces/{space_a}/creator/games",
        json={"title": "Master Riddle Game", "template_type": "mystery_trail"},
    )
    game_id = draft_resp.json()["id"]

    # User A creates space B
    space_b = (
        await client.post(
            "/api/v1/spaces",
            json={"title": "Space B Destination", "template": "gathering"},
            headers={"X-Client-Mutation-Id": str(uuid.uuid4())},
        )
    ).json()["id"]

    # Clone game into Space B
    clone_resp = await client.post(
        f"/api/v1/spaces/{space_a}/creator/games/{game_id}/clone",
        json={"target_space_id": space_b, "new_title": "Adapted Space B Riddle"},
    )
    assert clone_resp.status_code == 201
    cloned_data = clone_resp.json()
    assert cloned_data["space_id"] == space_b
    assert cloned_data["title"] == "Adapted Space B Riddle"

    # Register User B (not member of Space A)
    email_user_b = f"userb_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_user_b, "password": "password1234", "display_name": "User Beta"},
    )

    # Unauthorized access to Space A orchestra should return 403
    unauth_resp = await client.get(f"/api/v1/spaces/{space_a}/orchestra/sessions")
    assert unauth_resp.status_code == 403

    # Unauthorized access to Space A gamemesh should return 403
    unauth_mesh = await client.get(f"/api/v1/spaces/{space_a}/gamemesh/sessions")
    assert unauth_mesh.status_code == 403
