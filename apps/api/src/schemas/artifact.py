from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
from apps.api.src.schemas.activity import EventActorInfo


class CreateMessageRequest(BaseModel):
  text: str = Field(..., min_length=1, max_length=5000)
  reply_to_id: Optional[str] = None
  mentions: Optional[List[str]] = None
  client_mutation_id: Optional[str] = None


class EditMessageRequest(BaseModel):
  text: str = Field(..., min_length=1, max_length=5000)
  client_mutation_id: Optional[str] = None
  base_version: Optional[int] = None


class AddReactionRequest(BaseModel):
  emoji: str = Field(..., min_length=1, max_length=10)
  client_mutation_id: Optional[str] = None


class CreateAnnouncementRequest(BaseModel):
  title: str = Field(..., min_length=1, max_length=200)
  body: str = Field(..., min_length=1, max_length=5000)
  client_mutation_id: Optional[str] = None


class RecordDecisionRequest(BaseModel):
  poll_id: Optional[str] = None
  title: str = Field(..., min_length=1, max_length=200)
  outcome: str = Field(..., min_length=1, max_length=1000)
  client_mutation_id: Optional[str] = None


class CreatePollRequest(BaseModel):
  question: str = Field(..., min_length=1, max_length=500)
  options: List[str] = Field(..., min_length=2, max_length=10)
  allow_multiple: bool = False
  client_mutation_id: Optional[str] = None


class CreateQuestionRequest(BaseModel):
  question: str = Field(..., min_length=1, max_length=1000)
  is_anonymous: bool = False
  author_role_tag: Optional[str] = None
  client_mutation_id: Optional[str] = None


class UpdateQuestionStatusRequest(BaseModel):
  is_pinned: Optional[bool] = None
  is_answered: Optional[bool] = None
  client_mutation_id: Optional[str] = None


class VotePollRequest(BaseModel):
  option_ids: List[str] = Field(..., min_length=1)
  client_mutation_id: Optional[str] = None
  base_version: Optional[int] = None


class CreateChecklistRequest(BaseModel):
  title: str = Field(..., min_length=1, max_length=200)
  items: List[str] = Field(..., min_length=1, max_length=50)
  client_mutation_id: Optional[str] = None


class ToggleChecklistItemRequest(BaseModel):
  completed: bool
  client_mutation_id: Optional[str] = None
  base_version: Optional[int] = None


class DeleteChecklistItemRequest(BaseModel):
  client_mutation_id: Optional[str] = None
  base_version: Optional[int] = None


class BillSplitItem(BaseModel):
  id: str
  name: str
  price: float = Field(..., ge=0)
  assigned_user_ids: List[str] = Field(default_factory=list)


class CreateBillSplitRequest(BaseModel):
  title: str = Field(..., min_length=1, max_length=200)
  currency: str = Field("USD", min_length=1, max_length=10)
  tax_amount: float = Field(0.0, ge=0)
  tip_amount: float = Field(0.0, ge=0)
  payer_id: Optional[str] = None
  items: List[BillSplitItem] = Field(default_factory=list)
  payment_methods: Optional[Dict[str, str]] = None
  client_mutation_id: Optional[str] = None


class UpdateBillItemClaimRequest(BaseModel):
  item_id: str
  user_id: Optional[str] = None
  client_mutation_id: Optional[str] = None


class SettleBillPaymentRequest(BaseModel):
  from_user_id: str
  to_user_id: str
  is_settled: bool = True
  client_mutation_id: Optional[str] = None


class TriviaOption(BaseModel):
  id: str
  text: str
  color: str = "blue"  # red, blue, yellow, green
  symbol: str = "◆"  # ▲, ◆, ●, ■


class TriviaQuestion(BaseModel):
  id: str
  question: str
  options: List[TriviaOption]
  correct_option_id: str
  explanation: Optional[str] = None


class CreateTriviaQuizRequest(BaseModel):
  title: str = Field(..., min_length=1, max_length=200)
  time_limit_seconds: int = Field(20, ge=5, le=120)
  questions: List[TriviaQuestion] = Field(..., min_length=1)
  client_mutation_id: Optional[str] = None


class SubmitTriviaAnswerRequest(BaseModel):
  question_id: str
  option_id: str
  elapsed_seconds: float = Field(0.0, ge=0.0)


class AdvanceTriviaRequest(BaseModel):
  action: str = Field("next", description="next, reveal, or end")


# Hackathon Demo Day & Project Expo
class SubmitProjectRequest(BaseModel):
  title: str = Field(..., min_length=1, max_length=150)
  tagline: str = Field(..., min_length=1, max_length=300)
  track: str = Field("Open Track", max_length=100)
  demo_url: Optional[str] = None
  repo_url: Optional[str] = None
  cover_image_url: Optional[str] = None
  team_members: List[str] = []
  client_mutation_id: Optional[str] = None


class JudgeProjectRequest(BaseModel):
  innovation_score: int = Field(..., ge=1, le=5)
  ui_ux_score: int = Field(..., ge=1, le=5)
  depth_score: int = Field(..., ge=1, le=5)
  feedback: Optional[str] = None


class UpvoteProjectRequest(BaseModel):
  client_mutation_id: Optional[str] = None


# Coffee & Food Run Aggregator
class StartFoodRunRequest(BaseModel):
  destination: str = Field(..., min_length=1, max_length=150)
  window_minutes: int = Field(15, ge=5, le=120)
  notes: Optional[str] = None
  client_mutation_id: Optional[str] = None


class SubmitFoodOrderItemRequest(BaseModel):
  item_name: str = Field(..., min_length=1, max_length=150)
  customizations: Optional[str] = None
  estimated_price: float = Field(0.0, ge=0.0)
  client_mutation_id: Optional[str] = None


class ToggleFoodItemPurchasedRequest(BaseModel):
  item_id: str
  is_purchased: bool = True


# Secret Santa & Mystery Pairing
class CreateSecretSantaRequest(BaseModel):
  title: str = Field(..., min_length=1, max_length=200)
  budget_limit: Optional[str] = Field(None, max_length=50)
  exchange_date: Optional[str] = Field(None, max_length=100)
  rules_note: Optional[str] = Field(None, max_length=500)
  my_wishlist: Optional[str] = Field(None, max_length=1000)
  client_mutation_id: Optional[str] = None


class JoinSecretSantaRequest(BaseModel):
  wishlist: Optional[str] = Field(None, max_length=1000)
  client_mutation_id: Optional[str] = None


# Pillar 12: Sponsor Lead Capture & Digital Swag Bag
class SponsorPerkItem(BaseModel):
  title: str = Field(..., min_length=1, max_length=150)
  code: Optional[str] = Field(None, max_length=100)
  link: Optional[str] = Field(None, max_length=500)
  description: Optional[str] = Field(None, max_length=300)


class CreateSponsorBoothRequest(BaseModel):
  name: str = Field(..., min_length=1, max_length=120)
  tier: str = Field("silver", description="title, gold, silver, community")
  logo_emoji: Optional[str] = Field(None, max_length=20)
  tagline: str = Field(..., min_length=1, max_length=250)
  description: Optional[str] = Field(None, max_length=1000)
  website_url: Optional[str] = Field(None, max_length=500)
  booth_location: Optional[str] = Field(None, max_length=120)
  perks: List[SponsorPerkItem] = []
  client_mutation_id: Optional[str] = None


class DropContactRequest(BaseModel):
  display_name: Optional[str] = Field(None, max_length=120)
  email: str = Field(..., min_length=3, max_length=200)
  linkedin_url: Optional[str] = Field(None, max_length=500)
  github_url: Optional[str] = Field(None, max_length=500)
  note: Optional[str] = Field(None, max_length=500)
  client_mutation_id: Optional[str] = None


class ClaimPerkRequest(BaseModel):
  perk_id: str
  client_mutation_id: Optional[str] = None


class SponsorLeadExportItem(BaseModel):
  user_id: str
  display_name: str
  email: str
  linkedin_url: Optional[str] = None
  github_url: Optional[str] = None
  note: Optional[str] = None
  dropped_at: str


class SponsorLeadsExportResponse(BaseModel):
  booth_id: str
  booth_name: str
  leads: List[SponsorLeadExportItem]
  total_count: int


class ArtifactResponse(BaseModel):
  id: str
  space_id: str
  type: str  # message, poll, checklist, file, question, bill_split, trivia_quiz, project_submission, food_run
  created_by: str
  version: int = 1
  status: str
  content: Dict[str, Any]
  created_at: datetime
  updated_at: datetime
  creator: EventActorInfo


class ArtifactListResponse(BaseModel):
  space_id: str
  artifacts: List[ArtifactResponse]
  total_count: int = 0
