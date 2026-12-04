import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_trivia_quiz_lifecycle(client: AsyncClient):
    # 1. Register Host
    reg_host = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "triviaking@example.com",
            "password": "secure_password_123",
            "display_name": "Quiz Master Alex",
        },
    )
    assert reg_host.status_code == 201
    host = reg_host.json()["user"]
    host_id = host["id"]

    # 2. Create Space
    space_res = await client.post(
        "/api/v1/spaces",
        json={"title": "Pub Trivia Night", "template": "social"},
    )
    assert space_res.status_code == 201
    space_id = space_res.json()["id"]

    # 3. Create Trivia Quiz Artifact
    quiz_payload = {
        "title": "Internet History & Memes",
        "time_limit_seconds": 20,
        "questions": [
            {
                "id": "q1",
                "question": "In what year was the first Web page launched by Tim Berners-Lee?",
                "options": [
                    {"id": "opt-1", "text": "1983", "color": "red", "symbol": "▲"},
                    {"id": "opt-2", "text": "1991", "color": "blue", "symbol": "◆"},
                    {"id": "opt-3", "text": "1995", "color": "yellow", "symbol": "●"},
                    {"id": "opt-4", "text": "2000", "color": "green", "symbol": "■"},
                ],
                "correct_option_id": "opt-2",
                "explanation": "Tim Berners-Lee launched the first website on August 6, 1991 at CERN.",
            },
            {
                "id": "q2",
                "question": "What protocol powers direct browser-to-browser media streaming?",
                "options": [
                    {"id": "opt-a", "text": "HTTP/2", "color": "red", "symbol": "▲"},
                    {"id": "opt-b", "text": "FTP", "color": "blue", "symbol": "◆"},
                    {"id": "opt-c", "text": "WebRTC", "color": "yellow", "symbol": "●"},
                    {"id": "opt-d", "text": "SMTP", "color": "green", "symbol": "■"},
                ],
                "correct_option_id": "opt-c",
                "explanation": "WebRTC provides real-time peer-to-peer audio, video, and data channels.",
            },
        ],
    }

    create_res = await client.post(
        f"/api/v1/spaces/{space_id}/trivia",
        json=quiz_payload,
    )
    assert create_res.status_code == 201, create_res.text
    quiz_data = create_res.json()
    assert quiz_data["type"] == "trivia_quiz"
    assert quiz_data["content"]["title"] == "Internet History & Memes"
    assert quiz_data["content"]["phase"] == "waiting"
    assert len(quiz_data["content"]["questions"]) == 2
    trivia_id = quiz_data["id"]

    # 4. Advance Quiz to Start (Question 1)
    advance_res = await client.post(
        f"/api/v1/spaces/{space_id}/trivia/{trivia_id}/advance",
        json={"action": "start"},
    )
    assert advance_res.status_code == 200
    assert advance_res.json()["content"]["phase"] == "question"
    assert advance_res.json()["content"]["current_question_index"] == 0

    # 5. Submit correct answer for Q1 with 2.5 seconds elapsed (speed score bonus)
    ans_res = await client.post(
        f"/api/v1/spaces/{space_id}/trivia/{trivia_id}/answer",
        json={
            "question_id": "q1",
            "option_id": "opt-2",
            "elapsed_seconds": 2.5,
        },
    )
    assert ans_res.status_code == 200, ans_res.text
    ans_data = ans_res.json()
    content = ans_data["content"]
    assert host_id in content["answers"]
    q1_answer = content["answers"][host_id]["q1"]
    assert q1_answer["is_correct"] is True
    assert q1_answer["points"] > 800  # fast answer bonus > 800
    assert len(content["leaderboard"]) == 1
    assert content["leaderboard"][0]["user_id"] == host_id
    assert content["leaderboard"][0]["streak"] == 1

    # 6. Cannot submit answer twice for same question
    dupe_res = await client.post(
        f"/api/v1/spaces/{space_id}/trivia/{trivia_id}/answer",
        json={
            "question_id": "q1",
            "option_id": "opt-1",
            "elapsed_seconds": 5.0,
        },
    )
    assert dupe_res.status_code == 400

    # 7. Reveal answer
    reveal_res = await client.post(
        f"/api/v1/spaces/{space_id}/trivia/{trivia_id}/advance",
        json={"action": "reveal"},
    )
    assert reveal_res.status_code == 200
    assert reveal_res.json()["content"]["phase"] == "revealed"

    # 8. Advance to next question (Q2)
    next_res = await client.post(
        f"/api/v1/spaces/{space_id}/trivia/{trivia_id}/advance",
        json={"action": "next"},
    )
    assert next_res.status_code == 200
    assert next_res.json()["content"]["phase"] == "question"
    assert next_res.json()["content"]["current_question_index"] == 1

    # 9. Submit incorrect answer for Q2
    ans2_res = await client.post(
        f"/api/v1/spaces/{space_id}/trivia/{trivia_id}/answer",
        json={
            "question_id": "q2",
            "option_id": "opt-a",  # wrong
            "elapsed_seconds": 4.0,
        },
    )
    assert ans2_res.status_code == 200
    content2 = ans2_res.json()["content"]
    q2_answer = content2["answers"][host_id]["q2"]
    assert q2_answer["is_correct"] is False
    assert q2_answer["points"] == 0
    # Streak broken
    assert content2["leaderboard"][0]["streak"] == 0

    # 10. Advance next again -> should finish quiz (since Q2 is last question)
    end_res = await client.post(
        f"/api/v1/spaces/{space_id}/trivia/{trivia_id}/advance",
        json={"action": "next"},
    )
    assert end_res.status_code == 200
    assert end_res.json()["content"]["phase"] == "finished"

    # 11. Delete Trivia Quiz
    del_res = await client.delete(f"/api/v1/spaces/{space_id}/trivia/{trivia_id}")
    assert del_res.status_code == 204
