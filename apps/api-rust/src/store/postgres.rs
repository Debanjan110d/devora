use std::collections::HashSet;
use std::str::FromStr;

use async_trait::async_trait;
use chrono::{DateTime, Datelike, Duration, NaiveDate, Utc};
use serde_json::json;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions, PgSslMode};
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::error::ApiError;
use crate::models::{
    apply_goal_met_to_streak, effective_streak, is_goal_met, ActivityEventInput,
    ActivitySnapshot, AnalyticsOverview, AnalyticsTotals, ApiTokenView, AuditLogEntry,
    CreateQuestRequest, DailyActivityRow, FriendEntry, LanguageActivityRow, MilestoneFeedItem,
    NotificationPreferences, PracticeAttemptView, PracticeSummaryResponse, PublicDaySummary,
    PublicProfileResponse, QuestParticipantView, QuestView, RecordPracticeAttemptRequest,
    RegisterPushDeviceRequest, StreakSnapshot, SyncActivityResponse, UpdateMeRequest,
    UpdateNotificationPreferencesRequest, User, UserExportArchive, WeeklyLeaderboardEntry,
};
use crate::store::{empty_daily_row, OAuthUserProfile, Store, UserAuthSecrets};
use crate::validation::{local_date_for_tz, sanitize_handle, validate_update_me};

fn pg_query(sql: &str) -> sqlx::query::Query<'_, sqlx::Postgres, sqlx::postgres::PgArguments> {
    sqlx::query(sql).persistent(false)
}

fn pg_query_scalar<'q, O>(
    sql: &'q str,
) -> sqlx::query::QueryScalar<'q, sqlx::Postgres, O, sqlx::postgres::PgArguments>
where
    O: Send + Unpin + sqlx::Type<sqlx::Postgres> + for<'r> sqlx::Decode<'r, sqlx::Postgres>,
{
    sqlx::query_scalar(sql).persistent(false)
}

pub struct PgStore {
    pool: PgPool,
}

impl PgStore {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Connects to PostgreSQL, configuring IPv4 Supavisor transaction-pooler options when detected.
    pub async fn connect(db_url: &str, max_connections: u32) -> Result<Self, ApiError> {
        let mut opts = PgConnectOptions::from_str(db_url)
            .map_err(|e| ApiError::Internal(format!("Invalid DATABASE_URL: {e}")))?;

        let is_supabase = db_url.contains("supabase.co") || db_url.contains("pooler.supabase.com");
        let is_tx_pooler =
            opts.get_port() == 6543 || db_url.contains("pooler.supabase.com") || max_connections <= 2;

        if is_tx_pooler {
            opts = opts.statement_cache_capacity(0);
        }
        if is_supabase && !db_url.contains("sslmode=disable") {
            opts = opts.ssl_mode(PgSslMode::Require);
        }

        let pool = PgPoolOptions::new()
            .max_connections(max_connections)
            .connect_with(opts)
            .await
            .map_err(|e| ApiError::Internal(format!("Failed to connect to PostgreSQL: {e}")))?;

        let store = Self::new(pool);
        store.run_migrations().await?;
        Ok(store)
    }

    pub async fn run_migrations(&self) -> Result<(), ApiError> {
        let ready: bool = pg_query_scalar(
            "SELECT to_regclass('public.users') IS NOT NULL
                AND to_regclass('public.practice_attempts') IS NOT NULL
                AND to_regclass('public.audit_logs') IS NOT NULL",
        )
        .fetch_one(&self.pool)
        .await
        .unwrap_or(false);

        if ready {
            return Ok(());
        }

        sqlx::raw_sql(include_str!("../../migrations/0001_init.sql"))
            .execute(&self.pool)
            .await
            .map_err(|e| ApiError::Internal(format!("Migration 0001 failed: {e}")))?;
        sqlx::raw_sql(include_str!("../../migrations/0002_stage5.sql"))
            .execute(&self.pool)
            .await
            .map_err(|e| ApiError::Internal(format!("Migration 0002 failed: {e}")))?;
        sqlx::raw_sql(include_str!("../../migrations/0003_auth_security.sql"))
            .execute(&self.pool)
            .await
            .map_err(|e| ApiError::Internal(format!("Migration 0003 failed: {e}")))?;
        Ok(())
    }
}

fn map_user(row: &sqlx::postgres::PgRow) -> User {
    let pw_hash: Option<String> = row.try_get("password_hash").ok().flatten();
    User {
        id: row.get("id"),
        handle: row.get("handle"),
        display_name: row.get("display_name"),
        email: row.get("email"),
        avatar_url: row.get("avatar_url"),
        bio: row.get("bio"),
        timezone: row.get("timezone"),
        timezone_changed_at: row.get("timezone_changed_at"),
        goal_min_edits: row.get("goal_min_edits"),
        goal_min_chars: row.get("goal_min_chars"),
        goal_min_files: row.get("goal_min_files"),
        privacy_visibility: row.get("privacy_visibility"),
        share_languages: row.get("share_languages"),
        role: row
            .try_get::<String, _>("role")
            .unwrap_or_else(|_| "member".to_string()),
        mfa_enabled: row.try_get::<bool, _>("mfa_enabled").unwrap_or(false),
        has_password: pw_hash.is_some(),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

fn map_user_auth(row: &sqlx::postgres::PgRow) -> UserAuthSecrets {
    let recovery_val: serde_json::Value = row
        .try_get("mfa_recovery_hashes")
        .unwrap_or_else(|_| serde_json::Value::Array(Vec::new()));
    let recovery_hashes = recovery_val
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default();
    UserAuthSecrets {
        user: map_user(row),
        password_hash: row.try_get("password_hash").ok().flatten(),
        mfa_secret_enc: row.try_get("mfa_secret_enc").ok().flatten(),
        mfa_pending_secret_enc: row.try_get("mfa_pending_secret_enc").ok().flatten(),
        mfa_recovery_hashes: recovery_hashes,
    }
}

fn map_err(e: sqlx::Error) -> ApiError {
    ApiError::Internal(format!("Database error: {e}"))
}

#[async_trait]
impl Store for PgStore {
    async fn upsert_oauth_user(&self, profile: OAuthUserProfile) -> Result<User, ApiError> {
        let existing = pg_query(
            "SELECT u.* FROM users u
             JOIN oauth_accounts oa ON oa.user_id = u.id
             WHERE oa.provider = $1 AND oa.provider_user_id = $2",
        )
        .bind(&profile.provider)
        .bind(&profile.provider_user_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_err)?;

        if let Some(row) = existing {
            return Ok(map_user(&row));
        }

        let mut tx = self.pool.begin().await.map_err(map_err)?;

        if profile.email_verified {
            if let Some(ref em) = profile.email {
                let email_norm = em.trim().to_ascii_lowercase();
                if let Some(existing_user_row) =
                    pg_query("SELECT * FROM users WHERE LOWER(email) = LOWER($1)")
                        .bind(&email_norm)
                        .fetch_optional(&mut *tx)
                        .await
                        .map_err(map_err)?
                {
                    let user = map_user(&existing_user_row);
                    pg_query(
                        "INSERT INTO oauth_accounts (user_id, provider, provider_user_id)
                         VALUES ($1, $2, $3)
                         ON CONFLICT (provider, provider_user_id) DO NOTHING",
                    )
                    .bind(user.id)
                    .bind(&profile.provider)
                    .bind(&profile.provider_user_id)
                    .execute(&mut *tx)
                    .await
                    .map_err(map_err)?;
                    tx.commit().await.map_err(map_err)?;
                    return Ok(user);
                }
            }
        }

        let base_handle = sanitize_handle(&profile.handle_hint);
        let mut handle = base_handle.clone();
        let mut suffix = 1u32;
        loop {
            let taken: Option<Uuid> = pg_query_scalar("SELECT id FROM users WHERE handle = $1")
                .bind(&handle)
                .fetch_optional(&mut *tx)
                .await
                .map_err(map_err)?;
            if taken.is_none() {
                break;
            }
            suffix += 1;
            handle = format!("{base_handle}_{suffix}");
        }

        let user_count: i64 = pg_query_scalar("SELECT COUNT(*) FROM users")
            .fetch_one(&mut *tx)
            .await
            .map_err(map_err)?;
        let role = if user_count == 0 { "admin" } else { "member" };

        let user_row = pg_query(
            "INSERT INTO users (handle, display_name, email, email_verified, avatar_url, role)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *",
        )
        .bind(&handle)
        .bind(&profile.display_name)
        .bind(profile.email.map(|e| e.to_ascii_lowercase()))
        .bind(profile.email_verified)
        .bind(&profile.avatar_url)
        .bind(role)
        .fetch_one(&mut *tx)
        .await
        .map_err(map_err)?;

        let user = map_user(&user_row);

        pg_query(
            "INSERT INTO oauth_accounts (user_id, provider, provider_user_id)
             VALUES ($1, $2, $3)",
        )
        .bind(user.id)
        .bind(&profile.provider)
        .bind(&profile.provider_user_id)
        .execute(&mut *tx)
        .await
        .map_err(map_err)?;

        pg_query("INSERT INTO user_streaks (user_id) VALUES ($1) ON CONFLICT DO NOTHING")
            .bind(user.id)
            .execute(&mut *tx)
            .await
            .map_err(map_err)?;

        tx.commit().await.map_err(map_err)?;
        Ok(user)
    }

    async fn create_password_user(
        &self,
        email: &str,
        handle: &str,
        display_name: &str,
        password_hash: &str,
    ) -> Result<User, ApiError> {
        let mut tx = self.pool.begin().await.map_err(map_err)?;
        let email_norm = email.trim().to_ascii_lowercase();
        let handle_norm = handle.trim().to_ascii_lowercase();

        let email_taken: Option<Uuid> =
            pg_query_scalar("SELECT id FROM users WHERE LOWER(email) = LOWER($1)")
                .bind(&email_norm)
                .fetch_optional(&mut *tx)
                .await
                .map_err(map_err)?;
        if email_taken.is_some() {
            return Err(ApiError::Conflict(
                "An account with this email already exists".to_string(),
            ));
        }

        let handle_taken: Option<Uuid> =
            pg_query_scalar("SELECT id FROM users WHERE handle = $1")
                .bind(&handle_norm)
                .fetch_optional(&mut *tx)
                .await
                .map_err(map_err)?;
        if handle_taken.is_some() {
            return Err(ApiError::Conflict("Handle is already taken".to_string()));
        }

        let user_count: i64 = pg_query_scalar("SELECT COUNT(*) FROM users")
            .fetch_one(&mut *tx)
            .await
            .map_err(map_err)?;
        let role = if user_count == 0 { "admin" } else { "member" };

        let row = pg_query(
            "INSERT INTO users (handle, display_name, email, password_hash, role)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *",
        )
        .bind(&handle_norm)
        .bind(display_name)
        .bind(&email_norm)
        .bind(password_hash)
        .bind(role)
        .fetch_one(&mut *tx)
        .await
        .map_err(map_err)?;
        let user = map_user(&row);

        pg_query("INSERT INTO user_streaks (user_id) VALUES ($1) ON CONFLICT DO NOTHING")
            .bind(user.id)
            .execute(&mut *tx)
            .await
            .map_err(map_err)?;

        tx.commit().await.map_err(map_err)?;
        Ok(user)
    }

    async fn get_user_auth_by_identifier(
        &self,
        identifier: &str,
    ) -> Result<Option<UserAuthSecrets>, ApiError> {
        let target = identifier.trim().to_ascii_lowercase();
        let row = pg_query(
            "SELECT * FROM users WHERE handle = $1 OR LOWER(email) = $1 LIMIT 1",
        )
        .bind(&target)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_err)?;
        Ok(row.as_ref().map(map_user_auth))
    }

    async fn get_user_auth_by_id(&self, user_id: Uuid) -> Result<Option<UserAuthSecrets>, ApiError> {
        let row = pg_query("SELECT * FROM users WHERE id = $1")
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?;
        Ok(row.as_ref().map(map_user_auth))
    }

    async fn set_pending_mfa_secret(&self, user_id: Uuid, secret_enc: &str) -> Result<(), ApiError> {
        pg_query(
            "UPDATE users SET mfa_pending_secret_enc = $2, updated_at = NOW() WHERE id = $1",
        )
        .bind(user_id)
        .bind(secret_enc)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;
        Ok(())
    }

    async fn enable_mfa(
        &self,
        user_id: Uuid,
        secret_enc: &str,
        recovery_hashes: &[String],
    ) -> Result<(), ApiError> {
        let hashes_json = json!(recovery_hashes);
        pg_query(
            "UPDATE users
             SET mfa_enabled = TRUE,
                 mfa_secret_enc = $2,
                 mfa_pending_secret_enc = NULL,
                 mfa_recovery_hashes = $3,
                 updated_at = NOW()
             WHERE id = $1",
        )
        .bind(user_id)
        .bind(secret_enc)
        .bind(hashes_json)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;
        Ok(())
    }

    async fn update_recovery_hashes(
        &self,
        user_id: Uuid,
        recovery_hashes: &[String],
    ) -> Result<(), ApiError> {
        pg_query("UPDATE users SET mfa_recovery_hashes = $2, updated_at = NOW() WHERE id = $1")
            .bind(user_id)
            .bind(json!(recovery_hashes))
            .execute(&self.pool)
            .await
            .map_err(map_err)?;
        Ok(())
    }

    async fn disable_mfa(&self, user_id: Uuid) -> Result<(), ApiError> {
        pg_query(
            "UPDATE users
             SET mfa_enabled = FALSE,
                 mfa_secret_enc = NULL,
                 mfa_pending_secret_enc = NULL,
                 mfa_recovery_hashes = '[]'::jsonb,
                 updated_at = NOW()
             WHERE id = $1",
        )
        .bind(user_id)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;
        Ok(())
    }

    async fn update_password_hash(&self, user_id: Uuid, password_hash: &str) -> Result<(), ApiError> {
        pg_query("UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1")
            .bind(user_id)
            .bind(password_hash)
            .execute(&self.pool)
            .await
            .map_err(map_err)?;
        Ok(())
    }

    async fn record_audit_log(
        &self,
        user_id: Option<Uuid>,
        actor_ip: Option<&str>,
        event_type: &str,
        metadata: serde_json::Value,
    ) -> Result<(), ApiError> {
        pg_query(
            "INSERT INTO audit_logs (user_id, actor_ip, event_type, metadata)
             VALUES ($1, $2, $3, $4)",
        )
        .bind(user_id)
        .bind(actor_ip)
        .bind(event_type)
        .bind(metadata)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;
        Ok(())
    }

    async fn list_audit_logs(
        &self,
        user_id: Option<Uuid>,
        limit: usize,
    ) -> Result<Vec<AuditLogEntry>, ApiError> {
        let lim = limit.clamp(1, 200) as i64;
        let rows = if let Some(uid) = user_id {
            pg_query(
                "SELECT id, user_id, actor_ip, event_type, metadata, created_at
                 FROM audit_logs
                 WHERE user_id = $1
                 ORDER BY created_at DESC
                 LIMIT $2",
            )
            .bind(uid)
            .bind(lim)
            .fetch_all(&self.pool)
            .await
            .map_err(map_err)?
        } else {
            pg_query(
                "SELECT id, user_id, actor_ip, event_type, metadata, created_at
                 FROM audit_logs
                 ORDER BY created_at DESC
                 LIMIT $1",
            )
            .bind(lim)
            .fetch_all(&self.pool)
            .await
            .map_err(map_err)?
        };

        Ok(rows
            .into_iter()
            .map(|r| AuditLogEntry {
                id: r.get("id"),
                user_id: r.get("user_id"),
                actor_ip: r.get("actor_ip"),
                event_type: r.get("event_type"),
                metadata: r.get("metadata"),
                created_at: r.get("created_at"),
            })
            .collect())
    }

    async fn get_user_by_id(&self, user_id: Uuid) -> Result<Option<User>, ApiError> {
        let row = pg_query("SELECT * FROM users WHERE id = $1")
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?;
        Ok(row.as_ref().map(map_user))
    }

    async fn get_user_by_handle(&self, handle: &str) -> Result<Option<User>, ApiError> {
        let row = pg_query("SELECT * FROM users WHERE handle = $1")
            .bind(handle.to_lowercase())
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?;
        Ok(row.as_ref().map(map_user))
    }

    async fn update_user(&self, user_id: Uuid, patch: UpdateMeRequest) -> Result<User, ApiError> {
        let current = self
            .get_user_by_id(user_id)
            .await?
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

        let now = Utc::now();
        validate_update_me(&patch, &current, now)?;

        let display_name = patch
            .display_name
            .map(|s| s.trim().to_string())
            .unwrap_or(current.display_name);
        let bio = patch.bio.unwrap_or(current.bio);
        let (timezone, tz_changed_at) = match patch.timezone {
            Some(tz) if tz != current.timezone => (tz, Some(now)),
            _ => (current.timezone, current.timezone_changed_at),
        };
        let goal_min_edits = patch.goal_min_edits.unwrap_or(current.goal_min_edits);
        let goal_min_chars = patch.goal_min_chars.unwrap_or(current.goal_min_chars);
        let goal_min_files = patch.goal_min_files.unwrap_or(current.goal_min_files);
        let privacy_visibility = patch
            .privacy_visibility
            .unwrap_or(current.privacy_visibility);
        let share_languages = patch.share_languages.unwrap_or(current.share_languages);

        let row = pg_query(
            "UPDATE users SET
                display_name = $2,
                bio = $3,
                timezone = $4,
                timezone_changed_at = $5,
                goal_min_edits = $6,
                goal_min_chars = $7,
                goal_min_files = $8,
                privacy_visibility = $9,
                share_languages = $10,
                updated_at = $11
             WHERE id = $1
             RETURNING *",
        )
        .bind(user_id)
        .bind(display_name)
        .bind(bio)
        .bind(timezone)
        .bind(tz_changed_at)
        .bind(goal_min_edits)
        .bind(goal_min_chars)
        .bind(goal_min_files)
        .bind(privacy_visibility)
        .bind(share_languages)
        .bind(now)
        .fetch_one(&self.pool)
        .await
        .map_err(map_err)?;

        Ok(map_user(&row))
    }

    async fn delete_user(&self, user_id: Uuid) -> Result<(), ApiError> {
        pg_query("DELETE FROM users WHERE id = $1")
            .bind(user_id)
            .execute(&self.pool)
            .await
            .map_err(map_err)?;
        Ok(())
    }

    async fn export_user_data(&self, user_id: Uuid) -> Result<UserExportArchive, ApiError> {
        let user = self
            .get_user_by_id(user_id)
            .await?
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

        let streak_row = pg_query("SELECT * FROM user_streaks WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?;
        let streak = streak_row
            .map(|r| StreakSnapshot {
                current_streak: r.get("current_streak"),
                longest_streak: r.get("longest_streak"),
                last_completed_date: r.get("last_completed_date"),
                total_qualifying_days: r.get("total_qualifying_days"),
            })
            .unwrap_or(StreakSnapshot {
                current_streak: 0,
                longest_streak: 0,
                last_completed_date: None,
                total_qualifying_days: 0,
            });

        let daily_rows = pg_query(
            "SELECT * FROM daily_user_activity WHERE user_id = $1 ORDER BY local_date ASC",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;
        let daily_activity = daily_rows
            .into_iter()
            .map(|r| DailyActivityRow {
                local_date: r.get("local_date"),
                characters_added: r.get("characters_added"),
                characters_deleted: r.get("characters_deleted"),
                qualifying_chars: r.get("qualifying_chars"),
                edit_event_count: r.get("edit_event_count"),
                save_event_count: r.get("save_event_count"),
                files_modified_est: r.get("files_modified_est"),
                navigation_events: r.get("navigation_events"),
                goal_met: r.get("goal_met"),
            })
            .collect();

        let lang_rows = pg_query(
            "SELECT * FROM daily_language_activity WHERE user_id = $1 ORDER BY local_date ASC, language_id ASC",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;
        let language_activity = lang_rows
            .into_iter()
            .map(|r| {
                (
                    r.get::<NaiveDate, _>("local_date"),
                    LanguageActivityRow {
                        language_id: r.get("language_id"),
                        characters_added: r.get("characters_added"),
                        characters_deleted: r.get("characters_deleted"),
                        edit_event_count: r.get("edit_event_count"),
                        save_event_count: r.get("save_event_count"),
                    },
                )
            })
            .collect();

        Ok(UserExportArchive {
            exported_at: Utc::now(),
            user,
            streak,
            daily_activity,
            language_activity,
        })
    }

    async fn list_api_tokens(&self, user_id: Uuid) -> Result<Vec<ApiTokenView>, ApiError> {
        let rows = pg_query(
            "SELECT id, name, editor, last_used_at, revoked_at, created_at
             FROM api_tokens WHERE user_id = $1 ORDER BY created_at DESC",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        Ok(rows
            .into_iter()
            .map(|r| ApiTokenView {
                id: r.get("id"),
                name: r.get("name"),
                editor: r.get("editor"),
                last_used_at: r.get("last_used_at"),
                revoked_at: r.get("revoked_at"),
                created_at: r.get("created_at"),
            })
            .collect())
    }

    async fn create_api_token(
        &self,
        user_id: Uuid,
        name: &str,
        editor: &str,
        token_hash: &str,
    ) -> Result<ApiTokenView, ApiError> {
        let r = pg_query(
            "INSERT INTO api_tokens (user_id, name, editor, token_hash)
             VALUES ($1, $2, $3, $4)
             RETURNING id, name, editor, last_used_at, revoked_at, created_at",
        )
        .bind(user_id)
        .bind(name)
        .bind(editor)
        .bind(token_hash)
        .fetch_one(&self.pool)
        .await
        .map_err(map_err)?;

        Ok(ApiTokenView {
            id: r.get("id"),
            name: r.get("name"),
            editor: r.get("editor"),
            last_used_at: r.get("last_used_at"),
            revoked_at: r.get("revoked_at"),
            created_at: r.get("created_at"),
        })
    }

    async fn revoke_api_token(&self, user_id: Uuid, token_id: Uuid) -> Result<bool, ApiError> {
        let res = pg_query(
            "UPDATE api_tokens SET revoked_at = NOW()
             WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL",
        )
        .bind(token_id)
        .bind(user_id)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;
        Ok(res.rows_affected() > 0)
    }

    async fn authenticate_api_token(
        &self,
        token_hash: &str,
    ) -> Result<Option<(User, Uuid)>, ApiError> {
        let row = pg_query(
            "UPDATE api_tokens SET last_used_at = NOW()
             WHERE token_hash = $1 AND revoked_at IS NULL
             RETURNING id, user_id",
        )
        .bind(token_hash)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_err)?;

        let Some(tok) = row else {
            return Ok(None);
        };
        let token_id: Uuid = tok.get("id");
        let user_id: Uuid = tok.get("user_id");
        let user = self.get_user_by_id(user_id).await?;
        Ok(user.map(|u| (u, token_id)))
    }

    async fn sync_activity_batch(
        &self,
        user_id: Uuid,
        token_id: Option<Uuid>,
        events: &[ActivityEventInput],
    ) -> Result<SyncActivityResponse, ApiError> {
        let user = self
            .get_user_by_id(user_id)
            .await?
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

        let mut tx = self.pool.begin().await.map_err(map_err)?;
        let mut accepted = 0usize;
        let mut duplicates = 0usize;
        let mut touched_dates: HashSet<NaiveDate> = HashSet::new();

        for evt in events {
            let q_chars = evt.qualifying_characters.unwrap_or_else(|| {
                evt.characters_added
                    .saturating_add(evt.characters_deleted)
                    .min(300)
            });

            let inserted = pg_query(
                "INSERT INTO activity_events (
                    event_id, user_id, token_id, occurred_at, local_date, editor,
                    language_id, project_hash, file_hash, activity_type,
                    characters_added, characters_deleted, qualifying_chars,
                    files_modified, edit_event_count, save_event_count, session_id
                 ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
                 ON CONFLICT (event_id) DO NOTHING",
            )
            .bind(evt.event_id)
            .bind(user_id)
            .bind(token_id)
            .bind(evt.occurred_at)
            .bind(evt.local_date)
            .bind(&evt.editor)
            .bind(&evt.language_id)
            .bind(&evt.project_hash)
            .bind(&evt.file_hash)
            .bind(&evt.activity_type)
            .bind(evt.characters_added)
            .bind(evt.characters_deleted)
            .bind(q_chars)
            .bind(evt.files_modified)
            .bind(evt.edit_event_count)
            .bind(evt.save_event_count)
            .bind(evt.session_id)
            .execute(&mut *tx)
            .await
            .map_err(map_err)?;

            if inserted.rows_affected() == 0 {
                duplicates += 1;
                continue;
            }
            accepted += 1;
            touched_dates.insert(evt.local_date);

            let (add_c, del_c, q_c, edits, saves, files, nav) = match evt.activity_type.as_str() {
                "editing" => (
                    evt.characters_added,
                    evt.characters_deleted,
                    q_chars,
                    evt.edit_event_count,
                    0,
                    evt.files_modified,
                    0,
                ),
                "saving" => (0, 0, 0, 0, evt.save_event_count, 0, 0),
                "navigation" => (0, 0, 0, 0, 0, 0, 1),
                _ => (0, 0, 0, 0, 0, 0, 0),
            };

            pg_query(
                "INSERT INTO daily_user_activity (
                    user_id, local_date, characters_added, characters_deleted, qualifying_chars,
                    edit_event_count, save_event_count, files_modified_est, navigation_events
                 ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
                 ON CONFLICT (user_id, local_date) DO UPDATE SET
                    characters_added = daily_user_activity.characters_added + EXCLUDED.characters_added,
                    characters_deleted = daily_user_activity.characters_deleted + EXCLUDED.characters_deleted,
                    qualifying_chars = daily_user_activity.qualifying_chars + EXCLUDED.qualifying_chars,
                    edit_event_count = daily_user_activity.edit_event_count + EXCLUDED.edit_event_count,
                    save_event_count = daily_user_activity.save_event_count + EXCLUDED.save_event_count,
                    files_modified_est = daily_user_activity.files_modified_est + EXCLUDED.files_modified_est,
                    navigation_events = daily_user_activity.navigation_events + EXCLUDED.navigation_events,
                    updated_at = NOW()",
            )
            .bind(user_id)
            .bind(evt.local_date)
            .bind(add_c)
            .bind(del_c)
            .bind(q_c)
            .bind(edits)
            .bind(saves)
            .bind(files)
            .bind(nav)
            .execute(&mut *tx)
            .await
            .map_err(map_err)?;

            if matches!(evt.activity_type.as_str(), "editing" | "saving") {
                pg_query(
                    "INSERT INTO daily_language_activity (
                        user_id, local_date, language_id, characters_added, characters_deleted,
                        edit_event_count, save_event_count
                     ) VALUES ($1,$2,$3,$4,$5,$6,$7)
                     ON CONFLICT (user_id, local_date, language_id) DO UPDATE SET
                        characters_added = daily_language_activity.characters_added + EXCLUDED.characters_added,
                        characters_deleted = daily_language_activity.characters_deleted + EXCLUDED.characters_deleted,
                        edit_event_count = daily_language_activity.edit_event_count + EXCLUDED.edit_event_count,
                        save_event_count = daily_language_activity.save_event_count + EXCLUDED.save_event_count",
                )
                .bind(user_id)
                .bind(evt.local_date)
                .bind(&evt.language_id)
                .bind(evt.characters_added)
                .bind(evt.characters_deleted)
                .bind(evt.edit_event_count)
                .bind(evt.save_event_count)
                .execute(&mut *tx)
                .await
                .map_err(map_err)?;
            }
        }

        let mut sorted_dates: Vec<NaiveDate> = touched_dates.into_iter().collect();
        sorted_dates.sort();

        for d in sorted_dates {
            let row = pg_query(
                "SELECT * FROM daily_user_activity WHERE user_id = $1 AND local_date = $2",
            )
            .bind(user_id)
            .bind(d)
            .fetch_one(&mut *tx)
            .await
            .map_err(map_err)?;

            let was_met: bool = row.get("goal_met");
            let daily_row = DailyActivityRow {
                local_date: d,
                characters_added: row.get("characters_added"),
                characters_deleted: row.get("characters_deleted"),
                qualifying_chars: row.get("qualifying_chars"),
                edit_event_count: row.get("edit_event_count"),
                save_event_count: row.get("save_event_count"),
                files_modified_est: row.get("files_modified_est"),
                navigation_events: row.get("navigation_events"),
                goal_met: was_met,
            };

            let now_met = is_goal_met(&user, &daily_row);
            if now_met != was_met {
                pg_query(
                    "UPDATE daily_user_activity SET goal_met = $3, updated_at = NOW()
                     WHERE user_id = $1 AND local_date = $2",
                )
                .bind(user_id)
                .bind(d)
                .bind(now_met)
                .execute(&mut *tx)
                .await
                .map_err(map_err)?;
            }

            if now_met && !was_met {
                let srow = pg_query("SELECT * FROM user_streaks WHERE user_id = $1 FOR UPDATE")
                    .bind(user_id)
                    .fetch_optional(&mut *tx)
                    .await
                    .map_err(map_err)?;

                let mut streak = srow
                    .map(|r| StreakSnapshot {
                        current_streak: r.get("current_streak"),
                        longest_streak: r.get("longest_streak"),
                        last_completed_date: r.get("last_completed_date"),
                        total_qualifying_days: r.get("total_qualifying_days"),
                    })
                    .unwrap_or(StreakSnapshot {
                        current_streak: 0,
                        longest_streak: 0,
                        last_completed_date: None,
                        total_qualifying_days: 0,
                    });

                apply_goal_met_to_streak(&mut streak, d);

                pg_query(
                    "INSERT INTO user_streaks (user_id, current_streak, longest_streak, last_completed_date, total_qualifying_days, updated_at)
                     VALUES ($1,$2,$3,$4,$5,NOW())
                     ON CONFLICT (user_id) DO UPDATE SET
                        current_streak = EXCLUDED.current_streak,
                        longest_streak = EXCLUDED.longest_streak,
                        last_completed_date = EXCLUDED.last_completed_date,
                        total_qualifying_days = EXCLUDED.total_qualifying_days,
                        updated_at = NOW()",
                )
                .bind(user_id)
                .bind(streak.current_streak)
                .bind(streak.longest_streak)
                .bind(streak.last_completed_date)
                .bind(streak.total_qualifying_days)
                .execute(&mut *tx)
                .await
                .map_err(map_err)?;

                pg_query(
                    "INSERT INTO social_milestones (user_id, milestone_type, payload)
                     VALUES ($1, 'GOAL_MET', $2)",
                )
                .bind(user_id)
                .bind(json!({ "localDate": d, "streak": streak.current_streak }))
                .execute(&mut *tx)
                .await
                .map_err(map_err)?;

                if matches!(streak.current_streak, 3 | 7 | 14 | 30 | 60 | 100 | 365) {
                    pg_query(
                        "INSERT INTO social_milestones (user_id, milestone_type, payload)
                         VALUES ($1, $2, $3)",
                    )
                    .bind(user_id)
                    .bind(format!("STREAK_{}", streak.current_streak))
                    .bind(json!({ "streak": streak.current_streak }))
                    .execute(&mut *tx)
                    .await
                    .map_err(map_err)?;
                }

                let friend_ids: Vec<Uuid> = pg_query_scalar(
                    "SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END
                     FROM friendships
                     WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)",
                )
                .bind(user_id)
                .fetch_all(&mut *tx)
                .await
                .map_err(map_err)?;

                for fid in friend_ids {
                    let friend_met: Option<bool> = pg_query_scalar(
                        "SELECT goal_met FROM daily_user_activity WHERE user_id = $1 AND local_date = $2",
                    )
                    .bind(fid)
                    .bind(d)
                    .fetch_optional(&mut *tx)
                    .await
                    .map_err(map_err)?;

                    if friend_met == Some(true) {
                        let (ua, ub) = if user_id < fid { (user_id, fid) } else { (fid, user_id) };
                        let existing_fs = pg_query(
                            "SELECT current_streak, longest_streak, last_both_met_date
                             FROM friend_streaks WHERE user_a_id = $1 AND user_b_id = $2 FOR UPDATE",
                        )
                        .bind(ua)
                        .bind(ub)
                        .fetch_optional(&mut *tx)
                        .await
                        .map_err(map_err)?;

                        let (mut cur, mut best, last_both): (i32, i32, Option<NaiveDate>) =
                            existing_fs
                                .map(|r| (r.get("current_streak"), r.get("longest_streak"), r.get("last_both_met_date")))
                                .unwrap_or((0, 0, None));

                        if last_both != Some(d) {
                            if last_both.and_then(|x| x.succ_opt()) == Some(d) {
                                cur += 1;
                            } else if last_both.map(|x| d > x).unwrap_or(true) {
                                cur = 1;
                            }
                            if cur > best {
                                best = cur;
                            }
                            pg_query(
                                "INSERT INTO friend_streaks (user_a_id, user_b_id, current_streak, longest_streak, last_both_met_date)
                                 VALUES ($1,$2,$3,$4,$5)
                                 ON CONFLICT (user_a_id, user_b_id) DO UPDATE SET
                                    current_streak = EXCLUDED.current_streak,
                                    longest_streak = EXCLUDED.longest_streak,
                                    last_both_met_date = EXCLUDED.last_both_met_date",
                            )
                            .bind(ua)
                            .bind(ub)
                            .bind(cur)
                            .bind(best)
                            .bind(d)
                            .execute(&mut *tx)
                            .await
                            .map_err(map_err)?;
                        }
                    }
                }

                pg_query(
                    "UPDATE quest_participants qp
                     SET contribution = qp.contribution + 1
                     FROM friend_quests fq
                     WHERE qp.quest_id = fq.id
                       AND qp.user_id = $1
                       AND fq.goal_type = 'qualifying_days'
                       AND $2 >= fq.starts_on
                       AND $2 <= fq.ends_on",
                )
                .bind(user_id)
                .bind(d)
                .execute(&mut *tx)
                .await
                .map_err(map_err)?;
            }
        }

        for evt in events {
            if evt.activity_type == "editing" && accepted > 0 {
                pg_query(
                    "UPDATE quest_participants qp
                     SET contribution = qp.contribution + $3
                     FROM friend_quests fq
                     WHERE qp.quest_id = fq.id
                       AND qp.user_id = $1
                       AND fq.goal_type = 'edits'
                       AND $2 >= fq.starts_on
                       AND $2 <= fq.ends_on
                       AND (fq.language_filter IS NULL OR fq.language_filter = $4)",
                )
                .bind(user_id)
                .bind(evt.local_date)
                .bind(evt.edit_event_count)
                .bind(&evt.language_id)
                .execute(&mut *tx)
                .await
                .map_err(map_err)?;
            }
        }

        tx.commit().await.map_err(map_err)?;

        let today = local_date_for_tz(Utc::now(), &user.timezone);
        let today_row = pg_query(
            "SELECT * FROM daily_user_activity WHERE user_id = $1 AND local_date = $2",
        )
        .bind(user_id)
        .bind(today)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_err)?
        .map(|r| DailyActivityRow {
            local_date: today,
            characters_added: r.get("characters_added"),
            characters_deleted: r.get("characters_deleted"),
            qualifying_chars: r.get("qualifying_chars"),
            edit_event_count: r.get("edit_event_count"),
            save_event_count: r.get("save_event_count"),
            files_modified_est: r.get("files_modified_est"),
            navigation_events: r.get("navigation_events"),
            goal_met: r.get("goal_met"),
        })
        .unwrap_or_else(|| empty_daily_row(today));

        let streak = pg_query("SELECT * FROM user_streaks WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?
            .map(|r| StreakSnapshot {
                current_streak: r.get("current_streak"),
                longest_streak: r.get("longest_streak"),
                last_completed_date: r.get("last_completed_date"),
                total_qualifying_days: r.get("total_qualifying_days"),
            })
            .unwrap_or(StreakSnapshot {
                current_streak: 0,
                longest_streak: 0,
                last_completed_date: None,
                total_qualifying_days: 0,
            });

        Ok(SyncActivityResponse {
            accepted,
            duplicates,
            snapshot: ActivitySnapshot {
                local_date: today,
                edit_event_count: today_row.edit_event_count,
                characters_added: today_row.characters_added,
                characters_deleted: today_row.characters_deleted,
                qualifying_characters: today_row.qualifying_chars,
                files_modified: today_row.files_modified_est,
                goal_met_today: today_row.goal_met,
                current_streak: effective_streak(&streak, today),
                longest_streak: streak.longest_streak,
            },
        })
    }

    async fn get_analytics_overview(
        &self,
        user_id: Uuid,
        range: &str,
    ) -> Result<AnalyticsOverview, ApiError> {
        let user = self
            .get_user_by_id(user_id)
            .await?
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

        let window_days = match range {
            "7d" => 7,
            "30d" => 30,
            _ => 365,
        };
        let today = local_date_for_tz(Utc::now(), &user.timezone);
        let start_date = today - Duration::days(window_days - 1);

        let day_rows = pg_query(
            "SELECT * FROM daily_user_activity
             WHERE user_id = $1 AND local_date >= $2 AND local_date <= $3
             ORDER BY local_date ASC",
        )
        .bind(user_id)
        .bind(start_date)
        .bind(today)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        let days: Vec<DailyActivityRow> = day_rows
            .into_iter()
            .map(|r| DailyActivityRow {
                local_date: r.get("local_date"),
                characters_added: r.get("characters_added"),
                characters_deleted: r.get("characters_deleted"),
                qualifying_chars: r.get("qualifying_chars"),
                edit_event_count: r.get("edit_event_count"),
                save_event_count: r.get("save_event_count"),
                files_modified_est: r.get("files_modified_est"),
                navigation_events: r.get("navigation_events"),
                goal_met: r.get("goal_met"),
            })
            .collect();

        let lang_rows = pg_query(
            "SELECT language_id,
                    SUM(characters_added)::int4 AS characters_added,
                    SUM(characters_deleted)::int4 AS characters_deleted,
                    SUM(edit_event_count)::int4 AS edit_event_count,
                    SUM(save_event_count)::int4 AS save_event_count
             FROM daily_language_activity
             WHERE user_id = $1 AND local_date >= $2 AND local_date <= $3
             GROUP BY language_id
             ORDER BY edit_event_count DESC",
        )
        .bind(user_id)
        .bind(start_date)
        .bind(today)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        let languages: Vec<LanguageActivityRow> = lang_rows
            .into_iter()
            .map(|r| LanguageActivityRow {
                language_id: r.get("language_id"),
                characters_added: r.get("characters_added"),
                characters_deleted: r.get("characters_deleted"),
                edit_event_count: r.get("edit_event_count"),
                save_event_count: r.get("save_event_count"),
            })
            .collect();

        let totals = AnalyticsTotals {
            qualifying_days: days.iter().filter(|d| d.goal_met).count() as i32,
            total_edits: days.iter().map(|d| i64::from(d.edit_event_count)).sum(),
            total_characters_added: days.iter().map(|d| i64::from(d.characters_added)).sum(),
            total_characters_deleted: days.iter().map(|d| i64::from(d.characters_deleted)).sum(),
            total_saves: days.iter().map(|d| i64::from(d.save_event_count)).sum(),
            total_files_modified: days.iter().map(|d| i64::from(d.files_modified_est)).sum(),
        };

        let today_row = days
            .iter()
            .find(|d| d.local_date == today)
            .cloned()
            .unwrap_or_else(|| empty_daily_row(today));

        let mut streak = pg_query("SELECT * FROM user_streaks WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?
            .map(|r| StreakSnapshot {
                current_streak: r.get("current_streak"),
                longest_streak: r.get("longest_streak"),
                last_completed_date: r.get("last_completed_date"),
                total_qualifying_days: r.get("total_qualifying_days"),
            })
            .unwrap_or(StreakSnapshot {
                current_streak: 0,
                longest_streak: 0,
                last_completed_date: None,
                total_qualifying_days: 0,
            });
        streak.current_streak = effective_streak(&streak, today);

        Ok(AnalyticsOverview {
            range: range.to_string(),
            today: today_row,
            streak,
            days,
            languages,
            totals,
        })
    }

    async fn get_public_profile(
        &self,
        handle: &str,
        viewer_id: Option<Uuid>,
    ) -> Result<PublicProfileResponse, ApiError> {
        let target = self
            .get_user_by_handle(handle)
            .await?
            .ok_or_else(|| ApiError::NotFound("Profile not found".to_string()))?;

        let is_self = viewer_id == Some(target.id);
        let mut is_friend = false;
        let mut is_blocked = false;
        if let Some(vid) = viewer_id {
            if let Some(status) = sqlx::query_scalar::<_, String>(
                "SELECT status FROM friendships
                 WHERE (requester_id = $1 AND addressee_id = $2)
                    OR (requester_id = $2 AND addressee_id = $1)",
            )
            .bind(vid)
            .bind(target.id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?
            {
                is_friend = status == "accepted";
                is_blocked = status == "blocked";
            }
        }

        if is_blocked {
            return Err(ApiError::NotFound("Profile not found".to_string()));
        }
        match target.privacy_visibility.as_str() {
            "private" if !is_self => {
                return Err(ApiError::Forbidden("This profile is private".to_string()))
            }
            "friends" if !is_self && !is_friend => {
                return Err(ApiError::Forbidden(
                    "This profile is visible to friends only".to_string(),
                ))
            }
            _ => {}
        }

        let today = local_date_for_tz(Utc::now(), &target.timezone);
        let start = today - Duration::days(29);

        let streak = pg_query("SELECT * FROM user_streaks WHERE user_id = $1")
            .bind(target.id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?
            .map(|r| StreakSnapshot {
                current_streak: r.get("current_streak"),
                longest_streak: r.get("longest_streak"),
                last_completed_date: r.get("last_completed_date"),
                total_qualifying_days: r.get("total_qualifying_days"),
            })
            .unwrap_or(StreakSnapshot {
                current_streak: 0,
                longest_streak: 0,
                last_completed_date: None,
                total_qualifying_days: 0,
            });

        let recent_rows = pg_query(
            "SELECT local_date, goal_met, edit_event_count FROM daily_user_activity
             WHERE user_id = $1 AND local_date >= $2 AND local_date <= $3
             ORDER BY local_date ASC",
        )
        .bind(target.id)
        .bind(start)
        .bind(today)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        let recent_days = recent_rows
            .into_iter()
            .map(|r| PublicDaySummary {
                local_date: r.get("local_date"),
                goal_met: r.get("goal_met"),
                edit_event_count: r.get("edit_event_count"),
            })
            .collect();

        let languages = if target.share_languages {
            let lang_rows = pg_query(
                "SELECT language_id,
                        SUM(characters_added)::int4 AS characters_added,
                        SUM(characters_deleted)::int4 AS characters_deleted,
                        SUM(edit_event_count)::int4 AS edit_event_count,
                        SUM(save_event_count)::int4 AS save_event_count
                 FROM daily_language_activity
                 WHERE user_id = $1 AND local_date >= $2 AND local_date <= $3
                 GROUP BY language_id
                 ORDER BY edit_event_count DESC",
            )
            .bind(target.id)
            .bind(start)
            .bind(today)
            .fetch_all(&self.pool)
            .await
            .map_err(map_err)?;
            Some(
                lang_rows
                    .into_iter()
                    .map(|r| LanguageActivityRow {
                        language_id: r.get("language_id"),
                        characters_added: r.get("characters_added"),
                        characters_deleted: r.get("characters_deleted"),
                        edit_event_count: r.get("edit_event_count"),
                        save_event_count: r.get("save_event_count"),
                    })
                    .collect(),
            )
        } else {
            None
        };

        Ok(PublicProfileResponse {
            handle: target.handle,
            display_name: target.display_name,
            avatar_url: target.avatar_url,
            bio: target.bio,
            current_streak: effective_streak(&streak, today),
            longest_streak: streak.longest_streak,
            total_qualifying_days: streak.total_qualifying_days,
            is_friend,
            languages,
            recent_days,
        })
    }

    async fn list_friends(&self, user_id: Uuid) -> Result<Vec<FriendEntry>, ApiError> {
        let rows = pg_query(
            "SELECT f.id AS friendship_id, f.status, f.requester_id, f.addressee_id,
                    u.id AS other_id, u.handle, u.display_name, u.avatar_url, u.timezone,
                    COALESCE(us.current_streak, 0) AS current_streak,
                    us.last_completed_date
             FROM friendships f
             JOIN users u ON u.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
             LEFT JOIN user_streaks us ON us.user_id = u.id
             WHERE f.status <> 'blocked' AND (f.requester_id = $1 OR f.addressee_id = $1)",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        let mut list = Vec::new();
        for r in rows {
            let other_id: Uuid = r.get("other_id");
            let status: String = r.get("status");
            let requester_id: Uuid = r.get("requester_id");
            let direction = if status == "accepted" {
                "accepted"
            } else if requester_id == user_id {
                "outgoing"
            } else {
                "incoming"
            };
            let tz: String = r.get("timezone");
            let today = local_date_for_tz(Utc::now(), &tz);

            let today_stats = pg_query(
                "SELECT goal_met, edit_event_count FROM daily_user_activity WHERE user_id = $1 AND local_date = $2",
            )
            .bind(other_id)
            .bind(today)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?;

            let (ua, ub) = if user_id < other_id { (user_id, other_id) } else { (other_id, user_id) };
            let fs_row = pg_query(
                "SELECT current_streak, last_both_met_date FROM friend_streaks WHERE user_a_id = $1 AND user_b_id = $2",
            )
            .bind(ua)
            .bind(ub)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?;

            let friend_streak = fs_row
                .map(|fs| {
                    let last: Option<NaiveDate> = fs.get("last_both_met_date");
                    match last {
                        Some(d) if d == today || d.succ_opt() == Some(today) => fs.get("current_streak"),
                        _ => 0,
                    }
                })
                .unwrap_or(0);

            let streak_snap = StreakSnapshot {
                current_streak: r.get("current_streak"),
                longest_streak: 0,
                last_completed_date: r.get("last_completed_date"),
                total_qualifying_days: 0,
            };

            list.push(FriendEntry {
                friendship_id: r.get("friendship_id"),
                user_id: other_id,
                handle: r.get("handle"),
                display_name: r.get("display_name"),
                avatar_url: r.get("avatar_url"),
                status,
                direction: direction.to_string(),
                current_streak: effective_streak(&streak_snap, today),
                friend_streak,
                goal_met_today: today_stats.as_ref().map(|x| x.get("goal_met")).unwrap_or(false),
                edits_today: today_stats.as_ref().map(|x| x.get("edit_event_count")).unwrap_or(0),
            });
        }
        Ok(list)
    }

    async fn send_friend_request(
        &self,
        requester_id: Uuid,
        target_handle: &str,
    ) -> Result<Uuid, ApiError> {
        let target = self
            .get_user_by_handle(target_handle)
            .await?
            .ok_or_else(|| ApiError::NotFound("Target developer handle not found".to_string()))?;

        if target.id == requester_id {
            return Err(ApiError::BadRequest("Cannot add yourself as a friend".to_string()));
        }

        let existing: Option<String> = pg_query_scalar(
            "SELECT status FROM friendships
             WHERE (requester_id = $1 AND addressee_id = $2)
                OR (requester_id = $2 AND addressee_id = $1)",
        )
        .bind(requester_id)
        .bind(target.id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_err)?;

        if let Some(status) = existing {
            return match status.as_str() {
                "blocked" => Err(ApiError::Forbidden("Cannot send request to this user".to_string())),
                "accepted" => Err(ApiError::Conflict("You are already friends".to_string())),
                _ => Err(ApiError::Conflict("A pending friend request already exists".to_string())),
            };
        }

        let id: Uuid = pg_query_scalar(
            "INSERT INTO friendships (requester_id, addressee_id, status)
             VALUES ($1, $2, 'pending') RETURNING id",
        )
        .bind(requester_id)
        .bind(target.id)
        .fetch_one(&self.pool)
        .await
        .map_err(map_err)?;
        Ok(id)
    }

    async fn respond_friend_request(
        &self,
        user_id: Uuid,
        friendship_id: Uuid,
        action: &str,
    ) -> Result<(), ApiError> {
        let row = pg_query(
            "SELECT requester_id, addressee_id FROM friendships WHERE id = $1",
        )
        .bind(friendship_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_err)?
        .ok_or_else(|| ApiError::NotFound("Friend request not found".to_string()))?;

        let requester_id: Uuid = row.get("requester_id");
        let addressee_id: Uuid = row.get("addressee_id");
        if requester_id != user_id && addressee_id != user_id {
            return Err(ApiError::Forbidden("Not authorized for this friendship".to_string()));
        }

        match action {
            "accept" => {
                if addressee_id != user_id {
                    return Err(ApiError::Forbidden(
                        "Only the recipient can accept a friend request".to_string(),
                    ));
                }
                pg_query(
                    "UPDATE friendships SET status = 'accepted', updated_at = NOW() WHERE id = $1",
                )
                .bind(friendship_id)
                .execute(&self.pool)
                .await
                .map_err(map_err)?;
            }
            "decline" => {
                pg_query("DELETE FROM friendships WHERE id = $1")
                    .bind(friendship_id)
                    .execute(&self.pool)
                    .await
                    .map_err(map_err)?;
            }
            "block" => {
                pg_query(
                    "UPDATE friendships SET status = 'blocked', updated_at = NOW() WHERE id = $1",
                )
                .bind(friendship_id)
                .execute(&self.pool)
                .await
                .map_err(map_err)?;
            }
            _ => {
                return Err(ApiError::BadRequest(
                    "action must be 'accept', 'decline', or 'block'".to_string(),
                ))
            }
        }
        Ok(())
    }

    async fn remove_friend(&self, user_id: Uuid, friend_user_id: Uuid) -> Result<(), ApiError> {
        let res = pg_query(
            "DELETE FROM friendships
             WHERE (requester_id = $1 AND addressee_id = $2)
                OR (requester_id = $2 AND addressee_id = $1)",
        )
        .bind(user_id)
        .bind(friend_user_id)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;
        if res.rows_affected() == 0 {
            return Err(ApiError::NotFound("Friendship not found".to_string()));
        }
        let (ua, ub) = if user_id < friend_user_id {
            (user_id, friend_user_id)
        } else {
            (friend_user_id, user_id)
        };
        pg_query("DELETE FROM friend_streaks WHERE user_a_id = $1 AND user_b_id = $2")
            .bind(ua)
            .bind(ub)
            .execute(&self.pool)
            .await
            .map_err(map_err)?;
        Ok(())
    }

    async fn get_friends_feed(
        &self,
        user_id: Uuid,
        limit: usize,
    ) -> Result<Vec<MilestoneFeedItem>, ApiError> {
        let rows = pg_query(
            "SELECT m.id, m.user_id, u.handle, u.display_name, u.avatar_url,
                    m.milestone_type, m.payload, m.occurred_at,
                    COALESCE(SUM(CASE WHEN mr.reaction_type = 'kudos' THEN 1 ELSE 0 END), 0) AS kudos_count,
                    COALESCE(SUM(CASE WHEN mr.reaction_type = 'nudge' THEN 1 ELSE 0 END), 0) AS nudge_count,
                    MAX(CASE WHEN mr.reactor_id = $1 THEN mr.reaction_type ELSE NULL END) AS my_reaction
             FROM social_milestones m
             JOIN users u ON u.id = m.user_id
             LEFT JOIN milestone_reactions mr ON mr.milestone_id = m.id
             WHERE m.user_id = $1
                OR EXISTS (
                    SELECT 1 FROM friendships f
                    WHERE f.status = 'accepted'
                      AND ((f.requester_id = $1 AND f.addressee_id = m.user_id)
                        OR (f.addressee_id = $1 AND f.requester_id = m.user_id))
                )
             GROUP BY m.id, u.id
             ORDER BY m.occurred_at DESC
             LIMIT $2",
        )
        .bind(user_id)
        .bind(limit as i64)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        Ok(rows
            .into_iter()
            .map(|r| MilestoneFeedItem {
                id: r.get("id"),
                user_id: r.get("user_id"),
                handle: r.get("handle"),
                display_name: r.get("display_name"),
                avatar_url: r.get("avatar_url"),
                milestone_type: r.get("milestone_type"),
                payload: r.get("payload"),
                occurred_at: r.get("occurred_at"),
                kudos_count: r.get("kudos_count"),
                nudge_count: r.get("nudge_count"),
                my_reaction: r.get("my_reaction"),
            })
            .collect())
    }

    async fn set_milestone_reaction(
        &self,
        user_id: Uuid,
        milestone_id: Uuid,
        reaction_type: &str,
    ) -> Result<(), ApiError> {
        if !matches!(reaction_type, "kudos" | "nudge") {
            return Err(ApiError::BadRequest(
                "reactionType must be 'kudos' or 'nudge'".to_string(),
            ));
        }
        let owner_id: Uuid =
            pg_query_scalar("SELECT user_id FROM social_milestones WHERE id = $1")
                .bind(milestone_id)
                .fetch_optional(&self.pool)
                .await
                .map_err(map_err)?
                .ok_or_else(|| ApiError::NotFound("Milestone not found".to_string()))?;

        if owner_id != user_id {
            let is_friend: Option<String> = pg_query_scalar(
                "SELECT status FROM friendships
                 WHERE status = 'accepted'
                   AND ((requester_id = $1 AND addressee_id = $2)
                     OR (requester_id = $2 AND addressee_id = $1))",
            )
            .bind(user_id)
            .bind(owner_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?;
            if is_friend.is_none() {
                return Err(ApiError::Forbidden(
                    "You can only react to your own or accepted friends' milestones".to_string(),
                ));
            }
        }

        pg_query(
            "INSERT INTO milestone_reactions (milestone_id, reactor_id, reaction_type)
             VALUES ($1, $2, $3)
             ON CONFLICT (milestone_id, reactor_id) DO UPDATE SET reaction_type = EXCLUDED.reaction_type",
        )
        .bind(milestone_id)
        .bind(user_id)
        .bind(reaction_type)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;
        Ok(())
    }

    async fn get_weekly_leaderboard(
        &self,
        user_id: Uuid,
    ) -> Result<Vec<WeeklyLeaderboardEntry>, ApiError> {
        let rows = pg_query(
            "SELECT u.id, u.handle, u.display_name, u.avatar_url, u.timezone,
                    COALESCE(us.current_streak, 0) AS current_streak,
                    us.last_completed_date
             FROM users u
             LEFT JOIN user_streaks us ON us.user_id = u.id
             WHERE u.id = $1
                OR EXISTS (
                    SELECT 1 FROM friendships f
                    WHERE f.status = 'accepted'
                      AND ((f.requester_id = $1 AND f.addressee_id = u.id)
                        OR (f.addressee_id = $1 AND f.requester_id = u.id))
                )",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        let mut entries = Vec::new();
        for r in rows {
            let uid: Uuid = r.get("id");
            let tz: String = r.get("timezone");
            let today = local_date_for_tz(Utc::now(), &tz);
            let days_from_mon = i64::from(today.weekday().num_days_from_monday());
            let week_start = today - Duration::days(days_from_mon);

            let agg = pg_query(
                "SELECT COALESCE(SUM(CASE WHEN goal_met THEN 1 ELSE 0 END), 0)::int4 AS qualifying_days,
                        COALESCE(SUM(LEAST(edit_event_count, 200)), 0)::int8 AS capped_score
                 FROM daily_user_activity
                 WHERE user_id = $1 AND local_date >= $2 AND local_date <= $3",
            )
            .bind(uid)
            .bind(week_start)
            .bind(today)
            .fetch_one(&self.pool)
            .await
            .map_err(map_err)?;

            let streak_snap = StreakSnapshot {
                current_streak: r.get("current_streak"),
                longest_streak: 0,
                last_completed_date: r.get("last_completed_date"),
                total_qualifying_days: 0,
            };

            entries.push(WeeklyLeaderboardEntry {
                rank: 0,
                user_id: uid,
                handle: r.get("handle"),
                display_name: r.get("display_name"),
                avatar_url: r.get("avatar_url"),
                qualifying_days: agg.get("qualifying_days"),
                capped_activity_score: agg.get("capped_score"),
                current_streak: effective_streak(&streak_snap, today),
                is_me: uid == user_id,
            });
        }

        entries.sort_by(|a, b| {
            b.qualifying_days
                .cmp(&a.qualifying_days)
                .then_with(|| b.capped_activity_score.cmp(&a.capped_activity_score))
                .then_with(|| b.current_streak.cmp(&a.current_streak))
                .then_with(|| a.handle.cmp(&b.handle))
        });

        for (idx, item) in entries.iter_mut().enumerate() {
            item.rank = idx + 1;
        }
        Ok(entries)
    }

    async fn prune_old_activity_events(&self, older_than_days: i64) -> Result<u64, ApiError> {
        let cutoff: DateTime<Utc> = Utc::now() - Duration::days(older_than_days);
        let res = pg_query("DELETE FROM activity_events WHERE created_at < $1")
            .bind(cutoff)
            .execute(&self.pool)
            .await
            .map_err(map_err)?;
        Ok(res.rows_affected())
    }

    async fn register_push_device(
        &self,
        user_id: Uuid,
        req: RegisterPushDeviceRequest,
    ) -> Result<(), ApiError> {
        pg_query(
            "INSERT INTO push_devices (user_id, expo_push_token, platform, active, last_seen_at)
             VALUES ($1, $2, $3, TRUE, NOW())
             ON CONFLICT (expo_push_token) DO UPDATE SET
                user_id = EXCLUDED.user_id,
                platform = EXCLUDED.platform,
                active = TRUE,
                last_seen_at = NOW()",
        )
        .bind(user_id)
        .bind(&req.expo_push_token)
        .bind(&req.platform)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;
        Ok(())
    }

    async fn get_notification_preferences(
        &self,
        user_id: Uuid,
    ) -> Result<NotificationPreferences, ApiError> {
        let row = pg_query("SELECT * FROM notification_preferences WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?;
        Ok(row
            .map(|r| NotificationPreferences {
                streak_reminders: r.get("streak_reminders"),
                friend_milestones: r.get("friend_milestones"),
                leaderboard_overtakes: r.get("leaderboard_overtakes"),
                weekly_digest: r.get("weekly_digest"),
                quiet_hours_start_local: r.get("quiet_hours_start_local"),
                quiet_hours_end_local: r.get("quiet_hours_end_local"),
                reminder_hour_local: r.get("reminder_hour_local"),
            })
            .unwrap_or_default())
    }

    async fn update_notification_preferences(
        &self,
        user_id: Uuid,
        patch: UpdateNotificationPreferencesRequest,
    ) -> Result<NotificationPreferences, ApiError> {
        let mut prefs = self.get_notification_preferences(user_id).await?;
        if let Some(v) = patch.streak_reminders {
            prefs.streak_reminders = v;
        }
        if let Some(v) = patch.friend_milestones {
            prefs.friend_milestones = v;
        }
        if let Some(v) = patch.leaderboard_overtakes {
            prefs.leaderboard_overtakes = v;
        }
        if let Some(v) = patch.weekly_digest {
            prefs.weekly_digest = v;
        }
        if let Some(v) = patch.quiet_hours_start_local {
            prefs.quiet_hours_start_local = v;
        }
        if let Some(v) = patch.quiet_hours_end_local {
            prefs.quiet_hours_end_local = v;
        }
        if let Some(v) = patch.reminder_hour_local {
            prefs.reminder_hour_local = v;
        }

        pg_query(
            "INSERT INTO notification_preferences (
                user_id, streak_reminders, friend_milestones, leaderboard_overtakes,
                weekly_digest, quiet_hours_start_local, quiet_hours_end_local, reminder_hour_local
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
             ON CONFLICT (user_id) DO UPDATE SET
                streak_reminders = EXCLUDED.streak_reminders,
                friend_milestones = EXCLUDED.friend_milestones,
                leaderboard_overtakes = EXCLUDED.leaderboard_overtakes,
                weekly_digest = EXCLUDED.weekly_digest,
                quiet_hours_start_local = EXCLUDED.quiet_hours_start_local,
                quiet_hours_end_local = EXCLUDED.quiet_hours_end_local,
                reminder_hour_local = EXCLUDED.reminder_hour_local",
        )
        .bind(user_id)
        .bind(prefs.streak_reminders)
        .bind(prefs.friend_milestones)
        .bind(prefs.leaderboard_overtakes)
        .bind(prefs.weekly_digest)
        .bind(&prefs.quiet_hours_start_local)
        .bind(&prefs.quiet_hours_end_local)
        .bind(prefs.reminder_hour_local)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;

        Ok(prefs)
    }

    async fn list_quests(&self, user_id: Uuid) -> Result<Vec<QuestView>, ApiError> {
        let rows = pg_query(
            "SELECT fq.* FROM friend_quests fq
             WHERE fq.creator_id = $1
                OR EXISTS (SELECT 1 FROM quest_participants qp WHERE qp.quest_id = fq.id AND qp.user_id = $1)
                OR EXISTS (
                    SELECT 1 FROM friendships f
                    WHERE f.status = 'accepted'
                      AND ((f.requester_id = $1 AND f.addressee_id = fq.creator_id)
                        OR (f.addressee_id = $1 AND f.requester_id = fq.creator_id))
                )
             ORDER BY fq.starts_on DESC, fq.created_at DESC",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        let mut list = Vec::new();
        for r in rows {
            list.push(self.build_pg_quest_view(&r, user_id).await?);
        }
        Ok(list)
    }

    async fn create_quest(&self, user_id: Uuid, req: CreateQuestRequest) -> Result<QuestView, ApiError> {
        let user = self
            .get_user_by_id(user_id)
            .await?
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;
        let today = local_date_for_tz(Utc::now(), &user.timezone);
        let duration = req.duration_days.unwrap_or(7).clamp(3, 14);
        let ends_on = today + Duration::days(duration - 1);

        let mut tx = self.pool.begin().await.map_err(map_err)?;
        let qrow = pg_query(
            "INSERT INTO friend_quests (creator_id, title, goal_type, target_value, language_filter, starts_on, ends_on)
             VALUES ($1,$2,$3,$4,$5,$6,$7)
             RETURNING *",
        )
        .bind(user_id)
        .bind(req.title.trim())
        .bind(&req.goal_type)
        .bind(req.target_value)
        .bind(req.language_filter.filter(|s| !s.trim().is_empty()))
        .bind(today)
        .bind(ends_on)
        .fetch_one(&mut *tx)
        .await
        .map_err(map_err)?;

        let qid: Uuid = qrow.get("id");
        pg_query("INSERT INTO quest_participants (quest_id, user_id, contribution) VALUES ($1, $2, 0)")
            .bind(qid)
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(map_err)?;
        tx.commit().await.map_err(map_err)?;

        self.build_pg_quest_view(&qrow, user_id).await
    }

    async fn join_quest(&self, user_id: Uuid, quest_id: Uuid) -> Result<QuestView, ApiError> {
        let qrow = pg_query("SELECT * FROM friend_quests WHERE id = $1")
            .bind(quest_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?
            .ok_or_else(|| ApiError::NotFound("Quest not found".to_string()))?;

        let creator_id: Uuid = qrow.get("creator_id");
        if creator_id != user_id {
            let is_friend: Option<String> = pg_query_scalar(
                "SELECT status FROM friendships
                 WHERE status = 'accepted'
                   AND ((requester_id = $1 AND addressee_id = $2)
                     OR (requester_id = $2 AND addressee_id = $1))",
            )
            .bind(user_id)
            .bind(creator_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_err)?;
            if is_friend.is_none() {
                return Err(ApiError::Forbidden(
                    "Only friends of the quest creator can join".to_string(),
                ));
            }
        }

        pg_query(
            "INSERT INTO quest_participants (quest_id, user_id, contribution)
             VALUES ($1, $2, 0) ON CONFLICT DO NOTHING",
        )
        .bind(quest_id)
        .bind(user_id)
        .execute(&self.pool)
        .await
        .map_err(map_err)?;

        self.build_pg_quest_view(&qrow, user_id).await
    }

    async fn record_practice_attempt(
        &self,
        user_id: Uuid,
        req: RecordPracticeAttemptRequest,
    ) -> Result<PracticeAttemptView, ApiError> {
        let r = pg_query(
            "INSERT INTO practice_attempts (user_id, topic_id, language_id, score, total_questions)
             VALUES ($1,$2,$3,$4,$5)
             RETURNING id, topic_id, language_id, score, total_questions, completed_at",
        )
        .bind(user_id)
        .bind(&req.topic_id)
        .bind(&req.language_id)
        .bind(req.score)
        .bind(req.total_questions)
        .fetch_one(&self.pool)
        .await
        .map_err(map_err)?;

        Ok(PracticeAttemptView {
            id: r.get("id"),
            topic_id: r.get("topic_id"),
            language_id: r.get("language_id"),
            score: r.get("score"),
            total_questions: r.get("total_questions"),
            completed_at: r.get("completed_at"),
        })
    }

    async fn get_practice_summary(&self, user_id: Uuid) -> Result<PracticeSummaryResponse, ApiError> {
        let agg = pg_query(
            "SELECT COUNT(*)::int8 AS total_sessions,
                    COALESCE(SUM(score), 0)::int8 AS total_correct,
                    COALESCE(SUM(total_questions), 0)::int8 AS total_questions
             FROM practice_attempts WHERE user_id = $1",
        )
        .bind(user_id)
        .fetch_one(&self.pool)
        .await
        .map_err(map_err)?;

        let total_sessions: i64 = agg.get("total_sessions");
        let total_correct: i64 = agg.get("total_correct");
        let total_questions: i64 = agg.get("total_questions");
        let accuracy_percent = if total_questions > 0 {
            ((total_correct as f64 / total_questions as f64) * 1000.0).round() / 10.0
        } else {
            0.0
        };

        let rows = pg_query(
            "SELECT id, topic_id, language_id, score, total_questions, completed_at
             FROM practice_attempts WHERE user_id = $1
             ORDER BY completed_at DESC LIMIT 15",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        let recent_attempts = rows
            .into_iter()
            .map(|r| PracticeAttemptView {
                id: r.get("id"),
                topic_id: r.get("topic_id"),
                language_id: r.get("language_id"),
                score: r.get("score"),
                total_questions: r.get("total_questions"),
                completed_at: r.get("completed_at"),
            })
            .collect();

        Ok(PracticeSummaryResponse {
            total_sessions,
            total_correct,
            total_questions,
            accuracy_percent,
            recent_attempts,
        })
    }
}

impl PgStore {
    async fn build_pg_quest_view(
        &self,
        qrow: &sqlx::postgres::PgRow,
        viewer_id: Uuid,
    ) -> Result<QuestView, ApiError> {
        let qid: Uuid = qrow.get("id");
        let prows = pg_query(
            "SELECT qp.user_id, u.handle, u.display_name, qp.contribution
             FROM quest_participants qp
             JOIN users u ON u.id = qp.user_id
             WHERE qp.quest_id = $1
             ORDER BY qp.contribution DESC",
        )
        .bind(qid)
        .fetch_all(&self.pool)
        .await
        .map_err(map_err)?;

        let mut total_progress = 0i32;
        let mut joined = false;
        let mut participants = Vec::new();
        for p in prows {
            let uid: Uuid = p.get("user_id");
            let contrib: i32 = p.get("contribution");
            total_progress += contrib;
            if uid == viewer_id {
                joined = true;
            }
            participants.push(QuestParticipantView {
                user_id: uid,
                handle: p.get("handle"),
                display_name: p.get("display_name"),
                contribution: contrib,
            });
        }

        let target_value: i32 = qrow.get("target_value");
        Ok(QuestView {
            id: qid,
            creator_id: qrow.get("creator_id"),
            title: qrow.get("title"),
            goal_type: qrow.get("goal_type"),
            target_value,
            total_progress,
            completed: total_progress >= target_value,
            language_filter: qrow.get("language_filter"),
            starts_on: qrow.get("starts_on"),
            ends_on: qrow.get("ends_on"),
            joined,
            participants,
        })
    }
}
