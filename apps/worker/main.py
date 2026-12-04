import asyncio
import logging
from apps.worker.tasks.asset import inspect_asset, generate_thumbnail
from apps.worker.tasks.video import inspect_video, generate_video_thumbnail, optimize_video_for_streaming
from apps.worker.tasks.cleanup import (
    cleanup_expired_invites,
    cleanup_expired_sessions,
    cleanup_expired_spaces,
    cleanup_orphaned_storage,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("mosaic.worker")


async def run_worker() -> None:
    logger.info("Mosaic Background Worker starting...")
    logger.info("Registered tasks: asset.inspect, asset.thumbnail, video.inspect, video.thumbnail, video.optimize, invite.cleanup, session.cleanup, space.cleanup, storage.cleanup")
    try:
        while True:
            await asyncio.sleep(60)
            try:
                await cleanup_expired_sessions()
                await cleanup_expired_invites()
                await cleanup_expired_spaces()
                await cleanup_orphaned_storage()
            except Exception as exc:
                logger.exception(f"Unexpected error during background cleanup cycle: {exc}")
    except asyncio.CancelledError:
        logger.info("Worker shutdown requested.")


if __name__ == "__main__":
    asyncio.run(run_worker())
