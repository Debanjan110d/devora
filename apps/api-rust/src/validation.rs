use chrono::{DateTime, Duration, NaiveDate, Utc};
use chrono_tz::Tz;

use crate::error::ApiError;
use crate::models::{ActivityEventInput, SyncActivityRequest, UpdateMeRequest, User};

pub fn validate_sha256_hex(field: &str, value: &str) -> Result<(), ApiError> {
    if value.len() != 64 || !value.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')) {
        return Err(ApiError::BadRequest(format!(
            "{field} must be a 64-character lowercase SHA-256 hex digest"
        )));
    }
    Ok(())
}

pub fn validate_no_path_leak(field: &str, value: &str) -> Result<(), ApiError> {
    let lower = value.to_lowercase();
    if value.contains('/')
        || value.contains('\\')
        || lower.contains("c:")
        || lower.contains("/users/")
        || lower.contains("/home/")
    {
        return Err(ApiError::BadRequest(format!(
            "{field} must not contain filesystem paths"
        )));
    }
    Ok(())
}

pub fn parse_timezone(tz: &str) -> Result<Tz, ApiError> {
    tz.parse::<Tz>()
        .map_err(|_| ApiError::BadRequest(format!("Invalid IANA timezone: {tz}")))
}

pub fn local_date_for_tz(utc_dt: DateTime<Utc>, tz_name: &str) -> NaiveDate {
    if let Ok(tz) = tz_name.parse::<Tz>() {
        utc_dt.with_timezone(&tz).date_naive()
    } else {
        utc_dt.date_naive()
    }
}

pub fn validate_sync_request(
    req: &SyncActivityRequest,
    user: &User,
    now: DateTime<Utc>,
) -> Result<(), ApiError> {
    if req.client_schema_version != 1 {
        return Err(ApiError::BadRequest(
            "Unsupported clientSchemaVersion (expected 1)".to_string(),
        ));
    }
    if req.events.is_empty() || req.events.len() > 50 {
        return Err(ApiError::BadRequest(
            "events batch must contain between 1 and 50 items".to_string(),
        ));
    }
    for evt in &req.events {
        validate_activity_event(evt, user, now)?;
    }
    Ok(())
}

pub fn validate_activity_event(
    evt: &ActivityEventInput,
    user: &User,
    now: DateTime<Utc>,
) -> Result<(), ApiError> {
    let max_future = now + Duration::minutes(5);
    let min_past = now - Duration::days(7);
    if evt.occurred_at > max_future || evt.occurred_at < min_past {
        return Err(ApiError::BadRequest(
            "occurredAt must be within 7 days in the past and 5 minutes in the future".to_string(),
        ));
    }

    let expected_date = local_date_for_tz(evt.occurred_at, &user.timezone);
    let diff_days = (evt.local_date - expected_date).num_days().abs();
    if diff_days > 1 {
        return Err(ApiError::BadRequest(format!(
            "localDate {} is outside ±1 day of occurredAt in timezone {}",
            evt.local_date, user.timezone
        )));
    }

    if evt.editor.trim().is_empty() || evt.editor.len() > 32 {
        return Err(ApiError::BadRequest("Invalid editor identifier".to_string()));
    }
    if evt.language_id.trim().is_empty() || evt.language_id.len() > 40 {
        return Err(ApiError::BadRequest("Invalid languageId".to_string()));
    }

    validate_no_path_leak("projectHash", &evt.project_hash)?;
    validate_sha256_hex("projectHash", &evt.project_hash)?;

    if let Some(ref fh) = evt.file_hash {
        validate_no_path_leak("fileHash", fh)?;
        validate_sha256_hex("fileHash", fh)?;
    }

    if !matches!(
        evt.activity_type.as_str(),
        "editing" | "saving" | "navigation" | "ide_focus"
    ) {
        return Err(ApiError::BadRequest(format!(
            "Invalid activityType: {}",
            evt.activity_type
        )));
    }

    if evt.characters_added < 0
        || evt.characters_deleted < 0
        || evt.files_modified < 0
        || evt.edit_event_count < 0
        || evt.save_event_count < 0
    {
        return Err(ApiError::BadRequest(
            "Activity counters cannot be negative".to_string(),
        ));
    }

    if let Some(q) = evt.qualifying_characters {
        if q < 0 || q > evt.characters_added.saturating_add(evt.characters_deleted) {
            return Err(ApiError::BadRequest(
                "qualifyingCharacters cannot be negative or exceed total characters modified"
                    .to_string(),
            ));
        }
    }

    Ok(())
}

pub fn validate_update_me(req: &UpdateMeRequest, current: &User, now: DateTime<Utc>) -> Result<(), ApiError> {
    if let Some(ref name) = req.display_name {
        let trimmed = name.trim();
        if trimmed.is_empty() || trimmed.len() > 64 {
            return Err(ApiError::BadRequest(
                "displayName must be 1–64 characters".to_string(),
            ));
        }
    }
    if let Some(ref bio) = req.bio {
        if bio.len() > 280 {
            return Err(ApiError::BadRequest("bio must be <= 280 characters".to_string()));
        }
    }
    if let Some(ref tz) = req.timezone {
        parse_timezone(tz)?;
        if tz != &current.timezone {
            if let Some(changed_at) = current.timezone_changed_at {
                if now - changed_at < Duration::days(7) {
                    return Err(ApiError::Conflict(
                        "Timezone can only be changed once every 7 days".to_string(),
                    ));
                }
            }
        }
    }
    if let Some(edits) = req.goal_min_edits {
        if !(5..=5000).contains(&edits) {
            return Err(ApiError::BadRequest("goalMinEdits must be between 5 and 5000".to_string()));
        }
    }
    if let Some(chars) = req.goal_min_chars {
        if !(10..=50000).contains(&chars) {
            return Err(ApiError::BadRequest("goalMinChars must be between 10 and 50000".to_string()));
        }
    }
    if let Some(files) = req.goal_min_files {
        if !(1..=100).contains(&files) {
            return Err(ApiError::BadRequest("goalMinFiles must be between 1 and 100".to_string()));
        }
    }
    if let Some(ref vis) = req.privacy_visibility {
        if !matches!(vis.as_str(), "public" | "friends" | "private") {
            return Err(ApiError::BadRequest(
                "privacyVisibility must be 'public', 'friends', or 'private'".to_string(),
            ));
        }
    }
    Ok(())
}

pub fn sanitize_handle(raw: &str) -> String {
    let cleaned: String = raw
        .to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(32)
        .collect();
    if cleaned.len() >= 3 {
        cleaned
    } else {
        format!("dev_{}", &uuid::Uuid::new_v4().simple().to_string()[..8])
    }
}
