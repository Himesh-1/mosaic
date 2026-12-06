import logging
from datetime import datetime, timezone, timedelta
from pathlib import Path
from sqlalchemy import delete, select
from apps.api.src.database import async_session_factory
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.invite import Invite
from apps.api.src.models.space import Space
from apps.api.src.models.asset import Asset

logger = logging.getLogger("mosaic.worker.cleanup")

def _get_local_storage_dir() -> Path:
    curr = Path(__file__).resolve()
    for parent in curr.parents:
        if (parent / "package.json").exists() or (parent / "pyproject.toml").exists():
            return parent / ".storage"
    return curr.parents[3] / ".storage"


LOCAL_STORAGE_DIR = _get_local_storage_dir()


async def cleanup_expired_sessions() -> int:
    """Clean up expired device sessions from database."""
    now = datetime.now(timezone.utc)
    try:
        async with async_session_factory() as session:
            stmt = delete(DeviceSession).where(DeviceSession.expires_at < now)
            result = await session.execute(stmt)
            await session.commit()
            deleted_count = result.rowcount or 0
            if deleted_count > 0:
                logger.info(f"Cleaned up {deleted_count} expired device sessions.")
            return deleted_count
    except Exception as exc:
        logger.error(f"Failed to clean up expired sessions: {exc}")
        return 0


async def cleanup_expired_invites() -> int:
    """Clean up or revoke expired invites."""
    now = datetime.now(timezone.utc)
    try:
        async with async_session_factory() as session:
            stmt = select(Invite).where(
                Invite.expires_at < now,
                Invite.revoked_at.is_(None),
            )
            result = await session.execute(stmt)
            expired_invites = result.scalars().all()
            for inv in expired_invites:
                inv.revoked_at = now

            await session.commit()
            count = len(expired_invites)
            if count > 0:
                logger.info(f"Revoked {count} expired invites.")
            return count
    except Exception as exc:
        logger.error(f"Failed to clean up expired invites: {exc}")
        return 0


async def cleanup_expired_spaces() -> int:
    """Transition active spaces past ends_at to expired status."""
    now = datetime.now(timezone.utc)
    try:
        async with async_session_factory() as session:
            stmt = select(Space).where(
                Space.status == "active",
                Space.ends_at.is_not(None),
                Space.ends_at < now,
            )
            res = await session.execute(stmt)
            expired_spaces = res.scalars().all()
            for sp in expired_spaces:
                sp.status = "expired"

            await session.commit()
            count = len(expired_spaces)
            if count > 0:
                logger.info(f"Marked {count} spaces as expired.")

            # Auto-delete spaces 30 days after ends_at (for events) or 30 days after created_at (default)
            delete_cutoff = now - timedelta(days=30)
            delete_stmt = select(Space).where(
                ((Space.ends_at.is_not(None)) & (Space.ends_at <= delete_cutoff))
                | ((Space.ends_at.is_(None)) & (Space.created_at <= delete_cutoff))
            )
            del_res = await session.execute(delete_stmt)
            spaces_to_delete = del_res.scalars().all()
            for sp in spaces_to_delete:
                await session.delete(sp)
            if spaces_to_delete:
                await session.commit()
                logger.info(f"Auto-deleted {len(spaces_to_delete)} spaces past 30-day retention.")

            return count + len(spaces_to_delete)
    except Exception as exc:
        logger.error(f"Failed to transition expired spaces: {exc}")
        return 0


async def cleanup_orphaned_storage() -> int:
    """
    Cleans up stale orphaned storage files older than 24h that are not referenced
    by any active Asset record. Shared files still referenced are safely preserved.
    """
    if not LOCAL_STORAGE_DIR.exists():
        return 0

    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=24)
    cleaned_count = 0

    try:
        async with async_session_factory() as session:
            # Gather all referenced storage keys
            asset_stmt = select(Asset.storage_key, Asset.thumbnail_key)
            asset_res = await session.execute(asset_stmt)
            active_keys = set()
            for s_key, t_key in asset_res.all():
                if s_key:
                    active_keys.add(s_key.strip("/\\"))
                if t_key:
                    active_keys.add(t_key.strip("/\\"))

            # Walk local storage files
            for file_path in LOCAL_STORAGE_DIR.glob("**/*"):
                if file_path.is_file():
                    rel_key = str(file_path.relative_to(LOCAL_STORAGE_DIR)).replace("\\", "/").strip("/\\")
                    # If file is not in active_keys and mtime is older than 24h
                    if rel_key not in active_keys:
                        mtime = datetime.fromtimestamp(file_path.stat().st_mtime, tz=timezone.utc)
                        if mtime < cutoff:
                            try:
                                file_path.unlink()
                                cleaned_count += 1
                            except Exception:
                                pass

        if cleaned_count > 0:
            logger.info(f"Cleaned up {cleaned_count} orphaned temporary storage files.")
        return cleaned_count
    except Exception as exc:
        logger.error(f"Failed to clean up orphaned storage: {exc}")
        return 0
