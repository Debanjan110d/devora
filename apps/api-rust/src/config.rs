use std::env;

#[derive(Clone, Debug)]
pub struct AppConfig {
    pub port: u16,
    pub database_url: Option<String>,
    pub use_memory_store: bool,
    pub auth_secret: String,
    pub github_client_id: Option<String>,
    pub github_client_secret: Option<String>,
    pub google_client_id: Option<String>,
    pub google_client_secret: Option<String>,
    pub enable_dev_auth: bool,
    pub cors_origin: String,
    pub cookie_secure: bool,
}

impl AppConfig {
    pub fn from_env() -> Self {
        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .unwrap_or(8080);

        let database_url = env::var("DATABASE_URL")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let use_memory_store = env::var("USE_MEMORY_STORE")
            .map(|v| v.eq_ignore_ascii_case("true") || v == "1")
            .unwrap_or(database_url.is_none());

        let auth_secret = env::var("AUTH_SECRET")
            .ok()
            .filter(|s| s.len() >= 16)
            .unwrap_or_else(|| "devora-dev-only-secret-change-in-prod-32b".to_string());

        let github_client_id = env::var("GITHUB_CLIENT_ID")
            .ok()
            .filter(|s| !s.trim().is_empty());
        let github_client_secret = env::var("GITHUB_CLIENT_SECRET")
            .ok()
            .filter(|s| !s.trim().is_empty());
        let google_client_id = env::var("GOOGLE_CLIENT_ID")
            .ok()
            .filter(|s| !s.trim().is_empty());
        let google_client_secret = env::var("GOOGLE_CLIENT_SECRET")
            .ok()
            .filter(|s| !s.trim().is_empty());

        let enable_dev_auth = env::var("ENABLE_DEV_AUTH")
            .map(|v| v.eq_ignore_ascii_case("true") || v == "1")
            .unwrap_or(false);

        let cors_origin = env::var("CORS_ORIGIN")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "http://localhost:3000".to_string());

        let cookie_secure = env::var("COOKIE_SECURE")
            .map(|v| v.eq_ignore_ascii_case("true") || v == "1")
            .unwrap_or_else(|_| env::var("VERCEL").is_ok() || cors_origin.starts_with("https://"));

        Self {
            port,
            database_url,
            use_memory_store,
            auth_secret,
            github_client_id,
            github_client_secret,
            google_client_id,
            google_client_secret,
            enable_dev_auth,
            cors_origin,
            cookie_secure,
        }
    }
}
