import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.api.src.auth.permissions import get_active_membership, get_host_membership
from apps.api.src.database import get_db
from apps.api.src.models.artifact import Artifact
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.user import User
from apps.api.src.schemas.creator import (
    CloneGameRequest,
    CreateCreatorDraftRequest,
    CreatorTemplateResponse,
    GameDiscoveryItem,
    PublishedGameVersionResponse,
    PublishGameVersionRequest,
    UpdateCreatorDraftRequest,
    ValidationResult,
)
from apps.api.src.services.activity import connection_manager, record_activity_event
from apps.api.src.services.creator_validator import (
    compute_version_hash,
    get_all_creator_templates,
    validate_game_configuration,
)

router = APIRouter(tags=["Creator Platform"])


async def ensure_space_accessible(space_id: str, db: AsyncSession) -> Space:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")
    return space


# -------------------------------------------------------------
# TEMPLATE LIBRARY & DISCOVERY (Global / Cross-Space)
# -------------------------------------------------------------

@router.get("/creator/templates", response_model=List[CreatorTemplateResponse])
async def list_creator_templates():
    return get_all_creator_templates()


@router.get("/creator/games/discover", response_model=List[GameDiscoveryItem])
async def discover_published_games(
    template_type: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    query = select(Artifact).where(
        Artifact.type == "creator_published_version",
        Artifact.status != "deleted",
    )
    result = await db.execute(query)
    artifacts = result.scalars().all()

    items = []
    seen_game_ids = set()

    for art in artifacts:
        c = art.content or {}
        if c.get("visibility") != "community":
            continue

        g_id = c.get("game_id", art.id)
        if g_id in seen_game_ids:
            continue

        if template_type and c.get("template_type") != template_type:
            continue

        title = c.get("title", "")
        desc = c.get("description", "")
        if q and q.lower() not in title.lower() and q.lower() not in desc.lower():
            continue

        seen_game_ids.add(g_id)
        items.append(
            GameDiscoveryItem(
                game_id=g_id,
                title=title,
                description=desc,
                template_type=c.get("template_type", "custom"),
                latest_version=c.get("version_tag", "v1.0"),
                creator_name="Community Creator",
                published_at=datetime.fromisoformat(c.get("published_at", art.created_at.isoformat())),
                play_count=c.get("play_count", 0),
            )
        )

    return items


# -------------------------------------------------------------
# SPACE-SCOPED CREATOR WORKFLOWS
# -------------------------------------------------------------

@router.post("/spaces/{space_id}/creator/games", response_model=Dict[str, Any], status_code=status.HTTP_201_CREATED)
async def create_creator_draft(
    space_id: str,
    payload: CreateCreatorDraftRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    await ensure_space_accessible(space_id, db)
    now = datetime.now(timezone.utc)
    game_id = str(uuid.uuid4())

    stages = payload.stages
    rules = payload.rules

    # If starting from a named template with empty stages, populate defaults
    if not stages and payload.template_type:
        templates = {t.template_type: t for t in get_all_creator_templates()}
        if payload.template_type in templates:
            t = templates[payload.template_type]
            stages = t.default_stages
            rules = t.default_rules

    content = {
        "title": payload.title,
        "description": payload.description,
        "template_type": payload.template_type,
        "stages": stages,
        "rules": rules,
        "visibility": payload.visibility,
        "status": "draft",
        "latest_version": None,
        "created_by": membership.user_id,
    }

    # Store also as game_definition so GameMesh can immediately play it
    artifact = Artifact(
        id=game_id,
        space_id=space_id,
        type="game_definition",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=content,
        created_at=now,
        updated_at=now,
    )
    db.add(artifact)

    await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="creator.draft_created",
        payload={"game_id": game_id, "title": payload.title, "template_type": payload.template_type},
    )

    await db.commit()
    await db.refresh(artifact)

    return {"id": artifact.id, "space_id": space_id, **content}


@router.post("/spaces/{space_id}/creator/games/{game_id}/validate", response_model=ValidationResult)
async def validate_game_draft(
    space_id: str,
    game_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, game_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "game_definition" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game draft not found.")

    c = artifact.content or {}
    stages = c.get("stages", [])
    rules = c.get("rules", [])

    return validate_game_configuration(stages=stages, rules=rules)


@router.post("/spaces/{space_id}/creator/games/{game_id}/publish", response_model=PublishedGameVersionResponse)
async def publish_game_version(
    space_id: str,
    game_id: str,
    payload: PublishGameVersionRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, game_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "game_definition" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game draft not found.")

    c = artifact.content or {}
    stages = c.get("stages", [])
    rules = c.get("rules", [])

    # Validate first
    validation = validate_game_configuration(stages=stages, rules=rules)
    if not validation.is_valid:
        error_msgs = "; ".join([e.message for e in validation.errors])
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot publish invalid game configuration: {error_msgs}",
        )

    now = datetime.now(timezone.utc)
    version_id = str(uuid.uuid4())
    version_hash = compute_version_hash(c.get("title", ""), stages, rules)

    version_content = {
        "game_id": game_id,
        "space_id": space_id,
        "version_tag": payload.version_tag,
        "release_notes": payload.release_notes,
        "title": c.get("title", ""),
        "description": c.get("description"),
        "template_type": c.get("template_type", "custom"),
        "stages": stages,
        "rules": rules,
        "visibility": c.get("visibility", "members"),
        "created_by": membership.user_id,
        "published_at": now.isoformat(),
        "version_hash": version_hash,
    }

    version_artifact = Artifact(
        id=version_id,
        space_id=space_id,
        type="creator_published_version",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=version_content,
        created_at=now,
        updated_at=now,
    )
    db.add(version_artifact)

    # Update draft status
    c["status"] = "published"
    c["latest_version"] = payload.version_tag
    artifact.content = c
    artifact.updated_at = now

    await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="creator.version_published",
        payload={"game_id": game_id, "version_tag": payload.version_tag, "version_id": version_id},
    )

    await db.commit()
    await db.refresh(version_artifact)

    return PublishedGameVersionResponse(
        id=version_artifact.id,
        game_id=game_id,
        space_id=space_id,
        version_tag=payload.version_tag,
        title=c.get("title", ""),
        description=c.get("description"),
        template_type=c.get("template_type", "custom"),
        stages=stages,
        rules=rules,
        visibility=c.get("visibility", "members"),
        created_by=membership.user_id,
        published_at=now,
        version_hash=version_hash,
    )


@router.get("/spaces/{space_id}/creator/games/{game_id}/versions", response_model=List[PublishedGameVersionResponse])
async def list_published_versions(
    space_id: str,
    game_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "creator_published_version",
            Artifact.status != "deleted",
        )
        .order_by(Artifact.created_at.desc())
    )
    result = await db.execute(query)
    artifacts = result.scalars().all()

    versions = []
    for art in artifacts:
        c = art.content or {}
        if c.get("game_id") == game_id:
            versions.append(
                PublishedGameVersionResponse(
                    id=art.id,
                    game_id=game_id,
                    space_id=space_id,
                    version_tag=c.get("version_tag", "v1.0"),
                    title=c.get("title", ""),
                    description=c.get("description"),
                    template_type=c.get("template_type", "custom"),
                    stages=c.get("stages", []),
                    rules=c.get("rules", []),
                    visibility=c.get("visibility", "members"),
                    created_by=c.get("created_by", art.created_by),
                    published_at=datetime.fromisoformat(c.get("published_at", art.created_at.isoformat())),
                    version_hash=c.get("version_hash", ""),
                )
            )

    return versions


@router.post("/spaces/{space_id}/creator/games/{game_id}/clone", response_model=Dict[str, Any], status_code=status.HTTP_201_CREATED)
async def clone_game_to_space(
    space_id: str,
    game_id: str,
    payload: CloneGameRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    source_artifact = await db.get(Artifact, game_id)
    if not source_artifact or source_artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source game not found.")

    target_space = await ensure_space_accessible(payload.target_space_id, db)

    # Ensure caller is active member of target space
    target_membership = await db.execute(
        select(Membership).where(
            Membership.space_id == payload.target_space_id,
            Membership.user_id == membership.user_id,
            Membership.removed_at.is_(None),
        )
    )
    target_mem = target_membership.scalars().first()
    if not target_mem:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not an active member of target space.")

    source_content = source_artifact.content or {}
    now = datetime.now(timezone.utc)
    cloned_id = str(uuid.uuid4())

    new_title = payload.new_title or f"{source_content.get('title', 'Game')} (Copy)"

    cloned_content = {
        "title": new_title,
        "description": source_content.get("description"),
        "template_type": source_content.get("template_type", "custom"),
        "stages": source_content.get("stages", []),
        "rules": source_content.get("rules", []),
        "visibility": "members",
        "status": "draft",
        "latest_version": None,
        "created_by": membership.user_id,
        "cloned_from_game_id": game_id,
    }

    cloned_artifact = Artifact(
        id=cloned_id,
        space_id=payload.target_space_id,
        type="game_definition",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=cloned_content,
        created_at=now,
        updated_at=now,
    )
    db.add(cloned_artifact)

    await db.commit()
    await db.refresh(cloned_artifact)

    return {"id": cloned_artifact.id, "space_id": payload.target_space_id, **cloned_content}
