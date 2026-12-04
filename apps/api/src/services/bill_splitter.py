from typing import Any, Dict, List, Optional


def calculate_bill_settlements(
    items: List[Dict[str, Any]],
    tax_amount: float,
    tip_amount: float,
    payer_id: str,
    members_dict: Dict[str, str],
    existing_settlements: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Computes exact per-person breakdown and the minimal debt-settlement transactions.
    """
    subtotal = sum(float(item.get("price", 0.0)) for item in items)
    tax_tip_total = float(tax_amount) + float(tip_amount)
    total_bill = round(subtotal + tax_tip_total, 2)

    # 1. Calculate per-user subtotal
    user_subtotals: Dict[str, float] = {uid: 0.0 for uid in members_dict}
    for item in items:
        price = float(item.get("price", 0.0))
        assigned = item.get("assigned_user_ids", [])
        if not assigned:
            # If item is unclaimed, split evenly across all members
            assigned = list(members_dict.keys())
        if assigned:
            share = price / len(assigned)
            for uid in assigned:
                user_subtotals[uid] = user_subtotals.get(uid, 0.0) + share

    # 2. Allocate tax and tip proportionally
    tax_tip_ratio = (tax_tip_total / subtotal) if subtotal > 0 else 0.0
    user_breakdowns: Dict[str, Dict[str, Any]] = {}
    net_balances: Dict[str, float] = {}

    all_user_ids = set(list(user_subtotals.keys()) + [payer_id])
    for uid in all_user_ids:
        sub = round(user_subtotals.get(uid, 0.0), 2)
        allocated_tax_tip = round(sub * tax_tip_ratio, 2)
        total_owed = round(sub + allocated_tax_tip, 2)
        paid = total_bill if uid == payer_id else 0.0
        net = round(paid - total_owed, 2)

        user_breakdowns[uid] = {
            "user_id": uid,
            "display_name": members_dict.get(uid, "Member"),
            "subtotal": sub,
            "tax_and_tip": allocated_tax_tip,
            "total_owed": total_owed,
            "paid": paid,
            "net_balance": net,
        }
        net_balances[uid] = net

    # 3. Debt Minimization Algorithm (Greedy matching of max debtor with max creditor)
    debtors = [[uid, -bal] for uid, bal in net_balances.items() if bal < -0.01]
    creditors = [[uid, bal] for uid, bal in net_balances.items() if bal > 0.01]

    # Sort descending by debt / credit magnitude
    debtors.sort(key=lambda x: x[1], reverse=True)
    creditors.sort(key=lambda x: x[1], reverse=True)

    # Existing settled status map
    settled_map = {}
    if existing_settlements:
        for s in existing_settlements:
            key = f"{s.get('from_user_id')}_{s.get('to_user_id')}"
            settled_map[key] = s.get("is_settled", False)

    settlements: List[Dict[str, Any]] = []
    i, j = 0, 0
    while i < len(debtors) and j < len(creditors):
        d_uid, d_amt = debtors[i]
        c_uid, c_amt = creditors[j]

        transfer_amt = min(d_amt, c_amt)
        if transfer_amt > 0.009:
            pair_key = f"{d_uid}_{c_uid}"
            is_settled = settled_map.get(pair_key, False)
            settlements.append({
                "from_user_id": d_uid,
                "from_user_name": members_dict.get(d_uid, "Member"),
                "to_user_id": c_uid,
                "to_user_name": members_dict.get(c_uid, "Payer"),
                "amount": round(transfer_amt, 2),
                "is_settled": is_settled,
            })

        debtors[i][1] -= transfer_amt
        creditors[j][1] -= transfer_amt

        if debtors[i][1] <= 0.01:
            i += 1
        if creditors[j][1] <= 0.01:
            j += 1

    return {
        "subtotal": round(subtotal, 2),
        "tax_amount": float(tax_amount),
        "tip_amount": float(tip_amount),
        "total_amount": total_bill,
        "payer_id": payer_id,
        "payer_name": members_dict.get(payer_id, "Payer"),
        "user_breakdowns": list(user_breakdowns.values()),
        "settlements": settlements,
    }
