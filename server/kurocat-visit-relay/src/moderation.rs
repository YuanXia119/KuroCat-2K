use std::fs;
use std::path::Path;
use tracing::{info, warn};

#[derive(Debug, Clone, Default)]
pub struct Moderator {
    words: Vec<String>,
}

impl Moderator {
    pub fn disabled() -> Self {
        Self { words: Vec::new() }
    }

    pub fn from_file(path: Option<&Path>) -> Self {
        let Some(p) = path else {
            return Self::disabled();
        };
        match fs::read_to_string(p) {
            Ok(raw) => {
                let words: Vec<String> = raw
                    .lines()
                    .map(|l| l.trim())
                    .filter(|l| !l.is_empty() && !l.starts_with('#'))
                    .map(|l| l.to_lowercase())
                    .collect();
                info!(count = words.len(), path = %p.display(), "loaded moderation word list");
                Self { words }
            }
            Err(err) => {
                warn!(path = %p.display(), error = %err, "failed to load moderation words; running with filter disabled");
                Self::disabled()
            }
        }
    }

    pub fn is_flagged(&self, text: &str) -> bool {
        if self.words.is_empty() || text.is_empty() {
            return false;
        }
        let lower = text.to_lowercase();
        self.words.iter().any(|w| lower.contains(w.as_str()))
    }

    pub fn sanitize_nick(&self, nick: &str) -> (String, bool) {
        if self.is_flagged(nick) {
            ("小喵喵".to_string(), true)
        } else {
            (nick.to_string(), false)
        }
    }

    pub fn sanitize_text(&self, text: &str) -> (String, bool) {
        if self.is_flagged(text) {
            ("喵喵喵~".to_string(), true)
        } else {
            (text.to_string(), false)
        }
    }
}
