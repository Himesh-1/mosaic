import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Optional, Tuple
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.config import get_settings
import apps.api.src.database as db_module
from apps.api.src.models.activity import ActivityEvent
from apps.api.src.models.conversation import ConversationParticipant
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.transfer import DirectTransfer
from apps.api.src.models.user import User
from apps.api.src.services.activity import build_event_envelope, connection_manager
from apps.api.src.services.presence import presence_service

logger = logging.getLogger("mosaic.realtime")
settings = get_settings()

router = APIRouter(tags=["Realtime"])


async def authenticate_websocket(websocket: WebSocket) -> Optional[Tuple[DeviceSession, User]]:
    candidates = []
    cookie_tok = websocket.cookies.get(settings.SESSION_COOKIE_NAME)
    if cookie_tok:
        candidates.append(cookie_tok.strip().strip('"').strip("'"))
    query_tok = websocket.query_params.get("token")
    if query_tok:
        clean_q = query_tok.strip().strip('"').strip("'")
        if clean_q and clean_q not in candidates:
            candidates.append(clean_q)
    auth_hdr = websocket.headers.get("authorization")
    if auth_hdr and auth_hdr.startswith("Bearer "):
        clean_b = auth_hdr[7:].strip().strip('"').strip("'")
        if clean_b and clean_b not in candidates:
            candidates.append(clean_b)

    candidates = [c for c in candidates if c]
    if not candidates:
        logger.warning(
            f"WebSocket authentication rejected: no token provided. "
            f"Cookies: {list(websocket.cookies.keys())}, Query params: {list(websocket.query_params.keys())}"
        )
        return None

    now = datetime.now(timezone.utc)
    async with db_module.AsyncSessionLocal() as db:
        for clean_token in candidates:
            stmt = (
                select(DeviceSession)
                .options(selectinload(DeviceSession.user))
                .where(
                    (DeviceSession.session_token == clean_token) | (DeviceSession.id == clean_token),
                    DeviceSession.revoked_at.is_(None),
                )
            )
            result = await db.execute(stmt)
            device_session = result.scalars().first()
            if not device_session or not device_session.user:
                continue

            exp = device_session.expires_at if device_session.expires_at.tzinfo else device_session.expires_at.replace(tzinfo=timezone.utc)
            if exp <= now:
                continue

            last_seen = device_session.last_seen_at
            if last_seen is not None and last_seen.tzinfo is None:
                last_seen = last_seen.replace(tzinfo=timezone.utc)
            if last_seen is None or (now - last_seen).total_seconds() >= 60:
                device_session.last_seen_at = now
                await db.commit()
            return device_session, device_session.user

        logger.warning(
            f"WebSocket authentication rejected: no active session found for token prefix '{candidates[0][:8]}...'"
        )
        return None


@router.websocket("/realtime")
async def websocket_realtime_endpoint(
    websocket: WebSocket,
):
    await websocket.accept()

    session_user = await authenticate_websocket(websocket)
    if not session_user:
        try:
            await websocket.send_json({
                "type": "error",
                "code": "unauthorized",
                "message": "Authentication required. Provide valid session cookie or ?token= parameter.",
            })
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        except Exception:
            pass
        return

    device_session, user = session_user

    connection_manager.register(websocket, device_session.id, user.id)
    logger.info(f"WebSocket connected: user {user.id} ({user.display_name})")

    subscribed_spaces = set()
    subscribed_space_types: dict[str, str] = {}

    try:
        # Send Welcome inside try/finally so rapid disconnects always unregister the socket
        await websocket.send_json({
            "type": "welcome",
            "session_id": device_session.id,
            "user_id": user.id,
            "server_time": datetime.now(timezone.utc).isoformat(),
        })
        while True:
            raw_text = await websocket.receive_text()
            try:
                msg = json.loads(raw_text)
            except Exception:
                continue
            if not isinstance(msg, dict):
                continue

            msg_type = msg.get("type")

            # 1. Handle Subscribe
            if msg_type == "subscribe":
                space_id = msg.get("space_id")
                after_sequence = msg.get("after_sequence", 0)

                if not space_id:
                    continue

                # Verify active membership and fetch missed events in short-lived DB session
                missed_events = []
                membership_valid = False
                space_type = "personal"
                async with db_module.AsyncSessionLocal() as db:
                    mem_stmt = select(Membership).where(
                        Membership.space_id == space_id,
                        Membership.user_id == user.id,
                        Membership.removed_at.is_(None),
                    )
                    mem_res = await db.execute(mem_stmt)
                    membership = mem_res.scalars().first()

                    if membership:
                        membership_valid = True
                        space_entity = await db.get(Space, space_id)
                        if space_entity:
                            space_type = space_entity.space_type

                        if after_sequence is not None:
                            try:
                                after_seq = max(0, int(after_sequence))
                            except (TypeError, ValueError):
                                after_seq = 0
                            ev_stmt = (
                                select(ActivityEvent)
                                .options(selectinload(ActivityEvent.actor))
                                .where(
                                    ActivityEvent.space_id == space_id,
                                    ActivityEvent.sequence > after_seq,
                                )
                                .order_by(ActivityEvent.sequence.asc())
                                .limit(500)
                            )
                            ev_res = await db.execute(ev_stmt)
                            missed_events = ev_res.scalars().all()

                if not membership_valid:
                    await websocket.send_json({
                        "type": "error",
                        "code": "unauthorized_space",
                        "message": "You do not have access to this Space.",
                    })
                    continue

                # Register subscription
                connection_manager.subscribe(websocket, space_id, device_session.id, user.id)
                subscribed_spaces.add(space_id)
                subscribed_space_types[space_id] = space_type

                # Mark presence on subscribe
                await presence_service.register_session(
                    space_id=space_id,
                    session_id=device_session.id,
                    user_id=user.id,
                    display_name=user.display_name,
                    ttl_seconds=120,
                )

                # Acknowledge subscription first
                await websocket.send_json({
                    "type": "subscribed",
                    "space_id": space_id,
                })

                # Deliver missed events
                for ev in missed_events:
                    if ev.actor:
                        envelope = build_event_envelope(ev, ev.actor)
                        await websocket.send_json(envelope)

                # Broadcast presence event with tiered logic to other members in the space
                await connection_manager.broadcast_tiered_presence(
                    space_id=space_id,
                    user_id=user.id,
                    display_name=user.display_name,
                    event_type="presence.join",
                    space_type=space_type,
                    exclude_websocket=websocket,
                )

            # 2. Handle Presence Heartbeat
            elif msg_type == "presence.heartbeat":
                space_id = msg.get("space_id")
                if space_id in subscribed_spaces:
                    await presence_service.heartbeat(
                        space_id=space_id,
                        session_id=device_session.id,
                        user_id=user.id,
                        display_name=user.display_name,
                    )

            # 3. Handle PartyMesh WebRTC Peer Signaling (SDP offer/answer, ICE candidates, close)
            elif msg_type == "peer.signal":
                space_id = msg.get("space_id")
                target_user_id = msg.get("target_user_id")
                signal_data = msg.get("signal")

                if space_id in subscribed_spaces and signal_data and target_user_id:
                    if target_user_id == user.id:
                        await websocket.send_json({
                            "type": "error",
                            "code": "invalid_peer_target",
                            "message": "Cannot signal oneself.",
                        })
                        continue

                    # Verify recipient is active member of this Space
                    async with db_module.AsyncSessionLocal() as db:
                        mem_stmt = select(Membership).where(
                            Membership.space_id == space_id,
                            Membership.user_id == target_user_id,
                            Membership.removed_at.is_(None),
                        )
                        mem_res = await db.execute(mem_stmt)
                        target_mem = mem_res.scalars().first()

                    if not target_mem:
                        await websocket.send_json({
                            "type": "error",
                            "code": "peer_not_in_space",
                            "message": "Target peer is not an active member of this Space.",
                        })
                        continue

                    # Route targeted signal only to target_user_id
                    sent = await connection_manager.send_to_user(
                        space_id,
                        target_user_id,
                        {
                            "type": "peer.signal",
                            "space_id": space_id,
                            "sender_user_id": user.id,
                            "target_user_id": target_user_id,
                            "signal": signal_data,
                        },
                    )
                    if sent == 0:
                        # Peer is not currently subscribed via WebSocket
                        await websocket.send_json({
                            "type": "peer.unavailable",
                            "space_id": space_id,
                            "target_user_id": target_user_id,
                            "message": "Target peer has no active realtime connection in this Space.",
                        })

            # 4. Handle WebRTC Direct Transfer Signaling (SDP offer/answer, ICE candidates)
            elif msg_type == "direct_transfer.signal":
                space_id = msg.get("space_id")
                target_user_id = msg.get("target_user_id")
                signal_data = msg.get("signal")
                transfer_id = msg.get("transfer_id")

                if space_id not in subscribed_spaces:
                    await websocket.send_json({
                        "type": "error",
                        "code": "not_subscribed",
                        "message": "Cannot send transfer signals before subscribing to Space.",
                    })
                    continue

                if not signal_data:
                    await websocket.send_json({
                        "type": "error",
                        "code": "missing_signal_data",
                        "message": "Signal payload is required.",
                    })
                    continue

                if not target_user_id:
                    await websocket.send_json({
                        "type": "error",
                        "code": "missing_recipient_target",
                        "message": "Explicit target_user_id is required for direct transfer signaling.",
                    })
                    continue

                if target_user_id == user.id:
                    await websocket.send_json({
                        "type": "error",
                        "code": "invalid_peer_target",
                        "message": "Cannot signal oneself for direct transfer.",
                    })
                    continue

                # Verify target recipient is an active member in this Space
                async with db_module.AsyncSessionLocal() as db:
                    mem_stmt = select(Membership).where(
                        Membership.space_id == space_id,
                        Membership.user_id == target_user_id,
                        Membership.removed_at.is_(None),
                    )
                    mem_res = await db.execute(mem_stmt)
                    target_mem = mem_res.scalars().first()

                    if not target_mem:
                        await websocket.send_json({
                            "type": "error",
                            "code": "peer_not_in_space",
                            "message": "Target recipient is not an active member of this Space.",
                        })
                        continue

                    # If transfer_id is supplied, verify transfer existence and participant authorization
                    if transfer_id:
                        transfer_stmt = select(DirectTransfer).where(
                            DirectTransfer.id == transfer_id,
                            DirectTransfer.space_id == space_id,
                        )
                        transfer_res = await db.execute(transfer_stmt)
                        transfer = transfer_res.scalars().first()
                        if not transfer:
                            await websocket.send_json({
                                "type": "error",
                                "code": "transfer_not_found",
                                "message": "Direct transfer session not found.",
                            })
                            continue

                        valid_peers = {transfer.sender_id, transfer.recipient_id}
                        if user.id not in valid_peers or target_user_id not in valid_peers:
                            await websocket.send_json({
                                "type": "error",
                                "code": "unauthorized_transfer_peer",
                                "message": "You are not an authorized peer for this transfer.",
                            })
                            continue

                payload = {
                    "type": "direct_transfer.signal",
                    "space_id": space_id,
                    "sender_user_id": user.id,
                    "target_user_id": target_user_id,
                    "transfer_id": transfer_id,
                    "signal": signal_data,
                }
                sent = await connection_manager.send_to_user(space_id, target_user_id, payload)
                if sent == 0:
                    await websocket.send_json({
                        "type": "peer.unavailable",
                        "space_id": space_id,
                        "target_user_id": target_user_id,
                        "message": "Target peer has no active realtime connection in this Space.",
                    })

            # 4. Handle Typing Indicators (Ephemeral, Space-scoped, no DB persistence)
            elif msg_type in ("typing.start", "typing.stop"):
                space_id = msg.get("space_id")
                if space_id in subscribed_spaces:
                    out_type = "typing.started" if msg_type == "typing.start" else "typing.stopped"
                    await connection_manager.broadcast_to_space(
                        space_id,
                        {
                            "type": out_type,
                            "space_id": space_id,
                            "user_id": user.id,
                            "display_name": user.display_name,
                        },
                    )

            # 4b. Handle Direct/Group Conversation Typing Indicators (ephemeral, authorized per participant)
            elif msg_type in ("conversation.typing.start", "conversation.typing.stop"):
                conv_id = msg.get("conversation_id")
                if conv_id:
                    async with db_module.AsyncSessionLocal() as db:
                        part_res = await db.execute(
                            select(ConversationParticipant.user_id).where(
                                ConversationParticipant.conversation_id == conv_id
                            )
                        )
                        participant_ids = list(part_res.scalars().all())
                    if user.id in participant_ids:
                        typing_payload = {
                            "type": "conversation.typing",
                            "conversation_id": conv_id,
                            "user_id": user.id,
                            "display_name": user.display_name,
                            "is_typing": msg_type == "conversation.typing.start",
                        }
                        for uid in participant_ids:
                            if uid != user.id:
                                await connection_manager.publish_to_user(uid, typing_payload)

            # 4c. Handle Direct Conversation Voice/Video Call Signaling
            elif msg_type in (
                "conversation.call.invite",
                "conversation.call.accept",
                "conversation.call.reject",
                "conversation.call.end",
                "conversation.call.signal",
            ):
                conv_id = msg.get("conversation_id")
                if conv_id:
                    async with db_module.AsyncSessionLocal() as db:
                        part_res = await db.execute(
                            select(ConversationParticipant.user_id).where(
                                ConversationParticipant.conversation_id == conv_id
                            )
                        )
                        participant_ids = list(part_res.scalars().all())
                    if user.id in participant_ids:
                        call_payload = {
                            "type": msg_type,
                            "conversation_id": conv_id,
                            "sender_user_id": user.id,
                            "sender_name": user.display_name,
                            "sender_avatar_asset_id": user.avatar_asset_id,
                            "call_type": msg.get("call_type", "audio"),
                            "signal": msg.get("signal"),
                        }
                        target_user_id = msg.get("target_user_id")
                        for uid in participant_ids:
                            if uid != user.id and (not target_user_id or uid == target_user_id):
                                await connection_manager.publish_to_user(uid, call_payload)

            # 5. Handle Live Stage Reactions (Ephemeral crowd energy, no DB persistence)
            elif msg_type == "stage.reaction":
                space_id = msg.get("space_id")
                emoji = msg.get("emoji", "❤️")
                if space_id in subscribed_spaces:
                    await connection_manager.broadcast_to_space(
                        space_id,
                        {
                            "type": "stage.reaction_stream",
                            "space_id": space_id,
                            "user_id": user.id,
                            "display_name": user.display_name,
                            "emoji": emoji,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        },
                    )

            # 6. Handle Discord-Style Voice Room Events & Audio Signaling
            elif msg_type == "voice.join":
                space_id = msg.get("space_id")
                channel_id = msg.get("channel_id")
                is_muted = bool(msg.get("is_muted", False))
                is_deafened = bool(msg.get("is_deafened", False))
                if space_id in subscribed_spaces and channel_id:
                    await connection_manager.broadcast_to_space(
                        space_id,
                        {
                            "type": "voice.user_joined",
                            "space_id": space_id,
                            "channel_id": channel_id,
                            "user_id": user.id,
                            "display_name": user.display_name,
                            "avatar_asset_id": user.avatar_asset_id,
                            "is_muted": is_muted,
                            "is_deafened": is_deafened,
                            "is_speaking": False,
                        },
                    )

            elif msg_type == "voice.leave":
                space_id = msg.get("space_id")
                channel_id = msg.get("channel_id")
                if space_id in subscribed_spaces and channel_id:
                    await connection_manager.broadcast_to_space(
                        space_id,
                        {
                            "type": "voice.user_left",
                            "space_id": space_id,
                            "channel_id": channel_id,
                            "user_id": user.id,
                        },
                    )

            elif msg_type == "voice.state":
                space_id = msg.get("space_id")
                channel_id = msg.get("channel_id")
                if space_id in subscribed_spaces and channel_id:
                    await connection_manager.broadcast_to_space(
                        space_id,
                        {
                            "type": "voice.state_changed",
                            "space_id": space_id,
                            "channel_id": channel_id,
                            "user_id": user.id,
                            "is_muted": bool(msg.get("is_muted", False)),
                            "is_deafened": bool(msg.get("is_deafened", False)),
                            "is_speaking": bool(msg.get("is_speaking", False)),
                        },
                    )

            elif msg_type == "voice.signal":
                space_id = msg.get("space_id")
                channel_id = msg.get("channel_id")
                target_user_id = msg.get("target_user_id")
                signal_data = msg.get("signal")
                if space_id in subscribed_spaces and target_user_id and signal_data:
                    await connection_manager.send_to_user(
                        space_id,
                        target_user_id,
                        {
                            "type": "voice.signal",
                            "space_id": space_id,
                            "channel_id": channel_id,
                            "sender_user_id": user.id,
                            "target_user_id": target_user_id,
                            "signal": signal_data,
                        },
                    )

    except (WebSocketDisconnect, asyncio.CancelledError):
        logger.info(f"WebSocket closed/disconnected: user {user.id}")
    except Exception as exc:
        logger.warning(f"Unexpected WebSocket error for user {user.id}: {exc}")
    finally:
        try:
            connection_manager.disconnect(websocket)
        except Exception:
            pass

        for s_id in list(subscribed_spaces):
            try:
                await presence_service.remove_session(s_id, device_session.id)
                s_type = subscribed_space_types.get(s_id, "personal")
                await connection_manager.broadcast_tiered_presence(
                    space_id=s_id,
                    user_id=user.id,
                    display_name=user.display_name,
                    event_type="presence.leave",
                    space_type=s_type,
                )
            except (Exception, asyncio.CancelledError):
                pass
