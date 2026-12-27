from fastapi.testclient import TestClient

from duopulse_ai.main import app
from duopulse_ai.notifier import UserNotificationCandidate, coalesce_notifications, is_in_quiet_hours
from duopulse_ai.practice_engine import PracticeSubmissionItem, grade_submission
from duopulse_ai.topics import recommend_topics

client = TestClient(app)


def test_topic_recommendation_prioritizes_active_languages():
    recs = recommend_topics({"rust": 120, "python": 40})
    assert recs[0].language_id == "rust"
    assert recs[1].language_id == "python"


def test_practice_session_and_grading_flow():
    res = client.post("/v1/practice/session", json={"topic_id": "python-tuples-ds", "limit": 3})
    assert res.status_code == 200
    questions = res.json()
    assert len(questions) == 3
    # Public response must not leak correct_index
    assert "correct_index" not in questions[0]

    grade_res = client.post(
        "/v1/practice/grade",
        json={
            "topic_id": "python-tuples-ds",
            "answers": [
                {"question_id": "py-tup-1", "selected_index": 1},
                {"question_id": "py-tup-2", "selected_index": 1},
                {"question_id": "py-tup-3", "selected_index": 0},
            ],
        },
    )
    assert grade_res.status_code == 200
    body = grade_res.json()
    assert body["score"] == 2
    assert body["total_questions"] == 3
    assert body["accuracy_percent"] == 66.7


def test_quiet_hours_and_digest_coalescing():
    assert is_in_quiet_hours(23, 30, "23:00", "08:00") is True
    assert is_in_quiet_hours(7, 15, "23:00", "08:00") is True
    assert is_in_quiet_hours(20, 0, "23:00", "08:00") is False

    msgs = coalesce_notifications(
        [
            UserNotificationCandidate(
                user_id="u1",
                handle="maya",
                expo_tokens=["ExponentPushToken[abc]"],
                local_hour=20,
                reminder_hour_local=20,
                current_streak=5,
                goal_met_today=False,
                friend_events_today=[
                    "Alex hit their daily goal",
                    "Priya reached a 14-day streak",
                    "Sam hit their daily goal",
                ],
            ),
            UserNotificationCandidate(
                user_id="u2",
                handle="arjun",
                expo_tokens=["ExponentPushToken[xyz]"],
                local_hour=23,  # Inside quiet hours 23:00-08:00
                reminder_hour_local=23,
                current_streak=9,
                goal_met_today=False,
                friend_events_today=["Alex hit their daily goal"],
            ),
        ]
    )
    assert len(msgs) == 2  # 1 streak reminder + 1 coalesced digest for maya; 0 for arjun
    assert msgs[0].category == "streak_reminder"
    assert msgs[1].category == "friend_digest"
    assert "+2 more friend updates" in msgs[1].body
