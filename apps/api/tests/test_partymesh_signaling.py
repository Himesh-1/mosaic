import uuid
import pytest
from unittest.mock import AsyncMock
from starlette.testclient import TestClient
from apps.api.src.main import app
from apps.api.src.services.activity import ConnectionManager


@pytest.mark.asyncio
async def test_connection_manager_targeted_routing():
    """Unit test that ConnectionManager.send_to_user sends strictly to the target user."""
    mgr = ConnectionManager()

    # Create 3 mock websockets
    ws_user1_a = AsyncMock()
    ws_user1_b = AsyncMock()
    ws_user2 = AsyncMock()
    ws_user3 = AsyncMock()

    space_id = "space-123"

    mgr.register(ws_user1_a, "sess-1a", "user-1")
    mgr.register(ws_user1_b, "sess-1b", "user-1")
    mgr.register(ws_user2, "sess-2", "user-2")
    mgr.register(ws_user3, "sess-3", "user-3")

    mgr.subscribe(ws_user1_a, space_id, "sess-1a", "user-1")
    mgr.subscribe(ws_user1_b, space_id, "sess-1b", "user-1")
    mgr.subscribe(ws_user2, space_id, "sess-2", "user-2")
    mgr.subscribe(ws_user3, space_id, "sess-3", "user-3")

    test_payload = {"type": "peer.signal", "signal": {"type": "offer"}}

    # Send targeted to user-2
    sent_count = await mgr.send_to_user(space_id, "user-2", test_payload)
    assert sent_count == 1
    ws_user2.send_json.assert_awaited_once_with(test_payload)
    ws_user1_a.send_json.assert_not_awaited()
    ws_user1_b.send_json.assert_not_awaited()
    ws_user3.send_json.assert_not_awaited()

    # Send targeted to user-1 (has 2 connected devices/sessions)
    sent_user1_count = await mgr.send_to_user(space_id, "user-1", test_payload)
    assert sent_user1_count == 2
    ws_user1_a.send_json.assert_awaited_once_with(test_payload)
    ws_user1_b.send_json.assert_awaited_once_with(test_payload)

    # Send targeted to non-existent user
    sent_none_count = await mgr.send_to_user(space_id, "user-unknown", test_payload)
    assert sent_none_count == 0


def test_partymesh_signaling_authorization_and_validation():
    """Integration test verifying authorization checks on peer.signal."""
    client_a = TestClient(app)
    client_c = TestClient(app)

    unique_suffix = uuid.uuid4().hex[:6]

    # 1. Register User A (Host)
    reg_a = client_a.post(
        "/api/v1/auth/register",
        json={
            "email": f"mesh_host_{unique_suffix}@example.com",
            "password": "password1234",
            "display_name": "Mesh Host A",
        },
    )
    assert reg_a.status_code == 201
    user_a_id = reg_a.json()["user"]["id"]

    # 2. Register User C (Outsider)
    reg_c = client_c.post(
        "/api/v1/auth/register",
        json={
            "email": f"mesh_outsider_{unique_suffix}@example.com",
            "password": "password1234",
            "display_name": "Outsider C",
        },
    )
    assert reg_c.status_code == 201
    user_c_id = reg_c.json()["user"]["id"]

    # 3. Host A creates Space
    space_resp = client_a.post("/api/v1/spaces", json={"title": f"Mesh Space {unique_suffix}"})
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 4. Connect WebSocket as User A
    with client_a.websocket_connect("/api/v1/realtime") as ws_a:
        welcome = ws_a.receive_json()
        assert welcome["type"] == "welcome"
        assert welcome["user_id"] == user_a_id

        # Subscribe to space
        ws_a.send_json({"type": "subscribe", "space_id": space_id, "after_sequence": 100})
        sub_ack = ws_a.receive_json()
        assert sub_ack["type"] == "subscribed"

        # TEST 1: Reject signaling self
        ws_a.send_json({
            "type": "peer.signal",
            "space_id": space_id,
            "target_user_id": user_a_id,
            "signal": {"type": "offer", "sdp": "self"},
        })
        err_self = ws_a.receive_json()
        assert err_self["type"] == "error"
        assert err_self["code"] == "invalid_peer_target"

        # TEST 2: Reject signaling user not in space
        ws_a.send_json({
            "type": "peer.signal",
            "space_id": space_id,
            "target_user_id": user_c_id,
            "signal": {"type": "offer", "sdp": "outsider"},
        })
        err_outsider = ws_a.receive_json()
        assert err_outsider["type"] == "error"
        assert err_outsider["code"] == "peer_not_in_space"


def test_direct_transfer_signaling_authorization():
    """Integration test verifying authorization checks on direct_transfer.signal."""
    client_a = TestClient(app)
    client_b = TestClient(app)
    client_c = TestClient(app)

    unique_suffix = uuid.uuid4().hex[:6]

    # 1. Register User A (Host)
    reg_a = client_a.post(
        "/api/v1/auth/register",
        json={
            "email": f"dt_host_{unique_suffix}@example.com",
            "password": "password1234",
            "display_name": "DT Host A",
        },
    )
    assert reg_a.status_code == 201
    user_a_id = reg_a.json()["user"]["id"]

    # 2. Register User B (Invited Member)
    reg_b = client_b.post(
        "/api/v1/auth/register",
        json={
            "email": f"dt_member_{unique_suffix}@example.com",
            "password": "password1234",
            "display_name": "DT Member B",
        },
    )
    assert reg_b.status_code == 201
    user_b_id = reg_b.json()["user"]["id"]

    # 3. Register User C (Outsider)
    reg_c = client_c.post(
        "/api/v1/auth/register",
        json={
            "email": f"dt_outsider_{unique_suffix}@example.com",
            "password": "password1234",
            "display_name": "DT Outsider C",
        },
    )
    assert reg_c.status_code == 201
    user_c_id = reg_c.json()["user"]["id"]

    # 4. Host A creates Space and invites User B
    space_resp = client_a.post("/api/v1/spaces", json={"title": f"DT Space {unique_suffix}"})
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    invite_resp = client_a.post(f"/api/v1/spaces/{space_id}/invites")
    assert invite_resp.status_code == 201
    invite_token = invite_resp.json()["token"]

    # User B joins Space
    join_resp = client_b.post(f"/api/v1/invites/{invite_token}/join", json={"display_name": "DT Member B"})
    assert join_resp.status_code == 200

    # 5. Connect WebSocket for Host A
    with client_a.websocket_connect("/api/v1/realtime") as ws_a:
        welcome = ws_a.receive_json()
        assert welcome["type"] == "welcome"
        assert welcome["user_id"] == user_a_id

        ws_a.send_json({"type": "subscribe", "space_id": space_id, "after_sequence": 100})
        sub_ack = ws_a.receive_json()
        assert sub_ack["type"] == "subscribed"

        # TEST 1: Reject missing recipient target
        ws_a.send_json({
            "type": "direct_transfer.signal",
            "space_id": space_id,
            "signal": {"type": "offer", "sdp": "v=0"},
        })
        err_no_target = ws_a.receive_json()
        assert err_no_target["type"] == "error"
        assert err_no_target["code"] == "missing_recipient_target"

        # TEST 2: Reject signaling self
        ws_a.send_json({
            "type": "direct_transfer.signal",
            "space_id": space_id,
            "target_user_id": user_a_id,
            "signal": {"type": "offer", "sdp": "v=0"},
        })
        err_self = ws_a.receive_json()
        assert err_self["type"] == "error"
        assert err_self["code"] == "invalid_peer_target"

        # TEST 3: Reject signaling user not in space
        ws_a.send_json({
            "type": "direct_transfer.signal",
            "space_id": space_id,
            "target_user_id": user_c_id,
            "signal": {"type": "offer", "sdp": "v=0"},
        })
        err_outsider = ws_a.receive_json()
        assert err_outsider["type"] == "error"
        assert err_outsider["code"] == "peer_not_in_space"

        # TEST 4: Authorized signaling to member B (when B is offline, informs sender peer.unavailable)
        ws_a.send_json({
            "type": "direct_transfer.signal",
            "space_id": space_id,
            "target_user_id": user_b_id,
            "signal": {"type": "offer", "sdp": "test-sdp-offer"},
        })
        unavail = ws_a.receive_json()
        assert unavail["type"] == "peer.unavailable"
        assert unavail["target_user_id"] == user_b_id


