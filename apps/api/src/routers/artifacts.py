from datetime import datetime, timezone
import uuid
from typing import Optional, List
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import flag_modified

from apps.api.src.auth.permissions import get_active_membership, get_host_membership
from apps.api.src.database import get_db
from apps.api.src.models.artifact import Artifact
from apps.api.src.models.membership import Membership
from apps.api.src.models.notification import Notification
from apps.api.src.models.space import Space
from apps.api.src.models.user import User
from apps.api.src.schemas.activity import EventActorInfo
from apps.api.src.schemas.artifact import (
    AddReactionRequest,
    ArtifactListResponse,
    ArtifactResponse,
    CreateAnnouncementRequest,
    CreateBillSplitRequest,
    CreateChecklistRequest,
    CreateMessageRequest,
    CreatePollRequest,
    CreateQuestionRequest,
    DeleteChecklistItemRequest,
    EditMessageRequest,
    RecordDecisionRequest,
    SettleBillPaymentRequest,
    AdvanceTriviaRequest,
    CreateTriviaQuizRequest,
    SubmitTriviaAnswerRequest,
    SubmitProjectRequest,
    JudgeProjectRequest,
    UpvoteProjectRequest,
    StartFoodRunRequest,
    SubmitFoodOrderItemRequest,
    ToggleFoodItemPurchasedRequest,
    ToggleChecklistItemRequest,
    UpdateBillItemClaimRequest,
    UpdateQuestionStatusRequest,
    VotePollRequest,
    CreateSecretSantaRequest,
    JoinSecretSantaRequest,
    CreateSponsorBoothRequest,
    DropContactRequest,
    ClaimPerkRequest,
    SponsorLeadsExportResponse,
    SponsorLeadExportItem,
)
from apps.api.src.services.activity import build_event_envelope, connection_manager, record_activity_event
from apps.api.src.services.bill_splitter import calculate_bill_settlements
from apps.api.src.services.conflict import (
    apply_checklist_item_deletion,
    apply_checklist_item_toggle,
    apply_poll_vote_union,
    make_version_conflict_error,
)
from apps.api.src.services.idempotency import (
    check_idempotency,
    compute_request_fingerprint,
    save_idempotency_receipt,
)

router = APIRouter(prefix="/spaces", tags=["Artifacts"])


async def ensure_space_active(space_id: str, db: AsyncSession) -> None:
    space = await db.get(Space, space_id)
    if not space:
        return
    if space.status in ("completed", "archived", "expired"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"space_read_only: This Space is {space.status} and read-only.",
        )
    if space.ends_at:
        now = datetime.now(timezone.utc)
        ends_at = space.ends_at if space.ends_at.tzinfo else space.ends_at.replace(tzinfo=timezone.utc)
        if ends_at <= now:
            space.status = "expired"
            await db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="space_expired: This Space has expired and is read-only.",
            )


def build_artifact_response(artifact: Artifact, creator: Optional[User]) -> ArtifactResponse:
    return ArtifactResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        type=artifact.type,
        created_by=artifact.created_by,
        version=getattr(artifact, "version", 1),
        status=artifact.status,
        content=artifact.content,
        created_at=artifact.created_at,
        updated_at=artifact.updated_at,
        creator=EventActorInfo(
            id=creator.id if creator else artifact.created_by,
            display_name=creator.display_name if creator else "Member",
            avatar_asset_id=creator.avatar_asset_id if creator else None,
        ),
    )


# 1. Create Message
@router.post("/{space_id}/messages", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def create_message(
    space_id: str,
    payload: CreateMessageRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/messages", payload.model_dump())

    # Check Idempotency
    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    creator = await db.get(User, membership.user_id)
    if not creator:
        raise HTTPException(status_code=404, detail="User not found.")

    content = {
        "text": payload.text,
        "reactions": {},
    }

    # Handle Reply
    reply_to_info = None
    if payload.reply_to_id:
        parent_stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
            Artifact.id == payload.reply_to_id,
            Artifact.space_id == space_id,
        )
        parent_res = await db.execute(parent_stmt)
        parent = parent_res.scalars().first()
        if parent:
            reply_to_info = {
                "id": parent.id,
                "text": parent.content.get("text", "")[:100],
                "author_name": parent.creator.display_name if parent.creator else "Member",
            }
            content["reply_to"] = reply_to_info

            # Create notification for parent author if different
            if parent.created_by != membership.user_id:
                db.add(Notification(
                    user_id=parent.created_by,
                    space_id=space_id,
                    actor_id=membership.user_id,
                    type="reply",
                    title=f"{creator.display_name} replied to your message",
                    body=payload.text[:150],
                    reference_id=payload.reply_to_id,
                ))

    # Handle Mentions (validate mentioned user IDs exist before creating Notification FKs)
    if payload.mentions:
        mention_candidates = [m for m in set(payload.mentions) if m and m != membership.user_id]
        content["mentions"] = payload.mentions
        if mention_candidates:
            valid_res = await db.execute(select(User.id).where(User.id.in_(mention_candidates)))
            valid_mention_ids = {row[0] for row in valid_res.all()}
            for m_uid in mention_candidates:
                if m_uid in valid_mention_ids:
                    db.add(Notification(
                        user_id=m_uid,
                        space_id=space_id,
                        actor_id=membership.user_id,
                        type="mention",
                        title=f"{creator.display_name} mentioned you",
                        body=payload.text[:150],
                    ))

    artifact = Artifact(
        space_id=space_id,
        type="message",
        created_by=membership.user_id,
        content=content,
    )
    db.add(artifact)
    await db.flush()

    # Record Activity Event
    event_payload = {
        "artifact_id": artifact.id,
        "type": "message",
        "text": payload.text,
    }
    if reply_to_info:
        event_payload["reply_to"] = reply_to_info
    if payload.mentions:
        event_payload["mentions"] = payload.mentions

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="artifact.created",
        payload=event_payload,
        artifact_id=artifact.id,
    )

    response_obj = build_artifact_response(artifact, creator)

    # Save Idempotency Receipt
    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )

    await db.commit()

    # Realtime Broadcast
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, creator))

    return response_obj


# 2. Create Poll
@router.post("/{space_id}/polls", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def create_poll(
    space_id: str,
    payload: CreatePollRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/polls", payload.model_dump())

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    creator = await db.get(User, membership.user_id)
    if not creator:
        raise HTTPException(status_code=404, detail="User not found.")

    options = [
        {"id": str(i + 1), "label": opt.strip(), "votes": []}
        for i, opt in enumerate(payload.options)
    ]

    artifact = Artifact(
        space_id=space_id,
        type="poll",
        created_by=membership.user_id,
        content={
            "question": payload.question.strip(),
            "options": options,
            "allow_multiple": payload.allow_multiple,
        },
    )
    db.add(artifact)
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="artifact.created",
        payload={
            "artifact_id": artifact.id,
            "type": "poll",
            "question": payload.question.strip(),
        },
        artifact_id=artifact.id,
    )

    response_obj = build_artifact_response(artifact, creator)

    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )

    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, creator))

    return response_obj


# 3. Vote on Poll
@router.post("/{space_id}/polls/{poll_id}/vote", response_model=ArtifactResponse)
async def vote_poll(
    space_id: str,
    poll_id: str,
    payload: VotePollRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/polls/{poll_id}/vote", payload.model_dump())

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == poll_id,
        Artifact.space_id == space_id,
        Artifact.type == "poll",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()

    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poll not found.")

    poll_content = dict(artifact.content)
    options = poll_content.get("options", [])
    allow_multiple = poll_content.get("allow_multiple", False)
    user_id = membership.user_id

    # Commutative vote set union
    updated_options = apply_poll_vote_union(options, user_id, payload.option_ids, allow_multiple)
    poll_content["options"] = updated_options

    artifact.content = poll_content
    artifact.version = getattr(artifact, "version", 1) + 1
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=user_id,
        event_type="poll.voted",
        payload={
            "artifact_id": artifact.id,
            "poll_question": poll_content.get("question"),
            "voter_user_id": user_id,
            "voter_display_name": actor.display_name if actor else "",
            "content": poll_content,
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )

    response_obj = build_artifact_response(artifact, artifact.creator)

    await save_idempotency_receipt(
        db, user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )

    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return response_obj


# 4. Create Checklist
@router.post("/{space_id}/checklists", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def create_checklist(
    space_id: str,
    payload: CreateChecklistRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/checklists", payload.model_dump())

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    creator = await db.get(User, membership.user_id)
    if not creator:
        raise HTTPException(status_code=404, detail="User not found.")

    items = [
        {"id": str(i + 1), "text": item.strip(), "completed": False, "completed_by": None}
        for i, item in enumerate(payload.items)
    ]

    artifact = Artifact(
        space_id=space_id,
        type="checklist",
        created_by=membership.user_id,
        content={"title": payload.title.strip(), "items": items},
    )
    db.add(artifact)
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="artifact.created",
        payload={
            "artifact_id": artifact.id,
            "type": "checklist",
            "title": payload.title.strip(),
        },
        artifact_id=artifact.id,
    )

    response_obj = build_artifact_response(artifact, creator)

    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )

    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, creator))

    return response_obj


# 5. Toggle Checklist Item
@router.patch("/{space_id}/checklists/{checklist_id}/items/{item_id}", response_model=ArtifactResponse)
async def toggle_checklist_item(
    space_id: str,
    checklist_id: str,
    item_id: str,
    payload: ToggleChecklistItemRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(
        f"/spaces/{space_id}/checklists/{checklist_id}/items/{item_id}", payload.model_dump()
    )

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == checklist_id,
        Artifact.space_id == space_id,
        Artifact.type == "checklist",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()

    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Checklist not found.")

    checklist_content = dict(artifact.content)
    items = checklist_content.get("items", [])
    
    updated_items, toggled_item = apply_checklist_item_toggle(
        items, checklist_id, item_id, payload.completed, membership.user_id
    )

    checklist_content["items"] = updated_items
    artifact.content = checklist_content
    artifact.version = getattr(artifact, "version", 1) + 1
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="checklist.updated",
        payload={
            "artifact_id": artifact.id,
            "checklist_title": checklist_content.get("title"),
            "item_id": item_id,
            "item_text": toggled_item.get("text", ""),
            "completed": payload.completed,
            "content": checklist_content,
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )

    response_obj = build_artifact_response(artifact, artifact.creator)

    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )

    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return response_obj


# 5b. Delete Checklist Item (Tombstone Deletion)
@router.delete("/{space_id}/checklists/{checklist_id}/items/{item_id}", response_model=ArtifactResponse)
async def delete_checklist_item(
    space_id: str,
    checklist_id: str,
    item_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == checklist_id,
        Artifact.space_id == space_id,
        Artifact.type == "checklist",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()

    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Checklist not found.")

    checklist_content = dict(artifact.content)
    items = checklist_content.get("items", [])
    updated_items, tombstone_item = apply_checklist_item_deletion(items, checklist_id, item_id)

    checklist_content["items"] = updated_items
    artifact.content = checklist_content
    artifact.version = getattr(artifact, "version", 1) + 1
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="checklist.item_deleted",
        payload={
            "artifact_id": artifact.id,
            "checklist_title": checklist_content.get("title"),
            "item_id": item_id,
            "is_deleted": True,
            "deleted_at": tombstone_item.get("deleted_at"),
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )

    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, artifact.creator)


# 6. List Artifacts
@router.get("/{space_id}/artifacts", response_model=ArtifactListResponse)
async def list_artifacts(
    space_id: str,
    type: Optional[str] = Query(None, description="Filter by artifact type: message, poll, checklist"),
    limit: int = Query(50, ge=1, le=100),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactListResponse:
    stmt = (
        select(Artifact)
        .options(selectinload(Artifact.creator))
        .where(
            Artifact.space_id == space_id,
            Artifact.status == "active",
        )
    )
    if type:
        stmt = stmt.where(Artifact.type == type)

    stmt = stmt.order_by(Artifact.created_at.asc()).limit(limit)
    res = await db.execute(stmt)
    artifacts = res.scalars().all()

    artifact_responses = [
        build_artifact_response(a, a.creator)
        for a in artifacts
    ]

    return ArtifactListResponse(
        space_id=space_id,
        artifacts=artifact_responses,
        total_count=len(artifact_responses),
    )


# 7. Edit Message
@router.patch("/{space_id}/messages/{message_id}", response_model=ArtifactResponse)
async def edit_message(
    space_id: str,
    message_id: str,
    payload: EditMessageRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(
        f"/spaces/{space_id}/messages/{message_id}", payload.model_dump()
    )

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == message_id,
        Artifact.space_id == space_id,
        Artifact.type == "message",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")
    if artifact.created_by != membership.user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the author can edit this message.")

    # OCC check
    current_ver = getattr(artifact, "version", 1)
    if payload.base_version is not None and payload.base_version != current_ver:
        raise make_version_conflict_error(
            "artifact",
            artifact.id,
            current_ver,
            payload.base_version,
            artifact.content,
        )

    now = datetime.now(timezone.utc)
    content = dict(artifact.content)
    content["text"] = payload.text
    content["is_edited"] = True
    content["edited_at"] = now.isoformat()
    artifact.content = content
    artifact.version = current_ver + 1
    flag_modified(artifact, "content")
    artifact.updated_at = now
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="message.updated",
        payload={
            "artifact_id": artifact.id,
            "text": payload.text,
            "is_edited": True,
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )

    response_obj = build_artifact_response(artifact, artifact.creator)

    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )

    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, artifact.creator))
    return response_obj


# 8. Delete Message (Soft Deletion with Tombstone)
@router.delete("/{space_id}/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_message(
    space_id: str,
    message_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == message_id,
        Artifact.space_id == space_id,
        Artifact.type == "message",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")
    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this message.")

    now = datetime.now(timezone.utc)
    content = dict(artifact.content)
    content["is_deleted"] = True
    content["deleted_at"] = now.isoformat()
    content["text"] = "This message was deleted"
    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    flag_modified(artifact, "content")
    artifact.updated_at = now
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="message.deleted",
        payload={
            "artifact_id": artifact.id,
            "is_deleted": True,
            "deleted_at": content["deleted_at"],
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))


# 9. Add Reaction to Message
@router.post("/{space_id}/messages/{message_id}/reactions", response_model=ArtifactResponse)
async def add_reaction(
    space_id: str,
    message_id: str,
    payload: AddReactionRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == message_id,
        Artifact.space_id == space_id,
        Artifact.type == "message",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    content = dict(artifact.content)
    reactions = dict(content.get("reactions", {}))
    user_list = list(reactions.get(payload.emoji, []))
    if membership.user_id not in user_list:
        user_list.append(membership.user_id)
    reactions[payload.emoji] = user_list
    content["reactions"] = reactions
    artifact.content = content
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="reaction.created",
        payload={
            "artifact_id": artifact.id,
            "emoji": payload.emoji,
            "user_id": membership.user_id,
            "reactions": reactions,
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))
    return build_artifact_response(artifact, artifact.creator)


# 10. Remove Reaction from Message
@router.delete("/{space_id}/messages/{message_id}/reactions/{emoji}", response_model=ArtifactResponse)
async def remove_reaction(
    space_id: str,
    message_id: str,
    emoji: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == message_id,
        Artifact.space_id == space_id,
        Artifact.type == "message",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    content = dict(artifact.content)
    reactions = dict(content.get("reactions", {}))
    user_list = [u for u in reactions.get(emoji, []) if u != membership.user_id]
    if user_list:
        reactions[emoji] = user_list
    else:
        reactions.pop(emoji, None)
    content["reactions"] = reactions
    artifact.content = content
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="reaction.deleted",
        payload={
            "artifact_id": artifact.id,
            "emoji": emoji,
            "user_id": membership.user_id,
            "reactions": reactions,
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))
    return build_artifact_response(artifact, artifact.creator)


# 11. Create Announcement (Host Only)
@router.post("/{space_id}/announcements", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def create_announcement(
    space_id: str,
    payload: CreateAnnouncementRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    creator = await db.get(User, membership.user_id)
    if not creator:
        raise HTTPException(status_code=404, detail="User not found.")

    artifact = Artifact(
        space_id=space_id,
        type="announcement",
        created_by=membership.user_id,
        content={"title": payload.title.strip(), "body": payload.body.strip()},
    )
    db.add(artifact)
    await db.flush()

    # Create notifications for other active members
    mem_stmt = select(Membership.user_id).where(
        Membership.space_id == space_id,
        Membership.user_id != membership.user_id,
        Membership.removed_at.is_(None),
    )
    mem_res = await db.execute(mem_stmt)
    for m_uid in mem_res.scalars().all():
        db.add(Notification(
            user_id=m_uid,
            space_id=space_id,
            actor_id=membership.user_id,
            type="announcement",
            title=f"Announcement: {payload.title.strip()}",
            body=payload.body.strip()[:150],
            reference_id=artifact.id,
        ))

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="announcement.created",
        payload={"artifact_id": artifact.id, "title": payload.title.strip(), "body": payload.body.strip()},
        artifact_id=artifact.id,
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, creator))
    return build_artifact_response(artifact, creator)


# 12. Record Decision (Host Only)
@router.post("/{space_id}/decisions", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def record_decision(
    space_id: str,
    payload: RecordDecisionRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    creator = await db.get(User, membership.user_id)
    if not creator:
        raise HTTPException(status_code=404, detail="User not found.")

    # If poll_id referenced, update poll artifact content with decision
    if payload.poll_id:
        poll = await db.get(Artifact, payload.poll_id)
        if poll and poll.space_id == space_id and poll.type == "poll":
            poll_content = dict(poll.content)
            poll_content["decision"] = {"title": payload.title.strip(), "outcome": payload.outcome.strip()}
            poll.content = poll_content
            flag_modified(poll, "content")

    artifact = Artifact(
        space_id=space_id,
        type="decision",
        created_by=membership.user_id,
        content={
            "title": payload.title.strip(),
            "outcome": payload.outcome.strip(),
            "poll_id": payload.poll_id,
        },
    )
    db.add(artifact)
    await db.flush()

    # Notify all active members
    mem_stmt = select(Membership.user_id).where(
        Membership.space_id == space_id,
        Membership.user_id != membership.user_id,
        Membership.removed_at.is_(None),
    )
    mem_res = await db.execute(mem_stmt)
    for m_uid in mem_res.scalars().all():
        db.add(Notification(
            user_id=m_uid,
            space_id=space_id,
            actor_id=membership.user_id,
            type="decision",
            title=f"Decision: {payload.title.strip()}",
            body=payload.outcome.strip()[:150],
            reference_id=artifact.id,
        ))

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="decision.recorded",
        payload={"artifact_id": artifact.id, "title": payload.title.strip(), "outcome": payload.outcome.strip()},
        artifact_id=artifact.id,
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, creator))
    return build_artifact_response(artifact, creator)


# 13. Create Q&A Question (Live Audience AMA)
@router.post("/{space_id}/questions", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def create_question(
    space_id: str,
    payload: CreateQuestionRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/questions", payload.model_dump())

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    creator = await db.get(User, membership.user_id)
    if not creator:
        raise HTTPException(status_code=404, detail="User not found.")

    artifact = Artifact(
        space_id=space_id,
        type="question",
        created_by=membership.user_id,
        content={
            "question": payload.question.strip(),
            "is_anonymous": payload.is_anonymous,
            "author_role_tag": payload.author_role_tag or membership.role_tag,
            "upvotes": [membership.user_id],
            "upvote_count": 1,
            "is_pinned": False,
            "is_answered": False,
        },
    )
    db.add(artifact)
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="qa.question_created",
        payload={
            "artifact_id": artifact.id,
            "question": payload.question.strip(),
            "is_anonymous": payload.is_anonymous,
            "author_role_tag": artifact.content["author_role_tag"],
            "upvote_count": 1,
            "is_pinned": False,
            "is_answered": False,
        },
        artifact_id=artifact.id,
    )

    response_obj = build_artifact_response(artifact, creator)

    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, creator))
    return response_obj


# 14. Upvote / Toggle Upvote on Q&A Question
@router.post("/{space_id}/questions/{question_id}/upvote", response_model=ArtifactResponse)
async def upvote_question(
    space_id: str,
    question_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == question_id,
        Artifact.space_id == space_id,
        Artifact.type == "question",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")

    content = dict(artifact.content)
    upvotes = list(content.get("upvotes", []))
    user_id = membership.user_id

    if user_id in upvotes:
        upvotes.remove(user_id)
    else:
        upvotes.append(user_id)

    content["upvotes"] = upvotes
    content["upvote_count"] = len(upvotes)
    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=user_id,
        event_type="qa.question_upvoted",
        payload={
            "artifact_id": artifact.id,
            "upvotes": upvotes,
            "upvote_count": len(upvotes),
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))
    return build_artifact_response(artifact, artifact.creator)


# 15. Update Question Status (Pin to Stage / Mark Answered - Host Only)
@router.patch("/{space_id}/questions/{question_id}/status", response_model=ArtifactResponse)
async def update_question_status(
    space_id: str,
    question_id: str,
    payload: UpdateQuestionStatusRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == question_id,
        Artifact.space_id == space_id,
        Artifact.type == "question",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")

    content = dict(artifact.content)

    # If pinning this question, unpin any other active pinned questions in this space
    if payload.is_pinned is True:
        other_stmt = select(Artifact).where(
            Artifact.space_id == space_id,
            Artifact.type == "question",
            Artifact.id != question_id,
            Artifact.status == "active",
        )
        other_res = await db.execute(other_stmt)
        for other in other_res.scalars().all():
            other_content = dict(other.content)
            if other_content.get("is_pinned"):
                other_content["is_pinned"] = False
                other.content = other_content
                flag_modified(other, "content")

    if payload.is_pinned is not None:
        content["is_pinned"] = payload.is_pinned
    if payload.is_answered is not None:
        content["is_answered"] = payload.is_answered

    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="qa.question_status_updated",
        payload={
            "artifact_id": artifact.id,
            "is_pinned": content.get("is_pinned", False),
            "is_answered": content.get("is_answered", False),
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))
    return build_artifact_response(artifact, artifact.creator)


# 16. Delete Question (Creator or Host)
@router.delete("/{space_id}/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_question(
    space_id: str,
    question_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == question_id,
        Artifact.space_id == space_id,
        Artifact.type == "question",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this question.")

    artifact.status = "deleted"
    now = datetime.now(timezone.utc)
    artifact.updated_at = now
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="qa.question_deleted",
        payload={"artifact_id": artifact.id},
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))


# 17. Create Bill Split (Everyday Driver - Tab & Expense Splitter)
@router.post("/{space_id}/bills", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def create_bill_split(
    space_id: str,
    payload: CreateBillSplitRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/bills", payload.model_dump())

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    creator = await db.get(User, membership.user_id)
    if not creator:
        raise HTTPException(status_code=404, detail="User not found.")

    stmt = select(Membership).options(selectinload(Membership.user)).where(
        Membership.space_id == space_id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(stmt)
    members = res.scalars().all()
    members_dict = {
        m.user_id: (m.user.display_name if m.user else "Member")
        for m in members
    }
    payer_id = payload.payer_id or membership.user_id
    if payer_id not in members_dict and creator:
        members_dict[payer_id] = creator.display_name

    items_dict = [item.model_dump() for item in payload.items]
    calc_result = calculate_bill_settlements(
        items=items_dict,
        tax_amount=payload.tax_amount,
        tip_amount=payload.tip_amount,
        payer_id=payer_id,
        members_dict=members_dict,
    )

    artifact = Artifact(
        space_id=space_id,
        type="bill_split",
        created_by=membership.user_id,
        content={
            "title": payload.title.strip(),
            "currency": payload.currency.upper(),
            "items": items_dict,
            "tax_amount": payload.tax_amount,
            "tip_amount": payload.tip_amount,
            "subtotal": calc_result["subtotal"],
            "total_amount": calc_result["total_amount"],
            "payer_id": payer_id,
            "payer_name": members_dict.get(payer_id, "Payer"),
            "payment_methods": payload.payment_methods or {},
            "user_breakdowns": calc_result["user_breakdowns"],
            "settlements": calc_result["settlements"],
        },
    )
    db.add(artifact)
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="bill.created",
        payload={
            "artifact_id": artifact.id,
            "title": payload.title.strip(),
            "total_amount": calc_result["total_amount"],
            "currency": payload.currency.upper(),
        },
        artifact_id=artifact.id,
    )

    response_obj = build_artifact_response(artifact, creator)
    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, creator))
    return response_obj


# 18. Claim / Toggle Item on Bill Split
@router.post("/{space_id}/bills/{bill_id}/claim", response_model=ArtifactResponse)
async def update_bill_item_claim(
    space_id: str,
    bill_id: str,
    payload: UpdateBillItemClaimRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == bill_id,
        Artifact.space_id == space_id,
        Artifact.type == "bill_split",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Bill not found.")

    target_user_id = payload.user_id or membership.user_id
    content = dict(artifact.content)
    items = list(content.get("items", []))

    item_found = False
    for it in items:
        if it.get("id") == payload.item_id:
            item_found = True
            assigned = list(it.get("assigned_user_ids", []))
            if target_user_id in assigned:
                assigned.remove(target_user_id)
            else:
                assigned.append(target_user_id)
            it["assigned_user_ids"] = assigned
            break

    if not item_found:
        raise HTTPException(status_code=404, detail="Item not found on this bill.")

    mem_stmt = select(Membership).options(selectinload(Membership.user)).where(
        Membership.space_id == space_id,
        Membership.removed_at.is_(None),
    )
    mem_res = await db.execute(mem_stmt)
    members_dict = {
        m.user_id: (m.user.display_name if m.user else "Member")
        for m in mem_res.scalars().all()
    }

    payer_id = content.get("payer_id", membership.user_id)
    existing_settlements = content.get("settlements", [])

    calc = calculate_bill_settlements(
        items=items,
        tax_amount=content.get("tax_amount", 0.0),
        tip_amount=content.get("tip_amount", 0.0),
        payer_id=payer_id,
        members_dict=members_dict,
        existing_settlements=existing_settlements,
    )

    content["items"] = items
    content["user_breakdowns"] = calc["user_breakdowns"]
    content["settlements"] = calc["settlements"]
    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="bill.item_claim_updated",
        payload={
            "artifact_id": artifact.id,
            "item_id": payload.item_id,
            "user_id": target_user_id,
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))
    return build_artifact_response(artifact, artifact.creator)


# 19. Settle Payment Transaction
@router.patch("/{space_id}/bills/{bill_id}/settle", response_model=ArtifactResponse)
async def settle_bill_payment(
    space_id: str,
    bill_id: str,
    payload: SettleBillPaymentRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == bill_id,
        Artifact.space_id == space_id,
        Artifact.type == "bill_split",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Bill not found.")

    if membership.user_id not in (payload.from_user_id, payload.to_user_id) and membership.role != "host":
        raise HTTPException(status_code=403, detail="Only parties involved or hosts can mark settlement status.")

    content = dict(artifact.content)
    settlements = list(content.get("settlements", []))

    matched = False
    for s in settlements:
        if s.get("from_user_id") == payload.from_user_id and s.get("to_user_id") == payload.to_user_id:
            s["is_settled"] = payload.is_settled
            matched = True
            break

    if not matched:
        raise HTTPException(status_code=404, detail="Settlement pair not found.")

    content["settlements"] = settlements
    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="bill.settled",
        payload={
            "artifact_id": artifact.id,
            "from_user_id": payload.from_user_id,
            "to_user_id": payload.to_user_id,
            "is_settled": payload.is_settled,
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))
    return build_artifact_response(artifact, artifact.creator)


# 20. Delete Bill Split
@router.delete("/{space_id}/bills/{bill_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_bill_split(
    space_id: str,
    bill_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == bill_id,
        Artifact.space_id == space_id,
        Artifact.type == "bill_split",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Bill not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Not authorized to delete this bill.")

    artifact.status = "deleted"
    artifact.updated_at = datetime.now(timezone.utc)
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="bill.deleted",
        payload={"artifact_id": artifact.id},
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))


# ==============================================================================
# 21. Live Stage Pub Trivia & Quiz Engine ("The Kahoot Killer")
# ==============================================================================

@router.post("/{space_id}/trivia", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def create_trivia_quiz(
    space_id: str,
    payload: CreateTriviaQuizRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
    x_client_mutation_id: Optional[str] = Header(None),
) -> ArtifactResponse:
    """Create a new live trivia quiz artifact in the Space."""
    await ensure_space_active(space_id, db)

    questions_data = [q.model_dump() for q in payload.questions]
    content = {
        "title": payload.title,
        "time_limit_seconds": payload.time_limit_seconds,
        "questions": questions_data,
        "current_question_index": 0,
        "phase": "waiting",  # waiting -> question -> revealed -> finished
        "question_started_at": None,
        "answers": {},
        "leaderboard": [],
    }

    artifact = Artifact(
        id=str(uuid.uuid4()),
        space_id=space_id,
        created_by=membership.user_id,
        type="trivia_quiz",
        status="active",
        content=content,
        version=1,
    )
    db.add(artifact)
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="trivia.created",
        payload={
            "artifact_id": artifact.id,
            "title": payload.title,
            "total_questions": len(questions_data),
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    await db.refresh(artifact)

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, actor)


@router.post("/{space_id}/trivia/{trivia_id}/advance", response_model=ArtifactResponse)
async def advance_trivia_quiz(
    space_id: str,
    trivia_id: str,
    payload: AdvanceTriviaRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Advance the trivia quiz: start, next question, reveal answer, or end quiz."""
    await ensure_space_active(space_id, db)

    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == trivia_id,
        Artifact.space_id == space_id,
        Artifact.type == "trivia_quiz",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Trivia quiz not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Only the quiz creator or space host can advance the quiz.")

    content = dict(artifact.content)
    action = payload.action.lower()
    total_q = len(content.get("questions", []))

    if action == "start":
        content["phase"] = "question"
        content["current_question_index"] = 0
        content["question_started_at"] = datetime.now(timezone.utc).isoformat()
    elif action == "next":
        curr_idx = content.get("current_question_index", 0)
        if curr_idx + 1 < total_q:
            content["current_question_index"] = curr_idx + 1
            content["phase"] = "question"
            content["question_started_at"] = datetime.now(timezone.utc).isoformat()
        else:
            content["phase"] = "finished"
    elif action == "reveal":
        content["phase"] = "revealed"
    elif action == "end":
        content["phase"] = "finished"
    else:
        raise HTTPException(status_code=400, detail=f"Unknown action '{action}'. Use start, next, reveal, or end.")

    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="trivia.advanced",
        payload={
            "artifact_id": artifact.id,
            "action": action,
            "phase": content["phase"],
            "current_question_index": content["current_question_index"],
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, artifact.creator)


@router.post("/{space_id}/trivia/{trivia_id}/answer", response_model=ArtifactResponse)
async def submit_trivia_answer(
    space_id: str,
    trivia_id: str,
    payload: SubmitTriviaAnswerRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Submit a player's answer to the current active question with speed scoring."""
    await ensure_space_active(space_id, db)

    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == trivia_id,
        Artifact.space_id == space_id,
        Artifact.type == "trivia_quiz",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Trivia quiz not found.")

    content = dict(artifact.content)
    if content.get("phase") != "question":
        raise HTTPException(status_code=400, detail="Quiz is not accepting answers right now.")

    curr_idx = content.get("current_question_index", 0)
    questions = content.get("questions", [])
    if curr_idx >= len(questions):
        raise HTTPException(status_code=400, detail="Invalid question index.")

    curr_q = questions[curr_idx]
    if payload.question_id != curr_q.get("id"):
        raise HTTPException(status_code=400, detail="Submitted answer does not match the active question.")

    answers = dict(content.get("answers", {}))
    user_answers = dict(answers.get(membership.user_id, {}))
    if curr_q["id"] in user_answers:
        raise HTTPException(status_code=400, detail="You have already answered this question.")

    is_correct = (payload.option_id == curr_q.get("correct_option_id"))
    time_limit = float(content.get("time_limit_seconds", 20))
    elapsed = max(0.1, min(float(payload.elapsed_seconds), time_limit))

    # Speed scoring: 500 base + up to 500 speed bonus for instant answer
    points = 0
    if is_correct:
        speed_ratio = max(0.0, 1.0 - (elapsed / (time_limit * 1.2)))
        points = int(500 + round(500 * speed_ratio))

    actor = await db.get(User, membership.user_id)
    user_name = actor.display_name if actor else "Player"
    avatar_url = f"/api/v1/assets/{actor.avatar_asset_id}/download" if (actor and actor.avatar_asset_id) else None

    user_answers[curr_q["id"]] = {
        "option_id": payload.option_id,
        "elapsed_seconds": round(elapsed, 2),
        "is_correct": is_correct,
        "points": points,
        "user_name": user_name,
        "avatar_url": avatar_url,
    }
    answers[membership.user_id] = user_answers
    content["answers"] = answers

    # Recalculate leaderboard
    leaderboard_map = {}
    for uid, q_dict in answers.items():
        total_score = sum(ans.get("points", 0) for ans in q_dict.values())
        streak = 0
        for q in questions:
            ans = q_dict.get(q["id"])
            if ans:
                if ans.get("is_correct"):
                    streak += 1
                else:
                    streak = 0
        first_ans = next(iter(q_dict.values()))
        leaderboard_map[uid] = {
            "user_id": uid,
            "user_name": first_ans.get("user_name", "Player"),
            "avatar_url": first_ans.get("avatar_url"),
            "score": total_score,
            "streak": streak,
        }

    content["leaderboard"] = sorted(
        leaderboard_map.values(), key=lambda x: x["score"], reverse=True
    )

    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    flag_modified(artifact, "content")
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="trivia.answered",
        payload={
            "artifact_id": artifact.id,
            "question_id": curr_q["id"],
            "is_correct": is_correct,
            "points": points,
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, artifact.creator)


@router.delete("/{space_id}/trivia/{trivia_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_trivia_quiz(
    space_id: str,
    trivia_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Soft-delete a trivia quiz artifact."""
    await ensure_space_active(space_id, db)

    stmt = select(Artifact).where(
        Artifact.id == trivia_id,
        Artifact.space_id == space_id,
        Artifact.type == "trivia_quiz",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Trivia quiz not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Not authorized to delete this trivia quiz.")

    artifact.status = "deleted"
    artifact.updated_at = datetime.now(timezone.utc)
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="trivia.deleted",
        payload={"artifact_id": artifact.id},
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))


# ==============================================================================
# 22. Hackathon Demo Day & Project Expo Deck
# ==============================================================================

@router.post("/{space_id}/projects", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def submit_project(
    space_id: str,
    payload: SubmitProjectRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
    x_client_mutation_id: Optional[str] = Header(None),
) -> ArtifactResponse:
    """Submit a project to the Hackathon / Demo Day Expo Deck."""
    await ensure_space_active(space_id, db)

    content = {
        "title": payload.title,
        "tagline": payload.tagline,
        "track": payload.track,
        "demo_url": payload.demo_url,
        "repo_url": payload.repo_url,
        "cover_image_url": payload.cover_image_url,
        "team_members": payload.team_members,
        "upvotes": [],
        "upvote_count": 0,
        "judging": {},
        "overall_score": 0.0,
    }

    artifact = Artifact(
        id=str(uuid.uuid4()),
        space_id=space_id,
        created_by=membership.user_id,
        type="project_submission",
        status="active",
        content=content,
        version=1,
    )
    db.add(artifact)
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="project.submitted",
        payload={
            "artifact_id": artifact.id,
            "title": payload.title,
            "track": payload.track,
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    await db.refresh(artifact)

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, actor)


@router.post("/{space_id}/projects/{project_id}/judge", response_model=ArtifactResponse)
async def judge_project(
    space_id: str,
    project_id: str,
    payload: JudgeProjectRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Submit a judge evaluation (Innovation, UI/UX, Depth) for a demo day project."""
    await ensure_space_active(space_id, db)

    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == project_id,
        Artifact.space_id == space_id,
        Artifact.type == "project_submission",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Project submission not found.")

    actor = await db.get(User, membership.user_id)
    content = dict(artifact.content)
    judging = dict(content.get("judging", {}))

    avg_score = round((payload.innovation_score + payload.ui_ux_score + payload.depth_score) / 3.0, 2)
    judging[membership.user_id] = {
        "judge_name": actor.display_name if actor else "Judge",
        "innovation_score": payload.innovation_score,
        "ui_ux_score": payload.ui_ux_score,
        "depth_score": payload.depth_score,
        "average_score": avg_score,
        "feedback": payload.feedback,
    }
    content["judging"] = judging

    # Recalculate overall score across all judges
    if judging:
        all_averages = [j["average_score"] for j in judging.values()]
        content["overall_score"] = round(sum(all_averages) / len(all_averages), 2)

    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    flag_modified(artifact, "content")
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="project.judged",
        payload={
            "artifact_id": artifact.id,
            "overall_score": content["overall_score"],
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, artifact.creator)


@router.post("/{space_id}/projects/{project_id}/upvote", response_model=ArtifactResponse)
async def upvote_project(
    space_id: str,
    project_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Toggle an audience upvote on a project."""
    await ensure_space_active(space_id, db)

    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == project_id,
        Artifact.space_id == space_id,
        Artifact.type == "project_submission",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Project submission not found.")

    content = dict(artifact.content)
    upvotes = list(content.get("upvotes", []))
    user_id = membership.user_id

    if user_id in upvotes:
        upvotes.remove(user_id)
    else:
        upvotes.append(user_id)

    content["upvotes"] = upvotes
    content["upvote_count"] = len(upvotes)
    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="project.upvoted",
        payload={
            "artifact_id": artifact.id,
            "upvote_count": content["upvote_count"],
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, artifact.creator)


@router.delete("/{space_id}/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    space_id: str,
    project_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Soft-delete a project submission."""
    await ensure_space_active(space_id, db)

    stmt = select(Artifact).where(
        Artifact.id == project_id,
        Artifact.space_id == space_id,
        Artifact.type == "project_submission",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Project submission not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Not authorized to delete this project.")

    artifact.status = "deleted"
    artifact.updated_at = datetime.now(timezone.utc)
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="project.deleted",
        payload={"artifact_id": artifact.id},
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))


# ==============================================================================
# 23. Coffee & Food Run Aggregator
# ==============================================================================

@router.post("/{space_id}/foodruns", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def start_food_run(
    space_id: str,
    payload: StartFoodRunRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
    x_client_mutation_id: Optional[str] = Header(None),
) -> ArtifactResponse:
    """Open an ephemeral coffee / food run order window for the group."""
    await ensure_space_active(space_id, db)

    from datetime import timedelta
    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=payload.window_minutes)).isoformat()

    content = {
        "destination": payload.destination,
        "window_minutes": payload.window_minutes,
        "expires_at": expires_at,
        "notes": payload.notes,
        "is_closed": False,
        "items": [],
        "total_estimated_cost": 0.0,
    }

    artifact = Artifact(
        id=str(uuid.uuid4()),
        space_id=space_id,
        created_by=membership.user_id,
        type="food_run",
        status="active",
        content=content,
        version=1,
    )
    db.add(artifact)
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="foodrun.started",
        payload={
            "artifact_id": artifact.id,
            "destination": payload.destination,
            "expires_at": expires_at,
        },
        artifact_id=artifact.id,
    )
    await db.commit()
    await db.refresh(artifact)

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, actor)


@router.post("/{space_id}/foodruns/{foodrun_id}/order", response_model=ArtifactResponse)
async def submit_food_order_item(
    space_id: str,
    foodrun_id: str,
    payload: SubmitFoodOrderItemRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Add a drink/food item to the active food run checklist."""
    await ensure_space_active(space_id, db)

    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == foodrun_id,
        Artifact.space_id == space_id,
        Artifact.type == "food_run",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Food run not found.")

    content = dict(artifact.content)
    if content.get("is_closed"):
        raise HTTPException(status_code=400, detail="This food run order window is closed.")

    actor = await db.get(User, membership.user_id)
    user_name = actor.display_name if actor else "Member"

    items = list(content.get("items", []))
    new_item = {
        "id": f"food-{int(datetime.now(timezone.utc).timestamp())}-{uuid.uuid4().hex[:6]}",
        "user_id": membership.user_id,
        "user_name": user_name,
        "item_name": payload.item_name,
        "customizations": payload.customizations,
        "estimated_price": round(payload.estimated_price, 2),
        "is_purchased": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    items.append(new_item)
    content["items"] = items
    content["total_estimated_cost"] = round(sum(it.get("estimated_price", 0.0) for it in items), 2)

    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    flag_modified(artifact, "content")
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="foodrun.ordered",
        payload={
            "artifact_id": artifact.id,
            "item_name": payload.item_name,
            "user_name": user_name,
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, artifact.creator)


@router.patch("/{space_id}/foodruns/{foodrun_id}/items/{item_id}", response_model=ArtifactResponse)
async def toggle_food_item_purchased(
    space_id: str,
    foodrun_id: str,
    item_id: str,
    payload: ToggleFoodItemPurchasedRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Runner or host checks off a purchased item."""
    await ensure_space_active(space_id, db)

    stmt = select(Artifact).options(selectinload(Artifact.creator)).where(
        Artifact.id == foodrun_id,
        Artifact.space_id == space_id,
        Artifact.type == "food_run",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Food run not found.")

    content = dict(artifact.content)
    items = list(content.get("items", []))
    matched = False
    for it in items:
        if it.get("id") == item_id:
            it["is_purchased"] = payload.is_purchased
            matched = True
            break

    if not matched:
        raise HTTPException(status_code=404, detail="Item not found in food run.")

    content["items"] = items
    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    flag_modified(artifact, "content")
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="foodrun.item_toggled",
        payload={
            "artifact_id": artifact.id,
            "item_id": item_id,
            "is_purchased": payload.is_purchased,
            "version": artifact.version,
        },
        artifact_id=artifact.id,
    )
    await db.commit()

    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_artifact_response(artifact, artifact.creator)


@router.delete("/{space_id}/foodruns/{foodrun_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_food_run(
    space_id: str,
    foodrun_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Close or delete a food run."""
    await ensure_space_active(space_id, db)

    stmt = select(Artifact).where(
        Artifact.id == foodrun_id,
        Artifact.space_id == space_id,
        Artifact.type == "food_run",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Food run not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Not authorized to delete this food run.")

    artifact.status = "deleted"
    artifact.updated_at = datetime.now(timezone.utc)
    await db.flush()

    actor = await db.get(User, membership.user_id)
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="foodrun.deleted",
        payload={"artifact_id": artifact.id},
        artifact_id=artifact.id,
    )
    await db.commit()
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))


# ==========================================
# Secret Santa & Mystery Pairing Endpoints
# ==========================================

@router.post("/{space_id}/secret-santa", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def create_secret_santa(
    space_id: str,
    payload: CreateSecretSantaRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Create a new Secret Santa or Mystery Pairing gift exchange."""
    await ensure_space_active(space_id, db)
    creator = await db.get(User, membership.user_id)
    if not creator:
        raise HTTPException(status_code=404, detail="User not found.")

    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/secret-santa", payload.model_dump())

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    now_iso = datetime.now(timezone.utc).isoformat()
    # Creator is automatically participant #1
    initial_participant = {
        "user_id": creator.id,
        "display_name": creator.display_name,
        "wishlist": payload.my_wishlist or "",
        "joined_at": now_iso,
    }

    content = {
        "title": payload.title,
        "budget_limit": payload.budget_limit or "",
        "exchange_date": payload.exchange_date or "",
        "rules_note": payload.rules_note or "",
        "status": "open",
        "participants": [initial_participant],
        "assignments": {},
        "drawn_at": None,
        "created_by": creator.id,
    }

    artifact = Artifact(
        id=str(uuid.uuid4()),
        space_id=space_id,
        type="secret_santa",
        created_by=creator.id,
        status="active",
        content=content,
    )
    db.add(artifact)
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="secretsanta.created",
        payload={"title": payload.title, "budget_limit": payload.budget_limit},
        artifact_id=artifact.id,
    )

    response = build_artifact_response(artifact, creator)
    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response.model_dump(mode="json")
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, creator))
    return response


@router.post("/{space_id}/secret-santa/{artifact_id}/join", response_model=ArtifactResponse)
async def join_or_update_secret_santa(
    space_id: str,
    artifact_id: str,
    payload: JoinSecretSantaRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Join a Secret Santa exchange or update one's wishlist."""
    await ensure_space_active(space_id, db)
    user = await db.get(User, membership.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    stmt = select(Artifact).where(
        Artifact.id == artifact_id,
        Artifact.space_id == space_id,
        Artifact.type == "secret_santa",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Secret Santa exchange not found.")

    content = dict(artifact.content or {})
    if content.get("status") != "open":
        raise HTTPException(status_code=400, detail="Cannot join or edit: names have already been drawn.")

    participants = list(content.get("participants", []))
    existing = next((p for p in participants if p["user_id"] == user.id), None)
    if existing:
        if payload.wishlist is not None:
            existing["wishlist"] = payload.wishlist
    else:
        participants.append({
            "user_id": user.id,
            "display_name": user.display_name,
            "wishlist": payload.wishlist or "",
            "joined_at": datetime.now(timezone.utc).isoformat(),
        })

    content["participants"] = participants
    artifact.content = content
    flag_modified(artifact, "content")
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    await db.flush()

    creator = await db.get(User, artifact.created_by) or user
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="secretsanta.joined",
        payload={"participant_name": user.display_name},
        artifact_id=artifact.id,
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, user))
    return build_artifact_response(artifact, creator)


@router.post("/{space_id}/secret-santa/{artifact_id}/leave", response_model=ArtifactResponse)
async def leave_secret_santa(
    space_id: str,
    artifact_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Leave a Secret Santa exchange before names are drawn."""
    await ensure_space_active(space_id, db)
    user = await db.get(User, membership.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    stmt = select(Artifact).where(
        Artifact.id == artifact_id,
        Artifact.space_id == space_id,
        Artifact.type == "secret_santa",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Secret Santa exchange not found.")

    content = dict(artifact.content or {})
    if content.get("status") != "open":
        raise HTTPException(status_code=400, detail="Cannot leave: names have already been drawn.")

    content["participants"] = [p for p in content.get("participants", []) if p["user_id"] != user.id]
    artifact.content = content
    flag_modified(artifact, "content")
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    await db.flush()

    creator = await db.get(User, artifact.created_by) or user
    await db.commit()
    return build_artifact_response(artifact, creator)


@router.post("/{space_id}/secret-santa/{artifact_id}/draw", response_model=ArtifactResponse)
async def draw_secret_santa(
    space_id: str,
    artifact_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Host-only: Randomly pair participants using guaranteed cyclic derangement."""
    import random
    await ensure_space_active(space_id, db)
    user = await db.get(User, membership.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    stmt = select(Artifact).where(
        Artifact.id == artifact_id,
        Artifact.space_id == space_id,
        Artifact.type == "secret_santa",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Secret Santa exchange not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Only the host or organizer can draw names.")

    content = dict(artifact.content or {})
    participants = list(content.get("participants", []))
    if len(participants) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 participants to draw names.")

    n = len(participants)
    shuffled_indices = list(range(n))
    random.shuffle(shuffled_indices)

    assignments = {}
    for i in range(n):
        giver = participants[shuffled_indices[i]]
        recipient = participants[shuffled_indices[(i + 1) % n]]
        assignments[giver["user_id"]] = {
            "recipient_id": recipient["user_id"],
            "recipient_name": recipient["display_name"],
            "wishlist": recipient.get("wishlist", ""),
        }

    content["assignments"] = assignments
    content["status"] = "drawn"
    content["drawn_at"] = datetime.now(timezone.utc).isoformat()
    artifact.content = content
    flag_modified(artifact, "content")
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    await db.flush()

    creator = await db.get(User, artifact.created_by) or user
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="secretsanta.drawn",
        payload={"total_participants": n},
        artifact_id=artifact.id,
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, user))
    return build_artifact_response(artifact, creator)


@router.post("/{space_id}/secret-santa/{artifact_id}/reset", response_model=ArtifactResponse)
async def reset_secret_santa(
    space_id: str,
    artifact_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Host-only: Reset Secret Santa draw back to open signup state."""
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).where(
        Artifact.id == artifact_id,
        Artifact.space_id == space_id,
        Artifact.type == "secret_santa",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Secret Santa exchange not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Only host can reset draw.")

    content = dict(artifact.content or {})
    content["assignments"] = {}
    content["status"] = "open"
    content["drawn_at"] = None
    artifact.content = content
    flag_modified(artifact, "content")
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    await db.commit()
    creator = await db.get(User, artifact.created_by) or await db.get(User, membership.user_id)
    return build_artifact_response(artifact, creator)


@router.post("/{space_id}/secret-santa/{artifact_id}/complete", response_model=ArtifactResponse)
async def complete_secret_santa(
    space_id: str,
    artifact_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Host-only: Mark Secret Santa gift exchange as completed."""
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).where(
        Artifact.id == artifact_id,
        Artifact.space_id == space_id,
        Artifact.type == "secret_santa",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Secret Santa exchange not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Only host can complete exchange.")

    content = dict(artifact.content or {})
    content["status"] = "completed"
    artifact.content = content
    flag_modified(artifact, "content")
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    await db.commit()
    creator = await db.get(User, artifact.created_by) or await db.get(User, membership.user_id)
    return build_artifact_response(artifact, creator)


# =========================================================================
# Pillar 12: Sponsor Lead Capture & Digital Swag Bag Endpoints
# =========================================================================

@router.post("/{space_id}/sponsors", response_model=ArtifactResponse, status_code=status.HTTP_201_CREATED)
async def create_sponsor_booth(
    space_id: str,
    payload: CreateSponsorBoothRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Create a new Sponsor Booth & Digital Swag Showcase in the Space."""
    await ensure_space_active(space_id, db)
    creator = await db.get(User, membership.user_id)
    if not creator:
        raise HTTPException(status_code=404, detail="User not found.")

    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/sponsors", payload.model_dump())

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return ArtifactResponse(**prev_response)

    perks = []
    for p in payload.perks:
        perks.append({
            "id": str(uuid.uuid4())[:8],
            "title": p.title,
            "code": p.code or "",
            "link": p.link or "",
            "description": p.description or "",
            "claimed_by": [],
        })

    content = {
        "name": payload.name,
        "tier": payload.tier,
        "logo_emoji": payload.logo_emoji or "🏢",
        "tagline": payload.tagline,
        "description": payload.description or "",
        "website_url": payload.website_url or "",
        "booth_location": payload.booth_location or "",
        "perks": perks,
        "leads": [],
        "created_by": creator.id,
    }

    artifact = Artifact(
        id=str(uuid.uuid4()),
        space_id=space_id,
        type="sponsor_booth",
        created_by=creator.id,
        status="active",
        content=content,
    )
    db.add(artifact)
    await db.flush()

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="sponsor.created",
        payload={"name": payload.name, "tier": payload.tier},
        artifact_id=artifact.id,
    )

    response = build_artifact_response(artifact, creator)
    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response.model_dump(mode="json")
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, creator))
    return response


@router.get("/{space_id}/sponsors", response_model=List[ArtifactResponse])
async def list_sponsor_booths(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[ArtifactResponse]:
    """List all sponsor partner booths in this Space."""
    stmt = (
        select(Artifact)
        .options(selectinload(Artifact.creator))
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "sponsor_booth",
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.asc())
    )
    res = await db.execute(stmt)
    artifacts = res.scalars().all()
    return [build_artifact_response(a, a.creator) for a in artifacts]


@router.post("/{space_id}/sponsors/{booth_id}/drop-contact", response_model=ArtifactResponse)
async def drop_contact_sponsor(
    space_id: str,
    booth_id: str,
    payload: DropContactRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Attendee 1-tap contact drop / resume sharing with a sponsor booth."""
    await ensure_space_active(space_id, db)
    user = await db.get(User, membership.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    stmt = select(Artifact).where(
        Artifact.id == booth_id,
        Artifact.space_id == space_id,
        Artifact.type == "sponsor_booth",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Sponsor booth not found.")

    content = dict(artifact.content or {})
    leads = list(content.get("leads", []))

    lead_entry = {
        "user_id": user.id,
        "display_name": payload.display_name or user.display_name,
        "email": payload.email,
        "linkedin_url": payload.linkedin_url or "",
        "github_url": payload.github_url or "",
        "note": payload.note or "",
        "dropped_at": datetime.now(timezone.utc).isoformat(),
    }

    # If attendee previously dropped a lead, update it; otherwise append
    existing_idx = next((i for i, l in enumerate(leads) if l["user_id"] == user.id), -1)
    if existing_idx >= 0:
        leads[existing_idx] = lead_entry
    else:
        leads.append(lead_entry)

    content["leads"] = leads
    artifact.content = content
    flag_modified(artifact, "content")
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    await db.flush()

    creator = await db.get(User, artifact.created_by) or user
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="sponsor.lead_dropped",
        payload={"booth_name": content.get("name", "Booth"), "attendee_name": lead_entry["display_name"]},
        artifact_id=artifact.id,
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, user))
    return build_artifact_response(artifact, creator)


@router.post("/{space_id}/sponsors/{booth_id}/claim-perk", response_model=ArtifactResponse)
async def claim_sponsor_perk(
    space_id: str,
    booth_id: str,
    payload: ClaimPerkRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ArtifactResponse:
    """Claim a digital swag perk, trial credit, or discount code from a sponsor."""
    await ensure_space_active(space_id, db)
    user = await db.get(User, membership.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    stmt = select(Artifact).where(
        Artifact.id == booth_id,
        Artifact.space_id == space_id,
        Artifact.type == "sponsor_booth",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Sponsor booth not found.")

    content = dict(artifact.content or {})
    perks = list(content.get("perks", []))
    target_perk = next((p for p in perks if p["id"] == payload.perk_id), None)
    if not target_perk:
        raise HTTPException(status_code=404, detail="Perk not found in this booth.")

    claimed_by = list(target_perk.get("claimed_by", []))
    if user.id not in claimed_by:
        claimed_by.append(user.id)
        target_perk["claimed_by"] = claimed_by

    content["perks"] = perks
    artifact.content = content
    flag_modified(artifact, "content")
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)
    await db.flush()

    creator = await db.get(User, artifact.created_by) or user
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="sponsor.perk_claimed",
        payload={"perk_title": target_perk.get("title", "Perk"), "booth_name": content.get("name", "Booth")},
        artifact_id=artifact.id,
    )
    await db.commit()
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, user))
    return build_artifact_response(artifact, creator)


@router.get("/{space_id}/sponsors/{booth_id}/leads", response_model=SponsorLeadsExportResponse)
async def get_sponsor_leads(
    space_id: str,
    booth_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> SponsorLeadsExportResponse:
    """Host or booth creator: Export all attendee leads captured at this booth."""
    stmt = select(Artifact).where(
        Artifact.id == booth_id,
        Artifact.space_id == space_id,
        Artifact.type == "sponsor_booth",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Sponsor booth not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Only the space host or booth manager can export leads.")

    content = dict(artifact.content or {})
    raw_leads = content.get("leads", [])
    leads = [
        SponsorLeadExportItem(
            user_id=l.get("user_id", ""),
            display_name=l.get("display_name", "Attendee"),
            email=l.get("email", ""),
            linkedin_url=l.get("linkedin_url"),
            github_url=l.get("github_url"),
            note=l.get("note"),
            dropped_at=l.get("dropped_at", ""),
        )
        for l in raw_leads
    ]
    return SponsorLeadsExportResponse(
        booth_id=booth_id,
        booth_name=content.get("name", "Booth"),
        leads=leads,
        total_count=len(leads),
    )


@router.delete("/{space_id}/sponsors/{booth_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_sponsor_booth(
    space_id: str,
    booth_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Host or booth creator: Delete a sponsor booth."""
    await ensure_space_active(space_id, db)
    stmt = select(Artifact).where(
        Artifact.id == booth_id,
        Artifact.space_id == space_id,
        Artifact.type == "sponsor_booth",
        Artifact.status == "active",
    )
    res = await db.execute(stmt)
    artifact = res.scalars().first()
    if not artifact:
        raise HTTPException(status_code=404, detail="Sponsor booth not found.")

    if artifact.created_by != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=403, detail="Only host or booth creator can remove a booth.")

    artifact.status = "deleted"
    artifact.updated_at = datetime.now(timezone.utc)
    await db.commit()






