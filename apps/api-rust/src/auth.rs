use axum::http::HeaderMap;
use chrono::{Duration, Utc};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::error::ApiError;
use crate::models::User;
use crate::store::DynStore;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Serialize, Deserialize)]
struct SessionClaims {
    sub: Uuid,
    exp: i64,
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

pub fn sign_session_token(user_id: Uuid, secret: &str) -> Result<String, ApiError> {
    let claims = SessionClaims {
        sub: user_id,
        exp: (Utc::now() + Duration::days(14)).timestamp(),
    };
    let payload_json =
        serde_json::to_vec(&claims).map_err(|e| ApiError::Internal(e.to_string()))?;
    let payload_b64 = base64url_encode(&payload_json);

    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| ApiError::Internal(e.to_string()))?;
    mac.update(payload_b64.as_bytes());
    let sig_b64 = base64url_encode(&mac.finalize().into_bytes());

    Ok(format!("dv_sess_{payload_b64}.{sig_b64}"))
}

pub fn verify_session_token(token: &str, secret: &str) -> Result<Uuid, ApiError> {
    let raw = token
        .strip_prefix("dv_sess_")
        .ok_or_else(|| ApiError::Unauthorized("Invalid session token format".to_string()))?;
    let (payload_b64, sig_b64) = raw
        .split_once('.')
        .ok_or_else(|| ApiError::Unauthorized("Malformed session token".to_string()))?;

    let sig_bytes = base64url_decode(sig_b64)
        .ok_or_else(|| ApiError::Unauthorized("Invalid session signature encoding".to_string()))?;

    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| ApiError::Internal(e.to_string()))?;
    mac.update(payload_b64.as_bytes());
    mac.verify_slice(&sig_bytes)
        .map_err(|_| ApiError::Unauthorized("Invalid session signature".to_string()))?;

    let payload_bytes = base64url_decode(payload_b64)
        .ok_or_else(|| ApiError::Unauthorized("Invalid session payload".to_string()))?;
    let claims: SessionClaims = serde_json::from_slice(&payload_bytes)
        .map_err(|_| ApiError::Unauthorized("Corrupt session claims".to_string()))?;

    if Utc::now().timestamp() > claims.exp {
        return Err(ApiError::Unauthorized("Session token expired".to_string()));
    }
    Ok(claims.sub)
}

pub fn extract_bearer(headers: &HeaderMap) -> Option<&str> {
    let val = headers.get(axum::http::header::AUTHORIZATION)?.to_str().ok()?;
    val.strip_prefix("Bearer ").or_else(|| val.strip_prefix("bearer "))
}

pub async fn authenticate_any(
    headers: &HeaderMap,
    store: &DynStore,
    secret: &str,
) -> Result<AuthContext, ApiError> {
    let bearer = extract_bearer(headers)
        .ok_or_else(|| ApiError::Unauthorized("Missing Bearer authorization header".to_string()))?;

    if bearer.starts_with("dv_sess_") {
        let user_id = verify_session_token(bearer, secret)?;
        let user = store
            .get_user_by_id(user_id)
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

    Err(ApiError::Unauthorized("Unrecognized token type".to_string()))
}

pub async fn authenticate_session_only(
    headers: &HeaderMap,
    store: &DynStore,
    secret: &str,
) -> Result<AuthContext, ApiError> {
    let ctx = authenticate_any(headers, store, secret).await?;
    if !ctx.is_session {
        return Err(ApiError::Forbidden(
            "Web session token required for account management or social actions".to_string(),
        ));
    }
    Ok(ctx)
}
