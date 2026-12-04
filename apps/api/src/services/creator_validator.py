import hashlib
import json
from typing import Any, Dict, List, Set, Tuple

from apps.api.src.schemas.creator import (
    CreatorTemplateResponse,
    ValidationIssue,
    ValidationResult,
)

ALLOWED_ACTIONS: Set[str] = {
    "reveal_clue",
    "advance_stage",
    "award_points",
    "display_instruction",
    "start_countdown",
    "mark_checkpoint",
    "trigger_device_cue",
    "complete_game",
}

ALLOWED_OPERATORS: Set[str] = {"==", "!=", "<", "<=", ">", ">=", "in", "contains"}


def validate_game_configuration(stages: List[Dict[str, Any]], rules: List[Dict[str, Any]]) -> ValidationResult:
    errors: List[ValidationIssue] = []
    warnings: List[ValidationIssue] = []

    if not stages:
        errors.append(ValidationIssue(level="error", path="stages", message="A game must contain at least one stage."))
        return ValidationResult(is_valid=False, errors=errors, warnings=warnings)

    if len(stages) > 30:
        errors.append(ValidationIssue(level="error", path="stages", message="A game cannot exceed 30 stages."))

    stage_ids = set()
    challenge_ids = set()
    checkpoint_ids = set()

    for i, stage in enumerate(stages):
        s_id = stage.get("id")
        if not s_id:
            errors.append(ValidationIssue(level="error", path=f"stages[{i}].id", message="Stage ID is required."))
        elif s_id in stage_ids:
            errors.append(ValidationIssue(level="error", path=f"stages[{i}].id", message=f"Duplicate stage ID: '{s_id}'."))
        else:
            stage_ids.add(s_id)

        title = stage.get("title", "")
        if not title or len(title.strip()) == 0:
            errors.append(ValidationIssue(level="error", path=f"stages[{i}].title", message="Stage title is required."))
        elif len(title) > 200:
            errors.append(ValidationIssue(level="error", path=f"stages[{i}].title", message="Stage title cannot exceed 200 characters."))

        for j, ch in enumerate(stage.get("challenges", [])):
            c_id = ch.get("id")
            if not c_id:
                errors.append(ValidationIssue(level="error", path=f"stages[{i}].challenges[{j}].id", message="Challenge ID is required."))
            elif c_id in challenge_ids:
                errors.append(ValidationIssue(level="error", path=f"stages[{i}].challenges[{j}].id", message=f"Duplicate challenge ID: '{c_id}'."))
            else:
                challenge_ids.add(c_id)

        cp = stage.get("checkpoint")
        if cp:
            cp_id = cp.get("id")
            if not cp_id:
                errors.append(ValidationIssue(level="error", path=f"stages[{i}].checkpoint.id", message="Checkpoint ID is required."))
            elif cp_id in checkpoint_ids:
                errors.append(ValidationIssue(level="error", path=f"stages[{i}].checkpoint.id", message=f"Duplicate checkpoint ID: '{cp_id}'."))
            else:
                checkpoint_ids.add(cp_id)

    # Validate rules
    for k, rule in enumerate(rules):
        trigger = rule.get("trigger", {})
        event = trigger.get("event")
        if not event:
            errors.append(ValidationIssue(level="error", path=f"rules[{k}].trigger.event", message="Rule trigger event is required."))

        for c_idx, cond in enumerate(rule.get("conditions", [])):
            op = cond.get("operator")
            if op not in ALLOWED_OPERATORS:
                errors.append(
                    ValidationIssue(
                        level="error",
                        path=f"rules[{k}].conditions[{c_idx}].operator",
                        message=f"Operator '{op}' is not supported. Must be one of: {sorted(list(ALLOWED_OPERATORS))}.",
                    )
                )

        actions = rule.get("actions", [])
        if not actions:
            warnings.append(ValidationIssue(level="warning", path=f"rules[{k}].actions", message="Rule has no actions configured."))

        for a_idx, act in enumerate(actions):
            act_type = act.get("action_type")
            if act_type not in ALLOWED_ACTIONS:
                errors.append(
                    ValidationIssue(
                        level="error",
                        path=f"rules[{k}].actions[{a_idx}].action_type",
                        message=f"Action '{act_type}' is not allowed. Must be one of: {sorted(list(ALLOWED_ACTIONS))}.",
                    )
                )

            # Cycle detection: action cannot trigger the same event that fired this rule
            if act_type == "trigger_event" and act.get("event") == event:
                errors.append(
                    ValidationIssue(
                        level="error",
                        path=f"rules[{k}].actions[{a_idx}]",
                        message="Direct rule cycle detected: action triggers the exact same event as rule trigger.",
                    )
                )

    is_valid = len(errors) == 0
    return ValidationResult(is_valid=is_valid, errors=errors, warnings=warnings)


def compute_version_hash(title: str, stages: List[Dict[str, Any]], rules: List[Dict[str, Any]]) -> str:
    content_repr = json.dumps({"title": title, "stages": stages, "rules": rules}, sort_keys=True)
    return hashlib.sha256(content_repr.encode("utf-8")).hexdigest()[:16]


def get_all_creator_templates() -> List[CreatorTemplateResponse]:
    return [
        CreatorTemplateResponse(
            template_type="scavenger_hunt",
            name="Scavenger Hunt",
            description="Explore physical checkpoints, scan clues, and verify real-world waypoints.",
            category="physical_exploration",
            required_capabilities=["display", "sensors"],
            default_stages=[
                {
                    "id": "hunt-stage-1",
                    "title": "Town Plaza Landmark",
                    "order_index": 0,
                    "clue": "Search near the central clock or fountain.",
                    "challenges": [
                        {
                            "id": "hunt-c1",
                            "title": "Plaque Inscription",
                            "challenge_type": "text",
                            "question": "What is the four-digit year inscribed on the bronze plaque?",
                            "secret_answer": "1894",
                            "points": 50,
                            "clue": "Look below the crest.",
                        }
                    ],
                    "checkpoint": {
                        "id": "hunt-cp1",
                        "name": "Town Plaza",
                        "latitude": 37.7749,
                        "longitude": -122.4194,
                        "radius_meters": 50,
                    },
                }
            ],
            default_rules=[
                {
                    "id": "hunt-r1",
                    "trigger": {"event": "challenge_completed", "target_id": "hunt-c1"},
                    "conditions": [{"field": "points", "operator": ">=", "value": 50}],
                    "actions": [{"action_type": "complete_game"}],
                }
            ],
        ),
        CreatorTemplateResponse(
            template_type="mystery_trail",
            name="Mystery Trail",
            description="A detective narrative with staged clue reveals, suspects, and riddle solving.",
            category="narrative_mystery",
            required_capabilities=["display"],
            default_stages=[
                {
                    "id": "mystery-s1",
                    "title": "The Ciphered Letter",
                    "order_index": 0,
                    "clue": "The letter was sealed with red wax under the fireplace.",
                    "challenges": [
                        {
                            "id": "mystery-c1",
                            "title": "Decipher the Seal",
                            "challenge_type": "text",
                            "question": "Unscramble the initials on the ring: 'N-E-M-O'",
                            "secret_answer": "OMEN",
                            "points": 40,
                            "clue": "An ancient harbinger.",
                        }
                    ],
                }
            ],
            default_rules=[],
        ),
        CreatorTemplateResponse(
            template_type="trivia_trail",
            name="Trivia Trail",
            description="Fast-paced group trivia challenge with multiple choice questions and instant scoring.",
            category="knowledge_quiz",
            required_capabilities=["display"],
            default_stages=[
                {
                    "id": "trivia-s1",
                    "title": "Pop Culture & History",
                    "order_index": 0,
                    "challenges": [
                        {
                            "id": "trivia-c1",
                            "title": "First Moon Landing",
                            "challenge_type": "multiple_choice",
                            "question": "Which mission landed the first humans on the Moon?",
                            "options": ["Apollo 8", "Apollo 11", "Apollo 13", "Gemini 4"],
                            "secret_answer": "Apollo 11",
                            "points": 25,
                        }
                    ],
                }
            ],
            default_rules=[],
        ),
        CreatorTemplateResponse(
            template_type="team_competition",
            name="Team Competition",
            description="Head-to-head multiplayer race between teams with synchronized buzzer prompts.",
            category="multiplayer_battle",
            required_capabilities=["display", "vibrate", "audio"],
            default_stages=[
                {
                    "id": "team-s1",
                    "title": "Relay Sprint",
                    "order_index": 0,
                    "clue": "Both teams race to submit their station secret.",
                    "challenges": [
                        {
                            "id": "team-c1",
                            "title": "Station Baton Code",
                            "challenge_type": "text",
                            "question": "Enter the passkey printed on the station flag.",
                            "secret_answer": "VICTORY",
                            "points": 100,
                        }
                    ],
                }
            ],
            default_rules=[
                {
                    "id": "team-r1",
                    "trigger": {"event": "challenge_completed", "target_id": "team-c1"},
                    "conditions": [{"field": "points", "operator": ">=", "value": 100}],
                    "actions": [{"action_type": "trigger_device_cue", "cue": "audio_chime"}],
                }
            ],
        ),
        CreatorTemplateResponse(
            template_type="multi_stage_adventure",
            name="Multi-Stage Adventure",
            description="Multi-chapter quest with branching narrative choices, items, and unlockable paths.",
            category="adventure_rpg",
            required_capabilities=["display"],
            default_stages=[
                {
                    "id": "adv-s1",
                    "title": "Chapter 1: The Crossroads",
                    "order_index": 0,
                    "clue": "Two paths diverge in a twilight wood.",
                    "challenges": [
                        {
                            "id": "adv-c1",
                            "title": "Riddle of the Sphinx",
                            "challenge_type": "text",
                            "question": "What runs but never walks, has a mouth but never talks?",
                            "secret_answer": "river",
                            "points": 30,
                        }
                    ],
                }
            ],
            default_rules=[],
        ),
        CreatorTemplateResponse(
            template_type="photo_challenge",
            name="Photo Challenge",
            description="Capture creative photos of real-world objects and vote on best submissions.",
            category="creative_media",
            required_capabilities=["display", "sensors"],
            default_stages=[
                {
                    "id": "photo-s1",
                    "title": "Urban Shadows",
                    "order_index": 0,
                    "clue": "Find an interesting architectural shadow pattern.",
                    "challenges": [
                        {
                            "id": "photo-c1",
                            "title": "Geometric Silhouette",
                            "challenge_type": "text",
                            "question": "Describe the pattern you discovered.",
                            "secret_answer": "done",
                            "points": 50,
                        }
                    ],
                }
            ],
            default_rules=[],
        ),
    ]
