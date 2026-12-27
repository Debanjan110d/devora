use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

use crate::error::ApiError;

#[derive(Clone)]
pub struct RateLimiter {
    buckets: Arc<Mutex<HashMap<String, (u32, Instant)>>>,
}

impl RateLimiter {
    pub fn new() -> Self {
        Self {
            buckets: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// Fixed-window in-process rate limiter (no Redis needed for MVP).
    pub async fn check(&self, key: &str, max_requests: u32, window: Duration) -> Result<(), ApiError> {
        let now = Instant::now();
        let mut guard = self.buckets.lock().await;
        if guard.len() > 10_000 {
            guard.retain(|_, (_, started)| now.duration_since(*started) < window);
        }
        let entry = guard.entry(key.to_string()).or_insert((0, now));
        if now.duration_since(entry.1) >= window {
            *entry = (1, now);
            return Ok(());
        }
        if entry.0 >= max_requests {
            return Err(ApiError::TooManyRequests(
                "Rate limit exceeded. Please retry shortly.".to_string(),
            ));
        }
        entry.0 += 1;
        Ok(())
    }
}

impl Default for RateLimiter {
    fn default() -> Self {
        Self::new()
    }
}
