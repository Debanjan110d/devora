pub mod auth;
pub mod config;
pub mod error;
pub mod models;
pub mod rate_limit;
pub mod routes;
pub mod security;
pub mod store;
pub mod validation;

use axum::{
    http::{header, HeaderName, HeaderValue, Method},
    routing::{delete, get, patch, post},
    Json, Router,
};
use serde::Serialize;
use tower_http::cors::{AllowOrigin, CorsLayer};

use crate::config::AppConfig;
use crate::rate_limit::RateLimiter;
use crate::store::DynStore;

#[derive(Clone)]
pub struct AppState {
    pub config: AppConfig,
    pub store: DynStore,
    pub limiter: RateLimiter,
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    service: &'static str,
}

async fn health() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        service: "devora-api",
    })
}

pub fn build_router(state: AppState) -> Router {
    let allowed_origins: Vec<HeaderValue> = state
        .config
        .cors_origin
        .split(',')
        .filter_map(|s| {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                None
            } else {
                HeaderValue::from_str(trimmed).ok()
            }
        })
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list(allowed_origins))
        .allow_credentials(true)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            HeaderName::from_static("x-csrf-token"),
        ]);

    let v1 = Router::new()
        .route("/auth/config", get(routes::auth::get_auth_config))
        .route("/auth/github/config", get(routes::auth::get_auth_config))
        .route("/auth/register", post(routes::auth::register_email))
        .route("/auth/login", post(routes::auth::login_email))
        .route("/auth/logout", post(routes::auth::logout))
        .route("/auth/rotate", post(routes::auth::rotate_session))
        .route("/auth/github/callback", post(routes::auth::github_callback))
        .route("/auth/google/callback", post(routes::auth::google_callback))
        .route("/auth/dev-login", post(routes::auth::dev_login))
        .route("/auth/mfa/setup", post(routes::auth::mfa_setup))
        .route("/auth/mfa/verify-setup", post(routes::auth::mfa_verify_setup))
        .route("/auth/mfa/challenge", post(routes::auth::mfa_challenge))
        .route("/auth/mfa/disable", post(routes::auth::mfa_disable))
        .route("/auth/password", post(routes::auth::change_password))
        .route("/auth/tokens", get(routes::auth::list_tokens).post(routes::auth::create_token))
        .route("/auth/tokens/{id}", delete(routes::auth::revoke_token))
        .route("/activity/sync", post(routes::activity::sync_activity))
        .route("/analytics/overview", get(routes::activity::get_analytics_overview))
        .route(
            "/me",
            get(routes::users::get_me)
                .patch(routes::users::update_me)
                .delete(routes::users::delete_me),
        )
        .route("/me/export", get(routes::users::export_me))
        .route("/me/audit-logs", get(routes::users::get_my_audit_logs))
        .route("/admin/audit-logs", get(routes::users::get_admin_audit_logs))
        .route("/users/{handle}", get(routes::users::get_profile))
        .route("/friends", get(routes::social::list_friends))
        .route("/friends/requests", post(routes::social::send_friend_request))
        .route("/friends/requests/{id}", patch(routes::social::respond_friend_request))
        .route("/friends/{id}", delete(routes::social::remove_friend))
        .route("/friends/feed", get(routes::social::get_friends_feed))
        .route("/milestones/{id}/reactions", post(routes::social::react_to_milestone))
        .route("/leaderboards/weekly", get(routes::social::get_weekly_leaderboard))
        .route("/quests", get(routes::social::list_quests).post(routes::social::create_quest))
        .route("/quests/{id}/join", post(routes::social::join_quest))
        .route("/devices/push-token", post(routes::users::register_push_device))
        .route(
            "/me/notifications",
            get(routes::users::get_notifications).patch(routes::users::update_notifications),
        )
        .route("/practice/summary", get(routes::users::get_practice_summary))
        .route("/practice/attempts", post(routes::users::record_practice_attempt));

    Router::new()
        .route("/health", get(health))
        .nest("/v1", v1)
        .layer(cors)
        .with_state(state)
}
