use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, VecDeque};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
#[cfg(not(windows))]
use std::sync::atomic::AtomicUsize;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const MAX_STORED_DAYS: usize = 120;
const FLUSH_INTERVAL_SECS: u64 = 60;
const LIVE_WINDOW_MS: u64 = 60_000;
const LIVE_BURST_WINDOW_MS: u64 = 10_000;
const FOCUS_BREAK_IDLE_MS: u64 = 5 * 60 * 1000;
const MAX_LIVE_SAMPLES: usize = 4096;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LocalClock {
    pub year: i32,
    pub month: u32,
    pub day: u32,
    pub hour: usize,
    pub minute: u32,
    /// ISO weekday: 1 = Monday .. 7 = Sunday
    pub weekday: u8,
}

impl LocalClock {
    pub fn date_iso(self) -> String {
        format!("{:04}-{:02}-{:02}", self.year, self.month, self.day)
    }

    pub fn hhmm(self) -> String {
        format!("{:02}:{:02}", self.hour, self.minute)
    }

    pub fn minutes_of_day(self) -> u32 {
        (self.hour as u32) * 60 + self.minute
    }
}

#[cfg(windows)]
pub fn now_local_clock() -> LocalClock {
    #[repr(C)]
    struct SystemTimeWin {
        year: u16,
        month: u16,
        day_of_week: u16,
        day: u16,
        hour: u16,
        minute: u16,
        second: u16,
        milliseconds: u16,
    }
    extern "system" {
        fn GetLocalTime(lp_system_time: *mut SystemTimeWin);
    }
    let mut st = SystemTimeWin {
        year: 1970,
        month: 1,
        day_of_week: 0,
        day: 1,
        hour: 0,
        minute: 0,
        second: 0,
        milliseconds: 0,
    };
    unsafe {
        GetLocalTime(&mut st);
    }
    let iso_weekday = match st.day_of_week {
        0 => 7,
        d @ 1..=6 => d as u8,
        _ => 1,
    };
    LocalClock {
        year: st.year as i32,
        month: (st.month as u32).clamp(1, 12),
        day: (st.day as u32).clamp(1, 31),
        hour: (st.hour as usize).min(23),
        minute: (st.minute as u32).min(59),
        weekday: iso_weekday,
    }
}

#[cfg(not(windows))]
pub fn now_local_clock() -> LocalClock {
    #[repr(C)]
    struct Tm {
        tm_sec: i32,
        tm_min: i32,
        tm_hour: i32,
        tm_mday: i32,
        tm_mon: i32,
        tm_year: i32,
        tm_wday: i32,
        tm_yday: i32,
        tm_isdst: i32,
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        tm_gmtoff: isize,
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        tm_zone: *const std::ffi::c_char,
    }
    extern "C" {
        fn time(t: *mut i64) -> i64;
        fn localtime_r(timep: *const i64, result: *mut Tm) -> *mut Tm;
    }
    let now_ts = unsafe { time(std::ptr::null_mut()) };
    let mut tm = Tm {
        tm_sec: 0,
        tm_min: 0,
        tm_hour: 0,
        tm_mday: 1,
        tm_mon: 0,
        tm_year: 70,
        tm_wday: 0,
        tm_yday: 0,
        tm_isdst: 0,
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        tm_gmtoff: 0,
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        tm_zone: std::ptr::null(),
    };
    let ptr = unsafe { localtime_r(&now_ts, &mut tm) };
    if ptr.is_null() {
        return LocalClock {
            year: 1970,
            month: 1,
            day: 1,
            hour: 0,
            minute: 0,
            weekday: 4,
        };
    }
    let iso_weekday = match tm.tm_wday {
        0 => 7,
        d @ 1..=6 => d as u8,
        _ => 1,
    };
    LocalClock {
        year: tm.tm_year + 1900,
        month: ((tm.tm_mon + 1).clamp(1, 12)) as u32,
        day: (tm.tm_mday.clamp(1, 31)) as u32,
        hour: (tm.tm_hour.clamp(0, 23)) as usize,
        minute: (tm.tm_min.clamp(0, 59)) as u32,
        weekday: iso_weekday,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DayActivityRecord {
    #[serde(default = "zero_hours")]
    pub hourly_keys: [u32; 24],
    #[serde(default = "zero_hours")]
    pub hourly_clicks: [u32; 24],
    #[serde(default)]
    pub clock_out_at: Option<String>,
    #[serde(default)]
    pub auto_reminded: bool,
}

fn zero_hours() -> [u32; 24] {
    [0u32; 24]
}

impl Default for DayActivityRecord {
    fn default() -> Self {
        Self {
            hourly_keys: [0u32; 24],
            hourly_clicks: [0u32; 24],
            clock_out_at: None,
            auto_reminded: false,
        }
    }
}

impl DayActivityRecord {
    pub fn total_keys(&self) -> u64 {
        self.hourly_keys.iter().map(|&v| v as u64).sum()
    }

    pub fn total_clicks(&self) -> u64 {
        self.hourly_clicks.iter().map(|&v| v as u64).sum()
    }

    pub fn peak_hour(&self) -> usize {
        let mut best_h = 0usize;
        let mut best_v = 0u32;
        for (h, &v) in self.hourly_keys.iter().enumerate() {
            if v > best_v {
                best_v = v;
                best_h = h;
            }
        }
        best_h
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkdayConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_clock_out_time")]
    pub clock_out_time: String,
    #[serde(default)]
    pub auto_open: bool,
}

fn default_clock_out_time() -> String {
    "18:00".to_string()
}

impl Default for WorkdayConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            clock_out_time: default_clock_out_time(),
            auto_open: false,
        }
    }
}

pub fn normalize_hhmm(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    let mut parts = trimmed.split(':');
    let h = parts.next()?.trim().parse::<u32>().ok()?;
    let m = parts.next()?.trim().parse::<u32>().ok()?;
    if parts.next().is_some() || h > 23 || m > 59 {
        return None;
    }
    Some(format!("{:02}:{:02}", h, m))
}

fn parse_hhmm_minutes(hhmm: &str) -> Option<u32> {
    let mut parts = hhmm.trim().split(':');
    let h = parts.next()?.parse::<u32>().ok()?;
    let m = parts.next()?.parse::<u32>().ok()?;
    if h > 23 || m > 59 {
        return None;
    }
    Some(h * 60 + m)
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct ActivityDiskData {
    #[serde(default = "schema_v1")]
    schema_version: u32,
    #[serde(default)]
    workday: WorkdayConfig,
    #[serde(default)]
    days: BTreeMap<String, DayActivityRecord>,
}

fn schema_v1() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyActivitySnapshot {
    pub date: String,
    pub total_keys: u64,
    pub total_clicks: u64,
    pub hourly_keys: [u32; 24],
    pub hourly_clicks: [u32; 24],
    pub peak_hour: usize,
    pub clock_out_at: Option<String>,
    pub personal_rank: usize,
    pub personal_rank_total_days: usize,
    pub best_keys: u64,
    pub is_new_record: bool,
    pub streak_days: usize,
    pub tracking_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyHistorySummary {
    pub date: String,
    pub total_keys: u64,
    pub total_clicks: u64,
    pub clock_out_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkdayReminderDue {
    pub date: String,
    pub clock_out_time: String,
    pub auto_open: bool,
    pub total_keys: u64,
    pub total_clicks: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveActivityState {
    pub keys_last_10s: u32,
    pub keys_last_60s: u32,
    pub clicks_last_60s: u32,
    /// Desensitized typing pace (keys per minute), never includes key codes or characters.
    pub cpm: u32,
    /// Continuous focus streak in seconds (resets after 5 minutes of inactivity).
    pub active_session_secs: u64,
    /// Seconds elapsed since the last observed keyboard or mouse input.
    pub idle_secs: u64,
    pub today_keys: u64,
    pub today_clicks: u64,
    pub tracking_enabled: bool,
}

#[derive(Debug, Default)]
struct LiveRhythmTracker {
    key_ts_ms: VecDeque<u64>,
    click_ts_ms: VecDeque<u64>,
    session_start_ms: Option<u64>,
    last_input_ms: Option<u64>,
}

impl LiveRhythmTracker {
    fn prune(&mut self, now_ms: u64) {
        let cutoff = now_ms.saturating_sub(LIVE_WINDOW_MS);
        while self.key_ts_ms.front().is_some_and(|&t| t < cutoff) {
            self.key_ts_ms.pop_front();
        }
        while self.click_ts_ms.front().is_some_and(|&t| t < cutoff) {
            self.click_ts_ms.pop_front();
        }
        if let Some(last) = self.last_input_ms {
            if now_ms.saturating_sub(last) >= FOCUS_BREAK_IDLE_MS {
                self.session_start_ms = None;
            }
        }
    }

    fn touch_session(&mut self, now_ms: u64) {
        match self.last_input_ms {
            Some(last) if now_ms.saturating_sub(last) < FOCUS_BREAK_IDLE_MS => {
                if self.session_start_ms.is_none() {
                    self.session_start_ms = Some(last);
                }
            }
            _ => {
                self.session_start_ms = Some(now_ms);
            }
        }
        self.last_input_ms = Some(now_ms);
    }

    fn record_key(&mut self, now_ms: u64) {
        self.prune(now_ms);
        self.touch_session(now_ms);
        if self.key_ts_ms.len() >= MAX_LIVE_SAMPLES {
            self.key_ts_ms.pop_front();
        }
        self.key_ts_ms.push_back(now_ms);
    }

    fn record_click(&mut self, now_ms: u64) {
        self.prune(now_ms);
        self.touch_session(now_ms);
        if self.click_ts_ms.len() >= MAX_LIVE_SAMPLES {
            self.click_ts_ms.pop_front();
        }
        self.click_ts_ms.push_back(now_ms);
    }

    fn snapshot(&mut self, now_ms: u64, today_keys: u64, today_clicks: u64) -> LiveActivityState {
        self.prune(now_ms);
        let burst_cutoff = now_ms.saturating_sub(LIVE_BURST_WINDOW_MS);
        let keys_last_10s = self.key_ts_ms.iter().rev().take_while(|&&t| t >= burst_cutoff).count() as u32;
        let keys_last_60s = self.key_ts_ms.len() as u32;
        let clicks_last_60s = self.click_ts_ms.len() as u32;
        let cpm = if keys_last_10s >= 4 {
            keys_last_60s.max(keys_last_10s.saturating_mul(6))
        } else {
            keys_last_60s
        };
        let idle_secs = self
            .last_input_ms
            .map(|last| now_ms.saturating_sub(last) / 1000)
            .unwrap_or(0);
        let active_session_secs = match (self.session_start_ms, self.last_input_ms) {
            (Some(start), Some(last)) if now_ms.saturating_sub(last) < FOCUS_BREAK_IDLE_MS => {
                now_ms.saturating_sub(start) / 1000
            }
            _ => 0,
        };
        LiveActivityState {
            keys_last_10s,
            keys_last_60s,
            clicks_last_60s,
            cpm,
            active_session_secs,
            idle_secs,
            today_keys,
            today_clicks,
            tracking_enabled: is_tracking_enabled(),
        }
    }
}

struct RuntimeState {
    data: ActivityDiskData,
    dirty: bool,
    last_flush: Instant,
    origin: Instant,
    rhythm: LiveRhythmTracker,
}

static TRACKING_ENABLED: AtomicBool = AtomicBool::new(false);
static RUNTIME: OnceLock<Mutex<RuntimeState>> = OnceLock::new();
static LAST_TICK_EMIT_MS: AtomicU64 = AtomicU64::new(0);
/// Lock-free minute bucket of the most recent non-password keyboard or mouse interaction.
/// Stores only epoch-minute integers (zero keystroke contents, zero disk writes on input).
static LAST_INPUT_EPOCH_MIN: AtomicU64 = AtomicU64::new(0);
static DAILY_UPTIME: OnceLock<Mutex<DailyUptimeState>> = OnceLock::new();
const DAILY_UPTIME_FILE: &str = ".daily-uptime";
#[cfg(not(windows))]
static WRITE_SEQ: AtomicUsize = AtomicUsize::new(0);

fn current_epoch_min() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() / 60)
        .unwrap_or(0)
}

#[inline]
fn mark_recent_input_minute() {
    let m = current_epoch_min();
    if m > 0 {
        LAST_INPUT_EPOCH_MIN.store(m, Ordering::Relaxed);
    }
}

#[derive(Debug, Clone)]
struct DailyUptimeState {
    date_iso: String,
    open_min: u16,
    active_min: u16,
    last_tick_epoch_min: u64,
    last_saved_open_min: u16,
    last_saved_date: String,
}

impl DailyUptimeState {
    fn parse_line(raw: &str, expected_date: &str) -> Option<(u16, u16)> {
        let mut parts = raw.trim().split(',');
        let d = parts.next()?.trim();
        if d != expected_date {
            return None;
        }
        let open_m = parts.next()?.trim().parse::<u16>().ok()?.min(1440);
        let active_m = parts.next()?.trim().parse::<u16>().ok()?.min(open_m);
        Some((open_m, active_m))
    }

    fn load_in(dir: &Path, today_iso: &str, now_epoch_min: u64) -> Self {
        let p = dir.join(DAILY_UPTIME_FILE);
        let (open_min, active_min) = fs::read_to_string(&p)
            .ok()
            .and_then(|s| Self::parse_line(&s, today_iso))
            .unwrap_or((0, 0));
        Self {
            date_iso: today_iso.to_string(),
            open_min,
            active_min,
            last_tick_epoch_min: now_epoch_min,
            last_saved_open_min: open_min,
            last_saved_date: today_iso.to_string(),
        }
    }

    fn advance(&mut self, today_iso: &str, now_epoch_min: u64, last_input_min: u64) {
        if self.date_iso != today_iso {
            self.date_iso = today_iso.to_string();
            self.open_min = 0;
            self.active_min = 0;
            self.last_tick_epoch_min = now_epoch_min;
            return;
        }
        if now_epoch_min <= self.last_tick_epoch_min {
            return;
        }
        let prev_min = self.last_tick_epoch_min;
        let raw_delta = now_epoch_min - prev_min;
        // Clamp per-tick delta to <= 2 minutes so OS sleep/hibernate never inflates open_min.
        let delta = raw_delta.min(2) as u16;
        self.open_min = self.open_min.saturating_add(delta).min(1440);
        if last_input_min >= prev_min && last_input_min <= now_epoch_min && last_input_min > 0 {
            self.active_min = self.active_min.saturating_add(delta).min(self.open_min);
        }
        self.last_tick_epoch_min = now_epoch_min;
    }

    fn persist_if_needed(&mut self, dir: &Path, force: bool) {
        let need = force
            || self.last_saved_date != self.date_iso
            || self.open_min.saturating_sub(self.last_saved_open_min) >= 5;
        if !need {
            return;
        }
        let line = format!("{},{},{}", self.date_iso, self.open_min, self.active_min);
        let path = dir.join(DAILY_UPTIME_FILE);
        if crate::config::write_file_safely(&path, line.as_bytes()).is_ok() {
            self.last_saved_open_min = self.open_min;
            self.last_saved_date = self.date_iso.clone();
        }
    }
}

fn daily_uptime_mutex() -> &'static Mutex<DailyUptimeState> {
    DAILY_UPTIME.get_or_init(|| {
        let today = now_local_clock().date_iso();
        let now_m = current_epoch_min();
        Mutex::new(DailyUptimeState::load_in(
            &crate::config::app_data_dir(),
            &today,
            now_m,
        ))
    })
}

/// Called every ~60s by the updater sleep loop to accumulate local daily open & active minutes.
/// Zero keystroke content is stored or transmitted; sleep/hibernate gaps are clamped.
pub fn tick_daily_uptime() {
    let today = now_local_clock().date_iso();
    let now_m = current_epoch_min();
    let last_in = LAST_INPUT_EPOCH_MIN.load(Ordering::Relaxed);
    if let Ok(mut st) = daily_uptime_mutex().lock() {
        st.advance(&today, now_m, last_in);
        st.persist_if_needed(&crate::config::app_data_dir(), false);
    }
}

/// Returns compact `<open_min>,<active_min>` string (local-only; not sent to upstream servers in KuroCat-2K).
pub fn get_daily_uptime_header() -> String {
    let today = now_local_clock().date_iso();
    let now_m = current_epoch_min();
    let last_in = LAST_INPUT_EPOCH_MIN.load(Ordering::Relaxed);
    let Ok(mut st) = daily_uptime_mutex().lock() else {
        return String::new();
    };
    st.advance(&today, now_m, last_in);
    st.persist_if_needed(&crate::config::app_data_dir(), true);
    format!("{},{}", st.open_min, st.active_min)
}

pub fn activity_stats_path() -> PathBuf {
    crate::config::app_data_dir().join("activity_stats.json")
}

fn backup_path(path: &Path) -> PathBuf {
    let mut os = path.as_os_str().to_os_string();
    os.push(".bak");
    PathBuf::from(os)
}

fn load_disk_from(path: &Path) -> ActivityDiskData {
    for candidate in [path.to_path_buf(), backup_path(path)] {
        if let Ok(raw) = fs::read_to_string(&candidate) {
            if let Ok(mut parsed) = serde_json::from_str::<ActivityDiskData>(&raw) {
                parsed.workday.clock_out_time = normalize_hhmm(&parsed.workday.clock_out_time)
                    .unwrap_or_else(default_clock_out_time);
                return parsed;
            }
        }
    }
    ActivityDiskData {
        schema_version: 1,
        workday: WorkdayConfig::default(),
        days: BTreeMap::new(),
    }
}

fn write_bytes_in_place(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut f = fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(path)?;
    f.write_all(bytes)?;
    let _ = f.sync_all();
    Ok(())
}

fn save_disk_atomic(path: &Path, data: &ActivityDiskData) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create activity dir: {e}"))?;
    }
    let json = serde_json::to_string_pretty(data)
        .map_err(|e| format!("Failed to serialize activity stats: {e}"))?;
    let bak = backup_path(path);
    // Persist verified `.bak` in-place BEFORE updating the primary file so crash recovery is intact.
    if let Ok(prev_bytes) = fs::read(path) {
        if serde_json::from_slice::<ActivityDiskData>(&prev_bytes).is_ok() {
            let _ = write_bytes_in_place(&bak, &prev_bytes);
        }
    }

    // On Windows (#295), overwrite in-place once `.bak` is synced on disk: avoids creating `.tmp`
    // files and calling `MoveFileExW(MOVEFILE_REPLACE_EXISTING)`, which some third-party recycle-bin
    // / anti-delete minifilter drivers intercept and route into `$Recycle.Bin`.
    #[cfg(windows)]
    {
        write_bytes_in_place(path, json.as_bytes())
            .map_err(|e| format!("Failed to write activity file: {e}"))?;
        if !bak.exists() {
            let _ = write_bytes_in_place(&bak, json.as_bytes());
        }
        return Ok(());
    }

    #[cfg(not(windows))]
    {
        let seq = WRITE_SEQ.fetch_add(1, Ordering::Relaxed);
        let mut tmp_os = path.as_os_str().to_os_string();
        tmp_os.push(format!(".{}.{seq}.tmp", std::process::id()));
        let tmp = PathBuf::from(tmp_os);
        {
            let mut f = fs::File::create(&tmp).map_err(|e| format!("Failed to create tmp: {e}"))?;
            f.write_all(json.as_bytes())
                .map_err(|e| format!("Failed to write tmp: {e}"))?;
            let _ = f.sync_all();
        }
        if fs::rename(&tmp, path).is_err() {
            write_bytes_in_place(path, json.as_bytes())
                .map_err(|e| format!("Failed to write activity file: {e}"))?;
            let _ = fs::remove_file(&tmp);
        }
        Ok(())
    }
}

fn prune_old_days(days: &mut BTreeMap<String, DayActivityRecord>) {
    while days.len() > MAX_STORED_DAYS {
        if let Some(oldest) = days.keys().next().cloned() {
            days.remove(&oldest);
        } else {
            break;
        }
    }
}

fn runtime() -> &'static Mutex<RuntimeState> {
    RUNTIME.get_or_init(|| {
        let data = load_disk_from(&activity_stats_path());
        let now = Instant::now();
        Mutex::new(RuntimeState {
            data,
            dirty: false,
            last_flush: now,
            origin: now,
            rhythm: LiveRhythmTracker::default(),
        })
    })
}

pub fn init_from_disk() {
    let _ = runtime();
}

pub fn set_tracking_enabled(enabled: bool) {
    let prev = TRACKING_ENABLED.swap(enabled, Ordering::SeqCst);
    if prev && !enabled {
        flush_if_dirty(true);
    }
}

pub fn is_tracking_enabled() -> bool {
    TRACKING_ENABLED.load(Ordering::Relaxed)
}

fn is_valid_iso_date(date: &str) -> bool {
    let bytes = date.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return false;
    }
    let Ok(y) = date[0..4].parse::<i32>() else {
        return false;
    };
    let Ok(m) = date[5..7].parse::<u32>() else {
        return false;
    };
    let Ok(d) = date[8..10].parse::<u32>() else {
        return false;
    };
    (2000..=2100).contains(&y) && (1..=12).contains(&m) && (1..=31).contains(&d)
}

/// Pure numeric keystroke counter hook — never stores key codes or characters.
/// Caller (`input_hook.rs`) has already filtered password privacy mode and key repeats.
pub fn record_key_press() -> bool {
    mark_recent_input_minute();
    if !TRACKING_ENABLED.load(Ordering::Relaxed) {
        return false;
    }
    let clock = now_local_clock();
    let date = clock.date_iso();
    let Ok(mut st) = runtime().lock() else {
        return false;
    };
    let rec = st.data.days.entry(date).or_default();
    rec.hourly_keys[clock.hour] = rec.hourly_keys[clock.hour].saturating_add(1);
    let now_ms = st.origin.elapsed().as_millis() as u64;
    st.rhythm.record_key(now_ms);
    prune_old_days(&mut st.data.days);
    st.dirty = true;
    let should_flush = st.last_flush.elapsed() >= Duration::from_secs(FLUSH_INTERVAL_SECS);
    if should_flush {
        if save_disk_atomic(&activity_stats_path(), &st.data).is_ok() {
            st.dirty = false;
            st.last_flush = Instant::now();
        }
    }
    true
}

/// Pure numeric mouse click counter hook.
pub fn record_mouse_click() -> bool {
    mark_recent_input_minute();
    if !TRACKING_ENABLED.load(Ordering::Relaxed) {
        return false;
    }
    let clock = now_local_clock();
    let date = clock.date_iso();
    let Ok(mut st) = runtime().lock() else {
        return false;
    };
    let rec = st.data.days.entry(date).or_default();
    rec.hourly_clicks[clock.hour] = rec.hourly_clicks[clock.hour].saturating_add(1);
    let now_ms = st.origin.elapsed().as_millis() as u64;
    st.rhythm.record_click(now_ms);
    prune_old_days(&mut st.data.days);
    st.dirty = true;
    let should_flush = st.last_flush.elapsed() >= Duration::from_secs(FLUSH_INTERVAL_SECS);
    if should_flush {
        if save_disk_atomic(&activity_stats_path(), &st.data).is_ok() {
            st.dirty = false;
            st.last_flush = Instant::now();
        }
    }
    true
}

pub fn should_emit_live_tick(min_interval_ms: u64) -> bool {
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let prev = LAST_TICK_EMIT_MS.load(Ordering::Relaxed);
    if now_ms.saturating_sub(prev) < min_interval_ms {
        return false;
    }
    LAST_TICK_EMIT_MS
        .compare_exchange(prev, now_ms, Ordering::Relaxed, Ordering::Relaxed)
        .is_ok()
}

pub fn flush_if_dirty(force: bool) {
    let Ok(mut st) = runtime().lock() else {
        return;
    };
    if !st.dirty {
        return;
    }
    if force || st.last_flush.elapsed() >= Duration::from_secs(FLUSH_INTERVAL_SECS) {
        if save_disk_atomic(&activity_stats_path(), &st.data).is_ok() {
            st.dirty = false;
            st.last_flush = Instant::now();
        }
    }
}

fn build_snapshot(data: &ActivityDiskData, date: &str) -> DailyActivitySnapshot {
    let rec = data.days.get(date).cloned().unwrap_or_default();
    let target_keys = rec.total_keys();
    let target_clicks = rec.total_clicks();

    // Rank against all active local days (plus target day itself)
    let mut ranked: Vec<(String, u64)> = data
        .days
        .iter()
        .filter(|(d, r)| d.as_str() == date || r.total_keys() > 0 || r.total_clicks() > 0)
        .map(|(d, r)| (d.clone(), r.total_keys()))
        .collect();
    if !ranked.iter().any(|(d, _)| d == date) {
        ranked.push((date.to_string(), target_keys));
    }
    ranked.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| b.0.cmp(&a.0)));

    let total_days = ranked.len().max(1);
    let best_keys = ranked.first().map(|x| x.1).unwrap_or(target_keys);
    let rank = ranked
        .iter()
        .position(|(d, _)| d == date)
        .map(|idx| idx + 1)
        .unwrap_or(1);
    let is_new_record = target_keys > 0 && rank == 1;

    // Count active days streak ending at or before target date
    let mut streak = 0usize;
    for (d, r) in data.days.iter().rev() {
        if d.as_str() > date {
            continue;
        }
        if r.total_keys() > 0 || r.total_clicks() > 0 {
            streak += 1;
        } else {
            break;
        }
    }

    DailyActivitySnapshot {
        date: date.to_string(),
        total_keys: target_keys,
        total_clicks: target_clicks,
        hourly_keys: rec.hourly_keys,
        hourly_clicks: rec.hourly_clicks,
        peak_hour: rec.peak_hour(),
        clock_out_at: rec.clock_out_at,
        personal_rank: rank,
        personal_rank_total_days: total_days,
        best_keys,
        is_new_record,
        streak_days: streak,
        tracking_enabled: is_tracking_enabled(),
    }
}

pub fn get_live_activity_state() -> LiveActivityState {
    let date = now_local_clock().date_iso();
    let Ok(mut st) = runtime().lock() else {
        return LiveActivityState {
            keys_last_10s: 0,
            keys_last_60s: 0,
            clicks_last_60s: 0,
            cpm: 0,
            active_session_secs: 0,
            idle_secs: 0,
            today_keys: 0,
            today_clicks: 0,
            tracking_enabled: is_tracking_enabled(),
        };
    };
    let (today_keys, today_clicks) = st
        .data
        .days
        .get(&date)
        .map(|r| (r.total_keys(), r.total_clicks()))
        .unwrap_or((0, 0));
    let now_ms = st.origin.elapsed().as_millis() as u64;
    st.rhythm.snapshot(now_ms, today_keys, today_clicks)
}

pub fn get_day_snapshot(date: Option<&str>) -> DailyActivitySnapshot {
    let target = date
        .map(str::trim)
        .filter(|s| is_valid_iso_date(s))
        .map(str::to_string)
        .unwrap_or_else(|| now_local_clock().date_iso());
    let Ok(st) = runtime().lock() else {
        return build_snapshot(&ActivityDiskData::default(), &target);
    };
    build_snapshot(&st.data, &target)
}

pub fn get_recent_history(limit: usize) -> Vec<DailyHistorySummary> {
    let cap = limit.clamp(1, MAX_STORED_DAYS);
    let Ok(st) = runtime().lock() else {
        return Vec::new();
    };
    let mut items: Vec<DailyHistorySummary> = st
        .data
        .days
        .iter()
        .filter(|(_, r)| r.total_keys() > 0 || r.total_clicks() > 0 || r.clock_out_at.is_some())
        .map(|(date, r)| DailyHistorySummary {
            date: date.clone(),
            total_keys: r.total_keys(),
            total_clicks: r.total_clicks(),
            clock_out_at: r.clock_out_at.clone(),
        })
        .collect();
    items.sort_by(|a, b| b.date.cmp(&a.date));
    items.truncate(cap);
    items
}

/// Returns up to `limit` most recent `(YYYY-MM-DD, DayActivityRecord)` pairs sorted newest-first
/// for local rhythm baseline projection (e.g. Companion v1).
pub fn get_recent_day_records(limit: usize) -> Vec<(String, DayActivityRecord)> {
    let cap = limit.clamp(1, MAX_STORED_DAYS);
    let Ok(st) = runtime().lock() else {
        return Vec::new();
    };
    let mut items: Vec<(String, DayActivityRecord)> = st
        .data
        .days
        .iter()
        .map(|(d, r)| (d.clone(), r.clone()))
        .collect();
    items.sort_by(|a, b| b.0.cmp(&a.0));
    items.truncate(cap);
    items
}

pub fn clock_out_today() -> Result<DailyActivitySnapshot, String> {
    let clock = now_local_clock();
    let date = clock.date_iso();
    let hhmm = clock.hhmm();
    let mut st = runtime().lock().map_err(|_| "Activity lock poisoned".to_string())?;
    let rec = st.data.days.entry(date.clone()).or_default();
    rec.clock_out_at = Some(hhmm);
    rec.auto_reminded = true;
    prune_old_days(&mut st.data.days);
    save_disk_atomic(&activity_stats_path(), &st.data)?;
    st.dirty = false;
    st.last_flush = Instant::now();
    Ok(build_snapshot(&st.data, &date))
}

pub fn clear_clock_out_today() -> Result<DailyActivitySnapshot, String> {
    let date = now_local_clock().date_iso();
    let mut st = runtime().lock().map_err(|_| "Activity lock poisoned".to_string())?;
    if let Some(rec) = st.data.days.get_mut(&date) {
        rec.clock_out_at = None;
    }
    save_disk_atomic(&activity_stats_path(), &st.data)?;
    st.dirty = false;
    st.last_flush = Instant::now();
    Ok(build_snapshot(&st.data, &date))
}

pub fn get_workday_config() -> WorkdayConfig {
    runtime()
        .lock()
        .map(|st| st.data.workday.clone())
        .unwrap_or_default()
}

pub fn set_workday_config(mut cfg: WorkdayConfig) -> Result<WorkdayConfig, String> {
    let Some(clean_time) = normalize_hhmm(&cfg.clock_out_time) else {
        return Err("无效的下班时间格式，请使用 HH:MM（例如 18:00）".to_string());
    };
    cfg.clock_out_time = clean_time;
    let mut st = runtime().lock().map_err(|_| "Activity lock poisoned".to_string())?;
    // If user moves the clock-out time forward into the future, allow today's reminder again.
    let now = now_local_clock();
    if let Some(target_mins) = parse_hhmm_minutes(&cfg.clock_out_time) {
        if now.minutes_of_day() < target_mins {
            if let Some(rec) = st.data.days.get_mut(&now.date_iso()) {
                rec.auto_reminded = false;
            }
        }
    }
    st.data.workday = cfg.clone();
    save_disk_atomic(&activity_stats_path(), &st.data)?;
    st.dirty = false;
    st.last_flush = Instant::now();
    Ok(cfg)
}

pub fn check_workday_reminder_due() -> Option<WorkdayReminderDue> {
    if !TRACKING_ENABLED.load(Ordering::Relaxed) {
        return None;
    }
    let now = now_local_clock();
    let date = now.date_iso();
    let mut st = runtime().lock().ok()?;
    if !st.data.workday.enabled {
        return None;
    }
    let target_mins = parse_hhmm_minutes(&st.data.workday.clock_out_time)?;
    if now.minutes_of_day() < target_mins {
        return None;
    }
    let auto_open = st.data.workday.auto_open;
    let clock_out_time = st.data.workday.clock_out_time.clone();
    let rec = st.data.days.get_mut(&date)?;
    if rec.auto_reminded {
        return None;
    }
    let total_keys = rec.total_keys();
    let total_clicks = rec.total_clicks();
    if total_keys == 0 && total_clicks == 0 {
        return None;
    }
    rec.auto_reminded = true;
    if rec.clock_out_at.is_none() && auto_open {
        rec.clock_out_at = Some(now.hhmm());
    }
    let _ = save_disk_atomic(&activity_stats_path(), &st.data);
    st.dirty = false;
    st.last_flush = Instant::now();
    Some(WorkdayReminderDue {
        date,
        clock_out_time,
        auto_open,
        total_keys,
        total_clicks,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_hhmm_validates_bounds() {
        assert_eq!(normalize_hhmm("18:00"), Some("18:00".to_string()));
        assert_eq!(normalize_hhmm("9:5"), Some("09:05".to_string()));
        assert_eq!(normalize_hhmm("24:00"), None);
        assert_eq!(normalize_hhmm("18:60"), None);
        assert_eq!(normalize_hhmm("abc"), None);
    }

    #[test]
    fn personal_ranking_orders_by_total_keys() {
        let mut disk = ActivityDiskData::default();
        let mut d1 = DayActivityRecord::default();
        d1.hourly_keys[10] = 5000;
        let mut d2 = DayActivityRecord::default();
        d2.hourly_keys[11] = 18091;
        d2.hourly_clicks[11] = 2030;
        let mut d3 = DayActivityRecord::default();
        d3.hourly_keys[14] = 9200;
        disk.days.insert("2026-12-01".to_string(), d1);
        disk.days.insert("2026-12-02".to_string(), d2);
        disk.days.insert("2026-12-03".to_string(), d3);

        let snap2 = build_snapshot(&disk, "2026-12-02");
        assert_eq!(snap2.total_keys, 18091);
        assert_eq!(snap2.total_clicks, 2030);
        assert_eq!(snap2.personal_rank, 1);
        assert_eq!(snap2.personal_rank_total_days, 3);
        assert!(snap2.is_new_record);
        assert_eq!(snap2.peak_hour, 11);

        let snap3 = build_snapshot(&disk, "2026-12-03");
        assert_eq!(snap3.personal_rank, 2);
        assert!(!snap3.is_new_record);
        assert_eq!(snap3.best_keys, 18091);
    }

    #[test]
    fn disk_roundtrip_and_backup_recovery() {
        let tmp_dir = std::env::temp_dir().join(format!("kurocat_act_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp_dir);
        let p = tmp_dir.join("activity_stats.json");

        let mut d = ActivityDiskData::default();
        d.workday = WorkdayConfig {
            enabled: true,
            clock_out_time: "18:30".to_string(),
            auto_open: true,
        };
        let mut rec = DayActivityRecord::default();
        rec.hourly_keys[9] = 1234;
        d.days.insert("2026-12-09".to_string(), rec);

        save_disk_atomic(&p, &d).unwrap();
        // Second save creates .bak
        save_disk_atomic(&p, &d).unwrap();
        // Corrupt primary file and ensure .bak recovers cleanly
        fs::write(&p, b"{corrupt json").unwrap();
        let loaded = load_disk_from(&p);
        assert_eq!(loaded.workday.clock_out_time, "18:30");
        assert_eq!(loaded.days.get("2026-12-09").unwrap().total_keys(), 1234);

        let _ = fs::remove_dir_all(&tmp_dir);
    }

    #[test]
    fn live_rhythm_tracker_computes_cpm_focus_streak_and_idle_reset() {
        let mut tracker = LiveRhythmTracker::default();
        // 10 keys within 5 seconds -> burst CPM = 10 * 6 = 60
        for i in 0..10u64 {
            tracker.record_key(1_000 + i * 500);
        }
        tracker.record_click(5_600);
        let s1 = tracker.snapshot(6_000, 10, 1);
        assert_eq!(s1.keys_last_10s, 10);
        assert_eq!(s1.keys_last_60s, 10);
        assert_eq!(s1.clicks_last_60s, 1);
        assert_eq!(s1.cpm, 60);
        assert_eq!(s1.active_session_secs, 5);
        assert_eq!(s1.idle_secs, 0);

        // After 40s more with 1 key at t=46s -> still same focus session (45s)
        tracker.record_key(46_000);
        let s2 = tracker.snapshot(46_000, 11, 1);
        assert_eq!(s2.active_session_secs, 45);
        assert_eq!(s2.keys_last_10s, 1);
        assert_eq!(s2.keys_last_60s, 11);

        // After 5+ minutes of inactivity -> focus session resets cleanly to 0
        let s3 = tracker.snapshot(46_000 + FOCUS_BREAK_IDLE_MS + 1_000, 11, 1);
        assert_eq!(s3.active_session_secs, 0);
        assert!(s3.idle_secs >= 301);
        assert_eq!(s3.cpm, 0);
    }

    #[test]
    fn daily_uptime_tracks_open_active_rollover_and_clamps_sleep() {
        let tmp_dir = std::env::temp_dir().join(format!(
            "kurocat_uptime_test_{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&tmp_dir);
        fs::create_dir_all(&tmp_dir).unwrap();

        let mut st = DailyUptimeState::load_in(&tmp_dir, "2026-12-21", 1000);
        assert_eq!((st.open_min, st.active_min), (0, 0));

        // 1 min with input -> open=1, active=1
        st.advance("2026-12-21", 1001, 1001);
        assert_eq!((st.open_min, st.active_min), (1, 1));

        // 1 min idle -> open=2, active=1
        st.advance("2026-12-21", 1002, 1000);
        assert_eq!((st.open_min, st.active_min), (2, 1));

        // Laptop slept 8 hours (480m jump) -> clamped to +2m, NOT +480m
        st.advance("2026-12-21", 1482, 1000);
        assert_eq!((st.open_min, st.active_min), (4, 1));

        // Persist and reload mid-day -> accumulates cleanly
        st.persist_if_needed(&tmp_dir, true);
        let mut st2 = DailyUptimeState::load_in(&tmp_dir, "2026-12-21", 1500);
        assert_eq!((st2.open_min, st2.active_min), (4, 1));

        // Midnight rollover resets cleanly to 0
        st2.advance("2026-12-22", 1501, 1501);
        assert_eq!((st2.open_min, st2.active_min), (0, 0));

        let _ = fs::remove_dir_all(&tmp_dir);
    }
}
