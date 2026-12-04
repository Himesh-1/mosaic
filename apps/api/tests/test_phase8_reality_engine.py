import pytest
import uuid
from httpx import AsyncClient

from apps.api.src.schemas.reality import (
    RealityRule,
    RuleAction,
    RuleCondition,
    RuleTrigger,
)
from apps.api.src.services.reality_engine import (
    evaluate_condition,
    evaluate_rules,
)


def test_reality_engine_condition_evaluation_and_limits():
    # 1. Test Condition operators
    cond_eq = RuleCondition(field="submission.is_correct", operator="equals", value=True)
    assert evaluate_condition(cond_eq, {"submission": {"is_correct": True}}) is True
    assert evaluate_condition(cond_eq, {"submission": {"is_correct": False}}) is False

    cond_gt = RuleCondition(field="progress.score", operator="greater_than", value=50)
    assert evaluate_condition(cond_gt, {"progress": {"score": 60}}) is True
    assert evaluate_condition(cond_gt, {"progress": {"score": 40}}) is False

    cond_contains = RuleCondition(field="submission.answer", operator="contains", value="piano")
    assert evaluate_condition(cond_contains, {"submission": {"answer": "A grand piano instrument"}}) is True
    assert evaluate_condition(cond_contains, {"submission": {"answer": "guitar"}}) is False

    cond_in = RuleCondition(field="checkpoint.id", operator="in", value=["cp-1", "cp-2"])
    assert evaluate_condition(cond_in, {"checkpoint": {"id": "cp-1"}}) is True
    assert evaluate_condition(cond_in, {"checkpoint": {"id": "cp-9"}}) is False

    # 2. Test Rule Evaluation & Depth Safeguards
    rule = RealityRule(
        id="rule-test-1",
        name="Test Advance Rule",
        trigger=RuleTrigger(trigger_type="challenge.submitted"),
        conditions=[
            RuleCondition(field="submission.is_correct", operator="equals", value=True)
        ],
        actions=[
            RuleAction(action_type="unlock_stage", params={"advance": 1})
        ],
        is_enabled=True,
    )

    # Trigger matches & condition satisfied
    actions = evaluate_rules([rule], "challenge.submitted", {"submission": {"is_correct": True}}, depth=0)
    assert len(actions) == 1
    assert actions[0].action_type == "unlock_stage"

    # Trigger mismatch
    actions_mismatch = evaluate_rules([rule], "other.trigger", {"submission": {"is_correct": True}}, depth=0)
    assert len(actions_mismatch) == 0

    # Recursion loop safeguard (depth >= 3)
    actions_loop = evaluate_rules([rule], "challenge.submitted", {"submission": {"is_correct": True}}, depth=3)
    assert len(actions_loop) == 0


@pytest.mark.asyncio
async def test_game_lifecycle_and_secret_answer_sanitization(client: AsyncClient):
    # 1. Register host and create space
    email_host = f"gamehost_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_host, "password": "password1234", "display_name": "Game Master"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Haunted Castle Experience", "template": "adventure"},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 2. Create game from template
    create_resp = await client.post(
        f"/api/v1/spaces/{space_id}/games",
        json={
            "title": "Mystery of the Forgotten Keep",
            "description": "An interactive IRL adventure through historic corridors",
            "template": "mystery_trail",
            "mode": "shared",
        },
    )
    assert create_resp.status_code == 201
    game_data = create_resp.json()
    game_id = game_data["id"]
    assert game_data["title"] == "Mystery of the Forgotten Keep"
    assert game_data["status"] == "draft"
    assert game_data["stage_count"] == 3

    # 3. Register a regular participant and query the game
    email_player = f"player_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_player, "password": "password1234", "display_name": "Explorer Jack"},
    )

    # Join the space
    invite_resp = await client.post(
        f"/api/v1/spaces/{space_id}/invites",
        headers={"Authorization": f"Bearer dummy"},
    )
    # Re-login host to make invite, or directly query with host vs player:
    # Notice: player is not yet a member of space_id, so GET should be 403
    forbidden_resp = await client.get(f"/api/v1/spaces/{space_id}/games/{game_id}")
    assert forbidden_resp.status_code == 403

    # Re-login as Host to publish game
    await client.post(
        "/api/v1/auth/login",
        json={"email": email_host, "password": "password1234"},
    )

    # Verify secret_answer is stripped from public output in GameResponse
    get_resp = await client.get(f"/api/v1/spaces/{space_id}/games/{game_id}")
    assert get_resp.status_code == 200
    res_stages = get_resp.json()["stages"]
    for stg in res_stages:
        for ch in stg["challenges"]:
            assert "secret_answer" not in ch

    # Publish the game
    pub_resp = await client.post(f"/api/v1/spaces/{space_id}/games/{game_id}/publish")
    assert pub_resp.status_code == 200
    assert pub_resp.json()["status"] == "active"


@pytest.mark.asyncio
async def test_mystery_trail_gameplay_progression(client: AsyncClient):
    # 1. Setup host and space
    email_host = f"host_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_host, "password": "password1234", "display_name": "Dungeon Master"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Campus Mystery Game", "template": "gathering"},
    )
    space_id = space_resp.json()["id"]

    # 2. Create and publish Mystery Trail
    create_resp = await client.post(
        f"/api/v1/spaces/{space_id}/games",
        json={
            "title": "Campus Clue Hunt",
            "template": "mystery_trail",
            "mode": "shared",
        },
    )
    game_id = create_resp.json()["id"]
    await client.post(f"/api/v1/spaces/{space_id}/games/{game_id}/publish")

    # 3. Check initial progress
    prog_resp = await client.get(f"/api/v1/spaces/{space_id}/games/{game_id}/progress")
    assert prog_resp.status_code == 200
    prog = prog_resp.json()
    assert prog["current_stage_index"] == 0
    assert prog["score"] == 0
    assert prog["status"] == "in_progress"

    # 4. Submit WRONG answer
    wrong_sub = await client.post(
        f"/api/v1/spaces/{space_id}/games/{game_id}/submit",
        json={"challenge_id": "challenge-0-1", "answer": "trumpet"},
    )
    assert wrong_sub.status_code == 200
    assert wrong_sub.json()["is_correct"] is False
    assert wrong_sub.json()["stage_unlocked"] is False

    # 5. Submit CORRECT answer for Stage 0 ("piano")
    correct_sub = await client.post(
        f"/api/v1/spaces/{space_id}/games/{game_id}/submit",
        json={"challenge_id": "challenge-0-1", "answer": "piano"},
    )
    assert correct_sub.status_code == 200
    res_sub = correct_sub.json()
    assert res_sub["is_correct"] is True
    assert res_sub["points_awarded"] == 20
    assert res_sub["stage_unlocked"] is True
    assert res_sub["new_stage_index"] == 1

    # Verify progress is at Stage 1 and score updated
    prog1 = (await client.get(f"/api/v1/spaces/{space_id}/games/{game_id}/progress")).json()
    assert prog1["current_stage_index"] == 1
    assert prog1["score"] >= 20

    # 6. Idempotency test: submit "piano" again -> does not re-advance or corrupt state
    dupe_sub = await client.post(
        f"/api/v1/spaces/{space_id}/games/{game_id}/submit",
        json={"challenge_id": "challenge-0-1", "answer": "piano"},
    )
    # Challenge is no longer in current active stage (which is now stage 1)
    assert dupe_sub.status_code == 400

    # 7. Check-in at Stage 1 Checkpoint
    checkin_resp = await client.post(
        f"/api/v1/spaces/{space_id}/games/{game_id}/checkin",
        json={"checkpoint_id": "cp-1", "manual_fallback": True},
    )
    assert checkin_resp.status_code == 200
    res_cp = checkin_resp.json()
    assert res_cp["verified"] is True
    assert res_cp["verification_method"] == "manual"
    assert res_cp["revealed_clue"] is not None

    # 8. Submit Stage 1 Choice Challenge ("2026")
    stg1_sub = await client.post(
        f"/api/v1/spaces/{space_id}/games/{game_id}/submit",
        json={"challenge_id": "challenge-1-1", "answer": "2026"},
    )
    assert stg1_sub.status_code == 200
    assert stg1_sub.json()["is_correct"] is True
    assert stg1_sub.json()["new_stage_index"] == 2

    # 9. Submit Final Stage 2 Challenge ("together")
    final_sub = await client.post(
        f"/api/v1/spaces/{space_id}/games/{game_id}/submit",
        json={"challenge_id": "challenge-2-1", "answer": "together"},
    )
    assert final_sub.status_code == 200
    assert final_sub.json()["is_correct"] is True
    assert final_sub.json()["game_completed"] is True

    # 10. Check Leaderboard
    lead_resp = await client.get(f"/api/v1/spaces/{space_id}/games/{game_id}/leaderboard")
    assert lead_resp.status_code == 200
    lead = lead_resp.json()
    assert len(lead) >= 1
    assert lead[0]["score"] > 0


@pytest.mark.asyncio
async def test_cross_space_game_isolation(client: AsyncClient):
    # User A in Space A
    email_a = f"usera_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_a, "password": "password1234", "display_name": "User Alpha"},
    )
    space_a_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Space A Confidential", "template": "gathering"},
    )
    space_a_id = space_a_resp.json()["id"]

    game_resp = await client.post(
        f"/api/v1/spaces/{space_a_id}/games",
        json={"title": "Classified Mission", "template": "scavenger_hunt"},
    )
    game_id = game_resp.json()["id"]

    # User B in Space B
    email_b = f"userb_{uuid.uuid4().hex[:6]}@example.com"
    await client.post(
        "/api/v1/auth/register",
        json={"email": email_b, "password": "password1234", "display_name": "User Beta"},
    )

    # User B attempts to access Space A Game list
    list_resp = await client.get(f"/api/v1/spaces/{space_a_id}/games")
    assert list_resp.status_code == 403

    # User B attempts to access Space A Game details
    detail_resp = await client.get(f"/api/v1/spaces/{space_a_id}/games/{game_id}")
    assert detail_resp.status_code == 403

    # User B attempts to submit answer to Space A Game
    sub_resp = await client.post(
        f"/api/v1/spaces/{space_a_id}/games/{game_id}/submit",
        json={"challenge_id": "sh-0-1", "answer": "west"},
    )
    assert sub_resp.status_code == 403
