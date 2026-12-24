use crate::config::RelayConfig;
use crate::moderation::Moderator;
use crate::persist::{
    load_snapshot_checked, save_snapshot_atomic, verify_persist_dir_writable, IdentityRecord,
    PendingFriendRequest, PersistSnapshot, CURRENT_SNAPSHOT_VERSION,
};
use crate::protocol::{
    clamp_str, generate_anon_uid, generate_req_id, generate_room_id, generate_token, generate_uid,
    is_safe_stranger_token, is_valid_token, is_valid_uid, normalize_door_policy, normalize_uid,
    normalize_vibe, now_unix_ms, sanitize_anonymous_appearance, stranger_payload_contains_free_text,
    stranger_preset_text,
};
use axum::extract::ws::{Message, Utf8Bytes};
use dashmap::DashMap;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::net::IpAddr;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicU8, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, RwLock};
use std::time::{Duration, Instant};
use subtle::ConstantTimeEq;
use tokio::sync::{mpsc, Notify, OwnedSemaphorePermit, Semaphore};
use tracing::{info, warn};

const KNOCK_TTL_MS: u64 = 90_000;
const FRIEND_REQ_TTL_MS: u64 = 30 * 24 * 60 * 60 * 1000;
const MAX_FRIEND_UIDS: usize = 200;
const MAX_PENDING_REQS_PER_USER: usize = 50;
const MATCH_COOLDOWN_MS: u64 = 900;

const ACTIVITY_IDLE: u8 = 0;
const ACTIVITY_MATCHING: u8 = 1;
const ACTIVITY_IN_ROOM: u8 = 2;
const ACTIVITY_CLOSING: u8 = 3;

pub fn constant_time_eq(a: &str, b: &str) -> bool {
    a.as_bytes().ct_eq(b.as_bytes()).into()
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum SessionActivity {
    Idle,
    Matching,
    InRoom(String),
    Closing,
}

impl SessionActivity {
    fn tag(&self) -> u8 {
        match self {
            Self::Idle => ACTIVITY_IDLE,
            Self::Matching => ACTIVITY_MATCHING,
            Self::InRoom(_) => ACTIVITY_IN_ROOM,
            Self::Closing => ACTIVITY_CLOSING,
        }
    }

    fn room_id(&self) -> Option<&str> {
        match self {
            Self::InRoom(rid) => Some(rid.as_str()),
            _ => None,
        }
    }
}

struct SessionMut {
    uid: String,
    nick: String,
    breed: String,
    door_policy: String,
    friend_uids: HashSet<String>,
    activity: SessionActivity,
    tokens: f64,
    last_refill: Instant,
    last_skin_ms: u64,
    last_match_join_ms: u64,
    last_appearance: Option<Value>,
}

impl SessionMut {
    fn set_activity(&mut self, tag: &AtomicU8, next: SessionActivity) {
        tag.store(next.tag(), Ordering::Release);
        self.activity = next;
    }
}

pub struct ClientSession {
    pub session_id: u64,
    pub ip: IpAddr,
    pub tx: mpsc::Sender<Message>,
    pub authed: AtomicBool,
    pub registered: AtomicBool,
    activity_tag: AtomicU8,
    last_seen_ms: AtomicU64,
    inner: Mutex<SessionMut>,
}

impl ClientSession {
    pub fn new(
        session_id: u64,
        ip: IpAddr,
        tx: mpsc::Sender<Message>,
        pre_authed: bool,
        burst: f64,
    ) -> Self {
        Self {
            session_id,
            ip,
            tx,
            authed: AtomicBool::new(pre_authed),
            registered: AtomicBool::new(false),
            activity_tag: AtomicU8::new(ACTIVITY_IDLE),
            last_seen_ms: AtomicU64::new(now_unix_ms()),
            inner: Mutex::new(SessionMut {
                uid: String::new(),
                nick: "小黑猫".to_string(),
                breed: "black".to_string(),
                door_policy: "friends".to_string(),
                friend_uids: HashSet::new(),
                activity: SessionActivity::Idle,
                tokens: burst,
                last_refill: Instant::now(),
                last_skin_ms: 0,
                last_match_join_ms: 0,
                last_appearance: None,
            }),
        }
    }

    pub fn is_registered(&self) -> bool {
        self.registered.load(Ordering::Acquire)
    }

    pub fn activity_tag(&self) -> u8 {
        self.activity_tag.load(Ordering::Acquire)
    }

    pub fn current_uid(&self) -> String {
        self.inner.lock().unwrap_or_else(|e| e.into_inner()).uid.clone()
    }

    pub fn last_seen_ms(&self) -> u64 {
        self.last_seen_ms.load(Ordering::Acquire)
    }

    pub fn touch(&self) {
        self.last_seen_ms.store(now_unix_ms(), Ordering::Release);
    }

    pub fn send_json(&self, val: &Value) -> bool {
        let Ok(s) = serde_json::to_string(val) else {
            return false;
        };
        self.tx.try_send(Message::Text(Utf8Bytes::from(s))).is_ok()
    }

    pub fn send_raw_text(&self, s: String) -> bool {
        self.tx.try_send(Message::Text(Utf8Bytes::from(s))).is_ok()
    }

    pub fn close_gracefully(&self) {
        let _ = self.tx.try_send(Message::Close(None));
    }

    fn consume_rate_token(&self, per_sec: f64, burst: f64) -> bool {
        let mut g = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let now = Instant::now();
        let elapsed = now.duration_since(g.last_refill).as_secs_f64();
        g.last_refill = now;
        g.tokens = (g.tokens + elapsed * per_sec).min(burst);
        if g.tokens >= 1.0 {
            g.tokens -= 1.0;
            true
        } else {
            false
        }
    }
}

/// Locks two distinct sessions in ascending `session_id` order to eliminate deadlocks.
fn lock_session_pair<'a>(
    a: &'a ClientSession,
    b: &'a ClientSession,
) -> Option<(MutexGuard<'a, SessionMut>, MutexGuard<'a, SessionMut>)> {
    if a.session_id == b.session_id {
        return None;
    }
    if a.session_id < b.session_id {
        let ga = a.inner.lock().unwrap_or_else(|e| e.into_inner());
        let gb = b.inner.lock().unwrap_or_else(|e| e.into_inner());
        Some((ga, gb))
    } else {
        let gb = b.inner.lock().unwrap_or_else(|e| e.into_inner());
        let ga = a.inner.lock().unwrap_or_else(|e| e.into_inner());
        Some((ga, gb))
    }
}

/// RAII permit covering handshake, unregistered, and registered phases of a WebSocket connection.
pub struct ConnectionPermit {
    _sem_permit: OwnedSemaphorePermit,
    state: Arc<RelayState>,
    ip: IpAddr,
}

impl Drop for ConnectionPermit {
    fn drop(&mut self) {
        self.state.active_sockets.fetch_sub(1, Ordering::AcqRel);
        self.state.release_ip_conn(self.ip);
    }
}

#[derive(Debug, Clone)]
pub struct RoomState {
    pub room_id: String,
    pub host_uid: String,
    pub guest_uid: String,
    pub host_anon_uid: String,
    pub guest_anon_uid: String,
    pub mode: String,
    pub matched: bool,
    pub anonymous: bool,
    pub free_chat_unlocked: bool,
    pub match_vibe: String,
    pub active_plugin_id: Option<String>,
    pub friend_req_sender: Option<String>,
    pub friend_req_used: bool,
}

impl RoomState {
    fn contains(&self, uid: &str) -> bool {
        self.host_uid == uid || self.guest_uid == uid
    }

    fn peer_uid(&self, self_uid: &str) -> &str {
        if self.host_uid == self_uid {
            &self.guest_uid
        } else {
            &self.host_uid
        }
    }

    fn visible_peer_uid(&self, self_uid: &str) -> &str {
        if !self.anonymous {
            return self.peer_uid(self_uid);
        }
        if self.host_uid == self_uid {
            &self.guest_anon_uid
        } else {
            &self.host_anon_uid
        }
    }
}

#[derive(Debug, Clone)]
struct KnockState {
    target_uid: String,
    mode: String,
    appearance: Option<Value>,
    created_at_ms: u64,
}

#[derive(Debug, Clone)]
struct MatchTicket {
    uid: String,
    vibe: String,
    dim: Option<String>,
    appearance: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthPayload {
    pub ok: bool,
    pub service: &'static str,
    pub node_id: String,
    pub region: String,
    pub version: &'static str,
    pub online: usize,
    pub rooms: usize,
    pub waiting: usize,
    pub server_ms: u64,
    pub auth_required: bool,
}

pub struct RelayState {
    pub config: Arc<RelayConfig>,
    moderator: Moderator,
    runtime_redirect_url: RwLock<Option<String>>,
    conn_semaphore: Arc<Semaphore>,
    active_sockets: AtomicUsize,
    clients: DashMap<String, Arc<ClientSession>>,
    ip_counts: DashMap<IpAddr, AtomicUsize>,
    rooms: DashMap<String, RoomState>,
    knocks: DashMap<String, KnockState>,
    match_queue: RwLock<Vec<MatchTicket>>,
    identities: DashMap<String, IdentityRecord>,
    friendships: DashMap<String, HashSet<String>>,
    pending_friend_reqs: DashMap<String, Vec<PendingFriendRequest>>,
    next_session_id: AtomicU64,
    pub connections_total: AtomicU64,
    pub messages_relayed: AtomicU64,
    started_at: Instant,
    persist_dirty_gen: AtomicU64,
    persist_flushed_gen: AtomicU64,
    persist_write_lock: tokio::sync::Mutex<()>,
    persist_notify: Notify,
}

impl RelayState {
    pub fn try_new(config: RelayConfig) -> Result<Arc<Self>, String> {
        let moderator = Moderator::from_file(config.moderation_words_file.as_deref());
        let snap = if let Some(path) = config.persist_path.as_deref() {
            verify_persist_dir_writable(path)?;
            load_snapshot_checked(path)?
        } else {
            PersistSnapshot {
                version: CURRENT_SNAPSHOT_VERSION,
                ..Default::default()
            }
        };

        let identities = DashMap::new();
        for (uid, rec) in snap.identities {
            identities.insert(uid, rec);
        }
        let friendships = DashMap::new();
        for (uid, list) in snap.friendships {
            friendships.insert(uid, list.into_iter().collect());
        }
        let pending_friend_reqs = DashMap::new();
        for (uid, list) in snap.pending_friend_reqs {
            if !list.is_empty() {
                pending_friend_reqs.insert(uid, list);
            }
        }

        let initial_redirect = config.redirect_url.clone();
        let max_conns = config.max_connections.max(2);

        Ok(Arc::new(Self {
            config: Arc::new(config),
            moderator,
            runtime_redirect_url: RwLock::new(initial_redirect),
            conn_semaphore: Arc::new(Semaphore::new(max_conns)),
            active_sockets: AtomicUsize::new(0),
            clients: DashMap::new(),
            ip_counts: DashMap::new(),
            rooms: DashMap::new(),
            knocks: DashMap::new(),
            match_queue: RwLock::new(Vec::new()),
            identities,
            friendships,
            pending_friend_reqs,
            next_session_id: AtomicU64::new(1),
            connections_total: AtomicU64::new(0),
            messages_relayed: AtomicU64::new(0),
            started_at: Instant::now(),
            persist_dirty_gen: AtomicU64::new(0),
            persist_flushed_gen: AtomicU64::new(0),
            persist_write_lock: tokio::sync::Mutex::new(()),
            persist_notify: Notify::new(),
        }))
    }

    pub fn new(config: RelayConfig) -> Arc<Self> {
        Self::try_new(config).expect("failed to initialize RelayState")
    }

    pub fn spawn_background_tasks(self: &Arc<Self>) {
        // Asynchronous non-blocking persistence flusher with generation tracking & backoff retry
        if self.config.persist_path.is_some() {
            let st = Arc::clone(self);
            tokio::spawn(async move {
                let interval_dur = Duration::from_secs(st.config.persist_flush_secs);
                let mut retry_backoff_ms = 0u64;
                loop {
                    if retry_backoff_ms > 0 {
                        tokio::time::sleep(Duration::from_millis(retry_backoff_ms)).await;
                    } else {
                        tokio::select! {
                            _ = st.persist_notify.notified() => {
                                tokio::time::sleep(Duration::from_millis(600)).await;
                            }
                            _ = tokio::time::sleep(interval_dur) => {}
                        }
                    }
                    match st.flush_snapshot_async().await {
                        Ok(_) => {
                            retry_backoff_ms = 0;
                        }
                        Err(_) => {
                            retry_backoff_ms = if retry_backoff_ms == 0 {
                                1_000
                            } else {
                                (retry_backoff_ms * 2).min(30_000)
                            };
                        }
                    }
                }
            });
        }

        // Periodic knock expiry + registered zombie check (unregistered timeouts handled per-socket)
        let st_gc = Arc::clone(self);
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_secs(20));
            loop {
                interval.tick().await;
                let now = now_unix_ms();
                let expired: Vec<String> = st_gc
                    .knocks
                    .iter()
                    .filter(|e| now.saturating_sub(e.created_at_ms) > KNOCK_TTL_MS)
                    .map(|e| e.key().clone())
                    .collect();
                for k in expired {
                    st_gc.knocks.remove(&k);
                }

                let timeout_ms = st_gc.config.heartbeat_timeout_secs * 1000;
                let stale_sessions: Vec<Arc<ClientSession>> = st_gc
                    .clients
                    .iter()
                    .filter(|e| now.saturating_sub(e.value().last_seen_ms()) > timeout_ms)
                    .map(|e| Arc::clone(e.value()))
                    .collect();
                for sess in stale_sessions {
                    sess.close_gracefully();
                }
            }
        });
    }

    fn collect_snapshot(&self) -> PersistSnapshot {
        let mut identities = HashMap::new();
        for entry in self.identities.iter() {
            identities.insert(entry.key().clone(), entry.value().clone());
        }
        let mut friendships = HashMap::new();
        for entry in self.friendships.iter() {
            if !entry.value().is_empty() {
                let mut v: Vec<String> = entry.value().iter().cloned().collect();
                v.sort();
                friendships.insert(entry.key().clone(), v);
            }
        }
        let mut pending_friend_reqs = HashMap::new();
        let cutoff = now_unix_ms().saturating_sub(FRIEND_REQ_TTL_MS);
        for entry in self.pending_friend_reqs.iter() {
            let fresh: Vec<PendingFriendRequest> = entry
                .value()
                .iter()
                .filter(|r| r.created_at >= cutoff)
                .cloned()
                .collect();
            if !fresh.is_empty() {
                pending_friend_reqs.insert(entry.key().clone(), fresh);
            }
        }
        PersistSnapshot {
            version: CURRENT_SNAPSHOT_VERSION,
            identities,
            friendships,
            pending_friend_reqs,
        }
    }

    pub async fn flush_snapshot_async(&self) -> Result<bool, String> {
        let Some(path) = self.config.persist_path.clone() else {
            return Ok(false);
        };
        let _guard = self.persist_write_lock.lock().await;
        let target_gen = self.persist_dirty_gen.load(Ordering::Acquire);
        if target_gen <= self.persist_flushed_gen.load(Ordering::Acquire) {
            return Ok(false);
        }
        let snap = self.collect_snapshot();
        let path_for_log = path.clone();
        let write_res = tokio::task::spawn_blocking(move || save_snapshot_atomic(&path, &snap))
            .await
            .map_err(|e| format!("snapshot worker panicked: {e}"))?;
        match write_res {
            Ok(()) => {
                self.persist_flushed_gen
                    .fetch_max(target_gen, Ordering::AcqRel);
                Ok(true)
            }
            Err(err) => {
                warn!(path = %path_for_log.display(), error = %err, "failed to flush relay snapshot; will retry");
                Err(err.to_string())
            }
        }
    }

    pub fn flush_snapshot_now(&self) -> Result<bool, String> {
        let Some(path) = self.config.persist_path.as_deref() else {
            return Ok(false);
        };
        let target_gen = self.persist_dirty_gen.load(Ordering::Acquire);
        if target_gen <= self.persist_flushed_gen.load(Ordering::Acquire) {
            return Ok(false);
        }
        let snap = self.collect_snapshot();
        match save_snapshot_atomic(path, &snap) {
            Ok(()) => {
                self.persist_flushed_gen
                    .fetch_max(target_gen, Ordering::AcqRel);
                Ok(true)
            }
            Err(err) => {
                warn!(path = %path.display(), error = %err, "failed to flush relay snapshot");
                Err(err.to_string())
            }
        }
    }

    fn mark_dirty(&self) {
        if self.config.persist_path.is_some() {
            self.persist_dirty_gen.fetch_add(1, Ordering::Release);
            self.persist_notify.notify_one();
        }
    }

    pub fn try_acquire_conn(self: &Arc<Self>, ip: IpAddr) -> Option<ConnectionPermit> {
        let sem_permit = Arc::clone(&self.conn_semaphore).try_acquire_owned().ok()?;
        let entry = self
            .ip_counts
            .entry(ip)
            .or_insert_with(|| AtomicUsize::new(0));
        loop {
            let cur = entry.load(Ordering::Acquire);
            if cur >= self.config.max_conn_per_ip {
                return None;
            }
            if entry
                .compare_exchange(cur, cur + 1, Ordering::AcqRel, Ordering::Relaxed)
                .is_ok()
            {
                break;
            }
        }
        drop(entry);
        self.active_sockets.fetch_add(1, Ordering::AcqRel);
        self.connections_total.fetch_add(1, Ordering::Relaxed);
        Some(ConnectionPermit {
            _sem_permit: sem_permit,
            state: Arc::clone(self),
            ip,
        })
    }

    fn release_ip_conn(&self, ip: IpAddr) {
        let should_remove = if let Some(entry) = self.ip_counts.get(&ip) {
            let prev = entry.fetch_sub(1, Ordering::AcqRel);
            prev <= 1
        } else {
            false
        };
        if should_remove {
            self.ip_counts
                .remove_if(&ip, |_, c| c.load(Ordering::Acquire) == 0);
        }
    }

    pub fn verify_access_key(&self, candidate: Option<&str>) -> bool {
        let Some(expected) = self.config.access_key.as_deref() else {
            return true;
        };
        let Some(actual) = candidate.map(str::trim).filter(|s| !s.is_empty()) else {
            return false;
        };
        constant_time_eq(expected, actual)
    }

    pub fn new_session(
        &self,
        ip: IpAddr,
        tx: mpsc::Sender<Message>,
        pre_authed: bool,
    ) -> Arc<ClientSession> {
        let id = self.next_session_id.fetch_add(1, Ordering::Relaxed);
        Arc::new(ClientSession::new(
            id,
            ip,
            tx,
            pre_authed,
            self.config.rate_limit_burst,
        ))
    }

    pub fn health(&self) -> HealthPayload {
        let waiting = self.match_queue.read().unwrap_or_else(|e| e.into_inner()).len();
        HealthPayload {
            ok: true,
            service: "kurocat-visit-relay",
            node_id: self.config.node_id.clone(),
            region: self.config.public_region.clone(),
            version: env!("CARGO_PKG_VERSION"),
            online: self.clients.len(),
            rooms: self.rooms.len(),
            waiting,
            server_ms: now_unix_ms(),
            auth_required: self.config.access_key.is_some(),
        }
    }

    pub fn metrics_text(&self) -> String {
        let online = self.clients.len();
        let active_sockets = self.active_sockets.load(Ordering::Acquire);
        let rooms = self.rooms.len();
        let waiting = self.match_queue.read().unwrap_or_else(|e| e.into_inner()).len();
        let msgs = self.messages_relayed.load(Ordering::Relaxed);
        let conns = self.connections_total.load(Ordering::Relaxed);
        let uptime = self.started_at.elapsed().as_secs();
        format!(
            "# HELP kurocat_relay_online_users Connected registered users\n\
             # TYPE kurocat_relay_online_users gauge\n\
             kurocat_relay_online_users {online}\n\
             # HELP kurocat_relay_active_sockets Total open WebSocket connections including unregistered\n\
             # TYPE kurocat_relay_active_sockets gauge\n\
             kurocat_relay_active_sockets {active_sockets}\n\
             # HELP kurocat_relay_active_rooms Active multiplayer rooms\n\
             # TYPE kurocat_relay_active_rooms gauge\n\
             kurocat_relay_active_rooms {rooms}\n\
             # HELP kurocat_relay_match_waiting Users waiting in blind-box queue\n\
             # TYPE kurocat_relay_match_waiting gauge\n\
             kurocat_relay_match_waiting {waiting}\n\
             # HELP kurocat_relay_messages_total Total relayed in-room messages\n\
             # TYPE kurocat_relay_messages_total counter\n\
             kurocat_relay_messages_total {msgs}\n\
             # HELP kurocat_relay_connections_total Total accepted WebSocket connections\n\
             # TYPE kurocat_relay_connections_total counter\n\
             kurocat_relay_connections_total {conns}\n\
             # HELP kurocat_relay_uptime_seconds Process uptime in seconds\n\
             # TYPE kurocat_relay_uptime_seconds counter\n\
             kurocat_relay_uptime_seconds {uptime}\n"
        )
    }

    pub fn set_redirect_url(&self, url: Option<String>, broadcast: bool) -> usize {
        let clean = url.map(|u| u.trim().to_string()).filter(|u| !u.is_empty());
        {
            let mut g = self
                .runtime_redirect_url
                .write()
                .unwrap_or_else(|e| e.into_inner());
            *g = clean.clone();
        }
        if broadcast {
            if let Some(target) = clean {
                let payload = json!({ "t": "redirect", "url": target });
                let snapshot: Vec<Arc<ClientSession>> = self
                    .clients
                    .iter()
                    .map(|e| Arc::clone(e.value()))
                    .collect();
                let mut sent = 0usize;
                for sess in snapshot {
                    if sess.activity_tag() != ACTIVITY_IN_ROOM && sess.send_json(&payload) {
                        sent += 1;
                    }
                }
                return sent;
            }
        }
        0
    }

    pub fn assign_vanity_uid(&self, current_raw: &str, vanity_raw: &str) -> Result<String, String> {
        let cur = normalize_uid(current_raw);
        let vanity = vanity_raw.trim().to_ascii_lowercase();
        if !is_valid_uid(&cur) {
            return Err("invalid currentUid".to_string());
        }
        if !crate::protocol::is_vanity_uid(&vanity) {
            return Err("invalid vanityUid".to_string());
        }
        if cur == vanity {
            return Ok(vanity);
        }
        if self.identities.contains_key(&vanity) {
            return Err("vanityUid already taken".to_string());
        }

        // Refuse renaming while the user is in an active room, matching, or knock exchange.
        let active_sess = self.clients.get(&cur).map(|r| Arc::clone(r.value()));
        if let Some(ref sess) = active_sess {
            let tag = sess.activity_tag();
            if tag == ACTIVITY_IN_ROOM || tag == ACTIVITY_MATCHING {
                return Err("user is busy in room or match queue".to_string());
            }
        }
        let has_active_knock = self
            .knocks
            .iter()
            .any(|e| e.key() == &cur || e.value().target_uid == cur);
        if has_active_knock {
            return Err("user has an active knock".to_string());
        }
        let in_any_room = self.rooms.iter().any(|r| r.contains(&cur));
        if in_any_room {
            return Err("user is busy in room".to_string());
        }

        let Some((_, mut rec)) = self.identities.remove(&cur) else {
            return Err("currentUid not found".to_string());
        };
        rec.uid = vanity.clone();
        rec.updated_at = now_unix_ms();
        let token = rec.token.clone();
        self.identities.insert(vanity.clone(), rec);

        // Move friendships and collect friend UIDs to update live caches
        let mut affected_friends: Vec<String> = Vec::new();
        if let Some((_, friends)) = self.friendships.remove(&cur) {
            for f in &friends {
                affected_friends.push(f.clone());
                if let Some(mut fset) = self.friendships.get_mut(f) {
                    fset.remove(&cur);
                    fset.insert(vanity.clone());
                }
            }
            self.friendships.insert(vanity.clone(), friends);
        }

        // Update online friends' cached `friend_uids` without holding DashMap guards
        let friend_sessions: Vec<Arc<ClientSession>> = affected_friends
            .iter()
            .filter_map(|f| self.clients.get(f).map(|r| Arc::clone(r.value())))
            .collect();
        for fsess in friend_sessions {
            let mut g = fsess.inner.lock().unwrap_or_else(|e| e.into_inner());
            if g.friend_uids.remove(&cur) {
                g.friend_uids.insert(vanity.clone());
            }
        }

        // Move pending friend requests addressed to `cur`
        if let Some((_, reqs)) = self.pending_friend_reqs.remove(&cur) {
            self.pending_friend_reqs.insert(vanity.clone(), reqs);
        }

        // Rewrite `from_uid` in outgoing pending requests sent by `cur`
        for mut entry in self.pending_friend_reqs.iter_mut() {
            for req in entry.value_mut().iter_mut() {
                if req.from_uid == cur {
                    req.from_uid = vanity.clone();
                }
            }
        }

        // Move active online session if present
        if let Some((_, sess)) = self.clients.remove(&cur) {
            {
                let mut g = sess.inner.lock().unwrap_or_else(|e| e.into_inner());
                g.uid = vanity.clone();
            }
            self.clients.insert(vanity.clone(), Arc::clone(&sess));
            sess.send_json(&json!({
                "t": "uid_renamed",
                "uid": vanity,
                "token": token,
            }));
        }

        self.mark_dirty();
        Ok(vanity)
    }

    pub fn active_redirect_for_new_conn(&self) -> Option<String> {
        let url = self
            .runtime_redirect_url
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone()?;
        if let Some(threshold) = self.config.redirect_at_online {
            if self.clients.len() < threshold {
                return None;
            }
        }
        Some(url)
    }

    pub fn handle_message(&self, session: &Arc<ClientSession>, raw_text: &str) {
        session.touch();
        let Ok(msg) = serde_json::from_str::<Value>(raw_text) else {
            return;
        };
        let t = msg.get("t").and_then(Value::as_str).unwrap_or("");
        if t.is_empty() {
            return;
        }

        if t == "register" {
            self.handle_register(session, &msg);
            return;
        }

        if t == "ping" {
            let c0 = msg.get("c0").and_then(Value::as_u64).unwrap_or(0);
            session.send_json(&json!({
                "t": "pong",
                "c0": c0,
                "s": now_unix_ms(),
            }));
            return;
        }

        if !session.is_registered() {
            session.send_json(&json!({
                "t": "error",
                "code": "NOT_REGISTERED",
                "msg": "请先完成 register 握手",
            }));
            return;
        }

        match t {
            "profile" => self.handle_profile(session, &msg),
            "door_policy" => self.handle_door_policy(session, &msg),
            "check_friends" => self.handle_check_friends(session, &msg),
            "knock" => self.handle_knock(session, &msg),
            "knock_cancel" => self.handle_knock_cancel(session, &msg),
            "knock_reply" => self.handle_knock_reply(session, &msg),
            "match_join" => self.handle_match_join(session, &msg),
            "match_cancel" => self.handle_match_cancel(session),
            "match_stats" => self.handle_match_stats(session),
            "friend_req" => self.handle_friend_req(session),
            "friend_reply" => self.handle_friend_reply(session, &msg),
            "uid_friend_req" => self.handle_uid_friend_req(session, &msg),
            "uid_friend_reply" => self.handle_uid_friend_reply(session, &msg),
            "uid_friend_remove" => self.handle_uid_friend_remove(session, &msg),
            "leave" => self.handle_leave(session, "left"),
            _ if t.starts_with("v_") || t.starts_with("p_") => {
                self.handle_relay(session, t, &msg, raw_text);
            }
            _ => {}
        }
    }

    pub fn on_disconnect(&self, session: &Arc<ClientSession>) {
        let (uid, room_id_opt) = {
            let mut g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            let rid = g.activity.room_id().map(ToString::to_string);
            g.set_activity(&session.activity_tag, SessionActivity::Closing);
            (g.uid.clone(), rid)
        };
        if uid.is_empty() {
            return;
        }
        let removed = self
            .clients
            .remove_if(&uid, |_, cur| cur.session_id == session.session_id)
            .is_some();
        if !removed {
            if let Some(rid) = room_id_opt {
                self.cleanup_room_by_id(&rid, &uid, "disconnected");
            }
            return;
        }
        self.remove_from_match_queue(&uid);
        self.cancel_outgoing_knock(&uid);
        if let Some(rid) = room_id_opt {
            self.cleanup_room_by_id(&rid, &uid, "disconnected");
        } else {
            self.leave_room_internal(&uid, "disconnected");
        }
    }

    fn handle_register(&self, session: &Arc<ClientSession>, msg: &Value) {
        if session.activity_tag() == ACTIVITY_CLOSING {
            return;
        }
        if !session.authed.load(Ordering::Acquire) {
            let candidate = msg.get("accessKey").and_then(Value::as_str);
            if !self.verify_access_key(candidate) {
                session.send_json(&json!({
                    "t": "error",
                    "code": "UNAUTHORIZED",
                    "msg": "自建中继访问密钥错误或未填写",
                }));
                session.close_gracefully();
                return;
            }
            session.authed.store(true, Ordering::Release);
        }

        if let Some(target_url) = self.active_redirect_for_new_conn() {
            session.send_json(&json!({ "t": "redirect", "url": target_url }));
            session.close_gracefully();
            return;
        }

        let requested_uid = normalize_uid(msg.get("uid").and_then(Value::as_str).unwrap_or(""));
        let requested_tok = msg
            .get("token")
            .and_then(Value::as_str)
            .map(str::trim)
            .unwrap_or("");
        let valid_tok = if is_valid_token(requested_tok) {
            requested_tok.to_ascii_lowercase()
        } else {
            generate_token()
        };

        let mut assigned = false;
        let final_uid;
        let final_token;

        if is_valid_uid(&requested_uid) {
            if let Some(existing) = self.identities.get(&requested_uid) {
                if constant_time_eq(&existing.token, &valid_tok) {
                    final_uid = requested_uid;
                    final_token = existing.token.clone();
                } else {
                    final_uid = self.allocate_unique_uid();
                    final_token = valid_tok;
                    assigned = true;
                }
            } else {
                final_uid = requested_uid;
                final_token = valid_tok;
            }
        } else {
            final_uid = self.allocate_unique_uid();
            final_token = valid_tok;
            assigned = true;
        }

        let raw_nick = clamp_str(msg.get("nick").and_then(Value::as_str).unwrap_or("小黑猫"), 16);
        let raw_nick = if raw_nick.is_empty() {
            "小黑猫".to_string()
        } else {
            raw_nick
        };
        let (nick, nick_mod) = self.moderator.sanitize_nick(&raw_nick);
        let breed = clamp_str(msg.get("breed").and_then(Value::as_str).unwrap_or("black"), 32);
        let breed = if breed.is_empty() {
            "black".to_string()
        } else {
            breed
        };
        let door_policy = normalize_door_policy(msg.get("doorPolicy").and_then(Value::as_str));
        let friend_uids = self.parse_friend_uids(msg.get("friendUids"));

        self.identities.insert(
            final_uid.clone(),
            IdentityRecord {
                uid: final_uid.clone(),
                token: final_token.clone(),
                nick: nick.clone(),
                breed: breed.clone(),
                updated_at: now_unix_ms(),
            },
        );
        self.mark_dirty();

        {
            let mut g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            if g.activity == SessionActivity::Closing {
                return;
            }
            g.uid = final_uid.clone();
            g.nick = nick.clone();
            g.breed = breed;
            g.door_policy = door_policy;
            g.friend_uids = friend_uids;
            g.set_activity(&session.activity_tag, SessionActivity::Idle);
        }
        session.touch();
        session.registered.store(true, Ordering::Release);

        // Atomically replace any stale previous socket with the same UID
        if let Some(old) = self.clients.insert(final_uid.clone(), Arc::clone(session)) {
            if old.session_id != session.session_id {
                let old_room_id = {
                    let mut og = old.inner.lock().unwrap_or_else(|e| e.into_inner());
                    let rid = og.activity.room_id().map(ToString::to_string);
                    og.set_activity(&old.activity_tag, SessionActivity::Closing);
                    rid
                };
                self.remove_from_match_queue(&final_uid);
                self.cancel_outgoing_knock(&final_uid);
                if let Some(rid) = old_room_id {
                    self.cleanup_room_by_id(&rid, &final_uid, "replaced");
                } else {
                    self.leave_room_internal(&final_uid, "replaced");
                }
                old.close_gracefully();
            }
        }

        let online_count = self.clients.len().max(1);
        session.send_json(&json!({
            "t": "registered",
            "uid": final_uid,
            "assigned": assigned,
            "token": final_token,
            "nick": nick,
            "onlineCount": online_count,
            "serverMs": now_unix_ms(),
        }));

        if nick_mod {
            session.send_json(&json!({
                "t": "profile_moderated",
                "nick": nick,
                "level": "l1",
            }));
        }

        // Deliver any fresh queued offline friend requests
        let cutoff = now_unix_ms().saturating_sub(FRIEND_REQ_TTL_MS);
        let fresh_reqs: Vec<Value> = {
            if let Some(mut list) = self.pending_friend_reqs.get_mut(&final_uid) {
                let before = list.len();
                list.retain(|r| r.created_at >= cutoff);
                if list.len() != before {
                    self.mark_dirty();
                }
                list.iter().map(serialize_pending_req).collect()
            } else {
                Vec::new()
            }
        };
        if !fresh_reqs.is_empty() {
            session.send_json(&json!({
                "t": "uid_friend_pending",
                "requests": fresh_reqs,
            }));
        } else {
            self.pending_friend_reqs.remove_if(&final_uid, |_, v| v.is_empty());
        }
    }

    fn allocate_unique_uid(&self) -> String {
        for _ in 0..16 {
            let candidate = generate_uid();
            if !self.identities.contains_key(&candidate) && !self.clients.contains_key(&candidate) {
                return candidate;
            }
        }
        generate_uid()
    }

    fn parse_friend_uids(&self, val: Option<&Value>) -> HashSet<String> {
        let mut set = HashSet::new();
        if let Some(arr) = val.and_then(Value::as_array) {
            for item in arr.iter().take(MAX_FRIEND_UIDS) {
                if let Some(s) = item.as_str() {
                    let clean = normalize_uid(s);
                    if is_valid_uid(&clean) {
                        set.insert(clean);
                    }
                }
            }
        }
        set
    }

    fn are_friends(&self, a: &str, b: &str) -> bool {
        if self.friendships.get(a).is_some_and(|set| set.contains(b)) {
            return true;
        }
        let target_sess = self.clients.get(a).map(|r| Arc::clone(r.value()));
        if let Some(sess) = target_sess {
            if sess
                .inner
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .friend_uids
                .contains(b)
            {
                return true;
            }
        }
        false
    }

    fn are_mutual_friends(&self, a: &str, b: &str) -> bool {
        self.friendships.get(a).is_some_and(|set| set.contains(b))
            && self.friendships.get(b).is_some_and(|set| set.contains(a))
    }

    fn add_mutual_friendship(&self, a: &str, b: &str) {
        self.friendships
            .entry(a.to_string())
            .or_default()
            .insert(b.to_string());
        self.friendships
            .entry(b.to_string())
            .or_default()
            .insert(a.to_string());

        let sa = self.clients.get(a).map(|r| Arc::clone(r.value()));
        let sb = self.clients.get(b).map(|r| Arc::clone(r.value()));
        if let Some(sess) = sa {
            sess.inner
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .friend_uids
                .insert(b.to_string());
        }
        if let Some(sess) = sb {
            sess.inner
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .friend_uids
                .insert(a.to_string());
        }
        self.mark_dirty();
    }

    fn remove_mutual_friendship(&self, a: &str, b: &str) {
        if let Some(mut s) = self.friendships.get_mut(a) {
            s.remove(b);
        }
        if let Some(mut s) = self.friendships.get_mut(b) {
            s.remove(a);
        }
        let sa = self.clients.get(a).map(|r| Arc::clone(r.value()));
        let sb = self.clients.get(b).map(|r| Arc::clone(r.value()));
        if let Some(sess) = sa {
            sess.inner
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .friend_uids
                .remove(b);
        }
        if let Some(sess) = sb {
            sess.inner
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .friend_uids
                .remove(a);
        }
        self.mark_dirty();
    }

    fn handle_profile(&self, session: &Arc<ClientSession>, msg: &Value) {
        let uid = session.current_uid();
        let raw_nick = clamp_str(msg.get("nick").and_then(Value::as_str).unwrap_or(""), 16);
        let raw_breed = clamp_str(msg.get("breed").and_then(Value::as_str).unwrap_or(""), 32);

        let (nick, moderated) = if !raw_nick.is_empty() {
            self.moderator.sanitize_nick(&raw_nick)
        } else {
            let cur = session
                .inner
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .nick
                .clone();
            (cur, false)
        };

        let (breed, room_id_opt) = {
            let mut g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            g.nick = nick.clone();
            if !raw_breed.is_empty() {
                g.breed = raw_breed;
            }
            (g.breed.clone(), g.activity.room_id().map(ToString::to_string))
        };

        if let Some(mut rec) = self.identities.get_mut(&uid) {
            rec.nick = nick.clone();
            rec.breed = breed.clone();
            rec.updated_at = now_unix_ms();
            self.mark_dirty();
        }

        if moderated {
            session.send_json(&json!({
                "t": "profile_moderated",
                "nick": nick,
                "level": "l1",
            }));
        }

        if let Some(room_id) = room_id_opt {
            let peer_info = self.rooms.get(&room_id).map(|room| {
                let peer_uid = room.peer_uid(&uid).to_string();
                let visible_uid = room.visible_peer_uid(&peer_uid).to_string();
                (peer_uid, visible_uid)
            });
            if let Some((peer_uid, visible_uid)) = peer_info {
                if let Some(peer) = self.clients.get(&peer_uid).map(|r| Arc::clone(r.value())) {
                    peer.send_json(&json!({
                        "t": "peer_profile",
                        "peer": {
                            "uid": visible_uid,
                            "nick": nick,
                            "breed": breed,
                        }
                    }));
                }
            }
        }
    }

    fn handle_door_policy(&self, session: &Arc<ClientSession>, msg: &Value) {
        let policy = normalize_door_policy(msg.get("policy").and_then(Value::as_str));
        let friend_uids = self.parse_friend_uids(msg.get("friendUids"));
        let mut g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
        g.door_policy = policy;
        g.friend_uids = friend_uids;
    }

    fn handle_check_friends(&self, session: &Arc<ClientSession>, msg: &Value) {
        let mut map = serde_json::Map::new();
        if let Some(arr) = msg.get("uids").and_then(Value::as_array) {
            for item in arr.iter().take(MAX_FRIEND_UIDS) {
                let Some(raw) = item.as_str() else {
                    continue;
                };
                let key = raw.trim().to_string();
                let clean = normalize_uid(&key);
                if !is_valid_uid(&clean) {
                    continue;
                }
                let sess_opt = self.clients.get(&clean).map(|r| Arc::clone(r.value()));
                if let Some(sess) = sess_opt {
                    let g = sess.inner.lock().unwrap_or_else(|e| e.into_inner());
                    let online = g.door_policy != "dnd" && g.activity != SessionActivity::Closing;
                    map.insert(
                        key,
                        json!({
                            "online": online,
                            "nick": g.nick,
                        }),
                    );
                } else {
                    let nick = self.identities.get(&clean).map(|r| r.nick.clone());
                    let obj = if let Some(n) = nick {
                        json!({ "online": false, "nick": n })
                    } else {
                        json!({ "online": false })
                    };
                    map.insert(key, obj);
                }
            }
        }
        session.send_json(&json!({
            "t": "friends_status",
            "friends": Value::Object(map),
        }));
    }

    fn handle_knock(&self, session: &Arc<ClientSession>, msg: &Value) {
        let from_uid = session.current_uid();
        let target_uid = normalize_uid(msg.get("targetUid").and_then(Value::as_str).unwrap_or(""));
        if !is_valid_uid(&target_uid) || target_uid == from_uid {
            session.send_json(&json!({
                "t": "error",
                "code": "INVALID_UID",
                "msg": "请输入正确的好友 UID",
            }));
            return;
        }
        let mode = if msg.get("mode").and_then(Value::as_str) == Some("piano") {
            "piano".to_string()
        } else {
            "desk".to_string()
        };
        let appearance = msg.get("appearance").cloned();

        let (from_nick, from_breed) = {
            let mut g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            if matches!(g.activity, SessionActivity::InRoom(_) | SessionActivity::Closing) {
                session.send_json(&json!({
                    "t": "error",
                    "code": "BUSY",
                    "msg": "请先退出当前串门房间再敲门",
                }));
                return;
            }
            if appearance.is_some() {
                g.last_appearance = appearance.clone();
            }
            (g.nick.clone(), g.breed.clone())
        };

        let Some(target) = self.clients.get(&target_uid).map(|r| Arc::clone(r.value())) else {
            session.send_json(&json!({
                "t": "error",
                "code": "OFFLINE",
                "msg": "对方当前不在线",
            }));
            return;
        };

        let (target_nick, target_policy, target_busy) = {
            let g = target.inner.lock().unwrap_or_else(|e| e.into_inner());
            let busy = matches!(g.activity, SessionActivity::InRoom(_) | SessionActivity::Closing);
            (g.nick.clone(), g.door_policy.clone(), busy)
        };

        if target_busy {
            session.send_json(&json!({
                "t": "error",
                "code": "BUSY",
                "msg": "对方正在和别人串门中",
            }));
            return;
        }
        if target_policy == "dnd" {
            session.send_json(&json!({
                "t": "error",
                "code": "DND",
                "msg": "对方已开启勿扰模式",
            }));
            return;
        }
        if target_policy == "friends" && !self.are_friends(&target_uid, &from_uid) {
            session.send_json(&json!({
                "t": "error",
                "code": "FRIENDS_ONLY",
                "msg": "对方设置了仅好友可敲门",
            }));
            return;
        }

        self.cancel_outgoing_knock(&from_uid);
        self.knocks.insert(
            from_uid.clone(),
            KnockState {
                target_uid: target_uid.clone(),
                mode: mode.clone(),
                appearance: appearance.clone(),
                created_at_ms: now_unix_ms(),
            },
        );

        let mut incoming = json!({
            "t": "incoming_knock",
            "fromUid": from_uid,
            "fromNick": from_nick,
            "fromBreed": from_breed,
            "mode": mode,
        });
        if let Some(app) = appearance {
            incoming["fromAppearance"] = app;
        }
        target.send_json(&incoming);

        session.send_json(&json!({
            "t": "knock_sent",
            "targetUid": target_uid,
            "targetNick": target_nick,
        }));
    }

    fn handle_knock_cancel(&self, session: &Arc<ClientSession>, msg: &Value) {
        let from_uid = session.current_uid();
        let target_opt = msg
            .get("targetUid")
            .and_then(Value::as_str)
            .map(normalize_uid)
            .filter(|s| !s.is_empty());
        if let Some(target_uid) = target_opt {
            let matches = self
                .knocks
                .get(&from_uid)
                .is_some_and(|k| k.target_uid == target_uid);
            if matches {
                self.cancel_outgoing_knock(&from_uid);
            }
        } else {
            self.cancel_outgoing_knock(&from_uid);
        }
    }

    fn cancel_outgoing_knock(&self, from_uid: &str) {
        let Some((_, knock)) = self.knocks.remove(from_uid) else {
            return;
        };
        let from_nick = self
            .clients
            .get(from_uid)
            .map(|r| Arc::clone(r.value()))
            .map(|c| {
                c.inner
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .nick
                    .clone()
            })
            .unwrap_or_else(|| "好友".to_string());
        if let Some(target) = self
            .clients
            .get(&knock.target_uid)
            .map(|r| Arc::clone(r.value()))
        {
            target.send_json(&json!({
                "t": "knock_cancelled",
                "fromUid": from_uid,
                "fromNick": from_nick,
            }));
        }
    }

    fn handle_knock_reply(&self, session: &Arc<ClientSession>, msg: &Value) {
        let host_uid = session.current_uid();
        let from_uid = normalize_uid(msg.get("fromUid").and_then(Value::as_str).unwrap_or(""));
        let accept = msg.get("accept").and_then(Value::as_bool).unwrap_or(false);

        let Some((_, knock)) = self
            .knocks
            .remove_if(&from_uid, |_, k| k.target_uid == host_uid)
        else {
            if accept {
                session.send_json(&json!({
                    "t": "error",
                    "code": "KNOCK_CANCELLED",
                    "msg": "敲门请求已取消或过期",
                }));
            }
            return;
        };

        let host_nick = session
            .inner
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .nick
            .clone();
        let Some(guest) = self.clients.get(&from_uid).map(|r| Arc::clone(r.value())) else {
            if accept {
                session.send_json(&json!({
                    "t": "error",
                    "code": "OFFLINE",
                    "msg": "对方已离线",
                }));
            }
            return;
        };

        if !accept {
            guest.send_json(&json!({
                "t": "knock_declined",
                "targetUid": host_uid,
                "targetNick": host_nick,
            }));
            return;
        }

        let mode = if msg.get("mode").and_then(Value::as_str) == Some("piano") {
            "piano".to_string()
        } else {
            knock.mode
        };
        let host_app = session
            .inner
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .last_appearance
            .clone();

        if let Err(err_code) = self.try_create_and_join_room(
            session,
            &guest,
            mode,
            false,
            false,
            true,
            "any".to_string(),
            None,
            None,
            None,
            knock.appearance,
            host_app,
        ) {
            let (code, text) = if err_code == "offline" {
                ("OFFLINE", "对方已离线")
            } else {
                ("BUSY", "当前无法进入房间")
            };
            session.send_json(&json!({
                "t": "error",
                "code": code,
                "msg": text,
            }));
        }
    }

    fn handle_match_join(&self, session: &Arc<ClientSession>, msg: &Value) {
        let uid = session.current_uid();
        let now = now_unix_ms();
        let vibe = normalize_vibe(msg.get("vibe").and_then(Value::as_str));
        let dim = match msg.get("dim").and_then(Value::as_str) {
            Some("3d") => Some("3d".to_string()),
            Some("2d") => Some("2d".to_string()),
            _ => None,
        };
        let incoming_app = msg.get("appearance").cloned();

        let self_app = {
            let mut g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            if matches!(g.activity, SessionActivity::InRoom(_) | SessionActivity::Closing) {
                session.send_json(&json!({
                    "t": "error",
                    "code": "BUSY",
                    "msg": "已在房间中，请先退出后再匹配",
                }));
                return;
            }
            if now.saturating_sub(g.last_match_join_ms) < MATCH_COOLDOWN_MS {
                session.send_json(&json!({
                    "t": "error",
                    "code": "MATCH_TOO_FAST",
                    "msg": "匹配请求过于频繁，请稍后再试",
                }));
                return;
            }
            g.last_match_join_ms = now;
            if incoming_app.is_some() {
                g.last_appearance = incoming_app.clone();
            }
            g.set_activity(&session.activity_tag, SessionActivity::Matching);
            g.last_appearance.clone()
        };

        loop {
            let picked = {
                let mut q = self.match_queue.write().unwrap_or_else(|e| e.into_inner());
                // Filter strictly using atomic activity_tag (never locking SessionMut inside queue lock).
                q.retain(|t| {
                    t.uid != uid
                        && self.clients.get(&t.uid).is_some_and(|c| {
                            let tag = c.activity_tag();
                            tag == ACTIVITY_IDLE || tag == ACTIVITY_MATCHING
                        })
                });

                let mut best_idx: Option<usize> = None;
                let mut best_score: i32 = -1;
                for (idx, cand) in q.iter().enumerate() {
                    let compat = match (vibe.as_str(), cand.vibe.as_str()) {
                        ("any", "any") => 20,
                        (a, b) if a == b => 100,
                        ("any", _) | (_, "any") => 50,
                        _ => continue,
                    };
                    let dim_bonus = if dim.is_some() && dim == cand.dim { 10 } else { 0 };
                    let score = compat + dim_bonus;
                    if score > best_score {
                        best_score = score;
                        best_idx = Some(idx);
                    }
                }

                if let Some(idx) = best_idx {
                    let partner = q.remove(idx);
                    let (auto_start, suggested, suggested_by) =
                        match (partner.vibe.as_str(), vibe.as_str()) {
                            ("any", "any") => (None, None, None),
                            (a, b) if a == b => (Some(a.to_string()), None, None),
                            (a, "any") => (None, Some(a.to_string()), Some("host".to_string())),
                            ("any", b) => (None, Some(b.to_string()), Some("guest".to_string())),
                            _ => (None, None, None),
                        };
                    Some((partner, auto_start, suggested, suggested_by))
                } else {
                    q.push(MatchTicket {
                        uid: uid.clone(),
                        vibe: vibe.clone(),
                        dim: dim.clone(),
                        appearance: incoming_app.clone().or_else(|| self_app.clone()),
                    });
                    let queue_size = q.len();
                    drop(q);
                    if session.activity_tag() != ACTIVITY_MATCHING {
                        self.remove_from_match_queue(&uid);
                    } else {
                        session.send_json(&json!({
                            "t": "match_waiting",
                            "vibe": vibe,
                            "queueSize": queue_size,
                        }));
                    }
                    return;
                }
            };

            let Some((partner_ticket, auto_start, suggested, suggested_by)) = picked else {
                return;
            };

            let Some(host) = self
                .clients
                .get(&partner_ticket.uid)
                .map(|r| Arc::clone(r.value()))
            else {
                continue;
            };

            let host_uid = host.current_uid();
            let is_friends = self.are_mutual_friends(&host_uid, &uid);
            let anonymous = !is_friends;
            let free_chat = is_friends || self.config.blind_box_free_chat;
            let host_app = partner_ticket.appearance.or_else(|| {
                host.inner
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .last_appearance
                    .clone()
            });
            let effective_vibe = auto_start
                .clone()
                .or_else(|| suggested.clone())
                .unwrap_or_else(|| "any".to_string());
            let mode = if effective_vibe == "piano" {
                "piano".to_string()
            } else {
                "desk".to_string()
            };

            match self.try_create_and_join_room(
                &host,
                session,
                mode,
                true,
                anonymous,
                free_chat,
                effective_vibe,
                auto_start,
                suggested,
                suggested_by,
                self_app.clone(),
                host_app,
            ) {
                Ok(()) => return,
                Err("self_unavailable") => return,
                Err(_) => {
                    // Partner transitioned concurrently; try the next queued ticket.
                    continue;
                }
            }
        }
    }

    fn handle_match_cancel(&self, session: &Arc<ClientSession>) {
        let uid = session.current_uid();
        self.remove_from_match_queue(&uid);
        {
            let mut g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            if g.activity == SessionActivity::Matching {
                g.set_activity(&session.activity_tag, SessionActivity::Idle);
            }
        }
        session.send_json(&json!({
            "t": "match_cancelled",
            "reason": "cancelled",
        }));
    }

    fn remove_from_match_queue(&self, uid: &str) {
        let mut q = self.match_queue.write().unwrap_or_else(|e| e.into_inner());
        q.retain(|t| t.uid != uid);
    }

    fn handle_match_stats(&self, session: &Arc<ClientSession>) {
        let mut p_any = 0usize;
        let mut p_fish = 0usize;
        let mut p_cafe = 0usize;
        let mut p_piano = 0usize;
        let mut p_plugins: HashMap<String, usize> = HashMap::new();
        let mut plugin_rooms: HashMap<String, usize> = HashMap::new();

        for r in self.rooms.iter() {
            match r.match_vibe.as_str() {
                "fishing" => p_fish += 2,
                "cafe" => p_cafe += 2,
                "piano" => p_piano += 2,
                v if v.starts_with("plugin:") => {
                    *p_plugins.entry(v[7..].to_string()).or_default() += 2;
                }
                _ => {
                    if r.mode == "piano" {
                        p_piano += 2;
                    } else {
                        p_any += 2;
                    }
                }
            }
            if let Some(pid) = r.active_plugin_id.as_deref() {
                *plugin_rooms.entry(pid.to_string()).or_default() += 1;
            }
        }

        let mut w_any = 0usize;
        let mut w_fish = 0usize;
        let mut w_cafe = 0usize;
        let mut w_piano = 0usize;
        let mut w_plugins: HashMap<String, usize> = HashMap::new();
        {
            let q = self.match_queue.read().unwrap_or_else(|e| e.into_inner());
            for t in q.iter() {
                match t.vibe.as_str() {
                    "fishing" => w_fish += 1,
                    "cafe" => w_cafe += 1,
                    "piano" => w_piano += 1,
                    v if v.starts_with("plugin:") => {
                        *w_plugins.entry(v[7..].to_string()).or_default() += 1;
                    }
                    _ => w_any += 1,
                }
            }
        }

        session.send_json(&json!({
            "t": "match_stats",
            "online": self.clients.len().max(1),
            "playing": {
                "any": p_any,
                "fishing": p_fish,
                "cafe": p_cafe,
                "piano": p_piano,
                "plugins": p_plugins,
            },
            "waiting": {
                "any": w_any,
                "fishing": w_fish,
                "cafe": w_cafe,
                "piano": w_piano,
                "plugins": w_plugins,
            },
            "pluginRooms": plugin_rooms,
        }));
    }

    #[allow(clippy::too_many_arguments)]
    fn try_create_and_join_room(
        &self,
        host: &Arc<ClientSession>,
        guest: &Arc<ClientSession>,
        mode: String,
        matched: bool,
        anonymous: bool,
        free_chat_unlocked: bool,
        match_vibe: String,
        auto_start_vibe: Option<String>,
        suggested_vibe: Option<String>,
        suggested_by: Option<String>,
        guest_appearance: Option<Value>,
        host_appearance: Option<Value>,
    ) -> Result<(), &'static str> {
        let (room_id, host_uid, guest_uid, host_nick, host_breed, guest_nick, guest_breed, host_anon_uid, guest_anon_uid) = {
            let Some((mut g1, mut g2)) = lock_session_pair(host, guest) else {
                return Err("self_unavailable");
            };
            let (host_g, guest_g) = if host.session_id < guest.session_id {
                (&mut g1, &mut g2)
            } else {
                (&mut g2, &mut g1)
            };

            if !guest.is_registered()
                || matches!(guest_g.activity, SessionActivity::InRoom(_) | SessionActivity::Closing)
            {
                return Err("self_unavailable");
            }
            if !host.is_registered()
                || matches!(host_g.activity, SessionActivity::InRoom(_) | SessionActivity::Closing)
            {
                return Err("partner_unavailable");
            }
            if host_g.uid.is_empty() || guest_g.uid.is_empty() || host_g.uid == guest_g.uid {
                return Err("partner_unavailable");
            }

            let room_id = generate_room_id();
            let host_anon_uid = generate_anon_uid();
            let guest_anon_uid = generate_anon_uid();

            let host_uid = host_g.uid.clone();
            let guest_uid = guest_g.uid.clone();
            let host_nick = host_g.nick.clone();
            let host_breed = host_g.breed.clone();
            let guest_nick = guest_g.nick.clone();
            let guest_breed = guest_g.breed.clone();

            self.rooms.insert(
                room_id.clone(),
                RoomState {
                    room_id: room_id.clone(),
                    host_uid: host_uid.clone(),
                    guest_uid: guest_uid.clone(),
                    host_anon_uid: host_anon_uid.clone(),
                    guest_anon_uid: guest_anon_uid.clone(),
                    mode: mode.clone(),
                    matched,
                    anonymous,
                    free_chat_unlocked,
                    match_vibe: match_vibe.clone(),
                    active_plugin_id: None,
                    friend_req_sender: None,
                    friend_req_used: false,
                },
            );

            host_g.set_activity(&host.activity_tag, SessionActivity::InRoom(room_id.clone()));
            guest_g.set_activity(&guest.activity_tag, SessionActivity::InRoom(room_id.clone()));

            (
                room_id,
                host_uid,
                guest_uid,
                host_nick,
                host_breed,
                guest_nick,
                guest_breed,
                host_anon_uid,
                guest_anon_uid,
            )
        };

        self.remove_from_match_queue(&host_uid);
        self.remove_from_match_queue(&guest_uid);
        self.knocks.remove(&host_uid);
        self.knocks.remove(&guest_uid);

        let safe_guest_app = if !free_chat_unlocked {
            guest_appearance.as_ref().map(sanitize_anonymous_appearance)
        } else {
            guest_appearance
        };
        let safe_host_app = if !free_chat_unlocked {
            host_appearance.as_ref().map(sanitize_anonymous_appearance)
        } else {
            host_appearance
        };

        let mut host_msg = json!({
            "t": "room_joined",
            "roomId": room_id,
            "role": "host",
            "mode": mode,
            "matched": matched,
            "anonymous": anonymous,
            "freeChatUnlocked": free_chat_unlocked,
            "matchVibe": match_vibe,
            "peer": {
                "uid": if anonymous { guest_anon_uid } else { guest_uid },
                "nick": guest_nick,
                "breed": guest_breed,
            },
        });
        if let Some(ref v) = auto_start_vibe {
            host_msg["autoStartVibe"] = json!(v);
        }
        if let Some(ref v) = suggested_vibe {
            host_msg["suggestedVibe"] = json!(v);
        }
        if let Some(ref v) = suggested_by {
            host_msg["suggestedBy"] = json!(v);
        }
        if let Some(app) = safe_guest_app {
            host_msg["peerAppearance"] = app;
        }
        host.send_json(&host_msg);

        let mut guest_msg = json!({
            "t": "room_joined",
            "roomId": room_id,
            "role": "guest",
            "mode": mode,
            "matched": matched,
            "anonymous": anonymous,
            "freeChatUnlocked": free_chat_unlocked,
            "matchVibe": match_vibe,
            "peer": {
                "uid": if anonymous { host_anon_uid } else { host_uid },
                "nick": host_nick,
                "breed": host_breed,
            },
        });
        if let Some(v) = auto_start_vibe {
            guest_msg["autoStartVibe"] = json!(v);
        }
        if let Some(v) = suggested_vibe {
            guest_msg["suggestedVibe"] = json!(v);
        }
        if let Some(v) = suggested_by {
            guest_msg["suggestedBy"] = json!(v);
        }
        if let Some(app) = safe_host_app {
            guest_msg["peerAppearance"] = app;
        }
        guest.send_json(&guest_msg);
        Ok(())
    }

    fn handle_friend_req(&self, session: &Arc<ClientSession>) {
        let (uid, room_id, from_nick, from_breed) = {
            let g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            let Some(rid) = g.activity.room_id().map(ToString::to_string) else {
                return;
            };
            (g.uid.clone(), rid, g.nick.clone(), g.breed.clone())
        };
        let peer_uid = {
            let Some(mut room) = self.rooms.get_mut(&room_id) else {
                return;
            };
            if !room.contains(&uid) || !room.anonymous || room.friend_req_used {
                return;
            }
            room.friend_req_used = true;
            room.friend_req_sender = Some(uid.clone());
            room.peer_uid(&uid).to_string()
        };
        session.send_json(&json!({ "t": "friend_req_sent" }));
        if let Some(peer) = self.clients.get(&peer_uid).map(|r| Arc::clone(r.value())) {
            peer.send_json(&json!({
                "t": "friend_req_received",
                "fromNick": from_nick,
                "fromBreed": from_breed,
            }));
        }
    }

    fn handle_friend_reply(&self, session: &Arc<ClientSession>, msg: &Value) {
        let (uid, room_id) = {
            let g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            let Some(rid) = g.activity.room_id().map(ToString::to_string) else {
                return;
            };
            (g.uid.clone(), rid)
        };
        let accept = msg.get("accept").and_then(Value::as_bool).unwrap_or(false);

        let sender_uid = {
            let Some(mut room) = self.rooms.get_mut(&room_id) else {
                return;
            };
            if !room.contains(&uid) {
                return;
            }
            let Some(sender) = room.friend_req_sender.as_deref() else {
                return;
            };
            if sender == uid || !room.contains(sender) {
                return;
            }
            let sender = room.friend_req_sender.take().unwrap();
            if accept {
                room.anonymous = false;
                room.free_chat_unlocked = true;
            }
            sender
        };

        if !accept {
            session.send_json(&json!({ "t": "friend_req_closed" }));
            if let Some(sender) = self.clients.get(&sender_uid).map(|r| Arc::clone(r.value())) {
                sender.send_json(&json!({ "t": "friend_req_declined" }));
            }
            return;
        }

        self.add_mutual_friendship(&uid, &sender_uid);
        let (self_nick, self_breed) = {
            let g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            (g.nick.clone(), g.breed.clone())
        };
        let sender_opt = self.clients.get(&sender_uid).map(|r| Arc::clone(r.value()));
        let (s_nick, s_breed) = if let Some(ref sender) = sender_opt {
            let g = sender.inner.lock().unwrap_or_else(|e| e.into_inner());
            (g.nick.clone(), g.breed.clone())
        } else if let Some(rec) = self.identities.get(&sender_uid) {
            (rec.nick.clone(), rec.breed.clone())
        } else {
            ("猫友".to_string(), "black".to_string())
        };
        session.send_json(&json!({
            "t": "friend_exchanged",
            "peerUid": sender_uid,
            "peerNick": s_nick,
            "peerBreed": s_breed,
            "freeChatUnlocked": true,
        }));
        if let Some(sender) = sender_opt {
            sender.send_json(&json!({
                "t": "friend_exchanged",
                "peerUid": uid,
                "peerNick": self_nick,
                "peerBreed": self_breed,
                "freeChatUnlocked": true,
            }));
        }
    }

    fn handle_uid_friend_req(&self, session: &Arc<ClientSession>, msg: &Value) {
        let from_uid = session.current_uid();
        let target_uid = normalize_uid(msg.get("targetUid").and_then(Value::as_str).unwrap_or(""));
        if !is_valid_uid(&target_uid) || target_uid == from_uid {
            session.send_json(&json!({
                "t": "error",
                "code": "INVALID_UID",
                "msg": "请输入正确的好友 UID",
            }));
            return;
        }
        let note = clamp_str(msg.get("note").and_then(Value::as_str).unwrap_or(""), 24);
        let (from_nick, from_breed) = {
            let g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            (g.nick.clone(), g.breed.clone())
        };

        let now = now_unix_ms();
        let cutoff = now.saturating_sub(FRIEND_REQ_TTL_MS);
        let req = PendingFriendRequest {
            req_id: generate_req_id(),
            from_uid: from_uid.clone(),
            from_nick,
            from_breed,
            note,
            created_at: now,
        };

        {
            let mut list = self
                .pending_friend_reqs
                .entry(target_uid.clone())
                .or_default();
            list.retain(|r| r.from_uid != from_uid && r.created_at >= cutoff);
            list.insert(0, req.clone());
            if list.len() > MAX_PENDING_REQS_PER_USER {
                list.truncate(MAX_PENDING_REQS_PER_USER);
            }
        }
        self.mark_dirty();

        let target_opt = self.clients.get(&target_uid).map(|r| Arc::clone(r.value()));
        let (target_online, target_nick) = if let Some(ref target) = target_opt {
            let g = target.inner.lock().unwrap_or_else(|e| e.into_inner());
            (g.door_policy != "dnd" && g.activity != SessionActivity::Closing, g.nick.clone())
        } else {
            let nick = self
                .identities
                .get(&target_uid)
                .map(|r| r.nick.clone())
                .unwrap_or_else(|| target_uid.clone());
            (false, nick)
        };

        session.send_json(&json!({
            "t": "uid_friend_sent",
            "targetUid": target_uid,
            "targetOnline": target_online,
            "targetNick": target_nick,
        }));

        if let Some(target) = target_opt {
            target.send_json(&json!({
                "t": "uid_friend_incoming",
                "request": serialize_pending_req(&req),
            }));
        }
    }

    fn handle_uid_friend_reply(&self, session: &Arc<ClientSession>, msg: &Value) {
        let replier_uid = session.current_uid();
        let req_id = msg.get("reqId").and_then(Value::as_str).unwrap_or("").trim();
        let from_uid = normalize_uid(msg.get("fromUid").and_then(Value::as_str).unwrap_or(""));
        let accept = msg.get("accept").and_then(Value::as_bool).unwrap_or(false);

        if req_id.is_empty() && from_uid.is_empty() {
            session.send_json(&json!({
                "t": "error",
                "code": "FRIEND_REQ_NOT_FOUND",
                "msg": "好友申请不存在、已过期或已处理",
            }));
            return;
        }

        let cutoff = now_unix_ms().saturating_sub(FRIEND_REQ_TTL_MS);
        let mut pruned = false;
        let removed_req: Option<PendingFriendRequest> = {
            if let Some(mut list) = self.pending_friend_reqs.get_mut(&replier_uid) {
                let before = list.len();
                list.retain(|r| r.created_at >= cutoff);
                pruned = list.len() != before;
                let pos = list.iter().position(|r| {
                    if !req_id.is_empty() && !from_uid.is_empty() {
                        r.req_id == req_id && r.from_uid == from_uid
                    } else if !req_id.is_empty() {
                        r.req_id == req_id
                    } else {
                        r.from_uid == from_uid
                    }
                });
                pos.map(|idx| list.remove(idx))
            } else {
                None
            }
        };
        self.pending_friend_reqs
            .remove_if(&replier_uid, |_, v| v.is_empty());

        let Some(req) = removed_req else {
            if pruned {
                self.mark_dirty();
            }
            session.send_json(&json!({
                "t": "uid_friend_req_removed",
                "reqId": req_id,
                "fromUid": from_uid,
            }));
            session.send_json(&json!({
                "t": "error",
                "code": "FRIEND_REQ_NOT_FOUND",
                "msg": "好友申请不存在、已过期或已处理",
            }));
            return;
        };

        let target_from = req.from_uid.clone();
        let removed_id = req.req_id.clone();
        self.mark_dirty();
        session.send_json(&json!({
            "t": "uid_friend_req_removed",
            "reqId": removed_id,
            "fromUid": target_from,
        }));

        if !is_valid_uid(&target_from) || target_from == replier_uid {
            return;
        }

        let (replier_nick, replier_breed) = {
            let g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            (g.nick.clone(), g.breed.clone())
        };

        if !accept {
            if let Some(sender) = self.clients.get(&target_from).map(|r| Arc::clone(r.value())) {
                sender.send_json(&json!({
                    "t": "uid_friend_declined",
                    "targetUid": replier_uid,
                    "targetNick": replier_nick,
                }));
            }
            return;
        }

        // Clean any reverse pending request from replier to sender upon mutual acceptance
        if let Some(mut rev_list) = self.pending_friend_reqs.get_mut(&target_from) {
            rev_list.retain(|r| r.from_uid != replier_uid);
        }
        self.pending_friend_reqs
            .remove_if(&target_from, |_, v| v.is_empty());

        self.add_mutual_friendship(&replier_uid, &target_from);
        let sender_opt = self.clients.get(&target_from).map(|r| Arc::clone(r.value()));
        let (peer_nick, peer_breed) = if let Some(ref sender) = sender_opt {
            let g = sender.inner.lock().unwrap_or_else(|e| e.into_inner());
            (g.nick.clone(), g.breed.clone())
        } else if let Some(rec) = self.identities.get(&target_from) {
            (rec.nick.clone(), rec.breed.clone())
        } else {
            (req.from_nick, req.from_breed)
        };

        session.send_json(&json!({
            "t": "uid_friend_accepted",
            "peerUid": target_from,
            "peerNick": peer_nick,
            "peerBreed": peer_breed,
        }));

        if let Some(sender) = sender_opt {
            sender.send_json(&json!({
                "t": "uid_friend_accepted",
                "peerUid": replier_uid,
                "peerNick": replier_nick,
                "peerBreed": replier_breed,
            }));
        }
    }

    fn handle_uid_friend_remove(&self, session: &Arc<ClientSession>, msg: &Value) {
        let uid = session.current_uid();
        let target_uid = normalize_uid(msg.get("targetUid").and_then(Value::as_str).unwrap_or(""));
        if !is_valid_uid(&target_uid) {
            return;
        }
        self.remove_mutual_friendship(&uid, &target_uid);
        if let Some(mut list) = self.pending_friend_reqs.get_mut(&target_uid) {
            list.retain(|r| r.from_uid != uid);
        }
        self.pending_friend_reqs
            .remove_if(&target_uid, |_, v| v.is_empty());
        if let Some(mut list) = self.pending_friend_reqs.get_mut(&uid) {
            list.retain(|r| r.from_uid != target_uid);
        }
        self.pending_friend_reqs.remove_if(&uid, |_, v| v.is_empty());
        if let Some(peer) = self.clients.get(&target_uid).map(|r| Arc::clone(r.value())) {
            peer.send_json(&json!({
                "t": "uid_friend_removed",
                "peerUid": uid,
            }));
        }
    }

    fn handle_leave(&self, session: &Arc<ClientSession>, reason: &str) {
        let (uid, room_id_opt) = {
            let mut g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            let rid = match &g.activity {
                SessionActivity::InRoom(r) => {
                    let r = r.clone();
                    g.set_activity(&session.activity_tag, SessionActivity::Idle);
                    Some(r)
                }
                SessionActivity::Matching => {
                    g.set_activity(&session.activity_tag, SessionActivity::Idle);
                    None
                }
                _ => None,
            };
            (g.uid.clone(), rid)
        };
        self.remove_from_match_queue(&uid);
        if let Some(rid) = room_id_opt {
            self.cleanup_room_by_id(&rid, &uid, reason);
        } else {
            self.leave_room_internal(&uid, reason);
        }
    }

    fn leave_room_internal(&self, uid: &str, reason: &str) {
        let room_id = self
            .clients
            .get(uid)
            .map(|r| Arc::clone(r.value()))
            .and_then(|sess| {
                let mut g = sess.inner.lock().unwrap_or_else(|e| e.into_inner());
                if let SessionActivity::InRoom(rid) = g.activity.clone() {
                    g.set_activity(&sess.activity_tag, SessionActivity::Idle);
                    Some(rid)
                } else {
                    None
                }
            });

        let room_id = room_id.or_else(|| {
            self.rooms
                .iter()
                .find(|r| r.contains(uid))
                .map(|r| r.room_id.clone())
        });

        if let Some(rid) = room_id {
            self.cleanup_room_by_id(&rid, uid, reason);
        }
    }

    fn cleanup_room_by_id(&self, rid: &str, leaver_uid: &str, reason: &str) {
        let Some((_, room)) = self.rooms.remove(rid) else {
            return;
        };
        let peer_uid = room.peer_uid(leaver_uid).to_string();
        let leaver_visible_uid = room.visible_peer_uid(&peer_uid).to_string();
        let leaver_nick = self
            .clients
            .get(leaver_uid)
            .map(|r| Arc::clone(r.value()))
            .map(|c| {
                c.inner
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .nick
                    .clone()
            })
            .or_else(|| self.identities.get(leaver_uid).map(|r| r.nick.clone()))
            .unwrap_or_else(|| "好友".to_string());

        if let Some(peer) = self.clients.get(&peer_uid).map(|r| Arc::clone(r.value())) {
            {
                let mut g = peer.inner.lock().unwrap_or_else(|e| e.into_inner());
                if g.activity.room_id() == Some(rid) {
                    g.set_activity(&peer.activity_tag, SessionActivity::Idle);
                }
            }
            peer.send_json(&json!({
                "t": "peer_left",
                "uid": leaver_visible_uid,
                "nick": leaver_nick,
                "reason": reason,
            }));
        }
    }

    fn handle_relay(&self, session: &Arc<ClientSession>, t: &str, msg: &Value, raw_text: &str) {
        // Never allow clients to spoof server-originated moderation notices.
        if t == "v_bubble_moderated" || t == "v_note_moderated" {
            return;
        }
        if !session.consume_rate_token(self.config.rate_limit_per_sec, self.config.rate_limit_burst)
        {
            return;
        }
        let (uid, room_id_opt) = {
            let g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            (g.uid.clone(), g.activity.room_id().map(ToString::to_string))
        };
        let Some(room_id) = room_id_opt else {
            return;
        };

        let (peer_uid, free_chat_unlocked) = {
            if t == "v_plugin_invite_reply" {
                let accept = msg.get("accept").and_then(Value::as_bool).unwrap_or(false);
                let pid = msg
                    .get("pluginId")
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|s| !s.is_empty());
                if let Some(mut r) = self.rooms.get_mut(&room_id) {
                    if !r.contains(&uid) {
                        return;
                    }
                    if accept {
                        r.active_plugin_id = pid.map(ToString::to_string);
                    }
                    (r.peer_uid(&uid).to_string(), r.free_chat_unlocked)
                } else {
                    return;
                }
            } else if t == "v_plugin_exit" {
                if let Some(mut r) = self.rooms.get_mut(&room_id) {
                    if !r.contains(&uid) {
                        return;
                    }
                    r.active_plugin_id = None;
                    (r.peer_uid(&uid).to_string(), r.free_chat_unlocked)
                } else {
                    return;
                }
            } else if let Some(r) = self.rooms.get(&room_id) {
                if !r.contains(&uid) {
                    return;
                }
                (r.peer_uid(&uid).to_string(), r.free_chat_unlocked)
            } else {
                return;
            }
        };

        if t == "v_skin" {
            let now = now_unix_ms();
            let mut g = session.inner.lock().unwrap_or_else(|e| e.into_inner());
            if self.config.skin_cooldown_ms > 0
                && now.saturating_sub(g.last_skin_ms) < self.config.skin_cooldown_ms
            {
                return;
            }
            g.last_skin_ms = now;
            if let Some(app) = msg.get("appearance") {
                g.last_appearance = Some(app.clone());
            }
        }

        if t.starts_with("v_plugin_") && raw_text.len() > self.config.plugin_max_bytes {
            session.send_json(&json!({
                "t": "error",
                "code": "PLUGIN_PAYLOAD_TOO_LARGE",
                "msg": "联机技能数据包超过服务端上限",
            }));
            return;
        }

        let Some(peer) = self.clients.get(&peer_uid).map(|r| Arc::clone(r.value())) else {
            return;
        };

        // Strict stranger-phase allowlist and canonical text rewriting.
        if !free_chat_unlocked {
            match t {
                "v_bubble" => {
                    let preset_id = msg.get("presetId").and_then(Value::as_str).unwrap_or("").trim();
                    let Some(canonical_text) = stranger_preset_text(preset_id) else {
                        session.send_json(&json!({
                            "t": "error",
                            "code": "STRANGER_CHAT_LOCKED",
                            "msg": "陌生阶段仅支持预设短语，互加好友后解锁自由聊",
                        }));
                        return;
                    };
                    if peer.send_json(&json!({
                        "t": "v_bubble",
                        "presetId": preset_id,
                        "text": canonical_text,
                    })) {
                        self.messages_relayed.fetch_add(1, Ordering::Relaxed);
                    }
                    return;
                }
                "p_bubble" | "v_note" | "v_host_bubble" => {
                    session.send_json(&json!({
                        "t": "error",
                        "code": "STRANGER_CHAT_LOCKED",
                        "msg": "陌生阶段仅支持预设短语，互加好友后解锁自由聊",
                    }));
                    return;
                }
                "p_score_chunk" => {
                    return;
                }
                "p_invite" | "p_open" | "p_invite_reply" | "p_song" => {
                    let mut out = msg.clone();
                    if let Some(obj) = out.as_object_mut() {
                        obj.remove("pieceTitle");
                        obj.insert("isCustom".to_string(), json!(false));
                    }
                    if peer.send_json(&out) {
                        self.messages_relayed.fetch_add(1, Ordering::Relaxed);
                    }
                    return;
                }
                "v_skin" => {
                    let mut out = msg.clone();
                    if let Some(obj) = out.as_object_mut() {
                        if let Some(app) = obj.get("appearance").cloned() {
                            obj.insert(
                                "appearance".to_string(),
                                sanitize_anonymous_appearance(&app),
                            );
                        }
                    }
                    if peer.send_json(&out) {
                        self.messages_relayed.fetch_add(1, Ordering::Relaxed);
                    }
                    return;
                }
                "v_plugin_invite" => {
                    let skill_code = msg
                        .get("skillCode")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .trim();
                    if skill_code.is_empty() || !is_safe_stranger_token(skill_code) {
                        session.send_json(&json!({
                            "t": "error",
                            "code": "DEV_PLUGIN_FRIENDS_ONLY",
                            "msg": "开发版联机技能仅限好友间邀请",
                        }));
                        return;
                    }
                    if msg
                        .get("meta")
                        .is_some_and(|m| stranger_payload_contains_free_text(m, 0))
                    {
                        session.send_json(&json!({
                            "t": "error",
                            "code": "PLUGIN_STRANGER_TEXT_BLOCKED",
                            "msg": "陌生阶段联机技能不允许发送自由文本",
                        }));
                        return;
                    }
                    let mut out = msg.clone();
                    if let Some(obj) = out.as_object_mut() {
                        let plugin_id = obj
                            .get("pluginId")
                            .and_then(Value::as_str)
                            .unwrap_or("plugin")
                            .to_string();
                        let skill_name = obj
                            .get("skillName")
                            .and_then(Value::as_str)
                            .unwrap_or("");
                        if !is_safe_stranger_token(skill_name) {
                            obj.insert("skillName".to_string(), json!(plugin_id));
                        }
                    }
                    if peer.send_json(&out) {
                        self.messages_relayed.fetch_add(1, Ordering::Relaxed);
                    }
                    return;
                }
                "v_plugin_msg" => {
                    if msg
                        .get("payload")
                        .is_some_and(|p| stranger_payload_contains_free_text(p, 0))
                    {
                        session.send_json(&json!({
                            "t": "error",
                            "code": "PLUGIN_STRANGER_TEXT_BLOCKED",
                            "msg": "陌生阶段联机技能不允许发送自由文本",
                        }));
                        return;
                    }
                    if peer.send_raw_text(raw_text.to_string()) {
                        self.messages_relayed.fetch_add(1, Ordering::Relaxed);
                    }
                    return;
                }
                "v_plugin_exit" => {
                    let mut out = msg.clone();
                    if let Some(obj) = out.as_object_mut() {
                        if let Some(reason) = obj.get("reason").and_then(Value::as_str) {
                            if !is_safe_stranger_token(reason) {
                                obj.insert("reason".to_string(), json!("exit"));
                            }
                        }
                    }
                    if peer.send_json(&out) {
                        self.messages_relayed.fetch_add(1, Ordering::Relaxed);
                    }
                    return;
                }
                _ => {
                    if !is_allowed_stranger_passthrough(t) {
                        return;
                    }
                }
            }
        }

        // Optional keyword moderation on free chat bubbles / sticky notes
        if t == "v_bubble" || t == "p_bubble" || t == "v_note" {
            if let Some(orig) = msg.get("text").and_then(Value::as_str) {
                let (clean, flagged) = self.moderator.sanitize_text(orig);
                if flagged {
                    let mut out = msg.clone();
                    out["text"] = json!(clean);
                    peer.send_json(&out);
                    let mod_type = if t == "v_note" {
                        "v_note_moderated"
                    } else {
                        "v_bubble_moderated"
                    };
                    session.send_json(&json!({
                        "t": mod_type,
                        "text": clean,
                        "level": "l1",
                        "muted": false,
                    }));
                    self.messages_relayed.fetch_add(1, Ordering::Relaxed);
                    return;
                }
            }
        }

        if peer.send_raw_text(raw_text.to_string()) {
            self.messages_relayed.fetch_add(1, Ordering::Relaxed);
        }
    }
}

fn is_allowed_stranger_passthrough(t: &str) -> bool {
    matches!(
        t,
        "v_skin_parts_req"
            | "v_skin_parts_chunk"
            | "v_prop"
            | "v_key"
            | "v_pet_move"
            | "v_cursor"
            | "v_pet"
            | "v_pat"
            | "v_tail"
            | "v_boop"
            | "v_treat"
            | "v_yarn"
            | "v_focus_start"
            | "v_focus_stop"
            | "v_focus_hb"
            | "v_snap"
            | "v_piano_invite_cancel"
            | "v_game_invite"
            | "v_game_invite_cancel"
            | "v_game_invite_reply"
            | "v_plugin_invite_reply"
            | "v_plugin_invite_cancel"
            | "p_bye"
            | "p_go"
            | "p_hello"
            | "p_hello_ack"
            | "p_hit"
            | "p_hold_end"
            | "p_miss"
            | "p_pause"
            | "p_ready"
            | "p_result"
            | "p_setting_cancel"
            | "p_setting_req"
            | "p_setting_res"
            | "p_start"
    ) || t.starts_with("v_fish_")
        || t.starts_with("v_cafe_")
}

fn serialize_pending_req(req: &PendingFriendRequest) -> Value {
    json!({
        "reqId": req.req_id,
        "fromUid": req.from_uid,
        "fromNick": req.from_nick,
        "fromBreed": req.from_breed,
        "note": req.note,
        "createdAt": req.created_at,
    })
}

pub fn init_info_log(cfg: &RelayConfig) {
    info!(
        node_id = %cfg.node_id,
        bind = %cfg.bind_addr,
        ws_path = %cfg.ws_path,
        auth_required = cfg.access_key.is_some(),
        trusted_proxy_count = cfg.trusted_proxies.len(),
        register_timeout_secs = cfg.register_timeout_secs,
        ws_write_timeout_secs = cfg.ws_write_timeout_secs,
        persist = ?cfg.persist_path,
        blind_box_free_chat = cfg.blind_box_free_chat,
        skin_cooldown_ms = cfg.skin_cooldown_ms,
        "kurocat-visit-relay initialized"
    );
}
