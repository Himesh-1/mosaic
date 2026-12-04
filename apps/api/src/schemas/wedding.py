from datetime import datetime
from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class WeddingFunctionCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    slug: Optional[str] = Field(None, max_length=100)
    description: Optional[str] = None
    date: Optional[str] = None  # YYYY-MM-DD
    start_time: Optional[str] = None  # e.g. "10:00 AM"
    end_time: Optional[str] = None    # e.g. "02:00 PM"
    venue_name: Optional[str] = None
    venue_address: Optional[str] = None
    venue_map_url: Optional[str] = None
    dress_code: Optional[str] = None  # e.g. "Yellow & Floral"
    cover_asset_id: Optional[str] = None
    order_index: int = 0


class WeddingFunctionUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    slug: Optional[str] = Field(None, max_length=100)
    description: Optional[str] = None
    date: Optional[str] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    venue_name: Optional[str] = None
    venue_address: Optional[str] = None
    venue_map_url: Optional[str] = None
    dress_code: Optional[str] = None
    cover_asset_id: Optional[str] = None
    order_index: Optional[int] = None


class WeddingFunctionResponse(BaseModel):
    id: str
    space_id: str
    name: str
    slug: str
    description: Optional[str] = None
    date: Optional[str] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    venue_name: Optional[str] = None
    venue_address: Optional[str] = None
    venue_map_url: Optional[str] = None
    dress_code: Optional[str] = None
    cover_asset_id: Optional[str] = None
    order_index: int
    asset_count: int = 0
    created_at: datetime


class WeddingFunctionListResponse(BaseModel):
    functions: List[WeddingFunctionResponse]


class WeddingPresetSeedRequest(BaseModel):
    include_standard_five: bool = True  # Haldi, Mehendi, Sangeet, Wedding Ceremony, Reception


class WeddingMemoryReactionRequest(BaseModel):
    emoji: str = Field(..., min_length=1, max_length=8)  # ❤️, 🎉, ✨, 💐, 🔥


class WeddingMemoryModerateRequest(BaseModel):
    is_approved_for_wall: bool


class WeddingWishCreate(BaseModel):
    author_name: str = Field(..., min_length=1, max_length=100)
    message: str = Field(..., min_length=1, max_length=2000)
    function_id: Optional[str] = None
    media_asset_id: Optional[str] = None


class WeddingWishResponse(BaseModel):
    id: str
    space_id: str
    function_id: Optional[str] = None
    author_id: Optional[str] = None
    author_name: str
    message: str
    media_asset_id: Optional[str] = None
    media_url: Optional[str] = None
    media_type: Optional[str] = None
    is_pinned: bool = False
    is_approved: bool = True
    reactions: Dict[str, int] = Field(default_factory=dict)
    created_at: datetime


class WeddingWishListResponse(BaseModel):
    space_id: str
    wishes: List[WeddingWishResponse]
    total_count: int = 0


class PhotographerMemberResponse(BaseModel):
    user_id: str
    display_name: str
    avatar_asset_id: Optional[str] = None
    role: str
    role_tag: Optional[str] = None
    joined_at: datetime


class PhotographerListResponse(BaseModel):
    photographers: List[PhotographerMemberResponse]


class PhotographerInviteResponse(BaseModel):
    token: str
    invite_url: str
    role_on_join: str

