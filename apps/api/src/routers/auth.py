import hashlib
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.api.src.auth.session import (
    clear_session_cookie,
    generate_session_token,
    get_current_user_and_session,
    get_session_and_user,
    hash_password,
    set_session_cookie,
    verify_password,
)
from apps.api.src.config import get_settings
from apps.api.src.database import get_db
from apps.api.src.models.device import Device
from apps.api.src.models.membership import Membership
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.user import User
from apps.api.src.models.user_token import UserToken
from apps.api.src.services.activity import connection_manager
from apps.api.src.services.email import email_service
from apps.api.src.schemas.auth import (
    DeviceSessionInfo,
    GuestJoinRequest,
    LoginRequest,
    MeResponse,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    RegisterRequest,
    SessionDetailResponse,
    SessionListResponse,
    StatusMessageResponse,
    UserProfile,
    VerifyEmailConfirmRequest,
    VerifyEmailRequest,
)

router = APIRouter(prefix="/auth", tags=["Auth"])
settings = get_settings()


def format_user_profile(user: User) -> UserProfile:
    return UserProfile(
        id=user.id,
        username=getattr(user, "username", None),
        email=user.email,
        display_name=user.display_name,
        avatar_asset_id=user.avatar_asset_id,
        bio=getattr(user, "bio", None),
        skills=getattr(user, "skills", None) or [],
        interests=getattr(user, "interests", None) or [],
        links=getattr(user, "links", None) or [],
        is_private=getattr(user, "is_private", False) or False,
        is_guest=user.is_guest,
        email_verified=user.email_verified,
        status=user.status,
        created_at=user.created_at,
    )


async def link_or_create_device(
    db: AsyncSession,
    user_id: str,
    device_id: Optional[str],
    device_label: Optional[str],
    now: datetime,
) -> Optional[str]:
    if not device_id:
        return None
    stmt = select(Device).where(Device.id == device_id)
    res = await db.execute(stmt)
    device = res.scalars().first()
    if device:
        device.user_id = user_id
        device.last_active_at = now
        device.status = "active"
        device.revoked_at = None
        if device_label:
            device.device_label = device_label
    else:
        device = Device(
            id=device_id,
            user_id=user_id,
            device_label=device_label or "Browser Installation",
            client_type="browser",
            registered_at=now,
            last_active_at=now,
            status="active",
        )
        db.add(device)
    return device_id



@router.post("/register", response_model=MeResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    # Check if email is already taken
    stmt = select(User).where(User.email == payload.email)
    result = await db.execute(stmt)
    existing_user = result.scalars().first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists.",
        )

    # Create User
    new_user = User(
        email=payload.email,
        display_name=payload.display_name,
        hashed_password=hash_password(payload.password),
        is_guest=False,
        status="active",
    )
    db.add(new_user)
    await db.flush()

    # Create DeviceSession and link Device
    session_token = generate_session_token()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=settings.SESSION_MAX_AGE_SECONDS)
    device_id = await link_or_create_device(db, new_user.id, payload.device_id, payload.device_label, now)

    device_session = DeviceSession(
        user_id=new_user.id,
        session_token=session_token,
        device_id=device_id,
        device_label=payload.device_label or "Browser Session",
        user_agent=request.headers.get("user-agent"),
        last_seen_at=now,
        expires_at=expires_at,
    )
    db.add(device_session)
    await db.commit()
    await db.refresh(new_user)
    await db.refresh(device_session)

    set_session_cookie(response, session_token)

    return MeResponse(
        user=format_user_profile(new_user),
        session=DeviceSessionInfo(
            id=device_session.id,
            token=device_session.session_token,
            device_id=device_session.device_id,
            device_label=device_session.device_label,
            last_seen_at=device_session.last_seen_at,
            expires_at=device_session.expires_at,
        ),
    )


@router.post("/login", response_model=MeResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    stmt = select(User).where(User.email == payload.email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user or not user.hashed_password or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    # Create new DeviceSession and link Device
    session_token = generate_session_token()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=settings.SESSION_MAX_AGE_SECONDS)
    device_id = await link_or_create_device(db, user.id, payload.device_id, payload.device_label, now)

    device_session = DeviceSession(
        user_id=user.id,
        session_token=session_token,
        device_id=device_id,
        device_label=payload.device_label or "Browser Session",
        user_agent=request.headers.get("user-agent"),
        last_seen_at=now,
        expires_at=expires_at,
    )
    db.add(device_session)
    await db.commit()
    await db.refresh(device_session)

    set_session_cookie(response, session_token)

    return MeResponse(
        user=format_user_profile(user),
        session=DeviceSessionInfo(
            id=device_session.id,
            token=device_session.session_token,
            device_id=device_session.device_id,
            device_label=device_session.device_label,
            last_seen_at=device_session.last_seen_at,
            expires_at=device_session.expires_at,
        ),
    )


@router.post("/guest", response_model=MeResponse, status_code=status.HTTP_201_CREATED)
async def guest_session(
    payload: GuestJoinRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    new_user = User(
        email=None,
        display_name=payload.display_name,
        hashed_password=None,
        avatar_asset_id=payload.avatar_asset_id,
        is_guest=True,
        email_verified=False,
        status="active",
    )
    db.add(new_user)
    await db.flush()

    session_token = generate_session_token()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=settings.SESSION_MAX_AGE_SECONDS)
    device_id = await link_or_create_device(db, new_user.id, payload.device_id, payload.device_label, now)

    device_session = DeviceSession(
        user_id=new_user.id,
        session_token=session_token,
        device_id=device_id,
        device_label=payload.device_label or "Guest Session",
        user_agent=request.headers.get("user-agent"),
        last_seen_at=now,
        expires_at=expires_at,
    )
    db.add(device_session)
    await db.commit()
    await db.refresh(new_user)
    await db.refresh(device_session)

    set_session_cookie(response, session_token)

    return MeResponse(
        user=format_user_profile(new_user),
        session=DeviceSessionInfo(
            id=device_session.id,
            token=device_session.session_token,
            device_id=device_session.device_id,
            device_label=device_session.device_label,
            last_seen_at=device_session.last_seen_at,
            expires_at=device_session.expires_at,
        ),
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    response: Response,
    db: AsyncSession = Depends(get_db),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
) -> None:
    device_session, _ = current
    device_session.revoked_at = datetime.now(timezone.utc)
    await db.commit()
    clear_session_cookie(response)


@router.get("/me", response_model=MeResponse)
async def get_me(
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
) -> MeResponse:
    device_session, user = current
    return MeResponse(
        user=format_user_profile(user),
        session=DeviceSessionInfo(
            id=device_session.id,
            token=device_session.session_token,
            device_id=device_session.device_id,
            device_label=device_session.device_label,
            last_seen_at=device_session.last_seen_at,
            expires_at=device_session.expires_at,
        ),
    )


@router.get("/sessions", response_model=SessionListResponse)
async def list_sessions(
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> SessionListResponse:
    """
    Lists active sessions for the current authenticated user.
    """
    curr_session, user = current
    now = datetime.now(timezone.utc)
    stmt = (
        select(DeviceSession)
        .where(
            DeviceSession.user_id == user.id,
            DeviceSession.revoked_at.is_(None),
            DeviceSession.expires_at > now,
        )
        .order_by(DeviceSession.last_seen_at.desc())
    )
    res = await db.execute(stmt)
    active_sessions = res.scalars().all()

    session_details = [
        SessionDetailResponse(
            id=s.id,
            device_id=s.device_id,
            device_label=s.device_label,
            user_agent=s.user_agent,
            last_seen_at=s.last_seen_at,
            expires_at=s.expires_at,
            is_current=(s.id == curr_session.id),
        )
        for s in active_sessions
    ]
    return SessionListResponse(
        sessions=session_details,
        total_count=len(session_details),
    )


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_session(
    session_id: str,
    response: Response,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> None:
    """
    Revokes a specific session belonging to the user.
    If revoking the current session, also clears session cookies.
    """
    curr_session, user = current
    stmt = select(DeviceSession).where(
        DeviceSession.id == session_id,
        DeviceSession.user_id == user.id,
    )
    res = await db.execute(stmt)
    target_session = res.scalars().first()

    if not target_session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")

    target_session.revoked_at = datetime.now(timezone.utc)
    await db.commit()

    if target_session.id == curr_session.id:
        clear_session_cookie(response)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(
    response: Response,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> None:
    """
    Deletes the current user account, revokes all active sessions,
    deactivates all Space memberships, and terminates active WebSocket connections.
    """
    _, user = current
    now = datetime.now(timezone.utc)

    # Idempotent guard: if user is already marked deleted, clear cookie and return
    if user.status == "deleted":
        clear_session_cookie(response)
        return

    # 1. Revoke all active sessions for this user
    s_stmt = select(DeviceSession).where(
        DeviceSession.user_id == user.id,
        DeviceSession.revoked_at.is_(None),
    )
    s_res = await db.execute(s_stmt)
    for s in s_res.scalars().all():
        s.revoked_at = now

    # 2. Deactivate all active memberships for this user
    m_stmt = select(Membership).where(
        Membership.user_id == user.id,
        Membership.removed_at.is_(None),
    )
    m_res = await db.execute(m_stmt)
    for m in m_res.scalars().all():
        m.removed_at = now

    # 3. Redact user identity and mark deleted
    user.status = "deleted"
    user.email = None
    user.hashed_password = None
    user.display_name = "Deleted User"

    # Commit transactional state atomically
    await db.commit()
    clear_session_cookie(response)

    # 4. Terminate active WebSockets and evict from all Space subscriptions
    await connection_manager.disconnect_user(user.id, reason="Account deleted")


@router.post("/password-reset/request", response_model=StatusMessageResponse)
async def request_password_reset(
    payload: PasswordResetRequest,
    db: AsyncSession = Depends(get_db),
) -> StatusMessageResponse:
    stmt = select(User).where(User.email == payload.email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if user and not user.is_guest and user.hashed_password:
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        expires_at = datetime.now(timezone.utc) + timedelta(hours=1)

        user_token = UserToken(
            user_id=user.id,
            token_hash=token_hash,
            token_type="password_reset",
            expires_at=expires_at,
        )
        db.add(user_token)
        await db.commit()

        await email_service.send_password_reset(user.email, raw_token, user.display_name)

    return StatusMessageResponse(
        message="If an account exists with this email, password reset instructions have been sent."
    )


@router.post("/password-reset/confirm", response_model=StatusMessageResponse)
async def confirm_password_reset(
    payload: PasswordResetConfirmRequest,
    db: AsyncSession = Depends(get_db),
) -> StatusMessageResponse:
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    now = datetime.now(timezone.utc)

    stmt = select(UserToken).where(
        UserToken.token_hash == token_hash,
        UserToken.token_type == "password_reset",
        UserToken.used_at.is_(None),
        UserToken.expires_at > now,
    )
    result = await db.execute(stmt)
    user_token = result.scalars().first()

    if not user_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    user = await db.get(User, user_token.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    user.hashed_password = hash_password(payload.new_password)
    user_token.used_at = now
    await db.commit()

    return StatusMessageResponse(
        message="Password has been successfully reset. You can now log in."
    )


@router.post("/verify-email/request", response_model=StatusMessageResponse)
async def request_email_verification(
    payload: VerifyEmailRequest,
    db: AsyncSession = Depends(get_db),
    current: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
) -> StatusMessageResponse:
    target_email = payload.email
    user = None

    if current:
        _, current_user = current
        user = current_user
        if not target_email:
            target_email = user.email

    if not target_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email address is required.",
        )

    if not user:
        stmt = select(User).where(User.email == target_email)
        result = await db.execute(stmt)
        user = result.scalars().first()

    if user and user.email:
        if user.email_verified:
            return StatusMessageResponse(message="Email address is already verified.")

        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        expires_at = datetime.now(timezone.utc) + timedelta(hours=24)

        user_token = UserToken(
            user_id=user.id,
            token_hash=token_hash,
            token_type="email_verification",
            expires_at=expires_at,
        )
        db.add(user_token)
        await db.commit()

        await email_service.send_verification(user.email, raw_token, user.display_name)

    return StatusMessageResponse(
        message="Verification email sent if the account exists and is unverified."
    )


@router.post("/verify-email/confirm", response_model=StatusMessageResponse)
async def confirm_email_verification(
    payload: VerifyEmailConfirmRequest,
    db: AsyncSession = Depends(get_db),
) -> StatusMessageResponse:
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    now = datetime.now(timezone.utc)

    stmt = select(UserToken).where(
        UserToken.token_hash == token_hash,
        UserToken.token_type == "email_verification",
        UserToken.used_at.is_(None),
        UserToken.expires_at > now,
    )
    result = await db.execute(stmt)
    user_token = result.scalars().first()

    if not user_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired email verification token.",
        )

    user = await db.get(User, user_token.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    user.email_verified = True
    user_token.used_at = now
    await db.commit()

    return StatusMessageResponse(message="Email address successfully verified.")
