use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    Json,
};
use serde::Deserialize;
use serde_json::json;

use crate::auth::{
    authenticate_any, authenticate_session_only, authenticate_session_read, require_admin,
};
use crate::error::ApiError;
use crate::models::{
    AuditLogEntry, NotificationPreferences, PracticeAttemptView, PracticeSummaryResponse,
    PublicProfileResponse, RecordPracticeAttemptRequest, RegisterPushDeviceRequest,
    UpdateMeRequest, UpdateNotificationPreferencesRequest, User, UserExportArchive,
};
use crate::security::extract_client_ip;
use crate::AppState;

pub async fn get_me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<User>, ApiError> {
    let ctx = authenticate_any(&headers, &state.store, &state.config.auth_secret).await?;
    Ok(Json(ctx.user))
}

pub async fn update_me(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<UpdateMeRequest>,
) -> Result<Json<User>, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let ip = extract_client_ip(&headers);
    let updated = state.store.update_user(ctx.user.id, body).await?;
    let _ = state
        .store
        .record_audit_log(Some(ctx.user.id), Some(&ip), "account.updated", json!({}))
        .await;
    Ok(Json(updated))
}

pub async fn export_me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<UserExportArchive>, ApiError> {
    let ctx = authenticate_session_read(&headers, &state.store, &state.config.auth_secret).await?;
    let archive = state.store.export_user_data(ctx.user.id).await?;
    Ok(Json(archive))
}

pub async fn delete_me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<StatusCode, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let ip = extract_client_ip(&headers);
    let _ = state
        .store
        .record_audit_log(Some(ctx.user.id), Some(&ip), "account.deleted", json!({}))
        .await;
    state.store.delete_user(ctx.user.id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct AuditQuery {
    pub limit: Option<usize>,
}

pub async fn get_my_audit_logs(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<AuditQuery>,
) -> Result<Json<Vec<AuditLogEntry>>, ApiError> {
    let ctx = authenticate_session_read(&headers, &state.store, &state.config.auth_secret).await?;
    let logs = state
        .store
        .list_audit_logs(Some(ctx.user.id), query.limit.unwrap_or(25))
        .await?;
    Ok(Json(logs))
}

pub async fn get_admin_audit_logs(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<AuditQuery>,
) -> Result<Json<Vec<AuditLogEntry>>, ApiError> {
    let ctx = authenticate_session_read(&headers, &state.store, &state.config.auth_secret).await?;
    require_admin(&ctx)?;
    let logs = state
        .store
        .list_audit_logs(None, query.limit.unwrap_or(100))
        .await?;
    Ok(Json(logs))
}

pub async fn get_profile(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(handle): Path<String>,
) -> Result<Json<PublicProfileResponse>, ApiError> {
    let viewer_id = authenticate_any(&headers, &state.store, &state.config.auth_secret)
        .await
        .ok()
        .map(|c| c.user.id);
    let profile = state.store.get_public_profile(&handle, viewer_id).await?;
    Ok(Json(profile))
}

pub async fn register_push_device(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<RegisterPushDeviceRequest>,
) -> Result<StatusCode, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    if !matches!(body.platform.as_str(), "ios" | "android") {
        return Err(ApiError::BadRequest(
            "platform must be 'ios' or 'android'".to_string(),
        ));
    }
    let tok = body.expo_push_token.trim();
    if tok.is_empty() || tok.len() > 255 {
        return Err(ApiError::BadRequest("Invalid expoPushToken".to_string()));
    }
    state
        .store
        .register_push_device(
            ctx.user.id,
            RegisterPushDeviceRequest {
                expo_push_token: tok.to_string(),
                platform: body.platform,
            },
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_notifications(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<NotificationPreferences>, ApiError> {
    let ctx = authenticate_any(&headers, &state.store, &state.config.auth_secret).await?;
    let prefs = state.store.get_notification_preferences(ctx.user.id).await?;
    Ok(Json(prefs))
}

pub async fn update_notifications(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<UpdateNotificationPreferencesRequest>,
) -> Result<Json<NotificationPreferences>, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    if let Some(h) = body.reminder_hour_local {
        if !(0..=23).contains(&h) {
            return Err(ApiError::BadRequest(
                "reminderHourLocal must be 0..23".to_string(),
            ));
        }
    }
    let updated = state
        .store
        .update_notification_preferences(ctx.user.id, body)
        .await?;
    Ok(Json(updated))
}

pub async fn record_practice_attempt(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<RecordPracticeAttemptRequest>,
) -> Result<(StatusCode, Json<PracticeAttemptView>), ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    if body.total_questions <= 0 || body.score < 0 || body.score > body.total_questions {
        return Err(ApiError::BadRequest("Invalid practice score/totalQuestions".to_string()));
    }
    let view = state
        .store
        .record_practice_attempt(ctx.user.id, body)
        .await?;
    Ok((StatusCode::CREATED, Json(view)))
}

pub async fn get_practice_summary(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<PracticeSummaryResponse>, ApiError> {
    let ctx = authenticate_any(&headers, &state.store, &state.config.auth_secret).await?;
    let summary = state.store.get_practice_summary(ctx.user.id).await?;
    Ok(Json(summary))
}
