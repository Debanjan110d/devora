from __future__ import annotations

from typing import List
import httpx
from pydantic import BaseModel, Field

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


class QuietHoursConfig(BaseModel):
    start_hhmm: str = "23:00"
    end_hhmm: str = "08:00"


class UserNotificationCandidate(BaseModel):
    user_id: str
    handle: str
    expo_tokens: List[str] = Field(default_factory=list)
    local_hour: int = Field(ge=0, le=23)
    local_minute: int = Field(default=0, ge=0, le=59)
    reminder_hour_local: int = Field(default=20, ge=0, le=23)
    quiet_hours_start_local: str = "23:00"
    quiet_hours_end_local: str = "08:00"
    streak_reminders: bool = True
    friend_milestones: bool = True
    current_streak: int = 0
    goal_met_today: bool = False
    friend_events_today: List[str] = Field(default_factory=list)


class CoalescedPushMessage(BaseModel):
    to: str
    title: str
    body: str
    category: str
    data: dict


def _parse_hhmm(value: str) -> int:
    parts = value.strip().split(":")
    if len(parts) != 2:
        return 0
    return int(parts[0]) * 60 + int(parts[1])


def is_in_quiet_hours(local_hour: int, local_minute: int, start_hhmm: str, end_hhmm: str) -> bool:
    current = local_hour * 60 + local_minute
    start = _parse_hhmm(start_hhmm)
    end = _parse_hhmm(end_hhmm)
    if start == end:
        return False
    if start < end:
        return start <= current < end
    # Wraps across midnight (e.g. 23:00 -> 08:00)
    return current >= start or current < end


def coalesce_notifications(candidates: List[UserNotificationCandidate]) -> List[CoalescedPushMessage]:
    """
    Produces anti-spam push notifications:
    - Respects per-user Quiet Hours.
    - Sends at most 1 streak reminder at reminder_hour_local if streak > 0 and goal not met.
    - Coalesces N friend milestone events into 1 digest notification per flush.
    """
    messages: List[CoalescedPushMessage] = []
    for c in candidates:
        if not c.expo_tokens:
            continue
        if is_in_quiet_hours(
            c.local_hour,
            c.local_minute,
            c.quiet_hours_start_local,
            c.quiet_hours_end_local,
        ):
            continue

        # 1. Streak-at-risk reminder
        if (
            c.streak_reminders
            and c.current_streak > 0
            and not c.goal_met_today
            and c.local_hour == c.reminder_hour_local
        ):
            for tok in c.expo_tokens:
                messages.append(
                    CoalescedPushMessage(
                        to=tok,
                        title="Keep your coding streak alive",
                        body=f"You have a {c.current_streak}-day streak—a few meaningful edits will lock in today.",
                        category="streak_reminder",
                        data={"screen": "Home", "userId": c.user_id},
                    )
                )

        # 2. Coalesced friend milestone digest
        if c.friend_milestones and c.friend_events_today:
            count = len(c.friend_events_today)
            body = (
                c.friend_events_today[0]
                if count == 1
                else f"{c.friend_events_today[0]} (+{count - 1} more friend update{'s' if count > 2 else ''})"
            )
            for tok in c.expo_tokens:
                messages.append(
                    CoalescedPushMessage(
                        to=tok,
                        title="Friend activity on Duo Pulse",
                        body=body,
                        category="friend_digest",
                        data={"screen": "Social", "userId": c.user_id},
                    )
                )
    return messages


async def send_expo_push_batch(messages: List[CoalescedPushMessage]) -> dict:
    if not messages:
        return {"sent": 0, "invalidTokens": []}

    payload = [
        {"to": m.to, "sound": "default", "title": m.title, "body": m.body, "data": m.data}
        for m in messages
    ]
    async with httpx.AsyncClient(timeout=10.0) as client:
        res = await client.post(EXPO_PUSH_URL, json=payload)
        res.raise_for_status()
        body = res.json()

    invalid_tokens: List[str] = []
    for idx, ticket in enumerate(body.get("data", [])):
        if ticket.get("status") == "error" and ticket.get("details", {}).get("error") == "DeviceNotRegistered":
            invalid_tokens.append(messages[idx].to)

    return {"sent": len(messages), "invalidTokens": invalid_tokens}
