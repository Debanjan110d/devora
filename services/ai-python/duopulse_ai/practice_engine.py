from __future__ import annotations

import json
import os
from typing import Dict, List, Optional

import httpx
from pydantic import BaseModel, Field


class PracticeQuestion(BaseModel):
    question_id: str
    topic_id: str
    language_id: str
    kind: str  # "mcq" | "output_prediction" | "debugging"
    prompt: str
    code_snippet: Optional[str] = None
    options: List[str]
    correct_index: int = Field(ge=0)
    explanation: str


class PublicPracticeQuestion(BaseModel):
    question_id: str
    topic_id: str
    language_id: str
    kind: str
    prompt: str
    code_snippet: Optional[str] = None
    options: List[str]


class PracticeSubmissionItem(BaseModel):
    question_id: str
    selected_index: int


class QuestionGradeResult(BaseModel):
    question_id: str
    correct: bool
    correct_index: int
    explanation: str


class GradeResponse(BaseModel):
    topic_id: str
    score: int
    total_questions: int
    accuracy_percent: float
    results: List[QuestionGradeResult]


QUESTION_BANK: List[PracticeQuestion] = [
    PracticeQuestion(
        question_id="py-tup-1",
        topic_id="python-tuples-ds",
        language_id="python",
        kind="output_prediction",
        prompt="What is the output of this Python snippet?",
        code_snippet="t = (1, [2, 3])\nt[1].append(4)\nprint(t)",
        options=[
            "TypeError: 'tuple' object does not support item assignment",
            "(1, [2, 3, 4])",
            "(1, [2, 3])",
            "(1, 2, 3, 4)",
        ],
        correct_index=1,
        explanation="Tuples hold immutable references, but a mutable object inside a tuple (like a list) can still be mutated in place.",
    ),
    PracticeQuestion(
        question_id="py-tup-2",
        topic_id="python-tuples-ds",
        language_id="python",
        kind="debugging",
        prompt="Why does using {(1, [2]): 'ok'} fail in Python?",
        code_snippet="d = {(1, [2]): 'ok'}",
        options=[
            "Tuples cannot be dictionary keys",
            "The tuple contains an unhashable list",
            "Dictionary keys must be strings",
            "Sets and dicts share syntax",
        ],
        correct_index=1,
        explanation="A tuple is hashable only if every element inside it is also hashable; lists are unhashable.",
    ),
    PracticeQuestion(
        question_id="py-tup-3",
        topic_id="python-tuples-ds",
        language_id="python",
        kind="mcq",
        prompt="Which syntax creates a 1-element tuple in Python?",
        options=["(42)", "[42]", "(42,)", "tuple(42)"],
        correct_index=2,
        explanation="A trailing comma is what makes a single-element tuple; (42) evaluates to the integer 42.",
    ),
    PracticeQuestion(
        question_id="py-gen-1",
        topic_id="python-async-iter",
        language_id="python",
        kind="output_prediction",
        prompt="What does this code print?",
        code_snippet="g = (x * 2 for x in range(3))\nprint(sum(g), sum(g))",
        options=["6 6", "6 0", "0 0", "StopIteration"],
        correct_index=1,
        explanation="Generators are single-pass iterators; after the first sum(g) exhausts g, the second sum(g) yields 0.",
    ),
    PracticeQuestion(
        question_id="rs-own-1",
        topic_id="rust-ownership",
        language_id="rust",
        kind="debugging",
        prompt="Why does this Rust code fail to compile?",
        code_snippet='let s = String::from("pulse");\nlet t = s;\nprintln!("{s}");',
        options=[
            "String is not mutable",
            "s was moved into t and can no longer be used",
            "println! requires &str",
            "String cannot be allocated on the stack",
        ],
        correct_index=1,
        explanation="String does not implement Copy; assigning s to t moves ownership to t.",
    ),
    PracticeQuestion(
        question_id="rs-own-2",
        topic_id="rust-ownership",
        language_id="rust",
        kind="mcq",
        prompt="Which borrowing rule is enforced at compile time by Rust?",
        options=[
            "Only one immutable reference can exist at a time",
            "Either multiple immutable references OR one mutable reference, never both simultaneously",
            "Mutable references require unsafe blocks",
            "References cannot cross function boundaries",
        ],
        correct_index=1,
        explanation="Rust allows any number of shared (&T) borrows or exactly one exclusive (&mut T) borrow at a time.",
    ),
    PracticeQuestion(
        question_id="js-ev-1",
        topic_id="js-async-closures",
        language_id="javascript",
        kind="output_prediction",
        prompt="What order is logged to stdout?",
        code_snippet='console.log("A");\nsetTimeout(() => console.log("B"), 0);\nPromise.resolve().then(() => console.log("C"));\nconsole.log("D");',
        options=["A B C D", "A D B C", "A D C B", "A C D B"],
        correct_index=2,
        explanation="Synchronous logs (A, D) run first, then the Promise microtask queue (C), then the timer macrotask (B).",
    ),
    PracticeQuestion(
        question_id="js-ev-2",
        topic_id="js-async-closures",
        language_id="javascript",
        kind="debugging",
        prompt="What happens if a Promise rejects inside an async function without try/catch?",
        options=[
            "The Node process always exits immediately with code 0",
            "The async function returns a rejected Promise",
            "The error is silently converted to undefined",
            "JavaScript retries the awaited expression once",
        ],
        correct_index=1,
        explanation="An uncaught exception or rejected await inside an async function rejects the Promise returned by that async function.",
    ),
    PracticeQuestion(
        question_id="ts-nar-1",
        topic_id="ts-narrowing",
        language_id="typescript",
        kind="mcq",
        prompt="Which TypeScript type is commonly used in a switch default branch to verify exhaustive union handling?",
        options=["unknown", "any", "never", "void"],
        correct_index=2,
        explanation="Assigning the unmatched value to `never` causes a compile-time error if a union variant is missed.",
    ),
    PracticeQuestion(
        question_id="sql-join-1",
        topic_id="sql-joins-agg",
        language_id="sql",
        kind="debugging",
        prompt="What happens if you put a filter on the right table of a LEFT JOIN in the WHERE clause (`WHERE right.active = TRUE`)?",
        options=[
            "It only filters matched rows and keeps unmatched left rows",
            "It effectively turns the LEFT JOIN into an INNER JOIN",
            "PostgreSQL raises a syntax error",
            "It speeds up the query by skipping indexes",
        ],
        correct_index=1,
        explanation="Rows with no match have NULL for right columns, so `WHERE right.active = TRUE` drops them; move the predicate into ON to preserve unmatched left rows.",
    ),
]

QUESTION_BY_ID: Dict[str, PracticeQuestion] = {q.question_id: q for q in QUESTION_BANK}


def get_questions_for_topic(topic_id: str, limit: int = 3) -> List[PracticeQuestion]:
    matched = [q for q in QUESTION_BANK if q.topic_id == topic_id]
    if not matched:
        lang = topic_id.split("-")[0] if "-" in topic_id else ""
        matched = [q for q in QUESTION_BANK if q.language_id == lang]
    if not matched:
        matched = QUESTION_BANK[:limit]
    return matched[:limit]


async def generate_questions_for_topic(topic_id: str, limit: int = 3) -> List[PracticeQuestion]:
    """
    Uses Gemini/OpenAI-compatible LLM when API keys are explicitly configured,
    otherwise returns the curated, verified question bank deterministically.
    """
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        try:
            prompt = (
                f"Generate {limit} short coding practice multiple-choice questions for topic '{topic_id}'. "
                "Return strict JSON array with objects having keys: "
                "question_id, topic_id, language_id, kind, prompt, code_snippet, options (4 strings), "
                "correct_index (0-3), explanation."
            )
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}",
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json"},
                    },
                )
                if res.is_success:
                    raw_text = res.json()["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = json.loads(raw_text)
                    validated = [PracticeQuestion.model_validate(item) for item in parsed[:limit]]
                    for q in validated:
                        QUESTION_BY_ID[q.question_id] = q
                    if validated:
                        return validated
        except Exception:
            pass

    return get_questions_for_topic(topic_id, limit=limit)


def grade_submission(topic_id: str, answers: List[PracticeSubmissionItem]) -> GradeResponse:
    results: List[QuestionGradeResult] = []
    score = 0
    for ans in answers:
        q = QUESTION_BY_ID.get(ans.question_id)
        if not q:
            continue
        is_correct = ans.selected_index == q.correct_index
        if is_correct:
            score += 1
        results.append(
            QuestionGradeResult(
                question_id=q.question_id,
                correct=is_correct,
                correct_index=q.correct_index,
                explanation=q.explanation,
            )
        )
    total = len(results)
    accuracy = round((score / total) * 100.0, 1) if total > 0 else 0.0
    return GradeResponse(
        topic_id=topic_id,
        score=score,
        total_questions=total,
        accuracy_percent=accuracy,
        results=results,
    )
