from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.permissions import get_active_membership
from apps.api.src.database import get_db
from apps.api.src.models.activity import ActivityEvent
from apps.api.src.models.artifact import Artifact
from apps.api.src.models.asset import Asset
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.user import User
from apps.api.src.schemas.intelligence import (
    CreateKnowledgeItemRequest,
    CreateMemoryCollectionRequest,
    KnowledgeItemResponse,
    MemoryCollectionExportResponse,
    MemoryCollectionResponse,
    MemoryItemRef,
    RecallSearchResponse,
    RecallSourceReference,
    SourceReference,
    UpdateKnowledgeItemRequest,
    UpdateMemoryCollectionRequest,
)
from apps.api.src.services.activity import build_event_envelope, connection_manager, record_activity_event
from apps.api.src.services.idempotency import (
    check_idempotency,
    compute_request_fingerprint,
    save_idempotency_receipt,
)

router = APIRouter(prefix="/spaces/{space_id}", tags=["Collective Intelligence & Memory"])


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


# =========================================================================
# 1. Recall Search & Provenance-Backed Retrieval
# =========================================================================

@router.get("/intelligence/recall", response_model=RecallSearchResponse)
@router.get("/recall/search", response_model=RecallSearchResponse)
async def recall_search(
    space_id: str,
    q: str = Query(..., min_length=1, max_length=200, description="Search query"),
    category: Optional[str] = Query(None, description="Filter category"),
    source_type: Optional[str] = Query(None, description="Filter source type"),
    limit: int = Query(30, ge=1, le=100),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> RecallSearchResponse:
    await ensure_space_accessible(space_id, db)
    query_lower = q.strip().lower()

    # Pre-fetch space members for author lookup
    mem_stmt = (
        select(Membership)
        .options(selectinload(Membership.user))
        .where(Membership.space_id == space_id)
    )
    mems = (await db.execute(mem_stmt)).scalars().all()
    user_names = {m.user_id: (m.user.display_name if m.user else "Member") for m in mems}

    # 1. Search Artifacts
    art_stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.desc())
    )
    all_artifacts = (await db.execute(art_stmt)).scalars().all()

    matches: List[Dict[str, Any]] = []

    for a in all_artifacts:
        c = a.content or {}
        a_type = a.type
        matched = False
        title = ""
        snippet = ""

        if a_type == "message":
            text = c.get("text", "")
            if query_lower in text.lower():
                matched = True
                title = f"Message from {user_names.get(a.created_by, 'Member')}"
                snippet = text

        elif a_type == "poll":
            question = c.get("question", "")
            raw_options = c.get("options", [])
            option_labels = []
            option_details = []
            for opt in raw_options:
                if isinstance(opt, dict):
                    lbl = opt.get("label") or opt.get("text") or ""
                    votes = opt.get("votes") or []
                    vote_cnt = len(votes) if isinstance(votes, list) else 0
                    if lbl:
                        option_labels.append(lbl)
                        option_details.append(f"{lbl} ({vote_cnt} vote{'s' if vote_cnt != 1 else ''})" if vote_cnt > 0 else lbl)
                elif isinstance(opt, str) and opt.strip():
                    option_labels.append(opt.strip())
                    option_details.append(opt.strip())

            combined = question + " " + " ".join(option_labels)
            if query_lower in combined.lower():
                matched = True
                title = f"Poll: {question}" if question else "Poll"
                snippet = f"Options: {', '.join(option_details)}" if option_details else "No options available"

        elif a_type == "decision":
            d_title = c.get("title", "")
            outcome = c.get("outcome", "")
            if query_lower in (d_title + " " + outcome).lower():
                matched = True
                title = f"Decision: {d_title}"
                snippet = f"Outcome: {outcome}"

        elif a_type == "checklist":
            c_title = c.get("title", "")
            items_str = " ".join(it.get("text", "") or it.get("title", "") for it in c.get("items", []) if isinstance(it, dict))
            if query_lower in (c_title + " " + items_str).lower():
                matched = True
                title = f"Checklist: {c_title}"
                snippet = f"Tasks: {items_str[:150]}"

        elif a_type == "schedule":
            s_title = c.get("title", "")
            desc = c.get("description", "") or ""
            venue = c.get("venue_name", "") or c.get("location_name", "") or ""
            if query_lower in (s_title + " " + desc + " " + venue).lower():
                matched = True
                title = f"Schedule: {s_title}"
                snippet = f"{desc} | Location: {venue}".strip(" |")

        elif a_type == "itinerary":
            i_title = c.get("title", "")
            dest = c.get("destination", "") or ""
            notes = c.get("notes", "") or ""
            if query_lower in (i_title + " " + dest + " " + notes).lower():
                matched = True
                title = f"Itinerary: {i_title} (Day {c.get('day_number', 1)})"
                snippet = f"Destination: {dest}. {notes}".strip()

        elif a_type == "expense":
            e_desc = c.get("description", "")
            cat = c.get("category", "") or ""
            notes = c.get("notes", "") or ""
            if query_lower in (e_desc + " " + cat + " " + notes).lower():
                matched = True
                amt = (c.get("amount_minor", 0) / 100)
                title = f"Expense: {e_desc} (${amt:.2f})"
                snippet = f"Category: {cat}. Paid by: {c.get('payer_name', 'Member')}"

        elif a_type == "meeting_point":
            mp_name = c.get("name", "")
            addr = c.get("address", "") or ""
            instr = c.get("instructions", "") or ""
            if query_lower in (mp_name + " " + addr + " " + instr).lower():
                matched = True
                title = f"Meeting Point: {mp_name}"
                snippet = f"Address: {addr}. Instructions: {instr}".strip()

        elif a_type == "knowledge_item":
            k_title = c.get("title", "")
            k_content = c.get("content", "")
            k_tags = " ".join(c.get("tags", []))
            if query_lower in (k_title + " " + k_content + " " + k_tags).lower():
                matched = True
                title = f"Knowledge: {k_title}"
                snippet = k_content

        if matched:
            prov_tab = (
                "brain" if a_type == "knowledge_item"
                else "event" if a_type in ("schedule", "itinerary", "expense", "meeting_point")
                else "organize" if a_type in ("poll", "checklist", "decision")
                else "activity"
            )
            matches.append({
                "source_type": a_type,
                "source_id": a.id,
                "title": title,
                "snippet": snippet,
                "author_id": a.created_by,
                "author_name": user_names.get(a.created_by, "Member"),
                "created_at": a.created_at,
                "url_or_preview": None,
                "provenance_url": f"/spaces/{space_id}?tab={prov_tab}&artifact={a.id}",
                "confidence_score": 1.0 if query_lower in title.lower() else 0.8,
            })

    # 2. Search Media Assets
    filter_type = source_type or category
    if not filter_type or filter_type in ("media", "asset"):
        asset_stmt = (
            select(Asset)
            .where(
                Asset.space_id == space_id,
                Asset.status == "ready",
            )
            .order_by(Asset.created_at.desc())
        )
        assets = (await db.execute(asset_stmt)).scalars().all()
        for ass in assets:
            if query_lower in ass.original_name.lower():
                matches.append({
                    "source_type": "asset",
                    "source_id": ass.id,
                    "title": f"Media: {ass.original_name}",
                    "snippet": f"{ass.mime_type} ({ass.size_bytes} bytes)",
                    "author_id": ass.created_by,
                    "author_name": user_names.get(ass.created_by, "Member"),
                    "created_at": ass.created_at,
                    "url_or_preview": f"/api/v1/spaces/{space_id}/assets/{ass.id}",
                    "provenance_url": f"/spaces/{space_id}?tab=media&asset={ass.id}",
                    "confidence_score": 1.0,
                })

    # Filter by source_type / category if specified
    if filter_type:
        target = filter_type.lower()
        if target == "knowledge":
            target = "knowledge_item"
        matches = [m for m in matches if m["source_type"] == target or (target == "media" and m["source_type"] == "asset")]

    # Sort matches by relevance score and recency
    matches.sort(key=lambda m: (m["confidence_score"], m["created_at"]), reverse=True)
    results = [RecallSourceReference(**m) for m in matches[:limit]]

    # Stage D: Grounded Summary Synthesis (Deterministic & Safe)
    grounded_summary = None
    if results:
        top_snippets = [f"[{r.source_type.capitalize()}] {r.title}: \"{r.snippet}\"" for r in results[:3]]
        grounded_summary = f"Found {len(results)} confirmed record(s) matching '{q}': " + " | ".join(top_snippets)

    return RecallSearchResponse(
        space_id=space_id,
        query=q,
        total_matches=len(matches),
        total_count=len(matches),
        grounded_summary=grounded_summary,
        results=results,
    )


# =========================================================================
# 2. Collective Brain — Knowledge Items
# =========================================================================

def build_knowledge_response(artifact: Artifact) -> KnowledgeItemResponse:
    c = artifact.content or {}
    source_refs = [SourceReference(**sr) for sr in c.get("source_references", [])]
    return KnowledgeItemResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        title=c.get("title", ""),
        content=c.get("content", ""),
        category=c.get("category", "note"),
        source_type=c.get("source_type", "explicit"),
        source_references=source_refs,
        is_confirmed=bool(c.get("is_confirmed", True)),
        tags=c.get("tags", []),
        version=getattr(artifact, "version", 1),
        created_by=artifact.created_by,
        created_at=artifact.created_at,
        updated_at=artifact.updated_at,
    )


@router.post("/intelligence/brain", response_model=KnowledgeItemResponse, status_code=status.HTTP_201_CREATED)
@router.post("/brain/items", response_model=KnowledgeItemResponse, status_code=status.HTTP_201_CREATED)
async def create_knowledge_item(
    space_id: str,
    payload: CreateKnowledgeItemRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> KnowledgeItemResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/intelligence/brain", payload.model_dump())

    if mutation_id:
        existing = await check_idempotency(db, space_id, membership.user_id, mutation_id, fingerprint)
        if existing:
            return KnowledgeItemResponse(**existing)

    item_id = str(uuid.uuid4())
    content = {
        "title": payload.title,
        "content": payload.content,
        "category": payload.category,
        "source_type": payload.source_type,
        "source_references": [sr.model_dump() for sr in payload.source_references],
        "is_confirmed": payload.is_confirmed,
        "tags": payload.tags,
    }

    artifact = Artifact(
        id=item_id,
        space_id=space_id,
        type="knowledge_item",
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
        event_type="knowledge_item_created",
        payload={"item_id": item_id, "title": payload.title, "category": payload.category},
        artifact_id=item_id,
    )

    resp = build_knowledge_response(artifact)

    if mutation_id:
        await save_idempotency_receipt(db, space_id, membership.user_id, mutation_id, fingerprint, resp.model_dump(mode="json"))

    await db.commit()
    await db.refresh(artifact)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return resp


@router.get("/intelligence/brain", response_model=List[KnowledgeItemResponse])
@router.get("/brain/items", response_model=List[KnowledgeItemResponse])
async def list_knowledge_items(
    space_id: str,
    category: Optional[str] = Query(None, description="Filter category"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[KnowledgeItemResponse]:
    await ensure_space_accessible(space_id, db)
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "knowledge_item",
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.desc())
    )
    res = await db.execute(stmt)
    artifacts = res.scalars().all()

    items = [build_knowledge_response(a) for a in artifacts]
    if category:
        items = [it for it in items if it.category == category]
    return items


@router.get("/intelligence/brain/{item_id}", response_model=KnowledgeItemResponse)
@router.get("/brain/items/{item_id}", response_model=KnowledgeItemResponse)
async def get_knowledge_item(
    space_id: str,
    item_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> KnowledgeItemResponse:
    await ensure_space_accessible(space_id, db)
    art = await db.get(Artifact, item_id)
    if not art or art.space_id != space_id or art.type != "knowledge_item" or art.status != "active":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge item not found.")
    return build_knowledge_response(art)


@router.patch("/intelligence/brain/{item_id}", response_model=KnowledgeItemResponse)
@router.patch("/brain/items/{item_id}", response_model=KnowledgeItemResponse)
async def update_knowledge_item(
    space_id: str,
    item_id: str,
    payload: UpdateKnowledgeItemRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> KnowledgeItemResponse:
    await ensure_space_active(space_id, db)
    art = await db.get(Artifact, item_id)
    if not art or art.space_id != space_id or art.type != "knowledge_item" or art.status != "active":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge item not found.")

    content = dict(art.content or {})
    if payload.title is not None:
        content["title"] = payload.title
    if payload.content is not None:
        content["content"] = payload.content
    if payload.category is not None:
        content["category"] = payload.category
    if payload.is_confirmed is not None:
        content["is_confirmed"] = payload.is_confirmed
    if payload.tags is not None:
        content["tags"] = payload.tags

    art.content = content
    art.version = getattr(art, "version", 1) + 1
    art.updated_at = datetime.now(timezone.utc)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="knowledge_item_updated",
        payload={"item_id": item_id, "title": content.get("title")},
        artifact_id=item_id,
    )

    await db.commit()
    await db.refresh(art)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_knowledge_response(art)


@router.delete("/intelligence/brain/{item_id}")
@router.delete("/brain/items/{item_id}")
async def delete_knowledge_item(
    space_id: str,
    item_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await ensure_space_active(space_id, db)
    art = await db.get(Artifact, item_id)
    if not art or art.space_id != space_id or art.type != "knowledge_item":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge item not found.")

    art.status = "deleted"
    art.updated_at = datetime.now(timezone.utc)

    await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="knowledge_item_deleted",
        payload={"item_id": item_id},
        artifact_id=item_id,
    )
    await db.commit()
    return {"ok": True}


# =========================================================================
# 3. MemoryBox — Curated Memory Collections
# =========================================================================

def build_memory_collection_response(artifact: Artifact) -> MemoryCollectionResponse:
    c = artifact.content or {}
    items = [MemoryItemRef(**it) for it in c.get("items", [])]
    return MemoryCollectionResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        title=c.get("title", ""),
        description=c.get("description"),
        cover_asset_id=c.get("cover_asset_id"),
        visibility=c.get("visibility", "members"),
        items=items,
        version=getattr(artifact, "version", 1),
        created_by=artifact.created_by,
        created_at=artifact.created_at,
        updated_at=artifact.updated_at,
    )


@router.post("/intelligence/memorybox", response_model=MemoryCollectionResponse, status_code=status.HTTP_201_CREATED)
@router.post("/memorybox/collections", response_model=MemoryCollectionResponse, status_code=status.HTTP_201_CREATED)
async def create_memory_collection(
    space_id: str,
    payload: CreateMemoryCollectionRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> MemoryCollectionResponse:
    await ensure_space_accessible(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/intelligence/memorybox", payload.model_dump())

    if mutation_id:
        existing = await check_idempotency(db, space_id, membership.user_id, mutation_id, fingerprint)
        if existing:
            return MemoryCollectionResponse(**existing)

    collection_id = str(uuid.uuid4())
    content = {
        "title": payload.title,
        "description": payload.description,
        "cover_asset_id": payload.cover_asset_id,
        "visibility": payload.visibility,
        "items": [it.model_dump() for it in payload.items],
    }

    artifact = Artifact(
        id=collection_id,
        space_id=space_id,
        type="memory_collection",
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
        event_type="memory_collection_created",
        payload={"collection_id": collection_id, "title": payload.title},
        artifact_id=collection_id,
    )

    resp = build_memory_collection_response(artifact)

    if mutation_id:
        await save_idempotency_receipt(db, space_id, membership.user_id, mutation_id, fingerprint, resp.model_dump(mode="json"))

    await db.commit()
    await db.refresh(artifact)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return resp


@router.get("/intelligence/memorybox", response_model=List[MemoryCollectionResponse])
@router.get("/memorybox/collections", response_model=List[MemoryCollectionResponse])
async def list_memory_collections(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[MemoryCollectionResponse]:
    await ensure_space_accessible(space_id, db)
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "memory_collection",
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.desc())
    )
    res = await db.execute(stmt)
    artifacts = res.scalars().all()
    return [build_memory_collection_response(a) for a in artifacts]


@router.get("/intelligence/memorybox/{collection_id}", response_model=MemoryCollectionResponse)
@router.get("/memorybox/collections/{collection_id}", response_model=MemoryCollectionResponse)
async def get_memory_collection(
    space_id: str,
    collection_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> MemoryCollectionResponse:
    await ensure_space_accessible(space_id, db)
    art = await db.get(Artifact, collection_id)
    if not art or art.space_id != space_id or art.type != "memory_collection" or art.status != "active":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory collection not found.")
    return build_memory_collection_response(art)


@router.patch("/intelligence/memorybox/{collection_id}", response_model=MemoryCollectionResponse)
@router.patch("/memorybox/collections/{collection_id}", response_model=MemoryCollectionResponse)
async def update_memory_collection(
    space_id: str,
    collection_id: str,
    payload: UpdateMemoryCollectionRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> MemoryCollectionResponse:
    await ensure_space_accessible(space_id, db)
    art = await db.get(Artifact, collection_id)
    if not art or art.space_id != space_id or art.type != "memory_collection" or art.status != "active":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory collection not found.")

    content = dict(art.content or {})
    if payload.title is not None:
        content["title"] = payload.title
    if payload.description is not None:
        content["description"] = payload.description
    if payload.cover_asset_id is not None:
        content["cover_asset_id"] = payload.cover_asset_id
    if payload.visibility is not None:
        content["visibility"] = payload.visibility
    if payload.items is not None:
        content["items"] = [it.model_dump() for it in payload.items]

    art.content = content
    art.version = getattr(art, "version", 1) + 1
    art.updated_at = datetime.now(timezone.utc)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="memory_collection_updated",
        payload={"collection_id": collection_id, "title": content.get("title")},
        artifact_id=collection_id,
    )

    await db.commit()
    await db.refresh(art)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_memory_collection_response(art)


@router.delete("/intelligence/memorybox/{collection_id}")
@router.delete("/memorybox/collections/{collection_id}")
async def delete_memory_collection(
    space_id: str,
    collection_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await ensure_space_accessible(space_id, db)
    art = await db.get(Artifact, collection_id)
    if not art or art.space_id != space_id or art.type != "memory_collection":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory collection not found.")

    art.status = "deleted"
    art.updated_at = datetime.now(timezone.utc)

    await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="memory_collection_deleted",
        payload={"collection_id": collection_id},
        artifact_id=collection_id,
    )
    await db.commit()
    return {"ok": True}


@router.get("/intelligence/memorybox/{collection_id}/export", response_model=MemoryCollectionExportResponse)
@router.get("/memorybox/collections/{collection_id}/export", response_model=MemoryCollectionExportResponse)
async def export_memory_collection(
    space_id: str,
    collection_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> MemoryCollectionExportResponse:
    space = await ensure_space_accessible(space_id, db)
    art = await db.get(Artifact, collection_id)
    if not art or art.space_id != space_id or art.type != "memory_collection" or art.status != "active":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory collection not found.")

    c = art.content or {}
    items = [MemoryItemRef(**it) for it in c.get("items", [])]

    return MemoryCollectionExportResponse(
        collection_id=art.id,
        space_id=space.id,
        space_title=space.title,
        title=c.get("title", ""),
        description=c.get("description"),
        items=items,
        curated_by=art.created_by,
        exported_at=datetime.now(timezone.utc),
    )
