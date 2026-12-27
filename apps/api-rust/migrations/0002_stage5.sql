-- Stage 5 Expansion: Push Notifications, Friend Quests & Practice Tracking

CREATE TABLE IF NOT EXISTS push_devices (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expo_push_token     VARCHAR(255) NOT NULL UNIQUE,
    platform            VARCHAR(16) NOT NULL CHECK (platform IN ('ios', 'android')),
    active              BOOLEAN NOT NULL DEFAULT TRUE,
    last_seen_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id                 UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    streak_reminders        BOOLEAN NOT NULL DEFAULT TRUE,
    friend_milestones       BOOLEAN NOT NULL DEFAULT TRUE,
    leaderboard_overtakes   BOOLEAN NOT NULL DEFAULT TRUE,
    weekly_digest           BOOLEAN NOT NULL DEFAULT TRUE,
    quiet_hours_start_local VARCHAR(5) NOT NULL DEFAULT '23:00',
    quiet_hours_end_local   VARCHAR(5) NOT NULL DEFAULT '08:00',
    reminder_hour_local     SMALLINT NOT NULL DEFAULT 20 CHECK (reminder_hour_local BETWEEN 0 AND 23)
);

CREATE TABLE IF NOT EXISTS friend_quests (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title               VARCHAR(100) NOT NULL,
    goal_type           VARCHAR(24) NOT NULL CHECK (goal_type IN ('qualifying_days', 'edits')),
    target_value        INTEGER NOT NULL CHECK (target_value BETWEEN 1 AND 100000),
    language_filter     VARCHAR(40),
    starts_on           DATE NOT NULL,
    ends_on             DATE NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quest_participants (
    quest_id            UUID NOT NULL REFERENCES friend_quests(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    contribution        INTEGER NOT NULL DEFAULT 0,
    joined_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (quest_id, user_id)
);

CREATE TABLE IF NOT EXISTS practice_attempts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic_id            VARCHAR(64) NOT NULL,
    language_id         VARCHAR(40) NOT NULL,
    score               SMALLINT NOT NULL CHECK (score >= 0),
    total_questions     SMALLINT NOT NULL CHECK (total_questions > 0),
    completed_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_practice_user_time ON practice_attempts (user_id, completed_at DESC);
