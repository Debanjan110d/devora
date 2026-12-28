use std::time::Duration;

use axum::{
    extract::{Query, State},
    http::HeaderMap,
    Json,
};
use chrono::Utc;
use serde::Deserialize;

use crate::auth::{authenticate_any, authenticate_any_mutation};
use crate::error::ApiError;
use crate::models::{AnalyticsOverview, SyncActivityRequest, SyncActivityResponse};
use crate::validation::validate_sync_request;
use crate::AppState;

#[derive(Deserialize)]
pub struct OverviewQuery {
    pub range: Option<String>,
}

pub async fn sync_activity(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<SyncActivityRequest>,
) -> Result<Json<SyncActivityResponse>, ApiError> {
    let ctx = authenticate_any_mutation(&headers, &state.store, &state.config.auth_secret).await?;
    state
        .limiter
        .check(&format!("sync:{}", ctx.user.id), 60, Duration::from_secs(60))
        .await?;

    validate_sync_request(&body, &ctx.user, Utc::now())?;
    let response = state
        .store
        .sync_activity_batch(ctx.user.id, ctx.token_id, &body.events)
        .await?;
    Ok(Json(response))
}

pub async fn get_analytics_overview(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<OverviewQuery>,
) -> Result<Json<AnalyticsOverview>, ApiError> {
    let ctx = authenticate_any(&headers, &state.store, &state.config.auth_secret).await?;
    let range = match query.range.as_deref() {
        Some("7d") => "7d",
        Some("30d") => "30d",
        Some("365d") | None => "365d",
        Some(other) => {
            return Err(ApiError::BadRequest(format!(
                "Invalid range '{other}'. Expected 7d, 30d, or 365d"
            )))
        }
    };
    let overview = state
        .store
        .get_analytics_overview(ctx.user.id, range)
        .await?;
    Ok(Json(overview))
}
