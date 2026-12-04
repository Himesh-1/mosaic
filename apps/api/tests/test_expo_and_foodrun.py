import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_project_expo_lifecycle(client: AsyncClient):
    # 1. Register Host & Judge
    reg_host = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "expomaster@example.com",
            "password": "secure_password_123",
            "display_name": "Demo Host Sarah",
        },
    )
    assert reg_host.status_code == 201

    # 2. Create Space
    space_res = await client.post(
        "/api/v1/spaces",
        json={"title": "AI & Web3 Hackathon 2026", "template": "hackathon"},
    )
    assert space_res.status_code == 201
    space_id = space_res.json()["id"]

    # 3. Submit Project
    project_payload = {
        "title": "Mosaic P2P Sync Engine",
        "tagline": "Ephemeral zero-install collaboration for real-world groups",
        "track": "AI / Agents",
        "demo_url": "https://mosaic.app/demo",
        "repo_url": "https://github.com/mosaic/mosaic",
        "team_members": ["Sarah", "Alex", "David"],
    }
    submit_res = await client.post(
        f"/api/v1/spaces/{space_id}/projects",
        json=project_payload,
    )
    assert submit_res.status_code == 201, submit_res.text
    project_data = submit_res.json()
    assert project_data["type"] == "project_submission"
    assert project_data["content"]["title"] == "Mosaic P2P Sync Engine"
    project_id = project_data["id"]

    # 4. Upvote Project
    upvote_res = await client.post(
        f"/api/v1/spaces/{space_id}/projects/{project_id}/upvote",
    )
    assert upvote_res.status_code == 200
    assert upvote_res.json()["content"]["upvote_count"] == 1

    # 5. Judge Project (5 innovation, 4 ui/ux, 5 depth -> avg 4.67)
    judge_res = await client.post(
        f"/api/v1/spaces/{space_id}/projects/{project_id}/judge",
        json={
            "innovation_score": 5,
            "ui_ux_score": 4,
            "depth_score": 5,
            "feedback": "Outstanding zero-app-install architecture and tactile UI!",
        },
    )
    assert judge_res.status_code == 200, judge_res.text
    content = judge_res.json()["content"]
    assert content["overall_score"] == 4.67
    assert len(content["judging"]) == 1

    # 6. Delete Project
    del_res = await client.delete(f"/api/v1/spaces/{space_id}/projects/{project_id}")
    assert del_res.status_code == 204


@pytest.mark.asyncio
async def test_coffee_and_food_run_lifecycle(client: AsyncClient):
    # 1. Register User
    reg_user = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "baristarunner@example.com",
            "password": "secure_password_123",
            "display_name": "Coffee Runner Ken",
        },
    )
    assert reg_user.status_code == 201

    # 2. Create Space
    space_res = await client.post(
        "/api/v1/spaces",
        json={"title": "Design Studio Afternoon", "template": "social"},
    )
    assert space_res.status_code == 201
    space_id = space_res.json()["id"]

    # 3. Start Food Run
    food_run_payload = {
        "destination": "Starbucks Reserve",
        "window_minutes": 15,
        "notes": "Grabbing coffees and pastries before the 3pm sync!",
    }
    start_res = await client.post(
        f"/api/v1/spaces/{space_id}/foodruns",
        json=food_run_payload,
    )
    assert start_res.status_code == 201, start_res.text
    food_run_data = start_res.json()
    assert food_run_data["type"] == "food_run"
    assert food_run_data["content"]["destination"] == "Starbucks Reserve"
    foodrun_id = food_run_data["id"]

    # 4. Submit Order Items
    order1_res = await client.post(
        f"/api/v1/spaces/{space_id}/foodruns/{foodrun_id}/order",
        json={
            "item_name": "Iced Oat Milk Latte",
            "customizations": "Extra espresso shot, less ice",
            "estimated_price": 6.50,
        },
    )
    assert order1_res.status_code == 200
    content1 = order1_res.json()["content"]
    assert len(content1["items"]) == 1
    assert content1["total_estimated_cost"] == 6.50
    item1_id = content1["items"][0]["id"]

    order2_res = await client.post(
        f"/api/v1/spaces/{space_id}/foodruns/{foodrun_id}/order",
        json={
            "item_name": "Almond Croissant",
            "customizations": "Warmed up",
            "estimated_price": 4.50,
        },
    )
    assert order2_res.status_code == 200
    content2 = order2_res.json()["content"]
    assert len(content2["items"]) == 2
    assert content2["total_estimated_cost"] == 11.00

    # 5. Check off purchased item
    toggle_res = await client.patch(
        f"/api/v1/spaces/{space_id}/foodruns/{foodrun_id}/items/{item1_id}",
        json={"item_id": item1_id, "is_purchased": True},
    )
    assert toggle_res.status_code == 200
    toggled_item = next(it for it in toggle_res.json()["content"]["items"] if it["id"] == item1_id)
    assert toggled_item["is_purchased"] is True

    # 6. Delete Food Run
    del_res = await client.delete(f"/api/v1/spaces/{space_id}/foodruns/{foodrun_id}")
    assert del_res.status_code == 204
