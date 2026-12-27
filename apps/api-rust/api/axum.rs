use std::sync::Arc;

use sqlx::postgres::PgPoolOptions;
use tokio::sync::OnceCell;
use tower::ServiceBuilder;
use tracing::warn;
use vercel_runtime::{axum::VercelLayer, run, Error};

use duopulse_api::config::AppConfig;
use duopulse_api::rate_limit::RateLimiter;
use duopulse_api::store::memory::MemoryStore;
use duopulse_api::store::postgres::PgStore;
use duopulse_api::store::DynStore;
use duopulse_api::{build_router, AppState};

static SHARED_STATE: OnceCell<AppState> = OnceCell::const_new();

async fn get_app_state() -> AppState {
    SHARED_STATE
        .get_or_init(|| async {
            let config = AppConfig::from_env();
            let store: DynStore = if config.use_memory_store {
                warn!("DATABASE_URL not set or USE_MEMORY_STORE=true; using MemoryStore (non-persistent across cold starts).");
                Arc::new(MemoryStore::new())
            } else {
                let db_url = config
                    .database_url
                    .as_deref()
                    .expect("DATABASE_URL required when USE_MEMORY_STORE is false");
                let pool = PgPoolOptions::new()
                    .max_connections(5)
                    .connect(db_url)
                    .await
                    .expect("Failed to connect to PostgreSQL");
                let pg = PgStore::new(pool);
                pg.run_migrations()
                    .await
                    .expect("Failed to apply PostgreSQL migrations");
                Arc::new(pg)
            };

            AppState {
                config,
                store,
                limiter: RateLimiter::new(),
            }
        })
        .await
        .clone()
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    let state = get_app_state().await;
    let app = ServiceBuilder::new()
        .layer(VercelLayer::new())
        .service(build_router(state));
    run(app).await
}
