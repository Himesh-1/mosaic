import logging
from typing import Any, Dict, List, Optional, Tuple

from apps.api.src.schemas.reality import (
    ChallengeDefinition,
    CheckpointDef,
    RealityRule,
    RuleAction,
    RuleCondition,
    RuleTrigger,
    StageDefinition,
)

logger = logging.getLogger("mosaic.reality_engine")

MAX_EVALUATION_DEPTH = 3


def extract_context_value(context: Dict[str, Any], path: str) -> Any:
    """Extract a value from nested dict context using dot notation."""
    parts = path.split(".")
    curr = context
    for p in parts:
        if isinstance(curr, dict) and p in curr:
            curr = curr[p]
        else:
            return None
    return curr


def evaluate_condition(cond: RuleCondition, context: Dict[str, Any]) -> bool:
    """Evaluate a single typed condition against the context."""
    val = extract_context_value(context, cond.field)
    op = cond.operator
    expected = cond.value

    try:
        if op == "equals":
            if isinstance(expected, bool):
                return bool(val) == expected
            if isinstance(val, (int, float)) and isinstance(expected, (int, float)):
                return float(val) == float(expected)
            return str(val).lower() == str(expected).lower()

        elif op == "not_equals":
            if isinstance(expected, bool):
                return bool(val) != expected
            return str(val).lower() != str(expected).lower()

        elif op == "greater_than":
            if val is None:
                return False
            return float(val) > float(expected)

        elif op == "greater_than_or_equal":
            if val is None:
                return False
            return float(val) >= float(expected)

        elif op == "contains":
            if val is None:
                return False
            if isinstance(val, list):
                return expected in val
            return str(expected).lower() in str(val).lower()

        elif op == "in":
            if expected is None:
                return False
            if isinstance(expected, list):
                return val in expected or str(val).lower() in [str(x).lower() for x in expected]
            return str(val).lower() in str(expected).lower()

    except (ValueError, TypeError) as exc:
        logger.debug(f"Condition evaluation failed for {cond.field} {op} {expected}: {exc}")
        return False

    return False


def evaluate_rules(
    rules: List[RealityRule],
    trigger_type: str,
    context: Dict[str, Any],
    depth: int = 0,
) -> List[RuleAction]:
    """Evaluate active rules against a trigger and context with loop safeguards."""
    if depth >= MAX_EVALUATION_DEPTH:
        logger.warning(f"RealityEngine maximum evaluation depth {MAX_EVALUATION_DEPTH} reached; bounding loop.")
        return []

    actions_to_execute: List[RuleAction] = []

    for rule in rules:
        if not rule.is_enabled:
            continue

        if rule.trigger.trigger_type != trigger_type:
            continue

        # Check all conditions (AND conjunction)
        all_matched = True
        for cond in rule.conditions:
            if not evaluate_condition(cond, context):
                all_matched = False
                break

        if all_matched:
            logger.info(f"RealityEngine rule matched: {rule.name} ({rule.id}) on trigger {trigger_type}")
            actions_to_execute.extend(rule.actions)

    return actions_to_execute


# --- Default Game Template Generators ---

def get_default_mystery_trail() -> Tuple[List[StageDefinition], List[RealityRule]]:
    """Builds a rich, multi-stage Mystery Trail IRL experience."""
    stages = [
        StageDefinition(
            stage_index=0,
            title="Stage 1: The Arrival Cipher",
            description="A strange parchment was discovered near the entrance.",
            clue="Inspect the message board by the gate where travelers arrive.",
            challenges=[
                ChallengeDefinition(
                    id="challenge-0-1",
                    title="The Musical Key Riddle",
                    challenge_type="text",
                    question="I have eighty-eight keys, yet cannot unlock a single door. What am I?",
                    secret_answer="piano",
                    points=20,
                    clue="Think of music and keys made of ivory.",
                )
            ],
            checkpoint=CheckpointDef(
                id="cp-0",
                name="Basecamp Arrival Pavilion",
                instructions="Gather near the main entrance arch.",
                clue_revealed_on_checkin="The music leads into the library corridors.",
            ),
            required_challenges_count=1,
        ),
        StageDefinition(
            stage_index=1,
            title="Stage 2: The Founders' Secret",
            description="Uncover the foundation date etched into stone.",
            clue="Search for the stone marker near the courtyard gardens.",
            challenges=[
                ChallengeDefinition(
                    id="challenge-1-1",
                    title="The Founding Year",
                    challenge_type="choice",
                    question="What milestone year is inscribed at the base of the sundial?",
                    options=["1998", "2012", "2026", "2030"],
                    secret_answer="2026",
                    points=30,
                    clue="It is the year Mosaic was born.",
                )
            ],
            checkpoint=CheckpointDef(
                id="cp-1",
                name="Sundial Garden Checkpoint",
                instructions="Find the stone sundial in the central lawn.",
                clue_revealed_on_checkin="The final assembly point awaits at the pavilion.",
            ),
            required_challenges_count=1,
        ),
        StageDefinition(
            stage_index=2,
            title="Stage 3: The Grand Assembly",
            description="The final test of group unity.",
            clue="The organizer holds the final passcode at the celebration hall.",
            challenges=[
                ChallengeDefinition(
                    id="challenge-2-1",
                    title="The Victory Passphrase",
                    challenge_type="text",
                    question="Speak the word that unites all Mosaic creators.",
                    secret_answer="together",
                    points=50,
                    clue="It means cooperating as one temporary system.",
                )
            ],
            checkpoint=CheckpointDef(
                id="cp-2",
                name="Celebration Amphitheater",
                instructions="All members assemble on the main stage.",
                clue_revealed_on_checkin="You have completed the Mystery of Mosaic!",
            ),
            required_challenges_count=1,
        ),
    ]

    rules = [
        RealityRule(
            id="rule-unlock-stage-on-correct",
            name="Advance Stage on Correct Answer",
            trigger=RuleTrigger(trigger_type="challenge.submitted"),
            conditions=[
                RuleCondition(field="submission.is_correct", operator="equals", value=True)
            ],
            actions=[
                RuleAction(action_type="unlock_stage", params={"advance": 1}),
                RuleAction(action_type="award_points", params={"points": 20}),
            ],
            is_enabled=True,
        ),
        RealityRule(
            id="rule-reveal-clue-on-checkpoint",
            name="Reveal Clue on Checkpoint Arrival",
            trigger=RuleTrigger(trigger_type="checkpoint.checked_in"),
            conditions=[
                RuleCondition(field="checkpoint.verified", operator="equals", value=True)
            ],
            actions=[
                RuleAction(action_type="reveal_clue", params={}),
                RuleAction(action_type="award_points", params={"points": 10}),
            ],
            is_enabled=True,
        ),
        RealityRule(
            id="rule-complete-on-final-stage",
            name="Complete Game on Final Stage Resolution",
            trigger=RuleTrigger(trigger_type="stage.completed"),
            conditions=[
                RuleCondition(field="stage.is_final", operator="equals", value=True)
            ],
            actions=[
                RuleAction(action_type="complete_game", params={}),
                RuleAction(action_type="broadcast_announcement", params={"text": "The Mystery Trail has been completed!"}),
            ],
            is_enabled=True,
        ),
    ]

    return stages, rules


def get_default_scavenger_hunt() -> Tuple[List[StageDefinition], List[RealityRule]]:
    """Builds a Scavenger Hunt template."""
    stages = [
        StageDefinition(
            stage_index=0,
            title="Station Alpha: Supply Check",
            description="Find the first survival cache.",
            challenges=[
                ChallengeDefinition(
                    id="sh-0-1",
                    title="Compass Heading",
                    challenge_type="text",
                    question="Which direction does the sun set? (west)",
                    secret_answer="west",
                    points=15,
                )
            ],
            checkpoint=CheckpointDef(id="cp-sh-0", name="Trailhead Station"),
            required_challenges_count=1,
        ),
        StageDefinition(
            stage_index=1,
            title="Station Beta: Landmark Photo",
            description="Reach the observation ridge.",
            challenges=[
                ChallengeDefinition(
                    id="sh-1-1",
                    title="Summit Landmark",
                    challenge_type="choice",
                    question="What color is the trail marker ribbon?",
                    options=["Blue", "Red", "Yellow", "Orange"],
                    secret_answer="Yellow",
                    points=25,
                )
            ],
            checkpoint=CheckpointDef(id="cp-sh-1", name="Observation Ridge"),
            required_challenges_count=1,
        ),
    ]

    rules = [
        RealityRule(
            id="rule-sh-advance",
            name="Scavenger Advance",
            trigger=RuleTrigger(trigger_type="challenge.submitted"),
            conditions=[
                RuleCondition(field="submission.is_correct", operator="equals", value=True)
            ],
            actions=[
                RuleAction(action_type="unlock_stage", params={"advance": 1}),
                RuleAction(action_type="award_points", params={"points": 20}),
            ],
            is_enabled=True,
        )
    ]

    return stages, rules


def get_default_trivia_trail() -> Tuple[List[StageDefinition], List[RealityRule]]:
    """Builds a Trivia Trail template."""
    stages = [
        StageDefinition(
            stage_index=0,
            title="Round 1: Group History",
            description="Warm up questions.",
            challenges=[
                ChallengeDefinition(
                    id="tt-0-1",
                    title="Team Founded Year",
                    challenge_type="choice",
                    question="What year did the team start?",
                    options=["2024", "2025", "2026"],
                    secret_answer="2026",
                    points=10,
                )
            ],
            required_challenges_count=1,
        ),
        StageDefinition(
            stage_index=1,
            title="Round 2: General Knowledge",
            description="Advanced trivia.",
            challenges=[
                ChallengeDefinition(
                    id="tt-1-1",
                    title="Solar Planet",
                    challenge_type="choice",
                    question="Which is the largest planet?",
                    options=["Mars", "Earth", "Jupiter", "Saturn"],
                    secret_answer="Jupiter",
                    points=20,
                )
            ],
            required_challenges_count=1,
        ),
    ]

    rules = [
        RealityRule(
            id="rule-tt-advance",
            name="Trivia Advance",
            trigger=RuleTrigger(trigger_type="challenge.submitted"),
            conditions=[
                RuleCondition(field="submission.is_correct", operator="equals", value=True)
            ],
            actions=[
                RuleAction(action_type="unlock_stage", params={"advance": 1}),
                RuleAction(action_type="award_points", params={"points": 15}),
            ],
            is_enabled=True,
        )
    ]

    return stages, rules
