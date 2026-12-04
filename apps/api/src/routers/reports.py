import uuid
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.session import get_current_user_and_session
from apps.api.src.database import get_db
from apps.api.src.models.user import User
from apps.api.src.models.post import Post, Comment
from apps.api.src.models.space import Space
from apps.api.src.models.report import Report
from apps.api.src.models.session import DeviceSession

router = APIRouter(prefix="/reports", tags=["Content Moderation & Reports"])


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


ALLOWED_TARGET_TYPES = {"post", "comment", "user", "space"}
ALLOWED_REASONS = {"spam", "harassment", "inappropriate", "misleading", "other"}
ALLOWED_RESOLVE_ACTIONS = {"reviewed", "dismissed"}


class CreateReportRequest(BaseModel):
    target_type: str = Field(..., description="Target type: post, comment, user, space")
    target_id: str = Field(..., description="ID of entity being reported")
    reason: str = Field(..., description="Reason: spam, harassment, inappropriate, misleading, other")
    notes: Optional[str] = Field(None, max_length=2000, description="Optional extra details")


class ResolveReportRequest(BaseModel):
    action: str = Field("reviewed", description="Resolution action: reviewed or dismissed")
    notes: Optional[str] = Field(None, max_length=2000, description="Moderator notes")


class ReportResponse(BaseModel):
    id: str
    reporter_id: str
    reporter_display_name: Optional[str] = None
    target_type: str
    target_id: str
    reason: str
    notes: Optional[str] = None
    status: str
    created_at: datetime


@router.post("", response_model=ReportResponse, status_code=status.HTTP_201_CREATED)
async def create_report(
    payload: CreateReportRequest,
    current_auth: tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    """Submit a moderation report for a post, comment, user, or space."""
    _, user = current_auth

    target_type = payload.target_type.strip().lower()
    if target_type not in ALLOWED_TARGET_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "invalid_target_type",
                "message": f"target_type must be one of {sorted(list(ALLOWED_TARGET_TYPES))}",
            },
        )

    reason = payload.reason.strip().lower()
    if reason not in ALLOWED_REASONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "invalid_reason",
                "message": f"reason must be one of {sorted(list(ALLOWED_REASONS))}",
            },
        )

    # Verify target entity existence and prevent reporting self / own content
    target_id = payload.target_id.strip()
    if target_type == "post":
        post = await db.get(Post, target_id)
        if not post:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail={"code": "target_not_found", "message": "Reported post not found."})
        if post.author_id == user.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail={"code": "cannot_report_own_content", "message": "You cannot report your own post."})
    elif target_type == "comment":
        comment = await db.get(Comment, target_id)
        if not comment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail={"code": "target_not_found", "message": "Reported comment not found."})
        if comment.author_id == user.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail={"code": "cannot_report_own_content", "message": "You cannot report your own comment."})
    elif target_type == "user":
        if target_id == user.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail={"code": "cannot_report_self", "message": "You cannot report your own account."})
        target_user = await db.get(User, target_id)
        if not target_user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail={"code": "target_not_found", "message": "Reported user not found."})
    elif target_type == "space":
        space = await db.get(Space, target_id)
        if not space:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail={"code": "target_not_found", "message": "Reported space not found."})
        if space.created_by == user.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail={"code": "cannot_report_own_content", "message": "You cannot report your own space."})

    # Check for existing pending report by this reporter for same target
    existing_stmt = select(Report).where(
        Report.reporter_id == user.id,
        Report.target_type == target_type,
        Report.target_id == target_id,
        Report.status == "pending",
    )
    res = await db.execute(existing_stmt)
    existing = res.scalars().first()
    if existing:
        return ReportResponse(
            id=existing.id,
            reporter_id=existing.reporter_id,
            reporter_display_name=user.display_name,
            target_type=existing.target_type,
            target_id=existing.target_id,
            reason=existing.reason,
            notes=existing.notes,
            status=existing.status,
            created_at=existing.created_at,
        )

    report = Report(
        id=str(uuid.uuid4()),
        reporter_id=user.id,
        target_type=target_type,
        target_id=target_id,
        reason=reason,
        notes=payload.notes.strip() if payload.notes else None,
        status="pending",
        created_at=utc_now(),
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)

    return ReportResponse(
        id=report.id,
        reporter_id=report.reporter_id,
        reporter_display_name=user.display_name,
        target_type=report.target_type,
        target_id=report.target_id,
        reason=report.reason,
        notes=report.notes,
        status=report.status,
        created_at=report.created_at,
    )


@router.get("", response_model=List[ReportResponse])
async def list_reports(
    status_filter: Optional[str] = Query("pending", alias="status", description="Filter by status (pending, reviewed, dismissed, or all)"),
    target_type: Optional[str] = Query(None, description="Filter by target type"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_auth: tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[ReportResponse]:
    """List submitted content moderation reports."""
    _, user = current_auth

    if status_filter:
        clean_status = status_filter.strip().lower()
        if clean_status not in {"pending", "reviewed", "dismissed", "all"}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "invalid_status", "message": "status must be one of: pending, reviewed, dismissed, all"},
            )
    else:
        clean_status = "pending"

    if target_type:
        clean_target = target_type.strip().lower()
        if clean_target not in ALLOWED_TARGET_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "invalid_target_type", "message": f"target_type must be one of {sorted(list(ALLOWED_TARGET_TYPES))}"},
            )
    else:
        clean_target = None

    stmt = select(Report).options(selectinload(Report.reporter)).order_by(Report.created_at.desc())

    if clean_status != "all":
        stmt = stmt.where(Report.status == clean_status)

    if clean_target:
        stmt = stmt.where(Report.target_type == clean_target)

    stmt = stmt.offset(offset).limit(limit)
    res = await db.execute(stmt)
    reports = res.scalars().all()

    return [
        ReportResponse(
            id=r.id,
            reporter_id=r.reporter_id,
            reporter_display_name=r.reporter.display_name if r.reporter else None,
            target_type=r.target_type,
            target_id=r.target_id,
            reason=r.reason,
            notes=r.notes,
            status=r.status,
            created_at=r.created_at,
        )
        for r in reports
    ]


@router.post("/{report_id}/resolve", response_model=ReportResponse)
async def resolve_report(
    report_id: str,
    payload: ResolveReportRequest,
    current_auth: tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    """Resolve or dismiss a moderation report."""
    _, user = current_auth
    action = payload.action.strip().lower()
    if action not in ALLOWED_RESOLVE_ACTIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "invalid_action",
                "message": f"action must be one of {sorted(list(ALLOWED_RESOLVE_ACTIONS))}",
            },
        )

    stmt = select(Report).options(selectinload(Report.reporter)).where(Report.id == report_id)
    res = await db.execute(stmt)
    report = res.scalars().first()

    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "report_not_found", "message": f"Report '{report_id}' not found."},
        )

    report.status = action
    if payload.notes:
        if report.notes:
            report.notes = f"{report.notes}\n[Resolution note: {payload.notes.strip()}]"
        else:
            report.notes = f"[Resolution note: {payload.notes.strip()}]"

    await db.commit()
    await db.refresh(report)

    return ReportResponse(
        id=report.id,
        reporter_id=report.reporter_id,
        reporter_display_name=report.reporter.display_name if report.reporter else None,
        target_type=report.target_type,
        target_id=report.target_id,
        reason=report.reason,
        notes=report.notes,
        status=report.status,
        created_at=report.created_at,
    )
