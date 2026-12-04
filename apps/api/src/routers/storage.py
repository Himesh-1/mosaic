import mimetypes
from pathlib import Path
from typing import Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.api.src.auth.session import get_session_and_user
from apps.api.src.config import get_settings
from apps.api.src.database import get_db
from apps.api.src.models.asset import Asset
from apps.api.src.models.membership import Membership
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.user import User

router = APIRouter(prefix="/storage", tags=["Local Storage"])
settings = get_settings()

LOCAL_STORAGE_DIR = (Path(__file__).resolve().parents[4] / ".storage").resolve()
LOCAL_STORAGE_DIR.mkdir(parents=True, exist_ok=True)


def _resolve_safe_storage_path(storage_key: str) -> Path:
    clean_key = storage_key.strip("/\\")
    if not clean_key or ".." in clean_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid storage key.")
    target_path = (LOCAL_STORAGE_DIR / clean_key).resolve()
    if not target_path.is_relative_to(LOCAL_STORAGE_DIR):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid storage key.")
    return target_path


@router.put("/upload/{storage_key:path}")
async def upload_local_file(storage_key: str, request: Request):
    """
    Local filesystem upload fallback when MinIO/S3 is not running locally.
    Accepts raw binary body streams and writes to local disk.
    """
    clean_key = storage_key.strip("/\\")
    target_path = _resolve_safe_storage_path(clean_key)
    target_path.parent.mkdir(parents=True, exist_ok=True)

    body = await request.body()
    if len(body) > settings.UPLOAD_MAX_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Uploaded file exceeds maximum allowed size.",
        )
    with open(target_path, "wb") as f:
        f.write(body)

    return {
        "status": "ok",
        "storage_key": clean_key,
        "bytes_written": len(body),
    }


@router.get("/download/{storage_key:path}")
async def download_local_file(
    storage_key: str,
    filename: Optional[str] = None,
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Protected local filesystem download fallback.
    Verifies authentication and Space membership of the requesting user before streaming file bytes.
    """
    clean_key = storage_key.strip("/\\")
    if not clean_key or ".." in clean_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid storage key.")

    # 1. Lookup Asset record associated with this storage key
    asset_stmt = select(Asset).where(
        (Asset.storage_key == clean_key) | (Asset.thumbnail_key == clean_key)
    )
    asset_res = await db.execute(asset_stmt)
    asset = asset_res.scalars().first()

    # 2. Enforce authorization if asset is Space-scoped
    if asset:
        if not session_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required to access this file.",
            )
        _, user = session_user

        # Verify active Space membership
        mem_stmt = select(Membership).where(
            Membership.space_id == asset.space_id,
            Membership.user_id == user.id,
            Membership.removed_at.is_(None),
        )
        mem_res = await db.execute(mem_stmt)
        mem = mem_res.scalars().first()

        if not mem:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access files from this Space.",
            )

    target_path = _resolve_safe_storage_path(clean_key)
    if not target_path.exists() or not target_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found in local storage.")

    effective_name = filename or target_path.name
    guessed_type, _ = mimetypes.guess_type(effective_name)

    return FileResponse(
        path=str(target_path),
        media_type=guessed_type or "application/octet-stream",
        filename=effective_name,
    )
