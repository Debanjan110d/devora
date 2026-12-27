use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    Json,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::{authenticate_any, authenticate_session_only};
use crate::error::ApiError;
use crate::models::{
    CreateQuestRequest, FriendEntry, FriendRequestPayload, MilestoneFeedItem, QuestView,
    ReactionPayload, RespondFriendRequestPayload, WeeklyLeaderboardEntry,
};
use crate::AppState;

#[derive(Deserialize)]
pub struct FeedQuery {
    pub limit: Option<usize>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatedFriendRequestResponse {
    pub friendship_id: Uuid,
}

pub async fn list_friends(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<FriendEntry>>, ApiError> {
    let ctx = authenticate_any(&headers, &state.store, &state.config.auth_secret).await?;
    let list = state.store.list_friends(ctx.user.id).await?;
    Ok(Json(list))
}

pub async fn send_friend_request(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<FriendRequestPayload>,
) -> Result<(StatusCode, Json<CreatedFriendRequestResponse>), ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let id = state
        .store
        .send_friend_request(ctx.user.id, body.handle.trim())
        .await?;
    Ok((
        StatusCode::CREATED,
        Json(CreatedFriendRequestResponse { friendship_id: id }),
    ))
}

pub async fn respond_friend_request(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(friendship_id): Path<Uuid>,
    Json(body): Json<RespondFriendRequestPayload>,
) -> Result<StatusCode, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    state
        .store
        .respond_friend_request(ctx.user.id, friendship_id, &body.action)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn remove_friend(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(friend_user_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    state
        .store
        .remove_friend(ctx.user.id, friend_user_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_friends_feed(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<FeedQuery>,
) -> Result<Json<Vec<MilestoneFeedItem>>, ApiError> {
    let ctx = authenticate_any(&headers, &state.store, &state.config.auth_secret).await?;
    let limit = query.limit.unwrap_or(30).clamp(1, 100);
    let feed = state.store.get_friends_feed(ctx.user.id, limit).await?;
    Ok(Json(feed))
}

pub async fn react_to_milestone(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(milestone_id): Path<Uuid>,
    Json(body): Json<ReactionPayload>,
) -> Result<StatusCode, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    state
        .store
        .set_milestone_reaction(ctx.user.id, milestone_id, &body.reaction_type)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_weekly_leaderboard(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<WeeklyLeaderboardEntry>>, ApiError> {
    let ctx = authenticate_any(&headers, &state.store, &state.config.auth_secret).await?;
    let board = state.store.get_weekly_leaderboard(ctx.user.id).await?;
    Ok(Json(board))
}

pub async fn list_quests(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<QuestView>>, ApiError> {
    let ctx = authenticate_any(&headers, &state.store, &state.config.auth_secret).await?;
    let quests = state.store.list_quests(ctx.user.id).await?;
    Ok(Json(quests))
}

pub async fn create_quest(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<CreateQuestRequest>,
) -> Result<(StatusCode, Json<QuestView>), ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    if body.title.trim().is_empty() || body.title.len() > 100 {
        return Err(ApiError::BadRequest("Quest title must be 1–100 characters".to_string()));
    }
    if !matches!(body.goal_type.as_str(), "qualifying_days" | "edits") {
        return Err(ApiError::BadRequest(
            "goalType must be 'qualifying_days' or 'edits'".to_string(),
        ));
    }
    if body.target_value < 1 || body.target_value > 100_000 {
        return Err(ApiError::BadRequest("targetValue must be between 1 and 100000".to_string()));
    }
    let quest = state.store.create_quest(ctx.user.id, body).await?;
    Ok((StatusCode::CREATED, Json(quest)))
}

pub async fn join_quest(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(quest_id): Path<Uuid>,
) -> Result<Json<QuestView>, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let quest = state.store.join_quest(ctx.user.id, quest_id).await?;
    Ok(Json(quest))
}
