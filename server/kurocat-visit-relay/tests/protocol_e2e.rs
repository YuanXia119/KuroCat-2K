use axum::http::HeaderMap;
use futures_util::{SinkExt, StreamExt};
use kurocat_visit_relay::config::{IpNet, RelayConfig};
use kurocat_visit_relay::persist::{
    bak_path_for, save_snapshot_atomic, IdentityRecord, PersistSnapshot, CURRENT_SNAPSHOT_VERSION,
};
use kurocat_visit_relay::state::RelayState;
use kurocat_visit_relay::{build_router, resolve_client_ip};
use serde_json::{json, Value};
use std::net::SocketAddr;
use std::path::PathBuf;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::Message;

type WsStream = tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<TcpStream>>;

async fn spawn_server(cfg: RelayConfig) -> (SocketAddr, tokio::task::JoinHandle<()>) {
    let state = RelayState::new(cfg);
    let app = build_router(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("local_addr");
    let handle = tokio::spawn(async move {
        let _ = axum::serve(
            listener,
            app.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await;
    });
    (addr, handle)
}

async fn http_get(addr: SocketAddr, path: &str) -> String {
    let mut stream = TcpStream::connect(addr).await.expect("tcp connect");
    let req = format!("GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
    stream.write_all(req.as_bytes()).await.expect("write");
    let mut buf = String::new();
    stream.read_to_string(&mut buf).await.expect("read");
    buf
}

async fn connect_ws(url: &str) -> WsStream {
    let (ws, _) = connect_async(url).await.expect("ws connect");
    ws
}

async fn send_json(ws: &mut WsStream, val: Value) {
    ws.send(Message::Text(val.to_string().into()))
        .await
        .expect("send");
}

async fn recv_json(ws: &mut WsStream) -> Value {
    tokio::time::timeout(Duration::from_secs(3), async {
        while let Some(Ok(msg)) = ws.next().await {
            if let Message::Text(t) = msg {
                return serde_json::from_str::<Value>(t.as_str()).expect("json");
            }
        }
        panic!("ws closed before receiving expected JSON");
    })
    .await
    .expect("recv timed out")
}

fn temp_snapshot_path(tag: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    std::env::temp_dir().join(format!("kurocat_relay_test_{tag}_{nanos}.json"))
}

#[tokio::test]
async fn health_metrics_and_auth_guard() {
    let mut cfg = RelayConfig::default();
    cfg.access_key = Some("secret-kuro-key".to_string());
    let (addr, server) = spawn_server(cfg).await;

    let health = http_get(addr, "/health").await;
    assert!(health.contains("200 OK"), "health: {health}");
    assert!(health.contains("\"service\":\"kurocat-visit-relay\""), "health: {health}");
    assert!(health.contains("\"authRequired\":true"), "health: {health}");
    assert!(health.to_ascii_lowercase().contains("access-control-allow-origin: *"));

    let metrics = http_get(addr, "/metrics").await;
    assert!(metrics.contains("kurocat_relay_online_users 0"));
    assert!(metrics.contains("kurocat_relay_active_sockets 0"));

    // Missing access key -> UNAUTHORIZED
    let mut bad = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    send_json(
        &mut bad,
        json!({ "t": "register", "uid": "KC-7K9M3P2", "nick": "A", "breed": "black" }),
    )
    .await;
    let err = recv_json(&mut bad).await;
    assert_eq!(err["t"], "error");
    assert_eq!(err["code"], "UNAUTHORIZED");

    // Valid key in query
    let mut good_q = connect_ws(&format!("ws://{addr}/ws/visit?key=secret-kuro-key")).await;
    send_json(
        &mut good_q,
        json!({ "t": "register", "uid": "KC-7K9M3P2", "nick": "A", "breed": "black" }),
    )
    .await;
    let reg1 = recv_json(&mut good_q).await;
    assert_eq!(reg1["t"], "registered");
    assert_eq!(reg1["uid"], "KC-7K9M3P2");

    // Valid key in register payload
    let mut good_p = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    send_json(
        &mut good_p,
        json!({
            "t": "register",
            "accessKey": "secret-kuro-key",
            "uid": "KC-8M4N5Q6",
            "nick": "B",
            "breed": "orange-tabby"
        }),
    )
    .await;
    let reg2 = recv_json(&mut good_p).await;
    assert_eq!(reg2["t"], "registered");
    assert_eq!(reg2["uid"], "KC-8M4N5Q6");

    server.abort();
}

#[tokio::test]
async fn knock_relay_plugin_stats_and_leave() {
    let (addr, server) = spawn_server(RelayConfig::default()).await;
    let mut alice = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut bob = connect_ws(&format!("ws://{addr}/ws/visit")).await;

    send_json(
        &mut alice,
        json!({ "t": "register", "uid": "KC-2A3B4C5", "nick": "Alice", "breed": "black", "doorPolicy": "all" }),
    )
    .await;
    let _ = recv_json(&mut alice).await;

    send_json(
        &mut bob,
        json!({ "t": "register", "uid": "KC-6D7E8F9", "nick": "Bob", "breed": "calico", "doorPolicy": "friends", "friendUids": ["KC-2A3B4C5"] }),
    )
    .await;
    let _ = recv_json(&mut bob).await;

    // NTP ping/pong
    send_json(&mut alice, json!({ "t": "ping", "c0": 12345 })).await;
    let pong = recv_json(&mut alice).await;
    assert_eq!(pong["t"], "pong");
    assert_eq!(pong["c0"], 12345);
    assert!(pong["s"].as_u64().unwrap_or(0) > 0);

    // Check friends status
    send_json(&mut bob, json!({ "t": "check_friends", "uids": ["KC-2A3B4C5"] })).await;
    let st = recv_json(&mut bob).await;
    assert_eq!(st["t"], "friends_status");
    assert_eq!(st["friends"]["KC-2A3B4C5"]["online"], true);

    // Alice knocks Bob (allowed because Bob listed Alice in friendUids)
    send_json(
        &mut alice,
        json!({ "t": "knock", "targetUid": "KC-6D7E8F9", "mode": "desk", "appearance": { "collar": "gold" } }),
    )
    .await;
    assert_eq!(recv_json(&mut alice).await["t"], "knock_sent");
    let inc = recv_json(&mut bob).await;
    assert_eq!(inc["t"], "incoming_knock");
    assert_eq!(inc["fromAppearance"]["collar"], "gold");

    // Bob accepts
    send_json(
        &mut bob,
        json!({ "t": "knock_reply", "fromUid": "KC-2A3B4C5", "accept": true, "mode": "desk" }),
    )
    .await;
    let bob_join = recv_json(&mut bob).await;
    let alice_join = recv_json(&mut alice).await;
    assert_eq!(bob_join["t"], "room_joined");
    assert_eq!(bob_join["role"], "host");
    assert_eq!(bob_join["peerAppearance"]["collar"], "gold");
    assert_eq!(alice_join["t"], "room_joined");
    assert_eq!(alice_join["role"], "guest");

    // Relay v_key, v_bubble, v_skin_parts_chunk
    send_json(&mut alice, json!({ "t": "v_key", "z": 2 })).await;
    assert_eq!(recv_json(&mut bob).await["t"], "v_key");

    send_json(&mut alice, json!({ "t": "v_bubble", "text": "hello!" })).await;
    assert_eq!(recv_json(&mut bob).await["text"], "hello!");

    send_json(
        &mut alice,
        json!({ "t": "v_skin_parts_chunk", "txId": "tx1", "skinId": "s1", "i": 0, "n": 1, "d": "abc" }),
    )
    .await;
    assert_eq!(recv_json(&mut bob).await["t"], "v_skin_parts_chunk");

    // Plugin invite accepted updates match_stats.pluginRooms
    send_json(
        &mut bob,
        json!({ "t": "v_plugin_invite_reply", "pluginId": "dual-gomoku", "accept": true }),
    )
    .await;
    assert_eq!(recv_json(&mut alice).await["t"], "v_plugin_invite_reply");

    send_json(&mut alice, json!({ "t": "match_stats" })).await;
    let stats = recv_json(&mut alice).await;
    assert_eq!(stats["t"], "match_stats");
    assert_eq!(stats["pluginRooms"]["dual-gomoku"], 1);

    // Leave notifies peer
    send_json(&mut alice, json!({ "t": "leave" })).await;
    assert_eq!(recv_json(&mut bob).await["t"], "peer_left");

    server.abort();
}

#[tokio::test]
async fn blind_box_match_stranger_guard_and_friend_exchange() {
    let (addr, server) = spawn_server(RelayConfig::default()).await;
    let mut a = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut b = connect_ws(&format!("ws://{addr}/ws/visit")).await;

    send_json(&mut a, json!({ "t": "register", "uid": "KC-3K4M5P6", "nick": "Mochi", "breed": "white" })).await;
    let _ = recv_json(&mut a).await;
    send_json(&mut b, json!({ "t": "register", "uid": "KC-4K5M6P7", "nick": "Latte", "breed": "siamese" })).await;
    let _ = recv_json(&mut b).await;

    send_json(&mut a, json!({ "t": "match_join", "vibe": "piano", "dim": "3d" })).await;
    assert_eq!(recv_json(&mut a).await["t"], "match_waiting");

    send_json(&mut b, json!({ "t": "match_join", "vibe": "any", "dim": "3d" })).await;
    let ja = recv_json(&mut a).await;
    let jb = recv_json(&mut b).await;
    assert_eq!(ja["t"], "room_joined");
    assert_eq!(ja["anonymous"], true);
    assert_eq!(ja["freeChatUnlocked"], false);
    assert_eq!(ja["suggestedVibe"], "piano");
    assert_eq!(jb["t"], "room_joined");

    // Stranger free text blocked, preset rewritten to canonical server text
    send_json(&mut a, json!({ "t": "v_bubble", "text": "free text" })).await;
    assert_eq!(recv_json(&mut a).await["code"], "STRANGER_CHAT_LOCKED");
    send_json(&mut a, json!({ "t": "v_bubble", "presetId": "hi", "text": "tampered!" })).await;
    let preset_msg = recv_json(&mut b).await;
    assert_eq!(preset_msg["presetId"], "hi");
    assert_eq!(preset_msg["text"], "👋 哈喽！来一起陪坐摸鱼~");

    // Friend exchange unlocks free chat and reveals real UIDs
    send_json(&mut a, json!({ "t": "friend_req" })).await;
    assert_eq!(recv_json(&mut a).await["t"], "friend_req_sent");
    assert_eq!(recv_json(&mut b).await["t"], "friend_req_received");
    send_json(&mut b, json!({ "t": "friend_reply", "accept": true })).await;
    let ex_b = recv_json(&mut b).await;
    let ex_a = recv_json(&mut a).await;
    assert_eq!(ex_b["t"], "friend_exchanged");
    assert_eq!(ex_b["peerUid"], "KC-3K4M5P6");
    assert_eq!(ex_a["peerUid"], "KC-4K5M6P7");

    send_json(&mut a, json!({ "t": "v_bubble", "text": "now unlocked!" })).await;
    assert_eq!(recv_json(&mut b).await["text"], "now unlocked!");

    server.abort();
}

#[tokio::test]
async fn persistence_uid_ownership_and_offline_friend_req() {
    let snap_path = temp_snapshot_path("persist");
    let mut cfg1 = RelayConfig::default();
    cfg1.persist_path = Some(snap_path.clone());
    let state1 = RelayState::new(cfg1);
    let app1 = build_router(state1.clone());
    let listener1 = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr1 = listener1.local_addr().unwrap();
    let srv1 = tokio::spawn(async move {
        let _ = axum::serve(
            listener1,
            app1.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await;
    });

    let alice_tok = "0123456789abcdef0123456789abcdef";
    let mut alice = connect_ws(&format!("ws://{addr1}/ws/visit")).await;
    send_json(
        &mut alice,
        json!({ "t": "register", "uid": "KC-9A8B7C6", "token": alice_tok, "nick": "Alice", "breed": "black" }),
    )
    .await;
    let r = recv_json(&mut alice).await;
    assert_eq!(r["uid"], "KC-9A8B7C6");
    assert_eq!(r["assigned"], false);

    // Offline friend request to Bob
    send_json(
        &mut alice,
        json!({ "t": "uid_friend_req", "targetUid": "KC-5D4E3F2", "note": "play!" }),
    )
    .await;
    let sent = recv_json(&mut alice).await;
    assert_eq!(sent["t"], "uid_friend_sent");
    assert_eq!(sent["targetOnline"], false);

    // Flush snapshot and simulate restart
    let flushed = state1.flush_snapshot_async().await.unwrap();
    assert!(flushed);
    srv1.abort();

    let mut cfg2 = RelayConfig::default();
    cfg2.persist_path = Some(snap_path.clone());
    let (addr2, srv2) = spawn_server(cfg2).await;

    // Imposter with wrong token gets reassigned a different UID
    let mut imposter = connect_ws(&format!("ws://{addr2}/ws/visit")).await;
    send_json(
        &mut imposter,
        json!({ "t": "register", "uid": "KC-9A8B7C6", "token": "ffffffffffffffffffffffffffffffff", "nick": "Imp", "breed": "black" }),
    )
    .await;
    let imp_reg = recv_json(&mut imposter).await;
    assert_eq!(imp_reg["t"], "registered");
    assert_eq!(imp_reg["assigned"], true);
    assert_ne!(imp_reg["uid"], "KC-9A8B7C6");

    // Bob comes online and receives the persisted offline friend request
    let mut bob = connect_ws(&format!("ws://{addr2}/ws/visit")).await;
    send_json(
        &mut bob,
        json!({ "t": "register", "uid": "KC-5D4E3F2", "nick": "Bob", "breed": "tabby" }),
    )
    .await;
    let _ = recv_json(&mut bob).await; // registered
    let pend = recv_json(&mut bob).await;
    assert_eq!(pend["t"], "uid_friend_pending");
    assert_eq!(pend["requests"][0]["fromUid"], "KC-9A8B7C6");
    assert_eq!(pend["requests"][0]["note"], "play!");

    srv2.abort();
    let _ = std::fs::remove_file(&snap_path);
    let _ = std::fs::remove_file(bak_path_for(&snap_path));
}

#[tokio::test]
async fn knock_cancel_and_redirect_admin() {
    let mut cfg = RelayConfig::default();
    cfg.admin_token = Some("adm-secret".to_string());
    let state = RelayState::new(cfg);
    let app = build_router(state.clone());
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        let _ = axum::serve(
            listener,
            app.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await;
    });

    let mut a = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut b = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    send_json(&mut a, json!({ "t": "register", "uid": "KC-2Q3W4E5", "nick": "A", "breed": "black", "doorPolicy": "all" })).await;
    let _ = recv_json(&mut a).await;
    send_json(&mut b, json!({ "t": "register", "uid": "KC-6R7T8Y9", "nick": "B", "breed": "black", "doorPolicy": "all" })).await;
    let _ = recv_json(&mut b).await;

    send_json(&mut a, json!({ "t": "knock", "targetUid": "KC-6R7T8Y9", "mode": "desk" })).await;
    let _ = recv_json(&mut a).await;
    let _ = recv_json(&mut b).await;
    send_json(&mut a, json!({ "t": "knock_cancel", "targetUid": "KC-6R7T8Y9" })).await;
    assert_eq!(recv_json(&mut b).await["t"], "knock_cancelled");

    // Redirect new connection
    state.set_redirect_url(Some("wss://edge.example.com/ws/visit".to_string()), false);
    let mut c = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    send_json(&mut c, json!({ "t": "register", "uid": "KC-4U5H6P7", "nick": "C", "breed": "black" })).await;
    let redir = recv_json(&mut c).await;
    assert_eq!(redir["t"], "redirect");
    assert_eq!(redir["url"], "wss://edge.example.com/ws/visit");

    server.abort();
}

#[tokio::test]
async fn friend_request_authorization_blocks_forged_and_duplicate_replies() {
    let (addr, server) = spawn_server(RelayConfig::default()).await;
    let mut a = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut b = connect_ws(&format!("ws://{addr}/ws/visit")).await;

    send_json(&mut a, json!({ "t": "register", "uid": "KC-2A2B2C2", "nick": "A", "breed": "black", "doorPolicy": "friends" })).await;
    let _ = recv_json(&mut a).await;
    send_json(&mut b, json!({ "t": "register", "uid": "KC-3D3E3F3", "nick": "B", "breed": "white", "doorPolicy": "friends" })).await;
    let _ = recv_json(&mut b).await;

    // 1) Forged uid_friend_reply without any pending request MUST be rejected
    send_json(&mut b, json!({ "t": "uid_friend_reply", "reqId": "fr-fake000000", "fromUid": "KC-2A2B2C2", "accept": true })).await;
    assert_eq!(recv_json(&mut b).await["t"], "uid_friend_req_removed");
    assert_eq!(recv_json(&mut b).await["code"], "FRIEND_REQ_NOT_FOUND");

    // Verify they are NOT friends
    send_json(&mut b, json!({ "t": "knock", "targetUid": "KC-2A2B2C2", "mode": "desk" })).await;
    assert_eq!(recv_json(&mut b).await["code"], "FRIENDS_ONLY");

    // 2) Real request -> mismatched reqId / fromUid must fail without consuming request
    send_json(&mut a, json!({ "t": "uid_friend_req", "targetUid": "KC-3D3E3F3", "note": "hi" })).await;
    assert_eq!(recv_json(&mut a).await["t"], "uid_friend_sent");
    let incoming = recv_json(&mut b).await;
    let real_req_id = incoming["request"]["reqId"].as_str().unwrap().to_string();

    send_json(&mut b, json!({ "t": "uid_friend_reply", "reqId": "fr-wrongid000", "fromUid": "KC-2A2B2C2", "accept": true })).await;
    assert_eq!(recv_json(&mut b).await["t"], "uid_friend_req_removed");
    assert_eq!(recv_json(&mut b).await["code"], "FRIEND_REQ_NOT_FOUND");

    send_json(&mut b, json!({ "t": "uid_friend_reply", "reqId": real_req_id, "fromUid": "KC-9Z9Y9X9", "accept": true })).await;
    assert_eq!(recv_json(&mut b).await["t"], "uid_friend_req_removed");
    assert_eq!(recv_json(&mut b).await["code"], "FRIEND_REQ_NOT_FOUND");

    // 3) Matching reqId + fromUid succeeds ONCE
    send_json(&mut b, json!({ "t": "uid_friend_reply", "reqId": real_req_id, "fromUid": "KC-2A2B2C2", "accept": true })).await;
    assert_eq!(recv_json(&mut b).await["t"], "uid_friend_req_removed");
    assert_eq!(recv_json(&mut b).await["t"], "uid_friend_accepted");
    assert_eq!(recv_json(&mut a).await["t"], "uid_friend_accepted");

    // 4) Duplicate replay is rejected
    send_json(&mut b, json!({ "t": "uid_friend_reply", "reqId": real_req_id, "fromUid": "KC-2A2B2C2", "accept": true })).await;
    assert_eq!(recv_json(&mut b).await["t"], "uid_friend_req_removed");
    assert_eq!(recv_json(&mut b).await["code"], "FRIEND_REQ_NOT_FOUND");

    // 5) In-room anonymous friend_reply self-approval & duplicate protection
    let mut c = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut d = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    send_json(&mut c, json!({ "t": "register", "uid": "KC-4G4H4J4", "nick": "C", "breed": "black" })).await;
    let _ = recv_json(&mut c).await;
    send_json(&mut d, json!({ "t": "register", "uid": "KC-5K5M5N5", "nick": "D", "breed": "white" })).await;
    let _ = recv_json(&mut d).await;
    send_json(&mut c, json!({ "t": "match_join", "vibe": "any" })).await;
    assert_eq!(recv_json(&mut c).await["t"], "match_waiting");
    send_json(&mut d, json!({ "t": "match_join", "vibe": "any" })).await;
    assert_eq!(recv_json(&mut c).await["t"], "room_joined");
    assert_eq!(recv_json(&mut d).await["t"], "room_joined");

    // C sends request, then attempts to self-approve (must be ignored)
    send_json(&mut c, json!({ "t": "friend_req" })).await;
    assert_eq!(recv_json(&mut c).await["t"], "friend_req_sent");
    assert_eq!(recv_json(&mut d).await["t"], "friend_req_received");
    send_json(&mut c, json!({ "t": "friend_reply", "accept": true })).await;
    send_json(&mut c, json!({ "t": "v_bubble", "text": "still locked" })).await;
    assert_eq!(recv_json(&mut c).await["code"], "STRANGER_CHAT_LOCKED");

    // D accepts once, replay does nothing
    send_json(&mut d, json!({ "t": "friend_reply", "accept": true })).await;
    assert_eq!(recv_json(&mut d).await["t"], "friend_exchanged");
    assert_eq!(recv_json(&mut c).await["t"], "friend_exchanged");

    server.abort();
}

#[tokio::test]
async fn blind_box_stranger_chat_canonicalizes_presets_and_blocks_side_channels() {
    let (addr, server) = spawn_server(RelayConfig::default()).await;
    let mut a = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut b = connect_ws(&format!("ws://{addr}/ws/visit")).await;

    send_json(&mut a, json!({ "t": "register", "uid": "KC-6P6Q6R6", "nick": "A", "breed": "black" })).await;
    let _ = recv_json(&mut a).await;
    send_json(&mut b, json!({ "t": "register", "uid": "KC-7S7T7U7", "nick": "B", "breed": "white" })).await;
    let _ = recv_json(&mut b).await;

    send_json(&mut a, json!({ "t": "match_join", "vibe": "any", "appearance": { "collar": "blue", "nameTag": { "visible": true, "name": "vx123456" } } })).await;
    assert_eq!(recv_json(&mut a).await["t"], "match_waiting");
    send_json(&mut b, json!({ "t": "match_join", "vibe": "any" })).await;
    let _ja = recv_json(&mut a).await;
    let jb = recv_json(&mut b).await;
    assert!(jb["peerAppearance"]["nameTag"].get("name").is_none());

    // Tampered preset text -> rewritten to canonical text
    send_json(&mut a, json!({ "t": "v_bubble", "presetId": "coffee", "text": "wx999888" })).await;
    let bub = recv_json(&mut b).await;
    assert_eq!(bub["text"], "☕ 休息一下喝口水吧~");

    // p_bubble, v_note, v_host_bubble blocked
    for ty in ["p_bubble", "v_note", "v_host_bubble"] {
        send_json(&mut a, json!({ "t": ty, "text": "hi" })).await;
        assert_eq!(recv_json(&mut a).await["code"], "STRANGER_CHAT_LOCKED");
    }

    // Forged v_bubble_moderated dropped silently
    send_json(&mut a, json!({ "t": "v_bubble_moderated", "text": "spoof" })).await;
    // p_score_chunk dropped silently
    send_json(&mut a, json!({ "t": "p_score_chunk", "txId": "1", "d": "abc" })).await;

    // p_invite strips pieceTitle and forces isCustom=false
    send_json(&mut a, json!({ "t": "p_invite", "pieceKey": "canon-d", "pieceTitle": "add wx123456", "isCustom": true })).await;
    let inv = recv_json(&mut b).await;
    assert_eq!(inv["t"], "p_invite");
    assert!(inv.get("pieceTitle").is_none());
    assert_eq!(inv["isCustom"], false);

    // v_skin strips nameTag.name
    send_json(&mut a, json!({ "t": "v_skin", "appearance": { "collar": "red", "nameTag": { "visible": true, "name": "qq777888" } } })).await;
    let sk = recv_json(&mut b).await;
    assert_eq!(sk["t"], "v_skin");
    assert_eq!(sk["appearance"]["collar"], "red");
    assert!(sk["appearance"]["nameTag"].get("name").is_none());

    // v_plugin_invite blocks empty skillCode and free text meta
    send_json(&mut a, json!({ "t": "v_plugin_invite", "pluginId": "dev-game", "skillCode": "" })).await;
    assert_eq!(recv_json(&mut a).await["code"], "DEV_PLUGIN_FRIENDS_ONLY");

    send_json(&mut a, json!({ "t": "v_plugin_invite", "pluginId": "gomoku", "skillCode": "gomoku", "meta": { "text": "加微信" } })).await;
    assert_eq!(recv_json(&mut a).await["code"], "PLUGIN_STRANGER_TEXT_BLOCKED");

    // v_plugin_msg blocks free text payload
    send_json(&mut a, json!({ "t": "v_plugin_msg", "pluginId": "gomoku", "payload": { "msg": "123456" } })).await;
    assert_eq!(recv_json(&mut a).await["code"], "PLUGIN_STRANGER_TEXT_BLOCKED");

    server.abort();
}

#[tokio::test]
async fn concurrent_room_creation_and_vanity_rename_guard() {
    let state = RelayState::new(RelayConfig::default());
    let app = build_router(state.clone());
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        let _ = axum::serve(
            listener,
            app.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await;
    });

    let mut host = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut g1 = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut g2 = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut offline_peer_seen = connect_ws(&format!("ws://{addr}/ws/visit")).await;

    send_json(&mut host, json!({ "t": "register", "uid": "KC-2V2W2X2", "nick": "Host", "breed": "black", "doorPolicy": "all" })).await;
    let _ = recv_json(&mut host).await;
    send_json(&mut g1, json!({ "t": "register", "uid": "KC-3V3W3X3", "nick": "G1", "breed": "black", "doorPolicy": "all" })).await;
    let _ = recv_json(&mut g1).await;
    send_json(&mut g2, json!({ "t": "register", "uid": "KC-4V4W4X4", "nick": "G2", "breed": "black", "doorPolicy": "all" })).await;
    let _ = recv_json(&mut g2).await;

    // Two knocks target host sequentially; second replaces knock from g2, first reply wins atomically.
    send_json(&mut g1, json!({ "t": "knock", "targetUid": "KC-2V2W2X2", "mode": "desk" })).await;
    assert_eq!(recv_json(&mut g1).await["t"], "knock_sent");
    assert_eq!(recv_json(&mut host).await["t"], "incoming_knock");

    send_json(&mut g2, json!({ "t": "knock", "targetUid": "KC-2V2W2X2", "mode": "desk" })).await;
    assert_eq!(recv_json(&mut g2).await["t"], "knock_sent");
    assert_eq!(recv_json(&mut host).await["t"], "incoming_knock");

    // Host sends accept for both G1 and G2 back-to-back; only 1 room may be created.
    send_json(&mut host, json!({ "t": "knock_reply", "fromUid": "KC-3V3W3X3", "accept": true, "mode": "desk" })).await;
    send_json(&mut host, json!({ "t": "knock_reply", "fromUid": "KC-4V4W4X4", "accept": true, "mode": "desk" })).await;
    let r1 = recv_json(&mut host).await;
    let r2 = recv_json(&mut host).await;
    assert!(r1["t"] == "room_joined" || r2["t"] == "room_joined");
    assert!(r1["t"] == "error" || r2["t"] == "error");
    assert_eq!(state.health().rooms, 1);

    // Assigning vanity UID while in active room MUST be refused
    assert!(state.assign_vanity_uid("KC-2V2W2X2", "kurohost").is_err());

    // Leave room -> rooms drops to 0
    assert_eq!(recv_json(&mut g1).await["t"], "room_joined");
    send_json(&mut host, json!({ "t": "leave" })).await;
    assert_eq!(recv_json(&mut g1).await["t"], "peer_left");
    assert_eq!(state.health().rooms, 0);

    // Send offline friend request from host to KC-8Z8Y8W8 before renaming
    send_json(&mut host, json!({ "t": "uid_friend_req", "targetUid": "KC-8Z8Y8W8", "note": "after-rename" })).await;
    assert_eq!(recv_json(&mut host).await["t"], "uid_friend_sent");

    // Now idle -> vanity rename succeeds and rewrites pending friend request fromUid
    assert_eq!(state.assign_vanity_uid("KC-2V2W2X2", "kurohost").unwrap(), "kurohost");
    let renamed = recv_json(&mut host).await;
    assert_eq!(renamed["t"], "uid_renamed");
    assert_eq!(renamed["uid"], "kurohost");

    send_json(&mut offline_peer_seen, json!({ "t": "register", "uid": "KC-8Z8Y8W8", "nick": "Peer", "breed": "white" })).await;
    assert_eq!(recv_json(&mut offline_peer_seen).await["t"], "registered");
    let pend = recv_json(&mut offline_peer_seen).await;
    assert_eq!(pend["t"], "uid_friend_pending");
    assert_eq!(pend["requests"][0]["fromUid"], "kurohost");

    server.abort();
}

#[tokio::test]
async fn unregistered_semaphore_limit_register_timeout_and_trusted_proxy_xff() {
    // 1) Trusted proxy X-Forwarded-For parsing
    let mut cfg_ip = RelayConfig::default();
    cfg_ip.trusted_proxies = vec![
        IpNet::parse("127.0.0.0/8").unwrap(),
        IpNet::parse("198.51.100.10").unwrap(),
    ];
    let mut headers = HeaderMap::new();
    headers.insert(
        "x-forwarded-for",
        "9.9.9.9, 203.0.113.42, 198.51.100.10".parse().unwrap(),
    );
    // Trusted peer skips edge proxy `198.51.100.10` from right and returns real client `203.0.113.42`
    assert_eq!(
        resolve_client_ip("127.0.0.1:4000".parse().unwrap(), &headers, &cfg_ip),
        "203.0.113.42".parse::<std::net::IpAddr>().unwrap()
    );
    // Untrusted peer spoofing X-Forwarded-For is ignored
    assert_eq!(
        resolve_client_ip("192.0.2.55:4000".parse().unwrap(), &headers, &cfg_ip),
        "192.0.2.55".parse::<std::net::IpAddr>().unwrap()
    );

    // 2) Global Semaphore covers unregistered sockets + register timeout releases permit
    let mut cfg = RelayConfig::default();
    cfg.max_connections = 2;
    cfg.max_conn_per_ip = 5;
    cfg.register_timeout_secs = 2;
    let (addr, server) = spawn_server(cfg).await;

    let mut raw1 = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    let mut raw2 = connect_ws(&format!("ws://{addr}/ws/visit")).await;

    // Wait briefly for both upgrades to register socket permits
    tokio::time::sleep(Duration::from_millis(80)).await;
    let metrics = http_get(addr, "/metrics").await;
    assert!(metrics.contains("kurocat_relay_active_sockets 2"), "metrics: {metrics}");

    // 3rd connection rejected with HTTP 429 even though 0 clients registered!
    let third = connect_async(&format!("ws://{addr}/ws/visit")).await;
    assert!(third.is_err(), "3rd connection must be rejected when max_connections=2");

    // Both unregistered sockets hit register_timeout_secs and receive REGISTER_TIMEOUT
    let e1 = recv_json(&mut raw1).await;
    let e2 = recv_json(&mut raw2).await;
    assert_eq!(e1["code"], "REGISTER_TIMEOUT");
    assert_eq!(e2["code"], "REGISTER_TIMEOUT");

    tokio::time::sleep(Duration::from_millis(250)).await;
    let metrics_after = http_get(addr, "/metrics").await;
    assert!(metrics_after.contains("kurocat_relay_active_sockets 0"), "metrics: {metrics_after}");

    // Permit freed -> new client connects and registers cleanly
    let mut ok_ws = connect_ws(&format!("ws://{addr}/ws/visit")).await;
    send_json(&mut ok_ws, json!({ "t": "register", "uid": "KC-2P3Q4R5", "nick": "Ok", "breed": "black" })).await;
    assert_eq!(recv_json(&mut ok_ws).await["t"], "registered");

    server.abort();
}

#[tokio::test]
async fn snapshot_bak_recovery_and_corrupt_protection() {
    let snap_path = temp_snapshot_path("bak_protect");
    let mut v1 = PersistSnapshot {
        version: CURRENT_SNAPSHOT_VERSION,
        ..Default::default()
    };
    v1.identities.insert(
        "KC-2A3B4C5".to_string(),
        IdentityRecord {
            uid: "KC-2A3B4C5".to_string(),
            token: "11111111111111111111111111111111".to_string(),
            nick: "SnapV1".to_string(),
            breed: "black".to_string(),
            updated_at: 1,
        },
    );
    save_snapshot_atomic(&snap_path, &v1).unwrap();

    let mut v2 = v1.clone();
    v2.identities.get_mut("KC-2A3B4C5").unwrap().nick = "SnapV2".to_string();
    save_snapshot_atomic(&snap_path, &v2).unwrap();

    // Remove main snapshot -> RelayState::try_new recovers from `.bak`
    std::fs::remove_file(&snap_path).unwrap();
    let mut cfg = RelayConfig::default();
    cfg.persist_path = Some(snap_path.clone());
    let recovered_state = RelayState::try_new(cfg.clone()).unwrap();
    assert!(recovered_state.health().ok);
    assert!(snap_path.exists());

    // Remove `.bak` and corrupt main -> try_new refuses to start empty and preserves file
    let bak = bak_path_for(&snap_path);
    let _ = std::fs::remove_file(&bak);
    std::fs::write(&snap_path, "{corrupt-snapshot").unwrap();
    assert!(RelayState::try_new(cfg).is_err());
    assert_eq!(std::fs::read_to_string(&snap_path).unwrap(), "{corrupt-snapshot");

    let _ = std::fs::remove_file(&snap_path);
}
