use axum::http::{header, HeaderMap, HeaderValue};
use chrono::{Duration, Utc};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::error::ApiError;
use crate::models::User;
use crate::security::{constant_time_eq, random_token_hex};
use crate::store::DynStore;

type HmacSha256 = Hmac<Sha256>;

pub const SESSION_COOKIE_NAME: &str = "devora_session";
pub const CSRF_COOKIE_NAME: &str = "devora_csrf";

#[derive(Debug, Serialize, Deserialize)]
struct SessionClaims {
    sub: Uuid,
    exp: i64,
    jti: Uuid,
    csrf: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct MfaChallengeClaims {
    sub: Uuid,
    exp: i64,
    purpose: String,
}

#[derive(Clone, Debug)]
pub struct AuthContext {
    pub user: User,
    pub token_id: Option<Uuid>,
    pub is_session: bool,
}

pub fn sha256_hex(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    hex::encode(hasher.finalize())
}

pub fn generate_ide_token() -> (String, String) {
    let raw = format!("dv_live_{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
    let hash = sha256_hex(&raw);
    (raw, hash)
}

fn base64url_encode(data: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = String::with_capacity((data.len() * 4).div_ceil(3));
    let mut i = 0;
    while i < data.len() {
        let b0 = data[i];
        let b1 = if i + 1 < data.len() { data[i + 1] } else { 0 };
        let b2 = if i + 2 < data.len() { data[i + 2] } else { 0 };
        let n = (u32::from(b0) << 16) | (u32::from(b1) << 8) | u32::from(b2);
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        if i + 1 < data.len() {
            out.push(TABLE[((n >> 6) & 63) as usize] as char);
        }
        if i + 2 < data.len() {
            out.push(TABLE[(n & 63) as usize] as char);
        }
        i += 3;
    }
    out
}

fn base64url_decode(input: &str) -> Option<Vec<u8>> {
    let val = |c: u8| -> Option<u32> {
        match c {
            b'A'..=b'Z' => Some(u32::from(c - b'A')),
            b'a'..=b'z' => Some(u32::from(c - b'a') + 26),
            b'0'..=b'9' => Some(u32::from(c - b'0') + 52),
            b'-' => Some(62),
            b'_' => Some(63),
            _ => None,
        }
    };
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity((bytes.len() * 3) / 4);
    let mut i = 0;
    while i < bytes.len() {
        let c0 = val(bytes[i])?;
        let c1 = val(*bytes.get(i + 1)?)?;
        let c2 = bytes.get(i + 2).copied().and_then(val);
        let c3 = bytes.get(i + 3).copied().and_then(val);
        let n = (c0 << 18) | (c1 << 12) | (c2.unwrap_or(0) << 6) | c3.unwrap_or(0);
        out.push(((n >> 16) & 0xff) as u8);
        if c2.is_some() {
            out.push(((n >> 8) & 0xff) as u8);
        }
        if c3.is_some() {
            out.push((n & 0xff) as u8);
        }
        i += 4;
    }
    Some(out)
}

fn sign_payload_b64(payload_json: &[u8], secret: &str) -> Result<String, ApiError> {
    let payload_b64 = base64url_encode(payload_json);
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| ApiError::Internal(e.to_string()))?;
    mac.update(payload_b64.as_bytes());
    let sig_b64 = base64url_encode(&mac.finalize().into_bytes());
    Ok(format!("{payload_b64}.{sig_b64}"))
}

fn verify_signed_b64(raw: &str, secret: &str) -> Result<Vec<u8>, ApiError> {
    let (payload_b64, sig_b64) = raw
        .split_once('.')
        .ok_or_else(|| ApiError::Unauthorized("Malformed token".to_string()))?;

    let sig_bytes = base64url_decode(sig_b64)
        .ok_or_else(|| ApiError::Unauthorized("Invalid signature encoding".to_string()))?;

    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| ApiError::Internal(e.to_string()))?;
    mac.update(payload_b64.as_bytes());
    mac.verify_slice(&sig_bytes)
        .map_err(|_| ApiError::Unauthorized("Invalid token signature".to_string()))?;

    base64url_decode(payload_b64)
        .ok_or_else(|| ApiError::Unauthorized("Invalid token payload".to_string()))
}

pub fn sign_session_with_csrf(user_id: Uuid, secret: &str) -> Result<(String, String), ApiError> {
    let csrf = random_token_hex(24);
    let claims = SessionClaims {
        sub: user_id,
        exp: (Utc::now() + Duration::days(14)).timestamp(),
        jti: Uuid::new_v4(),
        csrf: csrf.clone(),
    };
    let payload_json =
        serde_json::to_vec(&claims).map_err(|e| ApiError::Internal(e.to_string()))?;
    let signed = sign_payload_b64(&payload_json, secret)?;
    Ok((format!("dv_sess_{signed}"), csrf))
}

pub fn sign_session_token(user_id: Uuid, secret: &str) -> Result<String, ApiError> {
    let (tok, _) = sign_session_with_csrf(user_id, secret)?;
    Ok(tok)
}

fn verify_session_claims(token: &str, secret: &str) -> Result<SessionClaims, ApiError> {
    let raw = token
        .strip_prefix("dv_sess_")
        .ok_or_else(|| ApiError::Unauthorized("Invalid session token format".to_string()))?;
    let payload_bytes = verify_signed_b64(raw, secret)?;
    let claims: SessionClaims = serde_json::from_slice(&payload_bytes)
        .map_err(|_| ApiError::Unauthorized("Corrupt session claims".to_string()))?;

    if Utc::now().timestamp() > claims.exp {
        return Err(ApiError::Unauthorized("Session token expired".to_string()));
    }
    Ok(claims)
}

pub fn verify_session_token(token: &str, secret: &str) -> Result<Uuid, ApiError> {
    Ok(verify_session_claims(token, secret)?.sub)
}

pub fn sign_mfa_challenge(user_id: Uuid, secret: &str) -> Result<String, ApiError> {
    let claims = MfaChallengeClaims {
        sub: user_id,
        exp: (Utc::now() + Duration::minutes(5)).timestamp(),
        purpose: "mfa_challenge".to_string(),
    };
    let payload_json =
        serde_json::to_vec(&claims).map_err(|e| ApiError::Internal(e.to_string()))?;
    let signed = sign_payload_b64(&payload_json, secret)?;
    Ok(format!("dv_mfa_{signed}"))
}

pub fn verify_mfa_challenge(token: &str, secret: &str) -> Result<Uuid, ApiError> {
    let raw = token
        .strip_prefix("dv_mfa_")
        .ok_or_else(|| ApiError::Unauthorized("Invalid MFA challenge token".to_string()))?;
    let payload_bytes = verify_signed_b64(raw, secret)?;
    let claims: MfaChallengeClaims = serde_json::from_slice(&payload_bytes)
        .map_err(|_| ApiError::Unauthorized("Corrupt MFA challenge".to_string()))?;
    if claims.purpose != "mfa_challenge" || Utc::now().timestamp() > claims.exp {
        return Err(ApiError::Unauthorized("MFA challenge expired".to_string()));
    }
    Ok(claims.sub)
}

pub fn attach_session_cookies(
    headers: &mut HeaderMap,
    session_token: &str,
    csrf_token: &str,
    secure: bool,
) {
    let sec_attr = if secure { "; Secure" } else { "" };
    let session_cookie = format!(
        "{SESSION_COOKIE_NAME}={session_token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1209600{sec_attr}"
    );
    let csrf_cookie = format!(
        "{CSRF_COOKIE_NAME}={csrf_token}; Path=/; SameSite=Lax; Max-Age=1209600{sec_attr}"
    );
    if let Ok(v) = HeaderValue::from_str(&session_cookie) {
        headers.append(header::SET_COOKIE, v);
    }
    if let Ok(v) = HeaderValue::from_str(&csrf_cookie) {
        headers.append(header::SET_COOKIE, v);
    }
}

pub fn clear_session_cookies(headers: &mut HeaderMap, secure: bool) {
    let sec_attr = if secure { "; Secure" } else { "" };
    let clear_sess = format!(
        "{SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0{sec_attr}"
    );
    let clear_csrf = format!("{CSRF_COOKIE_NAME}=; Path=/; SameSite=Lax; Max-Age=0{sec_attr}");
    if let Ok(v) = HeaderValue::from_str(&clear_sess) {
        headers.append(header::SET_COOKIE, v);
    }
    if let Ok(v) = HeaderValue::from_str(&clear_csrf) {
        headers.append(header::SET_COOKIE, v);
    }
}

pub fn extract_bearer(headers: &HeaderMap) -> Option<&str> {
    let val = headers.get(header::AUTHORIZATION)?.to_str().ok()?;
    val.strip_prefix("Bearer ").or_else(|| val.strip_prefix("bearer "))
}

pub fn extract_cookie<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    for raw in headers.get_all(header::COOKIE).iter() {
        let Ok(s) = raw.to_str() else { continue };
        for pair in s.split(';') {
            let trimmed = pair.trim();
            if let Some((k, v)) = trimmed.split_once('=') {
                if k.trim() == name {
                    return Some(v.trim());
                }
            }
        }
    }
    None
}

async fn authenticate_inner(
    headers: &HeaderMap,
    store: &DynStore,
    secret: &str,
    require_csrf_for_cookies: bool,
) -> Result<AuthContext, ApiError> {
    if let Some(bearer) = extract_bearer(headers) {
        if bearer.starts_with("dv_sess_") {
            let claims = verify_session_claims(bearer, secret)?;
            let user = store
                .get_user_by_id(claims.sub)
                .await?
                .ok_or_else(|| ApiError::Unauthorized("Account not found".to_string()))?;
            return Ok(AuthContext {
                user,
                token_id: None,
                is_session: true,
            });
        }

        if bearer.starts_with("dv_live_") {
            let token_hash = sha256_hex(bearer);
            let (user, token_id) = store
                .authenticate_api_token(&token_hash)
                .await?
                .ok_or_else(|| ApiError::Unauthorized("Invalid or revoked IDE token".to_string()))?;
            return Ok(AuthContext {
                user,
                token_id: Some(token_id),
                is_session: false,
            });
        }

        return Err(ApiError::Unauthorized("Unrecognized token type".to_string()));
    }

    if let Some(cookie_sess) = extract_cookie(headers, SESSION_COOKIE_NAME) {
        let claims = verify_session_claims(cookie_sess, secret)?;
        if require_csrf_for_cookies {
            let csrf_header = headers
                .get("x-csrf-token")
                .and_then(|v| v.to_str().ok())
                .unwrap_or("");
            let csrf_cookie = extract_cookie(headers, CSRF_COOKIE_NAME).unwrap_or("");
            if csrf_header.is_empty()
                || !constant_time_eq(csrf_header, &claims.csrf)
                || !constant_time_eq(csrf_cookie, &claims.csrf)
            {
                return Err(ApiError::Forbidden("CSRF validation failed".to_string()));
            }
        }
        let user = store
            .get_user_by_id(claims.sub)
            .await?
            .ok_or_else(|| ApiError::Unauthorized("Account not found".to_string()))?;
        return Ok(AuthContext {
            user,
            token_id: None,
            is_session: true,
        });
    }

    Err(ApiError::Unauthorized(
        "Missing authentication credentials".to_string(),
    ))
}

pub async fn authenticate_any(
    headers: &HeaderMap,
    store: &DynStore,
    secret: &str,
) -> Result<AuthContext, ApiError> {
    authenticate_inner(headers, store, secret, false).await
}

pub async fn authenticate_any_mutation(
    headers: &HeaderMap,
    store: &DynStore,
    secret: &str,
) -> Result<AuthContext, ApiError> {
    authenticate_inner(headers, store, secret, true).await
}

pub async fn authenticate_session_only(
    headers: &HeaderMap,
    store: &DynStore,
    secret: &str,
) -> Result<AuthContext, ApiError> {
    let ctx = authenticate_inner(headers, store, secret, true).await?;
    if !ctx.is_session {
        return Err(ApiError::Forbidden(
            "Web session authentication required for account or social actions".to_string(),
        ));
    }
    Ok(ctx)
}

pub async fn authenticate_session_read(
    headers: &HeaderMap,
    store: &DynStore,
    secret: &str,
) -> Result<AuthContext, ApiError> {
    let ctx = authenticate_inner(headers, store, secret, false).await?;
    if !ctx.is_session {
        return Err(ApiError::Forbidden(
            "Web session authentication required".to_string(),
        ));
    }
    Ok(ctx)
}

pub fn require_admin(ctx: &AuthContext) -> Result<(), ApiError> {
    if ctx.user.role != "admin" {
        return Err(ApiError::Forbidden(
            "Administrator role required".to_string(),
        ));
    }
    Ok(())
}
