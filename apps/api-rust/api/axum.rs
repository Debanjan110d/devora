use tokio::sync::OnceCell;
use tower::ServiceBuilder;
use vercel_runtime::{axum::VercelLayer, run, Error};

use devora_api::config::AppConfig;
use devora_api::rate_limit::RateLimiter;
use devora_api::store::init_store;
use devora_api::{build_router, AppState};

static SHARED_STATE: OnceCell<AppState> = OnceCell::const_new();

async fn get_app_state() -> AppState {
    SHARED_STATE
        .get_or_init(|| async {
            let config = AppConfig::from_env();
            let store = init_store(&config, 2).await;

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
