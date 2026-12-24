use crate::protocol::now_unix_ms;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::ffi::OsString;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use tracing::{info, warn};

pub const CURRENT_SNAPSHOT_VERSION: u8 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IdentityRecord {
    pub uid: String,
    pub token: String,
    pub nick: String,
    pub breed: String,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingFriendRequest {
    pub req_id: String,
    pub from_uid: String,
    pub from_nick: String,
    pub from_breed: String,
    pub note: String,
    pub created_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PersistSnapshot {
    #[serde(default = "default_version")]
    pub version: u8,
    #[serde(default)]
    pub identities: HashMap<String, IdentityRecord>,
    #[serde(default)]
    pub friendships: HashMap<String, Vec<String>>,
    #[serde(default)]
    pub pending_friend_reqs: HashMap<String, Vec<PendingFriendRequest>>,
}

fn default_version() -> u8 {
    CURRENT_SNAPSHOT_VERSION
}

fn append_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = OsString::from(
        path.file_name()
            .unwrap_or_else(|| std::ffi::OsStr::new("relay-state.json")),
    );
    name.push(suffix);
    match path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join(name),
        _ => PathBuf::from(name),
    }
}

pub fn tmp_path_for(path: &Path) -> PathBuf {
    append_suffix(path, ".tmp")
}

pub fn bak_path_for(path: &Path) -> PathBuf {
    append_suffix(path, ".bak")
}

fn parse_and_validate(raw: &str) -> Result<PersistSnapshot, String> {
    let snap = serde_json::from_str::<PersistSnapshot>(raw)
        .map_err(|e| format!("invalid snapshot JSON: {e}"))?;
    if snap.version == 0 || snap.version > CURRENT_SNAPSHOT_VERSION {
        return Err(format!(
            "unsupported snapshot version {} (expected 1..={CURRENT_SNAPSHOT_VERSION})",
            snap.version
        ));
    }
    Ok(snap)
}

pub fn verify_persist_dir_writable(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| {
                format!(
                    "failed to create snapshot directory {}: {e}",
                    parent.display()
                )
            })?;
        }
    }
    let probe_path = append_suffix(path, ".write-check");
    let mut file = File::create(&probe_path).map_err(|e| {
        format!(
            "snapshot directory is not writable (probe {}): {e}",
            probe_path.display()
        )
    })?;
    file.write_all(b"ok")
        .and_then(|_| file.flush())
        .map_err(|e| format!("failed to write snapshot probe {}: {e}", probe_path.display()))?;
    drop(file);
    if let Err(e) = fs::remove_file(&probe_path) {
        return Err(format!(
            "failed to clean up snapshot probe {}: {e}",
            probe_path.display()
        ));
    }
    Ok(())
}

pub fn load_snapshot_checked(path: &Path) -> Result<PersistSnapshot, String> {
    let bak_path = bak_path_for(path);
    let main_exists = path.exists();
    let bak_exists = bak_path.exists();

    if main_exists {
        let main_res = fs::read_to_string(path)
            .map_err(|e| format!("unable to read snapshot {}: {e}", path.display()))
            .and_then(|raw| parse_and_validate(&raw));
        match main_res {
            Ok(snap) => {
                info!(
                    identities = snap.identities.len(),
                    friendships = snap.friendships.len(),
                    pending_reqs = snap.pending_friend_reqs.len(),
                    path = %path.display(),
                    "loaded relay snapshot"
                );
                return Ok(snap);
            }
            Err(main_err) => {
                if bak_exists {
                    let bak_res = fs::read_to_string(&bak_path)
                        .map_err(|e| format!("unable to read backup {}: {e}", bak_path.display()))
                        .and_then(|raw| parse_and_validate(&raw));
                    match bak_res {
                        Ok(snap) => {
                            let corrupt_path =
                                append_suffix(path, &format!(".corrupt.{}", now_unix_ms()));
                            let _ = fs::rename(path, &corrupt_path);
                            if let Err(copy_err) = fs::copy(&bak_path, path) {
                                warn!(
                                    path = %path.display(),
                                    bak = %bak_path.display(),
                                    error = %copy_err,
                                    "restored snapshot in memory from backup but failed to rewrite main file"
                                );
                            }
                            warn!(
                                path = %path.display(),
                                corrupt = %corrupt_path.display(),
                                bak = %bak_path.display(),
                                error = %main_err,
                                "main snapshot corrupt; recovered from backup"
                            );
                            return Ok(snap);
                        }
                        Err(bak_err) => {
                            return Err(format!(
                                "main snapshot {} failed ({main_err}) and backup {} failed ({bak_err}); refusing to start empty",
                                path.display(),
                                bak_path.display()
                            ));
                        }
                    }
                }
                return Err(format!(
                    "snapshot {} failed ({main_err}) and no valid backup exists; refusing to start empty",
                    path.display()
                ));
            }
        }
    }

    if bak_exists {
        let bak_raw = fs::read_to_string(&bak_path)
            .map_err(|e| format!("unable to read backup {}: {e}", bak_path.display()))?;
        let snap = parse_and_validate(&bak_raw)
            .map_err(|e| format!("backup snapshot {} invalid ({e}); refusing to start empty", bak_path.display()))?;
        fs::copy(&bak_path, path).map_err(|e| {
            format!(
                "recovered backup {} but failed to restore {}: {e}",
                bak_path.display(),
                path.display()
            )
        })?;
        warn!(
            path = %path.display(),
            bak = %bak_path.display(),
            "main snapshot missing; recovered from backup"
        );
        return Ok(snap);
    }

    Ok(PersistSnapshot {
        version: CURRENT_SNAPSHOT_VERSION,
        ..Default::default()
    })
}

pub fn save_snapshot_atomic(path: &Path, snapshot: &PersistSnapshot) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }
    let tmp_path = tmp_path_for(path);
    let bak_path = bak_path_for(path);
    let bytes = serde_json::to_vec(snapshot)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;

    {
        let mut f = File::create(&tmp_path)?;
        f.write_all(&bytes)?;
        f.flush()?;
        let _ = f.sync_all();
    }

    #[cfg(windows)]
    {
        let had_orig = path.exists();
        if had_orig {
            if bak_path.exists() {
                let _ = fs::remove_file(&bak_path);
            }
            if let Err(err) = fs::rename(path, &bak_path) {
                let _ = fs::remove_file(&tmp_path);
                return Err(err);
            }
        }
        if let Err(err) = fs::rename(&tmp_path, path) {
            if had_orig && bak_path.exists() {
                let _ = fs::rename(&bak_path, path);
            }
            let _ = fs::remove_file(&tmp_path);
            return Err(err);
        }
        // Keep `bak_path` as the rolling last-known-good backup.
        Ok(())
    }

    #[cfg(not(windows))]
    {
        if path.exists() {
            let _ = fs::copy(path, &bak_path);
        }
        fs::rename(&tmp_path, path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "kurocat_persist_test_{tag}_{}_{}",
            std::process::id(),
            now_unix_ms()
        ));
        let _ = fs::create_dir_all(&dir);
        dir
    }

    #[test]
    fn suffix_paths_preserve_full_filename() {
        let p = Path::new("/data/relay.state.json");
        assert_eq!(tmp_path_for(p), Path::new("/data/relay.state.json.tmp"));
        assert_eq!(bak_path_for(p), Path::new("/data/relay.state.json.bak"));
    }

    #[test]
    fn saves_rolling_bak_recovers_missing_and_rejects_corrupt_without_bak() {
        let dir = temp_dir("recover");
        let path = dir.join("relay-state.json");
        verify_persist_dir_writable(&path).unwrap();

        let mut snap1 = PersistSnapshot {
            version: CURRENT_SNAPSHOT_VERSION,
            ..Default::default()
        };
        snap1.identities.insert(
            "KC-2A3B4C5".to_string(),
            IdentityRecord {
                uid: "KC-2A3B4C5".to_string(),
                token: "0123456789abcdef0123456789abcdef".to_string(),
                nick: "V1".to_string(),
                breed: "black".to_string(),
                updated_at: 1,
            },
        );
        save_snapshot_atomic(&path, &snap1).unwrap();

        let mut snap2 = snap1.clone();
        snap2.identities.get_mut("KC-2A3B4C5").unwrap().nick = "V2".to_string();
        save_snapshot_atomic(&path, &snap2).unwrap();
        assert!(bak_path_for(&path).exists());

        // Main file missing -> recover from bak
        fs::remove_file(&path).unwrap();
        let recovered = load_snapshot_checked(&path).unwrap();
        assert_eq!(recovered.identities["KC-2A3B4C5"].nick, "V1");
        assert!(path.exists());

        // Corrupt main with no bak -> error and preserve corrupt file
        fs::remove_file(bak_path_for(&path)).unwrap();
        fs::write(&path, "{broken-json").unwrap();
        assert!(load_snapshot_checked(&path).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "{broken-json");

        let _ = fs::remove_dir_all(&dir);
    }
}
