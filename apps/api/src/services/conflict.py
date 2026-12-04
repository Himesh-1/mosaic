"""
Conflict Resolution & Concurrency Control Service for Mosaic.
Implements optimistic concurrency control (OCC), 3-way checklist merges,
commutative vote union, and tombstone semantics according to Phase 3 spec.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException, status


def make_version_conflict_error(
    entity_type: str,
    entity_id: str,
    current_version: int,
    base_version: int,
    current_state: Optional[Dict[str, Any]] = None,
    message: Optional[str] = None,
) -> HTTPException:
    """Builds a structured 409 Conflict HTTPException."""
    msg = (
        message
        or f"Version conflict on {entity_type} '{entity_id}': current version is {current_version}, base version was {base_version}."
    )
    return HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail={
            "code": "version_conflict",
            "message": msg,
            "details": {
                "entity_type": entity_type,
                "entity_id": entity_id,
                "current_version": current_version,
                "base_version": base_version,
                "current_state": current_state,
            },
        },
    )


def make_item_deleted_conflict_error(
    checklist_id: str,
    item_id: str,
    message: Optional[str] = None,
) -> HTTPException:
    """Builds a 409 Conflict when attempting to modify a tombstoned checklist item."""
    msg = message or f"Checklist item '{item_id}' in checklist '{checklist_id}' has already been deleted."
    return HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail={
            "code": "item_deleted_conflict",
            "message": msg,
            "details": {
                "checklist_id": checklist_id,
                "item_id": item_id,
            },
        },
    )


def apply_checklist_item_toggle(
    items: List[Dict[str, Any]],
    checklist_id: str,
    item_id: str,
    completed: bool,
    actor_id: str,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Applies a toggle to a checklist item, checking tombstone semantics.
    Returns (updated_items, toggled_item).
    Raises HTTPException(404) if item not found, or 409 if item is tombstoned.
    """
    new_items: List[Dict[str, Any]] = []
    toggled_item: Optional[Dict[str, Any]] = None

    for item in items:
        item_copy = dict(item)
        if item_copy.get("id") == item_id:
            if item_copy.get("is_deleted", False):
                raise make_item_deleted_conflict_error(checklist_id, item_id)
            item_copy["completed"] = completed
            item_copy["completed_by"] = actor_id if completed else None
            toggled_item = item_copy
        new_items.append(item_copy)

    if not toggled_item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Checklist item not found.")

    return new_items, toggled_item


def apply_checklist_item_deletion(
    items: List[Dict[str, Any]],
    checklist_id: str,
    item_id: str,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Marks a checklist item as deleted (tombstone).
    Returns (updated_items, tombstone_item).
    """
    new_items: List[Dict[str, Any]] = []
    tombstone_item: Optional[Dict[str, Any]] = None
    now_iso = datetime.now(timezone.utc).isoformat()

    for item in items:
        item_copy = dict(item)
        if item_copy.get("id") == item_id:
            item_copy["is_deleted"] = True
            item_copy["deleted_at"] = now_iso
            tombstone_item = item_copy
        new_items.append(item_copy)

    if not tombstone_item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Checklist item not found.")

    return new_items, tombstone_item


def merge_checklist_3way(
    current_items: List[Dict[str, Any]],
    base_items: List[Dict[str, Any]],
    incoming_items: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Performs a 3-way item-level merge for checklist items.
    Preserves tombstones; merges concurrent additions without duplicates;
    merges non-conflicting completed status.
    """
    base_map = {it["id"]: it for it in base_items if "id" in it}
    current_map = {it["id"]: it for it in current_items if "id" in it}
    merged_items: List[Dict[str, Any]] = []
    seen_ids = set()

    # 1. Process current items
    for cur_item in current_items:
        item_id = cur_item.get("id")
        if not item_id:
            continue
        seen_ids.add(item_id)
        cur_copy = dict(cur_item)

        # If it was marked deleted in current, keep tombstone
        if cur_copy.get("is_deleted", False):
            merged_items.append(cur_copy)
            continue

        # Check incoming counterpart
        incoming_counterpart = next((it for it in incoming_items if it.get("id") == item_id), None)
        if incoming_counterpart:
            # If incoming was deleted, mark deleted
            if incoming_counterpart.get("is_deleted", False):
                cur_copy["is_deleted"] = True
                cur_copy["deleted_at"] = incoming_counterpart.get("deleted_at") or datetime.now(timezone.utc).isoformat()
            else:
                # Merge completed status if incoming changed from base
                base_counterpart = base_map.get(item_id)
                if base_counterpart:
                    if incoming_counterpart.get("completed") != base_counterpart.get("completed"):
                        cur_copy["completed"] = incoming_counterpart.get("completed")
                        cur_copy["completed_by"] = incoming_counterpart.get("completed_by")
                else:
                    # No base, take incoming completed
                    cur_copy["completed"] = incoming_counterpart.get("completed", cur_copy.get("completed"))
        merged_items.append(cur_copy)

    # 2. Append new items from incoming that are not yet in current
    for inc_item in incoming_items:
        inc_id = inc_item.get("id")
        if inc_id and inc_id not in seen_ids:
            seen_ids.add(inc_id)
            merged_items.append(dict(inc_item))

    return merged_items


def apply_poll_vote_union(
    options: List[Dict[str, Any]],
    user_id: str,
    selected_option_ids: List[str],
    allow_multiple: bool,
) -> List[Dict[str, Any]]:
    """
    Applies a vote cleanly by updating this voter's selections without
    overwriting votes cast concurrently by other users.
    """
    updated_options: List[Dict[str, Any]] = []

    for opt in options:
        opt_copy = dict(opt)
        votes_set = set(opt_copy.get("votes", []))
        opt_id = opt_copy.get("id")

        if opt_id in selected_option_ids:
            votes_set.add(user_id)
        else:
            if not allow_multiple or opt_id not in selected_option_ids:
                votes_set.discard(user_id)

        opt_copy["votes"] = sorted(list(votes_set))
        updated_options.append(opt_copy)

    return updated_options
