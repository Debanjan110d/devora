from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List


@dataclass(frozen=True)
class TopicDefinition:
    topic_id: str
    language_id: str
    title: str
    difficulty: str
    description: str


TOPICS: List[TopicDefinition] = [
    TopicDefinition(
        topic_id="python-tuples-ds",
        language_id="python",
        title="Python Tuples, Sets & Data Structures",
        difficulty="beginner",
        description="Immutability, unpacking, hashability, and choosing the right collection.",
    ),
    TopicDefinition(
        topic_id="python-async-iter",
        language_id="python",
        title="Python Generators & Comprehensions",
        difficulty="intermediate",
        description="Lazy evaluation, generator expressions, and subtle closure gotchas.",
    ),
    TopicDefinition(
        topic_id="rust-ownership",
        language_id="rust",
        title="Rust Ownership, Borrowing & Lifetimes",
        difficulty="intermediate",
        description="Move semantics, mutable borrow exclusivity, and Option/Result ergonomics.",
    ),
    TopicDefinition(
        topic_id="js-async-closures",
        language_id="javascript",
        title="JavaScript Event Loop & Closures",
        difficulty="intermediate",
        description="Microtasks vs macrotasks, Promise behavior, and lexical scoping.",
    ),
    TopicDefinition(
        topic_id="ts-narrowing",
        language_id="typescript",
        title="TypeScript Discriminated Unions & Narrowing",
        difficulty="intermediate",
        description="Exhaustiveness checks, type guards, and strict null safety.",
    ),
    TopicDefinition(
        topic_id="sql-joins-agg",
        language_id="sql",
        title="PostgreSQL Joins & Aggregation",
        difficulty="beginner",
        description="LEFT JOIN filtering semantics, GROUP BY rules, and index usage.",
    ),
]


def recommend_topics(language_edits: Dict[str, int], limit: int = 4) -> List[TopicDefinition]:
    """Recommends practice topics weighted by languages the developer actually edits."""
    normalized = {k.lower(): v for k, v in language_edits.items()}
    # Map typescriptreact / javascriptreact aliases cleanly
    if "typescriptreact" in normalized:
        normalized["typescript"] = normalized.get("typescript", 0) + normalized["typescriptreact"]
    if "javascriptreact" in normalized:
        normalized["javascript"] = normalized.get("javascript", 0) + normalized["javascriptreact"]

    scored = sorted(
        TOPICS,
        key=lambda t: (-normalized.get(t.language_id, 0), t.topic_id),
    )
    return scored[:limit]
