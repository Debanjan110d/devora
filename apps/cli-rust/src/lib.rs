use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use uuid::Uuid;

type HmacSha256 = Hmac<Sha256>;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueuedActivityEvent {
    pub event_id: Uuid,
    pub occurred_at: String,
    pub local_date: String,
    pub editor: String,
    pub language_id: String,
    pub project_hash: String,
    pub file_hash: Option<String>,
    pub activity_type: String,
    pub characters_added: i32,
    pub characters_deleted: i32,
    pub qualifying_characters: i32,
    pub files_modified: i32,
    pub edit_event_count: i32,
    pub save_event_count: i32,
    pub session_id: Option<Uuid>,
}

pub fn is_sensitive_path(relative_path: &str) -> bool {
    let norm = relative_path.replace('\\', "/").to_lowercase();
    let filename = norm.rsplit('/').next().unwrap_or("");
    filename == ".env"
        || filename.starts_with(".env.")
        || norm.ends_with(".pem")
        || norm.ends_with(".key")
        || norm.ends_with(".p12")
        || norm.contains("id_rsa")
        || norm.contains("id_ed25519")
        || norm.contains("secret")
        || norm.contains("credentials")
        || norm.contains("/node_modules/")
        || norm.starts_with("node_modules/")
        || norm.contains("/.git/")
        || norm.starts_with(".git/")
}

pub fn hmac_sha256_hex(salt: &str, value: &str) -> String {
    let mut mac = HmacSha256::new_from_slice(salt.as_bytes()).expect("HMAC accepts any key size");
    mac.update(value.as_bytes());
    hex::encode(mac.finalize().into_bytes())
}

pub fn sanitize_and_build_event(
    salt: &str,
    editor: &str,
    language_id: &str,
    workspace_name: &str,
    relative_path: Option<&str>,
    strict_mode: bool,
    activity_type: &str,
    characters_added: i32,
    characters_deleted: i32,
    edit_event_count: i32,
    save_event_count: i32,
) -> Option<QueuedActivityEvent> {
    if let Some(rel) = relative_path {
        if is_sensitive_path(rel) {
            return None;
        }
    }

    let now = Utc::now();
    let ws_key = if workspace_name.trim().is_empty() {
        "ws:no-workspace".to_string()
    } else {
        format!("ws:{}", workspace_name.trim())
    };
    let project_hash = hmac_sha256_hex(salt, &ws_key);
    let file_hash = if strict_mode {
        None
    } else {
        relative_path.map(|r| hmac_sha256_hex(salt, &format!("{ws_key}:{}", r.replace('\\', "/"))))
    };

    let added = characters_added.max(0);
    let deleted = characters_deleted.max(0);
    let qualifying = added.min(300).saturating_add(deleted);

    Some(QueuedActivityEvent {
        event_id: Uuid::new_v4(),
        occurred_at: now.to_rfc3339(),
        local_date: now.date_naive().to_string(),
        editor: editor.to_string(),
        language_id: language_id.to_lowercase(),
        project_hash,
        file_hash,
        activity_type: activity_type.to_string(),
        characters_added: added,
        characters_deleted: deleted,
        qualifying_characters: qualifying,
        files_modified: if activity_type == "editing" { 1 } else { 0 },
        edit_event_count: edit_event_count.max(0),
        save_event_count: save_event_count.max(0),
        session_id: None,
    })
}

pub struct OfflineQueue {
    queue_file: PathBuf,
}

impl OfflineQueue {
    pub fn new(dir: &Path) -> Self {
        Self {
            queue_file: dir.join("cli-sync-queue.json"),
        }
    }

    pub fn load(&self) -> Vec<QueuedActivityEvent> {
        fs::read_to_string(&self.queue_file)
            .ok()
            .and_then(|raw| serde_json::from_str(&raw).ok())
            .unwrap_or_default()
    }

    pub fn save(&self, items: &[QueuedActivityEvent]) -> std::io::Result<()> {
        if let Some(parent) = self.queue_file.parent() {
            fs::create_dir_all(parent)?;
        }
        let capped = if items.len() > 2000 {
            &items[items.len() - 2000..]
        } else {
            items
        };
        fs::write(&self.queue_file, serde_json::to_string(capped)?)
    }

    pub fn push(&self, evt: QueuedActivityEvent) -> std::io::Result<usize> {
        let mut items = self.load();
        items.push(evt);
        let len = items.len();
        self.save(&items)?;
        Ok(len)
    }

    pub fn flush(&self, api_url: &str, token: &str) -> Result<usize, String> {
        let mut items = self.load();
        if items.is_empty() {
            return Ok(0);
        }
        let client = reqwest::blocking::Client::new();
        let url = format!("{}/v1/activity/sync", api_url.trim_end_matches('/'));
        let mut synced = 0usize;

        while !items.is_empty() {
            let end = items.len().min(50);
            let batch = &items[..end];
            let payload = serde_json::json!({
                "clientSchemaVersion": 1,
                "events": batch
            });

            let res = client
                .post(&url)
                .bearer_auth(token)
                .json(&payload)
                .send()
                .map_err(|e| format!("Network error: {e}"))?;

            if res.status().is_success() {
                synced += batch.len();
                items.drain(..end);
                self.save(&items).map_err(|e| e.to_string())?;
            } else {
                return Err(format!("Server returned {}", res.status()));
            }
        }
        Ok(synced)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sensitive_files_are_dropped_and_strict_omits_file_hash() {
        assert!(is_sensitive_path(".env"));
        assert!(is_sensitive_path("config/.env.local"));
        assert!(is_sensitive_path("certs/private.pem"));
        assert!(is_sensitive_path(".git/COMMIT_EDITMSG"));
        assert!(!is_sensitive_path("src/main.rs"));

        let dropped = sanitize_and_build_event(
            "salt123",
            "neovim",
            "dotenv",
            "repo",
            Some(".env"),
            true,
            "editing",
            20,
            0,
            2,
            0,
        );
        assert!(dropped.is_none());

        let allowed = sanitize_and_build_event(
            "salt123",
            "neovim",
            "rust",
            "duo-pulse",
            Some("src/main.rs"),
            true,
            "editing",
            120,
            10,
            8,
            1,
        )
        .unwrap();
        assert!(allowed.file_hash.is_none());
        assert_eq!(allowed.project_hash.len(), 64);
        assert_eq!(allowed.editor, "neovim");
    }

    #[test]
    fn offline_queue_persists_events() {
        let dir = PathBuf::from("D:\\tmp\\duopulse-cli-tests").join(Uuid::new_v4().to_string());
        let q = OfflineQueue::new(&dir);
        let evt = sanitize_and_build_event(
            "salt",
            "zed",
            "rust",
            "app",
            Some("src/lib.rs"),
            true,
            "editing",
            40,
            5,
            3,
            0,
        )
        .unwrap();
        assert_eq!(q.push(evt).unwrap(), 1);
        assert_eq!(q.load().len(), 1);
        let _ = fs::remove_dir_all(&dir);
    }
}
