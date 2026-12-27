use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use sqlx::postgres::PgPoolOptions;
use tracing::{info, warn};

use duopulse_api::config::AppConfig;
use duopulse_api::rate_limit::RateLimiter;
use duopulse_api::store::memory::MemoryStore;
use duopulse_api::store::postgres::PgStore;
use duopulse_api::store::DynStore;
use duopulse_api::{build_router, AppState};

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "duopulse_api=info,tower_http=info".into()),
        )
        .init();

    let config = AppConfig::from_env();

    let store: DynStore = if config.use_memory_store {
        warn!("USE_MEMORY_STORE enabled (or DATABASE_URL unset). Running with in-memory store.");
        Arc::new(MemoryStore::new())
    } else {
        let db_url = config
            .database_url
            .as_deref()
            .expect("DATABASE_URL required when USE_MEMORY_STORE is false");
        let pool = PgPoolOptions::new()
            .max_connections(10)
            .connect(db_url)
            .await
            .expect("Failed to connect to PostgreSQL");
        let pg = PgStore::new(pool);
        pg.run_migrations()
            .await
            .expect("Failed to apply PostgreSQL migrations");
        Arc::new(pg)
    };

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
    info!("Duo Pulse Rust API listening on http://{addr}");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("Server error");
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
}
