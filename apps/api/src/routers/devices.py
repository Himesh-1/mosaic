import uuid
from datetime import datetime, timezone
from typing import Tuple, List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.api.src.auth.session import get_current_user_and_session
from apps.api.src.database import get_db
from apps.api.src.models.device import Device
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.user import User
from apps.api.src.schemas.device import (
    DeviceListResponse,
    DeviceResponse,
    RegisterDeviceRequest,
    UpdateDeviceRequest,
)

router = APIRouter(prefix="/devices", tags=["Devices"])


def build_device_response(device: Device) -> DeviceResponse:
    return DeviceResponse(
        id=device.id,
        user_id=device.user_id,
        device_label=device.device_label,
        client_type=device.client_type,
        app_version=device.app_version,
        status=device.status,
        registered_at=device.registered_at,
        last_active_at=device.last_active_at,
        revoked_at=device.revoked_at,
    )


@router.post("", response_model=DeviceResponse, status_code=status.HTTP_200_OK)
async def register_device(
    payload: RegisterDeviceRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> DeviceResponse:
    """
    Registers a client installation device identity or touches an existing registered device.
    Safe to retry and idempotent.
    """
    device_session, user = current
    now = datetime.now(timezone.utc)

    target_device_id = payload.device_id or str(uuid.uuid4())

    stmt = select(Device).where(Device.id == target_device_id)
    res = await db.execute(stmt)
    device = res.scalars().first()

    if device:
        # Update existing device and associate with current user
        device.user_id = user.id
        device.last_active_at = now
        device.status = "active"
        device.revoked_at = None
        if payload.device_label:
            device.device_label = payload.device_label
        if payload.app_version:
            device.app_version = payload.app_version
    else:
        # Create new device record
        device = Device(
            id=target_device_id,
            user_id=user.id,
            device_label=payload.device_label or device_session.device_label or "Browser Installation",
            client_type=payload.client_type or "browser",
            app_version=payload.app_version,
            status="active",
            registered_at=now,
            last_active_at=now,
        )
        db.add(device)

    # Link current session to device
    device_session.device_id = device.id
    await db.commit()
    await db.refresh(device)

    return build_device_response(device)


@router.get("", response_model=DeviceListResponse)
async def list_devices(
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> DeviceListResponse:
    """
    Lists all registered devices belonging to the authenticated user.
    """
    _, user = current
    stmt = (
        select(Device)
        .where(Device.user_id == user.id)
        .order_by(Device.last_active_at.desc())
    )
    res = await db.execute(stmt)
    devices = res.scalars().all()

    return DeviceListResponse(
        devices=[build_device_response(d) for d in devices],
        total_count=len(devices),
    )


@router.patch("/{device_id}", response_model=DeviceResponse)
async def update_device(
    device_id: str,
    payload: UpdateDeviceRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> DeviceResponse:
    """
    Updates device metadata (e.g. user-assigned device label).
    """
    _, user = current
    stmt = select(Device).where(Device.id == device_id, Device.user_id == user.id)
    res = await db.execute(stmt)
    device = res.scalars().first()

    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")

    if payload.device_label is not None:
        device.device_label = payload.device_label

    await db.commit()
    await db.refresh(device)
    return build_device_response(device)


@router.delete("/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_device(
    device_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> None:
    """
    Revokes a registered device and invalidates all active sessions associated with it.
    """
    _, user = current
    stmt = select(Device).where(Device.id == device_id, Device.user_id == user.id)
    res = await db.execute(stmt)
    device = res.scalars().first()

    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")

    now = datetime.now(timezone.utc)
    device.status = "revoked"
    device.revoked_at = now

    # Revoke all sessions associated with this device
    session_stmt = select(DeviceSession).where(
        DeviceSession.device_id == device_id,
        DeviceSession.revoked_at.is_(None),
    )
    s_res = await db.execute(session_stmt)
    sessions = s_res.scalars().all()
    for s in sessions:
        s.revoked_at = now

    await db.commit()
