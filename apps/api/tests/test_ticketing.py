from datetime import datetime, timedelta, timezone
import asyncio
import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from apps.api.src.main import app


def event_payload(**overrides):
    starts = datetime.now(timezone.utc) + timedelta(days=8)
    payload = {
        "title": "Ticketed Community Workshop",
        "short_description": "A free and paid ticket fixture.",
        "description": "Ticket issuance and entry validation test.",
        "category": "Workshop",
        "tags": ["community"],
        "starts_at": starts.isoformat(),
        "ends_at": (starts + timedelta(hours=2)).isoformat(),
        "time_zone": "Asia/Kolkata",
        "venue_name": "Community Hall",
        "city": "Pune",
        "country": "India",
        "visibility": "public",
        "registration_policy": "disabled",
    }
    payload.update(overrides)
    return payload


async def signup(client: AsyncClient, label: str):
    email = f"{label.lower().replace(' ', '-')}-{uuid.uuid4().hex[:8]}@example.com"
    response = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "strongpassword123", "display_name": label},
    )
    assert response.status_code == 201, response.text
    return {"id": response.json()["user"]["id"], "email": email}


async def login(client: AsyncClient, user):
    await client.post("/api/v1/auth/logout")
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": user["email"], "password": "strongpassword123"},
    )
    assert response.status_code == 200, response.text


async def create_event(client: AsyncClient, title="Ticketed Community Workshop", associated_space_id=None):
    payload = event_payload(title=title, associated_space_id=associated_space_id)
    response = await client.post(
        "/api/v1/events",
        json=payload,
        headers={"X-Client-Mutation-Id": f"create-{uuid.uuid4()}"},
    )
    assert response.status_code == 201, response.text
    event = response.json()
    published = await client.post(
        f"/api/v1/events/{event['id']}/publish",
        headers={"X-Client-Mutation-Id": f"publish-{uuid.uuid4()}"},
    )
    assert published.status_code == 200, published.text
    return published.json()


async def create_ticket_type(client: AsyncClient, event_id, *, name="General Admission", price_minor=0, quantity=5, max_per_attendee=1):
    response = await client.post(
        f"/api/v1/events/{event_id}/ticket-types",
        json={
            "name": name,
            "description": "Entry ticket",
            "price_minor": price_minor,
            "currency": "INR",
            "quantity_total": quantity,
            "max_per_order": 10,
            "max_per_attendee": max_per_attendee,
            "enabled": True,
        },
        headers={"X-Client-Mutation-Id": f"type-{uuid.uuid4()}"},
    )
    assert response.status_code == 201, response.text
    return response.json()


@pytest.mark.asyncio
async def test_free_ticket_checkout_is_idempotent_private_and_price_snapshotted(client: AsyncClient):
    host = await signup(client, "Ticket Host")
    space = await client.post("/api/v1/spaces", json={"title": "Private Ticket Planning"})
    assert space.status_code == 201
    event = await create_event(client, associated_space_id=space.json()["id"])
    ticket_type = await create_ticket_type(client, event["id"])

    await client.post("/api/v1/auth/logout")
    attendee = await signup(client, "Ticket Attendee")
    body = {"items": [{"ticket_type_id": ticket_type["id"], "quantity": 1}]}
    mutation_id = "free-ticket-checkout"
    issued = await client.post(
        f"/api/v1/events/{event['id']}/orders",
        json=body,
        headers={"X-Client-Mutation-Id": mutation_id},
    )
    assert issued.status_code == 201, issued.text
    assert issued.json()["status"] == "completed"
    assert issued.json()["total_minor"] == 0
    assert issued.json()["payment_status"] is None
    assert len(issued.json()["tickets"]) == 1
    credential = issued.json()["tickets"][0]["credential"]
    assert credential.startswith("mzt1_")
    assert issued.text.count(credential) == 1

    replay = await client.post(
        f"/api/v1/events/{event['id']}/orders",
        json=body,
        headers={"X-Client-Mutation-Id": mutation_id},
    )
    assert replay.status_code == 201
    assert replay.json()["id"] == issued.json()["id"]

    different_key_duplicate = await client.post(
        f"/api/v1/events/{event['id']}/orders",
        json=body,
        headers={"X-Client-Mutation-Id": "free-ticket-checkout-new-key"},
    )
    assert different_key_duplicate.status_code == 409
    assert "per-attendee" in different_key_duplicate.json()["error"]["message"]

    own_tickets = await client.get("/api/v1/events/my-tickets")
    assert own_tickets.status_code == 200
    assert own_tickets.json()["total"] == 1
    ticket = own_tickets.json()["items"][0]
    assert ticket["credential"] == credential
    assert ticket["ticket_type_name"] == "General Admission"
    assert (await client.get(f"/api/v1/events/{event['id']}/registration")).json() is None

    await login(client, host)
    updated = await client.patch(
        f"/api/v1/events/{event['id']}/ticket-types/{ticket_type['id']}",
        json={"name": "New Name", "price_minor": 2500},
        headers={"X-Client-Mutation-Id": "type-price-update-after-order"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["available_quantity"] == 4
    assert updated.json()["price_minor"] == 2500

    await login(client, attendee)
    own_order = await client.get(f"/api/v1/orders/{issued.json()['id']}")
    assert own_order.status_code == 200
    assert own_order.json()["items"][0]["ticket_name"] == "General Admission"
    assert own_order.json()["items"][0]["unit_price_minor"] == 0
    own_ticket = await client.get(f"/api/v1/tickets/{ticket['id']}")
    assert own_ticket.status_code == 200
    assert own_ticket.json()["ticket_type_name"] == "General Admission"

    other = await signup(client, "Other Attendee")
    hidden_order = await client.get(f"/api/v1/orders/{issued.json()['id']}")
    hidden_ticket = await client.get(f"/api/v1/tickets/{ticket['id']}")
    assert hidden_order.status_code == 404
    assert hidden_ticket.status_code == 404
    assert other["id"] != attendee["id"]
    private_space = await client.get(f"/api/v1/spaces/{space.json()['id']}")
    assert private_space.status_code in {403, 404}


@pytest.mark.asyncio
async def test_paid_checkout_fails_closed_and_ignores_client_price(client: AsyncClient):
    host = await signup(client, "Paid Event Host")
    event = await create_event(client, title="Paid Tickets Workshop")
    ticket_type = await create_ticket_type(client, event["id"], name="Supporter", price_minor=1299, quantity=3)
    await client.post("/api/v1/auth/logout")
    await signup(client, "Paid Event Attendee")

    item = {"ticket_type_id": ticket_type["id"], "quantity": 1}
    forged = await client.post(
        f"/api/v1/events/{event['id']}/orders",
        json={"items": [{**item, "price_minor": 0}]},
        headers={"X-Client-Mutation-Id": "client-price-forgery"},
    )
    assert forged.status_code == 422

    unavailable = await client.post(
        f"/api/v1/events/{event['id']}/orders",
        json={"items": [item]},
        headers={"X-Client-Mutation-Id": "paid-ticket-checkout"},
    )
    assert unavailable.status_code == 503
    assert "no order or inventory reservation" in unavailable.json()["error"]["message"].lower()
    assert (await client.get(f"/api/v1/events/{event['id']}/ticket-types/manage")).status_code == 404

    await login(client, host)
    managed = await client.get(f"/api/v1/events/{event['id']}/ticket-types/manage")
    assert managed.status_code == 200
    assert managed.json()["items"][0]["available_quantity"] == 3


@pytest.mark.asyncio
async def test_organizer_validation_is_one_time_and_rejects_wrong_event(client: AsyncClient):
    host = await signup(client, "Validation Host")
    event_a = await create_event(client, title="First Entry Event")
    event_b = await create_event(client, title="Second Entry Event")
    ticket_type = await create_ticket_type(client, event_a["id"], quantity=2, max_per_attendee=2)
    await client.post("/api/v1/auth/logout")
    await signup(client, "Door Attendee")
    order = await client.post(
        f"/api/v1/events/{event_a['id']}/orders",
        json={"items": [{"ticket_type_id": ticket_type["id"], "quantity": 1}]},
        headers={"X-Client-Mutation-Id": "validation-ticket-order"},
    )
    assert order.status_code == 201, order.text
    ticket = order.json()["tickets"][0]
    await login(client, host)

    first, concurrent = await asyncio.gather(
        client.post(
            f"/api/v1/events/{event_a['id']}/tickets/validate",
            json={"credential": ticket["credential"]},
            headers={"X-Client-Mutation-Id": "scan-attempt-one"},
        ),
        client.post(
            f"/api/v1/events/{event_a['id']}/tickets/validate",
            json={"credential": ticket["credential"]},
            headers={"X-Client-Mutation-Id": "scan-attempt-two"},
        ),
    )
    assert first.status_code == 200, first.text
    assert concurrent.status_code == 200, concurrent.text
    outcomes = {first.json()["outcome"], concurrent.json()["outcome"]}
    assert outcomes == {"accepted", "already_used"}

    wrong_event = await client.post(
        f"/api/v1/events/{event_b['id']}/tickets/validate",
        json={"credential": ticket["credential"]},
        headers={"X-Client-Mutation-Id": "scan-wrong-event"},
    )
    assert wrong_event.status_code == 200
    assert wrong_event.json()["outcome"] == "wrong_event"

    invalid = await client.post(
        f"/api/v1/events/{event_a['id']}/tickets/validate",
        json={"credential": "mzt1_not-a-valid-signed-ticket-credential"},
        headers={"X-Client-Mutation-Id": "scan-invalid-token"},
    )
    assert invalid.status_code == 200
    assert invalid.json()["outcome"] == "invalid_token"


@pytest.mark.asyncio
async def test_revoking_unused_free_ticket_restores_inventory_and_blocks_entry(client: AsyncClient):
    host = await signup(client, "Revocation Host")
    event = await create_event(client, title="Revocable Free Ticket Event")
    ticket_type = await create_ticket_type(client, event["id"], quantity=1)
    await client.post("/api/v1/auth/logout")
    await signup(client, "Revocation Attendee")
    order = await client.post(
        f"/api/v1/events/{event['id']}/orders",
        json={"items": [{"ticket_type_id": ticket_type["id"], "quantity": 1}]},
        headers={"X-Client-Mutation-Id": "revoke-free-ticket-order"},
    )
    assert order.status_code == 201, order.text
    issued = order.json()["tickets"][0]
    await login(client, host)

    revoked = await client.post(
        f"/api/v1/events/{event['id']}/tickets/{issued['id']}/revoke",
        headers={"X-Client-Mutation-Id": "revoke-free-ticket"},
    )
    assert revoked.status_code == 200, revoked.text
    assert revoked.json()["status"] == "revoked"
    types = await client.get(f"/api/v1/events/{event['id']}/ticket-types/manage")
    assert types.json()["items"][0]["available_quantity"] == 1

    validation = await client.post(
        f"/api/v1/events/{event['id']}/tickets/validate",
        json={"credential": issued["credential"]},
        headers={"X-Client-Mutation-Id": "validate-revoked-free-ticket"},
    )
    assert validation.status_code == 200
    assert validation.json()["outcome"] == "revoked"


@pytest.mark.asyncio
async def test_concurrent_free_claims_do_not_oversell_inventory(client: AsyncClient):
    await signup(client, "Inventory Host")
    event = await create_event(client, title="One Seat Inventory Event")
    ticket_type = await create_ticket_type(client, event["id"], quantity=1, max_per_attendee=1)
    await client.post("/api/v1/auth/logout")
    await signup(client, "Inventory Attendee A")
    token_a = client.cookies.get("mosaic_session")
    await signup(client, "Inventory Attendee B")
    token_b = client.cookies.get("mosaic_session")

    transport = ASGITransport(app=app)
    async with (
        AsyncClient(transport=transport, base_url="http://test") as attendee_a,
        AsyncClient(transport=transport, base_url="http://test") as attendee_b,
    ):
        body = {"items": [{"ticket_type_id": ticket_type["id"], "quantity": 1}]}
        response_a, response_b = await asyncio.gather(
            attendee_a.post(
                f"/api/v1/events/{event['id']}/orders",
                json=body,
                headers={"Authorization": f"Bearer {token_a}", "X-Client-Mutation-Id": "inventory-claim-a"},
            ),
            attendee_b.post(
                f"/api/v1/events/{event['id']}/orders",
                json=body,
                headers={"Authorization": f"Bearer {token_b}", "X-Client-Mutation-Id": "inventory-claim-b"},
            ),
        )
    assert sum(response.status_code == 201 for response in (response_a, response_b)) == 1
    assert all(response.status_code in {201, 409} for response in (response_a, response_b))
    public_types = await client.get(f"/api/v1/events/{event['id']}/ticket-types")
    assert public_types.status_code == 200
    assert public_types.json()["items"][0]["available_quantity"] == 0


@pytest.mark.asyncio
async def test_paid_checkout_flow_and_webhooks(client: AsyncClient):
    from apps.api.src.services.payments import StripePaymentProvider, set_payment_provider

    # 1. Create event with paid ticket type
    host = await signup(client, "Paid Ticketing Host")
    space = await client.post("/api/v1/spaces", json={"title": "Paid Event Lounge"})
    event = await create_event(client, title="Premium Masterclass", associated_space_id=space.json()["id"])
    ticket_type = await create_ticket_type(client, event["id"], name="VIP Access", price_minor=4999, quantity=5, max_per_attendee=5)

    await client.post("/api/v1/auth/logout")
    buyer = await signup(client, "VIP Buyer")

    # 2. Configure Stripe provider
    stripe_provider = StripePaymentProvider(api_key="sk_test_mosaic", webhook_secret="whsec_test")
    set_payment_provider(stripe_provider)

    try:
        # 3. Create paid order
        order_res = await client.post(
            f"/api/v1/events/{event['id']}/orders",
            json={"items": [{"ticket_type_id": ticket_type["id"], "quantity": 2}]},
            headers={"X-Client-Mutation-Id": "paid-order-1"},
        )
        assert order_res.status_code == 201
        order_data = order_res.json()
        assert order_data["status"] == "pending_payment"
        assert order_data["payment_status"] == "pending"
        assert order_data["total_minor"] == 9998
        assert order_data["checkout_url"] is not None
        assert "checkout.stripe.com" in order_data["checkout_url"]
        assert len(order_data["tickets"]) == 0

        order_id = order_data["id"]
        public_ref = order_data["public_reference"]

        # Inventory is reserved (5 - 2 = 3)
        tt_res = await client.get(f"/api/v1/events/{event['id']}/ticket-types")
        assert tt_res.json()["items"][0]["available_quantity"] == 3

        # 4. Trigger Webhook for payment confirmation
        import json, hmac, hashlib
        webhook_payload = json.dumps({
            "type": "checkout.session.completed",
            "data": {
                "object": {
                    "id": f"cs_test_mock_{order_id}",
                    "client_reference_id": public_ref,
                    "amount_total": 9998,
                    "currency": "inr",
                    "metadata": {"order_reference": public_ref, "event_id": event["id"]},
                }
            }
        }).encode("utf-8")
        sig = hmac.new(b"whsec_test", webhook_payload, hashlib.sha256).hexdigest()

        wh_res = await client.post(
            "/api/v1/events/payments/webhook",
            content=webhook_payload,
            headers={"stripe-signature": sig, "Content-Type": "application/json"},
        )
        assert wh_res.status_code == 200
        assert wh_res.json()["status"] == "success"

        # 5. Order is now completed, and 2 tickets are issued
        confirmed_order = await client.get(f"/api/v1/orders/{order_id}")
        assert confirmed_order.status_code == 200
        assert confirmed_order.json()["status"] == "completed"
        assert confirmed_order.json()["payment_status"] == "successful"
        assert len(confirmed_order.json()["tickets"]) == 2
        for t in confirmed_order.json()["tickets"]:
            assert t["status"] == "issued"
            assert t["credential"].startswith("mzt1_")

        # 6. Test failed payment webhook restores inventory
        failed_order_res = await client.post(
            f"/api/v1/events/{event['id']}/orders",
            json={"items": [{"ticket_type_id": ticket_type["id"], "quantity": 1}]},
            headers={"X-Client-Mutation-Id": "paid-order-failed"},
        )
        assert failed_order_res.status_code == 201
        failed_order_id = failed_order_res.json()["id"]
        failed_ref = failed_order_res.json()["public_reference"]

        # Inventory is now 2
        tt_res = await client.get(f"/api/v1/events/{event['id']}/ticket-types")
        assert tt_res.json()["items"][0]["available_quantity"] == 2

        # Send payment_intent.payment_failed webhook
        fail_payload = json.dumps({
            "type": "payment_intent.payment_failed",
            "data": {
                "object": {
                    "id": f"cs_failed_{failed_order_id}",
                    "client_reference_id": failed_ref,
                    "amount_total": 4999,
                    "currency": "inr",
                    "metadata": {"order_reference": failed_ref},
                }
            }
        }).encode("utf-8")
        fail_sig = hmac.new(b"whsec_test", fail_payload, hashlib.sha256).hexdigest()

        wh_fail_res = await client.post(
            "/api/v1/events/payments/webhook",
            content=fail_payload,
            headers={"stripe-signature": fail_sig, "Content-Type": "application/json"},
        )
        assert wh_fail_res.status_code == 200
        assert wh_fail_res.json()["status"] == "failed"

        # Order is marked failed and inventory is restored (back to 3)
        failed_check = await client.get(f"/api/v1/orders/{failed_order_id}")
        assert failed_check.json()["status"] == "failed"
        assert failed_check.json()["payment_status"] == "failed"
        tt_res = await client.get(f"/api/v1/events/{event['id']}/ticket-types")
        assert tt_res.json()["items"][0]["available_quantity"] == 3

    finally:
        set_payment_provider(None)
