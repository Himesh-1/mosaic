from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


# --- RealityEngine Rule Schemas ---

class RuleTrigger(BaseModel):
    trigger_type: str = Field(
        ...,
        description="Event or action trigger type (e.g. challenge.submitted, checkpoint.checked_in, task.completed, game.started, stage.completed, poll.closed, organizer.confirmed)",
    )
    params: Dict[str, Any] = Field(default_factory=dict)


class RuleCondition(BaseModel):
    field: str = Field(
        ...,
        description="Field path to evaluate (e.g. submission.is_correct, stage.current_index, progress.score, checkpoint.id)",
    )
    operator: str = Field(
        ...,
        pattern="^(equals|not_equals|greater_than|greater_than_or_equal|contains|in)$",
        description="Allowed comparison operator",
    )
    value: Any = Field(..., description="Expected value to compare against")


class RuleAction(BaseModel):
    action_type: str = Field(
        ...,
        pattern="^(unlock_stage|reveal_clue|award_points|broadcast_announcement|complete_game)$",
        description="Allowlisted action to execute",
    )
    params: Dict[str, Any] = Field(default_factory=dict)


class RealityRule(BaseModel):
    id: str
    name: str
    trigger: RuleTrigger
    conditions: List[RuleCondition] = Field(default_factory=list)
    actions: List[RuleAction] = Field(default_factory=list)
    is_enabled: bool = True


# --- Challenges & Checkpoints Schemas ---

class ChallengeDefinition(BaseModel):
    id: str
    title: str
    challenge_type: str = Field("text", pattern="^(text|choice|manual|checkpoint)$")
    question: str
    options: Optional[List[str]] = None
    secret_answer: Optional[str] = None  # Authoritative answer kept private on server
    points: int = 10
    clue: Optional[str] = None


class ChallengePublic(BaseModel):
    id: str
    title: str
    challenge_type: str
    question: str
    options: Optional[List[str]] = None
    points: int = 10
    clue: Optional[str] = None


class CheckpointDef(BaseModel):
    id: str
    name: str
    instructions: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    radius_meters: Optional[int] = 100
    clue_revealed_on_checkin: Optional[str] = None


class StageDefinition(BaseModel):
    stage_index: int
    title: str
    description: Optional[str] = None
    clue: Optional[str] = None
    challenges: List[ChallengeDefinition] = Field(default_factory=list)
    checkpoint: Optional[CheckpointDef] = None
    required_challenges_count: int = 1


class StagePublic(BaseModel):
    stage_index: int
    title: str
    description: Optional[str] = None
    clue: Optional[str] = None
    challenges: List[ChallengePublic] = Field(default_factory=list)
    checkpoint: Optional[CheckpointDef] = None
    required_challenges_count: int = 1


# --- Game Engine Requests & Responses ---

class CreateGameRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)
    template: str = Field("mystery_trail", pattern="^(mystery_trail|scavenger_hunt|trivia_trail|custom)$")
    stages: List[StageDefinition] = Field(default_factory=list)
    rules: List[RealityRule] = Field(default_factory=list)
    mode: str = Field("shared", pattern="^(individual|shared)$")
    client_mutation_id: Optional[str] = None


class UpdateGameRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)
    stages: Optional[List[StageDefinition]] = None
    rules: Optional[List[RealityRule]] = None
    status: Optional[str] = Field(None, pattern="^(draft|active|paused|completed|cancelled)$")
    client_mutation_id: Optional[str] = None


class GameResponse(BaseModel):
    id: str
    space_id: str
    title: str
    description: Optional[str] = None
    template: str
    status: str
    mode: str
    stage_count: int = 0
    stages: List[StagePublic]
    rules: List[RealityRule]
    created_by: str
    created_at: datetime
    updated_at: datetime


class SubmitChallengeRequest(BaseModel):
    challenge_id: str
    answer: str
    client_mutation_id: Optional[str] = None


class SubmitChallengeResponse(BaseModel):
    challenge_id: str
    is_correct: bool
    points_awarded: int
    message: str
    stage_unlocked: bool = False
    new_stage_index: Optional[int] = None
    revealed_clue: Optional[str] = None
    game_completed: bool = False


class CheckinCheckpointRequest(BaseModel):
    checkpoint_id: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    manual_fallback: bool = False
    client_mutation_id: Optional[str] = None


class CheckinCheckpointResponse(BaseModel):
    checkpoint_id: str
    verified: bool
    verification_method: str  # gps or manual
    message: str
    revealed_clue: Optional[str] = None
    stage_unlocked: bool = False
    new_stage_index: Optional[int] = None


class GameProgressResponse(BaseModel):
    game_id: str
    participant_id: str
    participant_name: str
    current_stage_index: int
    completed_challenge_ids: List[str]
    verified_checkpoint_ids: List[str]
    score: int
    status: str  # in_progress, completed
    completed_at: Optional[datetime] = None


class LeaderboardEntry(BaseModel):
    participant_id: str
    participant_name: str
    score: int
    current_stage_index: int
    completed_at: Optional[datetime] = None
