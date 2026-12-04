import html
import io
import json
import re
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.permissions import get_active_membership, get_host_membership, get_host_or_curator_membership
from apps.api.src.database import get_db
from apps.api.src.models.asset import Asset
from apps.api.src.models.invite import Invite, generate_invite_token
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.wedding import WeddingFunction, WeddingWish
from apps.api.src.routers.storage import LOCAL_STORAGE_DIR
from apps.api.src.services.storage import storage_service
from apps.api.src.schemas.wedding import (
    WeddingFunctionCreate,
    WeddingFunctionListResponse,
    WeddingFunctionResponse,
    WeddingFunctionUpdate,
    WeddingMemoryModerateRequest,
    WeddingMemoryReactionRequest,
    WeddingPresetSeedRequest,
    WeddingWishCreate,
    WeddingWishListResponse,
    WeddingWishResponse,
    PhotographerInviteResponse,
    PhotographerListResponse,
    PhotographerMemberResponse,
)
from apps.api.src.services.activity import connection_manager

router = APIRouter(prefix="/spaces/{space_id}/wedding", tags=["Wedding Memories & Functions"])

STANDARD_INDIAN_WEDDING_PRESETS = [
    {
        "name": "Haldi Ceremony",
        "slug": "haldi",
        "description": "Auspicious turmeric blessings, laughter, yellow marigold hues, and vibrant family morning festivities.",
        "dress_code": "Yellow & Floral",
        "order_index": 1,
    },
    {
        "name": "Mehendi Night",
        "slug": "mehendi",
        "description": "Intricate henna artistry, traditional dhol beats, vibrant green tones, and playful singing.",
        "dress_code": "Green & Festive",
        "order_index": 2,
    },
    {
        "name": "Sangeet Extravaganza",
        "slug": "sangeet",
        "description": "Family dance performances, high-energy music, glamorous celebratory outfits, and non-stop celebration.",
        "dress_code": "Glamorous & Indo-Western",
        "order_index": 3,
    },
    {
        "name": "Phere & Wedding Ceremony",
        "slug": "wedding",
        "description": "The sacred vows, sindoor, varmala, Vedic chants around the holy fire, and the eternal union of families.",
        "dress_code": "Royal Traditional",
        "order_index": 4,
    },
    {
        "name": "Grand Reception",
        "slug": "reception",
        "description": "An elegant evening of toasts, gourmet feast, couple felicitations, and timeless wedding memories.",
        "dress_code": "Formal & Black Tie / Tux / Gown",
        "order_index": 5,
    },
]


# ==========================================
# 1. Wedding Functions
# ==========================================

@router.get("/functions", response_model=WeddingFunctionListResponse)
async def list_wedding_functions(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> WeddingFunctionListResponse:
    stmt = (
        select(WeddingFunction)
        .where(WeddingFunction.space_id == space_id)
        .order_by(WeddingFunction.order_index.asc(), WeddingFunction.created_at.asc())
    )
    result = await db.execute(stmt)
    functions = result.scalars().all()

    # Query asset counts per function
    count_stmt = (
        select(Asset.function_id, func.count(Asset.id))
        .where(Asset.space_id == space_id, Asset.status == "ready", Asset.function_id.is_not(None))
        .group_by(Asset.function_id)
    )
    count_res = await db.execute(count_stmt)
    counts = dict(count_res.all())

    responses = [
        WeddingFunctionResponse(
            id=f.id,
            space_id=f.space_id,
            name=f.name,
            slug=f.slug,
            description=f.description,
            date=f.date,
            start_time=f.start_time,
            end_time=f.end_time,
            venue_name=f.venue_name,
            venue_address=f.venue_address,
            venue_map_url=f.venue_map_url,
            dress_code=f.dress_code,
            cover_asset_id=f.cover_asset_id,
            order_index=f.order_index,
            asset_count=counts.get(f.id, 0),
            created_at=f.created_at,
        )
        for f in functions
    ]

    return WeddingFunctionListResponse(functions=responses)


@router.post("/functions", response_model=WeddingFunctionResponse)
async def create_wedding_function(
    space_id: str,
    payload: WeddingFunctionCreate,
    membership: Membership = Depends(get_host_or_curator_membership),
    db: AsyncSession = Depends(get_db),
) -> WeddingFunctionResponse:
    slug = (payload.slug or payload.name.lower().replace(" ", "-")).strip()
    cover_asset_id = payload.cover_asset_id.strip() if payload.cover_asset_id and payload.cover_asset_id.strip() else None
    func_obj = WeddingFunction(
        space_id=space_id,
        name=payload.name.strip(),
        slug=slug,
        description=payload.description,
        date=payload.date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        venue_name=payload.venue_name,
        venue_address=payload.venue_address,
        venue_map_url=payload.venue_map_url,
        dress_code=payload.dress_code,
        cover_asset_id=cover_asset_id,
        order_index=payload.order_index,
    )
    db.add(func_obj)
    await db.commit()
    await db.refresh(func_obj)

    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "wedding.function_created",
            "space_id": space_id,
            "function": {
                "id": func_obj.id,
                "name": func_obj.name,
                "slug": func_obj.slug,
                "order_index": func_obj.order_index,
            },
        },
    )

    return WeddingFunctionResponse(
        id=func_obj.id,
        space_id=func_obj.space_id,
        name=func_obj.name,
        slug=func_obj.slug,
        description=func_obj.description,
        date=func_obj.date,
        start_time=func_obj.start_time,
        end_time=func_obj.end_time,
        venue_name=func_obj.venue_name,
        venue_address=func_obj.venue_address,
        venue_map_url=func_obj.venue_map_url,
        dress_code=func_obj.dress_code,
        cover_asset_id=func_obj.cover_asset_id,
        order_index=func_obj.order_index,
        asset_count=0,
        created_at=func_obj.created_at,
    )


@router.post("/functions/presets", response_model=WeddingFunctionListResponse)
async def seed_wedding_presets(
    space_id: str,
    payload: WeddingPresetSeedRequest,
    membership: Membership = Depends(get_host_or_curator_membership),
    db: AsyncSession = Depends(get_db),
) -> WeddingFunctionListResponse:
    # Check if functions already exist
    existing_stmt = select(WeddingFunction).where(WeddingFunction.space_id == space_id)
    res = await db.execute(existing_stmt)
    existing_slugs = {f.slug for f in res.scalars().all()}

    created_objs: List[WeddingFunction] = []
    for preset in STANDARD_INDIAN_WEDDING_PRESETS:
        if preset["slug"] not in existing_slugs:
            f = WeddingFunction(
                space_id=space_id,
                name=preset["name"],
                slug=preset["slug"],
                description=preset["description"],
                dress_code=preset["dress_code"],
                order_index=preset["order_index"],
            )
            db.add(f)
            created_objs.append(f)

    if created_objs:
        await db.commit()

    return await list_wedding_functions(space_id=space_id, membership=membership, db=db)


@router.put("/functions/{function_id}", response_model=WeddingFunctionResponse)
async def update_wedding_function(
    space_id: str,
    function_id: str,
    payload: WeddingFunctionUpdate,
    membership: Membership = Depends(get_host_or_curator_membership),
    db: AsyncSession = Depends(get_db),
) -> WeddingFunctionResponse:
    func_obj = await db.get(WeddingFunction, function_id)
    if not func_obj or func_obj.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding function not found.")

    update_data = payload.model_dump(exclude_unset=True)
    for field, val in update_data.items():
        setattr(func_obj, field, val)

    await db.commit()
    await db.refresh(func_obj)

    return WeddingFunctionResponse(
        id=func_obj.id,
        space_id=func_obj.space_id,
        name=func_obj.name,
        slug=func_obj.slug,
        description=func_obj.description,
        date=func_obj.date,
        start_time=func_obj.start_time,
        end_time=func_obj.end_time,
        venue_name=func_obj.venue_name,
        venue_address=func_obj.venue_address,
        venue_map_url=func_obj.venue_map_url,
        dress_code=func_obj.dress_code,
        cover_asset_id=func_obj.cover_asset_id,
        order_index=func_obj.order_index,
        created_at=func_obj.created_at,
    )


@router.delete("/functions/{function_id}")
async def delete_wedding_function(
    space_id: str,
    function_id: str,
    membership: Membership = Depends(get_host_or_curator_membership),
    db: AsyncSession = Depends(get_db),
):
    func_obj = await db.get(WeddingFunction, function_id)
    if not func_obj or func_obj.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding function not found.")

    await db.execute(
        update(Asset)
        .where(Asset.space_id == space_id, Asset.function_id == function_id)
        .values(function_id=None)
    )
    await db.execute(
        update(WeddingWish)
        .where(WeddingWish.space_id == space_id, WeddingWish.function_id == function_id)
        .values(function_id=None)
    )
    await db.delete(func_obj)
    await db.commit()
    return {"status": "deleted", "function_id": function_id}


# ==========================================
# 2. Memories Reactions & Moderation
# ==========================================

@router.post("/memories/{asset_id}/react")
async def react_to_wedding_memory(
    space_id: str,
    asset_id: str,
    payload: WeddingMemoryReactionRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    asset = await db.get(Asset, asset_id)
    if not asset or asset.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding memory asset not found.")

    reactions = dict(asset.reactions or {})
    emoji = payload.emoji.strip()
    current_count = reactions.get(emoji, 0)
    reactions[emoji] = current_count + 1
    asset.reactions = reactions

    await db.commit()

    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "wedding.memory_reacted",
            "space_id": space_id,
            "asset_id": asset_id,
            "emoji": emoji,
            "reactions": reactions,
        },
    )

    return {"status": "reacted", "asset_id": asset_id, "reactions": reactions}


@router.put("/memories/{asset_id}/moderate")
async def moderate_wedding_memory(
    space_id: str,
    asset_id: str,
    payload: WeddingMemoryModerateRequest,
    membership: Membership = Depends(get_host_or_curator_membership),
    db: AsyncSession = Depends(get_db),
):
    asset = await db.get(Asset, asset_id)
    if not asset or asset.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding memory asset not found.")

    asset.is_approved_for_wall = payload.is_approved_for_wall
    await db.commit()

    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "wedding.memory_moderated",
            "space_id": space_id,
            "asset_id": asset_id,
            "is_approved_for_wall": asset.is_approved_for_wall,
        },
    )

    return {"status": "moderated", "asset_id": asset_id, "is_approved_for_wall": asset.is_approved_for_wall}


# ==========================================
# 3. Wedding Guestbook Wishes
# ==========================================

async def _build_wish_response(w: WeddingWish, db: AsyncSession) -> WeddingWishResponse:
    media_url = None
    media_type = None
    if w.media_asset_id:
        asset = await db.get(Asset, w.media_asset_id)
        if asset and asset.status == "ready":
            media_url = storage_service.generate_presigned_download_url(
                storage_key=asset.storage_key,
                original_name=asset.original_name,
                expires_in_seconds=3600,
            )
            media_type = asset.mime_type

    return WeddingWishResponse(
        id=w.id,
        space_id=w.space_id,
        function_id=w.function_id,
        author_id=w.author_id,
        author_name=w.author_name,
        message=w.message,
        media_asset_id=w.media_asset_id,
        media_url=media_url,
        media_type=media_type,
        is_pinned=w.is_pinned,
        is_approved=w.is_approved,
        reactions=w.reactions or {},
        created_at=w.created_at,
    )


@router.post("/guestbook", response_model=WeddingWishResponse)
async def create_wedding_wish(
    space_id: str,
    payload: WeddingWishCreate,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> WeddingWishResponse:
    clean_function_id = payload.function_id.strip() if payload.function_id and payload.function_id.strip() else None
    if clean_function_id:
        fn_obj = await db.get(WeddingFunction, clean_function_id)
        if not fn_obj or fn_obj.space_id != space_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding function not found.")

    clean_media_asset_id = payload.media_asset_id.strip() if payload.media_asset_id and payload.media_asset_id.strip() else None
    if clean_media_asset_id:
        media_obj = await db.get(Asset, clean_media_asset_id)
        if not media_obj or media_obj.space_id != space_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media asset not found.")

    wish = WeddingWish(
        space_id=space_id,
        function_id=clean_function_id,
        author_id=membership.user_id,
        author_name=payload.author_name.strip(),
        message=payload.message.strip(),
        media_asset_id=clean_media_asset_id,
        is_pinned=False,
        is_approved=True,
    )
    db.add(wish)
    await db.commit()
    await db.refresh(wish)

    response = await _build_wish_response(wish, db)

    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "wedding.wish_created",
            "space_id": space_id,
            "wish": response.model_dump(mode="json"),
        },
    )

    return response


@router.get("/guestbook", response_model=WeddingWishListResponse)
async def list_wedding_wishes(
    space_id: str,
    function_id: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=100),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> WeddingWishListResponse:
    stmt = (
        select(WeddingWish)
        .where(WeddingWish.space_id == space_id, WeddingWish.is_approved.is_(True))
    )
    if function_id:
        stmt = stmt.where(WeddingWish.function_id == function_id)

    stmt = stmt.order_by(WeddingWish.is_pinned.desc(), WeddingWish.created_at.desc()).limit(limit)
    res = await db.execute(stmt)
    wishes = res.scalars().all()

    wish_responses = [await _build_wish_response(w, db) for w in wishes]

    return WeddingWishListResponse(space_id=space_id, wishes=wish_responses, total_count=len(wish_responses))


@router.post("/guestbook/{wish_id}/react")
async def react_to_wedding_wish(
    space_id: str,
    wish_id: str,
    payload: WeddingMemoryReactionRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    wish = await db.get(WeddingWish, wish_id)
    if not wish or wish.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding wish not found.")

    emoji = payload.emoji.strip()
    reactions = dict(wish.reactions or {})
    current_count = reactions.get(emoji, 0)
    reactions[emoji] = current_count + 1
    wish.reactions = reactions
    await db.commit()

    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "wedding.wish_reacted",
            "space_id": space_id,
            "wish_id": wish_id,
            "emoji": emoji,
            "reactions": reactions,
        },
    )

    return {"status": "reacted", "wish_id": wish_id, "reactions": reactions}


@router.put("/guestbook/{wish_id}/pin")
async def toggle_pin_wedding_wish(
    space_id: str,
    wish_id: str,
    membership: Membership = Depends(get_host_or_curator_membership),
    db: AsyncSession = Depends(get_db),
):
    wish = await db.get(WeddingWish, wish_id)
    if not wish or wish.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding wish not found.")

    wish.is_pinned = not wish.is_pinned
    await db.commit()

    return {"status": "updated", "wish_id": wish_id, "is_pinned": wish.is_pinned}


@router.delete("/guestbook/{wish_id}")
async def delete_wedding_wish(
    space_id: str,
    wish_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    wish = await db.get(WeddingWish, wish_id)
    if not wish or wish.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wedding wish not found.")

    if wish.author_id != membership.user_id and membership.role not in ("host", "curator"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this wish.")

    await db.delete(wish)
    await db.commit()
    return {"status": "deleted", "wish_id": wish_id}


# ==========================================
# 4. Photographer Collaboration & Access
# ==========================================

@router.get("/photographers", response_model=PhotographerListResponse)
async def list_space_photographers(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> PhotographerListResponse:
    stmt = (
        select(Membership)
        .options(selectinload(Membership.user))
        .where(
            Membership.space_id == space_id,
            Membership.removed_at.is_(None),
            (Membership.role == "photographer") | (Membership.role_tag == "Photographer"),
        )
    )
    res = await db.execute(stmt)
    members = res.scalars().all()

    photographers = [
        PhotographerMemberResponse(
            user_id=m.user_id,
            display_name=m.user.display_name if m.user else "Photographer",
            avatar_asset_id=m.user.avatar_asset_id if m.user else None,
            role=m.role,
            role_tag=m.role_tag,
            joined_at=m.joined_at,
        )
        for m in members
    ]

    return PhotographerListResponse(photographers=photographers)


@router.post("/photographers/invite", response_model=PhotographerInviteResponse)
async def create_photographer_invite(
    space_id: str,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> PhotographerInviteResponse:
    raw_token, token_hash = generate_invite_token()
    invite = Invite(
        space_id=space_id,
        token_hash=token_hash,
        mode="link",
        role_on_join="photographer",
    )
    db.add(invite)
    await db.commit()

    return PhotographerInviteResponse(
        token=raw_token,
        invite_url=f"/spaces/{space_id}/drop?token={raw_token}&role=photographer",
        role_on_join="photographer",
    )


@router.post("/photographers/{user_id}")
async def assign_photographer_role(
    space_id: str,
    user_id: str,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user_id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(stmt)
    target_mem = res.scalars().first()

    if not target_mem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in this Space.")

    target_mem.role = "photographer"
    target_mem.role_tag = "Photographer"
    await db.commit()

    return {"status": "updated", "user_id": user_id, "role": "photographer"}


@router.delete("/photographers/{user_id}")
async def revoke_photographer_role(
    space_id: str,
    user_id: str,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user_id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(stmt)
    target_mem = res.scalars().first()

    if not target_mem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in this Space.")

    target_mem.role = "member"
    if target_mem.role_tag == "Photographer":
        target_mem.role_tag = None
    await db.commit()

    return {"status": "revoked", "user_id": user_id, "role": "member"}


# ==========================================
# 5. Wedding Memory Vault Archival Export
# ==========================================

def _generate_keepsake_html(
    space_title: str,
    exported_at_str: str,
    ceremonies: list,
    assets_info: list,
    wishes_info: list,
) -> str:
    escaped_title = html.escape(space_title)
    escaped_date = html.escape(exported_at_str)

    # Build function buttons
    filter_buttons_html = ['<button class="filter-btn active" onclick="filterGallery(\'all\', this)">All Memories</button>']
    for c in ceremonies:
        c_name = html.escape(c["name"])
        c_slug = html.escape(c["slug"])
        filter_buttons_html.append(f'<button class="filter-btn" onclick="filterGallery(\'{c_slug}\', this)">{c_name}</button>')
    filter_buttons_html.append('<button class="filter-btn" onclick="filterGallery(\'general\', this)">General Moments</button>')
    filter_buttons_html.append(f'<button class="filter-btn" onclick="filterGallery(\'guestbook\', this)">💌 Blessings ({len(wishes_info)})</button>')

    # Build photo cards
    cards_html = []
    for a in assets_info:
        cat = html.escape(a.get("category_slug") or "general")
        c_name = html.escape(a.get("ceremony_name") or "General Moments")
        caption = html.escape(a.get("caption") or a.get("original_name") or "Wedding Memory")
        uploader = html.escape(a.get("uploader") or "Wedding Guest")
        rel_path = html.escape(a.get("relative_path") or "")
        is_pro = a.get("is_photographer", False)
        pro_badge = '<span class="pro-badge">📸 Official Photographer</span>' if is_pro else ""

        reactions_html = ""
        reactions = a.get("reactions") or {}
        if reactions:
            pills = [f'<span class="rx-pill">{html.escape(k)} {v}</span>' for k, v in reactions.items()]
            reactions_html = f'<div class="reactions-row">{" ".join(pills)}</div>'

        cards_html.append(f"""
        <div class="photo-card" data-category="{cat}">
            <div class="media-container">
                <img src="{rel_path}" alt="{caption}" loading="lazy" onerror="this.onerror=null;this.parentElement.innerHTML='<div class=\\'placeholder-box\\'>📸 {caption}</div>';" />
                <span class="ceremony-tag">{c_name}</span>
            </div>
            <div class="card-body">
                <p class="caption">{caption}</p>
                <div class="card-meta">
                    <span class="uploader">{uploader}</span>
                    {pro_badge}
                </div>
                {reactions_html}
            </div>
        </div>
        """)

    # Build wishes cards
    wishes_cards_html = []
    for w in wishes_info:
        w_author = html.escape(w.get("author_name") or "Wedding Guest")
        w_msg = html.escape(w.get("message") or "")
        w_fn = html.escape(w.get("function_name") or "Celebration")
        w_pinned = w.get("is_pinned", False)
        pinned_badge = '<span class="pinned-tag">⭐ Pinned Blessing</span>' if w_pinned else ""

        w_rx_html = ""
        w_rx = w.get("reactions") or {}
        if w_rx:
            pills = [f'<span class="rx-pill">{html.escape(k)} {v}</span>' for k, v in w_rx.items()]
            w_rx_html = f'<div class="reactions-row">{" ".join(pills)}</div>'

        wishes_cards_html.append(f"""
        <div class="wish-card {'pinned-card' if w_pinned else ''}">
            <div class="wish-header">
                <div>
                    <h4 class="wish-author">{w_author}</h4>
                    <span class="wish-ceremony">{w_fn}</span>
                </div>
                {pinned_badge}
            </div>
            <p class="wish-message">{w_msg}</p>
            {w_rx_html}
        </div>
        """)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{escaped_title} — Wedding Keepsake Scrapbook</title>
    <style>
        :root {{
            --bg-primary: #140508;
            --bg-card: #240E14;
            --border-gold: #D4AF37;
            --border-subtle: rgba(212, 175, 55, 0.25);
            --text-primary: #FFFDF9;
            --text-secondary: #E0CEB5;
            --accent-crimson: #9E2A2B;
            --accent-gold: #D4AF37;
        }}
        * {{ box-sizing: border-box; margin: 0; padding: 0; }}
        body {{
            background-color: var(--bg-primary);
            color: var(--text-primary);
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            line-height: 1.6;
            padding: 24px 16px 60px;
        }}
        .container {{
            max-width: 1200px;
            margin: 0 auto;
        }}
        .hero-banner {{
            text-align: center;
            padding: 48px 24px;
            background: radial-gradient(circle at center, #3D101A 0%, var(--bg-card) 70%, var(--bg-primary) 100%);
            border: 1px solid var(--border-gold);
            border-radius: 20px;
            margin-bottom: 32px;
            box-shadow: 0 12px 36px rgba(0,0,0,0.5);
            position: relative;
        }}
        .hero-banner h1 {{
            font-size: 2.5rem;
            color: var(--accent-gold);
            margin-bottom: 8px;
            letter-spacing: 0.5px;
        }}
        .hero-subtitle {{
            font-size: 1.05rem;
            color: var(--text-secondary);
            margin-bottom: 20px;
        }}
        .stats-bar {{
            display: flex;
            justify-content: center;
            gap: 24px;
            flex-wrap: wrap;
            margin-top: 20px;
        }}
        .stat-badge {{
            background: rgba(212, 175, 55, 0.12);
            border: 1px solid var(--border-subtle);
            padding: 8px 18px;
            border-radius: 24px;
            font-size: 0.875rem;
            color: var(--text-primary);
        }}
        .stat-badge strong {{
            color: var(--accent-gold);
        }}
        .filter-nav {{
            display: flex;
            gap: 10px;
            overflow-x: auto;
            padding-bottom: 16px;
            margin-bottom: 24px;
            scrollbar-width: none;
        }}
        .filter-btn {{
            background: var(--bg-card);
            color: var(--text-secondary);
            border: 1px solid var(--border-subtle);
            padding: 8px 18px;
            border-radius: 20px;
            font-size: 0.875rem;
            cursor: pointer;
            white-space: nowrap;
            transition: all 0.2s ease;
        }}
        .filter-btn.active, .filter-btn:hover {{
            background: var(--accent-gold);
            color: #140508;
            font-weight: 700;
            border-color: var(--accent-gold);
        }}
        .gallery-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
            gap: 20px;
        }}
        .photo-card {{
            background: var(--bg-card);
            border: 1px solid var(--border-subtle);
            border-radius: 14px;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            transition: transform 0.2s ease, box-shadow 0.2s ease;
        }}
        .photo-card:hover {{
            transform: translateY(-4px);
            box-shadow: 0 8px 24px rgba(212, 175, 55, 0.15);
            border-color: var(--border-gold);
        }}
        .media-container {{
            position: relative;
            width: 100%;
            height: 240px;
            background: #1B0A0F;
            overflow: hidden;
        }}
        .media-container img {{
            width: 100%;
            height: 100%;
            object-fit: cover;
        }}
        .placeholder-box {{
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100%;
            padding: 16px;
            text-align: center;
            color: var(--text-secondary);
            font-size: 0.85rem;
            background: #1B0A0F;
        }}
        .ceremony-tag {{
            position: absolute;
            top: 10px;
            left: 10px;
            background: rgba(20, 5, 8, 0.85);
            color: var(--accent-gold);
            border: 1px solid var(--border-subtle);
            padding: 4px 10px;
            border-radius: 12px;
            font-size: 0.75rem;
            font-weight: 600;
            backdrop-filter: blur(4px);
        }}
        .card-body {{
            padding: 14px;
            flex: 1;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }}
        .caption {{
            font-size: 0.9rem;
            color: var(--text-primary);
            margin-bottom: 8px;
            line-height: 1.4;
        }}
        .card-meta {{
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 0.78rem;
            color: var(--text-secondary);
            margin-top: 4px;
        }}
        .pro-badge {{
            color: #60A5FA;
            font-weight: 600;
        }}
        .reactions-row {{
            margin-top: 10px;
            display: flex;
            gap: 6px;
            flex-wrap: wrap;
        }}
        .rx-pill {{
            background: rgba(255, 255, 255, 0.08);
            border-radius: 10px;
            padding: 2px 8px;
            font-size: 0.75rem;
        }}
        .guestbook-section {{
            display: none;
            margin-top: 12px;
        }}
        .guestbook-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
            gap: 16px;
        }}
        .wish-card {{
            background: var(--bg-card);
            border: 1px solid var(--border-subtle);
            border-radius: 14px;
            padding: 18px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }}
        .wish-card.pinned-card {{
            border-color: var(--border-gold);
            background: linear-gradient(135deg, rgba(212, 175, 55, 0.1) 0%, var(--bg-card) 100%);
        }}
        .wish-header {{
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 12px;
        }}
        .wish-author {{
            font-size: 1rem;
            color: var(--accent-gold);
            margin-bottom: 2px;
        }}
        .wish-ceremony {{
            font-size: 0.75rem;
            color: var(--text-secondary);
        }}
        .pinned-tag {{
            background: rgba(212, 175, 55, 0.2);
            border: 1px solid var(--border-gold);
            color: var(--accent-gold);
            padding: 2px 8px;
            border-radius: 10px;
            font-size: 0.7rem;
            font-weight: 600;
        }}
        .wish-message {{
            font-size: 0.925rem;
            color: var(--text-primary);
            line-height: 1.5;
            margin-bottom: 10px;
            white-space: pre-wrap;
        }}
        .footer {{
            text-align: center;
            margin-top: 60px;
            padding-top: 24px;
            border-top: 1px solid var(--border-subtle);
            color: var(--text-secondary);
            font-size: 0.85rem;
        }}
        @media print {{
            body {{ background: #FFF !important; color: #000 !important; }}
            .filter-nav, .stat-badge, .footer {{ display: none !important; }}
            .hero-banner {{ background: #FFF !important; color: #000 !important; border: 1px solid #CCC; }}
            .photo-card, .wish-card {{ break-inside: avoid; border: 1px solid #EEE !important; }}
        }}
    </style>
</head>
<body>
    <div class="container">
        <header class="hero-banner">
            <h1>🌸 {escaped_title}</h1>
            <p class="hero-subtitle">Permanent Keepsake Scrapbook • Exported on {escaped_date}</p>
            <div class="stats-bar">
                <div class="stat-badge">Memories Preserved: <strong>{len(assets_info)}</strong></div>
                <div class="stat-badge">Wedding Ceremonies: <strong>{len(ceremonies)}</strong></div>
                <div class="stat-badge">Guestbook Blessings: <strong>{len(wishes_info)}</strong></div>
            </div>
        </header>

        <nav class="filter-nav">
            {"".join(filter_buttons_html)}
        </nav>

        <main id="gallery-container" class="gallery-grid">
            {"".join(cards_html) if cards_html else '<p style="color:var(--text-secondary);grid-column:1/-1;text-align:center;padding:40px;">No photos uploaded yet.</p>'}
        </main>

        <section id="guestbook-container" class="guestbook-section">
            <h2 style="color:var(--accent-gold);margin-bottom:16px;">💌 Guestbook of Blessings & Wishes</h2>
            <div class="guestbook-grid">
                {"".join(wishes_cards_html) if wishes_cards_html else '<p style="color:var(--text-secondary);grid-column:1/-1;text-align:center;padding:40px;">No guestbook messages yet.</p>'}
            </div>
        </section>

        <footer class="footer">
            <p>✨ Mosaic Wedding Memory Vault • Self-contained offline archive. Keep this folder safe forever.</p>
        </footer>
    </div>

    <script>
        function filterGallery(category, btn) {{
            // Update button states
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            if (btn) btn.classList.add('active');

            const gallery = document.getElementById('gallery-container');
            const guestbook = document.getElementById('guestbook-container');

            if (category === 'guestbook') {{
                gallery.style.display = 'none';
                guestbook.style.display = 'block';
                return;
            }}

            gallery.style.display = 'grid';
            guestbook.style.display = 'none';

            const cards = document.querySelectorAll('.photo-card');
            cards.forEach(card => {{
                if (category === 'all' || card.getAttribute('data-category') === category) {{
                    card.style.display = 'flex';
                }} else {{
                    card.style.display = 'none';
                }}
            }});
        }}
    </script>
</body>
</html>
"""


@router.get("/vault/export")
async def export_wedding_vault(
    space_id: str,
    membership: Membership = Depends(get_host_or_curator_membership),
    db: AsyncSession = Depends(get_db),
):
    """
    Exports a comprehensive, permanent Wedding Memory Vault archive (.ZIP).
    Includes:
    1. Media grouped into Ceremony Folders (/01_Haldi/, /02_Mehendi/, /03_Sangeet/, /04_Phere/, /05_Reception/, /General_Memories/).
    2. wedding_manifest.json with space, ceremony, and photographer contributor metadata.
    3. guestbook_blessings.json containing all guest wishes and blessings.
    4. Keepsake_Scrapbook.html: An elegant offline digital keepsake scrapbook that can be opened in any browser.
    """
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    # 1. Fetch Functions
    funcs_stmt = (
        select(WeddingFunction)
        .where(WeddingFunction.space_id == space_id)
        .order_by(WeddingFunction.order_index.asc())
    )
    res_funcs = await db.execute(funcs_stmt)
    funcs = res_funcs.scalars().all()
    ceremony_map = {f.id: f for f in funcs}

    # 2. Fetch Assets
    assets_stmt = (
        select(Asset)
        .options(selectinload(Asset.wedding_function))
        .where(Asset.space_id == space_id)
        .order_by(Asset.created_at.asc())
    )
    res_assets = await db.execute(assets_stmt)
    assets = res_assets.scalars().all()

    # 3. Fetch Wishes
    wishes_stmt = (
        select(WeddingWish)
        .options(selectinload(WeddingWish.function))
        .where(WeddingWish.space_id == space_id)
        .order_by(WeddingWish.created_at.desc())
    )
    res_wishes = await db.execute(wishes_stmt)
    wishes = res_wishes.scalars().all()

    # 4. Fetch Photographers
    photogs_stmt = (
        select(Membership)
        .options(selectinload(Membership.user))
        .where(
            Membership.space_id == space_id,
            Membership.removed_at.is_(None),
            (Membership.role == "photographer") | (Membership.role_tag == "Photographer"),
        )
    )
    res_photogs = await db.execute(photogs_stmt)
    photogs = res_photogs.scalars().all()

    # 5. Build ZIP in memory
    zip_buffer = io.BytesIO()
    assets_info = []

    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        # Write media assets into ceremony subfolders
        for asset in assets:
            f_obj = ceremony_map.get(asset.function_id) if asset.function_id else None
            if f_obj:
                safe_slug = re.sub(r'[^a-zA-Z0-9_-]', '_', f_obj.slug or f_obj.name)
                folder_name = f"{f_obj.order_index:02d}_{safe_slug}"
                ceremony_name = f_obj.name
                cat_slug = f_obj.slug
            else:
                folder_name = "General_Memories"
                ceremony_name = "General Moments"
                cat_slug = "general"

            clean_orig_name = re.sub(r'[^a-zA-Z0-9_.-]', '_', asset.original_name or f"photo_{asset.id[:8]}.jpg")
            file_relative_path = f"{folder_name}/{asset.id[:8]}_{clean_orig_name}"

            # Attempt to read file bytes
            file_bytes = None
            if asset.storage_key:
                clean_key = asset.storage_key.strip("/\\")
                local_file = LOCAL_STORAGE_DIR / clean_key
                if local_file.is_file():
                    try:
                        file_bytes = local_file.read_bytes()
                    except Exception:
                        pass
                if file_bytes is None and storage_service.get_client():
                    try:
                        s3_obj = storage_service.get_client().get_object(Bucket=storage_service.bucket, Key=clean_key)
                        file_bytes = s3_obj["Body"].read()
                    except Exception:
                        pass

            if file_bytes is not None:
                zf.writestr(file_relative_path, file_bytes)
            else:
                # Store text metadata info file if bytes not on disk
                info_text = (
                    f"Asset ID: {asset.id}\n"
                    f"Original Name: {asset.original_name}\n"
                    f"Ceremony: {ceremony_name}\n"
                    f"Caption: {asset.caption or ''}\n"
                    f"Uploader: {asset.author_name or 'Guest'}\n"
                    f"Is Photographer: {asset.is_photographer}\n"
                    f"Uploaded At: {asset.created_at.isoformat()}\n"
                )
                zf.writestr(f"{folder_name}/{asset.id[:8]}_info.txt", info_text)

            assets_info.append({
                "id": asset.id,
                "original_name": asset.original_name,
                "caption": asset.caption,
                "uploader": asset.author_name or "Guest",
                "is_photographer": asset.is_photographer,
                "ceremony_name": ceremony_name,
                "category_slug": cat_slug,
                "relative_path": file_relative_path,
                "reactions": asset.reactions or {},
            })

        # Manifest
        manifest_data = {
            "space_id": space.id,
            "space_title": space.title,
            "slug": space.slug,
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "event_type": space.event_type,
            "total_photos": len(assets),
            "total_wishes": len(wishes),
            "ceremonies": [
                {
                    "id": f.id,
                    "name": f.name,
                    "slug": f.slug,
                    "order_index": f.order_index,
                    "description": f.description,
                    "dress_code": f.dress_code,
                    "venue_name": f.venue_name,
                    "venue_address": f.venue_address,
                    "date": f.date,
                    "start_time": f.start_time,
                    "photo_count": len([a for a in assets if a.function_id == f.id]),
                }
                for f in funcs
            ],
            "photographers": [
                {
                    "user_id": p.user_id,
                    "name": p.user.display_name if p.user else "Photographer",
                    "role": p.role,
                    "role_tag": p.role_tag,
                }
                for p in photogs
            ],
        }
        zf.writestr("wedding_manifest.json", json.dumps(manifest_data, indent=2))

        # Wishes data
        wishes_data = [
            {
                "id": w.id,
                "author_name": w.author_name,
                "message": w.message,
                "function_name": w.function.name if w.function else None,
                "reactions": w.reactions or {},
                "is_pinned": w.is_pinned,
                "created_at": w.created_at.isoformat(),
            }
            for w in wishes
        ]
        zf.writestr("guestbook_blessings.json", json.dumps(wishes_data, indent=2))

        # HTML Keepsake Scrapbook
        ceremonies_meta = [{"name": f.name, "slug": f.slug} for f in funcs]
        scrapbook_html = _generate_keepsake_html(
            space_title=space.title,
            exported_at_str=datetime.now(timezone.utc).strftime("%B %d, %Y"),
            ceremonies=ceremonies_meta,
            assets_info=assets_info,
            wishes_info=wishes_data,
        )
        zf.writestr("Keepsake_Scrapbook.html", scrapbook_html)

    zip_buffer.seek(0)
    safe_slug = re.sub(r'[^a-zA-Z0-9_-]', '_', space.slug or space.title or "wedding_vault")
    filename = f"wedding_vault_{safe_slug}.zip"

    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


