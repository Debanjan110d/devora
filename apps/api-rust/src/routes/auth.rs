use std::time::Duration;

use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    Json,
};
use serde::{Deserialize, Serialize};

use crate::auth::{authenticate_session_only, generate_ide_token, sign_session_token};
use crate::error::ApiError;
use crate::models::{ApiTokenView, CreateTokenRequest, CreateTokenResponse, User};
use crate::store::OAuthUserProfile;
use crate::AppState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthConfigResponse {
    pub github_enabled: bool,
    pub github_client_id: Option<String>,
    pub dev_auth_enabled: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GithubCallbackRequest {
    pub code: String,
    pub redirect_uri: Option<String>,
    pub issue_ide_token: Option<bool>,
    pub editor_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DevLoginRequest {
    pub handle: String,
    pub display_name: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthSuccessResponse {
    pub session_token: String,
    pub user: User,
    pub ide_token: Option<String>,
}

#[derive(Deserialize)]
struct GithubTokenResp {
    access_token: Option<String>,
    error_description: Option<String>,
}

#[derive(Deserialize)]
struct GithubUserResp {
    id: u64,
    login: String,
    name: Option<String>,
    email: Option<String>,
    avatar_url: Option<String>,
}

pub async fn get_auth_config(State(state): State<AppState>) -> Json<AuthConfigResponse> {
    Json(AuthConfigResponse {
        github_enabled: state.config.github_client_id.is_some()
            && state.config.github_client_secret.is_some(),
        github_client_id: state.config.github_client_id.clone(),
        dev_auth_enabled: state.config.enable_dev_auth,
    })
}

pub async fn github_callback(
    State(state): State<AppState>,
    Json(body): Json<GithubCallbackRequest>,
) -> Result<Json<AuthSuccessResponse>, ApiError> {
    state
        .limiter
        .check("oauth:github", 20, Duration::from_secs(60))
        .await?;

    let client_id = state
        .config
        .github_client_id
        .as_ref()
        .ok_or_else(|| ApiError::BadRequest("GitHub OAuth is not configured on this server".to_string()))?;
    let client_secret = state
        .config
        .github_client_secret
        .as_ref()
        .ok_or_else(|| ApiError::BadRequest("GitHub OAuth secret is not configured".to_string()))?;

    let http = reqwest::Client::new();
    let mut form = vec![
        ("client_id", client_id.as_str()),
        ("client_secret", client_secret.as_str()),
        ("code", body.code.as_str()),
    ];
    if let Some(ref ru) = body.redirect_uri {
        form.push(("redirect_uri", ru.as_str()));
    }

    let token_res: GithubTokenResp = http
        .post("https://github.com/login/oauth/access_token")
        .header("Accept", "application/json")
        .form(&form)
        .send()
        .await
        .map_err(|e| ApiError::Internal(format!("GitHub token request failed: {e}")))?
        .json()
        .await
        .map_err(|e| ApiError::Internal(format!("GitHub token parse failed: {e}")))?;

    let access_token = token_res.access_token.ok_or_else(|| {
        ApiError::Unauthorized(
            token_res
                .error_description
                .unwrap_or_else(|| "GitHub OAuth exchange failed".to_string()),
        )
    })?;

    let gh_user: GithubUserResp = http
        .get("https://api.github.com/user")
        .header("User-Agent", "duopulse-api")
        .bearer_auth(&access_token)
        .send()
        .await
        .map_err(|e| ApiError::Internal(format!("GitHub user fetch failed: {e}")))?
        .json()
        .await
        .map_err(|e| ApiError::Internal(format!("GitHub user parse failed: {e}")))?;

    let user = state
        .store
        .upsert_oauth_user(OAuthUserProfile {
            provider: "github".to_string(),
            provider_user_id: gh_user.id.to_string(),
            handle_hint: gh_user.login.clone(),
            display_name: gh_user.name.unwrap_or(gh_user.login),
            email: gh_user.email,
            avatar_url: gh_user.avatar_url,
        })
        .await?;

    let session_token = sign_session_token(user.id, &state.config.auth_secret)?;
    let ide_token = if body.issue_ide_token.unwrap_or(false) {
        let (raw, hash) = generate_ide_token();
        let label = body
            .editor_name
            .unwrap_or_else(|| "VS Code (OAuth)".to_string());
        state
            .store
            .create_api_token(user.id, &label, "vscode", &hash)
            .await?;
        Some(raw)
    } else {
        None
    };

    Ok(Json(AuthSuccessResponse {
        session_token,
        user,
        ide_token,
    }))
}

pub async fn dev_login(
    State(state): State<AppState>,
    Json(body): Json<DevLoginRequest>,
) -> Result<Json<AuthSuccessResponse>, ApiError> {
    if !state.config.enable_dev_auth {
        return Err(ApiError::Forbidden(
            "Development login is disabled on this server".to_string(),
        ));
    }

    let handle = body.handle.trim().to_lowercase();
    if handle.len() < 3 || handle.len() > 32 {
        return Err(ApiError::BadRequest(
            "handle must be between 3 and 32 characters".to_string(),
        ));
    }

    let user = state
        .store
        .upsert_oauth_user(OAuthUserProfile {
            provider: "dev".to_string(),
            provider_user_id: handle.clone(),
            handle_hint: handle.clone(),
            display_name: body
                .display_name
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or(handle),
            email: None,
            avatar_url: None,
        })
        .await?;

    let session_token = sign_session_token(user.id, &state.config.auth_secret)?;
    Ok(Json(AuthSuccessResponse {
        session_token,
        user,
        ide_token: None,
    }))
}

pub async fn list_tokens(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<ApiTokenView>>, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let tokens = state.store.list_api_tokens(ctx.user.id).await?;
    Ok(Json(tokens))
}

pub async fn create_token(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<CreateTokenRequest>,
) -> Result<(StatusCode, Json<CreateTokenResponse>), ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    state
        .limiter
        .check(
            &format!("tokens:{}", ctx.user.id),
            10,
            Duration::from_secs(60),
        )
        .await?;

    let name = body.name.trim();
    if name.is_empty() || name.len() > 64 {
        return Err(ApiError::BadRequest(
            "Token name must be 1–64 characters".to_string(),
        ));
    }
    let editor = body.editor.unwrap_or_else(|| "vscode".to_string());
    let (raw, hash) = generate_ide_token();
    let token_info = state
        .store
        .create_api_token(ctx.user.id, name, &editor, &hash)
        .await?;

    Ok((
        StatusCode::CREATED,
        Json(CreateTokenResponse {
            token: raw,
            token_info,
        }),
    ))
}

pub async fn revoke_token(
    State(state): State<AppState>,
    headers: HeaderMap,
    axum::extract::Path(token_id): axum::extract::Path<uuid::Uuid>,
) -> Result<StatusCode, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let revoked = state.store.revoke_api_token(ctx.user.id, token_id).await?;
    if !revoked {
        return Err(ApiError::NotFound("API token not found or already revoked".to_string()));
    }
    Ok(StatusCode::NO_CONTENT)
}
