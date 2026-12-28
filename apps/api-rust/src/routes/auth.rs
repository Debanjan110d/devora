use std::time::Duration;

use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::auth::{
    attach_session_cookies, authenticate_session_only, authenticate_session_read,
    clear_session_cookies, generate_ide_token, sha256_hex, sign_mfa_challenge,
    sign_session_with_csrf, verify_mfa_challenge,
};
use crate::error::ApiError;
use crate::models::{
    ApiTokenView, CreateTokenRequest, CreateTokenResponse, MfaRecoveryResponse, MfaSetupResponse,
    User,
};
use crate::security::{
    build_otpauth_uri, decrypt_secret, dummy_verify_password, encrypt_secret, extract_client_ip,
    generate_recovery_codes, generate_totp_secret, hash_password, validate_email, validate_handle,
    validate_password_strength, verify_password, verify_totp_code,
};
use crate::store::OAuthUserProfile;
use crate::AppState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthConfigResponse {
    pub github_enabled: bool,
    pub github_client_id: Option<String>,
    pub google_enabled: bool,
    pub google_client_id: Option<String>,
    pub email_auth_enabled: bool,
    pub dev_auth_enabled: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RegisterRequest {
    pub email: String,
    pub password: String,
    pub handle: String,
    pub display_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LoginRequest {
    pub identifier: String,
    pub password: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OAuthCallbackRequest {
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

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MfaVerifyRequest {
    pub code: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MfaChallengeRequest {
    pub challenge_token: String,
    pub code: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MfaDisableRequest {
    pub password: Option<String>,
    pub code: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ChangePasswordRequest {
    pub current_password: Option<String>,
    pub new_password: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthSuccessResponse {
    pub session_token: String,
    pub csrf_token: String,
    pub user: User,
    pub ide_token: Option<String>,
    pub mfa_required: bool,
    pub mfa_challenge_token: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MfaChallengeResponse {
    pub mfa_required: bool,
    pub mfa_challenge_token: String,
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

#[derive(Deserialize)]
struct GoogleTokenResp {
    access_token: Option<String>,
    error_description: Option<String>,
}

#[derive(Deserialize)]
struct GoogleUserInfoResp {
    sub: String,
    email: Option<String>,
    email_verified: Option<bool>,
    name: Option<String>,
    picture: Option<String>,
}

fn issue_session_response(
    state: &AppState,
    user: User,
    ide_token: Option<String>,
) -> Result<axum::response::Response, ApiError> {
    let (session_token, csrf_token) = sign_session_with_csrf(user.id, &state.config.auth_secret)?;
    let mut res_headers = HeaderMap::new();
    attach_session_cookies(
        &mut res_headers,
        &session_token,
        &csrf_token,
        state.config.cookie_secure,
    );
    let body = AuthSuccessResponse {
        session_token,
        csrf_token,
        user,
        ide_token,
        mfa_required: false,
        mfa_challenge_token: None,
    };
    Ok((StatusCode::OK, res_headers, Json(body)).into_response())
}

pub async fn get_auth_config(State(state): State<AppState>) -> Json<AuthConfigResponse> {
    Json(AuthConfigResponse {
        github_enabled: state.config.github_client_id.is_some()
            && state.config.github_client_secret.is_some(),
        github_client_id: state.config.github_client_id.clone(),
        google_enabled: state.config.google_client_id.is_some()
            && state.config.google_client_secret.is_some(),
        google_client_id: state.config.google_client_id.clone(),
        email_auth_enabled: true,
        dev_auth_enabled: state.config.enable_dev_auth,
    })
}

pub async fn register_email(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<RegisterRequest>,
) -> Result<axum::response::Response, ApiError> {
    let ip = extract_client_ip(&headers);
    state
        .limiter
        .check(&format!("register:ip:{ip}"), 10, Duration::from_secs(300))
        .await?;

    let email = validate_email(&body.email)?;
    let handle = validate_handle(&body.handle)?;
    validate_password_strength(&body.password)?;

    let display_name = body
        .display_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&handle)
        .chars()
        .take(64)
        .collect::<String>();

    let password_hash = hash_password(&body.password)?;
    let user = state
        .store
        .create_password_user(&email, &handle, &display_name, &password_hash)
        .await?;

    let _ = state
        .store
        .record_audit_log(
            Some(user.id),
            Some(&ip),
            "auth.register",
            json!({ "method": "email_argon2id" }),
        )
        .await;

    issue_session_response(&state, user, None)
}

pub async fn login_email(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<LoginRequest>,
) -> Result<axum::response::Response, ApiError> {
    let ip = extract_client_ip(&headers);
    let identifier = body.identifier.trim().to_ascii_lowercase();
    if identifier.is_empty() || body.password.is_empty() {
        return Err(ApiError::BadRequest(
            "Email/handle and password are required".to_string(),
        ));
    }

    state
        .limiter
        .check(&format!("login:ip:{ip}"), 15, Duration::from_secs(300))
        .await?;
    state
        .limiter
        .check(
            &format!("login:acct:{identifier}"),
            10,
            Duration::from_secs(300),
        )
        .await?;

    let found = state.store.get_user_auth_by_identifier(&identifier).await?;
    let Some(secrets) = found else {
        dummy_verify_password(&body.password);
        return Err(ApiError::Unauthorized(
            "Invalid email/handle or password".to_string(),
        ));
    };

    let Some(ref pw_hash) = secrets.password_hash else {
        dummy_verify_password(&body.password);
        return Err(ApiError::Unauthorized(
            "This account uses OAuth sign-in. Sign in with Google/GitHub or set a password in Settings."
                .to_string(),
        ));
    };

    if !verify_password(&body.password, pw_hash) {
        let _ = state
            .store
            .record_audit_log(
                Some(secrets.user.id),
                Some(&ip),
                "auth.login.failed",
                json!({ "reason": "bad_password" }),
            )
            .await;
        return Err(ApiError::Unauthorized(
            "Invalid email/handle or password".to_string(),
        ));
    }

    if secrets.user.mfa_enabled {
        let challenge_token = sign_mfa_challenge(secrets.user.id, &state.config.auth_secret)?;
        return Ok((
            StatusCode::OK,
            Json(MfaChallengeResponse {
                mfa_required: true,
                mfa_challenge_token: challenge_token,
            }),
        )
            .into_response());
    }

    let _ = state
        .store
        .record_audit_log(
            Some(secrets.user.id),
            Some(&ip),
            "auth.login.success",
            json!({ "method": "email_argon2id" }),
        )
        .await;

    issue_session_response(&state, secrets.user, None)
}

pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<axum::response::Response, ApiError> {
    let ip = extract_client_ip(&headers);
    if let Ok(ctx) =
        authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await
    {
        let _ = state
            .store
            .record_audit_log(Some(ctx.user.id), Some(&ip), "auth.logout", json!({}))
            .await;
    }
    let mut res_headers = HeaderMap::new();
    clear_session_cookies(&mut res_headers, state.config.cookie_secure);
    Ok((StatusCode::NO_CONTENT, res_headers).into_response())
}

pub async fn rotate_session(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<axum::response::Response, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let ip = extract_client_ip(&headers);
    let _ = state
        .store
        .record_audit_log(
            Some(ctx.user.id),
            Some(&ip),
            "auth.session.rotated",
            json!({}),
        )
        .await;
    issue_session_response(&state, ctx.user, None)
}

pub async fn github_callback(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<OAuthCallbackRequest>,
) -> Result<axum::response::Response, ApiError> {
    let ip = extract_client_ip(&headers);
    state
        .limiter
        .check(&format!("oauth:github:{ip}"), 20, Duration::from_secs(60))
        .await?;

    let client_id = state
        .config
        .github_client_id
        .as_ref()
        .ok_or_else(|| {
            ApiError::BadRequest("GitHub OAuth is not configured on this server".to_string())
        })?;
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
        .header("User-Agent", "devora-api")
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
            email_verified: false,
            avatar_url: gh_user.avatar_url,
        })
        .await?;

    if user.mfa_enabled {
        let challenge_token = sign_mfa_challenge(user.id, &state.config.auth_secret)?;
        return Ok((
            StatusCode::OK,
            Json(MfaChallengeResponse {
                mfa_required: true,
                mfa_challenge_token: challenge_token,
            }),
        )
            .into_response());
    }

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

    let _ = state
        .store
        .record_audit_log(
            Some(user.id),
            Some(&ip),
            "auth.oauth.github",
            json!({}),
        )
        .await;

    issue_session_response(&state, user, ide_token)
}

pub async fn google_callback(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<OAuthCallbackRequest>,
) -> Result<axum::response::Response, ApiError> {
    let ip = extract_client_ip(&headers);
    state
        .limiter
        .check(&format!("oauth:google:{ip}"), 20, Duration::from_secs(60))
        .await?;

    let client_id = state
        .config
        .google_client_id
        .as_ref()
        .ok_or_else(|| {
            ApiError::BadRequest("Google OAuth is not configured on this server".to_string())
        })?;
    let client_secret = state
        .config
        .google_client_secret
        .as_ref()
        .ok_or_else(|| ApiError::BadRequest("Google OAuth secret is not configured".to_string()))?;

    let redirect_uri = body.redirect_uri.as_deref().ok_or_else(|| {
        ApiError::BadRequest("redirectUri is required for Google OAuth".to_string())
    })?;

    let http = reqwest::Client::new();
    let form = vec![
        ("client_id", client_id.as_str()),
        ("client_secret", client_secret.as_str()),
        ("code", body.code.as_str()),
        ("redirect_uri", redirect_uri),
        ("grant_type", "authorization_code"),
    ];

    let token_res: GoogleTokenResp = http
        .post("https://oauth2.googleapis.com/token")
        .form(&form)
        .send()
        .await
        .map_err(|e| ApiError::Internal(format!("Google token request failed: {e}")))?
        .json()
        .await
        .map_err(|e| ApiError::Internal(format!("Google token parse failed: {e}")))?;

    let access_token = token_res.access_token.ok_or_else(|| {
        ApiError::Unauthorized(
            token_res
                .error_description
                .unwrap_or_else(|| "Google OAuth exchange failed".to_string()),
        )
    })?;

    let g_user: GoogleUserInfoResp = http
        .get("https://openidconnect.googleapis.com/v1/userinfo")
        .bearer_auth(&access_token)
        .send()
        .await
        .map_err(|e| ApiError::Internal(format!("Google userinfo fetch failed: {e}")))?
        .json()
        .await
        .map_err(|e| ApiError::Internal(format!("Google userinfo parse failed: {e}")))?;

    let handle_hint = g_user
        .email
        .as_deref()
        .and_then(|e| e.split('@').next())
        .unwrap_or("dev")
        .to_string();

    let display_name = g_user
        .name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| handle_hint.clone());

    let user = state
        .store
        .upsert_oauth_user(OAuthUserProfile {
            provider: "google".to_string(),
            provider_user_id: g_user.sub,
            handle_hint,
            display_name,
            email: g_user.email,
            email_verified: g_user.email_verified.unwrap_or(false),
            avatar_url: g_user.picture,
        })
        .await?;

    if user.mfa_enabled {
        let challenge_token = sign_mfa_challenge(user.id, &state.config.auth_secret)?;
        return Ok((
            StatusCode::OK,
            Json(MfaChallengeResponse {
                mfa_required: true,
                mfa_challenge_token: challenge_token,
            }),
        )
            .into_response());
    }

    let _ = state
        .store
        .record_audit_log(
            Some(user.id),
            Some(&ip),
            "auth.oauth.google",
            json!({}),
        )
        .await;

    issue_session_response(&state, user, None)
}

pub async fn dev_login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<DevLoginRequest>,
) -> Result<axum::response::Response, ApiError> {
    if !state.config.enable_dev_auth {
        return Err(ApiError::Forbidden(
            "Development login is disabled on this server".to_string(),
        ));
    }

    let ip = extract_client_ip(&headers);
    state
        .limiter
        .check(&format!("devlogin:ip:{ip}"), 30, Duration::from_secs(60))
        .await?;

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
            email_verified: false,
            avatar_url: None,
        })
        .await?;

    let _ = state
        .store
        .record_audit_log(Some(user.id), Some(&ip), "auth.dev_login", json!({}))
        .await;

    issue_session_response(&state, user, None)
}

pub async fn mfa_setup(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<MfaSetupResponse>, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let secret = generate_totp_secret();
    let enc = encrypt_secret(&secret, &state.config.auth_secret)?;
    state.store.set_pending_mfa_secret(ctx.user.id, &enc).await?;
    let label = ctx
        .user
        .email
        .as_deref()
        .unwrap_or(&ctx.user.handle)
        .to_string();
    let otpauth_uri = build_otpauth_uri(&label, &secret);
    Ok(Json(MfaSetupResponse {
        secret_base32: secret,
        otpauth_uri,
    }))
}

pub async fn mfa_verify_setup(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<MfaVerifyRequest>,
) -> Result<Json<MfaRecoveryResponse>, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let ip = extract_client_ip(&headers);
    state
        .limiter
        .check(&format!("mfa:setup:{}", ctx.user.id), 10, Duration::from_secs(300))
        .await?;

    let secrets = state
        .store
        .get_user_auth_by_id(ctx.user.id)
        .await?
        .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

    let pending_enc = secrets.mfa_pending_secret_enc.ok_or_else(|| {
        ApiError::BadRequest("No pending MFA setup found. Start MFA setup first.".to_string())
    })?;
    let secret = decrypt_secret(&pending_enc, &state.config.auth_secret)?;

    let now_secs = Utc::now().timestamp().max(0) as u64;
    if !verify_totp_code(&secret, &body.code, now_secs) {
        return Err(ApiError::BadRequest(
            "Invalid 6-digit authenticator code".to_string(),
        ));
    }

    let (plain_codes, hashed_codes) = generate_recovery_codes();
    state
        .store
        .enable_mfa(ctx.user.id, &pending_enc, &hashed_codes)
        .await?;

    let _ = state
        .store
        .record_audit_log(Some(ctx.user.id), Some(&ip), "auth.mfa.enabled", json!({}))
        .await;

    Ok(Json(MfaRecoveryResponse {
        recovery_codes: plain_codes,
    }))
}

pub async fn mfa_challenge(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<MfaChallengeRequest>,
) -> Result<axum::response::Response, ApiError> {
    let ip = extract_client_ip(&headers);
    state
        .limiter
        .check(&format!("mfa:challenge:{ip}"), 10, Duration::from_secs(300))
        .await?;

    let user_id = verify_mfa_challenge(&body.challenge_token, &state.config.auth_secret)?;
    let secrets = state
        .store
        .get_user_auth_by_id(user_id)
        .await?
        .ok_or_else(|| ApiError::Unauthorized("Account not found".to_string()))?;

    if !secrets.user.mfa_enabled {
        return Err(ApiError::BadRequest("MFA is not enabled on this account".to_string()));
    }

    let secret_enc = secrets
        .mfa_secret_enc
        .as_deref()
        .ok_or_else(|| ApiError::Internal("MFA secret missing".to_string()))?;
    let secret = decrypt_secret(secret_enc, &state.config.auth_secret)?;
    let now_secs = Utc::now().timestamp().max(0) as u64;

    let candidate = body.code.trim();
    let mut verified_method = None;

    if verify_totp_code(&secret, candidate, now_secs) {
        verified_method = Some("totp");
    } else {
        let norm_recovery = candidate.to_ascii_uppercase();
        let candidate_hash = sha256_hex(&norm_recovery);
        if let Some(pos) = secrets
            .mfa_recovery_hashes
            .iter()
            .position(|h| h == &candidate_hash)
        {
            let mut remaining = secrets.mfa_recovery_hashes.clone();
            remaining.remove(pos);
            state.store.update_recovery_hashes(user_id, &remaining).await?;
            verified_method = Some("recovery_code");
        }
    }

    let Some(method) = verified_method else {
        let _ = state
            .store
            .record_audit_log(
                Some(user_id),
                Some(&ip),
                "auth.mfa.failed",
                json!({}),
            )
            .await;
        return Err(ApiError::Unauthorized(
            "Invalid authenticator or recovery code".to_string(),
        ));
    };

    let _ = state
        .store
        .record_audit_log(
            Some(user_id),
            Some(&ip),
            "auth.mfa.verified",
            json!({ "method": method }),
        )
        .await;

    issue_session_response(&state, secrets.user, None)
}

pub async fn mfa_disable(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<MfaDisableRequest>,
) -> Result<StatusCode, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let ip = extract_client_ip(&headers);

    let secrets = state
        .store
        .get_user_auth_by_id(ctx.user.id)
        .await?
        .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

    if !secrets.user.mfa_enabled {
        return Ok(StatusCode::NO_CONTENT);
    }

    let mut authorized = false;
    if let (Some(pw), Some(hash)) = (body.password.as_deref(), secrets.password_hash.as_deref()) {
        if verify_password(pw, hash) {
            authorized = true;
        }
    }
    if !authorized {
        if let (Some(code), Some(sec_enc)) = (body.code.as_deref(), secrets.mfa_secret_enc.as_deref())
        {
            let secret = decrypt_secret(sec_enc, &state.config.auth_secret)?;
            let now_secs = Utc::now().timestamp().max(0) as u64;
            if verify_totp_code(&secret, code, now_secs) {
                authorized = true;
            }
        }
    }

    if !authorized {
        return Err(ApiError::Unauthorized(
            "Provide your current password or a valid 6-digit MFA code to disable MFA".to_string(),
        ));
    }

    state.store.disable_mfa(ctx.user.id).await?;
    let _ = state
        .store
        .record_audit_log(Some(ctx.user.id), Some(&ip), "auth.mfa.disabled", json!({}))
        .await;

    Ok(StatusCode::NO_CONTENT)
}

pub async fn change_password(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ChangePasswordRequest>,
) -> Result<axum::response::Response, ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let ip = extract_client_ip(&headers);
    validate_password_strength(&body.new_password)?;

    let secrets = state
        .store
        .get_user_auth_by_id(ctx.user.id)
        .await?
        .ok_or_else(|| ApiError::NotFound("User not found".to_string()))?;

    if let Some(ref existing_hash) = secrets.password_hash {
        let cur = body.current_password.as_deref().unwrap_or("");
        if !verify_password(cur, existing_hash) {
            return Err(ApiError::Unauthorized(
                "Current password is incorrect".to_string(),
            ));
        }
    }

    let next_hash = hash_password(&body.new_password)?;
    state.store.update_password_hash(ctx.user.id, &next_hash).await?;

    let _ = state
        .store
        .record_audit_log(
            Some(ctx.user.id),
            Some(&ip),
            "auth.password.updated",
            json!({}),
        )
        .await;

    let refreshed = state
        .store
        .get_user_by_id(ctx.user.id)
        .await?
        .unwrap_or(ctx.user);
    issue_session_response(&state, refreshed, None)
}

pub async fn list_tokens(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<ApiTokenView>>, ApiError> {
    let ctx = authenticate_session_read(&headers, &state.store, &state.config.auth_secret).await?;
    let tokens = state.store.list_api_tokens(ctx.user.id).await?;
    Ok(Json(tokens))
}

pub async fn create_token(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<CreateTokenRequest>,
) -> Result<(StatusCode, Json<CreateTokenResponse>), ApiError> {
    let ctx = authenticate_session_only(&headers, &state.store, &state.config.auth_secret).await?;
    let ip = extract_client_ip(&headers);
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

    let _ = state
        .store
        .record_audit_log(
            Some(ctx.user.id),
            Some(&ip),
            "auth.token.created",
            json!({ "editor": token_info.editor, "name": token_info.name }),
        )
        .await;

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
    let ip = extract_client_ip(&headers);
    let revoked = state.store.revoke_api_token(ctx.user.id, token_id).await?;
    if !revoked {
        return Err(ApiError::NotFound(
            "API token not found or already revoked".to_string(),
        ));
    }
    let _ = state
        .store
        .record_audit_log(
            Some(ctx.user.id),
            Some(&ip),
            "auth.token.revoked",
            json!({ "tokenId": token_id }),
        )
        .await;
    Ok(StatusCode::NO_CONTENT)
}
