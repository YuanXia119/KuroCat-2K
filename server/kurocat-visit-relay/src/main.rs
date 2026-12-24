use kurocat_visit_relay::build_router;
use kurocat_visit_relay::config::RelayConfig;
use kurocat_visit_relay::state::{init_info_log, RelayState};
use std::net::SocketAddr;
use tokio::net::TcpListener;
use tracing::{error, info, warn};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("kurocat_visit_relay=info,info"));
    tracing_subscriber::fmt().with_env_filter(filter).init();

    let cfg = RelayConfig::from_env();
    let bind_addr = cfg.bind_addr;
    init_info_log(&cfg);

    let state = match RelayState::try_new(cfg) {
        Ok(s) => s,
        Err(err) => {
            error!(error = %err, "failed to initialize relay state");
            std::process::exit(1);
        }
    };
    state.spawn_background_tasks();

    let app = build_router(state.clone());
    let listener = TcpListener::bind(bind_addr)
        .await
        .unwrap_or_else(|e| panic!("failed to bind {bind_addr}: {e}"));
    info!(addr = %bind_addr, "listening");

    let shutdown_state = state.clone();
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(async move {
        shutdown_signal().await;
        info!("shutting down; flushing snapshot if configured");
        if let Err(err) = shutdown_state.flush_snapshot_async().await {
            error!(error = %err, "final snapshot flush failed during shutdown");
        }
    })
    .await
    .unwrap_or_else(|e| warn!(error = %e, "server exited with error"));
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };

    #[cfg(unix)]
    let terminate = async {
        let _ = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
}
