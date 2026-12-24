pub mod config;
pub mod moderation;
pub mod persist;
pub mod protocol;
pub mod state;

use crate::config::RelayConfig;
use crate::protocol::now_unix_ms;
use crate::state::{constant_time_eq, ConnectionPermit, RelayState};
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{ConnectInfo, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::json;
use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{mpsc, watch};
use tower_http::cors::CorsLayer;
use tracing::debug;

pub fn build_router(state: Arc<RelayState>) -> Router {
    let ws_path = state.config.ws_path.clone();
    let mut router = Router::new()
        .route(&ws_path, get(ws_handler))
        .route("/health", get(health_handler))
        .route("/metrics", get(metrics_handler));

    if state.config.admin_token.is_some() {
        router = router
            .route("/admin/redirect", post(admin_redirect_handler))
            .route("/admin/vanity-uid", post(admin_vanity_uid_handler));
    }

    router
        .layer(CorsLayer::permissive())
        .with_state(state)
}

async fn health_handler(State(state): State<Arc<RelayState>>) -> Response {
    let mut resp = Json(state.health()).into_response();
    resp.headers_mut().insert(
        axum::http::header::CACHE_CONTROL,
        axum::http::HeaderValue::from_static("no-store"),
    );
    resp
}

async fn metrics_handler(State(state): State<Arc<RelayState>>) -> Response {
    (
        StatusCode::OK,
        [(
            axum::http::header::CONTENT_TYPE,
            "text/plain; version=0.0.4; charset=utf-8",
        )],
        state.metrics_text(),
    )
        .into_response()
}

fn check_admin_auth(state: &RelayState, headers: &HeaderMap) -> bool {
    let Some(expected) = state.config.admin_token.as_deref() else {
        return false;
    };
    let Some(auth) = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
    else {
        return false;
    };
    let token = auth
        .strip_prefix("Bearer ")
        .or_else(|| auth.strip_prefix("bearer "))
        .unwrap_or("")
        .trim();
    !token.is_empty() && constant_time_eq(expected, token)
}

#[derive(Deserialize)]
struct AdminRedirectBody {
    url: Option<String>,
    #[serde(default)]
    broadcast: bool,
}

async fn admin_redirect_handler(
    State(state): State<Arc<RelayState>>,
    headers: HeaderMap,
    Json(body): Json<AdminRedirectBody>,
) -> Response {
    if !check_admin_auth(&state, &headers) {
        return (StatusCode::UNAUTHORIZED, Json(json!({ "ok": false, "error": "unauthorized" }))).into_response();
    }
    let broadcasted = state.set_redirect_url(body.url.clone(), body.broadcast);
    Json(json!({ "ok": true, "redirectUrl": body.url, "broadcasted": broadcasted })).into_response()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AdminVanityUidBody {
    current_uid: String,
    vanity_uid: String,
}

async fn admin_vanity_uid_handler(
    State(state): State<Arc<RelayState>>,
    headers: HeaderMap,
    Json(body): Json<AdminVanityUidBody>,
) -> Response {
    if !check_admin_auth(&state, &headers) {
        return (StatusCode::UNAUTHORIZED, Json(json!({ "ok": false, "error": "unauthorized" }))).into_response();
    }
    match state.assign_vanity_uid(&body.current_uid, &body.vanity_uid) {
        Ok(uid) => Json(json!({ "ok": true, "uid": uid })).into_response(),
        Err(err) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "error": err }))).into_response(),
    }
}

pub fn resolve_client_ip(
    peer: SocketAddr,
    headers: &HeaderMap,
    cfg: &RelayConfig,
) -> IpAddr {
    let peer_ip = peer.ip();
    if !cfg.trust_proxy_headers || !cfg.is_trusted_proxy(peer_ip) {
        return peer_ip;
    }
    if let Some(xff) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
        let ips: Vec<IpAddr> = xff
            .split(',')
            .filter_map(|part| part.trim().parse::<IpAddr>().ok())
            .collect();
        if !ips.is_empty() {
            for ip in ips.iter().rev() {
                if !cfg.is_trusted_proxy(*ip) {
                    return *ip;
                }
            }
            return ips[0];
        }
    }
    for name in ["x-real-ip", "cf-connecting-ip"] {
        if let Some(val) = headers.get(name).and_then(|v| v.to_str().ok()) {
            if let Ok(ip) = val.trim().parse::<IpAddr>() {
                return ip;
            }
        }
    }
    peer_ip
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<RelayState>>,
    ConnectInfo(peer_addr): ConnectInfo<SocketAddr>,
    Query(query): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let client_ip = resolve_client_ip(peer_addr, &headers, &state.config);
    let Some(permit) = state.try_acquire_conn(client_ip) else {
        return (StatusCode::TOO_MANY_REQUESTS, "connection limit reached").into_response();
    };

    let provided_key = query
        .get("key")
        .map(String::as_str)
        .or_else(|| headers.get("x-kurocat-key").and_then(|v| v.to_str().ok()));
    let pre_authed = state.config.access_key.is_none() || state.verify_access_key(provided_key);

    let max_msg_bytes = state.config.max_msg_bytes;
    ws.max_message_size(max_msg_bytes)
        .max_frame_size(max_msg_bytes)
        .on_upgrade(move |socket| handle_socket(socket, state, permit, client_ip, pre_authed))
}

async fn handle_socket(
    socket: WebSocket,
    state: Arc<RelayState>,
    _permit: ConnectionPermit,
    client_ip: IpAddr,
    pre_authed: bool,
) {
    let (mut ws_sink, mut ws_stream) = socket.split();
    let (tx, mut rx) = mpsc::channel::<Message>(state.config.outbound_queue_cap);
    let (stop_tx, mut stop_rx) = watch::channel(false);
    let session = state.new_session(client_ip, tx.clone(), pre_authed);

    let write_timeout = Duration::from_secs(state.config.ws_write_timeout_secs);
    let register_deadline = tokio::time::sleep(Duration::from_secs(state.config.register_timeout_secs));
    tokio::pin!(register_deadline);
    let heartbeat_timeout_ms = state.config.heartbeat_timeout_secs * 1000;
    let mut idle_check = tokio::time::interval(Duration::from_secs(
        (state.config.heartbeat_timeout_secs / 3).max(2),
    ));
    idle_check.tick().await; // skip immediate first tick

    let writer_stop_tx = stop_tx.clone();
    let mut writer_task = tokio::spawn(async move {
        let mut ping_interval = tokio::time::interval(Duration::from_secs(25));
        ping_interval.tick().await; // skip immediate first tick
        loop {
            tokio::select! {
                maybe_msg = rx.recv() => {
                    match maybe_msg {
                        Some(msg) => {
                            let is_close = matches!(msg, Message::Close(_));
                            let send_res = tokio::time::timeout(write_timeout, ws_sink.send(msg)).await;
                            if !matches!(send_res, Ok(Ok(()))) || is_close {
                                break;
                            }
                        }
                        None => break,
                    }
                }
                _ = ping_interval.tick() => {
                    let send_res = tokio::time::timeout(
                        write_timeout,
                        ws_sink.send(Message::Ping(Default::default())),
                    )
                    .await;
                    if !matches!(send_res, Ok(Ok(()))) {
                        break;
                    }
                }
            }
        }
        let _ = writer_stop_tx.send(true);
    });

    loop {
        tokio::select! {
            changed = stop_rx.changed() => {
                if changed.is_ok() && *stop_rx.borrow() {
                    break;
                }
                if changed.is_err() {
                    break;
                }
            }
            () = &mut register_deadline, if !session.is_registered() => {
                session.send_json(&json!({
                    "t": "error",
                    "code": "REGISTER_TIMEOUT",
                    "msg": "注册握手超时",
                }));
                session.close_gracefully();
                break;
            }
            _ = idle_check.tick() => {
                if now_unix_ms().saturating_sub(session.last_seen_ms()) > heartbeat_timeout_ms {
                    break;
                }
            }
            maybe_in = ws_stream.next() => {
                match maybe_in {
                    Some(Ok(Message::Text(text))) => {
                        if text.len() > state.config.max_msg_bytes {
                            continue;
                        }
                        state.handle_message(&session, text.as_str());
                    }
                    Some(Ok(Message::Pong(_))) => {
                        session.touch();
                    }
                    Some(Ok(Message::Ping(payload))) => {
                        session.touch();
                        let _ = tx.try_send(Message::Pong(payload));
                    }
                    Some(Ok(Message::Close(_))) | Some(Err(_)) | None => break,
                    _ => {}
                }
            }
        }
    }

    debug!(ip = %client_ip, uid = %session.current_uid(), "ws disconnected");
    state.on_disconnect(&session);
    drop(tx);
    if tokio::time::timeout(Duration::from_millis(250), &mut writer_task)
        .await
        .is_err()
    {
        writer_task.abort();
        let _ = writer_task.await;
    }
    // `_permit` drops here, releasing both global semaphore slot and per-IP counter.
}
