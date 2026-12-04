import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_bill_split_lifecycle_and_settlement(client: AsyncClient):
    # 1. Register User & Host
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "billhost@example.com",
            "password": "secure_password_123",
            "display_name": "Maya Host",
        },
    )
    assert reg_res.status_code == 201
    host_user = reg_res.json()["user"]
    host_id = host_user["id"]

    # 2. Create Space
    space_res = await client.post(
        "/api/v1/spaces",
        json={"title": "Weekend Road Trip & Food", "template": "social"},
    )
    assert space_res.status_code == 201
    space_id = space_res.json()["id"]

    # 3. Create a Bill Split
    bill_payload = {
        "title": "Road Trip Gas & Diner",
        "currency": "USD",
        "tax_amount": 10.0,
        "tip_amount": 15.0,
        "payer_id": host_id,
        "items": [
            {"id": "item-gas", "name": "Highway Petrol", "price": 40.0, "assigned_user_ids": [host_id]},
            {"id": "item-food", "name": "Diner Pancakes & Coffee", "price": 35.0, "assigned_user_ids": []},
        ],
        "payment_methods": {
            "venmo": "mayahost",
            "upi_id": "maya@okhdfc",
        },
    }

    create_res = await client.post(
        f"/api/v1/spaces/{space_id}/bills",
        json=bill_payload,
        headers={"X-Client-Mutation-Id": "mut-bill-100"},
    )
    assert create_res.status_code == 201, create_res.text
    bill_data = create_res.json()
    assert bill_data["type"] == "bill_split"
    assert bill_data["content"]["title"] == "Road Trip Gas & Diner"
    assert bill_data["content"]["subtotal"] == 75.0
    assert bill_data["content"]["total_amount"] == 100.0
    bill_id = bill_data["id"]

    # 4. Toggle claim on item-food
    claim_res = await client.post(
        f"/api/v1/spaces/{space_id}/bills/{bill_id}/claim",
        json={"item_id": "item-food"},
    )
    assert claim_res.status_code == 200, claim_res.text
    claim_data = claim_res.json()
    food_item = next(it for it in claim_data["content"]["items"] if it["id"] == "item-food")
    assert host_id in food_item["assigned_user_ids"]

    # 5. List artifacts to verify bill_split appears
    list_res = await client.get(
        f"/api/v1/spaces/{space_id}/artifacts?type=bill_split",
    )
    assert list_res.status_code == 200
    assert len(list_res.json()["artifacts"]) >= 1

    # 6. Delete bill split
    del_res = await client.delete(
        f"/api/v1/spaces/{space_id}/bills/{bill_id}",
    )
    assert del_res.status_code == 204
