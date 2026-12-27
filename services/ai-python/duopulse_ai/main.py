from __future__ import annotations

from typing import Dict, List
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .notifier import CoalescedPushMessage, UserNotificationCandidate, coalesce_notifications
from .practice_engine import (
    GradeResponse,
    PracticeSubmissionItem,
    PublicPracticeQuestion,
    generate_questions_for_topic,
    grade_submission,
)
from .topics import TOPICS, recommend_topics

app = FastAPI(title="Duo Pulse AI & Notification Service", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class RecommendRequest(BaseModel):
    language_edits: Dict[str, int] = {}
    limit: int = 4


class SessionRequest(BaseModel):
    topic_id: str
    limit: int = 3


class GradeRequest(BaseModel):
    topic_id: str
    answers: List[PracticeSubmissionItem]


@app.get("/health")
def health():
    return {"status": "ok", "service": "duopulse-ai-python"}


@app.get("/v1/practice/topics")
def list_topics():
    return [t.__dict__ for t in TOPICS]


@app.post("/v1/practice/recommend")
def recommend(req: RecommendRequest):
    return [t.__dict__ for t in recommend_topics(req.language_edits, limit=max(1, min(req.limit, 10)))]


@app.post("/v1/practice/session", response_model=List[PublicPracticeQuestion])
async def create_session(req: SessionRequest):
    questions = await generate_questions_for_topic(req.topic_id, limit=max(1, min(req.limit, 5)))
    return [
        PublicPracticeQuestion(
            question_id=q.question_id,
            topic_id=q.topic_id,
            language_id=q.language_id,
            kind=q.kind,
            prompt=q.prompt,
            code_snippet=q.code_snippet,
            options=q.options,
        )
        for q in questions
    ]


@app.post("/v1/practice/grade", response_model=GradeResponse)
def grade(req: GradeRequest):
    return grade_submission(req.topic_id, req.answers)


@app.post("/v1/notifications/coalesce", response_model=List[CoalescedPushMessage])
def preview_coalesced(candidates: List[UserNotificationCandidate]):
    return coalesce_notifications(candidates)
