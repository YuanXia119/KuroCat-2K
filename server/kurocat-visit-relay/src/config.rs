use std::env;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::path::PathBuf;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum IpNet {
    V4 { addr: u32, mask: u32 },
    V6 { addr: u128, mask: u128 },
}

impl IpNet {
    pub fn parse(raw: &str) -> Option<Self> {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return None;
        }
        let (ip_str, prefix_opt) = match trimmed.split_once('/') {
            Some((ip, prefix)) => (ip.trim(), Some(prefix.trim())),
            None => (trimmed, None),
        };
        let ip: IpAddr = ip_str.parse().ok()?;
        match ip {
            IpAddr::V4(v4) => {
                let prefix = match prefix_opt {
                    Some(p) => p.parse::<u32>().ok()?,
                    None => 32,
                };
                if prefix > 32 {
                    return None;
                }
                let mask = if prefix == 0 {
                    0u32
                } else {
                    !0u32 << (32 - prefix)
                };
                Some(Self::V4 {
                    addr: u32::from(v4) & mask,
                    mask,
                })
            }
            IpAddr::V6(v6) => {
                let prefix = match prefix_opt {
                    Some(p) => p.parse::<u32>().ok()?,
                    None => 128,
                };
                if prefix > 128 {
                    return None;
                }
                let mask = if prefix == 0 {
                    0u128
                } else {
                    !0u128 << (128 - prefix)
                };
                Some(Self::V6 {
                    addr: u128::from(v6) & mask,
                    mask,
                })
            }
        }
    }

    pub fn contains(&self, ip: IpAddr) -> bool {
        match (self, ip) {
            (Self::V4 { addr, mask }, IpAddr::V4(v4)) => (u32::from(v4) & *mask) == *addr,
            (Self::V4 { addr, mask }, IpAddr::V6(v6)) => {
                if let Some(v4) = v6.to_ipv4_mapped() {
                    (u32::from(v4) & *mask) == *addr
                } else {
                    false
                }
            }
            (Self::V6 { addr, mask }, IpAddr::V6(v6)) => (u128::from(v6) & *mask) == *addr,
            (Self::V6 { addr, mask }, IpAddr::V4(v4)) => {
                let mapped = v4.to_ipv6_mapped();
                (u128::from(mapped) & *mask) == *addr
            }
        }
    }
}

fn default_trusted_proxies() -> Vec<IpNet> {
    vec![
        IpNet::V4 {
            addr: u32::from(Ipv4Addr::new(127, 0, 0, 0)),
            mask: !0u32 << 24,
        },
        IpNet::V6 {
            addr: u128::from(Ipv6Addr::LOCALHOST),
            mask: !0u128,
        },
    ]
}

#[derive(Debug, Clone)]
pub struct RelayConfig {
    pub bind_addr: SocketAddr,
    pub ws_path: String,
    pub node_id: String,
    pub public_region: String,
    pub access_key: Option<String>,
    pub trust_proxy_headers: bool,
    pub trusted_proxies: Vec<IpNet>,
    pub max_connections: usize,
    pub max_conn_per_ip: usize,
    pub max_msg_bytes: usize,
    pub outbound_queue_cap: usize,
    pub register_timeout_secs: u64,
    pub ws_write_timeout_secs: u64,
    pub rate_limit_per_sec: f64,
    pub rate_limit_burst: f64,
    pub skin_cooldown_ms: u64,
    pub plugin_max_bytes: usize,
    pub heartbeat_timeout_secs: u64,
    pub blind_box_free_chat: bool,
    pub persist_path: Option<PathBuf>,
    pub persist_flush_secs: u64,
    pub moderation_words_file: Option<PathBuf>,
    pub redirect_url: Option<String>,
    pub redirect_at_online: Option<usize>,
    pub admin_token: Option<String>,
}

impl Default for RelayConfig {
    fn default() -> Self {
        Self {
            bind_addr: SocketAddr::from(([0, 0, 0, 0], 8787)),
            ws_path: "/ws/visit".to_string(),
            node_id: "relay-main".to_string(),
            public_region: "self-hosted".to_string(),
            access_key: None,
            trust_proxy_headers: true,
            trusted_proxies: default_trusted_proxies(),
            max_connections: 20_000,
            max_conn_per_ip: 30,
            max_msg_bytes: 32_768,
            outbound_queue_cap: 128,
            register_timeout_secs: 10,
            ws_write_timeout_secs: 10,
            rate_limit_per_sec: 120.0,
            rate_limit_burst: 180.0,
            skin_cooldown_ms: 500,
            plugin_max_bytes: 8_192,
            heartbeat_timeout_secs: 65,
            blind_box_free_chat: false,
            persist_path: None,
            persist_flush_secs: 5,
            moderation_words_file: None,
            redirect_url: None,
            redirect_at_online: None,
            admin_token: None,
        }
    }
}

fn env_non_empty(key: &str) -> Option<String> {
    env::var(key)
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn env_parse<T: std::str::FromStr>(key: &str, default: T) -> T {
    env_non_empty(key)
        .and_then(|s| s.parse::<T>().ok())
        .unwrap_or(default)
}

fn env_bool(key: &str, default: bool) -> bool {
    match env_non_empty(key).map(|s| s.to_ascii_lowercase()).as_deref() {
        Some("1" | "true" | "yes" | "on") => true,
        Some("0" | "false" | "no" | "off") => false,
        _ => default,
    }
}

impl RelayConfig {
    pub fn is_trusted_proxy(&self, ip: IpAddr) -> bool {
        self.trusted_proxies.iter().any(|net| net.contains(ip))
    }

    pub fn from_env() -> Self {
        let mut cfg = Self::default();
        if let Some(raw) = env_non_empty("BIND_ADDR") {
            if let Ok(addr) = raw.parse::<SocketAddr>() {
                cfg.bind_addr = addr;
            }
        }
        if let Some(raw) = env_non_empty("WS_PATH") {
            cfg.ws_path = if raw.starts_with('/') {
                raw
            } else {
                format!("/{raw}")
            };
        }
        if let Some(v) = env_non_empty("NODE_ID") {
            cfg.node_id = v;
        }
        if let Some(v) = env_non_empty("PUBLIC_REGION") {
            cfg.public_region = v;
        }
        cfg.access_key = env_non_empty("RELAY_ACCESS_KEY");
        cfg.trust_proxy_headers = env_bool("TRUST_PROXY_HEADERS", cfg.trust_proxy_headers);
        if let Some(raw) = env_non_empty("TRUSTED_PROXIES") {
            cfg.trusted_proxies = raw.split(',').filter_map(IpNet::parse).collect();
        }
        cfg.max_connections = env_parse("MAX_CONNECTIONS", cfg.max_connections).max(2);
        cfg.max_conn_per_ip = env_parse("MAX_CONN_PER_IP", cfg.max_conn_per_ip).max(1);
        cfg.max_msg_bytes = env_parse("MAX_MSG_BYTES", cfg.max_msg_bytes).max(4096);
        cfg.outbound_queue_cap = env_parse("OUTBOUND_QUEUE_CAP", cfg.outbound_queue_cap).max(16);
        cfg.register_timeout_secs =
            env_parse("REGISTER_TIMEOUT_SECS", cfg.register_timeout_secs).max(2);
        cfg.ws_write_timeout_secs =
            env_parse("WS_WRITE_TIMEOUT_SECS", cfg.ws_write_timeout_secs).max(2);
        cfg.rate_limit_per_sec = env_parse("RATE_LIMIT_PER_SEC", cfg.rate_limit_per_sec).max(1.0);
        cfg.rate_limit_burst = env_parse("RATE_LIMIT_BURST", cfg.rate_limit_burst).max(10.0);
        cfg.skin_cooldown_ms = env_parse("SKIN_COOLDOWN_MS", cfg.skin_cooldown_ms);
        cfg.plugin_max_bytes = env_parse("PLUGIN_MAX_BYTES", cfg.plugin_max_bytes).max(512);
        cfg.heartbeat_timeout_secs =
            env_parse("HEARTBEAT_TIMEOUT_SECS", cfg.heartbeat_timeout_secs).max(15);
        cfg.blind_box_free_chat = env_bool("BLIND_BOX_FREE_CHAT", cfg.blind_box_free_chat);
        cfg.persist_path = env_non_empty("PERSIST_PATH").map(PathBuf::from);
        cfg.persist_flush_secs = env_parse("PERSIST_FLUSH_SECS", cfg.persist_flush_secs).max(1);
        cfg.moderation_words_file = env_non_empty("MODERATION_WORDS_FILE").map(PathBuf::from);
        cfg.redirect_url = env_non_empty("REDIRECT_URL");
        cfg.redirect_at_online =
            env_non_empty("REDIRECT_AT_ONLINE").and_then(|s| s.parse::<usize>().ok());
        cfg.admin_token = env_non_empty("ADMIN_TOKEN");
        cfg
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ipnet_parses_and_matches_v4_v6_and_mapped() {
        let loopback = IpNet::parse("127.0.0.0/8").unwrap();
        assert!(loopback.contains("127.0.0.1".parse().unwrap()));
        assert!(loopback.contains("::ffff:127.0.0.1".parse().unwrap()));
        assert!(!loopback.contains("10.0.0.1".parse().unwrap()));

        let single_v4 = IpNet::parse("203.0.113.5").unwrap();
        assert!(single_v4.contains("203.0.113.5".parse().unwrap()));
        assert!(!single_v4.contains("203.0.113.6".parse().unwrap()));

        let v6_lo = IpNet::parse("::1/128").unwrap();
        assert!(v6_lo.contains("::1".parse().unwrap()));
        assert!(!v6_lo.contains("::2".parse().unwrap()));

        let all_v4 = IpNet::parse("0.0.0.0/0").unwrap();
        assert!(all_v4.contains("198.51.100.1".parse().unwrap()));
        assert!(IpNet::parse("10.0.0.1/33").is_none());
        assert!(IpNet::parse("::1/129").is_none());
    }
}
