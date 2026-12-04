import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.permissions import get_active_membership
from apps.api.src.database import get_db
from apps.api.src.models.artifact import Artifact
from apps.api.src.models.asset import Asset
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.user import User
from apps.api.src.models.wedding import WeddingFunction
from apps.api.src.schemas.activity import EventActorInfo
from apps.api.src.schemas.asset import (
    AssetListResponse,
    AssetResponse,
    AssetUrlResponse,
    CompleteUploadRequest,
    SignUploadRequest,
    SignUploadResponse,
)
from apps.api.src.services.activity import build_event_envelope, connection_manager, record_activity_event
from apps.api.src.services.idempotency import (
    check_idempotency,
    compute_request_fingerprint,
    save_idempotency_receipt,
)
from apps.api.src.services.storage import storage_service

router = APIRouter(prefix="/spaces", tags=["Uploads & Assets"])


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


def build_asset_response(asset: Asset, uploader: User) -> AssetResponse:
    download_url = None
    thumbnail_url = None
    if asset.status == "ready":
        download_url = storage_service.generate_presigned_download_url(
            storage_key=asset.storage_key,
            original_name=asset.original_name,
            expires_in_seconds=900,
        )
        if asset.thumbnail_key:
            thumbnail_url = storage_service.generate_presigned_download_url(
                storage_key=asset.thumbnail_key,
                original_name=f"thumb_{asset.original_name}.webp",
                expires_in_seconds=900,
            )

    func_name = None
    if "wedding_function" in asset.__dict__ and asset.wedding_function:
        func_name = asset.wedding_function.name

    return AssetResponse(
        id=asset.id,
        space_id=asset.space_id,
        uploader_id=asset.uploader_id,
        original_name=asset.original_name,
        mime_type=asset.mime_type,
        size_bytes=asset.size_bytes,
        sha256_hash=asset.sha256_hash,
        storage_key=asset.storage_key,
        thumbnail_key=asset.thumbnail_key,
        download_url=download_url,
        thumbnail_url=thumbnail_url,
        status=asset.status,
        created_at=asset.created_at,
        completed_at=asset.completed_at,
        uploader=EventActorInfo(
            id=uploader.id if uploader else asset.uploader_id,
            display_name=getattr(asset, "author_name", None) or (uploader.display_name if uploader else "Guest"),
            avatar_asset_id=uploader.avatar_asset_id if uploader else None,
        ),
        function_id=getattr(asset, "function_id", None),
        function_name=func_name,
        caption=getattr(asset, "caption", None),
        is_photographer=bool(getattr(asset, "is_photographer", False)),
        is_approved_for_wall=bool(getattr(asset, "is_approved_for_wall", True)),
        author_name=getattr(asset, "author_name", None),
        reactions=getattr(asset, "reactions", {}) or {},
    )


# 1. Sign Upload Request (Get direct presigned PUT URL)
@router.post("/{space_id}/uploads/sign", response_model=SignUploadResponse)
async def sign_upload(
    space_id: str,
    payload: SignUploadRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> SignUploadResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/uploads/sign", payload.model_dump())

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return SignUploadResponse(**prev_response)

    if payload.size_bytes <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File size must be greater than 0.")

    if payload.size_bytes > 52428800:  # 50 MB
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File size exceeds maximum upload limit of 50 MB.",
        )

    clean_name = payload.original_name.strip()
    if not clean_name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File name cannot be empty.")

    # Sanitize storage key segment so filenames with '/', '\', or '..' never fail local storage checks
    base_name = Path(clean_name.replace("\\", "/")).name
    safe_key_name = re.sub(r"[^a-zA-Z0-9._-]", "_", base_name)
    while ".." in safe_key_name:
        safe_key_name = safe_key_name.replace("..", "_")
    safe_key_name = safe_key_name.strip("._") or "upload"

    clean_function_id = payload.function_id.strip() if payload.function_id and payload.function_id.strip() else None
    if clean_function_id:
        fn_obj = await db.get(WeddingFunction, clean_function_id)
        if not fn_obj or fn_obj.space_id != space_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding function not found in this Space.")

    asset_id = str(uuid.uuid4())
    storage_key = f"spaces/{space_id}/assets/{asset_id}/{safe_key_name}"

    resolved_author_name = payload.author_name
    if not resolved_author_name:
        if "user" in membership.__dict__ and membership.user:
            resolved_author_name = membership.user.display_name
        else:
            uploader_user = await db.get(User, membership.user_id)
            resolved_author_name = uploader_user.display_name if uploader_user else None

    asset = Asset(
        id=asset_id,
        space_id=space_id,
        uploader_id=membership.user_id,
        original_name=payload.original_name,
        mime_type=payload.mime_type,
        size_bytes=payload.size_bytes,
        storage_key=storage_key,
        status="pending_upload",
        function_id=clean_function_id,
        caption=payload.caption,
        is_photographer=bool(payload.is_photographer or membership.role in ("photographer", "curator")),
        author_name=resolved_author_name,
    )
    db.add(asset)

    presigned = storage_service.generate_presigned_upload_url(
        storage_key=storage_key,
        mime_type=payload.mime_type,
        expires_in_seconds=900,
    )

    response_obj = SignUploadResponse(
        asset_id=asset_id,
        upload_url=presigned["upload_url"],
        method=presigned["method"],
        headers=presigned["headers"],
        expires_in_seconds=presigned["expires_in_seconds"],
    )

    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )

    await db.commit()
    return response_obj


# 2. Complete Upload (Mark ready, create file Artifact & ActivityEvent)
@router.post("/{space_id}/uploads/{asset_id}/complete", response_model=AssetResponse)
async def complete_upload(
    space_id: str,
    asset_id: str,
    payload: CompleteUploadRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> AssetResponse:
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(
        f"/spaces/{space_id}/uploads/{asset_id}/complete", payload.model_dump()
    )

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return AssetResponse(**prev_response)

    stmt = select(Asset).options(selectinload(Asset.uploader), selectinload(Asset.wedding_function)).where(
        Asset.id == asset_id,
        Asset.space_id == space_id,
    )
    res = await db.execute(stmt)
    asset = res.scalars().first()

    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found.")

    if asset.uploader_id != membership.user_id and membership.role != "host":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to complete this upload.")

    now = datetime.now(timezone.utc)
    asset.status = "ready"
    asset.completed_at = now
    if payload.sha256_hash:
        asset.sha256_hash = payload.sha256_hash
    if payload.function_id is not None:
        clean_fn = payload.function_id.strip() if payload.function_id.strip() else None
        if clean_fn:
            fn_obj = await db.get(WeddingFunction, clean_fn)
            if not fn_obj or fn_obj.space_id != space_id:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding function not found in this Space.")
        asset.function_id = clean_fn
    if payload.caption:
        asset.caption = payload.caption
    if payload.is_photographer is not None:
        asset.is_photographer = payload.is_photographer
    if payload.author_name:
        asset.author_name = payload.author_name

    # Create associated File Artifact
    artifact = Artifact(
        space_id=space_id,
        type="file",
        created_by=membership.user_id,
        content={
            "asset_id": asset.id,
            "original_name": asset.original_name,
            "mime_type": asset.mime_type,
            "size_bytes": asset.size_bytes,
            "storage_key": asset.storage_key,
            "function_id": asset.function_id,
            "caption": asset.caption,
            "is_photographer": asset.is_photographer,
            "author_name": asset.author_name,
        },
    )
    db.add(artifact)
    await db.flush()

    # Record Activity Event
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="artifact.created",
        payload={
            "artifact_id": artifact.id,
            "asset_id": asset.id,
            "type": "file",
            "original_name": asset.original_name,
            "mime_type": asset.mime_type,
            "size_bytes": asset.size_bytes,
            "function_id": asset.function_id,
            "caption": asset.caption,
            "is_photographer": asset.is_photographer,
            "author_name": asset.author_name,
        },
        artifact_id=artifact.id,
    )

    response_obj = build_asset_response(asset, asset.uploader)

    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )

    await db.commit()

    # Generate thumbnail if image or video
    if asset.mime_type.startswith("image/"):
        try:
            from apps.worker.tasks.asset import generate_thumbnail
            thumb_res = await generate_thumbnail(asset.id)
            if thumb_res.get("thumbnail_key"):
                asset.thumbnail_key = thumb_res["thumbnail_key"]
                response_obj = build_asset_response(asset, asset.uploader)
        except Exception:
            pass
    elif asset.mime_type.startswith("video/"):
        try:
            from apps.worker.tasks.video import generate_video_thumbnail, inspect_video, optimize_video_for_streaming
            await inspect_video(asset.id)
            thumb_res = await generate_video_thumbnail(asset.id)
            if thumb_res.get("thumbnail_key"):
                asset.thumbnail_key = thumb_res["thumbnail_key"]
                response_obj = build_asset_response(asset, asset.uploader)
            await optimize_video_for_streaming(asset.id)
        except Exception:
            pass

    # Realtime Broadcast
    await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, asset.uploader))
    if asset.mime_type.startswith("image/") or asset.mime_type.startswith("video/"):
        await connection_manager.broadcast_to_space(
            space_id,
            {
                "type": "wedding.photo_uploaded",
                "space_id": space_id,
                "asset_id": asset.id,
                "function_id": asset.function_id,
                "caption": asset.caption,
                "is_photographer": asset.is_photographer,
                "author_name": asset.author_name or (asset.uploader.display_name if asset.uploader else "Guest"),
                "thumbnail_url": response_obj.thumbnail_url or response_obj.download_url,
                "download_url": response_obj.download_url,
                "mime_type": asset.mime_type,
                "created_at": asset.created_at.isoformat(),
            },
        )

    return response_obj


# 3. Get Private Download / View URL
@router.get("/{space_id}/assets/{asset_id}/url", response_model=AssetUrlResponse)
async def get_asset_download_url(
    space_id: str,
    asset_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> AssetUrlResponse:
    stmt = select(Asset).where(
        Asset.id == asset_id,
        Asset.space_id == space_id,
        Asset.status == "ready",
    )
    res = await db.execute(stmt)
    asset = res.scalars().first()

    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found or not ready.")

    presigned_url = storage_service.generate_presigned_download_url(
        storage_key=asset.storage_key,
        original_name=asset.original_name,
        expires_in_seconds=900,
    )

    return AssetUrlResponse(
        asset_id=asset.id,
        download_url=presigned_url,
        expires_in_seconds=900,
    )


# 4. List Space Gallery Assets
@router.get("/{space_id}/assets", response_model=AssetListResponse)
async def list_space_assets(
    space_id: str,
    limit: int = Query(50, ge=1, le=100),
    function_id: Optional[str] = Query(None),
    is_photographer: Optional[bool] = Query(None),
    wall_only: bool = Query(False),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> AssetListResponse:
    stmt = (
        select(Asset)
        .options(selectinload(Asset.uploader), selectinload(Asset.wedding_function))
        .where(
            Asset.space_id == space_id,
            Asset.status == "ready",
        )
    )

    if function_id:
        stmt = stmt.where(Asset.function_id == function_id)
    if is_photographer is not None:
        stmt = stmt.where(Asset.is_photographer == is_photographer)
    if wall_only:
        stmt = stmt.where(Asset.is_approved_for_wall.is_(True))

    stmt = stmt.order_by(Asset.created_at.desc()).limit(limit)
    res = await db.execute(stmt)
    assets = res.scalars().all()

    asset_responses = [
        build_asset_response(a, a.uploader)
        for a in assets
    ]

    return AssetListResponse(
        space_id=space_id,
        assets=asset_responses,
        total_count=len(asset_responses),
    )
