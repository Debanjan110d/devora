use std::net::SocketAddr;
use std::time::Duration;

use tracing::{info, warn};

use devora_api::config::AppConfig;
use devora_api::rate_limit::RateLimiter;
use devora_api::store::init_store;
use devora_api::{build_router, AppState};

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "devora_api=info,tower_http=info".into()),
        )
        .init();

    let config = AppConfig::from_env();
    let max_conns = if std::env::var("VERCEL").is_ok() { 2 } else { 10 };
    let store = init_store(&config, max_conns).await;

    // Background 6-hour pruning task: remove raw activity_events older than 30 days
    let prune_store = store.clone();
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(6 * 3600));
        loop {
            interval.tick().await;
            match prune_store.prune_old_activity_events(30).await {
                Ok(count) if count > 0 => info!("Pruned {count} activity_events older than 30 days"),
                Err(e) => warn!("Activity event pruning failed: {e:?}"),
                _ => {}
            }
        }
    });

    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    let state = AppState {
        config,
        store,
        limiter: RateLimiter::new(),
    };

    let app = build_router(state);
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener");
    info!("Devora Rust API listening on http://{addr}");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("Server error");
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
}
