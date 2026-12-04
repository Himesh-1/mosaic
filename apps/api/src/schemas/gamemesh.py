from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class GameMeshParticipant(BaseModel):
    user_id: str
    display_name: str
    team: Optional[str] = None
    role: Optional[str] = "player"
    score: int = 0
    status: str = "active"
    device_id: Optional[str] = None
    last_active_at: datetime


class CreateGameMeshSessionRequest(BaseModel):
    game_id: str = Field(..., description="ID of the published game")
    game_version: str = Field("v1.0", max_length=20)
    title: str = Field(..., min_length=1, max_length=200)
    team_mode: bool = False
    teams: Optional[List[str]] = Field(default_factory=lambda: ["Red Team", "Blue Team"])


class JoinGameMeshSessionRequest(BaseModel):
    team: Optional[str] = None
    role: Optional[str] = "player"
    device_id: Optional[str] = None


class GameMeshActionRequest(BaseModel):
    action_type: str = Field(..., description="submit_answer, checkpoint_checkin, buzzer_press, trigger_clue")
    target_id: Optional[str] = Field(None, description="challenge_id or checkpoint_id")
    payload: Dict[str, Any] = Field(default_factory=dict)
    client_mutation_id: Optional[str] = None


class GameMeshActionOutcome(BaseModel):
    success: bool
    message: str
    points_awarded: int = 0
    new_stage_unlocked: bool = False
    unlocked_stage_id: Optional[str] = None
    unlocked_clue: Optional[str] = None


class GameMeshSessionResponse(BaseModel):
    id: str
    space_id: str
    game_id: str
    game_version: str
    title: str
    status: str = "preparing"  # preparing, active, paused, completed, cancelled
    host_user_id: str
    team_mode: bool = False
    state_version: int = 1
    current_stage_id: Optional[str] = None
    current_stage_index: int = 0
    participants: List[GameMeshParticipant] = Field(default_factory=list)
    team_scores: Dict[str, int] = Field(default_factory=dict)
    unlocked_clues: List[str] = Field(default_factory=list)
    created_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class ReconcileGameMeshRequest(BaseModel):
    known_state_version: int = Field(0, ge=0)


class ReconcileGameMeshResponse(BaseModel):
    is_in_sync: bool
    state_version: int
    session: GameMeshSessionResponse
    missed_events: List[Dict[str, Any]] = Field(default_factory=list)


class UpdateGameMeshStatusRequest(BaseModel):
    status: str = Field(..., description="active, paused, completed, cancelled")
