use rand::rngs::OsRng;
use rand::Rng;
use std::time::{SystemTime, UNIX_EPOCH};

pub const UID_ALPHABET: &[u8] = b"23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const UID_DIGITS: &[u8] = b"23456789";
const UID_LETTERS: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ";

pub const STRANGER_PRESET_IDS: &[&str] = &["hi", "focus", "cute", "coffee", "piano", "bye"];

pub fn now_unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn is_valid_token(tok: &str) -> bool {
    let len = tok.len();
    (32..=64).contains(&len) && tok.bytes().all(|b| b.is_ascii_hexdigit())
}

pub fn generate_token() -> String {
    let mut bytes = [0u8; 16];
    OsRng.fill(&mut bytes);
    let mut out = String::with_capacity(32);
    for b in bytes {
        out.push_str(&format!("{b:02x}"));
    }
    out
}

pub fn generate_uid() -> String {
    let mut chars = [0u8; 7];
    for c in &mut chars {
        let idx = OsRng.gen_range(0..UID_ALPHABET.len());
        *c = UID_ALPHABET[idx];
    }
    if !chars.iter().any(|b| UID_DIGITS.contains(b)) {
        let pos = OsRng.gen_range(0..7);
        chars[pos] = UID_DIGITS[OsRng.gen_range(0..UID_DIGITS.len())];
    }
    if !chars.iter().any(|b| UID_LETTERS.contains(b)) {
        let mut pos = OsRng.gen_range(0..7);
        let digit_count = chars.iter().filter(|b| UID_DIGITS.contains(b)).count();
        if UID_DIGITS.contains(&chars[pos]) && digit_count == 1 {
            pos = (pos + 1) % 7;
        }
        chars[pos] = UID_LETTERS[OsRng.gen_range(0..UID_LETTERS.len())];
    }
    format!(
        "KC-{}",
        std::str::from_utf8(&chars).unwrap_or("7K9M3P2")
    )
}

pub fn generate_anon_uid() -> String {
    let mut chars = [0u8; 6];
    for c in &mut chars {
        let idx = OsRng.gen_range(0..UID_ALPHABET.len());
        *c = UID_ALPHABET[idx].to_ascii_lowercase();
    }
    format!("anon-{}", std::str::from_utf8(&chars).unwrap_or("kuro01"))
}

pub fn generate_room_id() -> String {
    let mut bytes = [0u8; 6];
    OsRng.fill(&mut bytes);
    let mut hex = String::with_capacity(12);
    for b in bytes {
        hex.push_str(&format!("{b:02x}"));
    }
    format!("rm-{hex}")
}

pub fn generate_req_id() -> String {
    let mut bytes = [0u8; 6];
    OsRng.fill(&mut bytes);
    let mut hex = String::with_capacity(12);
    for b in bytes {
        hex.push_str(&format!("{b:02x}"));
    }
    format!("fr-{hex}")
}

fn is_new_uid(s: &str) -> bool {
    let Some(body) = s.strip_prefix("KC-") else {
        return false;
    };
    body.len() == 7 && body.bytes().all(|b| UID_ALPHABET.contains(&b))
}

fn is_legacy_uid(s: &str) -> bool {
    let Some(body) = s.strip_prefix("KC-") else {
        return false;
    };
    body.len() == 6 && body.bytes().all(|b| b.is_ascii_digit())
}

pub fn is_vanity_uid(s: &str) -> bool {
    let len = s.len();
    if !(3..=20).contains(&len) {
        return false;
    }
    if s.starts_with("kc-") || s.starts_with("anon-") {
        return false;
    }
    let mut bytes = s.bytes();
    let Some(first) = bytes.next() else {
        return false;
    };
    if !first.is_ascii_lowercase() {
        return false;
    }
    bytes.all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_' || b == b'-')
}

pub fn is_valid_uid(uid: &str) -> bool {
    is_new_uid(uid) || is_legacy_uid(uid) || is_vanity_uid(uid)
}

pub fn normalize_uid(raw: &str) -> String {
    let trimmed: String = raw.chars().filter(|c| !c.is_whitespace()).collect();
    if trimmed.is_empty() {
        return String::new();
    }
    let upper = trimmed.to_ascii_uppercase();
    if is_new_uid(&upper) || is_legacy_uid(&upper) {
        return upper;
    }
    if upper.starts_with("KC") {
        let stripped = upper
            .strip_prefix("KC-")
            .or_else(|| upper.strip_prefix("KC"))
            .unwrap_or("")
            .replace('-', "");
        if stripped.len() == 7 && stripped.bytes().all(|b| UID_ALPHABET.contains(&b)) {
            return format!("KC-{stripped}");
        }
        if stripped.len() == 6 && stripped.bytes().all(|b| b.is_ascii_digit()) {
            return format!("KC-{stripped}");
        }
    }
    let no_dash = upper.replace('-', "");
    if no_dash.len() == 6 && no_dash.bytes().all(|b| b.is_ascii_digit()) {
        return format!("KC-{no_dash}");
    }
    if no_dash.len() == 7
        && no_dash.bytes().all(|b| UID_ALPHABET.contains(&b))
        && no_dash.bytes().any(|b| UID_DIGITS.contains(&b))
        && !trimmed.contains('_')
    {
        return format!("KC-{no_dash}");
    }
    let lower = trimmed.to_ascii_lowercase();
    if is_vanity_uid(&lower) {
        return lower;
    }
    upper
}

pub fn normalize_door_policy(raw: Option<&str>) -> String {
    match raw.map(|s| s.trim().to_ascii_lowercase()).as_deref() {
        Some("all") => "all".to_string(),
        Some("dnd") => "dnd".to_string(),
        _ => "friends".to_string(),
    }
}

pub fn normalize_vibe(raw: Option<&str>) -> String {
    let s = raw.unwrap_or("").trim().to_ascii_lowercase();
    match s.as_str() {
        "chill" | "study" => "chill".to_string(),
        "piano" => "piano".to_string(),
        "fishing" => "fishing".to_string(),
        "cafe" => "cafe".to_string(),
        _ => {
            if let Some(pid) = s.strip_prefix("plugin:") {
                if (2..=48).contains(&pid.len())
                    && pid
                        .bytes()
                        .next()
                        .is_some_and(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
                    && pid
                        .bytes()
                        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_' || b == b'-')
                {
                    return format!("plugin:{pid}");
                }
            }
            "any".to_string()
        }
    }
}

pub fn stranger_preset_text(preset_id: &str) -> Option<&'static str> {
    match preset_id.trim() {
        "hi" => Some("👋 哈喽！来一起陪坐摸鱼~"),
        "focus" => Some("📚 一起认真工作学习冲呀！"),
        "cute" => Some("✨ 你的小宠物太可爱啦！"),
        "coffee" => Some("☕ 休息一下喝口水吧~"),
        "piano" => Some("🎹 要不要一起弹首 4K 钢琴？"),
        "bye" => Some("👋 今天很开心，先撤啦~"),
        _ => None,
    }
}

pub fn is_valid_stranger_preset(preset_id: &str) -> bool {
    stranger_preset_text(preset_id).is_some()
}

pub fn is_safe_stranger_token(raw: &str) -> bool {
    let s = raw.trim();
    if s.is_empty() {
        return true;
    }
    if s.len() > 32 {
        return false;
    }
    let lower = s.to_ascii_lowercase();
    if lower.contains("://")
        || lower.contains("http")
        || lower.contains("www.")
        || lower.contains('@')
    {
        return false;
    }
    let mut digit_count = 0usize;
    for b in s.bytes() {
        if b.is_ascii_digit() {
            digit_count += 1;
        } else if !(b.is_ascii_alphabetic() || matches!(b, b'_' | b'-' | b':' | b'.')) {
            return false;
        }
    }
    digit_count < 6
}

pub fn stranger_payload_contains_free_text(val: &serde_json::Value, depth: usize) -> bool {
    if depth > 8 {
        return true;
    }
    match val {
        serde_json::Value::String(s) => !is_safe_stranger_token(s),
        serde_json::Value::Array(arr) => {
            arr.len() > 256
                || arr
                    .iter()
                    .any(|item| stranger_payload_contains_free_text(item, depth + 1))
        }
        serde_json::Value::Object(map) => {
            map.len() > 64
                || map.iter().any(|(k, v)| {
                    !is_safe_stranger_token(k) || stranger_payload_contains_free_text(v, depth + 1)
                })
        }
        _ => false,
    }
}

pub fn sanitize_anonymous_appearance(app: &serde_json::Value) -> serde_json::Value {
    let mut cloned = app.clone();
    if let Some(obj) = cloned.as_object_mut() {
        if let Some(name_tag) = obj.get_mut("nameTag").and_then(serde_json::Value::as_object_mut) {
            name_tag.remove("name");
        }
    }
    cloned
}

pub fn clamp_str(s: &str, max_chars: usize) -> String {
    s.trim().chars().take(max_chars).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uid_normalization_and_generation() {
        let uid = generate_uid();
        assert!(is_valid_uid(&uid), "generated uid {uid} should be valid");
        assert!(is_new_uid(&uid));
        assert_eq!(normalize_uid("kc7k9m3p2"), "KC-7K9M3P2");
        assert_eq!(normalize_uid("132118"), "KC-132118");
        assert_eq!(normalize_uid("KuroBoss"), "kuroboss");
        assert!(is_valid_uid("kuroboss"));
        assert!(!is_valid_uid("anon-1234"));
    }

    #[test]
    fn vibe_normalization() {
        assert_eq!(normalize_vibe(Some("study")), "chill");
        assert_eq!(normalize_vibe(Some("piano")), "piano");
        assert_eq!(normalize_vibe(Some("plugin:dual-gomoku")), "plugin:dual-gomoku");
        assert_eq!(normalize_vibe(Some("plugin:INVALID!")), "any");
        assert_eq!(normalize_vibe(None), "any");
    }

    #[test]
    fn stranger_preset_and_payload_guards() {
        assert_eq!(
            stranger_preset_text("hi"),
            Some("👋 哈喽！来一起陪坐摸鱼~")
        );
        assert!(stranger_preset_text("unknown").is_none());
        assert!(is_valid_stranger_preset("piano"));

        assert!(is_safe_stranger_token("turn_1:ready"));
        assert!(!is_safe_stranger_token("123456"));
        assert!(!is_safe_stranger_token("https://evil.test"));
        assert!(!is_safe_stranger_token("加我微信"));
        assert!(!is_safe_stranger_token("a@b.com"));

        assert!(!stranger_payload_contains_free_text(
            &serde_json::json!({ "move": "x1-y2", "score": 3 }),
            0
        ));
        assert!(stranger_payload_contains_free_text(
            &serde_json::json!({ "msg": "vx123456" }),
            0
        ));
        assert!(stranger_payload_contains_free_text(
            &serde_json::json!({ "bad key": 1 }),
            0
        ));

        let sanitized = sanitize_anonymous_appearance(&serde_json::json!({
            "collar": "blue",
            "nameTag": { "visible": true, "name": "vx998877" }
        }));
        assert_eq!(sanitized["collar"], "blue");
        assert_eq!(sanitized["nameTag"]["visible"], true);
        assert!(sanitized["nameTag"].get("name").is_none());
    }
}
