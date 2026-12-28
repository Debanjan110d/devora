use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub id: Uuid,
    pub handle: String,
    pub display_name: String,
    pub email: Option<String>,
    pub avatar_url: Option<String>,
    pub bio: String,
    pub timezone: String,
    pub timezone_changed_at: Option<DateTime<Utc>>,
    pub goal_min_edits: i32,
    pub goal_min_chars: i32,
    pub goal_min_files: i16,
    pub privacy_visibility: String,
    pub share_languages: bool,
    #[serde(default = "default_role")]
    pub role: String,
    #[serde(default)]
    pub mfa_enabled: bool,
    #[serde(default)]
    pub has_password: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

fn default_role() -> String {
    "member".to_string()
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLogEntry {
    pub id: Uuid,
    pub user_id: Option<Uuid>,
    pub actor_ip: Option<String>,
    pub event_type: String,
    pub metadata: serde_json::Value,
    pub created_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MfaSetupResponse {
    pub secret_base32: String,
    pub otpauth_uri: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MfaRecoveryResponse {
    pub recovery_codes: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiTokenView {
    pub id: Uuid,
    pub name: String,
    pub editor: String,
    pub last_used_at: Option<DateTime<Utc>>,
    pub revoked_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StreakSnapshot {
    pub current_streak: i32,
    pub longest_streak: i32,
    pub last_completed_date: Option<NaiveDate>,
    pub total_qualifying_days: i32,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SyncActivityRequest {
    pub client_schema_version: u16,
    pub events: Vec<ActivityEventInput>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ActivityEventInput {
    pub event_id: Uuid,
    pub occurred_at: DateTime<Utc>,
    pub local_date: NaiveDate,
    pub editor: String,
    pub language_id: String,
    pub project_hash: String,
    pub file_hash: Option<String>,
    pub activity_type: String,
    pub characters_added: i32,
    pub characters_deleted: i32,
    pub qualifying_characters: Option<i32>,
    pub files_modified: i32,
    pub edit_event_count: i32,
    pub save_event_count: i32,
    pub session_id: Option<Uuid>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivitySnapshot {
    pub local_date: NaiveDate,
    pub edit_event_count: i32,
    pub characters_added: i32,
    pub characters_deleted: i32,
    pub qualifying_characters: i32,
    pub files_modified: i32,
    pub goal_met_today: bool,
    pub current_streak: i32,
    pub longest_streak: i32,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncActivityResponse {
    pub accepted: usize,
    pub duplicates: usize,
    pub snapshot: ActivitySnapshot,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyActivityRow {
    pub local_date: NaiveDate,
    pub characters_added: i32,
    pub characters_deleted: i32,
    pub qualifying_chars: i32,
    pub edit_event_count: i32,
    pub save_event_count: i32,
    pub files_modified_est: i32,
    pub navigation_events: i32,
    pub goal_met: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LanguageActivityRow {
    pub language_id: String,
    pub characters_added: i32,
    pub characters_deleted: i32,
    pub edit_event_count: i32,
    pub save_event_count: i32,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsOverview {
    pub range: String,
    pub today: DailyActivityRow,
    pub streak: StreakSnapshot,
    pub days: Vec<DailyActivityRow>,
    pub languages: Vec<LanguageActivityRow>,
    pub totals: AnalyticsTotals,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsTotals {
    pub qualifying_days: i32,
    pub total_edits: i64,
    pub total_characters_added: i64,
    pub total_characters_deleted: i64,
    pub total_saves: i64,
    pub total_files_modified: i64,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpdateMeRequest {
    pub display_name: Option<String>,
    pub bio: Option<String>,
    pub timezone: Option<String>,
    pub goal_min_edits: Option<i32>,
    pub goal_min_chars: Option<i32>,
    pub goal_min_files: Option<i16>,
    pub privacy_visibility: Option<String>,
    pub share_languages: Option<bool>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicProfileResponse {
    pub handle: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub bio: String,
    pub current_streak: i32,
    pub longest_streak: i32,
    pub total_qualifying_days: i32,
    pub is_friend: bool,
    pub languages: Option<Vec<LanguageActivityRow>>,
    pub recent_days: Vec<PublicDaySummary>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicDaySummary {
    pub local_date: NaiveDate,
    pub goal_met: bool,
    pub edit_event_count: i32,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateTokenRequest {
    pub name: String,
    pub editor: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTokenResponse {
    pub token: String,
    pub token_info: ApiTokenView,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FriendRequestPayload {
    pub handle: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RespondFriendRequestPayload {
    pub action: String, // "accept" | "decline" | "block"
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FriendEntry {
    pub friendship_id: Uuid,
    pub user_id: Uuid,
    pub handle: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub status: String,
    pub direction: String, // "incoming" | "outgoing" | "accepted"
    pub current_streak: i32,
    pub friend_streak: i32,
    pub goal_met_today: bool,
    pub edits_today: i32,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MilestoneFeedItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub handle: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub milestone_type: String,
    pub payload: serde_json::Value,
    pub occurred_at: DateTime<Utc>,
    pub kudos_count: i64,
    pub nudge_count: i64,
    pub my_reaction: Option<String>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReactionPayload {
    pub reaction_type: String, // "kudos" | "nudge"
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeeklyLeaderboardEntry {
    pub rank: usize,
    pub user_id: Uuid,
    pub handle: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub qualifying_days: i32,
    pub capped_activity_score: i64,
    pub current_streak: i32,
    pub is_me: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserExportArchive {
    pub exported_at: DateTime<Utc>,
    pub user: User,
    pub streak: StreakSnapshot,
    pub daily_activity: Vec<DailyActivityRow>,
    pub language_activity: Vec<(NaiveDate, LanguageActivityRow)>,
}

// --- Stage 5 Models: Push Devices, Notifications, Friend Quests, Practice ---

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RegisterPushDeviceRequest {
    pub expo_push_token: String,
    pub platform: String, // "ios" | "android"
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationPreferences {
    pub streak_reminders: bool,
    pub friend_milestones: bool,
    pub leaderboard_overtakes: bool,
    pub weekly_digest: bool,
    pub quiet_hours_start_local: String, // "HH:MM"
    pub quiet_hours_end_local: String,   // "HH:MM"
    pub reminder_hour_local: i16,        // 0..23
}

impl Default for NotificationPreferences {
    fn default() -> Self {
        Self {
            streak_reminders: true,
            friend_milestones: true,
            leaderboard_overtakes: true,
            weekly_digest: true,
            quiet_hours_start_local: "23:00".to_string(),
            quiet_hours_end_local: "08:00".to_string(),
            reminder_hour_local: 20,
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpdateNotificationPreferencesRequest {
    pub streak_reminders: Option<bool>,
    pub friend_milestones: Option<bool>,
    pub leaderboard_overtakes: Option<bool>,
    pub weekly_digest: Option<bool>,
    pub quiet_hours_start_local: Option<String>,
    pub quiet_hours_end_local: Option<String>,
    pub reminder_hour_local: Option<i16>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateQuestRequest {
    pub title: String,
    pub goal_type: String, // "qualifying_days" | "edits"
    pub target_value: i32,
    pub language_filter: Option<String>,
    pub duration_days: Option<i64>, // 3..14, default 7
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuestParticipantView {
    pub user_id: Uuid,
    pub handle: String,
    pub display_name: String,
    pub contribution: i32,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuestView {
    pub id: Uuid,
    pub creator_id: Uuid,
    pub title: String,
    pub goal_type: String,
    pub target_value: i32,
    pub total_progress: i32,
    pub completed: bool,
    pub language_filter: Option<String>,
    pub starts_on: NaiveDate,
    pub ends_on: NaiveDate,
    pub joined: bool,
    pub participants: Vec<QuestParticipantView>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordPracticeAttemptRequest {
    pub topic_id: String,
    pub language_id: String,
    pub score: i16,
    pub total_questions: i16,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PracticeAttemptView {
    pub id: Uuid,
    pub topic_id: String,
    pub language_id: String,
    pub score: i16,
    pub total_questions: i16,
    pub completed_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PracticeSummaryResponse {
    pub total_sessions: i64,
    pub total_correct: i64,
    pub total_questions: i64,
    pub accuracy_percent: f64,
    pub recent_attempts: Vec<PracticeAttemptView>,
}

/// Evaluates whether a day's metrics satisfy the user's configured thresholds.
/// Navigation events alone NEVER qualify.
pub fn is_goal_met(user: &User, day: &DailyActivityRow) -> bool {
    day.edit_event_count >= user.goal_min_edits
        && day.qualifying_chars >= user.goal_min_chars
        && day.files_modified_est >= i32::from(user.goal_min_files)
}

/// Advances streak state when a day transitions to `goal_met = true`.
pub fn apply_goal_met_to_streak(streak: &mut StreakSnapshot, completed_date: NaiveDate) -> bool {
    if streak.last_completed_date == Some(completed_date) {
        return false;
    }
    if let Some(prev) = streak.last_completed_date {
        if prev.succ_opt() == Some(completed_date) {
            streak.current_streak += 1;
        } else if completed_date > prev {
            streak.current_streak = 1;
        } else {
            // Historical backfill does not inflate current active streak
            streak.total_qualifying_days += 1;
            return true;
        }
    } else {
        streak.current_streak = 1;
    }

    if streak.current_streak > streak.longest_streak {
        streak.longest_streak = streak.current_streak;
    }
    streak.last_completed_date = Some(completed_date);
    streak.total_qualifying_days += 1;
    true
}

/// Returns active streak as of `today` (0 if broken before yesterday).
pub fn effective_streak(streak: &StreakSnapshot, today: NaiveDate) -> i32 {
    match streak.last_completed_date {
        Some(d) if d == today || d.succ_opt() == Some(today) => streak.current_streak,
        _ => 0,
    }
}


#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    #[test]
    fn streak_advances_on_consecutive_days_and_resets_after_gap() {
        let mut s = StreakSnapshot {
            current_streak: 0,
            longest_streak: 0,
            last_completed_date: None,
            total_qualifying_days: 0,
        };
        let d1 = NaiveDate::from_ymd_opt(2026, 12, 16).unwrap();
        let d2 = NaiveDate::from_ymd_opt(2026, 12, 17).unwrap();
        let d4 = NaiveDate::from_ymd_opt(2026, 12, 19).unwrap();

        assert!(apply_goal_met_to_streak(&mut s, d1));
        assert!(!apply_goal_met_to_streak(&mut s, d1));
        assert_eq!(s.current_streak, 1);

        assert!(apply_goal_met_to_streak(&mut s, d2));
        assert_eq!(s.current_streak, 2);
        assert_eq!(effective_streak(&s, d2), 2);
        assert_eq!(effective_streak(&s, d4), 0);

        assert!(apply_goal_met_to_streak(&mut s, d4));
        assert_eq!(s.current_streak, 1);
        assert_eq!(s.longest_streak, 2);
        assert_eq!(s.total_qualifying_days, 3);
    }
}
