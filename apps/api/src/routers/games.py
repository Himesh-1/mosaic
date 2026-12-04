import math
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.permissions import get_active_membership, get_host_membership
from apps.api.src.database import get_db
from apps.api.src.models.activity import ActivityEvent
from apps.api.src.models.artifact import Artifact
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.user import User
from apps.api.src.schemas.reality import (
    ChallengeDefinition,
    ChallengePublic,
    CheckpointDef,
    CheckinCheckpointRequest,
    CheckinCheckpointResponse,
    CreateGameRequest,
    GameProgressResponse,
    GameResponse,
    LeaderboardEntry,
    RealityRule,
    StageDefinition,
    StagePublic,
    SubmitChallengeRequest,
    SubmitChallengeResponse,
    UpdateGameRequest,
)
from apps.api.src.services.activity import build_event_envelope, connection_manager, record_activity_event
from apps.api.src.services.idempotency import (
    check_idempotency,
    compute_request_fingerprint,
    save_idempotency_receipt,
)
from apps.api.src.services.reality_engine import (
    evaluate_rules,
    get_default_mystery_trail,
    get_default_scavenger_hunt,
    get_default_trivia_trail,
)

router = APIRouter(prefix="/spaces/{space_id}/games", tags=["Reality Engine & IRL Games"])


async def ensure_space_accessible(space_id: str, db: AsyncSession) -> Space:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")
    return space


async def ensure_space_active(space_id: str, db: AsyncSession) -> Space:
    space = await ensure_space_accessible(space_id, db)
    if space.status in ("completed", "archived", "expired"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"space_read_only: This Space is {space.status} and read-only.",
        )
    return space


def build_game_response(artifact: Artifact, is_host: bool = False) -> GameResponse:
    c = artifact.content or {}
    stages_data = c.get("stages", [])
    rules_data = c.get("rules", [])

    public_stages: List[StagePublic] = []
    for s in stages_data:
        challenges_public = []
        for ch in s.get("challenges", []):
            challenges_public.append(
                ChallengePublic(
                    id=ch.get("id"),
                    title=ch.get("title", ""),
                    challenge_type=ch.get("challenge_type", "text"),
                    question=ch.get("question", ""),
                    options=ch.get("options"),
                    points=ch.get("points", 10),
                    clue=ch.get("clue"),
                )
            )

        cp_def = None
        if s.get("checkpoint"):
            cp = s["checkpoint"]
            cp_def = CheckpointDef(
                id=cp.get("id"),
                name=cp.get("name", "Checkpoint"),
                instructions=cp.get("instructions"),
                latitude=cp.get("latitude"),
                longitude=cp.get("longitude"),
                radius_meters=cp.get("radius_meters", 100),
                clue_revealed_on_checkin=cp.get("clue_revealed_on_checkin"),
            )

        public_stages.append(
            StagePublic(
                stage_index=s.get("stage_index", 0),
                title=s.get("title", ""),
                description=s.get("description"),
                clue=s.get("clue"),
                challenges=challenges_public,
                checkpoint=cp_def,
                required_challenges_count=s.get("required_challenges_count", 1),
            )
        )

    rules = [RealityRule(**r) for r in rules_data]

    return GameResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        title=c.get("title", ""),
        description=c.get("description"),
        template=c.get("template", "mystery_trail"),
        status=c.get("status", "draft"),
        mode=c.get("mode", "shared"),
        stage_count=len(public_stages),
        stages=public_stages,
        rules=rules,
        created_by=artifact.created_by,
        created_at=artifact.created_at,
        updated_at=artifact.updated_at,
    )


# =========================================================================
# 1. Game Templates & Definition Management
# =========================================================================

@router.get("/templates/{template_id}")
async def get_game_template(
    space_id: str,
    template_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await ensure_space_accessible(space_id, db)
    if template_id == "mystery_trail":
        stages, rules = get_default_mystery_trail()
        title = "The Secret of the Realm: Mystery Trail"
    elif template_id == "scavenger_hunt":
        stages, rules = get_default_scavenger_hunt()
        title = "Wilderness Scavenger Hunt"
    elif template_id == "trivia_trail":
        stages, rules = get_default_trivia_trail()
        title = "The Trivia Challenge Trail"
    else:
        raise HTTPException(status_code=404, detail="Template not found.")

    return {
        "template": template_id,
        "suggested_title": title,
        "stages": [s.model_dump() for s in stages],
        "rules": [r.model_dump() for r in rules],
    }


@router.get("", response_model=List[GameResponse])
async def list_games(
    space_id: str,
    status_filter: Optional[str] = Query(None, alias="status"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[GameResponse]:
    await ensure_space_accessible(space_id, db)
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "game_definition",
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.desc())
    )
    res = await db.execute(stmt)
    artifacts = res.scalars().all()

    is_host = membership.role == "host"
    results = [build_game_response(a, is_host) for a in artifacts]
    if status_filter:
        results = [g for g in results if g.status == status_filter]
    return results


@router.post("", response_model=GameResponse, status_code=status.HTTP_201_CREATED)
async def create_game(
    space_id: str,
    payload: CreateGameRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> GameResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/games", payload.model_dump())

    if mutation_id:
        existing = await check_idempotency(db, space_id, membership.user_id, mutation_id, fingerprint)
        if existing:
            return GameResponse(**existing)

    stages = payload.stages
    rules = payload.rules

    # If stages not provided, populate from chosen template
    if not stages:
        if payload.template == "mystery_trail":
            stages, rules = get_default_mystery_trail()
        elif payload.template == "scavenger_hunt":
            stages, rules = get_default_scavenger_hunt()
        elif payload.template == "trivia_trail":
            stages, rules = get_default_trivia_trail()

    game_id = str(uuid.uuid4())
    content = {
        "title": payload.title,
        "description": payload.description,
        "template": payload.template,
        "status": "draft",
        "mode": payload.mode,
        "stages": [s.model_dump() for s in stages],
        "rules": [r.model_dump() for r in rules],
    }

    artifact = Artifact(
        id=game_id,
        space_id=space_id,
        type="game_definition",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=content,
    )
    db.add(artifact)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="game_created",
        payload={"game_id": game_id, "title": payload.title, "template": payload.template},
        artifact_id=game_id,
    )

    resp = build_game_response(artifact, is_host=True)

    if mutation_id:
        await save_idempotency_receipt(db, space_id, membership.user_id, mutation_id, fingerprint, resp.model_dump(mode="json"))

    await db.commit()
    await db.refresh(artifact)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return resp


@router.get("/{game_id}", response_model=GameResponse)
async def get_game(
    space_id: str,
    game_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> GameResponse:
    await ensure_space_accessible(space_id, db)
    art = await db.get(Artifact, game_id)
    if not art or art.space_id != space_id or art.type != "game_definition" or art.status != "active":
        raise HTTPException(status_code=404, detail="Game not found.")

    is_host = membership.role == "host"
    return build_game_response(art, is_host)


@router.patch("/{game_id}", response_model=GameResponse)
async def update_game(
    space_id: str,
    game_id: str,
    payload: UpdateGameRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> GameResponse:
    await ensure_space_active(space_id, db)
    art = await db.get(Artifact, game_id)
    if not art or art.space_id != space_id or art.type != "game_definition" or art.status != "active":
        raise HTTPException(status_code=404, detail="Game not found.")

    content = dict(art.content or {})
    if payload.title is not None:
        content["title"] = payload.title
    if payload.description is not None:
        content["description"] = payload.description
    if payload.stages is not None:
        content["stages"] = [s.model_dump() for s in payload.stages]
    if payload.rules is not None:
        content["rules"] = [r.model_dump() for r in payload.rules]
    if payload.status is not None:
        content["status"] = payload.status

    art.content = content
    art.version = getattr(art, "version", 1) + 1
    art.updated_at = datetime.now(timezone.utc)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="game_updated",
        payload={"game_id": game_id, "title": content.get("title"), "status": content.get("status")},
        artifact_id=game_id,
    )

    await db.commit()
    await db.refresh(art)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_game_response(art, is_host=True)


@router.post("/{game_id}/publish", response_model=GameResponse)
async def publish_game(
    space_id: str,
    game_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> GameResponse:
    await ensure_space_active(space_id, db)
    art = await db.get(Artifact, game_id)
    if not art or art.space_id != space_id or art.type != "game_definition" or art.status != "active":
        raise HTTPException(status_code=404, detail="Game not found.")

    content = dict(art.content or {})
    stages = content.get("stages", [])
    if not stages:
        raise HTTPException(status_code=400, detail="Cannot publish a game with no stages.")

    content["status"] = "active"
    content["published_at"] = datetime.now(timezone.utc).isoformat()
    art.content = content
    art.version = getattr(art, "version", 1) + 1
    art.updated_at = datetime.now(timezone.utc)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="game_started",
        payload={"game_id": game_id, "title": content.get("title")},
        artifact_id=game_id,
    )

    await db.commit()
    await db.refresh(art)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_game_response(art, is_host=True)


@router.delete("/{game_id}")
async def delete_game(
    space_id: str,
    game_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await ensure_space_active(space_id, db)
    art = await db.get(Artifact, game_id)
    if not art or art.space_id != space_id or art.type != "game_definition":
        raise HTTPException(status_code=404, detail="Game not found.")

    art.status = "deleted"
    art.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return {"ok": True}


# =========================================================================
# 2. Gameplay, Submissions, Check-ins & RealityEngine Evaluation
# =========================================================================

async def get_or_create_game_progress(
    db: AsyncSession,
    space_id: str,
    game_id: str,
    user_id: str,
    user_name: str,
    mode: str,
) -> Artifact:
    """Retrieves or initializes a progress artifact for a game and participant/space."""
    progress_key = f"prog_{game_id}" if mode == "shared" else f"prog_{game_id}_{user_id}"

    stmt = select(Artifact).where(
        Artifact.space_id == space_id,
        Artifact.type == "game_progress",
        Artifact.status == "active",
    )
    all_progs = (await db.execute(stmt)).scalars().all()
    for p in all_progs:
        c = p.content or {}
        if c.get("progress_key") == progress_key:
            return p

    # Create new progress record
    new_id = str(uuid.uuid4())
    content = {
        "progress_key": progress_key,
        "game_id": game_id,
        "participant_id": user_id if mode != "shared" else "group",
        "participant_name": user_name if mode != "shared" else "All Participants",
        "current_stage_index": 0,
        "completed_challenge_ids": [],
        "verified_checkpoint_ids": [],
        "score": 0,
        "status": "in_progress",
        "completed_at": None,
    }

    prog_artifact = Artifact(
        id=new_id,
        space_id=space_id,
        type="game_progress",
        created_by=user_id,
        status="active",
        version=1,
        content=content,
    )
    db.add(prog_artifact)
    await db.flush()
    return prog_artifact


@router.get("/{game_id}/progress", response_model=GameProgressResponse)
async def get_game_progress(
    space_id: str,
    game_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> GameProgressResponse:
    await ensure_space_accessible(space_id, db)
    game_art = await db.get(Artifact, game_id)
    if not game_art or game_art.type != "game_definition":
        raise HTTPException(status_code=404, detail="Game not found.")

    mode = (game_art.content or {}).get("mode", "shared")
    actor = await db.get(User, membership.user_id)
    display_name = actor.display_name if actor else "Member"

    prog = await get_or_create_game_progress(db, space_id, game_id, membership.user_id, display_name, mode)
    c = prog.content or {}
    return GameProgressResponse(
        game_id=game_id,
        participant_id=c.get("participant_id", membership.user_id),
        participant_name=c.get("participant_name", display_name),
        current_stage_index=c.get("current_stage_index", 0),
        completed_challenge_ids=c.get("completed_challenge_ids", []),
        verified_checkpoint_ids=c.get("verified_checkpoint_ids", []),
        score=c.get("score", 0),
        status=c.get("status", "in_progress"),
        completed_at=c.get("completed_at"),
    )


@router.post("/{game_id}/submit", response_model=SubmitChallengeResponse)
async def submit_challenge_answer(
    space_id: str,
    game_id: str,
    payload: SubmitChallengeRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> SubmitChallengeResponse:
    await ensure_space_active(space_id, db)
    game_art = await db.get(Artifact, game_id)
    if not game_art or game_art.type != "game_definition" or game_art.status != "active":
        raise HTTPException(status_code=404, detail="Game not found.")

    game_content = game_art.content or {}
    if game_content.get("status") not in ("active", "published"):
        raise HTTPException(status_code=400, detail="This game is not currently active.")

    stages: List[Dict[str, Any]] = game_content.get("stages", [])
    rules_data: List[Dict[str, Any]] = game_content.get("rules", [])
    mode = game_content.get("mode", "shared")

    actor = await db.get(User, membership.user_id)
    display_name = actor.display_name if actor else "Member"

    prog_art = await get_or_create_game_progress(db, space_id, game_id, membership.user_id, display_name, mode)
    prog_content = dict(prog_art.content or {})

    current_stage_idx = prog_content.get("current_stage_index", 0)
    if current_stage_idx >= len(stages):
        return SubmitChallengeResponse(
            challenge_id=payload.challenge_id,
            is_correct=True,
            points_awarded=0,
            message="Game is already completed!",
            stage_unlocked=False,
            game_completed=True,
        )

    # Locate current stage and target challenge
    current_stage = stages[current_stage_idx]
    target_challenge: Optional[Dict[str, Any]] = None
    for ch in current_stage.get("challenges", []):
        if ch.get("id") == payload.challenge_id:
            target_challenge = ch
            break

    if not target_challenge:
        # Challenge might be in another stage or invalid
        raise HTTPException(status_code=400, detail="Challenge is not part of your current active stage.")

    # Validate answer server-side
    expected = (target_challenge.get("secret_answer") or "").strip().lower()
    submitted = payload.answer.strip().lower()
    is_correct = bool(expected and (submitted == expected or submitted in expected.split(";")))

    points_awarded = target_challenge.get("points", 10) if is_correct else 0
    revealed_clue = target_challenge.get("clue") if is_correct else None

    # Idempotency / duplicate submission check
    completed_challenges: List[str] = list(prog_content.get("completed_challenge_ids", []))
    already_completed = payload.challenge_id in completed_challenges

    if is_correct and not already_completed:
        completed_challenges.append(payload.challenge_id)
        prog_content["completed_challenge_ids"] = completed_challenges
        prog_content["score"] = prog_content.get("score", 0) + points_awarded

    # RealityEngine rule evaluation
    rules = [RealityRule(**r) for r in rules_data]
    trigger_context = {
        "submission": {
            "is_correct": is_correct,
            "challenge_id": payload.challenge_id,
            "answer": payload.answer,
        },
        "stage": {
            "current_index": current_stage_idx,
            "is_final": (current_stage_idx >= len(stages) - 1),
        },
        "progress": {
            "score": prog_content.get("score", 0),
            "completed_challenges_count": len(completed_challenges),
        },
    }

    actions = evaluate_rules(rules, "challenge.submitted", trigger_context)

    stage_unlocked = False
    new_stage_index = current_stage_idx
    game_completed = False

    for act in actions:
        if act.action_type == "unlock_stage":
            adv = act.params.get("advance", 1)
            new_stage_index = min(current_stage_idx + adv, len(stages))
            prog_content["current_stage_index"] = new_stage_index
            stage_unlocked = True
            if new_stage_index >= len(stages):
                game_completed = True
                prog_content["status"] = "completed"
                prog_content["completed_at"] = datetime.now(timezone.utc).isoformat()

        elif act.action_type == "award_points":
            bonus = act.params.get("points", 0)
            if not already_completed:
                prog_content["score"] = prog_content.get("score", 0) + bonus

        elif act.action_type == "complete_game":
            game_completed = True
            prog_content["status"] = "completed"
            prog_content["completed_at"] = datetime.now(timezone.utc).isoformat()

    # If stage challenges satisfied and no rule unlocked it, auto-advance
    req_count = current_stage.get("required_challenges_count", 1)
    stage_challenges = [ch["id"] for ch in current_stage.get("challenges", [])]
    stage_done_count = sum(1 for cid in completed_challenges if cid in stage_challenges)
    if stage_done_count >= req_count and not stage_unlocked:
        new_stage_index = current_stage_idx + 1
        prog_content["current_stage_index"] = new_stage_index
        stage_unlocked = True
        if new_stage_index >= len(stages):
            game_completed = True
            prog_content["status"] = "completed"
            prog_content["completed_at"] = datetime.now(timezone.utc).isoformat()

    prog_art.content = prog_content
    prog_art.version = getattr(prog_art, "version", 1) + 1
    prog_art.updated_at = datetime.now(timezone.utc)

    # Activity event broadcast
    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="game_progress_updated",
        payload={
            "game_id": game_id,
            "challenge_id": payload.challenge_id,
            "is_correct": is_correct,
            "new_stage_index": new_stage_index,
            "game_completed": game_completed,
            "score": prog_content.get("score", 0),
        },
        artifact_id=prog_art.id,
    )

    await db.commit()
    await db.refresh(prog_art)

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    msg = "Correct answer! Stage advanced." if (is_correct and stage_unlocked) else ("Correct answer!" if is_correct else "Incorrect answer. Try again.")
    if game_completed:
        msg = "Victory! You have completed the experience!"

    return SubmitChallengeResponse(
        challenge_id=payload.challenge_id,
        is_correct=is_correct,
        points_awarded=points_awarded,
        message=msg,
        stage_unlocked=stage_unlocked,
        new_stage_index=new_stage_index,
        revealed_clue=revealed_clue,
        game_completed=game_completed,
    )


@router.post("/{game_id}/checkin", response_model=CheckinCheckpointResponse)
async def checkin_checkpoint(
    space_id: str,
    game_id: str,
    payload: CheckinCheckpointRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> CheckinCheckpointResponse:
    await ensure_space_active(space_id, db)
    game_art = await db.get(Artifact, game_id)
    if not game_art or game_art.type != "game_definition" or game_art.status != "active":
        raise HTTPException(status_code=404, detail="Game not found.")

    game_content = game_art.content or {}
    stages: List[Dict[str, Any]] = game_content.get("stages", [])
    rules_data: List[Dict[str, Any]] = game_content.get("rules", [])
    mode = game_content.get("mode", "shared")

    actor = await db.get(User, membership.user_id)
    display_name = actor.display_name if actor else "Member"

    prog_art = await get_or_create_game_progress(db, space_id, game_id, membership.user_id, display_name, mode)
    prog_content = dict(prog_art.content or {})
    current_stage_idx = prog_content.get("current_stage_index", 0)

    if current_stage_idx >= len(stages):
        return CheckinCheckpointResponse(
            checkpoint_id=payload.checkpoint_id,
            verified=True,
            verification_method="manual",
            message="Game is already complete.",
        )

    current_stage = stages[current_stage_idx]
    cp = current_stage.get("checkpoint")
    if not cp or cp.get("id") != payload.checkpoint_id:
        raise HTTPException(status_code=400, detail="Checkpoint does not belong to your active stage.")

    # Geolocation or manual verification
    verified = False
    method = "manual"
    if not payload.manual_fallback and payload.latitude is not None and payload.longitude is not None and cp.get("latitude") and cp.get("longitude"):
        # Haversine distance calculation in meters
        R = 6371000
        lat1 = math.radians(payload.latitude)
        lon1 = math.radians(payload.longitude)
        lat2 = math.radians(cp["latitude"])
        lon2 = math.radians(cp["longitude"])
        dlat = lat2 - lat1
        dlon = lon2 - lon1
        a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        distance = R * c
        radius = cp.get("radius_meters", 150)
        verified = distance <= radius
        method = "gps"
    else:
        # Explicit manual check-in approved fallback
        verified = True
        method = "manual"

    revealed_clue = cp.get("clue_revealed_on_checkin") if verified else None

    # Idempotent check-in record
    verified_cps = list(prog_content.get("verified_checkpoint_ids", []))
    if verified and payload.checkpoint_id not in verified_cps:
        verified_cps.append(payload.checkpoint_id)
        prog_content["verified_checkpoint_ids"] = verified_cps

    # Evaluate rules on checkpoint check-in
    rules = [RealityRule(**r) for r in rules_data]
    trigger_context = {
        "checkpoint": {
            "id": payload.checkpoint_id,
            "verified": verified,
            "method": method,
        },
        "stage": {
            "current_index": current_stage_idx,
            "is_final": (current_stage_idx >= len(stages) - 1),
        },
    }

    actions = evaluate_rules(rules, "checkpoint.checked_in", trigger_context)
    stage_unlocked = False
    new_stage_idx = current_stage_idx

    for act in actions:
        if act.action_type == "unlock_stage":
            adv = act.params.get("advance", 1)
            new_stage_idx = min(current_stage_idx + adv, len(stages))
            prog_content["current_stage_index"] = new_stage_idx
            stage_unlocked = True
        elif act.action_type == "award_points":
            prog_content["score"] = prog_content.get("score", 0) + act.params.get("points", 10)

    prog_art.content = prog_content
    prog_art.version = getattr(prog_art, "version", 1) + 1
    prog_art.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(prog_art)

    return CheckinCheckpointResponse(
        checkpoint_id=payload.checkpoint_id,
        verified=verified,
        verification_method=method,
        message=f"Checkpoint verified ({method}). Clue revealed!" if verified else "Checkpoint proximity not detected.",
        revealed_clue=revealed_clue,
        stage_unlocked=stage_unlocked,
        new_stage_index=new_stage_idx,
    )


@router.get("/{game_id}/leaderboard", response_model=List[LeaderboardEntry])
async def get_game_leaderboard(
    space_id: str,
    game_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[LeaderboardEntry]:
    await ensure_space_accessible(space_id, db)
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "game_progress",
            Artifact.status == "active",
        )
    )
    all_progs = (await db.execute(stmt)).scalars().all()

    entries: List[LeaderboardEntry] = []
    for p in all_progs:
        c = p.content or {}
        if c.get("game_id") == game_id:
            entries.append(
                LeaderboardEntry(
                    participant_id=c.get("participant_id", "member"),
                    participant_name=c.get("participant_name", "Member"),
                    score=c.get("score", 0),
                    current_stage_index=c.get("current_stage_index", 0),
                    completed_at=c.get("completed_at"),
                )
            )

    entries.sort(key=lambda e: (e.score, e.current_stage_index), reverse=True)
    return entries
