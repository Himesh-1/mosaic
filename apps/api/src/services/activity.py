import json
import logging
from datetime import datetime, timezone
from typing import Dict, Set, Optional, Any, Tuple
from fastapi import WebSocket
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.api.src.models.activity import ActivityEvent
from apps.api.src.models.space import Space
from apps.api.src.models.user import User

logger = logging.getLogger("mosaic.activity")


class ConnectionManager:
    """Manages active WebSockets and subscriptions per Space and User."""

    def __init__(self):
        # space_id -> set of (WebSocket, session_id, user_id)
        self._space_subscriptions: Dict[str, Set[Tuple[WebSocket, str, str]]] = {}
        # active websocket -> (session_id, user_id)
        self._active_sockets: Dict[WebSocket, Tuple[str, str]] = {}
        # user_id -> set of WebSocket
        self._user_sockets: Dict[str, Set[WebSocket]] = {}
        # space_id -> last timestamp (seconds) when presence summary was broadcast
        self._tiered_presence_last_broadcast: Dict[str, float] = {}

    def register(self, websocket: WebSocket, session_id: str, user_id: str) -> None:
        self._active_sockets[websocket] = (session_id, user_id)
        if user_id not in self._user_sockets:
            self._user_sockets[user_id] = set()
        self._user_sockets[user_id].add(websocket)

    def subscribe(self, websocket: WebSocket, space_id: str, session_id: str, user_id: str) -> None:
        if space_id not in self._space_subscriptions:
            self._space_subscriptions[space_id] = set()
        self._space_subscriptions[space_id].add((websocket, session_id, user_id))

    def unsubscribe(self, websocket: WebSocket, space_id: str) -> None:
        if space_id in self._space_subscriptions:
            self._space_subscriptions[space_id] = {
                sub for sub in self._space_subscriptions[space_id] if sub[0] != websocket
            }

    def disconnect(self, websocket: WebSocket) -> None:
        val = self._active_sockets.pop(websocket, None)
        if val:
            _, u_id = val
            if u_id in self._user_sockets:
                self._user_sockets[u_id].discard(websocket)
                if not self._user_sockets[u_id]:
                    self._user_sockets.pop(u_id, None)

        for space_id in list(self._space_subscriptions.keys()):
            self._space_subscriptions[space_id] = {
                sub for sub in self._space_subscriptions[space_id] if sub[0] != websocket
            }

    async def publish_to_user(self, user_id: str, message: dict) -> int:
        """Send JSON message to all active WebSocket connections for user_id."""
        if user_id not in self._user_sockets:
            return 0

        dead_sockets = []
        sent_count = 0
        for ws in list(self._user_sockets.get(user_id, set())):
            try:
                await ws.send_json(message)
                sent_count += 1
            except Exception:
                dead_sockets.append(ws)

        for ws in dead_sockets:
            self.disconnect(ws)

        return sent_count

    def get_active_user_ids(self, space_id: str) -> Set[str]:
        """Returns the set of user IDs currently subscribed via WebSocket to space_id."""
        if space_id not in self._space_subscriptions:
            return set()
        return {user_id for _, _, user_id in self._space_subscriptions[space_id]}

    def is_large_community_space(self, space_id: str, space_type: Optional[str] = None, threshold: int = 50) -> bool:
        """
        Check if space is a large community space requiring tiered presence broadcasts.
        """
        if space_type and space_type != "community":
            return False
        active_users = len(self.get_active_user_ids(space_id))
        return active_users > threshold

    async def broadcast_tiered_presence(
        self,
        space_id: str,
        user_id: str,
        display_name: str,
        event_type: str = "presence.join",
        space_type: str = "personal",
        threshold: int = 50,
        throttle_seconds: float = 10.0,
        exclude_websocket: Optional[WebSocket] = None,
    ) -> Dict[str, Any]:
        """
        Broadcasts presence events with tiered broadcast logic:
        - For personal/event/team spaces or community spaces with <= 50 active users:
          immediate broadcast of individual presence events.
        - For large community spaces (space_type=='community' and active_users > 50):
          throttles individual presence chatter, instead emitting periodic aggregated
          'presence.summary' with online count and active participants, mitigating broadcast storms.
        """
        active_count = len(self.get_active_user_ids(space_id))
        is_large_community = (space_type == "community" and active_count > threshold)

        if not is_large_community:
            # Standard untiered broadcast
            msg = {
                "type": event_type,
                "space_id": space_id,
                "user_id": user_id,
                "display_name": display_name,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            await self.broadcast_to_space(space_id, msg, exclude_websocket=exclude_websocket)
            return {"tiered": False, "broadcast_type": "individual", "active_count": active_count}

        # Tiered logic for large community spaces
        now = datetime.now(timezone.utc).timestamp()
        last_broadcast = self._tiered_presence_last_broadcast.get(space_id, 0.0)
        should_broadcast_summary = (now - last_broadcast) >= throttle_seconds

        if should_broadcast_summary:
            self._tiered_presence_last_broadcast[space_id] = now
            active_uids = list(self.get_active_user_ids(space_id))
            summary_msg = {
                "type": "presence.summary",
                "space_id": space_id,
                "active_count": active_count,
                "sample_active_user_ids": active_uids[:10],
                "tiered": True,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            await self.broadcast_to_space(space_id, summary_msg, exclude_websocket=exclude_websocket)
            return {"tiered": True, "broadcast_type": "summary", "active_count": active_count, "throttled": False}

        return {"tiered": True, "broadcast_type": "throttled", "active_count": active_count, "throttled": True}

    async def broadcast_to_space(self, space_id: str, message: dict, exclude_websocket: Optional[WebSocket] = None) -> None:
        """Broadcast JSON message to all active WebSocket clients subscribed to space_id."""
        if space_id not in self._space_subscriptions:
            return

        dead_sockets = []
        for ws, session_id, user_id in list(self._space_subscriptions[space_id]):
            if exclude_websocket and ws == exclude_websocket:
                continue
            try:
                await ws.send_json(message)
            except Exception:
                dead_sockets.append(ws)

        for ws in dead_sockets:
            self.disconnect(ws)

    async def send_to_user(self, space_id: str, target_user_id: str, message: dict) -> int:
        """Send JSON message specifically to target_user_id's active WebSocket(s) in space_id."""
        if space_id not in self._space_subscriptions:
            return 0

        dead_sockets = []
        sent_count = 0
        for ws, session_id, user_id in list(self._space_subscriptions[space_id]):
            if user_id == target_user_id:
                try:
                    await ws.send_json(message)
                    sent_count += 1
                except Exception:
                    dead_sockets.append(ws)

        for ws in dead_sockets:
            self.disconnect(ws)

        return sent_count

    async def send_to_session(self, session_id: str, message: dict) -> bool:
        """Send JSON message to a specific device session's WebSocket."""
        for ws, (s_id, _) in list(self._active_sockets.items()):
            if s_id == session_id:
                try:
                    await ws.send_json(message)
                    return True
                except Exception:
                    self.disconnect(ws)
                    return False
        return False

    async def evict_user_from_space(self, space_id: str, user_id: str) -> None:
        """Evicts a user from space subscriptions and notifies their connected WebSocket(s)."""
        if space_id not in self._space_subscriptions:
            return

        evicted_subs = [
            sub for sub in self._space_subscriptions[space_id] if sub[2] == user_id
        ]
        self._space_subscriptions[space_id] = {
            sub for sub in self._space_subscriptions[space_id] if sub[2] != user_id
        }

        for ws, session_id, _ in evicted_subs:
            try:
                await ws.send_json({
                    "type": "membership.revoked",
                    "space_id": space_id,
                    "message": "You have been removed from this Space.",
                })
            except Exception:
                self.disconnect(ws)

    async def disconnect_user(self, user_id: str, reason: str = "Account deleted") -> int:
        """Closes all active WebSockets and removes all subscriptions for a specific user across all Spaces."""
        closed_count = 0
        target_sockets = [
            ws for ws, (_, u_id) in list(self._active_sockets.items()) if u_id == user_id
        ]
        for ws in target_sockets:
            try:
                await ws.send_json({
                    "type": "error",
                    "code": "account_deleted",
                    "message": reason,
                })
                await ws.close()
                closed_count += 1
            except Exception:
                pass
            finally:
                self.disconnect(ws)

        # Also purge any residual space subscriptions matching user_id
        for space_id in list(self._space_subscriptions.keys()):
            self._space_subscriptions[space_id] = {
                sub for sub in self._space_subscriptions[space_id] if sub[2] != user_id
            }

        return closed_count


connection_manager = ConnectionManager()


async def record_activity_event(
    db: AsyncSession,
    space_id: str,
    actor_id: str,
    event_type: str,
    payload: Dict[str, Any],
    artifact_id: Optional[str] = None,
) -> ActivityEvent:
    """
    Atomically allocates the next sequence number and creates an ActivityEvent.
    Must be called inside the active DB transaction.
    """
    # Serialize per-Space sequence allocation under concurrent PostgreSQL transactions
    await db.execute(select(Space.id).where(Space.id == space_id).with_for_update())

    # 1. Allocate next sequence in transaction
    seq_stmt = select(func.coalesce(func.max(ActivityEvent.sequence), 0) + 1).where(
        ActivityEvent.space_id == space_id
    )
    seq_res = await db.execute(seq_stmt)
    next_sequence = seq_res.scalar_one()

    # 2. Insert ActivityEvent
    now = datetime.now(timezone.utc)
    event = ActivityEvent(
        space_id=space_id,
        sequence=next_sequence,
        type=event_type,
        actor_id=actor_id,
        artifact_id=artifact_id,
        payload=payload,
        occurred_at=now,
    )
    db.add(event)
    await db.flush()

    return event


def build_event_envelope(event: ActivityEvent, actor: Optional[User]) -> dict:
    """Format ActivityEvent into the standard SYSTEM_DESIGN.md JSON envelope."""
    occurred = event.occurred_at
    if occurred.tzinfo is None:
        occurred = occurred.replace(tzinfo=timezone.utc)

    return {
        "event_id": event.id,
        "space_id": event.space_id,
        "sequence": event.sequence,
        "type": event.type,
        "occurred_at": occurred.isoformat(),
        "actor": {
            "id": actor.id if actor else event.actor_id,
            "display_name": actor.display_name if actor else "Member",
            "avatar_asset_id": actor.avatar_asset_id if actor else None,
        },
        "data": event.payload,
    }
