use std::sync::Arc;

use async_trait::async_trait;
use chrono::NaiveDate;
use uuid::Uuid;

use crate::error::ApiError;
use crate::models::{
    ActivityEventInput, AnalyticsOverview, ApiTokenView, AuditLogEntry, CreateQuestRequest,
    FriendEntry, MilestoneFeedItem, NotificationPreferences, PracticeAttemptView,
    PracticeSummaryResponse, PublicProfileResponse, QuestView, RecordPracticeAttemptRequest,
    RegisterPushDeviceRequest, SyncActivityResponse, UpdateMeRequest,
    UpdateNotificationPreferencesRequest, User, UserExportArchive, WeeklyLeaderboardEntry,
};

pub mod memory;
pub mod postgres;

pub type DynStore = Arc<dyn Store>;

#[derive(Clone, Debug)]
pub struct UserAuthSecrets {
    pub user: User,
    pub password_hash: Option<String>,
    pub mfa_secret_enc: Option<String>,
    pub mfa_pending_secret_enc: Option<String>,
    pub mfa_recovery_hashes: Vec<String>,
}

#[derive(Clone, Debug)]
pub struct OAuthUserProfile {
    pub provider: String,
    pub provider_user_id: String,
    pub handle_hint: String,
    pub display_name: String,
    pub email: Option<String>,
    pub email_verified: bool,
    pub avatar_url: Option<String>,
}

#[async_trait]
pub trait Store: Send + Sync {
    async fn upsert_oauth_user(&self, profile: OAuthUserProfile) -> Result<User, ApiError>;
    async fn create_password_user(
        &self,
        email: &str,
        handle: &str,
        display_name: &str,
        password_hash: &str,
    ) -> Result<User, ApiError>;
    async fn get_user_auth_by_identifier(
        &self,
        identifier: &str,
    ) -> Result<Option<UserAuthSecrets>, ApiError>;
    async fn get_user_auth_by_id(&self, user_id: Uuid) -> Result<Option<UserAuthSecrets>, ApiError>;
    async fn set_pending_mfa_secret(
        &self,
        user_id: Uuid,
        secret_enc: &str,
    ) -> Result<(), ApiError>;
    async fn enable_mfa(
        &self,
        user_id: Uuid,
        secret_enc: &str,
        recovery_hashes: &[String],
    ) -> Result<(), ApiError>;
    async fn update_recovery_hashes(
        &self,
        user_id: Uuid,
        recovery_hashes: &[String],
    ) -> Result<(), ApiError>;
    async fn disable_mfa(&self, user_id: Uuid) -> Result<(), ApiError>;
    async fn update_password_hash(
        &self,
        user_id: Uuid,
        password_hash: &str,
    ) -> Result<(), ApiError>;
    async fn record_audit_log(
        &self,
        user_id: Option<Uuid>,
        actor_ip: Option<&str>,
        event_type: &str,
        metadata: serde_json::Value,
    ) -> Result<(), ApiError>;
    async fn list_audit_logs(
        &self,
        user_id: Option<Uuid>,
        limit: usize,
    ) -> Result<Vec<AuditLogEntry>, ApiError>;
    async fn get_user_by_id(&self, user_id: Uuid) -> Result<Option<User>, ApiError>;
    async fn get_user_by_handle(&self, handle: &str) -> Result<Option<User>, ApiError>;
    async fn update_user(&self, user_id: Uuid, patch: UpdateMeRequest) -> Result<User, ApiError>;
    async fn delete_user(&self, user_id: Uuid) -> Result<(), ApiError>;
    async fn export_user_data(&self, user_id: Uuid) -> Result<UserExportArchive, ApiError>;

    async fn list_api_tokens(&self, user_id: Uuid) -> Result<Vec<ApiTokenView>, ApiError>;
    async fn create_api_token(
        &self,
        user_id: Uuid,
        name: &str,
        editor: &str,
        token_hash: &str,
    ) -> Result<ApiTokenView, ApiError>;
    async fn revoke_api_token(&self, user_id: Uuid, token_id: Uuid) -> Result<bool, ApiError>;
    async fn authenticate_api_token(&self, token_hash: &str) -> Result<Option<(User, Uuid)>, ApiError>;

    async fn sync_activity_batch(
        &self,
        user_id: Uuid,
        token_id: Option<Uuid>,
        events: &[ActivityEventInput],
    ) -> Result<SyncActivityResponse, ApiError>;

    async fn get_analytics_overview(
        &self,
        user_id: Uuid,
        range: &str,
    ) -> Result<AnalyticsOverview, ApiError>;

    async fn get_public_profile(
        &self,
        handle: &str,
        viewer_id: Option<Uuid>,
    ) -> Result<PublicProfileResponse, ApiError>;

    async fn list_friends(&self, user_id: Uuid) -> Result<Vec<FriendEntry>, ApiError>;
    async fn send_friend_request(&self, requester_id: Uuid, target_handle: &str) -> Result<Uuid, ApiError>;
    async fn respond_friend_request(
        &self,
        user_id: Uuid,
        friendship_id: Uuid,
        action: &str,
    ) -> Result<(), ApiError>;
    async fn remove_friend(&self, user_id: Uuid, friend_user_id: Uuid) -> Result<(), ApiError>;

    async fn get_friends_feed(&self, user_id: Uuid, limit: usize) -> Result<Vec<MilestoneFeedItem>, ApiError>;
    async fn set_milestone_reaction(
        &self,
        user_id: Uuid,
        milestone_id: Uuid,
        reaction_type: &str,
    ) -> Result<(), ApiError>;

    async fn get_weekly_leaderboard(&self, user_id: Uuid) -> Result<Vec<WeeklyLeaderboardEntry>, ApiError>;

    async fn prune_old_activity_events(&self, older_than_days: i64) -> Result<u64, ApiError>;

    // Stage 5: Push Devices, Notifications, Friend Quests, Practice Tracking
    async fn register_push_device(
        &self,
        user_id: Uuid,
        req: RegisterPushDeviceRequest,
    ) -> Result<(), ApiError>;
    async fn get_notification_preferences(
        &self,
        user_id: Uuid,
    ) -> Result<NotificationPreferences, ApiError>;
    async fn update_notification_preferences(
        &self,
        user_id: Uuid,
        patch: UpdateNotificationPreferencesRequest,
    ) -> Result<NotificationPreferences, ApiError>;

    async fn list_quests(&self, user_id: Uuid) -> Result<Vec<QuestView>, ApiError>;
    async fn create_quest(&self, user_id: Uuid, req: CreateQuestRequest) -> Result<QuestView, ApiError>;
    async fn join_quest(&self, user_id: Uuid, quest_id: Uuid) -> Result<QuestView, ApiError>;

    async fn record_practice_attempt(
        &self,
        user_id: Uuid,
        req: RecordPracticeAttemptRequest,
    ) -> Result<PracticeAttemptView, ApiError>;
    async fn get_practice_summary(&self, user_id: Uuid) -> Result<PracticeSummaryResponse, ApiError>;
}

pub fn empty_daily_row(local_date: NaiveDate) -> crate::models::DailyActivityRow {
    crate::models::DailyActivityRow {
        local_date,
        characters_added: 0,
        characters_deleted: 0,
        qualifying_chars: 0,
        edit_event_count: 0,
        save_event_count: 0,
        files_modified_est: 0,
        navigation_events: 0,
        goal_met: false,
    }
}

/// Builds either the in-memory store or PostgreSQL-backed store from environment configuration.
pub async fn init_store(config: &crate::config::AppConfig, max_connections: u32) -> DynStore {
    if config.use_memory_store {
        tracing::warn!(
            "USE_MEMORY_STORE enabled (or DATABASE_URL unset). Running with in-memory store."
        );
        Arc::new(memory::MemoryStore::new())
    } else {
        let db_url = config
            .database_url
            .as_deref()
            .expect("DATABASE_URL required when USE_MEMORY_STORE is false");
        let pg = postgres::PgStore::connect(db_url, max_connections)
            .await
            .expect("Failed to initialize PostgreSQL store");
        Arc::new(pg)
    }
}
