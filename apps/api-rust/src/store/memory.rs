use std::collections::{HashMap, HashSet};

use async_trait::async_trait;
use chrono::{DateTime, Datelike, Duration, NaiveDate, Utc};
use serde_json::json;
use tokio::sync::RwLock;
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

#[derive(Clone, Debug)]
struct StoredToken {
    view: ApiTokenView,
    user_id: Uuid,
    token_hash: String,
}

#[derive(Clone, Debug)]
struct StoredEvent {
    user_id: Uuid,
    created_at: DateTime<Utc>,
}

#[derive(Clone, Debug)]
struct StoredFriendship {
    id: Uuid,
    requester_id: Uuid,
    addressee_id: Uuid,
    status: String,
}

#[derive(Clone, Debug)]
struct StoredFriendStreak {
    current_streak: i32,
    longest_streak: i32,
    last_both_met_date: Option<NaiveDate>,
}

#[derive(Clone, Debug)]
struct StoredMilestone {
    id: Uuid,
    user_id: Uuid,
    milestone_type: String,
    payload: serde_json::Value,
    occurred_at: DateTime<Utc>,
    local_date: Option<NaiveDate>,
}

#[derive(Clone, Debug)]
struct StoredQuest {
    id: Uuid,
    creator_id: Uuid,
    title: String,
    goal_type: String,
    target_value: i32,
    language_filter: Option<String>,
    starts_on: NaiveDate,
    ends_on: NaiveDate,
    participants: HashMap<Uuid, i32>,
}

#[derive(Clone, Debug, Default)]
struct StoredAuthMeta {
    password_hash: Option<String>,
    mfa_secret_enc: Option<String>,
    mfa_pending_secret_enc: Option<String>,
    mfa_recovery_hashes: Vec<String>,
}

#[derive(Default)]
struct MemDb {
    users: HashMap<Uuid, User>,
    auth_meta: HashMap<Uuid, StoredAuthMeta>,
    audit_logs: Vec<AuditLogEntry>,
    oauth_index: HashMap<(String, String), Uuid>,
    tokens: HashMap<Uuid, StoredToken>,
    seen_event_ids: HashMap<Uuid, StoredEvent>,
    daily_activity: HashMap<(Uuid, NaiveDate), DailyActivityRow>,
    language_activity: HashMap<(Uuid, NaiveDate, String), LanguageActivityRow>,
    streaks: HashMap<Uuid, StreakSnapshot>,
    friendships: HashMap<Uuid, StoredFriendship>,
    friend_streaks: HashMap<(Uuid, Uuid), StoredFriendStreak>,
    milestones: Vec<StoredMilestone>,
    reactions: HashMap<(Uuid, Uuid), String>, // (milestone_id, reactor_id) -> reaction_type
    push_devices: HashMap<String, (Uuid, String)>, // token -> (user_id, platform)
    notification_prefs: HashMap<Uuid, NotificationPreferences>,
    quests: HashMap<Uuid, StoredQuest>,
    practice_attempts: Vec<(Uuid, PracticeAttemptView)>,
}

pub struct MemoryStore {
    db: RwLock<MemDb>,
}

impl MemoryStore {
    pub fn new() -> Self {
        Self {
            db: RwLock::new(MemDb::default()),
        }
    }
}

impl Default for MemoryStore {
    fn default() -> Self {
        Self::new()
    }
}

fn ordered_pair(a: Uuid, b: Uuid) -> (Uuid, Uuid) {
    if a < b { (a, b) } else { (b, a) }
}

fn find_friendship<'a>(db: &'a MemDb, a: Uuid, b: Uuid) -> Option<&'a StoredFriendship> {
    db.friendships.values().find(|f| {
        (f.requester_id == a && f.addressee_id == b)
            || (f.requester_id == b && f.addressee_id == a)
    })
}

fn record_goal_milestones_and_friend_streaks(
    db: &mut MemDb,
    user_id: Uuid,
    local_date: NaiveDate,
    streak_after: i32,
) {
    let already_emitted = db.milestones.iter().any(|m| {
        m.user_id == user_id && m.milestone_type == "GOAL_MET" && m.local_date == Some(local_date)
    });
    if !already_emitted {
        db.milestones.push(StoredMilestone {
            id: Uuid::new_v4(),
            user_id,
            milestone_type: "GOAL_MET".to_string(),
            payload: json!({ "localDate": local_date, "streak": streak_after }),
            occurred_at: Utc::now(),
            local_date: Some(local_date),
        });
        if matches!(streak_after, 3 | 7 | 14 | 30 | 60 | 100 | 365) {
            db.milestones.push(StoredMilestone {
                id: Uuid::new_v4(),
                user_id,
                milestone_type: format!("STREAK_{streak_after}"),
                payload: json!({ "streak": streak_after }),
                occurred_at: Utc::now(),
                local_date: Some(local_date),
            });
        }
    }

    let accepted_friends: Vec<Uuid> = db
        .friendships
        .values()
        .filter(|f| f.status == "accepted" && (f.requester_id == user_id || f.addressee_id == user_id))
        .map(|f| if f.requester_id == user_id { f.addressee_id } else { f.requester_id })
        .collect();

    for friend_id in accepted_friends {
        let friend_met = db
            .daily_activity
            .get(&(friend_id, local_date))
            .map(|r| r.goal_met)
            .unwrap_or(false);
        if friend_met {
            let pair = ordered_pair(user_id, friend_id);
            let fs = db.friend_streaks.entry(pair).or_insert(StoredFriendStreak {
                current_streak: 0,
                longest_streak: 0,
                last_both_met_date: None,
            });
            if fs.last_both_met_date != Some(local_date) {
                if fs.last_both_met_date.and_then(|d| d.succ_opt()) == Some(local_date) {
                    fs.current_streak += 1;
                } else if fs.last_both_met_date.map(|d| local_date > d).unwrap_or(true) {
                    fs.current_streak = 1;
                }
                if fs.current_streak > fs.longest_streak {
                    fs.longest_streak = fs.current_streak;
                }
                fs.last_both_met_date = Some(local_date);
            }
        }
    }
}

#[async_trait]
impl Store for MemoryStore {
    async fn upsert_oauth_user(&self, profile: OAuthUserProfile) -> Result<User, ApiError> {
        let mut db = self.db.write().await;
        let key = (profile.provider.clone(), profile.provider_user_id.clone());
        if let Some(&uid) = db.oauth_index.get(&key) {
            if let Some(user) = db.users.get(&uid) {
                return Ok(user.clone());
            }
        }

        // Link to an existing account when OAuth provider verifies the same email
        if profile.email_verified {
            if let Some(ref em) = profile.email {
                let target_email = em.to_ascii_lowercase();
                if let Some(existing_uid) = db
                    .users
                    .values()
                    .find(|u| u.email.as_deref().map(|e| e.to_ascii_lowercase()) == Some(target_email.clone()))
                    .map(|u| u.id)
                {
                    db.oauth_index.insert(key.clone(), existing_uid);
                    if let Some(u) = db.users.get(&existing_uid) {
                        return Ok(u.clone());
                    }
                }
            }
        }

        let base_handle = sanitize_handle(&profile.handle_hint);
        let mut handle = base_handle.clone();
        let mut suffix = 1u32;
        while db.users.values().any(|u| u.handle == handle) {
            suffix += 1;
            handle = format!("{base_handle}_{suffix}");
        }

        let now = Utc::now();
        let role = if db.users.is_empty() { "admin" } else { "member" }.to_string();
        let user = User {
            id: Uuid::new_v4(),
            handle,
            display_name: profile.display_name,
            email: profile.email.map(|e| e.to_ascii_lowercase()),
            avatar_url: profile.avatar_url,
            bio: String::new(),
            timezone: "UTC".to_string(),
            timezone_changed_at: None,
            goal_min_edits: 30,
            goal_min_chars: 250,
            goal_min_files: 1,
            privacy_visibility: "friends".to_string(),
            share_languages: true,
            role,
            mfa_enabled: false,
            has_password: false,
            created_at: now,
            updated_at: now,
        };

        db.users.insert(user.id, user.clone());
        db.oauth_index.insert(key, user.id);
        db.streaks.insert(
            user.id,
            StreakSnapshot {
                current_streak: 0,
                longest_streak: 0,
                last_completed_date: None,
                total_qualifying_days: 0,
            },
        );
        Ok(user)
    }

    async fn create_password_user(
        &self,
        email: &str,
        handle: &str,
        display_name: &str,
        password_hash: &str,
    ) -> Result<User, ApiError> {
        let mut db = self.db.write().await;
        let email_norm = email.to_ascii_lowercase();
        let handle_norm = handle.to_ascii_lowercase();
        if db
            .users
            .values()
            .any(|u| u.email.as_deref().map(|e| e.to_ascii_lowercase()) == Some(email_norm.clone()))
        {
            return Err(ApiError::Conflict("An account with this email already exists".to_string()));
        }
        if db.users.values().any(|u| u.handle == handle_norm) {
            return Err(ApiError::Conflict("Handle is already taken".to_string()));
        }

        let now = Utc::now();
        let role = if db.users.is_empty() { "admin" } else { "member" }.to_string();
        let user = User {
            id: Uuid::new_v4(),
            handle: handle_norm,
            display_name: display_name.to_string(),
            email: Some(email_norm),
            avatar_url: None,
            bio: String::new(),
            timezone: "UTC".to_string(),
            timezone_changed_at: None,
            goal_min_edits: 30,
            goal_min_chars: 250,
            goal_min_files: 1,
            privacy_visibility: "friends".to_string(),
            share_languages: true,
            role,
            mfa_enabled: false,
            has_password: true,
            created_at: now,
            updated_at: now,
        };
        db.users.insert(user.id, user.clone());
        db.auth_meta.insert(
            user.id,
            StoredAuthMeta {
                password_hash: Some(password_hash.to_string()),
                ..Default::default()
            },
        );
        db.streaks.insert(
            user.id,
            StreakSnapshot {
                current_streak: 0,
                longest_streak: 0,
                last_completed_date: None,
                total_qualifying_days: 0,
            },
        );
        Ok(user)
    }

    async fn get_user_auth_by_identifier(
        &self,
        identifier: &str,
    ) -> Result<Option<UserAuthSecrets>, ApiError> {
        let db = self.db.read().await;
        let target = identifier.trim().to_ascii_lowercase();
        let Some(user) = db.users.values().find(|u| {
            u.handle == target
                || u.email.as_deref().map(|e| e.to_ascii_lowercase()) == Some(target.clone())
        }) else {
            return Ok(None);
        };
        let meta = db.auth_meta.get(&user.id).cloned().unwrap_or_default();
        Ok(Some(UserAuthSecrets {
            user: user.clone(),
            password_hash: meta.password_hash,
            mfa_secret_enc: meta.mfa_secret_enc,
            mfa_pending_secret_enc: meta.mfa_pending_secret_enc,
            mfa_recovery_hashes: meta.mfa_recovery_hashes,
        }))
    }

    async fn get_user_auth_by_id(&self, user_id: Uuid) -> Result<Option<UserAuthSecrets>, ApiError> {
        let db = self.db.read().await;
        let Some(user) = db.users.get(&user_id) else {
            return Ok(None);
        };
        let meta = db.auth_meta.get(&user_id).cloned().unwrap_or_default();
        Ok(Some(UserAuthSecrets {
            user: user.clone(),
            password_hash: meta.password_hash,
            mfa_secret_enc: meta.mfa_secret_enc,
            mfa_pending_secret_enc: meta.mfa_pending_secret_enc,
            mfa_recovery_hashes: meta.mfa_recovery_hashes,
        }))
    }

    async fn set_pending_mfa_secret(&self, user_id: Uuid, secret_enc: &str) -> Result<(), ApiError> {
        let mut db = self.db.write().await;
        let meta = db.auth_meta.entry(user_id).or_default();
        meta.mfa_pending_secret_enc = Some(secret_enc.to_string());
        Ok(())
    }

    async fn enable_mfa(
        &self,
        user_id: Uuid,
        secret_enc: &str,
        recovery_hashes: &[String],
    ) -> Result<(), ApiError> {
        let mut db = self.db.write().await;
        if let Some(u) = db.users.get_mut(&user_id) {
            u.mfa_enabled = true;
            u.updated_at = Utc::now();
        }
        let meta = db.auth_meta.entry(user_id).or_default();
        meta.mfa_secret_enc = Some(secret_enc.to_string());
        meta.mfa_pending_secret_enc = None;
        meta.mfa_recovery_hashes = recovery_hashes.to_vec();
        Ok(())
    }

    async fn update_recovery_hashes(
        &self,
        user_id: Uuid,
        recovery_hashes: &[String],
    ) -> Result<(), ApiError> {
        let mut db = self.db.write().await;
        let meta = db.auth_meta.entry(user_id).or_default();
        meta.mfa_recovery_hashes = recovery_hashes.to_vec();
        Ok(())
    }

    async fn disable_mfa(&self, user_id: Uuid) -> Result<(), ApiError> {
        let mut db = self.db.write().await;
        if let Some(u) = db.users.get_mut(&user_id) {
            u.mfa_enabled = false;
            u.updated_at = Utc::now();
        }
        let meta = db.auth_meta.entry(user_id).or_default();
        meta.mfa_secret_enc = None;
        meta.mfa_pending_secret_enc = None;
        meta.mfa_recovery_hashes.clear();
        Ok(())
    }

    async fn update_password_hash(&self, user_id: Uuid, password_hash: &str) -> Result<(), ApiError> {
        let mut db = self.db.write().await;
        if let Some(u) = db.users.get_mut(&user_id) {
            u.has_password = true;
            u.updated_at = Utc::now();
        }
        let meta = db.auth_meta.entry(user_id).or_default();
        meta.password_hash = Some(password_hash.to_string());
        Ok(())
    }

    async fn record_audit_log(
        &self,
        user_id: Option<Uuid>,
        actor_ip: Option<&str>,
        event_type: &str,
        metadata: serde_json::Value,
    ) -> Result<(), ApiError> {
        let mut db = self.db.write().await;
        db.audit_logs.push(AuditLogEntry {
            id: Uuid::new_v4(),
            user_id,
            actor_ip: actor_ip.map(str::to_string),
            event_type: event_type.to_string(),
            metadata,
            created_at: Utc::now(),
        });
        if db.audit_logs.len() > 2000 {
            let drain_count = db.audit_logs.len() - 2000;
            db.audit_logs.drain(..drain_count);
        }
        Ok(())
    }

    async fn list_audit_logs(
        &self,
        user_id: Option<Uuid>,
        limit: usize,
    ) -> Result<Vec<AuditLogEntry>, ApiError> {
        let db = self.db.read().await;
        let mut items: Vec<AuditLogEntry> = db
            .audit_logs
            .iter()
            .filter(|a| user_id.map(|uid| a.user_id == Some(uid)).unwrap_or(true))
            .cloned()
            .collect();
        items.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        items.truncate(limit.clamp(1, 200));
        Ok(items)
    }

    async fn get_user_by_id(&self, user_id: Uuid) -> Result<Option<User>, ApiError> {
        Ok(self.db.read().await.users.get(&user_id).cloned())
    }

    async fn get_user_by_handle(&self, handle: &str) -> Result<Option<User>, ApiError> {
        let target = handle.to_lowercase();
        Ok(self
            .db
            .read()
            .await
            .users
            .values()
            .find(|u| u.handle == target)
            .cloned())
    }

    async fn update_user(&self, user_id: Uuid, patch: UpdateMeRequest) -> Result<User, ApiError> {
        let mut db = self.db.write().await;
        let current = db
            .users
            .get(&user_id)
            .cloned()
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

        let now = Utc::now();
        validate_update_me(&patch, &current, now)?;

        let mut updated = current;
        if let Some(name) = patch.display_name {
            updated.display_name = name.trim().to_string();
        }
        if let Some(bio) = patch.bio {
            updated.bio = bio;
        }
        if let Some(tz) = patch.timezone {
            if tz != updated.timezone {
                updated.timezone = tz;
                updated.timezone_changed_at = Some(now);
            }
        }
        if let Some(edits) = patch.goal_min_edits {
            updated.goal_min_edits = edits;
        }
        if let Some(chars) = patch.goal_min_chars {
            updated.goal_min_chars = chars;
        }
        if let Some(files) = patch.goal_min_files {
            updated.goal_min_files = files;
        }
        if let Some(vis) = patch.privacy_visibility {
            updated.privacy_visibility = vis;
        }
        if let Some(share) = patch.share_languages {
            updated.share_languages = share;
        }
        updated.updated_at = now;
        db.users.insert(user_id, updated.clone());
        Ok(updated)
    }

    async fn delete_user(&self, user_id: Uuid) -> Result<(), ApiError> {
        let mut db = self.db.write().await;
        db.users.remove(&user_id);
        db.oauth_index.retain(|_, uid| *uid != user_id);
        db.tokens.retain(|_, t| t.user_id != user_id);
        db.seen_event_ids.retain(|_, e| e.user_id != user_id);
        db.daily_activity.retain(|(uid, _), _| *uid != user_id);
        db.language_activity.retain(|(uid, _, _), _| *uid != user_id);
        db.streaks.remove(&user_id);
        db.friendships
            .retain(|_, f| f.requester_id != user_id && f.addressee_id != user_id);
        db.friend_streaks
            .retain(|(a, b), _| *a != user_id && *b != user_id);
        let removed_milestones: HashSet<Uuid> = db
            .milestones
            .iter()
            .filter(|m| m.user_id == user_id)
            .map(|m| m.id)
            .collect();
        db.milestones.retain(|m| m.user_id != user_id);
        db.reactions
            .retain(|(mid, rid), _| *rid != user_id && !removed_milestones.contains(mid));
        db.push_devices.retain(|_, (uid, _)| *uid != user_id);
        db.notification_prefs.remove(&user_id);
        db.quests.retain(|_, q| q.creator_id != user_id);
        for q in db.quests.values_mut() {
            q.participants.remove(&user_id);
        }
        db.practice_attempts.retain(|(uid, _)| *uid != user_id);
        Ok(())
    }

    async fn export_user_data(&self, user_id: Uuid) -> Result<UserExportArchive, ApiError> {
        let db = self.db.read().await;
        let user = db
            .users
            .get(&user_id)
            .cloned()
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;
        let streak = db.streaks.get(&user_id).cloned().unwrap_or(StreakSnapshot {
            current_streak: 0,
            longest_streak: 0,
            last_completed_date: None,
            total_qualifying_days: 0,
        });
        let mut daily_activity: Vec<DailyActivityRow> = db
            .daily_activity
            .iter()
            .filter(|((uid, _), _)| *uid == user_id)
            .map(|(_, row)| row.clone())
            .collect();
        daily_activity.sort_by_key(|r| r.local_date);

        let mut language_activity: Vec<(NaiveDate, LanguageActivityRow)> = db
            .language_activity
            .iter()
            .filter(|((uid, _, _), _)| *uid == user_id)
            .map(|((_, d, _), row)| (*d, row.clone()))
            .collect();
        language_activity.sort_by_key(|(d, r)| (*d, r.language_id.clone()));

        Ok(UserExportArchive {
            exported_at: Utc::now(),
            user,
            streak,
            daily_activity,
            language_activity,
        })
    }

    async fn list_api_tokens(&self, user_id: Uuid) -> Result<Vec<ApiTokenView>, ApiError> {
        let db = self.db.read().await;
        let mut tokens: Vec<ApiTokenView> = db
            .tokens
            .values()
            .filter(|t| t.user_id == user_id)
            .map(|t| t.view.clone())
            .collect();
        tokens.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        Ok(tokens)
    }

    async fn create_api_token(
        &self,
        user_id: Uuid,
        name: &str,
        editor: &str,
        token_hash: &str,
    ) -> Result<ApiTokenView, ApiError> {
        let mut db = self.db.write().await;
        let view = ApiTokenView {
            id: Uuid::new_v4(),
            name: name.to_string(),
            editor: editor.to_string(),
            last_used_at: None,
            revoked_at: None,
            created_at: Utc::now(),
        };
        db.tokens.insert(
            view.id,
            StoredToken {
                view: view.clone(),
                user_id,
                token_hash: token_hash.to_string(),
            },
        );
        Ok(view)
    }

    async fn revoke_api_token(&self, user_id: Uuid, token_id: Uuid) -> Result<bool, ApiError> {
        let mut db = self.db.write().await;
        if let Some(tok) = db.tokens.get_mut(&token_id) {
            if tok.user_id == user_id && tok.view.revoked_at.is_none() {
                tok.view.revoked_at = Some(Utc::now());
                return Ok(true);
            }
        }
        Ok(false)
    }

    async fn authenticate_api_token(
        &self,
        token_hash: &str,
    ) -> Result<Option<(User, Uuid)>, ApiError> {
        let mut db = self.db.write().await;
        let found = db
            .tokens
            .values_mut()
            .find(|t| t.token_hash == token_hash && t.view.revoked_at.is_none());
        let (user_id, token_id) = match found {
            Some(tok) => {
                tok.view.last_used_at = Some(Utc::now());
                (tok.user_id, tok.view.id)
            }
            None => return Ok(None),
        };
        Ok(db.users.get(&user_id).cloned().map(|u| (u, token_id)))
    }

    async fn sync_activity_batch(
        &self,
        user_id: Uuid,
        _token_id: Option<Uuid>,
        events: &[ActivityEventInput],
    ) -> Result<SyncActivityResponse, ApiError> {
        let mut db = self.db.write().await;
        let user = db
            .users
            .get(&user_id)
            .cloned()
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

        let mut accepted = 0usize;
        let mut duplicates = 0usize;
        let mut touched_dates: HashSet<NaiveDate> = HashSet::new();

        for evt in events {
            if db.seen_event_ids.contains_key(&evt.event_id) {
                duplicates += 1;
                continue;
            }
            db.seen_event_ids.insert(
                evt.event_id,
                StoredEvent {
                    user_id,
                    created_at: Utc::now(),
                },
            );
            accepted += 1;
            touched_dates.insert(evt.local_date);

            let q_chars = evt
                .qualifying_characters
                .unwrap_or_else(|| evt.characters_added.saturating_add(evt.characters_deleted).min(300));

            let day = db
                .daily_activity
                .entry((user_id, evt.local_date))
                .or_insert_with(|| empty_daily_row(evt.local_date));

            match evt.activity_type.as_str() {
                "editing" => {
                    day.characters_added += evt.characters_added;
                    day.characters_deleted += evt.characters_deleted;
                    day.qualifying_chars += q_chars;
                    day.edit_event_count += evt.edit_event_count;
                    day.files_modified_est += evt.files_modified;
                }
                "saving" => {
                    day.save_event_count += evt.save_event_count;
                }
                "navigation" => {
                    day.navigation_events += 1;
                }
                _ => {}
            }

            if matches!(evt.activity_type.as_str(), "editing" | "saving") {
                let lang = db
                    .language_activity
                    .entry((user_id, evt.local_date, evt.language_id.clone()))
                    .or_insert_with(|| LanguageActivityRow {
                        language_id: evt.language_id.clone(),
                        characters_added: 0,
                        characters_deleted: 0,
                        edit_event_count: 0,
                        save_event_count: 0,
                    });
                lang.characters_added += evt.characters_added;
                lang.characters_deleted += evt.characters_deleted;
                lang.edit_event_count += evt.edit_event_count;
                lang.save_event_count += evt.save_event_count;
            }
        }

        let mut sorted_dates: Vec<NaiveDate> = touched_dates.into_iter().collect();
        sorted_dates.sort();

        for d in sorted_dates {
            let was_met = db.daily_activity.get(&(user_id, d)).map(|r| r.goal_met).unwrap_or(false);
            let now_met = db
                .daily_activity
                .get(&(user_id, d))
                .map(|r| is_goal_met(&user, r))
                .unwrap_or(false);
            if let Some(row) = db.daily_activity.get_mut(&(user_id, d)) {
                row.goal_met = now_met;
            }
            if now_met && !was_met {
                let streak_entry = db.streaks.entry(user_id).or_insert(StreakSnapshot {
                    current_streak: 0,
                    longest_streak: 0,
                    last_completed_date: None,
                    total_qualifying_days: 0,
                });
                apply_goal_met_to_streak(streak_entry, d);
                let streak_after = streak_entry.current_streak;
                record_goal_milestones_and_friend_streaks(&mut db, user_id, d, streak_after);

                for q in db.quests.values_mut() {
                    if q.goal_type == "qualifying_days"
                        && d >= q.starts_on
                        && d <= q.ends_on
                    {
                        if let Some(contrib) = q.participants.get_mut(&user_id) {
                            *contrib += 1;
                        }
                    }
                }
            }
        }

        // Update edit-based active quests for newly accepted events
        for evt in events {
            if evt.activity_type == "editing" && accepted > 0 {
                for q in db.quests.values_mut() {
                    if q.goal_type == "edits"
                        && evt.local_date >= q.starts_on
                        && evt.local_date <= q.ends_on
                        && q.language_filter
                            .as_ref()
                            .map(|l| l == &evt.language_id)
                            .unwrap_or(true)
                    {
                        if let Some(contrib) = q.participants.get_mut(&user_id) {
                            *contrib += evt.edit_event_count;
                        }
                    }
                }
            }
        }

        let today = local_date_for_tz(Utc::now(), &user.timezone);
        let today_row = db
            .daily_activity
            .get(&(user_id, today))
            .cloned()
            .unwrap_or_else(|| empty_daily_row(today));
        let streak = db.streaks.get(&user_id).cloned().unwrap_or(StreakSnapshot {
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
        let db = self.db.read().await;
        let user = db
            .users
            .get(&user_id)
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

        let window_days = match range {
            "7d" => 7,
            "30d" => 30,
            _ => 365,
        };
        let today = local_date_for_tz(Utc::now(), &user.timezone);
        let start_date = today - Duration::days(window_days - 1);

        let mut days: Vec<DailyActivityRow> = db
            .daily_activity
            .iter()
            .filter(|((uid, d), _)| *uid == user_id && *d >= start_date && *d <= today)
            .map(|(_, row)| row.clone())
            .collect();
        days.sort_by_key(|d| d.local_date);

        let mut lang_map: HashMap<String, LanguageActivityRow> = HashMap::new();
        for ((uid, d, _), row) in &db.language_activity {
            if *uid == user_id && *d >= start_date && *d <= today {
                let entry = lang_map
                    .entry(row.language_id.clone())
                    .or_insert_with(|| LanguageActivityRow {
                        language_id: row.language_id.clone(),
                        characters_added: 0,
                        characters_deleted: 0,
                        edit_event_count: 0,
                        save_event_count: 0,
                    });
                entry.characters_added += row.characters_added;
                entry.characters_deleted += row.characters_deleted;
                entry.edit_event_count += row.edit_event_count;
                entry.save_event_count += row.save_event_count;
            }
        }
        let mut languages: Vec<LanguageActivityRow> = lang_map.into_values().collect();
        languages.sort_by(|a, b| b.edit_event_count.cmp(&a.edit_event_count));

        let totals = AnalyticsTotals {
            qualifying_days: days.iter().filter(|d| d.goal_met).count() as i32,
            total_edits: days.iter().map(|d| i64::from(d.edit_event_count)).sum(),
            total_characters_added: days.iter().map(|d| i64::from(d.characters_added)).sum(),
            total_characters_deleted: days.iter().map(|d| i64::from(d.characters_deleted)).sum(),
            total_saves: days.iter().map(|d| i64::from(d.save_event_count)).sum(),
            total_files_modified: days.iter().map(|d| i64::from(d.files_modified_est)).sum(),
        };

        let today_row = db
            .daily_activity
            .get(&(user_id, today))
            .cloned()
            .unwrap_or_else(|| empty_daily_row(today));
        let mut streak = db.streaks.get(&user_id).cloned().unwrap_or(StreakSnapshot {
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
        let db = self.db.read().await;
        let target = db
            .users
            .values()
            .find(|u| u.handle == handle.to_lowercase())
            .ok_or_else(|| ApiError::NotFound("Profile not found".to_string()))?;

        let is_self = viewer_id == Some(target.id);
        let is_friend = viewer_id
            .and_then(|vid| find_friendship(&db, vid, target.id))
            .map(|f| f.status == "accepted")
            .unwrap_or(false);
        let is_blocked = viewer_id
            .and_then(|vid| find_friendship(&db, vid, target.id))
            .map(|f| f.status == "blocked")
            .unwrap_or(false);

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
        let streak = db.streaks.get(&target.id).cloned().unwrap_or(StreakSnapshot {
            current_streak: 0,
            longest_streak: 0,
            last_completed_date: None,
            total_qualifying_days: 0,
        });

        let start = today - Duration::days(29);
        let mut recent_days: Vec<PublicDaySummary> = db
            .daily_activity
            .iter()
            .filter(|((uid, d), _)| *uid == target.id && *d >= start && *d <= today)
            .map(|(_, r)| PublicDaySummary {
                local_date: r.local_date,
                goal_met: r.goal_met,
                edit_event_count: r.edit_event_count,
            })
            .collect();
        recent_days.sort_by_key(|d| d.local_date);

        let languages = if target.share_languages {
            let mut lang_map: HashMap<String, LanguageActivityRow> = HashMap::new();
            for ((uid, d, _), row) in &db.language_activity {
                if *uid == target.id && *d >= start && *d <= today {
                    let entry = lang_map
                        .entry(row.language_id.clone())
                        .or_insert_with(|| LanguageActivityRow {
                            language_id: row.language_id.clone(),
                            characters_added: 0,
                            characters_deleted: 0,
                            edit_event_count: 0,
                            save_event_count: 0,
                        });
                    entry.characters_added += row.characters_added;
                    entry.characters_deleted += row.characters_deleted;
                    entry.edit_event_count += row.edit_event_count;
                    entry.save_event_count += row.save_event_count;
                }
            }
            let mut list: Vec<LanguageActivityRow> = lang_map.into_values().collect();
            list.sort_by(|a, b| b.edit_event_count.cmp(&a.edit_event_count));
            Some(list)
        } else {
            None
        };

        Ok(PublicProfileResponse {
            handle: target.handle.clone(),
            display_name: target.display_name.clone(),
            avatar_url: target.avatar_url.clone(),
            bio: target.bio.clone(),
            current_streak: effective_streak(&streak, today),
            longest_streak: streak.longest_streak,
            total_qualifying_days: streak.total_qualifying_days,
            is_friend,
            languages,
            recent_days,
        })
    }

    async fn list_friends(&self, user_id: Uuid) -> Result<Vec<FriendEntry>, ApiError> {
        let db = self.db.read().await;
        let mut list = Vec::new();
        for f in db.friendships.values() {
            if f.status == "blocked" {
                continue;
            }
            let (other_id, direction) = if f.requester_id == user_id {
                (
                    f.addressee_id,
                    if f.status == "accepted" { "accepted" } else { "outgoing" },
                )
            } else if f.addressee_id == user_id {
                (
                    f.requester_id,
                    if f.status == "accepted" { "accepted" } else { "incoming" },
                )
            } else {
                continue;
            };

            if let Some(other) = db.users.get(&other_id) {
                let today = local_date_for_tz(Utc::now(), &other.timezone);
                let today_row = db.daily_activity.get(&(other_id, today));
                let streak = db.streaks.get(&other_id).cloned().unwrap_or(StreakSnapshot {
                    current_streak: 0,
                    longest_streak: 0,
                    last_completed_date: None,
                    total_qualifying_days: 0,
                });
                let pair = ordered_pair(user_id, other_id);
                let fs = db.friend_streaks.get(&pair).map(|s| {
                    match s.last_both_met_date {
                        Some(d) if d == today || d.succ_opt() == Some(today) => s.current_streak,
                        _ => 0,
                    }
                }).unwrap_or(0);

                list.push(FriendEntry {
                    friendship_id: f.id,
                    user_id: other.id,
                    handle: other.handle.clone(),
                    display_name: other.display_name.clone(),
                    avatar_url: other.avatar_url.clone(),
                    status: f.status.clone(),
                    direction: direction.to_string(),
                    current_streak: effective_streak(&streak, today),
                    friend_streak: fs,
                    goal_met_today: today_row.map(|r| r.goal_met).unwrap_or(false),
                    edits_today: today_row.map(|r| r.edit_event_count).unwrap_or(0),
                });
            }
        }
        Ok(list)
    }

    async fn send_friend_request(
        &self,
        requester_id: Uuid,
        target_handle: &str,
    ) -> Result<Uuid, ApiError> {
        let mut db = self.db.write().await;
        let target_id = db
            .users
            .values()
            .find(|u| u.handle == target_handle.to_lowercase())
            .map(|u| u.id)
            .ok_or_else(|| ApiError::NotFound("Target developer handle not found".to_string()))?;

        if target_id == requester_id {
            return Err(ApiError::BadRequest("Cannot add yourself as a friend".to_string()));
        }

        if let Some(existing) = find_friendship(&db, requester_id, target_id) {
            return match existing.status.as_str() {
                "blocked" => Err(ApiError::Forbidden("Cannot send request to this user".to_string())),
                "accepted" => Err(ApiError::Conflict("You are already friends".to_string())),
                _ => Err(ApiError::Conflict("A pending friend request already exists".to_string())),
            };
        }

        let id = Uuid::new_v4();
        db.friendships.insert(
            id,
            StoredFriendship {
                id,
                requester_id,
                addressee_id: target_id,
                status: "pending".to_string(),
            },
        );
        Ok(id)
    }

    async fn respond_friend_request(
        &self,
        user_id: Uuid,
        friendship_id: Uuid,
        action: &str,
    ) -> Result<(), ApiError> {
        let mut db = self.db.write().await;
        let existing = db
            .friendships
            .get(&friendship_id)
            .cloned()
            .ok_or_else(|| ApiError::NotFound("Friend request not found".to_string()))?;

        if existing.addressee_id != user_id && existing.requester_id != user_id {
            return Err(ApiError::Forbidden("Not authorized for this friendship".to_string()));
        }

        match action {
            "accept" => {
                if existing.addressee_id != user_id {
                    return Err(ApiError::Forbidden(
                        "Only the recipient can accept a friend request".to_string(),
                    ));
                }
                if let Some(f) = db.friendships.get_mut(&friendship_id) {
                    f.status = "accepted".to_string();
                }
            }
            "decline" => {
                db.friendships.remove(&friendship_id);
            }
            "block" => {
                if let Some(f) = db.friendships.get_mut(&friendship_id) {
                    f.status = "blocked".to_string();
                }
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
        let mut db = self.db.write().await;
        let fid = find_friendship(&db, user_id, friend_user_id)
            .map(|f| f.id)
            .ok_or_else(|| ApiError::NotFound("Friendship not found".to_string()))?;
        db.friendships.remove(&fid);
        let pair = ordered_pair(user_id, friend_user_id);
        db.friend_streaks.remove(&pair);
        Ok(())
    }

    async fn get_friends_feed(
        &self,
        user_id: Uuid,
        limit: usize,
    ) -> Result<Vec<MilestoneFeedItem>, ApiError> {
        let db = self.db.read().await;
        let mut visible_users: HashSet<Uuid> = HashSet::from([user_id]);
        for f in db.friendships.values() {
            if f.status == "accepted" {
                if f.requester_id == user_id {
                    visible_users.insert(f.addressee_id);
                } else if f.addressee_id == user_id {
                    visible_users.insert(f.requester_id);
                }
            }
        }

        let mut items: Vec<MilestoneFeedItem> = db
            .milestones
            .iter()
            .filter(|m| visible_users.contains(&m.user_id))
            .filter_map(|m| {
                let u = db.users.get(&m.user_id)?;
                let mut kudos_count = 0i64;
                let mut nudge_count = 0i64;
                for ((mid, _), rtype) in &db.reactions {
                    if *mid == m.id {
                        if rtype == "kudos" {
                            kudos_count += 1;
                        } else if rtype == "nudge" {
                            nudge_count += 1;
                        }
                    }
                }
                let my_reaction = db.reactions.get(&(m.id, user_id)).cloned();
                Some(MilestoneFeedItem {
                    id: m.id,
                    user_id: u.id,
                    handle: u.handle.clone(),
                    display_name: u.display_name.clone(),
                    avatar_url: u.avatar_url.clone(),
                    milestone_type: m.milestone_type.clone(),
                    payload: m.payload.clone(),
                    occurred_at: m.occurred_at,
                    kudos_count,
                    nudge_count,
                    my_reaction,
                })
            })
            .collect();
        items.sort_by(|a, b| b.occurred_at.cmp(&a.occurred_at));
        items.truncate(limit);
        Ok(items)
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
        let mut db = self.db.write().await;
        let owner_id = db
            .milestones
            .iter()
            .find(|m| m.id == milestone_id)
            .map(|m| m.user_id)
            .ok_or_else(|| ApiError::NotFound("Milestone not found".to_string()))?;

        if owner_id != user_id {
            let is_friend = find_friendship(&db, user_id, owner_id)
                .map(|f| f.status == "accepted")
                .unwrap_or(false);
            if !is_friend {
                return Err(ApiError::Forbidden(
                    "You can only react to your own or accepted friends' milestones".to_string(),
                ));
            }
        }
        db.reactions
            .insert((milestone_id, user_id), reaction_type.to_string());
        Ok(())
    }

    async fn get_weekly_leaderboard(
        &self,
        user_id: Uuid,
    ) -> Result<Vec<WeeklyLeaderboardEntry>, ApiError> {
        let db = self.db.read().await;
        let mut participants: HashSet<Uuid> = HashSet::from([user_id]);
        for f in db.friendships.values() {
            if f.status == "accepted" {
                if f.requester_id == user_id {
                    participants.insert(f.addressee_id);
                } else if f.addressee_id == user_id {
                    participants.insert(f.requester_id);
                }
            }
        }

        let mut entries: Vec<WeeklyLeaderboardEntry> = Vec::new();
        for uid in participants {
            if let Some(u) = db.users.get(&uid) {
                let today = local_date_for_tz(Utc::now(), &u.timezone);
                let days_from_mon = i64::from(today.weekday().num_days_from_monday());
                let week_start = today - Duration::days(days_from_mon);

                let mut qualifying_days = 0i32;
                let mut capped_activity_score = 0i64;
                for ((row_uid, d), row) in &db.daily_activity {
                    if *row_uid == uid && *d >= week_start && *d <= today {
                        if row.goal_met {
                            qualifying_days += 1;
                        }
                        // Cap daily edit contribution at 200 to prevent typing-volume spam
                        capped_activity_score += i64::from(row.edit_event_count.min(200));
                    }
                }
                let streak = db.streaks.get(&uid).cloned().unwrap_or(StreakSnapshot {
                    current_streak: 0,
                    longest_streak: 0,
                    last_completed_date: None,
                    total_qualifying_days: 0,
                });

                entries.push(WeeklyLeaderboardEntry {
                    rank: 0,
                    user_id: uid,
                    handle: u.handle.clone(),
                    display_name: u.display_name.clone(),
                    avatar_url: u.avatar_url.clone(),
                    qualifying_days,
                    capped_activity_score,
                    current_streak: effective_streak(&streak, today),
                    is_me: uid == user_id,
                });
            }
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
        let mut db = self.db.write().await;
        let cutoff = Utc::now() - Duration::days(older_than_days);
        let before = db.seen_event_ids.len();
        db.seen_event_ids.retain(|_, evt| evt.created_at >= cutoff);
        Ok((before - db.seen_event_ids.len()) as u64)
    }

    async fn register_push_device(
        &self,
        user_id: Uuid,
        req: RegisterPushDeviceRequest,
    ) -> Result<(), ApiError> {
        let mut db = self.db.write().await;
        db.push_devices
            .insert(req.expo_push_token, (user_id, req.platform));
        Ok(())
    }

    async fn get_notification_preferences(
        &self,
        user_id: Uuid,
    ) -> Result<NotificationPreferences, ApiError> {
        let db = self.db.read().await;
        Ok(db
            .notification_prefs
            .get(&user_id)
            .cloned()
            .unwrap_or_default())
    }

    async fn update_notification_preferences(
        &self,
        user_id: Uuid,
        patch: UpdateNotificationPreferencesRequest,
    ) -> Result<NotificationPreferences, ApiError> {
        let mut db = self.db.write().await;
        let mut prefs = db
            .notification_prefs
            .get(&user_id)
            .cloned()
            .unwrap_or_default();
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
        db.notification_prefs.insert(user_id, prefs.clone());
        Ok(prefs)
    }

    async fn list_quests(&self, user_id: Uuid) -> Result<Vec<QuestView>, ApiError> {
        let db = self.db.read().await;
        let mut visible: HashSet<Uuid> = HashSet::from([user_id]);
        for f in db.friendships.values() {
            if f.status == "accepted" {
                if f.requester_id == user_id {
                    visible.insert(f.addressee_id);
                } else if f.addressee_id == user_id {
                    visible.insert(f.requester_id);
                }
            }
        }

        let mut list = Vec::new();
        for q in db.quests.values() {
            if !visible.contains(&q.creator_id) && !q.participants.contains_key(&user_id) {
                continue;
            }
            list.push(build_mem_quest_view(&db, q, user_id));
        }
        list.sort_by(|a, b| b.starts_on.cmp(&a.starts_on).then_with(|| a.title.cmp(&b.title)));
        Ok(list)
    }

    async fn create_quest(&self, user_id: Uuid, req: CreateQuestRequest) -> Result<QuestView, ApiError> {
        let mut db = self.db.write().await;
        let user = db
            .users
            .get(&user_id)
            .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;
        let today = local_date_for_tz(Utc::now(), &user.timezone);
        let duration = req.duration_days.unwrap_or(7).clamp(3, 14);
        let mut participants = HashMap::new();
        participants.insert(user_id, 0);

        let quest = StoredQuest {
            id: Uuid::new_v4(),
            creator_id: user_id,
            title: req.title.trim().to_string(),
            goal_type: req.goal_type,
            target_value: req.target_value,
            language_filter: req.language_filter.filter(|s| !s.trim().is_empty()),
            starts_on: today,
            ends_on: today + Duration::days(duration - 1),
            participants,
        };
        let view = build_mem_quest_view(&db, &quest, user_id);
        db.quests.insert(quest.id, quest);
        Ok(view)
    }

    async fn join_quest(&self, user_id: Uuid, quest_id: Uuid) -> Result<QuestView, ApiError> {
        let mut db = self.db.write().await;
        let creator_id = db
            .quests
            .get(&quest_id)
            .map(|q| q.creator_id)
            .ok_or_else(|| ApiError::NotFound("Quest not found".to_string()))?;

        if creator_id != user_id {
            let is_friend = find_friendship(&db, user_id, creator_id)
                .map(|f| f.status == "accepted")
                .unwrap_or(false);
            if !is_friend {
                return Err(ApiError::Forbidden(
                    "Only friends of the quest creator can join".to_string(),
                ));
            }
        }
        if let Some(q) = db.quests.get_mut(&quest_id) {
            q.participants.entry(user_id).or_insert(0);
        }
        let q = db.quests.get(&quest_id).unwrap();
        Ok(build_mem_quest_view(&db, q, user_id))
    }

    async fn record_practice_attempt(
        &self,
        user_id: Uuid,
        req: RecordPracticeAttemptRequest,
    ) -> Result<PracticeAttemptView, ApiError> {
        let mut db = self.db.write().await;
        let view = PracticeAttemptView {
            id: Uuid::new_v4(),
            topic_id: req.topic_id,
            language_id: req.language_id,
            score: req.score,
            total_questions: req.total_questions,
            completed_at: Utc::now(),
        };
        db.practice_attempts.push((user_id, view.clone()));
        Ok(view)
    }

    async fn get_practice_summary(&self, user_id: Uuid) -> Result<PracticeSummaryResponse, ApiError> {
        let db = self.db.read().await;
        let mut attempts: Vec<PracticeAttemptView> = db
            .practice_attempts
            .iter()
            .filter(|(uid, _)| *uid == user_id)
            .map(|(_, a)| a.clone())
            .collect();
        attempts.sort_by(|a, b| b.completed_at.cmp(&a.completed_at));
        let total_sessions = attempts.len() as i64;
        let total_correct: i64 = attempts.iter().map(|a| i64::from(a.score)).sum();
        let total_questions: i64 = attempts.iter().map(|a| i64::from(a.total_questions)).sum();
        let accuracy_percent = if total_questions > 0 {
            ((total_correct as f64 / total_questions as f64) * 1000.0).round() / 10.0
        } else {
            0.0
        };
        attempts.truncate(15);
        Ok(PracticeSummaryResponse {
            total_sessions,
            total_correct,
            total_questions,
            accuracy_percent,
            recent_attempts: attempts,
        })
    }
}

fn build_mem_quest_view(db: &MemDb, q: &StoredQuest, viewer_id: Uuid) -> QuestView {
    let mut participants = Vec::new();
    let mut total_progress = 0i32;
    for (uid, contrib) in &q.participants {
        total_progress += *contrib;
        if let Some(u) = db.users.get(uid) {
            participants.push(QuestParticipantView {
                user_id: *uid,
                handle: u.handle.clone(),
                display_name: u.display_name.clone(),
                contribution: *contrib,
            });
        }
    }
    participants.sort_by(|a, b| b.contribution.cmp(&a.contribution));
    QuestView {
        id: q.id,
        creator_id: q.creator_id,
        title: q.title.clone(),
        goal_type: q.goal_type.clone(),
        target_value: q.target_value,
        total_progress,
        completed: total_progress >= q.target_value,
        language_filter: q.language_filter.clone(),
        starts_on: q.starts_on,
        ends_on: q.ends_on,
        joined: q.participants.contains_key(&viewer_id),
        participants,
    }
}
