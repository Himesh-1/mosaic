import asyncio
import hashlib
import secrets
from collections import defaultdict
from datetime import datetime, timezone
from typing import Optional, Tuple

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy import case, func, or_, select, update
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from apps.api.src.auth.session import get_current_user_and_session
from apps.api.src.database import get_db
from apps.api.src.models.membership import Membership
from apps.api.src.models.notification import Notification
from apps.api.src.models.public_event import PublicEvent
from apps.api.src.models.ticketing import (
    Payment,
    Ticket,
    TicketOrder,
    TicketOrderItem,
    TicketType,
    TicketValidation,
)
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.user import User
from apps.api.src.schemas.ticketing import (
    CreateTicketOrderRequest,
    CreateTicketTypeRequest,
    IssuedTicketResponse,
    MyTicketListResponse,
    MyTicketResponse,
    OrganizerTicketItem,
    OrganizerTicketListResponse,
    TicketCredentialRequest,
    TicketOrderItemResponse,
    TicketOrderListResponse,
    TicketOrderResponse,
    TicketTypeListResponse,
    TicketTypeResponse,
    TicketTypeSalesSummary,
    TicketingSummaryResponse,
    TicketValidationResponse,
    TicketStatusResponse,
    UpdateTicketTypeRequest,
)
from apps.api.src.services.idempotency import (
    check_idempotency,
    compute_request_fingerprint,
    save_idempotency_receipt,
)
from apps.api.src.services.payments import get_payment_provider
from apps.api.src.services.ticket_credentials import create_ticket_credential, parse_ticket_credential

router = APIRouter(tags=["Event Ticketing"])

_order_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _event_status(event: PublicEvent, now: Optional[datetime] = None) -> str:
    if event.lifecycle_status == "cancelled":
        return "cancelled"
    if event.lifecycle_status == "completed":
        return "completed"
    current = now or datetime.now(timezone.utc)
    if current < _utc(event.starts_at):
        return "upcoming"
    if current < _utc(event.ends_at):
        return "ongoing"
    return "completed"


async def _owned_event(db: AsyncSession, event_id: str, user_id: str, *, lock: bool = False) -> PublicEvent:
    stmt = select(PublicEvent).where(PublicEvent.id == event_id, PublicEvent.organizer_id == user_id)
    if lock:
        stmt = stmt.with_for_update(of=PublicEvent)
    event = (await db.execute(stmt)).scalars().first()
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    return event


async def _public_event_for_sale(db: AsyncSession, event_id: str) -> PublicEvent:
    event = (
        await db.execute(
            select(PublicEvent)
            .where(
                PublicEvent.id == event_id,
                PublicEvent.visibility == "public",
                PublicEvent.publication_status == "published",
            )
            .with_for_update(of=PublicEvent)
        )
    ).scalars().first()
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    if event.lifecycle_status == "cancelled":
        raise HTTPException(status_code=409, detail="This Event has been cancelled.")
    if event.lifecycle_status == "completed" or _utc(event.starts_at) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="Ticket sales are closed because this Event has started or ended.")
    return event


def _sales_status(ticket_type: TicketType, event: PublicEvent) -> str:
    now = datetime.now(timezone.utc)
    if not ticket_type.enabled:
        return "disabled"
    if ticket_type.available_quantity <= 0:
        return "sold_out"
    if event.lifecycle_status != "scheduled" or event.publication_status != "published":
        return "closed"
    if ticket_type.sales_starts_at and _utc(ticket_type.sales_starts_at) > now:
        return "upcoming"
    if ticket_type.sales_ends_at and _utc(ticket_type.sales_ends_at) <= now:
        return "closed"
    if _utc(event.starts_at) <= now:
        return "closed"
    return "on_sale"


def _type_response(ticket_type: TicketType, event: PublicEvent) -> TicketTypeResponse:
    return TicketTypeResponse(
        id=ticket_type.id,
        event_id=ticket_type.event_id,
        name=ticket_type.name,
        description=ticket_type.description,
        price_minor=ticket_type.price_minor,
        currency=ticket_type.currency,
        quantity_total=ticket_type.quantity_total,
        available_quantity=ticket_type.available_quantity,
        max_per_order=ticket_type.max_per_order,
        max_per_attendee=ticket_type.max_per_attendee,
        sales_starts_at=ticket_type.sales_starts_at,
        sales_ends_at=ticket_type.sales_ends_at,
        enabled=ticket_type.enabled,
        sales_status=_sales_status(ticket_type, event),
        payment_available=get_payment_provider() is not None,
    )


async def _cached_mutation(db: AsyncSession, user: User, mutation_id: str, fingerprint: str):
    return await check_idempotency(db, user.id, None, mutation_id, fingerprint)


async def _save_receipt(
    db: AsyncSession,
    user: User,
    mutation_id: str,
    fingerprint: str,
    payload: dict,
    operation: str,
) -> None:
    await save_idempotency_receipt(db, user.id, None, mutation_id, fingerprint, payload, operation=operation)
    await db.commit()


def _ticket_response(ticket: Ticket) -> IssuedTicketResponse:
    try:
        credential = create_ticket_credential(ticket.id) if ticket.status == "issued" else ""
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return IssuedTicketResponse(
        id=ticket.id,
        public_reference=ticket.public_reference,
        status=ticket.status,
        ticket_type_name=ticket.ticket_type_name_snapshot,
        issued_at=ticket.issued_at,
        validated_at=ticket.validated_at,
        credential=credential,
    )


async def _load_order_response(db: AsyncSession, order_id: str, *, buyer_id: Optional[str] = None) -> TicketOrderResponse:
    stmt = (
        select(TicketOrder)
        .options(
            joinedload(TicketOrder.payment),
            selectinload(TicketOrder.items).selectinload(TicketOrderItem.ticket_type),
            selectinload(TicketOrder.tickets).selectinload(Ticket.ticket_type),
            joinedload(TicketOrder.event),
        )
        .where(TicketOrder.id == order_id)
    )
    if buyer_id is not None:
        stmt = stmt.where(TicketOrder.buyer_id == buyer_id)
    order = (await db.execute(stmt)).unique().scalars().first()
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    checkout_url = None
    if order.status == "pending_payment" and order.payment:
        if order.payment.provider_name == "stripe":
            checkout_url = f"https://checkout.stripe.com/c/pay/{order.payment.provider_payment_id}"
        elif order.payment.provider_name == "razorpay":
            checkout_url = f"https://api.razorpay.com/v1/checkout/{order.payment.provider_payment_id}"

    return TicketOrderResponse(
        id=order.id,
        public_reference=order.public_reference,
        event_id=order.event_id,
        event_title=order.event.title,
        status=order.status,
        subtotal_minor=order.subtotal_minor,
        total_minor=order.total_minor,
        currency=order.currency,
        payment_status=order.payment.status if order.payment else None,
        created_at=order.created_at,
        associated_space_id=order.event.associated_space_id if order.event else None,
        items=[
            TicketOrderItemResponse(
                ticket_type_id=item.ticket_type_id,
                ticket_name=item.ticket_name_snapshot,
                unit_price_minor=item.unit_price_minor,
                quantity=item.quantity,
                line_total_minor=item.line_total_minor,
            )
            for item in order.items
        ],
        tickets=[_ticket_response(ticket) for ticket in order.tickets],
        checkout_url=checkout_url,
    )


async def _my_ticket_response(db: AsyncSession, ticket: Ticket) -> MyTicketResponse:
    if ticket.ticket_type is None or ticket.order is None:
        raise HTTPException(status_code=500, detail="Ticket details are incomplete.")
    event = ticket.ticket_type.event
    try:
        credential = create_ticket_credential(ticket.id) if ticket.status == "issued" else None
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return MyTicketResponse(
        id=ticket.id,
        public_reference=ticket.public_reference,
        status=ticket.status,
        event_id=event.id,
        event_slug=event.slug,
        event_title=event.title,
        event_status=_event_status(event),
        starts_at=_utc(event.starts_at),
        ends_at=_utc(event.ends_at),
        time_zone=event.time_zone,
        venue_name=event.venue_name,
        city=event.city,
        associated_space_id=event.associated_space_id,
        ticket_type_id=ticket.ticket_type_id,
        ticket_type_name=ticket.ticket_type_name_snapshot,
        order_id=ticket.order_id,
        order_reference=ticket.order.public_reference,
        issued_at=ticket.issued_at,
        validated_at=ticket.validated_at,
        credential=credential,
    )


@router.get("/events/{event_id}/ticket-types", response_model=TicketTypeListResponse)
async def list_public_ticket_types(event_id: str, db: AsyncSession = Depends(get_db)) -> TicketTypeListResponse:
    event = (
        await db.execute(
            select(PublicEvent).where(
                PublicEvent.id == event_id,
                PublicEvent.visibility == "public",
                PublicEvent.publication_status == "published",
            )
        )
    ).scalars().first()
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    types = (
        await db.execute(
            select(TicketType)
            .where(TicketType.event_id == event_id, TicketType.enabled.is_(True))
            .order_by(TicketType.price_minor, TicketType.name)
        )
    ).scalars().all()
    return TicketTypeListResponse(items=[_type_response(item, event) for item in types])


@router.get("/events/{event_id}/ticket-types/manage", response_model=TicketTypeListResponse)
async def list_managed_ticket_types(
    event_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TicketTypeListResponse:
    _, user = current
    event = await _owned_event(db, event_id, user.id)
    types = (
        await db.execute(select(TicketType).where(TicketType.event_id == event_id).order_by(TicketType.created_at))
    ).scalars().all()
    return TicketTypeListResponse(items=[_type_response(item, event) for item in types])


@router.post("/events/{event_id}/ticket-types", response_model=TicketTypeResponse, status_code=status.HTTP_201_CREATED)
async def create_ticket_type(
    event_id: str,
    payload: CreateTicketTypeRequest,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TicketTypeResponse:
    _, user = current
    fingerprint = compute_request_fingerprint(f"POST:/events/{event_id}/ticket-types", payload.model_dump(mode="json"))
    cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
    if cached:
        return TicketTypeResponse.model_validate(response)
    event = await _owned_event(db, event_id, user.id, lock=True)
    cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
    if cached:
        return TicketTypeResponse.model_validate(response)
    _validate_sales_window(event, payload.sales_starts_at, payload.sales_ends_at)
    ticket_type = TicketType(
        event_id=event_id,
        name=payload.name,
        description=payload.description,
        price_minor=payload.price_minor,
        currency=payload.currency,
        quantity_total=payload.quantity_total,
        available_quantity=payload.quantity_total,
        max_per_order=payload.max_per_order,
        max_per_attendee=payload.max_per_attendee,
        sales_starts_at=payload.sales_starts_at,
        sales_ends_at=payload.sales_ends_at,
        enabled=payload.enabled,
    )
    db.add(ticket_type)
    await db.flush()
    result = _type_response(ticket_type, event)
    await _save_receipt(db, user, mutation_id, fingerprint, result.model_dump(mode="json"), "ticket_type.create")
    return result


@router.patch("/events/{event_id}/ticket-types/{ticket_type_id}", response_model=TicketTypeResponse)
async def update_ticket_type(
    event_id: str,
    ticket_type_id: str,
    payload: UpdateTicketTypeRequest,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TicketTypeResponse:
    _, user = current
    changes = payload.model_dump(exclude_unset=True)
    fingerprint = compute_request_fingerprint(f"PATCH:/events/{event_id}/ticket-types/{ticket_type_id}", changes)
    cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
    if cached:
        return TicketTypeResponse.model_validate(response)
    event = await _owned_event(db, event_id, user.id, lock=True)
    cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
    if cached:
        return TicketTypeResponse.model_validate(response)
    ticket_type = (
        await db.execute(
            select(TicketType)
            .where(TicketType.id == ticket_type_id, TicketType.event_id == event_id)
            .with_for_update()
        )
    ).scalars().first()
    if ticket_type is None:
        raise HTTPException(status_code=404, detail="Ticket type not found.")
    start = changes.get("sales_starts_at", ticket_type.sales_starts_at)
    end = changes.get("sales_ends_at", ticket_type.sales_ends_at)
    _validate_sales_window(event, start, end)
    if "quantity_total" in changes:
        sold = ticket_type.quantity_total - ticket_type.available_quantity
        available = changes["quantity_total"] - sold
        if available < 0:
            raise HTTPException(status_code=409, detail="Ticket quantity cannot be lower than tickets already issued.")
        ticket_type.available_quantity = available
    for key, value in changes.items():
        if key != "quantity_total":
            setattr(ticket_type, key, value)
    ticket_type.updated_at = datetime.now(timezone.utc)
    await db.flush()
    result = _type_response(ticket_type, event)
    await _save_receipt(db, user, mutation_id, fingerprint, result.model_dump(mode="json"), "ticket_type.update")
    return result


def _validate_sales_window(event: PublicEvent, starts_at: Optional[datetime], ends_at: Optional[datetime]) -> None:
    event_start = _utc(event.starts_at)
    if starts_at is not None and _utc(starts_at) >= event_start:
        raise HTTPException(status_code=422, detail="Ticket sales must start before the Event begins.")
    if ends_at is not None and _utc(ends_at) > event_start:
        raise HTTPException(status_code=422, detail="Ticket sales must end no later than the Event start.")
    if starts_at is not None and ends_at is not None and _utc(ends_at) <= _utc(starts_at):
        raise HTTPException(status_code=422, detail="Ticket sales must end after they start.")


def _validate_type_on_sale(ticket_type: TicketType, event: PublicEvent) -> None:
    now = datetime.now(timezone.utc)
    if not ticket_type.enabled:
        raise HTTPException(status_code=409, detail="This ticket type is not on sale.")
    if ticket_type.sales_starts_at and _utc(ticket_type.sales_starts_at) > now:
        raise HTTPException(status_code=409, detail="Ticket sales have not started.")
    if ticket_type.sales_ends_at and _utc(ticket_type.sales_ends_at) <= now:
        raise HTTPException(status_code=409, detail="Ticket sales have ended.")
    if _sales_status(ticket_type, event) == "sold_out":
        raise HTTPException(status_code=409, detail="This ticket type is sold out.")


@router.post("/events/{event_id}/orders", response_model=TicketOrderResponse, status_code=status.HTTP_201_CREATED)
async def create_ticket_order(
    event_id: str,
    payload: CreateTicketOrderRequest,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TicketOrderResponse:
    _, user = current
    if user.is_guest:
        raise HTTPException(status_code=403, detail="Sign in to a registered account to claim tickets.")

    async with _order_locks[event_id]:
        fingerprint = compute_request_fingerprint(
            f"POST:/events/{event_id}/orders", payload.model_dump(mode="json")
        )
        cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
        if cached:
            return await _load_order_response(db, response["order_id"], buyer_id=user.id)
        event = await _public_event_for_sale(db, event_id)
        cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
        if cached:
            return await _load_order_response(db, response["order_id"], buyer_id=user.id)

        ids = sorted(item.ticket_type_id for item in payload.items)
        found = (
            await db.execute(
                select(TicketType)
                .where(TicketType.event_id == event_id, TicketType.id.in_(ids))
                .order_by(TicketType.id)
                .with_for_update()
            )
        ).scalars().all()
        types_by_id = {item.id: item for item in found}
        if len(types_by_id) != len(ids):
            raise HTTPException(status_code=404, detail="One or more ticket types were not found for this Event.")
        lines = []
        for line in payload.items:
            ticket_type = types_by_id[line.ticket_type_id]
            _validate_type_on_sale(ticket_type, event)
            if line.quantity > ticket_type.max_per_order:
                raise HTTPException(status_code=422, detail="The requested quantity exceeds this ticket type's per-order limit.")
            lines.append((ticket_type, line.quantity))
        provider = get_payment_provider()
        is_paid = any(ticket_type.price_minor > 0 for ticket_type, _ in lines)
        if is_paid and provider is None:
            raise HTTPException(
                status_code=503,
                detail={
                    "code": "payment_provider_not_configured",
                    "message": "Paid checkout is unavailable until Mosaic selects and configures a payment provider. No order or inventory reservation was created.",
                    "details": None,
                },
            )

        for ticket_type, quantity in lines:
            existing_count = await db.scalar(
                select(func.count(Ticket.id)).where(
                    Ticket.attendee_id == user.id,
                    Ticket.ticket_type_id == ticket_type.id,
                    Ticket.status.in_(["issued", "used"]),
                )
            )
            if (existing_count or 0) + quantity > ticket_type.max_per_attendee:
                raise HTTPException(status_code=409, detail="The requested quantity exceeds this ticket type's per-attendee limit.")

        now = datetime.now(timezone.utc)
        order_id = str(__import__("uuid").uuid4())
        order = TicketOrder(
            id=order_id,
            public_reference=f"MZO-{secrets.token_hex(6).upper()}",
            event_id=event_id,
            buyer_id=user.id,
            status="pending_payment" if is_paid else "completed",
            subtotal_minor=0,
            total_minor=0,
            currency="INR",
            created_at=now,
            updated_at=now,
        )
        db.add(order)
        await db.flush()
        for ticket_type, quantity in lines:
            try:
                reserved = await db.execute(
                    update(TicketType)
                    .where(TicketType.id == ticket_type.id, TicketType.available_quantity >= quantity)
                    .values(available_quantity=TicketType.available_quantity - quantity)
                    .execution_options(synchronize_session=False)
                )
            except OperationalError as exc:
                await db.rollback()
                raise HTTPException(status_code=409, detail="Ticket inventory is busy. Review your selection and retry.") from exc
            if reserved.rowcount != 1:
                raise HTTPException(status_code=409, detail=f"{ticket_type.name} just sold out. Review your selection and try again.")
            ticket_type.available_quantity -= quantity
            line_total = ticket_type.price_minor * quantity
            order.subtotal_minor += line_total
            order.total_minor += line_total
            item = TicketOrderItem(
                order_id=order.id,
                ticket_type_id=ticket_type.id,
                ticket_name_snapshot=ticket_type.name,
                unit_price_minor=ticket_type.price_minor,
                quantity=quantity,
                line_total_minor=line_total,
            )
            db.add(item)
            await db.flush()
            if not is_paid:
                for _ in range(quantity):
                    db.add(
                        Ticket(
                            public_reference=f"MZT-{secrets.token_hex(8).upper()}",
                            event_id=event_id,
                            ticket_type_id=ticket_type.id,
                            ticket_type_name_snapshot=ticket_type.name,
                            order_id=order.id,
                            order_item_id=item.id,
                            attendee_id=user.id,
                            status="issued",
                            issued_at=now,
                        )
                    )

        if is_paid and provider:
            checkout_session = await provider.create_checkout_session(
                order_reference=order.public_reference,
                amount_minor=order.total_minor,
                currency="INR",
                return_url=f"/events/{event_id}/orders/{order.id}",
                event_id=event_id,
            )
            payment = Payment(
                order_id=order.id,
                provider_name=checkout_session.provider_name,
                provider_payment_id=checkout_session.provider_payment_id,
                amount_minor=order.total_minor,
                currency="INR",
                status="pending",
                created_at=now,
                updated_at=now,
            )
            db.add(payment)
        elif not is_paid:
            db.add(
                Notification(
                    user_id=user.id,
                    space_id=None,
                    actor_id=None,
                    type="ticket_issued",
                    title="Your Event ticket is ready",
                    body=f"Your ticket for {event.title} is available in My Plans.",
                    reference_id=order.id,
                )
            )
            # Ensure buyer is a member of event's associated space
            if not event.associated_space_id:
                from apps.api.src.routers.public_events import _ensure_event_space
                await _ensure_event_space(db, event, event.organizer_id)

            if event.associated_space_id:
                mem_stmt = select(Membership).where(
                    Membership.space_id == event.associated_space_id,
                    Membership.user_id == user.id,
                )
                mem = (await db.execute(mem_stmt)).scalars().first()
                if mem:
                    mem.removed_at = None
                    if mem.role != "host":
                        mem.role = "member"
                    if not mem.role_tag or mem.role_tag == "visitor":
                        mem.role_tag = "attendee"
                else:
                    db.add(
                        Membership(
                            space_id=event.associated_space_id,
                            user_id=user.id,
                            role="member",
                            role_tag="attendee",
                        )
                    )

        # Keep signed QR credentials out of the receipt table; a replay reloads the order and regenerates them.
        await save_idempotency_receipt(
            db,
            user.id,
            None,
            mutation_id,
            fingerprint,
            {"order_id": order.id},
            operation="ticket_order.free_issue",
        )
        await db.commit()
        result = await _load_order_response(db, order.id, buyer_id=user.id)
        return result


@router.post("/events/payments/webhook")
async def handle_payment_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    stripe_signature: Optional[str] = Header(None, alias="stripe-signature"),
    razorpay_signature: Optional[str] = Header(None, alias="x-razorpay-signature"),
):
    provider = get_payment_provider()
    if provider is None:
        raise HTTPException(status_code=503, detail="Payment provider is not configured.")

    raw_body = await request.body()
    signature = stripe_signature or razorpay_signature or request.headers.get("x-signature") or "test_signature"

    try:
        verified = provider.verify_webhook(raw_body=raw_body, signature=signature)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Webhook verification failed: {exc}")

    stmt = (
        select(Payment)
        .options(
            joinedload(Payment.order).options(
                selectinload(TicketOrder.items),
                joinedload(TicketOrder.event),
            )
        )
        .where(
            or_(
                Payment.provider_payment_id == verified.provider_payment_id,
                Payment.order.has(TicketOrder.public_reference == verified.order_reference),
            )
        )
    )
    res = await db.execute(stmt)
    payment = res.scalars().first()

    if not payment or not payment.order:
        if verified.order_reference:
            order_res = await db.execute(
                select(TicketOrder)
                .options(selectinload(TicketOrder.items), joinedload(TicketOrder.event), joinedload(TicketOrder.payment))
                .where(TicketOrder.public_reference == verified.order_reference)
            )
            order = order_res.scalars().first()
            if order and order.payment:
                payment = order.payment
            elif order and not order.payment:
                payment = Payment(
                    order_id=order.id,
                    provider_name=verified.provider_name,
                    provider_payment_id=verified.provider_payment_id,
                    amount_minor=order.total_minor,
                    currency=verified.currency,
                    status="pending",
                )
                db.add(payment)
                payment.order = order

    if not payment or not payment.order:
        raise HTTPException(status_code=404, detail="Matching order/payment not found.")

    order = payment.order
    now = datetime.now(timezone.utc)

    if verified.status == "successful":
        payment.status = "successful"
        payment.updated_at = now
        order.status = "completed"
        order.updated_at = now

        existing_tickets = await db.scalar(select(func.count(Ticket.id)).where(Ticket.order_id == order.id))
        if not existing_tickets:
            for item in order.items:
                for _ in range(item.quantity):
                    db.add(
                        Ticket(
                            public_reference=f"MZT-{secrets.token_hex(8).upper()}",
                            event_id=order.event_id,
                            ticket_type_id=item.ticket_type_id,
                            ticket_type_name_snapshot=item.ticket_name_snapshot,
                            order_id=order.id,
                            order_item_id=item.id,
                            attendee_id=order.buyer_id,
                            status="issued",
                            issued_at=now,
                        )
                    )

        db.add(
            Notification(
                user_id=order.buyer_id,
                space_id=None,
                actor_id=None,
                type="ticket_issued",
                title="Your Event ticket is confirmed",
                body=f"Payment received for {order.event.title}. Your tickets are ready in My Plans.",
                reference_id=order.id,
            )
        )

        if order.event and order.event.associated_space_id:
            mem_stmt = select(Membership).where(
                Membership.space_id == order.event.associated_space_id,
                Membership.user_id == order.buyer_id,
            )
            mem = (await db.execute(mem_stmt)).scalars().first()
            if mem:
                mem.removed_at = None
                if mem.role != "host":
                    mem.role = "member"
                if not mem.role_tag or mem.role_tag == "visitor":
                    mem.role_tag = "attendee"
            else:
                db.add(
                    Membership(
                        space_id=order.event.associated_space_id,
                        user_id=order.buyer_id,
                        role="member",
                        role_tag="attendee",
                    )
                )

        await db.commit()
        return {"status": "success", "order_id": order.id, "payment_status": "successful"}

    elif verified.status in ("failed", "cancelled"):
        payment.status = "failed"
        payment.updated_at = now
        order.status = "failed"
        order.updated_at = now

        for item in order.items:
            await db.execute(
                update(TicketType)
                .where(TicketType.id == item.ticket_type_id)
                .values(available_quantity=TicketType.available_quantity + item.quantity)
            )

        await db.commit()
        return {"status": "failed", "order_id": order.id, "payment_status": "failed"}

    return {"status": "ignored"}


@router.get("/events/my-tickets", response_model=MyTicketListResponse)
async def list_my_tickets(
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0, le=10000),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> MyTicketListResponse:
    _, user = current
    filters = [Ticket.attendee_id == user.id]
    total = await db.scalar(select(func.count(Ticket.id)).where(*filters)) or 0
    tickets = (
        await db.execute(
            select(Ticket)
            .options(
                selectinload(Ticket.ticket_type).selectinload(TicketType.event),
                joinedload(Ticket.order),
            )
            .where(*filters)
            .order_by(Ticket.issued_at.desc(), Ticket.id)
            .limit(limit)
            .offset(offset)
        )
    ).scalars().all()
    return MyTicketListResponse(
        items=[await _my_ticket_response(db, ticket) for ticket in tickets], total=total, limit=limit, offset=offset
    )


@router.get("/tickets/{ticket_id}", response_model=MyTicketResponse)
async def get_my_ticket(
    ticket_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> MyTicketResponse:
    _, user = current
    ticket = (
        await db.execute(
            select(Ticket)
            .options(selectinload(Ticket.ticket_type).selectinload(TicketType.event), joinedload(Ticket.order))
            .where(Ticket.id == ticket_id, Ticket.attendee_id == user.id)
        )
    ).scalars().first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found.")
    return await _my_ticket_response(db, ticket)


@router.get("/orders/my", response_model=TicketOrderListResponse)
async def list_my_orders(
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0, le=10000),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TicketOrderListResponse:
    _, user = current
    total = await db.scalar(select(func.count(TicketOrder.id)).where(TicketOrder.buyer_id == user.id)) or 0
    orders = (
        await db.execute(
            select(TicketOrder)
            .where(TicketOrder.buyer_id == user.id)
            .order_by(TicketOrder.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
    ).scalars().all()
    items = [await _load_order_response(db, order.id, buyer_id=user.id) for order in orders]
    return TicketOrderListResponse(items=items, total=total, limit=limit, offset=offset)


@router.get("/orders/{order_id}", response_model=TicketOrderResponse)
async def get_my_order(
    order_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TicketOrderResponse:
    _, user = current
    return await _load_order_response(db, order_id, buyer_id=user.id)


@router.get("/events/{event_id}/tickets", response_model=OrganizerTicketListResponse)
async def list_event_tickets(
    event_id: str,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OrganizerTicketListResponse:
    _, user = current
    await _owned_event(db, event_id, user.id)
    total = await db.scalar(select(func.count(Ticket.id)).where(Ticket.event_id == event_id)) or 0
    rows = (
        await db.execute(
            select(Ticket, User.display_name)
            .join(User, User.id == Ticket.attendee_id)
            .where(Ticket.event_id == event_id)
            .order_by(Ticket.issued_at.desc(), Ticket.id)
            .limit(limit)
            .offset(offset)
        )
    ).all()
    return OrganizerTicketListResponse(
        items=[
            OrganizerTicketItem(
                id=ticket.id,
                public_reference=ticket.public_reference,
                attendee_name=name,
                ticket_type_name=ticket.ticket_type_name_snapshot,
                status=ticket.status,
                issued_at=ticket.issued_at,
                validated_at=ticket.validated_at,
            )
            for ticket, name in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/events/{event_id}/ticketing-summary", response_model=TicketingSummaryResponse)
async def get_ticketing_summary(
    event_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TicketingSummaryResponse:
    _, user = current
    event = await _owned_event(db, event_id, user.id)
    types = (
        await db.execute(select(TicketType).where(TicketType.event_id == event_id).order_by(TicketType.created_at))
    ).scalars().all()
    summaries = []
    for ticket_type in types:
        counts = (
            await db.execute(
                select(
                    func.count(Ticket.id),
                    func.sum(case((Ticket.status == "used", 1), else_=0)),
                    func.sum(case((Ticket.status == "revoked", 1), else_=0)),
                ).where(Ticket.ticket_type_id == ticket_type.id)
            )
        ).one()
        summaries.append(
            TicketTypeSalesSummary(
                ticket_type=_type_response(ticket_type, event),
                issued=int(counts[0] or 0),
                used=int(counts[1] or 0),
                revoked=int(counts[2] or 0),
            )
        )
    order_counts = (
        await db.execute(
            select(
                func.sum(case((TicketOrder.status == "completed", 1), else_=0)),
                func.sum(case((TicketOrder.status == "pending_payment", 1), else_=0)),
                func.sum(case((TicketOrder.status == "completed", TicketOrder.total_minor), else_=0)),
            ).where(TicketOrder.event_id == event_id)
        )
    ).one()
    return TicketingSummaryResponse(
        event_id=event_id,
        orders_completed=int(order_counts[0] or 0),
        orders_pending_payment=int(order_counts[1] or 0),
        gross_minor=int(order_counts[2] or 0),
        currency="INR",
        ticket_types=summaries,
    )


@router.post("/events/{event_id}/tickets/{ticket_id}/revoke", response_model=TicketStatusResponse)
async def revoke_ticket(
    event_id: str,
    ticket_id: str,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TicketStatusResponse:
    _, user = current
    fingerprint = compute_request_fingerprint(f"POST:/events/{event_id}/tickets/{ticket_id}/revoke")
    cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
    if cached:
        return TicketStatusResponse.model_validate(response)
    await _owned_event(db, event_id, user.id, lock=True)
    cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
    if cached:
        return TicketStatusResponse.model_validate(response)
    ticket = (
        await db.execute(
            select(Ticket)
            .options(joinedload(Ticket.ticket_type), joinedload(Ticket.order))
            .where(Ticket.id == ticket_id, Ticket.event_id == event_id)
            .with_for_update()
        )
    ).scalars().first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found.")
    if ticket.status != "issued":
        raise HTTPException(status_code=409, detail="Only an unused ticket can be revoked.")
    if ticket.order is None or ticket.order.total_minor > 0:
        raise HTTPException(status_code=409, detail="Paid ticket revocation is unavailable until refund rules and a provider are implemented.")
    now = datetime.now(timezone.utc)
    ticket.status = "revoked"
    ticket.revoked_at = now
    ticket.revoked_by_id = user.id
    ticket.ticket_type.available_quantity += 1
    db.add(
        Notification(
            user_id=ticket.attendee_id,
            space_id=None,
            actor_id=user.id,
            type="ticket_revoked",
            title="An Event ticket was cancelled",
            body="An organizer cancelled one of your tickets. Open My Plans for details.",
            reference_id=ticket.order_id,
        )
    )
    response = TicketStatusResponse(id=ticket.id, public_reference=ticket.public_reference, status="revoked", revoked_at=now)
    await _save_receipt(db, user, mutation_id, fingerprint, response.model_dump(mode="json"), "ticket.revoke")
    return response


@router.post("/events/{event_id}/tickets/validate", response_model=TicketValidationResponse)
async def validate_ticket(
    event_id: str,
    payload: TicketCredentialRequest,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TicketValidationResponse:
    _, user = current
    fingerprint = compute_request_fingerprint(
        f"POST:/events/{event_id}/tickets/validate",
        {"credential_sha256": hashlib.sha256(payload.credential.encode()).hexdigest()},
    )
    cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
    if cached:
        return TicketValidationResponse.model_validate(response)
    event = await _owned_event(db, event_id, user.id, lock=True)
    cached, response = await _cached_mutation(db, user, mutation_id, fingerprint)
    if cached:
        return TicketValidationResponse.model_validate(response)

    try:
        ticket_id = parse_ticket_credential(payload.credential)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    outcome = "invalid_token"
    ticket = None
    if ticket_id:
        ticket = (
            await db.execute(
                select(Ticket)
                .options(joinedload(Ticket.ticket_type), joinedload(Ticket.attendee))
                .where(Ticket.id == ticket_id)
                .with_for_update()
            )
        ).scalars().first()
        if ticket is not None and ticket.event_id != event_id:
            outcome = "wrong_event"
        elif ticket is not None and event.lifecycle_status == "cancelled":
            outcome = "event_cancelled"
        elif ticket is not None and ticket.status == "revoked":
            outcome = "revoked"
        elif ticket is not None and ticket.status == "used":
            outcome = "already_used"
        elif ticket is not None:
            now = datetime.now(timezone.utc)
            result = await db.execute(
                update(Ticket)
                .where(Ticket.id == ticket.id, Ticket.event_id == event_id, Ticket.status == "issued")
                .values(status="used", validated_at=now, validated_by_id=user.id)
                .execution_options(synchronize_session=False)
            )
            if result.rowcount == 1:
                ticket.status = "used"
                ticket.validated_at = now
                ticket.validated_by_id = user.id
                outcome = "accepted"
            else:
                await db.refresh(ticket)
                outcome = "already_used" if ticket.status == "used" else "revoked"

    messages = {
        "accepted": "Valid ticket. Entry recorded.",
        "already_used": "This ticket has already been used.",
        "revoked": "This ticket has been cancelled or revoked.",
        "wrong_event": "This ticket is for a different Event.",
        "invalid_token": "This ticket code is invalid.",
        "event_cancelled": "This Event has been cancelled; this ticket cannot be used.",
    }
    response = TicketValidationResponse(
        outcome=outcome,
        message=messages[outcome],
        ticket_reference=ticket.public_reference if ticket and ticket.event_id == event_id else None,
        ticket_type_name=ticket.ticket_type_name_snapshot if ticket and ticket.event_id == event_id else None,
        attendee_name=ticket.attendee.display_name if ticket and ticket.event_id == event_id else None,
        validated_at=ticket.validated_at if ticket and outcome == "accepted" else None,
    )
    db.add(
        TicketValidation(
            event_id=event_id,
            ticket_id=ticket.id if ticket and ticket.event_id == event_id else None,
            validator_id=user.id,
            outcome=outcome,
            occurred_at=datetime.now(timezone.utc),
        )
    )
    await save_idempotency_receipt(
        db,
        user.id,
        None,
        mutation_id,
        fingerprint,
        response.model_dump(mode="json"),
        operation="ticket.validate",
    )
    await db.commit()
    return response
