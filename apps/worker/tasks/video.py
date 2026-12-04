import asyncio
import io
import json
import logging
import os
import shutil
import subprocess
from pathlib import Path
from typing import Dict, Any, Optional
from PIL import Image, ImageDraw

import apps.api.src.database as db_module
from apps.api.src.models.asset import Asset
from apps.api.src.services.storage import storage_service

logger = logging.getLogger("mosaic.worker.video")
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


def is_ffmpeg_available() -> bool:
    """Check if ffmpeg is available in host PATH."""
    return shutil.which("ffmpeg") is not None


def is_ffprobe_available() -> bool:
    """Check if ffprobe is available in host PATH."""
    return shutil.which("ffprobe") is not None


def _get_local_video_path(asset: Asset) -> Optional[Path]:
    """Retrieve local file path for asset, downloading from S3 if needed."""
    local_path = LOCAL_STORAGE_DIR / asset.storage_key
    if local_path.exists() and local_path.is_file():
        return local_path

    # Try downloading from S3
    if storage_service.is_s3_available():
        client = storage_service.get_client()
        if client:
            try:
                response = client.get_object(Bucket=storage_service.bucket, Key=asset.storage_key)
                local_path.parent.mkdir(parents=True, exist_ok=True)
                with open(local_path, "wb") as f:
                    f.write(response["Body"].read())
                return local_path
            except Exception as exc:
                logger.warning(f"Failed to fetch S3 video for asset {asset.id}: {exc}")
    return None


async def inspect_video(asset_id: str) -> Dict[str, Any]:
    """
    Inspect uploaded video asset, extracting duration, dimensions, and codecs.
    Gracefully falls back if ffprobe/ffmpeg is not installed on the system.
    """
    logger.info(f"Inspecting video asset {asset_id}")
    async with db_module.AsyncSessionLocal() as db:
        asset = await db.get(Asset, asset_id)
        if not asset:
            return {"asset_id": asset_id, "status": "not_found"}

        if not asset.mime_type.startswith("video/"):
            return {"asset_id": asset_id, "status": "skipped", "reason": "not_video"}

        video_path = _get_local_video_path(asset)

        if not is_ffprobe_available() or not video_path:
            logger.info(f"ffprobe not available or file missing; using graceful inspection fallback for {asset_id}")
            return {
                "asset_id": asset_id,
                "status": "inspected",
                "mime_type": asset.mime_type,
                "size_bytes": asset.size_bytes,
                "duration_seconds": 0.0,
                "width": None,
                "height": None,
                "has_audio": True,
                "fallback": True,
            }

        try:
            cmd = [
                "ffprobe",
                "-v", "quiet",
                "-print_format", "json",
                "-show_format",
                "-show_streams",
                str(video_path),
            ]
            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=15)
            if proc.returncode != 0:
                raise RuntimeError(proc.stderr or "ffprobe failed")

            data = json.loads(proc.stdout)
            format_info = data.get("format", {})
            duration = float(format_info.get("duration", 0.0))

            width = None
            height = None
            has_audio = False
            for stream in data.get("streams", []):
                if stream.get("codec_type") == "video" and not width:
                    width = int(stream.get("width", 0)) or None
                    height = int(stream.get("height", 0)) or None
                elif stream.get("codec_type") == "audio":
                    has_audio = True

            return {
                "asset_id": asset_id,
                "status": "inspected",
                "mime_type": asset.mime_type,
                "size_bytes": asset.size_bytes,
                "duration_seconds": duration,
                "width": width,
                "height": height,
                "has_audio": has_audio,
                "fallback": False,
            }
        except Exception as exc:
            logger.warning(f"ffprobe inspection error for asset {asset_id}: {exc}; returning graceful fallback")
            return {
                "asset_id": asset_id,
                "status": "inspected",
                "mime_type": asset.mime_type,
                "size_bytes": asset.size_bytes,
                "duration_seconds": 0.0,
                "width": None,
                "height": None,
                "has_audio": True,
                "fallback": True,
            }


async def generate_video_thumbnail(asset_id: str, timestamp_sec: float = 0.5) -> Dict[str, Any]:
    """
    Generate video poster / preview thumbnail derivative.
    - If ffmpeg is present, extracts an actual frame at timestamp_sec.
    - If ffmpeg is absent, uses Pillow to generate a clean poster placeholder.
    """
    logger.info(f"Generating video thumbnail for asset {asset_id}")
    async with db_module.AsyncSessionLocal() as db:
        asset = await db.get(Asset, asset_id)
        if not asset:
            return {"asset_id": asset_id, "status": "not_found"}

        if not asset.mime_type.startswith("video/"):
            return {"asset_id": asset_id, "status": "skipped", "reason": "not_video"}

        video_path = _get_local_video_path(asset)
        thumb_key = f"{asset.storage_key}_poster.webp"
        target_thumb_path = LOCAL_STORAGE_DIR / thumb_key
        target_thumb_path.parent.mkdir(parents=True, exist_ok=True)

        thumb_bytes: Optional[bytes] = None
        used_fallback = False

        if is_ffmpeg_available() and video_path:
            try:
                temp_frame = target_thumb_path.with_suffix(".png")
                cmd = [
                    "ffmpeg",
                    "-y",
                    "-ss", str(timestamp_sec),
                    "-i", str(video_path),
                    "-vframes", "1",
                    "-vf", "scale='min(480,iw)':-2",
                    str(temp_frame),
                ]
                proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=20)
                if proc.returncode == 0 and temp_frame.exists():
                    with Image.open(temp_frame) as img:
                        buf = io.BytesIO()
                        img.convert("RGB").save(buf, format="WEBP", quality=80)
                        thumb_bytes = buf.getvalue()
                    temp_frame.unlink(missing_ok=True)
            except Exception as ffmpeg_exc:
                logger.warning(f"ffmpeg extraction failed: {ffmpeg_exc}; using Pillow fallback")

        # Fallback thumbnail generation using Pillow
        if not thumb_bytes:
            used_fallback = True
            # Create a 480x270 dark gradient canvas with video badge
            img = Image.new("RGB", (480, 270), color=(26, 32, 44))
            draw = ImageDraw.Draw(img)
            # Draw center play triangle
            draw.polygon([(220, 110), (220, 160), (265, 135)], fill=(255, 255, 255))
            buf = io.BytesIO()
            img.save(buf, format="WEBP", quality=80)
            thumb_bytes = buf.getvalue()

        # Save locally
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
                    logger.warning(f"Failed to save video thumbnail to S3: {s3_exc}")

        # Update Asset in database
        asset.thumbnail_key = thumb_key
        await db.commit()

        logger.info(f"Video thumbnail generated successfully for {asset_id} (fallback={used_fallback})")
        return {
            "asset_id": asset_id,
            "thumbnail_key": thumb_key,
            "status": "ready",
            "fallback": used_fallback,
        }


async def optimize_video_for_streaming(asset_id: str) -> Dict[str, Any]:
    """
    Apply MP4 faststart (moov atom relocation to start of file) for immediate browser playback.
    """
    if not is_ffmpeg_available():
        return {"asset_id": asset_id, "status": "skipped", "reason": "ffmpeg_unavailable"}

    async with db_module.AsyncSessionLocal() as db:
        asset = await db.get(Asset, asset_id)
        if not asset:
            return {"asset_id": asset_id, "status": "not_found"}

        video_path = _get_local_video_path(asset)
        if not video_path:
            return {"asset_id": asset_id, "status": "failed", "reason": "file_not_found"}

        optimized_path = video_path.with_name(f"{video_path.stem}_faststart{video_path.suffix}")
        try:
            cmd = [
                "ffmpeg",
                "-y",
                "-i", str(video_path),
                "-c", "copy",
                "-movflags", "+faststart",
                str(optimized_path),
            ]
            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60)
            if proc.returncode == 0 and optimized_path.exists():
                # Use os.replace instead of shutil.move to safely overwrite existing destination on Windows
                os.replace(str(optimized_path), str(video_path))

                # Also upload optimized version to S3 if available
                if storage_service.is_s3_available():
                    client = storage_service.get_client()
                    if client:
                        try:
                            with open(video_path, "rb") as f:
                                client.put_object(
                                    Bucket=storage_service.bucket,
                                    Key=asset.storage_key,
                                    Body=f.read(),
                                    ContentType=asset.mime_type,
                                )
                        except Exception as s3_exc:
                            logger.warning(f"Failed to upload optimized video to S3: {s3_exc}")

                return {"asset_id": asset_id, "status": "optimized"}
            return {"asset_id": asset_id, "status": "skipped", "reason": proc.stderr or "ffmpeg error"}
        except Exception as exc:
            return {"asset_id": asset_id, "status": "failed", "reason": str(exc)}
