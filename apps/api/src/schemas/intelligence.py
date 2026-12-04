from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, model_validator


# --- Recall Schemas ---

class RecallSourceReference(BaseModel):
    source_type: str  # message, poll, decision, checklist, schedule, itinerary, expense, meeting_point, asset, knowledge_item
    source_id: str
    title: str
    snippet: str
    author_id: Optional[str] = None
    author_name: Optional[str] = None
    created_at: datetime
    url_or_preview: Optional[str] = None
    provenance_url: str = ""
    confidence_score: float = 1.0


class RecallSearchResponse(BaseModel):
    space_id: str
    query: str
    total_matches: int
    total_count: int = 0
    grounded_summary: Optional[str] = None
    results: List[RecallSourceReference]

    @model_validator(mode="after")
    def populate_counts(self):
        if not self.total_count:
            self.total_count = self.total_matches
        elif not self.total_matches:
            self.total_matches = self.total_count
        return self


# --- Collective Brain Schemas ---

class SourceReference(BaseModel):
    type: str  # artifact, event, asset
    id: str
    label: Optional[str] = None


class CreateKnowledgeItemRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    content: str = Field(..., min_length=1, max_length=5000)
    category: str = Field("note", pattern="^(decision|plan|important|resource|preference|lesson|note|link|reference|secret)$")
    source_type: str = Field("explicit", pattern="^(explicit|derived)$")
    source_references: List[SourceReference] = Field(default_factory=list)
    is_confirmed: bool = True
    tags: List[str] = Field(default_factory=list)
    client_mutation_id: Optional[str] = None


class UpdateKnowledgeItemRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    content: Optional[str] = Field(None, min_length=1, max_length=5000)
    category: Optional[str] = Field(None, pattern="^(decision|plan|important|resource|preference|lesson|note|link|reference|secret)$")
    is_confirmed: Optional[bool] = None
    tags: Optional[List[str]] = None
    client_mutation_id: Optional[str] = None
    base_version: Optional[int] = None


class KnowledgeItemResponse(BaseModel):
    id: str
    space_id: str
    title: str
    content: str
    category: str
    source_type: str
    source_references: List[SourceReference]
    is_confirmed: bool
    tags: List[str]
    version: int = 1
    created_by: str
    created_at: datetime
    updated_at: datetime


# --- MemoryBox Schemas ---

class MemoryItemRef(BaseModel):
    item_type: str = Field("note", description="Item type: photo, message, decision, milestone, note")
    target_id: Optional[str] = None
    item_id: Optional[str] = None
    title: Optional[str] = None
    description: Optional[str] = None
    caption: Optional[str] = Field(None, max_length=1000)
    asset_id: Optional[str] = None
    timestamp: Optional[str] = None
    created_at: Optional[datetime] = None

    @model_validator(mode="before")
    @classmethod
    def normalize_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if "type" in data and "item_type" not in data:
                data["item_type"] = data["type"]
            if "item_id" in data and not data.get("target_id"):
                data["target_id"] = data["item_id"]
        return data


class CreateMemoryCollectionRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)
    cover_asset_id: Optional[str] = None
    visibility: str = Field("members", pattern="^(members|private|space)$")
    items: List[MemoryItemRef] = Field(default_factory=list)
    client_mutation_id: Optional[str] = None


class UpdateMemoryCollectionRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)
    cover_asset_id: Optional[str] = None
    visibility: Optional[str] = Field(None, pattern="^(members|private|space)$")
    items: Optional[List[MemoryItemRef]] = None
    client_mutation_id: Optional[str] = None
    base_version: Optional[int] = None


class MemoryCollectionResponse(BaseModel):
    id: str
    space_id: str
    title: str
    description: Optional[str] = None
    cover_asset_id: Optional[str] = None
    visibility: str = "members"
    items: List[MemoryItemRef]
    item_count: int = 0
    version: int = 1
    created_by: str
    created_at: datetime
    updated_at: datetime

    @model_validator(mode="after")
    def set_item_count(self):
        self.item_count = len(self.items)
        return self


class MemoryCollectionExportResponse(BaseModel):
    collection_id: str
    space_id: str
    space_title: str
    title: str
    description: Optional[str] = None
    items: List[MemoryItemRef]
    item_count: int = 0
    export_format: str = "json"
    curated_by: str
    exported_at: datetime

    @model_validator(mode="after")
    def set_item_count(self):
        self.item_count = len(self.items)
        return self
