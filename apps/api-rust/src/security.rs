use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use argon2::{
    password_hash::{rand_core::OsRng, rand_core::RngCore, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::http::HeaderMap;
use data_encoding::BASE32_NOPAD;
use hmac::{Hmac, Mac};
use sha1::Sha1;
use sha2::{Digest, Sha256};

use crate::error::ApiError;

type HmacSha1 = Hmac<Sha1>;

const DUMMY_ARGON2_HASH: &str =
    "$argon2id$v=19$m=19456,t=2,p=1$YWFhYWFhYWFhYWFhYWFhYQ$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

/// Constant-time byte comparison to prevent timing side-channels.
pub fn constant_time_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn sha256_hex(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    hex::encode(hasher.finalize())
}

pub fn random_token_hex(bytes_len: usize) -> String {
    let mut buf = vec![0u8; bytes_len];
    OsRng.fill_bytes(&mut buf);
    hex::encode(buf)
}

/// Hashes a password with Argon2id (v0x13) and a random CSPRNG salt.
pub fn hash_password(password: &str) -> Result<String, ApiError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| ApiError::Internal(format!("Password hashing failed: {e}")))
}

/// Verifies a candidate password against a stored Argon2id PHC hash.
pub fn verify_password(password: &str, stored_hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(stored_hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

/// Performs a dummy Argon2id check so nonexistent users take similar CPU time.
pub fn dummy_verify_password(password: &str) {
    let _ = verify_password(password, DUMMY_ARGON2_HASH);
}

fn derive_aes_key(auth_secret: &str) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(b"devora-mfa-secret-key:");
    hasher.update(auth_secret.as_bytes());
    let digest = hasher.finalize();
    let mut key = [0u8; 32];
    key.copy_from_slice(&digest);
    key
}

/// Encrypts sensitive TOTP secrets at rest with AES-256-GCM.
pub fn encrypt_secret(plaintext: &str, auth_secret: &str) -> Result<String, ApiError> {
    let key = derive_aes_key(auth_secret);
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|e| ApiError::Internal(format!("Cipher init error: {e}")))?;
    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|e| ApiError::Internal(format!("Encryption failed: {e}")))?;
    Ok(format!(
        "{}:{}",
        hex::encode(nonce_bytes),
        hex::encode(ciphertext)
    ))
}

pub fn decrypt_secret(encoded: &str, auth_secret: &str) -> Result<String, ApiError> {
    let (nonce_hex, cipher_hex) = encoded
        .split_once(':')
        .ok_or_else(|| ApiError::Internal("Corrupt encrypted secret".to_string()))?;
    let nonce_bytes =
        hex::decode(nonce_hex).map_err(|_| ApiError::Internal("Invalid nonce".to_string()))?;
    let cipher_bytes =
        hex::decode(cipher_hex).map_err(|_| ApiError::Internal("Invalid ciphertext".to_string()))?;
    let key = derive_aes_key(auth_secret);
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|e| ApiError::Internal(format!("Cipher init error: {e}")))?;
    let plaintext = cipher
        .decrypt(Nonce::from_slice(&nonce_bytes), cipher_bytes.as_ref())
        .map_err(|_| ApiError::Internal("Failed to decrypt MFA secret".to_string()))?;
    String::from_utf8(plaintext).map_err(|_| ApiError::Internal("Invalid UTF-8 secret".to_string()))
}

pub fn generate_totp_secret() -> String {
    let mut raw = [0u8; 20];
    OsRng.fill_bytes(&mut raw);
    BASE32_NOPAD.encode(&raw)
}

pub fn build_otpauth_uri(account_label: &str, secret_b32: &str) -> String {
    format!(
        "otpauth://totp/Devora:{account_label}?secret={secret_b32}&issuer=Devora&algorithm=SHA1&digits=6&period=30"
    )
}

pub fn compute_totp_at(secret_b32: &str, unix_secs: u64) -> Option<String> {
    let key = BASE32_NOPAD
        .decode(secret_b32.trim().to_ascii_uppercase().as_bytes())
        .ok()?;
    let counter = unix_secs / 30;
    let mut mac = <HmacSha1 as hmac::Mac>::new_from_slice(&key).ok()?;
    mac.update(&counter.to_be_bytes());
    let result = mac.finalize().into_bytes();
    let offset = (result[19] & 0x0f) as usize;
    let code_int = ((u32::from(result[offset]) & 0x7f) << 24)
        | (u32::from(result[offset + 1]) << 16)
        | (u32::from(result[offset + 2]) << 8)
        | u32::from(result[offset + 3]);
    Some(format!("{:06}", code_int % 1_000_000))
}

/// Verifies a 6-digit RFC 6238 TOTP code allowing ±1 time step (30s skew).
pub fn verify_totp_code(secret_b32: &str, candidate: &str, now_secs: u64) -> bool {
    let normalized = candidate.trim();
    if normalized.len() != 6 || !normalized.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    for delta in [-30i64, 0, 30] {
        let t = (now_secs as i64 + delta).max(0) as u64;
        if let Some(expected) = compute_totp_at(secret_b32, t) {
            if constant_time_eq(&expected, normalized) {
                return true;
            }
        }
    }
    false
}

/// Generates 8 human-readable recovery codes (XXXX-XXXX) and their SHA-256 digests.
pub fn generate_recovery_codes() -> (Vec<String>, Vec<String>) {
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut plain = Vec::with_capacity(8);
    let mut hashes = Vec::with_capacity(8);
    for _ in 0..8 {
        let mut bytes = [0u8; 8];
        OsRng.fill_bytes(&mut bytes);
        let chars: String = bytes
            .iter()
            .map(|b| ALPHABET[(*b as usize) % ALPHABET.len()] as char)
            .collect();
        let code = format!("{}-{}", &chars[..4], &chars[4..]);
        hashes.push(sha256_hex(&code));
        plain.push(code);
    }
    (plain, hashes)
}

pub fn validate_email(raw: &str) -> Result<String, ApiError> {
    let email = raw.trim().to_ascii_lowercase();
    if email.len() < 5 || email.len() > 254 {
        return Err(ApiError::BadRequest("Email must be 5–254 characters".to_string()));
    }
    let Some((local, domain)) = email.split_once('@') else {
        return Err(ApiError::BadRequest("Invalid email address".to_string()));
    };
    if local.is_empty()
        || domain.len() < 3
        || !domain.contains('.')
        || email.chars().any(|c| c.is_whitespace())
    {
        return Err(ApiError::BadRequest("Invalid email address".to_string()));
    }
    Ok(email)
}

pub fn validate_password_strength(pw: &str) -> Result<(), ApiError> {
    if pw.len() < 10 || pw.len() > 128 {
        return Err(ApiError::BadRequest(
            "Password must be between 10 and 128 characters".to_string(),
        ));
    }
    let has_letter = pw.chars().any(|c| c.is_ascii_alphabetic());
    let has_digit_or_sym = pw.chars().any(|c| c.is_ascii_digit() || !c.is_alphanumeric());
    if !has_letter || !has_digit_or_sym {
        return Err(ApiError::BadRequest(
            "Password must include letters and at least one number or symbol".to_string(),
        ));
    }
    Ok(())
}

pub fn validate_handle(raw: &str) -> Result<String, ApiError> {
    let handle = raw.trim().to_ascii_lowercase();
    if handle.len() < 3 || handle.len() > 32 {
        return Err(ApiError::BadRequest(
            "Handle must be 3–32 characters".to_string(),
        ));
    }
    if !handle
        .chars()
        .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_')
    {
        return Err(ApiError::BadRequest(
            "Handle may only contain lowercase letters, numbers, '-' and '_'".to_string(),
        ));
    }
    Ok(handle)
}

pub fn extract_client_ip(headers: &HeaderMap) -> String {
    if let Some(xff) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
        if let Some(first) = xff.split(',').next().map(str::trim).filter(|s| !s.is_empty()) {
            return first.chars().take(64).collect();
        }
    }
    if let Some(real_ip) = headers.get("x-real-ip").and_then(|v| v.to_str().ok()) {
        let trimmed = real_ip.trim();
        if !trimmed.is_empty() {
            return trimmed.chars().take(64).collect();
        }
    }
    "unknown".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn argon2id_hashes_and_verifies_without_plaintext() {
        let hash = hash_password("CorrectHorse9!").unwrap();
        assert!(hash.starts_with("$argon2id$"));
        assert!(!hash.contains("CorrectHorse9!"));
        assert!(verify_password("CorrectHorse9!", &hash));
        assert!(!verify_password("WrongPassword9!", &hash));
    }

    #[test]
    fn aes256_gcm_encrypts_and_decrypts_totp_secret() {
        let sec = generate_totp_secret();
        let enc = encrypt_secret(&sec, "super-secret-signing-key-32-bytes").unwrap();
        assert_ne!(enc, sec);
        let dec = decrypt_secret(&enc, "super-secret-signing-key-32-bytes").unwrap();
        assert_eq!(dec, sec);
    }

    #[test]
    fn totp_validates_current_and_adjacent_steps() {
        let sec = generate_totp_secret();
        let now = 1_798_440_000u64;
        let code = compute_totp_at(&sec, now).unwrap();
        assert!(verify_totp_code(&sec, &code, now));
        assert!(verify_totp_code(&sec, &code, now + 20));
        assert!(!verify_totp_code(&sec, "000000", now));
    }
}
