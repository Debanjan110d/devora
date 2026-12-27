CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. USERS & PREFERENCES
CREATE TABLE IF NOT EXISTS users (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    handle              VARCHAR(32) NOT NULL UNIQUE,
    display_name        VARCHAR(64) NOT NULL,
    email               VARCHAR(255) UNIQUE,
    avatar_url          TEXT,
    bio                 VARCHAR(280) NOT NULL DEFAULT '',
    timezone            VARCHAR(64) NOT NULL DEFAULT 'UTC',
    timezone_changed_at TIMESTAMPTZ,
    goal_min_edits      INTEGER NOT NULL DEFAULT 30 CHECK (goal_min_edits BETWEEN 5 AND 5000),
    goal_min_chars      INTEGER NOT NULL DEFAULT 250 CHECK (goal_min_chars BETWEEN 10 AND 50000),
    goal_min_files      SMALLINT NOT NULL DEFAULT 1 CHECK (goal_min_files BETWEEN 1 AND 100),
    privacy_visibility  VARCHAR(16) NOT NULL DEFAULT 'friends' CHECK (privacy_visibility IN ('public', 'friends', 'private')),
    share_languages     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. AUTHENTICATION (GitHub OAuth initially) & SCOPED IDE TOKENS
CREATE TABLE IF NOT EXISTS oauth_accounts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider            VARCHAR(24) NOT NULL DEFAULT 'github',
    provider_user_id    VARCHAR(128) NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, provider_user_id)
);

CREATE TABLE IF NOT EXISTS api_tokens (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name                VARCHAR(64) NOT NULL,
    token_hash          CHAR(64) NOT NULL UNIQUE,
    editor              VARCHAR(32) NOT NULL DEFAULT 'vscode',
    last_used_at        TIMESTAMPTZ,
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. COMPACT SYNCED ACTIVITY EVENTS (Pruned after 30 days once rolled up)
CREATE TABLE IF NOT EXISTS activity_events (
    event_id            UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_id            UUID REFERENCES api_tokens(id) ON DELETE SET NULL,
    occurred_at         TIMESTAMPTZ NOT NULL,
    local_date          DATE NOT NULL,
    editor              VARCHAR(32) NOT NULL,
    language_id         VARCHAR(40) NOT NULL,
    project_hash        CHAR(64) NOT NULL,
    file_hash           CHAR(64),
    activity_type       VARCHAR(16) NOT NULL CHECK (activity_type IN ('editing', 'saving', 'navigation', 'ide_focus')),
    characters_added    INTEGER NOT NULL DEFAULT 0 CHECK (characters_added >= 0),
    characters_deleted  INTEGER NOT NULL DEFAULT 0 CHECK (characters_deleted >= 0),
    qualifying_chars    INTEGER NOT NULL DEFAULT 0 CHECK (qualifying_chars >= 0),
    files_modified      INTEGER NOT NULL DEFAULT 0 CHECK (files_modified >= 0),
    edit_event_count    INTEGER NOT NULL DEFAULT 0 CHECK (edit_event_count >= 0),
    save_event_count    INTEGER NOT NULL DEFAULT 0 CHECK (save_event_count >= 0),
    session_id          UUID,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_user_date ON activity_events (user_id, local_date DESC);
CREATE INDEX IF NOT EXISTS idx_activity_cleanup ON activity_events (created_at);

-- 4. DAILY ROLLUPS (Permanent analytics store)
CREATE TABLE IF NOT EXISTS daily_user_activity (
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    local_date          DATE NOT NULL,
    characters_added    INTEGER NOT NULL DEFAULT 0,
    characters_deleted  INTEGER NOT NULL DEFAULT 0,
    qualifying_chars    INTEGER NOT NULL DEFAULT 0,
    edit_event_count    INTEGER NOT NULL DEFAULT 0,
    save_event_count    INTEGER NOT NULL DEFAULT 0,
    files_modified_est  INTEGER NOT NULL DEFAULT 0,
    navigation_events   INTEGER NOT NULL DEFAULT 0,
    goal_met            BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, local_date)
);

CREATE TABLE IF NOT EXISTS daily_language_activity (
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    local_date          DATE NOT NULL,
    language_id         VARCHAR(40) NOT NULL,
    characters_added    INTEGER NOT NULL DEFAULT 0,
    characters_deleted  INTEGER NOT NULL DEFAULT 0,
    edit_event_count    INTEGER NOT NULL DEFAULT 0,
    save_event_count    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, local_date, language_id)
);

-- 5. PERSONAL STREAKS
CREATE TABLE IF NOT EXISTS user_streaks (
    user_id                 UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    current_streak          INTEGER NOT NULL DEFAULT 0,
    longest_streak          INTEGER NOT NULL DEFAULT 0,
    last_completed_date     DATE,
    total_qualifying_days   INTEGER NOT NULL DEFAULT 0,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. STAGE 4 SOCIAL TABLES
CREATE TABLE IF NOT EXISTS friendships (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status              VARCHAR(16) NOT NULL CHECK (status IN ('pending', 'accepted', 'blocked')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (requester_id <> addressee_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_friendships_pair
    ON friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

CREATE TABLE IF NOT EXISTS friend_streaks (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_a_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_b_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    current_streak      INTEGER NOT NULL DEFAULT 0,
    longest_streak      INTEGER NOT NULL DEFAULT 0,
    last_both_met_date  DATE,
    CHECK (user_a_id < user_b_id),
    UNIQUE (user_a_id, user_b_id)
);

CREATE TABLE IF NOT EXISTS social_milestones (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    milestone_type      VARCHAR(32) NOT NULL,
    payload             JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_milestones_user_time ON social_milestones (user_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS milestone_reactions (
    milestone_id        UUID NOT NULL REFERENCES social_milestones(id) ON DELETE CASCADE,
    reactor_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reaction_type       VARCHAR(16) NOT NULL CHECK (reaction_type IN ('kudos', 'nudge')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (milestone_id, reactor_id)
);
