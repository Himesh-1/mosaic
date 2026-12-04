import io
import logging
from pathlib import Path
from typing import Dict, Any, Optional
from PIL import Image, ImageOps

import apps.api.src.database as db_module
from apps.api.src.models.asset import Asset
from apps.api.src.services.storage import storage_service

logger = logging.getLogger("mosaic.worker.asset")
def get_local_storage_dir() -> Path:
    curr = Path(__file__).resolve()
    for parent in curr.parents:
        if (parent / "package.json").exists() or (parent / "pyproject.toml").exists():
            target = parent / ".storage"
            target.mkdir(parents=True, exist_ok=True)
            return target
    target = curr.parents[2] / ".storage"
    target.mkdir(parents=True, exist_ok=True)
    return target


LOCAL_STORAGE_DIR = get_local_storage_dir()


async def inspect_asset(asset_id: str) -> Dict[str, Any]:
    """Validate uploaded asset, extract safe metadata and dimensions."""
    logger.info(f"Inspecting asset {asset_id}")
    async with db_module.AsyncSessionLocal() as db:
        asset = await db.get(Asset, asset_id)
        if not asset:
            return {"asset_id": asset_id, "status": "not_found"}
        return {
            "asset_id": asset_id,
            "status": "inspected",
            "mime_type": asset.mime_type,
            "size_bytes": asset.size_bytes,
        }


async def generate_thumbnail(asset_id: str) -> Dict[str, Any]:
    """
    Generate preview/thumbnail derivative for media asset.
    - Max dimension <= 400px
    - WebP format
    - Respects EXIF orientation
    - Safe error recovery
    """
    logger.info(f"Generating thumbnail for asset {asset_id}")
    async with db_module.AsyncSessionLocal() as db:
        asset = await db.get(Asset, asset_id)
        if not asset:
            logger.warning(f"Asset {asset_id} not found.")
            return {"asset_id": asset_id, "status": "not_found"}

        # Only process images
        if not asset.mime_type.startswith("image/"):
            logger.info(f"Skipping non-image asset {asset_id} ({asset.mime_type})")
            return {"asset_id": asset_id, "status": "skipped", "reason": "not_image"}

        raw_bytes: Optional[bytes] = None

        # 1. Try local storage file
        local_path = LOCAL_STORAGE_DIR / asset.storage_key
        if local_path.exists() and local_path.is_file():
            try:
                with open(local_path, "rb") as f:
                    raw_bytes = f.read()
            except Exception as exc:
                logger.warning(f"Failed to read local file for asset {asset_id}: {exc}")

        # 2. Try S3 if not found locally
        if not raw_bytes and storage_service.is_s3_available():
            client = storage_service.get_client()
            if client:
                try:
                    response = client.get_object(Bucket=storage_service.bucket, Key=asset.storage_key)
                    raw_bytes = response["Body"].read()
                except Exception as exc:
                    logger.warning(f"Failed to fetch S3 object for asset {asset_id}: {exc}")

        if not raw_bytes:
            logger.warning(f"No bytes found for asset {asset_id}")
            return {"asset_id": asset_id, "status": "failed", "reason": "file_not_found"}

        # 3. Process image with Pillow
        try:
            with Image.open(io.BytesIO(raw_bytes)) as img:
                # Transpose according to EXIF orientation tag if present
                img = ImageOps.exif_transpose(img)

                # Convert to RGB if RGBA/P for clean WebP conversion
                if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                    # Preserve alpha channel for WebP
                    pass
                elif img.mode != "RGB":
                    img = img.convert("RGB")

                # Thumbnail in-place preserving aspect ratio
                img.thumbnail((400, 400), Image.Resampling.LANCZOS)

                thumb_buffer = io.BytesIO()
                img.save(thumb_buffer, format="WEBP", quality=80, method=6)
                thumb_bytes = thumb_buffer.getvalue()

            # 4. Save thumbnail derivative
            thumb_key = f"{asset.storage_key}_thumb.webp"

            # Save locally
            target_thumb_path = LOCAL_STORAGE_DIR / thumb_key
            target_thumb_path.parent.mkdir(parents=True, exist_ok=True)
            with open(target_thumb_path, "wb") as f:
                f.write(thumb_bytes)

            # Save to S3 if available
            if storage_service.is_s3_available():
                client = storage_service.get_client()
                if client:
                    try:
                        client.put_object(
                            Bucket=storage_service.bucket,
                            Key=thumb_key,
                            Body=thumb_bytes,
                            ContentType="image/webp",
                        )
                    except Exception as s3_exc:
                        logger.warning(f"Failed to save thumbnail to S3: {s3_exc}")

            # 5. Update Asset in DB
            asset.thumbnail_key = thumb_key
            await db.commit()
            logger.info(f"Successfully generated thumbnail for asset {asset_id}: {thumb_key}")
            return {"asset_id": asset_id, "thumbnail_key": thumb_key, "status": "ready"}

        except Exception as exc:
            logger.error(f"Error generating thumbnail for asset {asset_id}: {exc}")
            return {"asset_id": asset_id, "status": "failed", "reason": str(exc)}
