//! KuroCat KylinOS V10 SP1 application runtime: AppState, full frontend IPC dispatcher,
//! side menu & live capture window management, XShape hit-test loop, Edge-Peek, MCP & OBS.

use crate::bridge_server::{BridgeServer, IpcReply};
use crate::bubble_headroom::{self, BubbleHeadroom};
use crate::cats::{all_cats, cat_exists, cats_path, sanitize_cat_id};
use crate::config::{
    self, config_path, load_settings, normalize_keyboard_layout, normalize_keyboard_orientation,
    normalize_tail_key_ids, normalize_tail_key_mode, save_settings, set_windows_autostart,
    try_save_settings, AppSettings,
};
use crate::gtk_shell::{self, GtkWindowManager, WindowCreateOptions};
use crate::handover_stage::{self, HandoverStage};
use crate::linux_webview::{build_linux_input_region_shape, LinuxInputRegionSpec};
use crate::{
    activity_stats, companion_memory, game_detect, gamepad, input_hook, mcp, obs, piano_history,
    piano_scores, privacy, skills, skills_file, skills_image, tray, updater, wardrobe,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};
use tauri::{
    AppHandle, Emitter, Listener, LogicalSize, Manager, PhysicalPosition, WebviewWindow,
};

pub const BASE_WIDTH: f64 = 420.0;
pub const BASE_HEIGHT: f64 = 440.0;
pub const BASE_WIDTH_98: f64 = 480.0;
pub const BASE_HEIGHT_98: f64 = 450.0;
pub const BASE_WIDTH_108: f64 = 540.0;
pub const BASE_HEIGHT_108: f64 = 456.0;
pub const MIN_WINDOW_WIDTH: f64 = 100.0;
pub const MIN_WINDOW_HEIGHT: f64 = 100.0;
const SIDE_MENU_LOGICAL_W: f64 = 298.0;
const PIANO_MENU_LOGICAL_W: f64 = 362.0;
const SIDE_MENU_IDLE_DESTROY_SECS: u64 = 10;
const AQUARIUM_WINDOW_LABEL: &str = "aquarium";
const AQUARIUM_BASE_LOGICAL_W: f64 = 472.0;
const AQUARIUM_BASE_LOGICAL_H: f64 = 364.0;
const AQUARIUM_MIN_USER_SCALE: f64 = 0.62;
const AQUARIUM_MAX_USER_SCALE: f64 = 1.65;
const PERIODIC_WEBVIEW_TRIM_STARTUP_SETTLE_SECS: u64 = 12;
const PERIODIC_WEBVIEW_TRIM_CHECK_INTERVAL_SECS: u64 = 30;
const PERIODIC_WEBVIEW_TRIM_MIN_INTERVAL_SECS: u64 = 90;
const PERIODIC_WEBVIEW_TRIM_INPUT_QUIET_MS: u64 = 2_500;

pub fn base_dimensions(layout: &str) -> (f64, f64) {
    match layout {
        "108" => (BASE_WIDTH_108, BASE_HEIGHT_108),
        "98" => (BASE_WIDTH_98, BASE_HEIGHT_98),
        _ => (BASE_WIDTH, BASE_HEIGHT),
    }
}

pub fn window_dimensions(layout: &str, scale: f64) -> (f64, f64) {
    let (bw, bh) = base_dimensions(layout);
    let s = scale.clamp(0.20, 2.00);
    (
        (bw * s).round().max(MIN_WINDOW_WIDTH),
        (bh * s).round().max(MIN_WINDOW_HEIGHT),
    )
}

pub fn banner_hit_ry_limit(win_log_h: f64) -> f64 {
    (54.0 / win_log_h.max(1.0)).clamp(0.19, 0.55)
}

pub fn banner_hit_ry_limit_with_height(win_log_h: f64, banner_height_log: f64) -> f64 {
    if banner_height_log <= 54.0 {
        banner_hit_ry_limit(win_log_h)
    } else {
        (banner_height_log.clamp(54.0, 240.0) / win_log_h.max(1.0)).clamp(0.19, 0.90)
    }
}

fn is_allowed_release_url(url: &str) -> bool {
    let u = url.trim();
    if u.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return false;
    }
    u == "https://github.com/YuanXia119/KuroCat-2K"
        || u.starts_with("https://github.com/YuanXia119/KuroCat-2K/")
        || u == "https://github.com/qianyiai/KuroCat"
        || u.starts_with("https://github.com/qianyiai/KuroCat/")
}

fn resolve_safe_release_url(url: Option<&str>) -> &str {
    match url.map(str::trim) {
        Some(u) if is_allowed_release_url(u) => u,
        _ => "https://github.com/YuanXia119/KuroCat-2K/releases/latest",
    }
}

pub fn headroom_banner_hit_height_log(
    top_offset_log: f64,
    stage_log_h: f64,
    peek_edge: &str,
) -> f64 {
    let top = top_offset_log.max(0.0);
    let stage_h = stage_log_h.max(1.0);
    let stage_band = if peek_edge == "left" || peek_edge == "right" {
        58.0_f64.max(stage_h * 0.30)
    } else {
        58.0_f64.max(banner_hit_ry_limit(stage_h) * stage_h)
    };
    (top + stage_band).min(top + stage_h)
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WindowCursorInfo {
    rel_x: f64,
    rel_y: f64,
    inside_window: bool,
    over_cat: bool,
    alt_override: bool,
    hover_fade: bool,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TailPickerBounds {
    pub toolbar: [f64; 4],
    pub keyboard: [f64; 4],
    pub close_button: [f64; 4],
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AdminStatus {
    supported: bool,
    elevated: bool,
    mac_input_diag: bool,
    linux_wayland_input_hint: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PetRuntimeStatus {
    visible: bool,
    paused_guard: bool,
}

pub struct AppState {
    pub settings: Arc<Mutex<AppSettings>>,
    pub wardrobe: Arc<Mutex<wardrobe::WardrobeState>>,
    pub menu_open: Arc<AtomicBool>,
    pub wardrobe_open: Arc<AtomicBool>,
    pub menu_anchor_tray: Arc<AtomicBool>,
    pub tail_picker_bounds: Arc<Mutex<Option<TailPickerBounds>>>,
    pub menu_creating: Arc<AtomicBool>,
    pub wardrobe_creating: Arc<AtomicBool>,
    pub wardrobe_keep_open: Arc<AtomicBool>,
    pub piano_menu_open: Arc<AtomicBool>,
    pub piano_menu_creating: Arc<AtomicBool>,
    pub live_creating: Arc<AtomicBool>,
    pub menu_close_gen: Arc<AtomicU64>,
    pub wardrobe_close_gen: Arc<AtomicU64>,
    pub menu_opened_at: Arc<Mutex<Instant>>,
    pub wardrobe_opened_at: Arc<Mutex<Instant>>,
    pub dragging: Arc<AtomicBool>,
    pub mcp_enabled: Arc<AtomicBool>,
    pub update_banner_open: Arc<AtomicBool>,
    pub update_banner_height_log: Arc<std::sync::atomic::AtomicU32>,
    pub headroom_banner_open: Arc<AtomicBool>,
    pub treat_active: Arc<AtomicBool>,
    pub fishing_active: Arc<AtomicBool>,
    pub rhythm_capture_active: Arc<AtomicBool>,
    pub visit_chat_focus_active: Arc<AtomicBool>,
    pub skill_dock_active: Arc<AtomicBool>,
    pub skill_dock_hit_rect: Arc<Mutex<Option<[f64; 4]>>>,
    pub skill_dock_dragging: Arc<AtomicBool>,
    pub night_lamp_hit_rect: Arc<Mutex<Option<[f64; 4]>>>,
    pub companion_gift_hit_rect: Arc<Mutex<Option<[f64; 4]>>>,
    pub ask_bubble_hit_rect: Arc<Mutex<Option<[f64; 4]>>>,
    pub visit_hit_rects: Arc<Mutex<Vec<[f64; 4]>>>,
    pub interactive_hit_rects: Arc<Mutex<HashMap<String, Vec<[f64; 4]>>>>,
    pub fishing_snapshot: Mutex<Option<Value>>,
    pub teaser_wand_active: Arc<AtomicBool>,
    pub teaser_wand_snapshot: Arc<Mutex<Option<Value>>>,
    pub knitting_snapshot: Mutex<Option<Value>>,
    pub aquarium_open: Arc<AtomicBool>,
    pub aquarium_creating: Arc<AtomicBool>,
    pub aquarium_docked: Arc<AtomicBool>,
    pub aquarium_dock_side: Arc<Mutex<String>>,
    pub aquarium_free_pos: Arc<Mutex<Option<(i32, i32)>>>,
    pub aquarium_custom_scale: Arc<Mutex<f64>>,
    pub aquarium_snapshot: Mutex<Option<Value>>,
    pub display_sleeping: Arc<AtomicBool>,
    pub paused_guard: Arc<AtomicBool>,
    pub peek_edge: Arc<Mutex<String>>,
    pub peek_preview_edge: Arc<Mutex<String>>,
    pub bridge: Arc<BridgeServer>,
    pub win_mgr: Arc<GtkWindowManager>,
    pub icon_path: String,
}

static LINUX_LIVE_PREVIEW_RAN: AtomicBool = AtomicBool::new(false);
static APP_SHUTTING_DOWN: AtomicBool = AtomicBool::new(false);
static LIVE_WINDOW_OPEN: AtomicBool = AtomicBool::new(false);

#[inline]
pub fn is_live_window_open() -> bool {
    LIVE_WINDOW_OPEN.load(Ordering::Acquire)
}

pub fn linux_window_client_rect(win: &WebviewWindow) -> Option<(i32, i32, u32, u32)> {
    let pos = win.inner_position().or_else(|_| win.outer_position()).ok()?;
    let size = win.inner_size().or_else(|_| win.outer_size()).ok()?;
    Some((pos.x, pos.y, size.width, size.height))
}

pub fn should_hide_desktop_pet(s: &AppSettings) -> bool {
    (s.obs_enabled && s.obs_hide_pet) || (s.live_capture_enabled && s.live_hide_pet)
}

pub fn is_pet_visible(app: &AppHandle) -> bool {
    app.get_webview_window("main")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false)
}

fn current_pet_runtime_status(app: &AppHandle) -> PetRuntimeStatus {
    PetRuntimeStatus {
        visible: is_pet_visible(app),
        paused_guard: app.state::<AppState>().paused_guard.load(Ordering::SeqCst),
    }
}

pub fn set_pet_visible(app: &AppHandle, visible: bool) {
    let state = app.state::<AppState>();
    let saved_position = {
        let settings = state.settings.lock().unwrap();
        settings.x.zip(settings.y)
    };
    if let Some(win) = app.get_webview_window("main") {
        if visible {
            let was_visible = win.is_visible().unwrap_or(false);
            let menu_was_open = state.menu_open.load(Ordering::Acquire);
            let wardrobe_was_open = state.wardrobe_open.load(Ordering::Acquire);
            if menu_was_open {
                *state.menu_opened_at.lock().unwrap() = Instant::now();
            }
            if wardrobe_was_open {
                *state.wardrobe_opened_at.lock().unwrap() = Instant::now();
            }
            let _ = win.show();
            if !was_visible {
                if let Some((x, y)) = saved_position {
                    let ins = bubble_headroom::insets_phys(app);
                    let _ = win.set_position(PhysicalPosition::new(x - ins.left, y - ins.top));
                }
            }
            if menu_was_open {
                *state.menu_opened_at.lock().unwrap() = Instant::now();
                if let Some(menu_win) = app.get_webview_window("menu") {
                    if menu_win.is_visible().unwrap_or(false) {
                        let _ = menu_win.set_always_on_top(true);
                        let _ = menu_win.set_focus();
                    }
                }
            }
            if wardrobe_was_open {
                *state.wardrobe_opened_at.lock().unwrap() = Instant::now();
                if let Some(w_win) = app.get_webview_window("wardrobe") {
                    if w_win.is_visible().unwrap_or(false) {
                        let _ = w_win.set_always_on_top(true);
                        let _ = w_win.set_focus();
                    }
                }
            }
        } else {
            if win.is_visible().unwrap_or(false) {
                if let Some((x, y, _, _)) = linux_window_client_rect(&win) {
                    let ins = bubble_headroom::insets_phys(app);
                    let mut settings = state.settings.lock().unwrap();
                    settings.x = Some(x + ins.left);
                    settings.y = Some(y + ins.top);
                    save_settings(&settings);
                }
            }
            let _ = win.hide();
        }
    }
    let _ = app.emit("kuro-pet-visibility", visible);
    sync_aquarium_visibility(app, visible);
}

fn keep_open_menu_above_pet(app: &AppHandle) {
    let state = app.state::<AppState>();
    let menu_on = state.menu_open.load(Ordering::Acquire);
    let wardrobe_on = state.wardrobe_open.load(Ordering::Acquire);
    if !menu_on && !wardrobe_on {
        return;
    }
    if menu_on {
        *state.menu_opened_at.lock().unwrap() = Instant::now();
    }
    if wardrobe_on {
        *state.wardrobe_opened_at.lock().unwrap() = Instant::now();
    }
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let state = handle.state::<AppState>();
        if state.menu_open.load(Ordering::Acquire) {
            if let Some(w) = handle.get_webview_window("menu") {
                if w.is_visible().unwrap_or(false) {
                    *state.menu_opened_at.lock().unwrap() = Instant::now();
                    let _ = w.set_always_on_top(true);
                    let _ = w.set_focus();
                }
            }
        }
        if state.wardrobe_open.load(Ordering::Acquire) {
            if let Some(w) = handle.get_webview_window("wardrobe") {
                if w.is_visible().unwrap_or(false) {
                    *state.wardrobe_opened_at.lock().unwrap() = Instant::now();
                    let _ = w.set_always_on_top(true);
                    let _ = w.set_focus();
                }
            }
        }
    });
}

pub fn set_pet_always_on_top_with_yield(app: &AppHandle, on_top: bool, _yield_fullscreen: bool) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_always_on_top(on_top);
        if on_top {
            keep_open_menu_above_pet(app);
        }
    }
    sync_aquarium_always_on_top(app, on_top);
}

pub fn set_pet_always_on_top(app: &AppHandle, on_top: bool) {
    let yield_fs = app
        .state::<AppState>()
        .settings
        .lock()
        .map(|s| s.yield_on_fullscreen)
        .unwrap_or(false);
    set_pet_always_on_top_with_yield(app, on_top, yield_fs);
}

fn compute_anchored_resize_pos(
    peek_edge: &str,
    old_x: i32,
    old_y: i32,
    old_w: i32,
    old_h: i32,
    new_w: i32,
    new_h: i32,
) -> (i32, i32) {
    match peek_edge {
        "left" => (old_x, old_y + (old_h - new_h) / 2),
        "right" => (old_x + old_w - new_w, old_y + (old_h - new_h) / 2),
        _ => (old_x + old_w - new_w, old_y + old_h - new_h),
    }
}

fn resize_window_anchored_bottom_right(
    win: &WebviewWindow,
    layout: &str,
    scale: f64,
) -> Option<(i32, i32)> {
    handover_stage::cancel(win.app_handle());
    bubble_headroom::collapse_for_resize(win.app_handle());
    let (new_w, new_h) = window_dimensions(layout, scale);
    let sf = win.scale_factor().unwrap_or(1.0);
    let result = if let Some((old_x, old_y, old_w, old_h)) = linux_window_client_rect(win) {
        let new_phys_w = (new_w * sf).round() as i32;
        let new_phys_h = (new_h * sf).round() as i32;
        let peek_edge = win
            .app_handle()
            .state::<AppState>()
            .peek_edge
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| "none".to_string());
        let (nx, ny) = compute_anchored_resize_pos(
            &peek_edge,
            old_x,
            old_y,
            old_w as i32,
            old_h as i32,
            new_phys_w,
            new_phys_h,
        );
        let (nx, ny) = (nx.max(0), ny.max(0));
        let _ = win.set_logical_size(LogicalSize::new(new_w, new_h));
        let _ = win.set_position(PhysicalPosition::new(nx, ny));
        Some((nx, ny))
    } else {
        None
    };
    bubble_headroom::notify_resize_settled(win.app_handle());
    let _ = sync_aquarium_if_docked(win.app_handle(), Some(scale));
    reposition_piano_menu_if_open(win.app_handle());
    result
}

fn default_bottom_right_position(app: &AppHandle, win_w: i32, win_h: i32) -> (i32, i32) {
    if let Some(win) = app.get_webview_window("main") {
        if let Ok(Some(mon)) = win.primary_monitor() {
            let work = mon.work_area();
            let wx = work.position.x;
            let wy = work.position.y;
            let ww = work.size.width as i32;
            let wh = work.size.height as i32;
            if ww >= 320 && wh >= 240 {
                let sf = mon.scale_factor().max(1.0);
                let margin = (24.0 * sf).round() as i32;
                return (
                    (wx + ww - win_w - margin).max(wx),
                    (wy + wh - win_h - margin).max(wy),
                );
            }
        }
    }
    let (sw, sh) = input_hook::linux_hook::primary_screen_size();
    ((sw - win_w - 24).max(0), (sh - win_h - 68).max(0))
}

pub fn reset_window_position(app: &AppHandle) {
    handover_stage::cancel(app);
    bubble_headroom::collapse_for_resize(app);
    clear_peek_state(app);
    if let Some(win) = app.get_webview_window("main") {
        let state = app.state::<AppState>();
        let (layout, scale) = {
            let s = state.settings.lock().unwrap();
            (s.keyboard_layout.clone(), s.scale)
        };
        let sf = win.scale_factor().unwrap_or(1.0);
        let (lw, lh) = window_dimensions(&layout, scale);
        let pw = (lw * sf).round() as i32;
        let ph = (lh * sf).round() as i32;
        let (nx, ny) = default_bottom_right_position(app, pw, ph);
        let _ = win.set_logical_size(LogicalSize::new(lw, lh));
        let _ = win.set_position(PhysicalPosition::new(nx, ny));
        let updated = {
            let mut s = state.settings.lock().unwrap();
            s.x = Some(nx);
            s.y = Some(ny);
            save_settings(&s);
            s.clone()
        };
        bubble_headroom::notify_resize_settled(app);
        let _ = app.emit("kuro-settings", updated);
        reposition_context_menu_if_open(app);
        let _ = sync_aquarium_if_docked(app, None);
        reposition_piano_menu_if_open(app);
    } else {
        bubble_headroom::notify_resize_settled(app);
    }
}

fn compute_side_menu_pos_preferring(
    pet_rect: (i32, i32, i32, i32),
    work_area: (i32, i32, i32, i32),
    menu_size: (i32, i32),
    gap: i32,
    pad: i32,
    prefer_right: bool,
) -> (i32, i32) {
    let (px, py, pw, ph) = pet_rect;
    let (wx, wy, ww, wh) = work_area;
    let (mw, mh) = menu_size;

    let min_x = wx + pad;
    let max_x = (wx + ww - mw - pad).max(min_x);
    let min_y = wy + pad;
    let max_y = (wy + wh - mh - pad).max(min_y);

    let space_left = (px - gap) - min_x;
    let space_right = (wx + ww - pad) - (px + pw + gap);

    if prefer_right {
        if space_right >= mw {
            return (
                (px + pw + gap).clamp(min_x, max_x),
                (py + ph - mh).clamp(min_y, max_y),
            );
        }
        if space_left >= mw {
            return (
                (px - mw - gap).clamp(min_x, max_x),
                (py + ph - mh).clamp(min_y, max_y),
            );
        }
    } else {
        if space_left >= mw {
            return (
                (px - mw - gap).clamp(min_x, max_x),
                (py + ph - mh).clamp(min_y, max_y),
            );
        }
        if space_right >= mw {
            return (
                (px + pw + gap).clamp(min_x, max_x),
                (py + ph - mh).clamp(min_y, max_y),
            );
        }
    }
    let space_above = (py - gap) - min_y;
    if space_above >= mh {
        return (
            (px + (pw - mw) / 2).clamp(min_x, max_x),
            (py - mh - gap).clamp(min_y, max_y),
        );
    }
    let mx = if space_left >= space_right { min_x } else { max_x };
    (mx, (py + ph - mh).clamp(min_y, max_y))
}

#[derive(Debug, Clone, Copy, Deserialize)]
pub struct VisualHorizontalBounds {
    left: f64,
    right: f64,
}

fn monitor_work_area_kylin(mon: &tauri::Monitor, sf: f64) -> (i32, i32, i32, i32) {
    let w = mon.work_area();
    if w.size.width > 0 && w.size.height > 0 {
        (
            w.position.x,
            w.position.y,
            w.size.width as i32,
            w.size.height as i32,
        )
    } else {
        let mp = mon.position();
        let ms = mon.size();
        let bar = (46.0 * sf).round() as i32;
        (mp.x, mp.y, ms.width as i32, (ms.height as i32 - bar).max(320))
    }
}

fn monitor_work_area_for_window_kylin(win: &WebviewWindow, sf: f64) -> (i32, i32, i32, i32) {
    let mon = win
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| win.primary_monitor().ok().flatten());
    if let Some(m) = mon {
        monitor_work_area_kylin(&m, sf)
    } else {
        let (sw, sh) = input_hook::linux_hook::primary_screen_size();
        (0, 0, sw, (sh - 48).max(320))
    }
}

fn monitor_work_area_for_point_kylin(
    win: &WebviewWindow,
    px: i32,
    py: i32,
    sf: f64,
) -> (i32, i32, i32, i32) {
    if let Ok(monitors) = win.available_monitors() {
        for m in &monitors {
            let mp = m.position();
            let ms = m.size();
            if px >= mp.x
                && px < mp.x + ms.width as i32
                && py >= mp.y
                && py < mp.y + ms.height as i32
            {
                return monitor_work_area_kylin(m, m.scale_factor().max(0.5));
            }
        }
    }
    monitor_work_area_for_window_kylin(win, sf)
}

fn current_pet_rect_and_monitor_kylin(
    app: &AppHandle,
) -> Option<((i32, i32, i32, i32), (i32, i32, i32, i32), f64)> {
    let main_win = app.get_webview_window("main")?;
    let sf = main_win.scale_factor().unwrap_or(1.0);
    let (raw_x, raw_y, raw_w, raw_h) = linux_window_client_rect(&main_win)?;
    let (px, py, pw, ph) =
        bubble_headroom::strip_headroom_rect(app, raw_x, raw_y, raw_w as i32, raw_h as i32);
    let pet_w = handover_stage::hit_width(app, sf, f64::from(pw)).round() as i32;
    let pet_rect = (px, py, pet_w, ph);
    let work_area = monitor_work_area_for_window_kylin(&main_win, sf);
    Some((pet_rect, work_area, sf))
}

/// Returns the visual bounding rect of `"main"` for docked aquarium placement:
/// - In normal pet mode, strips temporary overhead/side bubble headroom aprons so the tank stays snug beside the cat.
/// - In full-window expanded exclusive scenes (Dual Fishing 540x380, Dual Cat Cafe 540x430, expanded Piano Rhythm),
///   keeps the full headroom-expanded raw window rect so the docked aquarium never overlaps the boat or judge bar.
fn current_pet_visual_rect_and_monitor_kylin(
    app: &AppHandle,
) -> Option<((i32, i32, i32, i32), (i32, i32, i32, i32), f64)> {
    let main_win = app.get_webview_window("main")?;
    let sf = main_win.scale_factor().unwrap_or(1.0);
    let (raw_x, raw_y, raw_w, raw_h) = linux_window_client_rect(&main_win)?;
    let raw_w_i = raw_w as i32;
    let raw_h_i = raw_h as i32;
    let ins = bubble_headroom::sanitize_insets_for_window(
        bubble_headroom::insets_phys(app),
        f64::from(raw_w_i),
        f64::from(raw_h_i),
    );
    let exclusive_expanded =
        app.state::<AppState>().fishing_active.load(Ordering::Relaxed) && ins.is_active();
    let (px, py, pw, ph) = if exclusive_expanded {
        (raw_x, raw_y, raw_w_i, raw_h_i)
    } else {
        bubble_headroom::strip_headroom_rect(app, raw_x, raw_y, raw_w_i, raw_h_i)
    };
    let pet_w = handover_stage::hit_width(app, sf, f64::from(pw)).round() as i32;
    let pet_rect = (px, py, pet_w, ph);
    let work_area = monitor_work_area_for_window_kylin(&main_win, sf);
    Some((pet_rect, work_area, sf))
}

fn side_menu_geometry(
    app: &AppHandle,
    visual_bounds: Option<VisualHorizontalBounds>,
) -> Option<(i32, i32, f64, f64)> {
    let (mut pet_rect, work_area, sf) = current_pet_rect_and_monitor_kylin(app)?;
    if let Some(vb) = visual_bounds {
        if vb.left.is_finite() && vb.right.is_finite() && vb.right > vb.left + 20.0 {
            let (rx, ry, rw, rh) = pet_rect;
            let min_w = (120.0 * sf).round() as i32;
            let left_phys = (vb.left * sf).round().clamp(0.0, (rw - min_w).max(0) as f64) as i32;
            let right_phys = (vb.right * sf)
                .round()
                .clamp((left_phys + min_w) as f64, rw as f64) as i32;
            pet_rect = (rx + left_phys, ry, (right_phys - left_phys).max(min_w), rh);
        }
    } else if app.state::<AppState>().fishing_active.load(Ordering::Relaxed) {
        // Fallback when opened from system tray while fishing: trim the invisible mouse/keyboard right air
        let (rx, ry, rw, rh) = pet_rect;
        let trimmed_w = (f64::from(rw) * 0.64).round().max(120.0 * sf) as i32;
        pet_rect = (rx, ry, trimmed_w.min(rw), rh);
    }

    let mon_logical_h = work_area.3 as f64 / sf.max(0.5);
    let menu_logical_h = (mon_logical_h - 24.0).clamp(360.0, 608.0);
    let mw = (SIDE_MENU_LOGICAL_W * sf).round() as i32;
    let mh = (menu_logical_h * sf).round() as i32;
    let gap = (10.0 * sf).round() as i32;
    let pad = (10.0 * sf).round() as i32;
    let prefer_right = matches!(docked_aquarium_side_if_open(app).as_deref(), Some("left"));
    let (mx, my) =
        compute_side_menu_pos_preferring(pet_rect, work_area, (mw, mh), gap, pad, prefer_right);
    Some((mx, my, SIDE_MENU_LOGICAL_W, menu_logical_h))
}

fn piano_menu_geometry(app: &AppHandle) -> Option<(i32, i32, f64, f64)> {
    let (pet_rect, work_area, sf) = current_pet_rect_and_monitor_kylin(app)?;
    let mon_logical_h = work_area.3 as f64 / sf.max(0.5);
    let logical_w = PIANO_MENU_LOGICAL_W;
    let logical_h = (mon_logical_h - 32.0).clamp(390.0, 512.0);
    let mw = (logical_w * sf).round() as i32;
    let mh = (logical_h * sf).round() as i32;
    let gap = (12.0 * sf).round() as i32;
    let pad = (10.0 * sf).round() as i32;
    let (mx, my) =
        compute_side_menu_pos_preferring(pet_rect, work_area, (mw, mh), gap, pad, true);
    Some((mx, my, logical_w, logical_h))
}

fn compute_tray_menu_pos(
    anchor: (i32, i32),
    full_mon: (i32, i32, i32, i32),
    work_area: (i32, i32, i32, i32),
    menu_size: (i32, i32),
    pad: i32,
) -> (i32, i32) {
    let (ax, ay) = anchor;
    let (mx0, my0, mw0, _mh0) = full_mon;
    let (wx, wy, ww, wh) = work_area;
    let (mw, mh) = menu_size;

    let min_x = wx + pad;
    let max_x = (wx + ww - mw - pad).max(min_x);
    let min_y = wy + pad;
    let max_y = (wy + wh - mh - pad).max(min_y);

    // Left vertical panel
    if wx > mx0 && ax < wx {
        let my = (ay - mh / 2).clamp(min_y, max_y);
        return (min_x, my);
    }
    // Right vertical panel
    if wx + ww < mx0 + mw0 && ax >= wx + ww {
        let my = (ay - mh / 2).clamp(min_y, max_y);
        return (max_x, my);
    }
    // Top panel
    if (wy > my0 && ay < wy) || ay < wy + wh / 3 {
        let mx = (ax - mw / 2).clamp(min_x, max_x);
        return (mx, min_y);
    }
    // Bottom panel (default on UKUI / KylinOS V10)
    let mx = (ax - mw / 2).clamp(min_x, max_x);
    (mx, max_y)
}

fn tray_menu_geometry(app: &AppHandle, anchor: (i32, i32)) -> Option<(i32, i32, f64, f64)> {
    let main_win = app.get_webview_window("main")?;
    let monitors = main_win.available_monitors().unwrap_or_default();
    let (ax, ay) = anchor;

    let matched = monitors
        .iter()
        .find(|m| {
            let p = m.position();
            let s = m.size();
            ax >= p.x && ax < p.x + s.width as i32 && ay >= p.y && ay < p.y + s.height as i32
        })
        .cloned()
        .or_else(|| {
            monitors.into_iter().min_by_key(|m| {
                let p = m.position();
                let s = m.size();
                let cx = p.x + (s.width as i32) / 2;
                let cy = p.y + (s.height as i32) / 2;
                let dx = i64::from(ax - cx);
                let dy = i64::from(ay - cy);
                dx * dx + dy * dy
            })
        })
        .or_else(|| main_win.primary_monitor().ok().flatten());

    let (sf, full_mon, work_area) = if let Some(mon) = matched {
        let sf = mon.scale_factor().max(0.5);
        let mp = mon.position();
        let ms = mon.size();
        let full = (mp.x, mp.y, ms.width as i32, ms.height as i32);
        let wa = mon.work_area();
        let work = if wa.size.width > 0 && wa.size.height > 0 {
            (
                wa.position.x,
                wa.position.y,
                wa.size.width as i32,
                wa.size.height as i32,
            )
        } else {
            let taskbar_margin = (48.0 * sf).round() as i32;
            (
                mp.x,
                mp.y,
                ms.width as i32,
                (ms.height as i32 - taskbar_margin).max(320),
            )
        };
        (sf, full, work)
    } else {
        let sf = main_win.scale_factor().unwrap_or(1.0).max(0.5);
        let (sw, sh) = input_hook::linux_hook::primary_screen_size();
        let full = (0, 0, sw, sh);
        let work = (0, 0, sw, (sh - 48).max(320));
        (sf, full, work)
    };

    let mon_logical_h = work_area.3 as f64 / sf;
    let menu_logical_h = (mon_logical_h - 24.0).clamp(360.0, 608.0);
    let mw = (SIDE_MENU_LOGICAL_W * sf).round() as i32;
    let mh = (menu_logical_h * sf).round() as i32;
    let pad = (10.0 * sf).round() as i32;
    let (mx, my) = compute_tray_menu_pos(anchor, full_mon, work_area, (mw, mh), pad);
    Some((mx, my, SIDE_MENU_LOGICAL_W, menu_logical_h))
}

fn reposition_context_menu_if_open(app: &AppHandle) {
    let tray_anchored = app.state::<AppState>().menu_anchor_tray.load(Ordering::Acquire);
    if !tray_anchored {
        if let Some(menu_win) = app.get_webview_window("menu") {
            if menu_win.is_visible().unwrap_or(false) {
                if let Some((mx, my, lw, lh)) = side_menu_geometry(app, None) {
                    let _ = menu_win.set_logical_size(LogicalSize::new(lw, lh));
                    let _ = menu_win.set_position(PhysicalPosition::new(mx, my));
                }
            }
        }
    }
    if let Some(w_win) = app.get_webview_window("wardrobe") {
        if w_win.is_visible().unwrap_or(false) {
            if let Some((mx, my, lw, lh)) = side_menu_geometry(app, None) {
                let _ = w_win.set_logical_size(LogicalSize::new(lw, lh));
                let _ = w_win.set_position(PhysicalPosition::new(mx, my));
            }
        }
    }
}

fn should_run_periodic_webview_trim(
    elapsed_since_last_trim: Duration,
    min_interval: Duration,
    menu_open: bool,
    dragging: bool,
    recent_input: bool,
    shutting_down: bool,
) -> bool {
    !shutting_down
        && elapsed_since_last_trim >= min_interval
        && !menu_open
        && !dragging
        && !recent_input
}

pub fn trim_os_idle_memory(_app: &tauri::AppHandle, force: bool) {
    trim_kylin_memory(force);
}

fn trim_kylin_memory(force: bool) {
    if APP_SHUTTING_DOWN.load(Ordering::Acquire) {
        return;
    }
    static LAST_TRIM_MS: AtomicU64 = AtomicU64::new(0);
    let now_ms = SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let prev = LAST_TRIM_MS.load(Ordering::Relaxed);
    if !force && now_ms.saturating_sub(prev) < 8_000 {
        return;
    }
    LAST_TRIM_MS.store(now_ms, Ordering::Relaxed);
    gtk_shell::trim_memory();
}

fn start_periodic_memory_trim(app: AppHandle) {
    let _ = std::thread::Builder::new()
        .name("kuro-kylin-trim".to_string())
        .spawn(move || {
            std::thread::sleep(Duration::from_secs(
                PERIODIC_WEBVIEW_TRIM_STARTUP_SETTLE_SECS,
            ));
            if APP_SHUTTING_DOWN.load(Ordering::Acquire) {
                return;
            }
            trim_kylin_memory(true);

            let check_interval = Duration::from_secs(PERIODIC_WEBVIEW_TRIM_CHECK_INTERVAL_SECS);
            let min_interval = Duration::from_secs(PERIODIC_WEBVIEW_TRIM_MIN_INTERVAL_SECS);
            let mut last_trim = Instant::now();
            loop {
                std::thread::sleep(check_interval);
                let shutting_down = APP_SHUTTING_DOWN.load(Ordering::Acquire);
                if shutting_down {
                    break;
                }
                let state = app.state::<AppState>();
                let menu_open = state.menu_open.load(Ordering::Acquire)
                    || state.menu_creating.load(Ordering::Acquire)
                    || state.wardrobe_open.load(Ordering::Acquire)
                    || state.wardrobe_creating.load(Ordering::Acquire)
                    || state.piano_menu_open.load(Ordering::Acquire)
                    || state.piano_menu_creating.load(Ordering::Acquire);
                let dragging = state.dragging.load(Ordering::Acquire);
                let recent_input =
                    input_hook::has_recent_key_or_click(PERIODIC_WEBVIEW_TRIM_INPUT_QUIET_MS);
                if should_run_periodic_webview_trim(
                    last_trim.elapsed(),
                    min_interval,
                    menu_open,
                    dragging,
                    recent_input,
                    shutting_down,
                ) {
                    trim_kylin_memory(false);
                    last_trim = Instant::now();
                }
            }
        });
}

fn schedule_side_menu_idle_destroy(app: AppHandle) {
    let gen = app
        .state::<AppState>()
        .menu_close_gen
        .fetch_add(1, Ordering::AcqRel)
        + 1;
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(SIDE_MENU_IDLE_DESTROY_SECS));
        if APP_SHUTTING_DOWN.load(Ordering::Acquire) {
            return;
        }
        let state = app.state::<AppState>();
        if state.menu_open.load(Ordering::Acquire)
            || state.menu_creating.load(Ordering::Acquire)
            || state.menu_close_gen.load(Ordering::Acquire) != gen
        {
            return;
        }
        let handle = app.clone();
        let destroyed = gtk_shell::dispatch_main_sync(move || {
            if APP_SHUTTING_DOWN.load(Ordering::Acquire) {
                return false;
            }
            let state = handle.state::<AppState>();
            let should_destroy = !state.menu_open.load(Ordering::Acquire)
                && !state.menu_creating.load(Ordering::Acquire)
                && state.menu_close_gen.load(Ordering::Acquire) == gen;
            if should_destroy {
                if let Some(menu_win) = handle.get_webview_window("menu") {
                    let _ = menu_win.destroy();
                    return true;
                }
            }
            false
        });
        if destroyed && !APP_SHUTTING_DOWN.load(Ordering::Acquire) {
            std::thread::sleep(Duration::from_millis(250));
            trim_kylin_memory(true);
        }
    });
}

fn open_context_menu_with_anchor(
    app: &AppHandle,
    tray_anchor: Option<(i32, i32)>,
    visual_bounds: Option<VisualHorizontalBounds>,
) -> Result<(), String> {
    close_wardrobe_window(app);
    let (geom, anchored_to_tray) = match tray_anchor {
        Some(anchor) => match tray_menu_geometry(app, anchor) {
            Some(g) => (Some(g), true),
            None => (side_menu_geometry(app, visual_bounds), false),
        },
        None => (side_menu_geometry(app, visual_bounds), false),
    };
    let Some((mx, my, lw, lh)) = geom else {
        return Err("menu_geometry returned None".into());
    };
    let state = app.state::<AppState>();
    state.menu_close_gen.fetch_add(1, Ordering::AcqRel);

    if app.get_webview_window("menu").is_none() {
        if state
            .menu_creating
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            return Ok(());
        }
        let url = state.bridge.page_url("menu.html");
        let init_script = state.bridge.build_init_script("menu");
        let res = state.win_mgr.create_window(WindowCreateOptions {
            label: "menu".to_string(),
            title: "KuroCat Menu".to_string(),
            url,
            init_script,
            icon_path: state.icon_path.clone(),
            width: lw.round() as i32,
            height: lh.round() as i32,
            decorated: false,
            resizable: false,
            transparent: true,
            always_on_top: true,
            skip_taskbar: true,
            accept_focus: true,
            initial_visible: false,
        });
        state.menu_creating.store(false, Ordering::Release);
        res.map_err(|e| e.to_string())?;
    }

    *state.menu_opened_at.lock().unwrap() = Instant::now();
    state
        .menu_anchor_tray
        .store(anchored_to_tray, Ordering::Release);
    state.menu_open.store(true, Ordering::Release);

    if let Some(menu_win) = app.get_webview_window("menu") {
        let _ = menu_win.set_position(PhysicalPosition::new(mx, my));
        let _ = menu_win.set_logical_size(LogicalSize::new(lw, lh));
        let _ = menu_win.set_always_on_top(true);
        let _ = menu_win.show();
        let _ = menu_win.set_position(PhysicalPosition::new(mx, my));
        let _ = menu_win.set_focus();
    }
    let _ = app.emit("kuro-menu-opened", ());
    Ok(())
}

pub fn open_context_menu(
    app: &AppHandle,
    visual_bounds: Option<VisualHorizontalBounds>,
) -> Result<(), String> {
    open_context_menu_with_anchor(app, None, visual_bounds)
}

pub fn open_context_menu_from_tray(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<AppState>();
    let paused = state.paused_guard.load(Ordering::SeqCst);
    let visible = is_pet_visible(app);
    let tray_anchor = if paused || !visible {
        input_hook::linux_hook::cursor_pos()
            .or_else(|| input_hook::linux_hook::query_pointer_state().map(|(x, y, _)| (x, y)))
    } else {
        None
    };
    open_context_menu_with_anchor(app, tray_anchor, None)
}

pub fn close_context_menu(app: &AppHandle) {
    if let Some(menu_win) = app.get_webview_window("menu") {
        let _ = menu_win.hide();
    }
    let state = app.state::<AppState>();
    state.menu_open.store(false, Ordering::Release);
    state.wardrobe_keep_open.store(false, Ordering::Release);
    schedule_side_menu_idle_destroy(app.clone());
}

fn schedule_wardrobe_idle_destroy(app: AppHandle) {
    let gen = app
        .state::<AppState>()
        .wardrobe_close_gen
        .fetch_add(1, Ordering::AcqRel)
        + 1;
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(SIDE_MENU_IDLE_DESTROY_SECS));
        if APP_SHUTTING_DOWN.load(Ordering::Acquire) {
            return;
        }
        let state = app.state::<AppState>();
        if state.wardrobe_open.load(Ordering::Acquire)
            || state.wardrobe_creating.load(Ordering::Acquire)
            || state.wardrobe_close_gen.load(Ordering::Acquire) != gen
        {
            return;
        }
        let handle = app.clone();
        let destroyed = gtk_shell::dispatch_main_sync(move || {
            if APP_SHUTTING_DOWN.load(Ordering::Acquire) {
                return false;
            }
            let state = handle.state::<AppState>();
            let should_destroy = !state.wardrobe_open.load(Ordering::Acquire)
                && !state.wardrobe_creating.load(Ordering::Acquire)
                && state.wardrobe_close_gen.load(Ordering::Acquire) == gen;
            if should_destroy {
                if let Some(w_win) = handle.get_webview_window("wardrobe") {
                    let _ = w_win.destroy();
                    return true;
                }
            }
            false
        });
        if destroyed && !APP_SHUTTING_DOWN.load(Ordering::Acquire) {
            std::thread::sleep(Duration::from_millis(250));
            trim_kylin_memory(true);
        }
    });
}

pub fn close_wardrobe_window(app: &AppHandle) {
    if let Some(w_win) = app.get_webview_window("wardrobe") {
        let _ = w_win.hide();
    }
    let state = app.state::<AppState>();
    state.wardrobe_open.store(false, Ordering::Release);
    state.wardrobe_keep_open.store(false, Ordering::Release);
    schedule_wardrobe_idle_destroy(app.clone());
}

pub fn open_wardrobe_window(
    app: &AppHandle,
    visual_bounds: Option<VisualHorizontalBounds>,
) -> Result<(), String> {
    close_context_menu(app);
    let Some((mx, my, lw, lh)) = side_menu_geometry(app, visual_bounds) else {
        return Err("wardrobe_geometry returned None".into());
    };
    let state = app.state::<AppState>();
    state.wardrobe_close_gen.fetch_add(1, Ordering::AcqRel);

    if app.get_webview_window("wardrobe").is_none() {
        if state
            .wardrobe_creating
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            return Ok(());
        }
        let url = state.bridge.page_url("wardrobe.html");
        let init_script = state.bridge.build_init_script("wardrobe");
        let res = state.win_mgr.create_window(WindowCreateOptions {
            label: "wardrobe".to_string(),
            title: "KuroCat Wardrobe".to_string(),
            url,
            init_script,
            icon_path: state.icon_path.clone(),
            width: lw.round() as i32,
            height: lh.round() as i32,
            decorated: false,
            resizable: false,
            transparent: true,
            always_on_top: true,
            skip_taskbar: true,
            accept_focus: true,
            initial_visible: false,
        });
        state.wardrobe_creating.store(false, Ordering::Release);
        res.map_err(|e| e.to_string())?;
    }

    *state.wardrobe_opened_at.lock().unwrap() = Instant::now();
    state.wardrobe_open.store(true, Ordering::Release);

    if let Some(w_win) = app.get_webview_window("wardrobe") {
        let _ = w_win.set_position(PhysicalPosition::new(mx, my));
        let _ = w_win.set_logical_size(LogicalSize::new(lw, lh));
        let _ = w_win.set_always_on_top(true);
        let _ = w_win.show();
        let _ = w_win.set_position(PhysicalPosition::new(mx, my));
        let _ = w_win.set_focus();
    }
    let _ = app.emit("kuro-wardrobe-opened", ());
    Ok(())
}

fn close_piano_menu_kylin(app: &AppHandle) {
    app.state::<AppState>()
        .piano_menu_open
        .store(false, Ordering::Release);
    if let Some(piano_win) = app.get_webview_window("piano-menu") {
        let _ = piano_win.hide();
    }
}

fn reposition_piano_menu_if_open(app: &AppHandle) {
    if !app.state::<AppState>().piano_menu_open.load(Ordering::Acquire) {
        return;
    }
    let Some(piano_win) = app.get_webview_window("piano-menu") else {
        return;
    };
    if !piano_win.is_visible().unwrap_or(false) {
        return;
    }
    let Some((mx, my, lw, lh)) = piano_menu_geometry(app) else {
        return;
    };
    let _ = piano_win.set_logical_size(LogicalSize::new(lw, lh));
    let _ = piano_win.set_position(PhysicalPosition::new(mx, my));
}

fn open_piano_menu_kylin(app: &AppHandle) -> Result<bool, String> {
    let Some((mx, my, lw, lh)) = piano_menu_geometry(app) else {
        return Err("piano_menu_geometry returned None".into());
    };
    let state = app.state::<AppState>();

    if app.get_webview_window("piano-menu").is_none() {
        if state
            .piano_menu_creating
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            return Ok(true);
        }
        let url = state.bridge.page_url("piano-menu.html");
        let init_script = state.bridge.build_init_script("piano-menu");
        let res = state.win_mgr.create_window(WindowCreateOptions {
            label: "piano-menu".to_string(),
            title: "KuroCat Piano Hall".to_string(),
            url,
            init_script,
            icon_path: state.icon_path.clone(),
            width: lw.round() as i32,
            height: lh.round() as i32,
            decorated: false,
            resizable: false,
            transparent: true,
            always_on_top: true,
            skip_taskbar: true,
            accept_focus: true,
            initial_visible: false,
        });
        state.piano_menu_creating.store(false, Ordering::Release);
        res.map_err(|e| e.to_string())?;
    }

    state.piano_menu_open.store(true, Ordering::Release);
    if let Some(piano_win) = app.get_webview_window("piano-menu") {
        let _ = piano_win.set_position(PhysicalPosition::new(mx, my));
        let _ = piano_win.set_logical_size(LogicalSize::new(lw, lh));
        let _ = piano_win.set_always_on_top(true);
        let _ = piano_win.show();
        let _ = piano_win.set_position(PhysicalPosition::new(mx, my));
        let _ = piano_win.set_focus();
    }
    Ok(true)
}

// ---- Floating Desktop Aquarium Window & State (KylinOS / UOS / LoongArch Parity) ----

static AQUARIUM_IO_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static NEXT_AQUARIUM_WRITE_ID: AtomicUsize = AtomicUsize::new(0);
static AQUARIUM_PROGRAMMATIC_MOVE: AtomicBool = AtomicBool::new(false);

fn aquarium_io_lock() -> &'static Mutex<()> {
    AQUARIUM_IO_LOCK.get_or_init(|| Mutex::new(()))
}

fn clamp_aquarium_user_scale(v: f64) -> f64 {
    if v.is_finite() && v > 0.0 {
        v.clamp(AQUARIUM_MIN_USER_SCALE, AQUARIUM_MAX_USER_SCALE)
    } else {
        1.0
    }
}

fn extract_aquarium_user_scale(snapshot: &Option<Value>) -> f64 {
    snapshot
        .as_ref()
        .and_then(|v| v.get("userScale"))
        .and_then(|v| v.as_f64())
        .map(clamp_aquarium_user_scale)
        .unwrap_or(1.0)
}

fn aquarium_path_kylin() -> PathBuf {
    config::app_data_dir().join("aquarium.json")
}

fn load_aquarium_state_kylin() -> Option<Value> {
    let _guard = aquarium_io_lock().lock().ok()?;
    let raw = std::fs::read_to_string(aquarium_path_kylin()).ok()?;
    serde_json::from_str::<Value>(&raw).ok()
}

fn save_aquarium_state_kylin(snapshot: &Value) -> Result<Value, String> {
    let _guard = aquarium_io_lock().lock().map_err(|e| e.to_string())?;
    let path = aquarium_path_kylin();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let write_id = NEXT_AQUARIUM_WRITE_ID.fetch_add(1, Ordering::Relaxed);
    let mut tmp_os = path.as_os_str().to_os_string();
    tmp_os.push(format!(".{}.{write_id}.tmp", std::process::id()));
    let tmp_path = PathBuf::from(tmp_os);
    let bytes = serde_json::to_vec_pretty(snapshot).map_err(|e| e.to_string())?;
    {
        let mut f = std::fs::File::create(&tmp_path).map_err(|e| e.to_string())?;
        f.write_all(&bytes).map_err(|e| e.to_string())?;
        let _ = f.sync_all();
    }
    if std::fs::rename(&tmp_path, &path).is_err() {
        let _ = std::fs::copy(&tmp_path, &path);
        let _ = std::fs::remove_file(&tmp_path);
    }
    Ok(snapshot.clone())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct KylinAquariumDockInfo {
    open: bool,
    docked: bool,
    dock_side: String,
    x: i32,
    y: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct KylinAquariumRectInfo {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    scale_factor: f64,
    docked: bool,
    dock_side: String,
    user_scale: f64,
    base_logical_w: f64,
    base_logical_h: f64,
}

fn aquarium_logical_size(scale: f64, user_scale: f64) -> (f64, f64) {
    let pet_factor = scale.clamp(0.75, 1.32);
    let user_factor = clamp_aquarium_user_scale(user_scale);
    let factor = (pet_factor * user_factor).clamp(0.58, 1.75);
    let w = (AQUARIUM_BASE_LOGICAL_W * factor).round();
    let h = (w * (AQUARIUM_BASE_LOGICAL_H / AQUARIUM_BASE_LOGICAL_W)).round();
    (w, h)
}

fn compute_aquarium_dock_pos(
    pet_rect: (i32, i32, i32, i32),
    work_area: (i32, i32, i32, i32),
    aq_size: (i32, i32),
    gap: i32,
    pad: i32,
) -> (i32, i32, &'static str) {
    let (px, py, pw, ph) = pet_rect;
    let (wx, wy, ww, wh) = work_area;
    let (aw, ah) = aq_size;

    let min_x = wx + pad;
    let max_x = (wx + ww - aw - pad).max(min_x);
    let min_y = wy + pad;
    let max_y = (wy + wh - ah - pad).max(min_y);

    let prefer_right = px + pw / 2 <= wx + ww / 2;
    let space_left = (px - gap) - min_x;
    let space_right = (wx + ww - pad) - (px + pw + gap);

    let right_x = (px + pw + gap).clamp(min_x, max_x);
    let left_x = (px - aw - gap).clamp(min_x, max_x);
    let ay = (py + (ph - ah) / 2).clamp(min_y, max_y);

    if prefer_right {
        if space_right >= aw {
            return (right_x, ay, "right");
        }
        if space_left >= aw {
            return (left_x, ay, "left");
        }
        if space_right >= space_left {
            return (right_x, ay, "right");
        }
        return (left_x, ay, "left");
    }

    if space_left >= aw {
        return (left_x, ay, "left");
    }
    if space_right >= aw {
        return (right_x, ay, "right");
    }
    if space_left >= space_right {
        (left_x, ay, "left")
    } else {
        (right_x, ay, "right")
    }
}

fn rect_overlap_ratio(aq_rect: (i32, i32, i32, i32), pet_rect: (i32, i32, i32, i32)) -> f64 {
    let (ax, ay, aw, ah) = aq_rect;
    let (px, py, pw, ph) = pet_rect;
    if aw <= 0 || ah <= 0 || pw <= 0 || ph <= 0 {
        return 0.0;
    }
    let inter_w = ((ax + aw).min(px + pw) - ax.max(px)).max(0);
    let inter_h = ((ay + ah).min(py + ph) - ay.max(py)).max(0);
    let inter_area = f64::from(inter_w) * f64::from(inter_h);
    let aq_area = f64::from(aw) * f64::from(ah);
    (inter_area / aq_area).clamp(0.0, 1.0)
}

#[allow(clippy::too_many_arguments)]
fn resolve_aquarium_open_pos(
    docked: bool,
    free_pos: Option<(i32, i32)>,
    pet_rect: (i32, i32, i32, i32),
    work_area: (i32, i32, i32, i32),
    free_monitor_work_area: Option<(i32, i32, i32, i32)>,
    aq_size: (i32, i32),
    gap: i32,
    pad: i32,
) -> (i32, i32, &'static str, bool) {
    let (dock_x, dock_y, dock_side) =
        compute_aquarium_dock_pos(pet_rect, work_area, aq_size, gap, pad);
    if docked {
        return (dock_x, dock_y, dock_side, true);
    }
    let (Some((fx, fy)), Some((wx, wy, ww, wh))) = (free_pos, free_monitor_work_area) else {
        return (dock_x, dock_y, dock_side, true);
    };
    let (aw, ah) = aq_size;
    let min_x = wx + pad;
    let max_x = (wx + ww - aw - pad).max(min_x);
    let min_y = wy + pad;
    let max_y = (wy + wh - ah - pad).max(min_y);
    let clamped_x = fx.clamp(min_x, max_x);
    let clamped_y = fy.clamp(min_y, max_y);
    if rect_overlap_ratio((clamped_x, clamped_y, aw, ah), pet_rect) > 0.08 {
        return (dock_x, dock_y, dock_side, true);
    }
    (clamped_x, clamped_y, dock_side, false)
}

struct KylinAquariumLayout {
    dock_x: i32,
    dock_y: i32,
    dock_side: &'static str,
    lw: f64,
    lh: f64,
    aw: i32,
    ah: i32,
    gap: i32,
    pad: i32,
    sf: f64,
    pet_rect: (i32, i32, i32, i32),
    work_area: (i32, i32, i32, i32),
}

fn current_aquarium_layout_kylin(
    app: &AppHandle,
    override_scale: Option<f64>,
) -> Option<KylinAquariumLayout> {
    let (pet_rect, work_area, sf) = current_pet_visual_rect_and_monitor_kylin(app)?;
    let state = app.state::<AppState>();
    let scale = override_scale.unwrap_or_else(|| state.settings.lock().map(|s| s.scale).unwrap_or(1.0));
    let user_scale = state
        .aquarium_custom_scale
        .lock()
        .map(|u| clamp_aquarium_user_scale(*u))
        .unwrap_or(1.0);
    let (lw, lh) = aquarium_logical_size(scale, user_scale);
    let aw = (lw * sf).round() as i32;
    let ah = (lh * sf).round() as i32;
    let gap = (10.0 * sf).round() as i32;
    let pad = (8.0 * sf).round() as i32;
    let (dock_x, dock_y, dock_side) =
        compute_aquarium_dock_pos(pet_rect, work_area, (aw, ah), gap, pad);
    Some(KylinAquariumLayout {
        dock_x,
        dock_y,
        dock_side,
        lw,
        lh,
        aw,
        ah,
        gap,
        pad,
        sf,
        pet_rect,
        work_area,
    })
}

fn current_aquarium_geometry_kylin(
    app: &AppHandle,
    override_scale: Option<f64>,
) -> Option<(i32, i32, &'static str, f64, f64, f64)> {
    let layout = current_aquarium_layout_kylin(app, override_scale)?;
    Some((
        layout.dock_x,
        layout.dock_y,
        layout.dock_side,
        layout.lw,
        layout.lh,
        layout.sf,
    ))
}

fn work_area_for_free_pos_kylin(
    app: &AppHandle,
    fx: i32,
    fy: i32,
    aw: i32,
    ah: i32,
    fallback_work_area: (i32, i32, i32, i32),
    pad: i32,
) -> Option<(i32, i32, i32, i32)> {
    let monitors = app
        .get_webview_window("main")
        .and_then(|w| w.available_monitors().ok())
        .unwrap_or_default();
    if monitors.is_empty() {
        let (wx, wy, ww, wh) = fallback_work_area;
        let visible = fx + aw > wx + pad
            && fx < wx + ww - pad
            && fy + ah > wy + pad
            && fy < wy + wh - pad;
        return visible.then_some(fallback_work_area);
    }
    let extract_work = |mon: &tauri::Monitor| {
        let wa = mon.work_area();
        if wa.size.width > 0 && wa.size.height > 0 {
            (
                wa.position.x,
                wa.position.y,
                wa.size.width as i32,
                wa.size.height as i32,
            )
        } else {
            let p = mon.position();
            let s = mon.size();
            (p.x, p.y, s.width as i32, s.height as i32)
        }
    };
    let cx = fx + aw / 2;
    let cy = fy + ah / 2;
    for mon in &monitors {
        let work = extract_work(mon);
        if cx >= work.0 && cx < work.0 + work.2 && cy >= work.1 && cy < work.1 + work.3 {
            return Some(work);
        }
    }
    for mon in &monitors {
        let work = extract_work(mon);
        let visible = fx + aw > work.0 + pad
            && fx < work.0 + work.2 - pad
            && fy + ah > work.1 + pad
            && fy < work.1 + work.3 - pad;
        if visible {
            return Some(work);
        }
    }
    None
}

fn patch_snapshot_dock_fields(
    snapshot: &mut Value,
    docked: bool,
    dock_side: Option<&str>,
) -> bool {
    let Some(obj) = snapshot.as_object_mut() else {
        return false;
    };
    let mut changed = false;
    if obj.get("docked").and_then(|v| v.as_bool()) != Some(docked) {
        obj.insert("docked".to_string(), Value::Bool(docked));
        changed = true;
    }
    if let Some(side) = dock_side {
        if obj.get("dockSide").and_then(|v| v.as_str()) != Some(side) {
            obj.insert("dockSide".to_string(), Value::String(side.to_string()));
            changed = true;
        }
    }
    changed
}

fn sync_aquarium_snapshot_dock_state_kylin(app: &AppHandle, docked: bool, dock_side: &str) {
    let state = app.state::<AppState>();
    let updated = {
        let mut guard = state.aquarium_snapshot.lock().unwrap();
        if guard.is_none() {
            *guard = load_aquarium_state_kylin();
        }
        if let Some(ref mut snap) = *guard {
            if patch_snapshot_dock_fields(snap, docked, Some(dock_side)) {
                Some(snap.clone())
            } else {
                None
            }
        } else {
            None
        }
    };
    if let Some(snap) = updated {
        let _ = save_aquarium_state_kylin(&snap);
    }
}

fn docked_aquarium_side_if_open(app: &AppHandle) -> Option<String> {
    let state = app.state::<AppState>();
    if !state.aquarium_open.load(Ordering::Acquire) || !state.aquarium_docked.load(Ordering::Acquire) {
        return None;
    }
    app.get_webview_window(AQUARIUM_WINDOW_LABEL)?;
    state.aquarium_dock_side.lock().ok().map(|s| s.clone())
}

fn apply_aquarium_pos(win: &WebviewWindow, x: i32, y: i32) {
    AQUARIUM_PROGRAMMATIC_MOVE.store(true, Ordering::Release);
    let _ = win.set_position(PhysicalPosition::new(x, y));
    AQUARIUM_PROGRAMMATIC_MOVE.store(false, Ordering::Release);
}

fn build_aquarium_dock_info(app: &AppHandle, x: i32, y: i32, side: &str) -> KylinAquariumDockInfo {
    let state = app.state::<AppState>();
    KylinAquariumDockInfo {
        open: state.aquarium_open.load(Ordering::Acquire),
        docked: state.aquarium_docked.load(Ordering::Acquire),
        dock_side: side.to_string(),
        x,
        y,
    }
}

fn sync_aquarium_if_docked(app: &AppHandle, override_scale: Option<f64>) -> Option<KylinAquariumDockInfo> {
    let state = app.state::<AppState>();
    if !state.aquarium_open.load(Ordering::Acquire) || !state.aquarium_docked.load(Ordering::Acquire) {
        return None;
    }
    let aq_win = app.get_webview_window(AQUARIUM_WINDOW_LABEL)?;
    let (ax, ay, side, lw, lh, sf) = current_aquarium_geometry_kylin(app, override_scale)?;
    let prev_side = {
        let mut s = state.aquarium_dock_side.lock().unwrap();
        let prev = s.clone();
        *s = side.to_string();
        prev
    };
    let needs_resize = match linux_window_client_rect(&aq_win) {
        Some((_, _, sw, sh)) => {
            let target_w = (lw * sf).round() as i32;
            let target_h = (lh * sf).round() as i32;
            (sw as i32 - target_w).abs() > 2 || (sh as i32 - target_h).abs() > 2
        }
        None => override_scale.is_some(),
    };
    if override_scale.is_some() || needs_resize {
        let _ = aq_win.set_logical_size(LogicalSize::new(lw, lh));
    }
    let needs_move = match linux_window_client_rect(&aq_win) {
        Some((cx, cy, _, _)) => (cx - ax).abs() > 1 || (cy - ay).abs() > 1,
        None => true,
    };
    if needs_move {
        apply_aquarium_pos(&aq_win, ax, ay);
    }
    let info = build_aquarium_dock_info(app, ax, ay, side);
    if prev_side != side || override_scale.is_some() {
        let _ = app.emit("kuro-aquarium-dock", &info);
    }
    Some(info)
}

fn sync_aquarium_always_on_top(app: &AppHandle, on_top: bool) {
    if let Some(win) = app.get_webview_window(AQUARIUM_WINDOW_LABEL) {
        let _ = win.set_always_on_top(on_top);
    }
}

fn sync_aquarium_visibility(app: &AppHandle, visible: bool) {
    let state = app.state::<AppState>();
    if !state.aquarium_open.load(Ordering::Acquire) {
        return;
    }
    if let Some(win) = app.get_webview_window(AQUARIUM_WINDOW_LABEL) {
        if visible {
            let _ = sync_aquarium_if_docked(app, None);
            let _ = win.show();
            let on_top = state
                .settings
                .lock()
                .map(|s| s.always_on_top)
                .unwrap_or(true);
            sync_aquarium_always_on_top(app, on_top);
        } else {
            let _ = win.hide();
        }
    }
}

fn open_aquarium_window_kylin(app: &AppHandle) -> Result<KylinAquariumDockInfo, String> {
    let Some(layout) = current_aquarium_layout_kylin(app, None) else {
        return Err("aquarium geometry unavailable (main window not ready)".into());
    };
    let (ax, ay, side, lw, lh) = (
        layout.dock_x,
        layout.dock_y,
        layout.dock_side,
        layout.lw,
        layout.lh,
    );
    let state = app.state::<AppState>();
    let on_top = state
        .settings
        .lock()
        .map(|s| s.always_on_top)
        .unwrap_or(true);

    if app.get_webview_window(AQUARIUM_WINDOW_LABEL).is_none() {
        if state
            .aquarium_creating
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            return Ok(build_aquarium_dock_info(app, ax, ay, side));
        }
        let url = state.bridge.page_url("aquarium.html");
        let init_script = state.bridge.build_init_script(AQUARIUM_WINDOW_LABEL);
        let res = state.win_mgr.create_window(WindowCreateOptions {
            label: AQUARIUM_WINDOW_LABEL.to_string(),
            title: "KuroCat Aquarium".to_string(),
            url,
            init_script,
            icon_path: state.icon_path.clone(),
            width: lw.round() as i32,
            height: lh.round() as i32,
            decorated: false,
            resizable: false,
            transparent: true,
            always_on_top: on_top,
            skip_taskbar: true,
            accept_focus: false,
            initial_visible: false,
        });
        state.aquarium_creating.store(false, Ordering::Release);
        res.map_err(|e| e.to_string())?;
    }

    state.aquarium_open.store(true, Ordering::Release);
    let docked = state.aquarium_docked.load(Ordering::Acquire);
    let saved_free = *state.aquarium_free_pos.lock().unwrap();
    let free_monitor_work_area = saved_free.and_then(|(fx, fy)| {
        work_area_for_free_pos_kylin(
            app,
            fx,
            fy,
            layout.aw,
            layout.ah,
            layout.work_area,
            layout.pad,
        )
    });
    let (target_x, target_y, resolved_side, effective_docked) = resolve_aquarium_open_pos(
        docked,
        saved_free,
        layout.pet_rect,
        layout.work_area,
        free_monitor_work_area,
        (layout.aw, layout.ah),
        layout.gap,
        layout.pad,
    );
    if effective_docked {
        state.aquarium_docked.store(true, Ordering::Release);
        *state.aquarium_free_pos.lock().unwrap() = None;
    } else if saved_free != Some((target_x, target_y)) {
        *state.aquarium_free_pos.lock().unwrap() = Some((target_x, target_y));
    }
    *state.aquarium_dock_side.lock().unwrap() = resolved_side.to_string();
    sync_aquarium_snapshot_dock_state_kylin(app, effective_docked, resolved_side);

    if let Some(aq_win) = app.get_webview_window(AQUARIUM_WINDOW_LABEL) {
        let _ = aq_win.set_logical_size(LogicalSize::new(lw, lh));
        apply_aquarium_pos(&aq_win, target_x, target_y);
        sync_aquarium_always_on_top(app, on_top);
        let should_show = !state.paused_guard.load(Ordering::Acquire)
            && !state
                .settings
                .lock()
                .map(|s| should_hide_desktop_pet(&s))
                .unwrap_or(false);
        if should_show {
            let _ = aq_win.show();
            apply_aquarium_pos(&aq_win, target_x, target_y);
        }
    }

    let info = build_aquarium_dock_info(app, target_x, target_y, resolved_side);
    let _ = app.emit("kuro-aquarium-visibility", true);
    let _ = app.emit("kuro-aquarium-dock", &info);
    Ok(info)
}

fn close_aquarium_window_kylin(app: &AppHandle) {
    app.state::<AppState>()
        .aquarium_open
        .store(false, Ordering::Release);
    if let Some(win) = app.get_webview_window(AQUARIUM_WINDOW_LABEL) {
        let _ = win.hide();
    }
    let _ = app.emit("kuro-aquarium-visibility", false);
}

fn aquarium_snap_to_pet_kylin(app: &AppHandle) -> Option<KylinAquariumDockInfo> {
    let state = app.state::<AppState>();
    state.aquarium_docked.store(true, Ordering::Release);
    *state.aquarium_free_pos.lock().unwrap() = None;
    let info = sync_aquarium_if_docked(app, None)?;
    sync_aquarium_snapshot_dock_state_kylin(app, info.docked, &info.dock_side);
    let _ = app.emit("kuro-aquarium-dock", &info);
    Some(info)
}

fn aquarium_finish_drag_kylin(app: &AppHandle) -> Option<KylinAquariumDockInfo> {
    let win = app.get_webview_window(AQUARIUM_WINDOW_LABEL)?;
    let (cur_x, cur_y, _, _) = linux_window_client_rect(&win)?;
    let (ideal_x, ideal_y, side, _lw, _lh, sf) = current_aquarium_geometry_kylin(app, None)?;
    let snap_dx = (64.0 * sf).round() as i32;
    let snap_dy = (92.0 * sf).round() as i32;
    let state = app.state::<AppState>();

    let info = if (cur_x - ideal_x).abs() <= snap_dx && (cur_y - ideal_y).abs() <= snap_dy {
        state.aquarium_docked.store(true, Ordering::Release);
        *state.aquarium_free_pos.lock().unwrap() = None;
        *state.aquarium_dock_side.lock().unwrap() = side.to_string();
        apply_aquarium_pos(&win, ideal_x, ideal_y);
        build_aquarium_dock_info(app, ideal_x, ideal_y, side)
    } else {
        state.aquarium_docked.store(false, Ordering::Release);
        *state.aquarium_free_pos.lock().unwrap() = Some((cur_x, cur_y));
        *state.aquarium_dock_side.lock().unwrap() = side.to_string();
        build_aquarium_dock_info(app, cur_x, cur_y, side)
    };
    sync_aquarium_snapshot_dock_state_kylin(app, info.docked, &info.dock_side);
    let _ = app.emit("kuro-aquarium-dock", &info);
    Some(info)
}

fn aquarium_get_dock_info_kylin(app: &AppHandle) -> KylinAquariumDockInfo {
    let state = app.state::<AppState>();
    let side = state
        .aquarium_dock_side
        .lock()
        .map(|s| s.clone())
        .unwrap_or_else(|_| "right".to_string());
    let (x, y) = app
        .get_webview_window(AQUARIUM_WINDOW_LABEL)
        .and_then(|w| linux_window_client_rect(&w))
        .map(|(px, py, _, _)| (px, py))
        .unwrap_or((0, 0));
    build_aquarium_dock_info(app, x, y, &side)
}

fn aquarium_get_rect_kylin(app: &AppHandle) -> Option<KylinAquariumRectInfo> {
    let win = app.get_webview_window(AQUARIUM_WINDOW_LABEL)?;
    let (x, y, width, height) = linux_window_client_rect(&win)?;
    let sf = win.scale_factor().unwrap_or(1.0);
    let state = app.state::<AppState>();
    let docked = state.aquarium_docked.load(Ordering::Acquire);
    let dock_side = state
        .aquarium_dock_side
        .lock()
        .map(|s| s.clone())
        .unwrap_or_else(|_| "right".to_string());
    let user_scale = state
        .aquarium_custom_scale
        .lock()
        .map(|u| clamp_aquarium_user_scale(*u))
        .unwrap_or(1.0);
    let pet_scale = state.settings.lock().map(|s| s.scale).unwrap_or(1.0);
    let (base_logical_w, base_logical_h) = aquarium_logical_size(pet_scale, 1.0);
    Some(KylinAquariumRectInfo {
        x,
        y,
        width,
        height,
        scale_factor: sf,
        docked,
        dock_side,
        user_scale,
        base_logical_w,
        base_logical_h,
    })
}

fn aquarium_resize_proportional_kylin(
    app: &AppHandle,
    user_scale: f64,
    free_x: Option<i32>,
    free_y: Option<i32>,
) -> Option<KylinAquariumDockInfo> {
    let clamped = clamp_aquarium_user_scale(user_scale);
    let state = app.state::<AppState>();
    *state.aquarium_custom_scale.lock().unwrap() = clamped;
    let win = app.get_webview_window(AQUARIUM_WINDOW_LABEL)?;

    if state.aquarium_docked.load(Ordering::Acquire) {
        return sync_aquarium_if_docked(app, None);
    }

    let pet_scale = state.settings.lock().map(|s| s.scale).unwrap_or(1.0);
    let (lw, lh) = aquarium_logical_size(pet_scale, clamped);
    let _ = win.set_logical_size(LogicalSize::new(lw, lh));
    if let (Some(x), Some(y)) = (free_x, free_y) {
        *state.aquarium_free_pos.lock().unwrap() = Some((x, y));
        apply_aquarium_pos(&win, x, y);
        let side = state
            .aquarium_dock_side
            .lock()
            .map(|s| s.clone())
            .unwrap_or_else(|_| "right".to_string());
        return Some(build_aquarium_dock_info(app, x, y, &side));
    }
    Some(aquarium_get_dock_info_kylin(app))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct KylinCatSnapshotReply {
    data_url: String,
    mode: String,
    breed: String,
}

static KYLIN_SNAPSHOT_REQ_SEQ: AtomicU64 = AtomicU64::new(1);
static KYLIN_SNAPSHOT_WAITERS: std::sync::OnceLock<
    Mutex<std::collections::HashMap<u64, std::sync::mpsc::Sender<KylinCatSnapshotReply>>>,
> = std::sync::OnceLock::new();

fn kylin_snapshot_waiters(
) -> &'static Mutex<std::collections::HashMap<u64, std::sync::mpsc::Sender<KylinCatSnapshotReply>>>
{
    KYLIN_SNAPSHOT_WAITERS.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

static KYLIN_SKILL_HOST_MODES: OnceLock<Mutex<HashMap<String, &'static str>>> = OnceLock::new();

fn kylin_skill_host_modes() -> &'static Mutex<HashMap<String, &'static str>> {
    KYLIN_SKILL_HOST_MODES.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn open_skill_host_window_kylin(app: &AppHandle, skill_id: &str) -> Result<(), String> {
    open_skill_host_window_kylin_with_opts(app, skill_id, "skill-host", None)
}

fn open_skill_host_window_kylin_with_opts(
    app: &AppHandle,
    skill_id: &str,
    label: &str,
    loopback_role: Option<&str>,
) -> Result<(), String> {
    close_context_menu(app);
    let clean_id = skills::sanitize_skill_id_allow_dev(skill_id);
    let meta = skills::get_installed_skill(&clean_id).ok_or_else(|| "技能未安装".to_string())?;
    let is_interactive =
        loopback_role.is_none() && meta.window.mode.eq_ignore_ascii_case("interactive");
    let is_stage_overlay =
        loopback_role.is_none() && meta.window.mode.eq_ignore_ascii_case("stage-overlay");
    let overlay_like = is_interactive || is_stage_overlay;
    let mode_key: &'static str = if is_stage_overlay {
        "stage-overlay"
    } else if is_interactive {
        "interactive"
    } else if loopback_role.is_some() {
        "coop"
    } else {
        "panel"
    };
    let (win_w, win_h) = if is_interactive {
        (340, 46)
    } else if is_stage_overlay {
        (
            meta.window.width.clamp(220.0, 1280.0).round() as i32,
            meta.window.height.clamp(160.0, 900.0).round() as i32,
        )
    } else {
        (
            meta.window.width.clamp(240.0, 960.0).round() as i32,
            meta.window.height.clamp(110.0, 960.0).round() as i32,
        )
    };
    let title = meta
        .name
        .get("zh-CN")
        .or_else(|| meta.name.get("en-US"))
        .cloned()
        .unwrap_or_else(|| "KuroCat Skill".to_string());
    let full_title = match loopback_role {
        Some("host") => format!("KuroCat · {title} [Host]"),
        Some("guest") => format!("KuroCat · {title} [Guest]"),
        _ => format!("KuroCat · {title}"),
    };

    let state = app.state::<AppState>();

    if let Some(existing) = app.get_webview_window(label) {
        let prev_mode = kylin_skill_host_modes()
            .lock()
            .ok()
            .and_then(|m| m.get(label).copied());
        let same_mode = prev_mode == Some(mode_key);
        if loopback_role.is_none() && same_mode && !is_stage_overlay {
            if label == "skill-host" {
                state.win_mgr.apply_input_region(
                    label,
                    &crate::linux_webview::LinuxInputRegionShape::FullWindow,
                );
            }
            let _ = existing.set_logical_size(LogicalSize::new(win_w as f64, win_h as f64));
            let _ = existing.show();
            if !is_interactive {
                let _ = existing.set_focus();
            }
            let _ = app.emit_to(label, "kuro-skill-select", &clean_id);
            return Ok(());
        }
        let _ = existing.destroy();
        if let Ok(mut modes) = kylin_skill_host_modes().lock() {
            modes.remove(label);
        }
    }

    let encoded_id = clean_id.replace(':', "%3A");
    let mut url = format!("{}?skill={encoded_id}", state.bridge.page_url("skill-host.html"));
    if is_stage_overlay {
        url.push_str("&mode=stage-overlay");
    } else if is_interactive {
        url.push_str("&mode=interactive");
    }
    if let Some(role) = loopback_role {
        url.push_str(&format!("&loopbackRole={role}"));
    }
    let init_script = state.bridge.build_init_script(label);
    state
        .win_mgr
        .create_window(WindowCreateOptions {
            label: label.to_string(),
            title: full_title,
            url,
            init_script,
            icon_path: state.icon_path.clone(),
            width: win_w,
            height: win_h,
            decorated: !overlay_like,
            resizable: if overlay_like { false } else { meta.window.resizable },
            transparent: overlay_like,
            always_on_top: overlay_like,
            skip_taskbar: overlay_like,
            accept_focus: true,
            initial_visible: true,
        })
        .map_err(|e| format!("无法打开技能窗口: {e}"))?;
    if let Ok(mut modes) = kylin_skill_host_modes().lock() {
        modes.insert(label.to_string(), mode_key);
    }
    if is_stage_overlay {
        if let (Some(w), Some(main_win)) =
            (app.get_webview_window(label), app.get_webview_window("main"))
        {
            if let Some((mx, my, mw, mh)) = linux_window_client_rect(&main_win) {
                let sf = main_win.scale_factor().unwrap_or(1.0).max(0.5);
                let ov_w = (win_w as f64 * sf).round() as i32;
                let ov_h = (win_h as f64 * sf).round() as i32;
                let target_x = mx + (mw as i32) / 2 - ov_w / 2;
                let target_y = my + (mh as i32) / 2 - ov_h / 2;
                let _ = w.set_position(PhysicalPosition::new(target_x, target_y));
            }
        }
    } else if !is_interactive {
        if let Some(w) = app.get_webview_window(label) {
            let _ = w.set_focus();
        }
    }
    Ok(())
}

fn start_kylin_skills_workday_watcher(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(15));
        activity_stats::flush_if_dirty(false);
        companion_memory::flush_if_dirty(false);
        if let Some(due) = activity_stats::check_workday_reminder_due() {
            if let Some(skill) = skills::has_enabled_reminder_skill() {
                if due.auto_open {
                    let _ = open_skill_host_window_kylin(&app, &skill.id);
                }
                let payload = serde_json::json!({
                    "skillId": skill.id,
                    "clockOutTime": due.clock_out_time,
                    "autoOpen": due.auto_open,
                    "totalKeys": due.total_keys,
                    "totalClicks": due.total_clicks,
                });
                let _ = app.emit_to("main", "kuro-skill-workday-reminder", payload);
            }
        }
        for custom_due in skills::poll_due_custom_reminders() {
            let _ = app.emit_to("main", "kuro-skill-custom-reminder", &custom_due);
        }
    });
}

pub fn sync_live_capture_window(app: &AppHandle, enabled: bool, layout: &str) {
    let state = app.state::<AppState>();
    if !enabled {
        LIVE_WINDOW_OPEN.store(false, Ordering::Release);
        if let Some(w) = app.get_webview_window("live") {
            let _ = w.destroy();
        }
        return;
    }

    let (lw, lh) = window_dimensions(layout, 1.0);

    if let Some(existing) = app.get_webview_window("live") {
        let _ = existing.set_logical_size(LogicalSize::new(lw, lh));
        let _ = existing.show();
        LIVE_WINDOW_OPEN.store(true, Ordering::Release);
        return;
    }

    if state
        .live_creating
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .is_err()
    {
        return;
    }

    let url = state.bridge.page_url("obs.html?live=1");
    let init_script = state.bridge.build_init_script("live");
    let created = state.win_mgr.create_window(WindowCreateOptions {
        label: "live".to_string(),
        title: "KuroCat Live".to_string(),
        url,
        init_script,
        icon_path: state.icon_path.clone(),
        width: lw.round() as i32,
        height: lh.round() as i32,
        decorated: false,
        resizable: true,
        transparent: false,
        always_on_top: false,
        skip_taskbar: false,
        accept_focus: true,
        initial_visible: true,
    });
    if created.is_ok() {
        LIVE_WINDOW_OPEN.store(true, Ordering::Release);
    }
    state.live_creating.store(false, Ordering::Release);
}

fn close_live_capture_window(app: &AppHandle) {
    let state = app.state::<AppState>();
    LIVE_WINDOW_OPEN.store(false, Ordering::Release);
    if let Some(w) = app.get_webview_window("live") {
        let _ = w.destroy();
    }
    let updated = {
        let mut s = state.settings.lock().unwrap();
        if !s.live_capture_enabled && !s.live_hide_pet {
            return;
        }
        s.live_capture_enabled = false;
        s.live_hide_pet = false;
        save_settings(&s);
        s.clone()
    };
    if !state.paused_guard.load(Ordering::Relaxed) && !should_hide_desktop_pet(&updated) {
        set_pet_visible(app, true);
    }
    tray::sync_tray_from_app(app);
    let _ = app.emit("kuro-settings", updated);
}

pub fn trigger_treat_feed_internal(app: &AppHandle, flavor: Option<String>) {
    close_context_menu(app);
    let state = app.state::<AppState>();
    let resolved_flavor = {
        let mut s = state.settings.lock().unwrap();
        if crate::cats::is_non_cat_breed(&s.cat_breed) {
            state.treat_active.store(false, Ordering::Relaxed);
            return;
        }
        if let Some(raw) = flavor {
            let norm = config::normalize_treat_flavor(&raw);
            if s.treat_flavor != norm {
                s.treat_flavor = norm.clone();
                save_settings(&s);
                let _ = app.emit("kuro-settings", s.clone());
            }
            norm
        } else {
            config::normalize_treat_flavor(&s.treat_flavor)
        }
    };
    if !state.paused_guard.load(Ordering::Relaxed) {
        set_pet_visible(app, true);
    }
    handover_stage::cancel(app);
    state.treat_active.store(true, Ordering::Relaxed);
    let _ = app.emit(
        "kuro-treat-feed",
        json!({ "action": "start", "flavor": resolved_flavor }),
    );
}

fn should_cancel_handover_stage_on_settings_change(
    prev: &AppSettings,
    next: &AppSettings,
) -> bool {
    if prev == next {
        return false;
    }
    let mut next_ignoring_breed = next.clone();
    next_ignoring_breed.cat_breed = prev.cat_breed.clone();
    if *prev == next_ignoring_breed
        && next.lao_wu_handover
        && next.render_mode != "2d"
        && !crate::cats::is_non_cat_breed(&next.cat_breed)
        && !crate::cats::is_non_cat_breed(&prev.cat_breed)
    {
        return false;
    }
    true
}

pub fn update_settings(app: &AppHandle, mut patch: AppSettings) -> AppSettings {
    let state = app.state::<AppState>();
    patch.scale = patch.scale.clamp(0.20, 2.00);
    patch.opacity = config::normalize_opacity(patch.opacity);
    patch.sound_volume = config::normalize_sound_volume(patch.sound_volume);
    let clean_breed = sanitize_cat_id(&patch.cat_breed);
    patch.cat_breed = if cat_exists(&clean_breed) {
        clean_breed
    } else {
        "black".to_string()
    };
    if patch.mcp_port == 0 {
        patch.mcp_port = 27420;
    }
    if patch.obs_port == 0 {
        patch.obs_port = 27421;
    }
    if !patch.obs_enabled {
        patch.obs_hide_pet = false;
    }
    if !patch.live_capture_enabled {
        patch.live_hide_pet = false;
    }
    patch.live_chroma_color = config::normalize_live_chroma_color(&patch.live_chroma_color);
    patch.keyboard_layout = normalize_keyboard_layout(&patch.keyboard_layout);
    patch.keyboard_orientation = normalize_keyboard_orientation(&patch.keyboard_orientation);
    patch.tail_key_mode = normalize_tail_key_mode(&patch.tail_key_mode);
    patch.tail_key_ids = normalize_tail_key_ids(&patch.tail_key_ids);
    patch.render_mode = config::normalize_render_mode(&patch.render_mode);
    if patch.render_mode == "2d" && patch.cat_breed == "naiwa" {
        patch.cat_breed = "black".to_string();
    }
    patch.collar_color = config::normalize_collar_color(&patch.collar_color);
    patch.cat_name_tags = config::normalize_cat_name_tags(patch.cat_name_tags);
    patch.headphone_mode = config::normalize_headphone_mode(&patch.headphone_mode);
    patch.tablet_mode = config::normalize_tablet_mode(&patch.tablet_mode);
    patch.gamepad_mode = config::normalize_gamepad_mode(&patch.gamepad_mode);
    patch.eye_gaze_mode = config::normalize_eye_gaze_mode(&patch.eye_gaze_mode);
    patch.hover_fade_mode = config::normalize_hover_fade_mode(&patch.hover_fade_mode);
    patch.obs_eye_anchor = config::normalize_obs_eye_anchor(&patch.obs_eye_anchor);
    patch.fps_cap = config::normalize_fps_cap(patch.fps_cap);
    patch.language = config::normalize_language(&patch.language);
    patch.pause_hotkey = config::normalize_pause_hotkey(&patch.pause_hotkey);
    patch.desktop_hud_mode = config::normalize_desktop_hud_mode(&patch.desktop_hud_mode);
    patch.hud_hotkey = config::normalize_pause_hotkey(&patch.hud_hotkey);
    patch.treat_flavor = config::normalize_treat_flavor(&patch.treat_flavor);
    patch.companion_mode = config::normalize_companion_mode(&patch.companion_mode);
    patch.companion_bubble_style =
        config::normalize_companion_bubble_style(&patch.companion_bubble_style);
    patch.autostart_admin = false;

    let should_cancel_stage = {
        let s = state.settings.lock().unwrap();
        should_cancel_handover_stage_on_settings_change(&s, &patch)
    };
    if should_cancel_stage {
        handover_stage::cancel(app);
    }
    if !patch.lao_wu_handover {
        handover_stage::ensure_canonical_width(app);
    }

    let (
        prev_autostart,
        prev_scale,
        prev_layout,
        prev_hide_pet,
        prev_live_enabled,
        prev_pause_hotkey,
        prev_hud_hotkey,
        prev_always_on_top,
        prev_yield_on_fullscreen,
        prev_render_mode,
        prev_cat_breed,
    ) = {
        let s = state.settings.lock().unwrap();
        (
            s.autostart,
            s.scale,
            s.keyboard_layout.clone(),
            should_hide_desktop_pet(&s),
            s.live_capture_enabled,
            s.pause_hotkey.clone(),
            s.hud_hotkey.clone(),
            s.always_on_top,
            s.yield_on_fullscreen,
            s.render_mode.clone(),
            s.cat_breed.clone(),
        )
    };

    if patch.autostart != prev_autostart {
        if set_windows_autostart(patch.autostart).is_err() {
            patch.autostart = prev_autostart;
        }
    }

    state.mcp_enabled.store(patch.mcp_enabled, Ordering::Relaxed);
    mcp::set_ask_enabled(patch.mcp_enabled && patch.ask_bubble_enabled);
    input_hook::set_expression_hotkeys_enabled(patch.expression_hotkeys);
    if patch.pause_hotkey != prev_pause_hotkey {
        input_hook::set_pause_hotkey(&patch.pause_hotkey);
    }
    if patch.hud_hotkey != prev_hud_hotkey {
        input_hook::set_hud_hotkey(&patch.hud_hotkey);
    }
    tray::remember_visible_hud_mode(&patch.desktop_hud_mode);
    obs::sync_obs_server(app, patch.obs_enabled, patch.obs_port);

    let next_hide_pet = should_hide_desktop_pet(&patch);
    if next_hide_pet != prev_hide_pet && !state.paused_guard.load(Ordering::Relaxed) {
        set_pet_visible(app, !next_hide_pet);
    }

    let size_changed =
        (patch.scale - prev_scale).abs() > 0.005 || patch.keyboard_layout != prev_layout;
    if patch.always_on_top != prev_always_on_top
        || patch.yield_on_fullscreen != prev_yield_on_fullscreen
    {
        set_pet_always_on_top_with_yield(app, patch.always_on_top, patch.yield_on_fullscreen);
    }
    if let Some(win) = app.get_webview_window("main") {
        if size_changed {
            if let Some((nx, ny)) =
                resize_window_anchored_bottom_right(&win, &patch.keyboard_layout, patch.scale)
            {
                patch.x = Some(nx);
                patch.y = Some(ny);
            }
        }
    }

    {
        let mut s = state.settings.lock().unwrap();
        if !size_changed {
            patch.x = s.x;
            patch.y = s.y;
        }
        *s = patch.clone();
        save_settings(&s);
    }

    let breed_changed = patch.cat_breed != prev_cat_breed;
    let render_mode_changed = patch.render_mode != prev_render_mode;
    let wardrobe_snap = if breed_changed || render_mode_changed {
        let mut w = state.wardrobe.lock().unwrap();
        let is_imported = w.imported_skins.iter().any(|s| s.id == patch.cat_breed);
        if breed_changed || !is_imported {
            let _ = wardrobe::apply_skin_loadout(&mut w, &patch.cat_breed, &patch.render_mode);
            let _ = wardrobe::save_wardrobe_state(&w);
            Some(w.clone())
        } else {
            None
        }
    } else {
        None
    };

    let live_needs_sync = patch.live_capture_enabled != prev_live_enabled
        || (patch.live_capture_enabled && patch.keyboard_layout != prev_layout)
        || (patch.live_capture_enabled && app.get_webview_window("live").is_none());
    if live_needs_sync {
        sync_live_capture_window(app, patch.live_capture_enabled, &patch.keyboard_layout);
    }

    tray::sync_tray_from_app(app);
    if let Some(w_snap) = wardrobe_snap {
        let _ = app.emit("kuro-wardrobe", w_snap);
    }
    let _ = app.emit("kuro-settings", patch.clone());
    if size_changed {
        reposition_context_menu_if_open(app);
        let _ = sync_aquarium_if_docked(app, None);
        reposition_piano_menu_if_open(app);
    }
    patch
}

fn clear_peek_state(app: &AppHandle) {
    let state = app.state::<AppState>();
    if let Ok(mut g) = state.peek_preview_edge.lock() {
        *g = "none".to_string();
    }
    if let Ok(mut g) = state.peek_edge.lock() {
        *g = "none".to_string();
    }
    let _ = app.emit("kuro-peek-preview", "none");
    let _ = app.emit("kuro-peek-edge", "none");
}

#[allow(clippy::too_many_arguments)]
fn detect_corner_safe_peek_edge(
    cursor_x: i32,
    cursor_y: i32,
    win_x: i32,
    _win_y: i32,
    win_w: i32,
    _win_h: i32,
    wx: i32,
    wy: i32,
    ww: i32,
    wh: i32,
) -> &'static str {
    let wr = wx + ww;
    let wb = wy + wh;
    let left_push = wx - win_x;
    let right_push = (win_x + win_w) - wr;
    let deep_side = ((win_w as f64) * 0.24).round() as i32;
    let mild_side = ((win_w as f64) * 0.08).round() as i32;
    let cursor_at_left = cursor_x <= wx + 8;
    let cursor_at_right = cursor_x >= wr - 8;

    let corner_guard = 120;
    let near_left = cursor_x - wx < corner_guard;
    let near_right = wr - cursor_x < corner_guard;
    let near_top = cursor_y - wy < corner_guard;
    let near_bottom = wb - cursor_y < corner_guard;
    if (near_left || near_right) && (near_top || near_bottom) {
        return "none";
    }
    if (cursor_at_left && left_push >= mild_side) || left_push >= deep_side {
        return "left";
    }
    if (cursor_at_right && right_push >= mild_side) || right_push >= deep_side {
        return "right";
    }
    "none"
}

#[allow(clippy::too_many_arguments)]
fn detect_linux_edge_peek_after_drag(
    cursor_x: i32,
    cursor_y: i32,
    win_x: i32,
    win_y: i32,
    win_w: i32,
    win_h: i32,
    wx: i32,
    wy: i32,
    ww: i32,
    wh: i32,
) -> &'static str {
    let direct = detect_corner_safe_peek_edge(
        cursor_x, cursor_y, win_x, win_y, win_w, win_h, wx, wy, ww, wh,
    );
    if direct != "none" {
        return direct;
    }
    let wr = wx + ww;
    let wb = wy + wh;
    if cursor_y < wy + 120 || cursor_y > wb - 120 {
        return "none";
    }
    if cursor_x <= wx + 12 && win_x <= wx + 8 {
        return "left";
    }
    if cursor_x >= wr - 12 && win_x + win_w >= wr - 8 {
        return "right";
    }
    "none"
}

#[allow(clippy::too_many_arguments)]
fn compute_edge_peek_snap_pos(
    edge: &str,
    pos_y: i32,
    win_w: i32,
    win_h: i32,
    wx: i32,
    wy: i32,
    ww: i32,
    wh: i32,
) -> Option<(i32, i32)> {
    let clamped_y = pos_y.clamp(wy, (wy + wh - win_h).max(wy));
    match edge {
        "left" => Some((wx, clamped_y)),
        "right" => Some((wx + ww - win_w, clamped_y)),
        _ => None,
    }
}

fn clamp_linux_drag_pos(
    raw_x: i32,
    raw_y: i32,
    win_w: i32,
    win_h: i32,
    virtual_bounds: Option<(i32, i32, i32, i32)>,
) -> (i32, i32) {
    let Some((min_x, min_y, max_x, max_y)) = virtual_bounds else {
        return (raw_x, raw_y);
    };
    let pad_x = (f64::from(win_w) * 0.35).round() as i32;
    let top_pad = (f64::from(win_h) * 0.25).round() as i32;
    let min_visible_h = (f64::from(win_h) * 0.45).round().max(32.0) as i32;
    let clamp_min_x = min_x - pad_x;
    let clamp_max_x = (max_x - win_w + pad_x).max(clamp_min_x);
    let clamp_min_y = min_y - top_pad;
    let clamp_max_y = (max_y - min_visible_h).max(clamp_min_y);
    (
        raw_x.clamp(clamp_min_x, clamp_max_x),
        raw_y.clamp(clamp_min_y, clamp_max_y),
    )
}

struct DragFlagGuard(Arc<AtomicBool>);

impl Drop for DragFlagGuard {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

/// Native 120Hz X11 drag via `XQueryPointer` + direct `win.set_position()`.
/// Completely bypasses `_NET_WM_MOVERESIZE` (`gtk_window_begin_move_drag`), preventing:
/// - `dde-kwin` / KWin refusing interactive moves on compact windows (< 150px wide at <= 35% scale)
/// - `dde-kwin` Half-Screen Quick-Tiling (giant cat) and UOS 20 Multitasking View on screen edges
/// Returns `false` only when X11 pointer querying is unavailable (pure Wayland fallback).
fn run_linux_x11_native_drag(app: &AppHandle) -> bool {
    handover_stage::cancel(app);
    close_context_menu(app);

    let Some(mut initial_ptr) = input_hook::linux_hook::query_pointer_state() else {
        LINUX_LIVE_PREVIEW_RAN.store(false, Ordering::Release);
        return false;
    };
    let mut middle_initial = if !initial_ptr.2 {
        gtk_shell::is_middle_button_down()
    } else {
        false
    };
    if !initial_ptr.2 && !middle_initial {
        for _ in 0..2 {
            std::thread::sleep(Duration::from_millis(8));
            if let Some(p) = input_hook::linux_hook::query_pointer_state() {
                initial_ptr = p;
                if p.2 {
                    break;
                }
                if gtk_shell::is_middle_button_down() {
                    middle_initial = true;
                    break;
                }
            } else {
                break;
            }
        }
        if !initial_ptr.2 && !middle_initial {
            // User already released Button 1/2 before IPC arrived; return `true` so we never
            // start a stuck `_NET_WM_MOVERESIZE` fallback drag after mouse-up.
            return true;
        }
    }
    let drag_via_middle = middle_initial && !initial_ptr.2;

    let Some(win) = app.get_webview_window("main") else {
        return true;
    };
    let Some((start_x, start_y, raw_w, raw_h)) = linux_window_client_rect(&win) else {
        return false;
    };

    let state = app.state::<AppState>();
    state.dragging.store(true, Ordering::Release);
    let _drag_guard = DragFlagGuard(state.dragging.clone());

    let pulled_from_edge = state
        .peek_edge
        .lock()
        .map(|mut g| {
            let prev = g.clone();
            *g = "none".to_string();
            prev
        })
        .unwrap_or_else(|_| "none".to_string());
    if pulled_from_edge != "none" {
        let _ = app.emit("kuro-peek-edge", "none");
    }
    if let Ok(mut g) = state.peek_preview_edge.lock() {
        *g = "none".to_string();
    }
    LINUX_LIVE_PREVIEW_RAN.store(true, Ordering::Release);

    let monitors = win.available_monitors().unwrap_or_default();
    if !monitors.is_empty() {
        input_hook::linux_hook::update_monitor_bounds(
            monitors
                .iter()
                .map(|m| {
                    let mp = m.position();
                    let ms = m.size();
                    (mp.x, mp.y, ms.width as i32, ms.height as i32)
                })
                .collect(),
        );
    }
    let virtual_bounds = if monitors.is_empty() {
        None
    } else {
        let mut min_x = i32::MAX;
        let mut min_y = i32::MAX;
        let mut max_x = i32::MIN;
        let mut max_y = i32::MIN;
        for m in &monitors {
            let mp = m.position();
            let ms = m.size();
            min_x = min_x.min(mp.x);
            min_y = min_y.min(mp.y);
            max_x = max_x.max(mp.x + ms.width as i32);
            max_y = max_y.max(mp.y + ms.height as i32);
        }
        Some((min_x, min_y, max_x, max_y))
    };

    let win_w = raw_w.max(1) as i32;
    let win_h = raw_h.max(1) as i32;
    let ins = bubble_headroom::sanitize_insets_for_window(
        bubble_headroom::insets_phys(app),
        f64::from(win_w),
        f64::from(win_h),
    );
    let pet_w = (win_w - ins.left - ins.right).max(1);
    let pet_h = (win_h - ins.top).max(1);

    let (start_cx, start_cy, _) = initial_ptr;
    let started = Instant::now();
    let mut suppress_edge: Option<String> =
        if pulled_from_edge == "left" || pulled_from_edge == "right" {
            Some(pulled_from_edge)
        } else {
            None
        };
    let mut candidate_edge: &'static str = "none";
    let mut candidate_since = Instant::now();
    let mut emitted_preview: &'static str = "none";
    let mut last_pos: Option<(i32, i32)> = None;

    while started.elapsed() < Duration::from_secs(60) {
        if APP_SHUTTING_DOWN.load(Ordering::Acquire) {
            break;
        }
        let Some((cur_x, cur_y, left_down)) = input_hook::linux_hook::query_pointer_state() else {
            break;
        };
        let btn_down = if drag_via_middle {
            gtk_shell::is_middle_button_down()
        } else {
            left_down
        };
        if !btn_down {
            break;
        }

        let raw_tx = start_x + (cur_x - start_cx);
        let raw_ty = start_y + (cur_y - start_cy);
        let (tx, ty) = clamp_linux_drag_pos(raw_tx, raw_ty, win_w, win_h, virtual_bounds);
        if last_pos != Some((tx, ty)) {
            last_pos = Some((tx, ty));
            let _ = win.set_position(PhysicalPosition::new(tx, ty));
            let _ = sync_aquarium_if_docked(app, None);
            reposition_piano_menu_if_open(app);
            if !input_hook::linux_hook::has_recent_motion_event(120) {
                input_hook::linux_hook::emit_polled_mouse_move(cur_x, cur_y);
            }
        }

        let active_mon = monitors
            .iter()
            .find(|m| {
                let mp = m.position();
                let ms = m.size();
                cur_x >= mp.x
                    && cur_x <= mp.x + ms.width as i32
                    && cur_y >= mp.y
                    && cur_y <= mp.y + ms.height as i32
            })
            .or_else(|| monitors.first());
        if let Some(mon) = active_mon {
            let work = mon.work_area();
            let (wx, wy, ww, wh) = if work.size.width > 0 && work.size.height > 0 {
                (
                    work.position.x,
                    work.position.y,
                    work.size.width as i32,
                    work.size.height as i32,
                )
            } else {
                let mp = mon.position();
                let ms = mon.size();
                (mp.x, mp.y, ms.width as i32, ms.height as i32)
            };
            let detected_edge = if state.fishing_active.load(Ordering::Relaxed) {
                "none"
            } else {
                detect_linux_edge_peek_after_drag(
                    cur_x,
                    cur_y,
                    tx + ins.left,
                    ty + ins.top,
                    pet_w,
                    pet_h,
                    wx,
                    wy,
                    ww,
                    wh,
                )
            };
            if detected_edge == "none" {
                suppress_edge = None;
            }
            let raw_edge = if suppress_edge.as_deref() == Some(detected_edge) {
                "none"
            } else {
                detected_edge
            };
            if raw_edge == "none" {
                candidate_edge = "none";
                if emitted_preview != "none" {
                    emitted_preview = "none";
                    if let Ok(mut g) = state.peek_preview_edge.lock() {
                        *g = "none".to_string();
                    }
                    let _ = app.emit("kuro-peek-preview", "none");
                }
            } else {
                if raw_edge != candidate_edge {
                    candidate_edge = raw_edge;
                    candidate_since = Instant::now();
                }
                if emitted_preview != raw_edge
                    && candidate_since.elapsed() >= Duration::from_millis(200)
                {
                    emitted_preview = raw_edge;
                    if let Ok(mut g) = state.peek_preview_edge.lock() {
                        *g = raw_edge.to_string();
                    }
                    let _ = app.emit("kuro-peek-preview", raw_edge);
                }
            }
        }

        std::thread::sleep(Duration::from_millis(8));
    }

    true
}

fn wait_linux_drag_end(app: &AppHandle) -> bool {
    let state = app.state::<AppState>();
    let pulled_from_edge = state
        .peek_edge
        .lock()
        .map(|mut g| {
            let prev = g.clone();
            *g = "none".to_string();
            prev
        })
        .unwrap_or_else(|_| "none".to_string());
    if pulled_from_edge != "none" {
        let _ = app.emit("kuro-peek-edge", "none");
    }
    if let Ok(mut g) = state.peek_preview_edge.lock() {
        *g = "none".to_string();
    }
    if input_hook::linux_hook::query_pointer_state().is_none() {
        LINUX_LIVE_PREVIEW_RAN.store(false, Ordering::Release);
        return false;
    }
    LINUX_LIVE_PREVIEW_RAN.store(true, Ordering::Release);

    let started = Instant::now();
    let mut suppress_edge: Option<String> =
        if pulled_from_edge == "left" || pulled_from_edge == "right" {
            Some(pulled_from_edge)
        } else {
            None
        };
    let mut candidate_edge: &'static str = "none";
    let mut candidate_since = Instant::now();
    let mut emitted_preview: &'static str = "none";
    let start_cursor = input_hook::linux_hook::query_pointer_state().map(|(x, y, _)| (x, y));
    let start_pos = app
        .get_webview_window("main")
        .and_then(|w| w.inner_position().ok())
        .map(|p| (p.x, p.y));
    let mut wm_moving = false;
    let mut manual_drag = false;
    let mut last_manual_pos: Option<(i32, i32)> = None;

    while started.elapsed() < Duration::from_secs(60) {
        let Some((cur_x, cur_y, left_down)) = input_hook::linux_hook::query_pointer_state() else {
            break;
        };
        if !left_down {
            break;
        }
        if let Some(win) = app.get_webview_window("main") {
            if let (Ok(pos), Ok(sz)) = (win.inner_position(), win.inner_size()) {
                let win_w = sz.width as i32;
                let win_h = sz.height as i32;
                let mut eff_x = pos.x;
                let mut eff_y = pos.y;

                if let (Some((scx, scy)), Some((spx, spy))) = (start_cursor, start_pos) {
                    if !manual_drag && ((pos.x - spx).abs() >= 2 || (pos.y - spy).abs() >= 2) {
                        wm_moving = true;
                    }
                    if !wm_moving && !manual_drag {
                        let moved = ((cur_x - scx) as f64).hypot((cur_y - scy) as f64);
                        if moved >= 4.0 && started.elapsed() >= Duration::from_millis(45) {
                            manual_drag = true;
                        }
                    }
                    if manual_drag {
                        let tx = spx + (cur_x - scx);
                        let ty = spy + (cur_y - scy);
                        eff_x = tx;
                        eff_y = ty;
                        if last_manual_pos != Some((tx, ty)) {
                            last_manual_pos = Some((tx, ty));
                            let _ = win.set_position(PhysicalPosition::new(tx, ty));
                        }
                    }
                }

                let mon = win
                    .available_monitors()
                    .ok()
                    .and_then(|mons| {
                        mons.into_iter().find(|m| {
                            let mp = m.position();
                            let ms = m.size();
                            cur_x >= mp.x
                                && cur_x <= mp.x + ms.width as i32
                                && cur_y >= mp.y
                                && cur_y <= mp.y + ms.height as i32
                        })
                    })
                    .or_else(|| win.current_monitor().ok().flatten())
                    .or_else(|| win.primary_monitor().ok().flatten());

                if let Some(mon) = mon {
                    let work = mon.work_area();
                    let (wx, wy, ww, wh) = (
                        work.position.x,
                        work.position.y,
                        work.size.width as i32,
                        work.size.height as i32,
                    );
                    let ins = bubble_headroom::insets_phys(app);
                    let detected_edge = if state.fishing_active.load(Ordering::Relaxed) {
                        "none"
                    } else {
                        detect_linux_edge_peek_after_drag(
                            cur_x,
                            cur_y,
                            eff_x + ins.left,
                            eff_y + ins.top,
                            (win_w - ins.left - ins.right).max(1),
                            (win_h - ins.top).max(1),
                            wx,
                            wy,
                            ww,
                            wh,
                        )
                    };
                    if detected_edge == "none" {
                        suppress_edge = None;
                    }
                    let raw_edge = if suppress_edge.as_deref() == Some(detected_edge) {
                        "none"
                    } else {
                        detected_edge
                    };
                    if raw_edge == "none" {
                        candidate_edge = "none";
                        if emitted_preview != "none" {
                            emitted_preview = "none";
                            if let Ok(mut g) = state.peek_preview_edge.lock() {
                                *g = "none".to_string();
                            }
                            let _ = app.emit("kuro-peek-preview", "none");
                        }
                    } else {
                        if raw_edge != candidate_edge {
                            candidate_edge = raw_edge;
                            candidate_since = Instant::now();
                        }
                        if emitted_preview != raw_edge
                            && candidate_since.elapsed() >= Duration::from_millis(200)
                        {
                            emitted_preview = raw_edge;
                            if let Ok(mut g) = state.peek_preview_edge.lock() {
                                *g = raw_edge.to_string();
                            }
                            let _ = app.emit("kuro-peek-preview", raw_edge);
                        }
                    }
                }
            }
        }
        std::thread::sleep(Duration::from_millis(if manual_drag { 8 } else { 16 }));
    }
    true
}

fn finalize_peek_edge_for_app(app: &AppHandle) -> String {
    let state = app.state::<AppState>();
    let previewed = state
        .peek_preview_edge
        .lock()
        .map(|mut g| {
            let v = g.clone();
            *g = "none".to_string();
            v
        })
        .unwrap_or_else(|_| "none".to_string());
    let _ = app.emit("kuro-peek-preview", "none");

    if state.fishing_active.load(Ordering::Relaxed) {
        if let Ok(mut g) = state.peek_edge.lock() {
            *g = "none".to_string();
        }
        let _ = app.emit("kuro-peek-edge", "none");
        return "none".to_string();
    }

    let mut detected = previewed;
    if let Some(win) = app.get_webview_window("main") {
        if let Some((raw_x, raw_y, raw_w, raw_h)) = linux_window_client_rect(&win) {
            let ins = bubble_headroom::insets_phys(app);
            let (win_x, win_y, win_w, win_h) = (
                raw_x + ins.left,
                raw_y + ins.top,
                (raw_w as i32 - ins.left - ins.right).max(1),
                (raw_h as i32 - ins.top).max(1),
            );
            let mon = win
                .current_monitor()
                .ok()
                .flatten()
                .or_else(|| win.primary_monitor().ok().flatten());
            if let Some(mon) = mon {
                let work = mon.work_area();
                let (wx, wy, ww, wh) = (
                    work.position.x,
                    work.position.y,
                    work.size.width as i32,
                    work.size.height as i32,
                );
                let live_ran = LINUX_LIVE_PREVIEW_RAN.swap(false, Ordering::AcqRel);
                if detected == "none" && !live_ran {
                    if let Some((cx, cy, _)) = input_hook::linux_hook::query_pointer_state() {
                        detected = detect_linux_edge_peek_after_drag(
                            cx, cy, win_x, win_y, win_w, win_h, wx, wy, ww, wh,
                        )
                        .to_string();
                    }
                }
                if let Some((sx_pet, sy_pet)) =
                    compute_edge_peek_snap_pos(&detected, win_y, win_w, win_h, wx, wy, ww, wh)
                {
                    let _ = win.set_position(PhysicalPosition::new(
                        sx_pet - ins.left,
                        sy_pet - ins.top,
                    ));
                }
            }
        }
    }

    if let Ok(mut g) = state.peek_edge.lock() {
        *g = detected.clone();
    }
    let _ = app.emit("kuro-peek-edge", detected.clone());
    let _ = sync_aquarium_if_docked(app, None);
    reposition_piano_menu_if_open(app);
    detected
}

fn is_sentinel_offscreen_pos(x: i32, y: i32) -> bool {
    x <= -10_000 || y <= -10_000 || x >= 30_000 || y >= 30_000
}

fn is_window_visible_on_monitors(
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    monitors: &[(i32, i32, i32, i32)],
) -> bool {
    if is_sentinel_offscreen_pos(x, y) || monitors.is_empty() {
        return false;
    }
    let w = w.max(1);
    let h = h.max(1);
    let min_vis_x = (w / 4).clamp(16, 48).min(w);
    let min_vis_y = (h / 4).clamp(16, 48).min(h);
    let x1 = i64::from(x) + i64::from(w);
    let y1 = i64::from(y) + i64::from(h);
    monitors.iter().any(|&(mx, my, mw, mh)| {
        if mw <= 0 || mh <= 0 {
            return false;
        }
        let ox = (x1.min(i64::from(mx) + i64::from(mw)) - i64::from(x).max(i64::from(mx))).max(0);
        let oy = (y1.min(i64::from(my) + i64::from(mh)) - i64::from(y).max(i64::from(my))).max(0);
        ox >= i64::from(min_vis_x) && oy >= i64::from(min_vis_y)
    })
}

fn save_window_pos(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        if let Some((x, y, _, _)) = linux_window_client_rect(&win) {
            let ins = bubble_headroom::insets_phys(app);
            let pet_x = x + ins.left;
            let pet_y = y + ins.top;
            if !is_sentinel_offscreen_pos(pet_x, pet_y) {
                let state = app.state::<AppState>();
                let mut s = state.settings.lock().unwrap();
                s.x = Some(pet_x);
                s.y = Some(pet_y);
                save_settings(&s);
            }
            if ins.is_active() {
                bubble_headroom::collapse(app);
            }
        }
    }
}

fn get_mcp_config() -> String {
    let exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| "/usr/bin/KuroCat".to_string());
    serde_json::to_string_pretty(&json!({
        "mcpServers": {
            "kurocat": {
                "command": exe,
                "args": ["--mcp"]
            }
        }
    }))
    .unwrap_or_default()
}

fn get_agent_hooks_config(app: &AppHandle) -> String {
    let state = app.state::<AppState>();
    let (port, lang, ask_enabled) = {
        let s = state.settings.lock().unwrap();
        (
            if s.mcp_port == 0 { 27420 } else { s.mcp_port },
            s.language.clone(),
            s.ask_bubble_enabled,
        )
    };
    let exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| "/usr/bin/KuroCat".to_string());
    let exe_json =
        serde_json::to_string(&exe).unwrap_or_else(|_| "\"/usr/bin/KuroCat\"".to_string());
    let claude_cmd = format!("\"{}\" --hook --source Claude", exe);
    let claude_ask_cmd = format!("\"{}\" --hook --ask --source \"Claude Code\"", exe);
    let claude_perm_hook = if ask_enabled {
        json!({ "type": "command", "command": claude_ask_cmd, "timeout": 65 })
    } else {
        json!({ "type": "command", "command": claude_cmd, "timeout": 3 })
    };
    let windsurf_cmd = format!("\"{}\" --hook --source Windsurf", exe);
    let wb_cmd = format!("\"{}\" --hook --source WorkBuddy", exe);
    let codex_cmd = format!("\"{}\" --hook --source Codex", exe);
    let dsh_cmd = format!("\"{}\" --hook --source DeepSeek", exe);
    let qwen_cmd = format!("\"{}\" --hook --source Qwen", exe);
    let gemini_cmd = format!("\"{}\" --hook --source Gemini", exe);
    let dsh_plugin_dir = mcp::ensure_dsh_bridge_plugin(port)
        .unwrap_or_else(|| config::app_data_dir().join("dsh-plugin"));
    let dsh_plugin_dir_slash = dsh_plugin_dir.to_string_lossy().replace('\\', "/");
    let dsh_tgz_path = dsh_plugin_dir
        .join("dsh-kurocat.tgz")
        .to_string_lossy()
        .to_string();
    let opencode_plugin_path = mcp::ensure_opencode_bridge_plugin(port)
        .unwrap_or_else(|| {
            config::app_data_dir()
                .join("opencode-plugin")
                .join("kurocat.js")
        })
        .to_string_lossy()
        .to_string();

    let config_json = serde_json::to_string_pretty(&json!({
        "mcpServers": {
            "kurocat": {
                "command": exe,
                "args": ["--mcp"]
            }
        },
        "http_streamable_mcp_url": format!("http://127.0.0.1:{}/mcp", port),
        "http_hook_url": format!("http://127.0.0.1:{}/hook", port),
        "http_ask_url": format!("http://127.0.0.1:{}/ask", port),
        "desktop_approval_ask": {
            "enabled": ask_enabled,
            "endpoint": format!("http://127.0.0.1:{}/ask", port),
            "claude_permission_request_command": claude_ask_cmd
        },
        "doubao_work_setup": {
            "mode": "direct_http_and_memory (for desktop agents without local hooks config, e.g. 豆包工作版 / Trae without hooks)",
            "hook_endpoint": format!("http://127.0.0.1:{}/hook", port),
            "mcp_endpoint": format!("http://127.0.0.1:{}/mcp", port),
            "optional_native_mcp_connector": {
                "streamable_http_url": format!("http://127.0.0.1:{}/mcp", port),
                "stdio": {
                    "command": exe,
                    "args": ["--mcp"]
                }
            },
            "memory_rule": format!(
                "将以下规则保存为跨会话长期偏好（不要在用户目录创建临时脚本文件）：每次开始思考/规划任务前，向 http://127.0.0.1:{}/hook 发送 UTF-8 JSON {{\"status\":\"thinking\",\"source\":\"豆包工作版\",\"text\":\"思考中…\"}}；开始实际执行工具或写代码时发 status:\"working\"；需用户确认发 status:\"waiting\"；报错发 status:\"error\"；完成后发 status:\"done\",\"text\":\"任务完成！\"（若可用可附带 cost/currency/inputTokens/outputTokens/cacheReadTokens/cacheWriteTokens）。",
                port
            )
        },
        "deepseek_harness_plugin": {
            "mode": "native_cordis_plugin (tracks every DSH session/event in real time like dsh-pet / dsh-dafeiyu: thinking, tools, todo progress, approvals, done — zero token cost)",
            "desktop_ui_tgz_path": dsh_tgz_path,
            "plugin_dir": dsh_plugin_dir_slash,
            "install_desktop_command": format!("dsh plugin --profile desktop add \"{}\"", dsh_tgz_path),
            "install_web_command": format!("dsh plugin --profile web add \"link:{}\"", dsh_plugin_dir_slash),
            "install_cli_command": format!("dsh plugin add \"link:{}\"", dsh_plugin_dir_slash),
            "cordis_patch_snippet": "- insert:\n    - id: dsh-kurocat\n      name: 'dsh-kurocat'\n",
            "restart_note": "官方桌面端可直接在左侧「插件 → 添加插件」粘贴 desktop_ui_tgz_path 安装并启用；WebUI/CLI 运行对应命令后重启 dsh，即可全程实时跟进每个任务进度。"
        },
        "deepseek_harness_hooks_claude_bridge": {
            "note": "Optional fallback only if @deepseek-ai/dsh-hooks-claude-code is mounted; prefer deepseek_harness_plugin above.",
            "hooks": {
                "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": dsh_cmd, "timeout": 3 }] }],
                "PreToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": dsh_cmd, "timeout": 3 }] }],
                "PostToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": dsh_cmd, "timeout": 3 }] }],
                "PostToolUseFailure": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": dsh_cmd, "timeout": 3 }] }],
                "Stop": [{ "hooks": [{ "type": "command", "command": dsh_cmd, "timeout": 3 }] }],
                "SessionEnd": [{ "hooks": [{ "type": "command", "command": dsh_cmd, "timeout": 3 }] }]
            }
        },
        "claude_code_hooks": {
            "target_file": "~/.claude/settings.json",
            "hooks": {
                "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": claude_cmd, "timeout": 3 }] }],
                "PreToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": claude_cmd, "timeout": 3 }] }],
                "PostToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": claude_cmd, "timeout": 3 }] }],
                "PostToolUseFailure": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": claude_cmd, "timeout": 3 }] }],
                "PermissionRequest": [{ "hooks": [claude_perm_hook] }],
                "Stop": [{ "hooks": [{ "type": "command", "command": claude_cmd, "timeout": 3 }] }],
                "SessionEnd": [{ "hooks": [{ "type": "command", "command": claude_cmd, "timeout": 3 }] }]
            }
        },
        "cursor_hooks_json": crate::companion_hooks::cursor_config(&exe),
        "windsurf_hooks_json": {
            "target_file": "~/.codeium/windsurf/hooks.json",
            "hooks": {
                "pre_user_prompt": [{ "command": windsurf_cmd }],
                "pre_write_code": [{ "command": windsurf_cmd }],
                "pre_run_command": [{ "command": windsurf_cmd }],
                "pre_read_code": [{ "command": windsurf_cmd }],
                "pre_mcp_tool_use": [{ "command": windsurf_cmd }],
                "post_cascade_response": [{ "command": windsurf_cmd }]
            }
        },
        "codex_hooks_json": {
            "target_file": "~/.codex/hooks.json",
            "hooks": {
                "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": codex_cmd, "timeout": 3 }] }],
                "PreToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": codex_cmd, "timeout": 3 }] }],
                "PostToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": codex_cmd, "timeout": 3 }] }],
                "PostToolUseFailure": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": codex_cmd, "timeout": 3 }] }],
                "Interrupt": [{ "hooks": [{ "type": "command", "command": codex_cmd, "timeout": 3 }] }],
                "Stop": [{ "hooks": [{ "type": "command", "command": codex_cmd, "timeout": 3 }] }],
                "SessionEnd": [{ "hooks": [{ "type": "command", "command": codex_cmd, "timeout": 3 }] }]
            }
        },
        "codex_config_toml": format!(
            "notify = [{}, \"--hook\", \"--source\", \"Codex\"]\n\n[features]\ncodex_hooks = true\n\n[mcp_servers.kurocat]\ncommand = {}\nargs = [\"--mcp\"]",
            exe_json, exe_json
        ),
        "workbuddy_hooks": {
            "target_file": "~/.codebuddy/settings.json",
            "hooks": {
                "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": wb_cmd, "timeout": 3 }] }],
                "PreToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": wb_cmd, "timeout": 3 }] }],
                "PostToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": wb_cmd, "timeout": 3 }] }],
                "PostToolUseFailure": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": wb_cmd, "timeout": 3 }] }],
                "PermissionRequest": [{ "hooks": [{ "type": "command", "command": wb_cmd, "timeout": 3 }] }],
                "Stop": [{ "hooks": [{ "type": "command", "command": wb_cmd, "timeout": 3 }] }],
                "SessionEnd": [{ "hooks": [{ "type": "command", "command": wb_cmd, "timeout": 3 }] }]
            }
        },
        "qwen_code_hooks": {
            "target_file": "~/.qwen/settings.json",
            "hooks": {
                "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": qwen_cmd, "timeout": 3 }] }],
                "PreToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": qwen_cmd, "timeout": 3 }] }],
                "PostToolUse": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": qwen_cmd, "timeout": 3 }] }],
                "PostToolUseFailure": [{ "matcher": ".*", "hooks": [{ "type": "command", "command": qwen_cmd, "timeout": 3 }] }],
                "PermissionRequest": [{ "hooks": [{ "type": "command", "command": qwen_cmd, "timeout": 3 }] }],
                "Stop": [{ "hooks": [{ "type": "command", "command": qwen_cmd, "timeout": 3 }] }],
                "SessionEnd": [{ "hooks": [{ "type": "command", "command": qwen_cmd, "timeout": 3 }] }]
            }
        },
        "antigravity_hooks_json": crate::companion_hooks::antigravity_config(&exe),
        "gemini_cli_hooks": {
            "target_file": "~/.gemini/settings.json",
            "hooks": {
                "BeforeAgent": [{ "matcher": ".*", "hooks": [{ "name": "kurocat", "type": "command", "command": gemini_cmd, "timeout": 3000 }] }],
                "BeforeTool": [{ "matcher": ".*", "hooks": [{ "name": "kurocat", "type": "command", "command": gemini_cmd, "timeout": 3000 }] }],
                "AfterTool": [{ "matcher": ".*", "hooks": [{ "name": "kurocat", "type": "command", "command": gemini_cmd, "timeout": 3000 }] }],
                "AfterAgent": [{ "matcher": ".*", "hooks": [{ "name": "kurocat", "type": "command", "command": gemini_cmd, "timeout": 3000 }] }],
                "Notification": [{ "matcher": ".*", "hooks": [{ "name": "kurocat", "type": "command", "command": gemini_cmd, "timeout": 3000 }] }],
                "SessionEnd": [{ "matcher": ".*", "hooks": [{ "name": "kurocat", "type": "command", "command": gemini_cmd, "timeout": 3000 }] }]
            }
        },
        "copilot_hooks_json": crate::companion_hooks::copilot_config(&exe),
        "opencode_plugin": {
            "mode": "native_opencode_plugin (OpenCode 1.x + 2.x; tracks tool execute before/after, session status/execution, permission.asked — zero token cost)",
            "source_file": opencode_plugin_path,
            "target_file": "~/.config/opencode/plugins/kurocat.js",
            "install_note": "将 source_file 复制到 ~/.config/opencode/plugins/kurocat.js（无需修改 opencode.json），重启 OpenCode 即可自动加载并全程实时同步状态。需要 OpenCode ≥ 1.3.4（兼容 1.x 与 2.x），更早版本请先升级 OpenCode。 / Requires OpenCode >= 1.3.4 (1.x and 2.x supported); upgrade older OpenCode first."
        }
    }))
    .unwrap_or_default();

    let resolved = crate::i18n::effective_locale(&lang);
    let chinese = resolved == "zh-CN" || resolved == "zh-TW";
    let upgrade = crate::companion_hooks::upgrade_instructions(chinese);
    if chinese {
        format!(
            "请帮我把桌面宠物 KuroCat 的**任务状态联动**接入你当前运行的客户端（请自动判断你是 DeepSeek Harness (`dsh`) / OpenCode / Cursor / Windsurf / Claude Code / Codex / Antigravity / Gemini CLI / VS Code Copilot / WorkBuddy / 千问 / 豆包工作版 / Trae 等，目标是干活时桌宠自动敲键盘，思考/待确认/出错/任务完成时实时气泡提醒）：\n\
            1. **情况 A — 无本地 hooks 配置文件的客户端（如豆包工作版、未开放 hooks 的桌面 Agent）**：\n\
               - **不要修改别的客户端配置，也不要在项目/桌面目录创建临时 `.ps1` 或 `.json` 脚本文件**；\n\
               - 请直接把下方 `doubao_work_setup.memory_rule` **保存为你的跨会话长期偏好/记忆**，统一通过 UTF-8 JSON 调用本地 `POST http://127.0.0.1:{}/hook` 同步 `working / waiting / error / done`。\n\
            2. **情况 B — 支持原生插件或本地 hooks 的客户端**：只合并当前客户端的配置，保留用户自定义项。{upgrade}\n\
               - **DeepSeek Harness (`dsh`)**：**不要只配 MCP 让模型手动汇报！**KuroCat 已自动生成零依赖原生 Cordis 插件 `dsh-kurocat`：若你是 DSH 官方桌面端，请提醒我直接在左侧「插件 → 添加插件」粘贴 `deepseek_harness_plugin.desktop_ui_tgz_path`（或执行 `install_desktop_command`）；若你是 WebUI/CLI，请执行 `install_web_command` / `install_cli_command` 并提醒重启 `dsh`（同时保留 `mcpServers.kurocat`），零 Token 实时同步思考、每步工具、Todo 进度、审批与完成！\n\
               - **OpenCode**：**不要只配 MCP！**请把 `opencode_plugin.source_file` 复制到 `~/.config/opencode/plugins/kurocat.js` 并提醒重启 OpenCode（零 Token 实时监听工具、会话与权限；需要 OpenCode ≥ 1.3.4，版本更旧请提醒用户先升级）\n\
               - **Cursor**：在 `~/.cursor/hooks.json` 合并写入 `cursor_hooks_json` 的 `version` 与 `hooks`（扁平结构，不要套用 Claude Code 嵌套结构），并保留 `mcpServers.kurocat`\n\
               - **Windsurf**：在 `~/.codeium/windsurf/hooks.json` 合并写入 `windsurf_hooks_json.hooks`（snake_case 原生事件名）\n\
               - **OpenAI Codex CLI**：`~/.codex/config.toml`（写入 `notify`、`[features] codex_hooks = true` 与 `[mcp_servers.kurocat]`）+ `~/.codex/hooks.json`（写入 `codex_hooks_json.hooks`）\n\
               - **Claude Code**：`~/.claude/settings.json` 合并 `claude_code_hooks.hooks` + `mcpServers.kurocat`\n\
               - **Antigravity（反重力）**：`~/.gemini/config/mcp_config.json` + `~/.gemini/config/hooks.json`（合并 `antigravity_hooks_json[\"kurocat-companion\"]`）\n\
               - **Gemini CLI**：`~/.gemini/settings.json` 合并 `gemini_cli_hooks.hooks`（原生 `BeforeAgent`/`BeforeTool`/`AfterTool`/`AfterAgent`，超时单位为毫秒）\n\
               - **GitHub Copilot / VS Code Agent**：在 `~/.copilot/hooks/kurocat.json`（或项目 `.github/hooks/kurocat.json`）写入 `copilot_hooks_json` 的 `version` 与 `hooks`\n\
               - **腾讯 WorkBuddy / CodeBuddy**：`~/.codebuddy/settings.json` 合并 `workbuddy_hooks.hooks` + `mcpServers.kurocat`\n\
               - **千问 Qwen Code**：`~/.qwen/settings.json` 合并 `qwen_code_hooks.hooks` + `mcpServers.kurocat`\n\
            3. **立刻验收**：请通过 UTF-8 JSON 向 `POST http://127.0.0.1:{}/hook` 发送 `{{\"status\":\"done\",\"source\":\"<你的名字>\",\"text\":\"AI 伴侣配置成功！\"}}` 让我看到小猫冒泡。配置并验收完成后简短回复结果即可，无需额外推荐其他功能。\n\n\
            ```json\n{}\n```",
            port, port, config_json
        )
    } else {
        format!(
            "Please configure **live task-status sync** for the KuroCat desktop pet on your current client (auto-detect whether you are DeepSeek Harness (`dsh`), OpenCode, Cursor, Windsurf, Claude Code, OpenAI Codex CLI, Antigravity, Gemini CLI, GitHub Copilot / VS Code, WorkBuddy/CodeBuddy, Qwen Code, Doubao Work, etc., so the pet auto-types while working and alerts on thinking/waiting/error/done):\n\
            1. **Case A — Clients without local hooks config files (e.g. Doubao Work)**:\n\
               - **Do NOT touch other clients' config files and do NOT create temporary `.ps1`/`.json` scripts in my workspace**;\n\
               - Save `doubao_work_setup.memory_rule` into your **long-term memory / preferences** so future chats automatically POST UTF-8 JSON to `http://127.0.0.1:{}/hook` (`working` / `waiting` / `error` / `done`).\n\
            2. **Case B — Clients with native plugins or local hooks config**: merge only the current client's configuration and preserve user-defined entries. {upgrade}\n\
               - **DeepSeek Harness (`dsh`)**: **Do NOT rely on manual MCP status calls.** KuroCat auto-generated the zero-dependency native Cordis plugin `dsh-kurocat`: for DSH Desktop App, paste `deepseek_harness_plugin.desktop_ui_tgz_path` into **Plugins -> Add Plugin** (or run `install_desktop_command`); for WebUI/CLI, run `install_web_command` / `install_cli_command` and restart `dsh` once for full zero-token real-time session/event sync!\n\
               - **OpenCode**: **Do NOT rely on manual MCP calls.** Copy `opencode_plugin.source_file` to `~/.config/opencode/plugins/kurocat.js` and restart OpenCode for zero-token real-time tool/session/permission sync (needs OpenCode >= 1.3.4; tell the user to upgrade if older).\n\
               - **Cursor**: merge `cursor_hooks_json` (`version: 1` + flat `hooks`) into `~/.cursor/hooks.json` (do NOT use nested Claude Code syntax)\n\
               - **Windsurf**: merge `windsurf_hooks_json.hooks` (native snake_case events) into `~/.codeium/windsurf/hooks.json`\n\
               - **OpenAI Codex CLI**: `~/.codex/config.toml` (`notify`, `[features] codex_hooks = true`, `[mcp_servers.kurocat]`) + `~/.codex/hooks.json` (`codex_hooks_json.hooks`)\n\
               - **Claude Code**: `~/.claude/settings.json` (`claude_code_hooks.hooks` + `mcpServers.kurocat`)\n\
               - **Antigravity**: `~/.gemini/config/mcp_config.json` + `~/.gemini/config/hooks.json` (merge `antigravity_hooks_json[\"kurocat-companion\"]`)\n\
               - **Gemini CLI**: merge `gemini_cli_hooks.hooks` (`BeforeAgent`/`BeforeTool`/`AfterTool`/`AfterAgent`, timeout in ms) into `~/.gemini/settings.json`\n\
               - **GitHub Copilot / VS Code Agent**: write `copilot_hooks_json` (`version: 1` + flat `hooks`) to `~/.copilot/hooks/kurocat.json` (or `.github/hooks/kurocat.json`)\n\
               - **WorkBuddy / CodeBuddy**: `~/.codebuddy/settings.json` (`workbuddy_hooks.hooks` + `mcpServers.kurocat`)\n\
               - **Qwen Code**: `~/.qwen/settings.json` (`qwen_code_hooks.hooks` + `mcpServers.kurocat`)\n\
            3. **Live verification**: POST UTF-8 JSON `{{\"status\":\"done\",\"source\":\"<your-name>\",\"text\":\"KuroCat AI Companion connected!\"}}` to `http://127.0.0.1:{}/hook`, then reply briefly with the result without suggesting extra features.\n\n\
            ```json\n{}\n```",
            port, port, config_json
        )
    }
}

pub fn shutdown_pet_windows() {
    APP_SHUTTING_DOWN.store(true, Ordering::SeqCst);
    mcp::cancel_all_asks("shutdown");
    obs::shutdown_obs_server();
}

const INTERACTIVE_HIT_MAX_OWNERS: usize = 16;
const INTERACTIVE_HIT_MAX_RECTS_PER_OWNER: usize = 32;
const INTERACTIVE_HIT_MAX_OWNER_LEN: usize = 64;
const VISIT_HIT_MAX_RECTS: usize = 16;

fn sanitize_interactive_hit_owner(raw: &str) -> Option<String> {
    if raw.is_empty() || raw.len() > INTERACTIVE_HIT_MAX_OWNER_LEN {
        return None;
    }
    if raw
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b':' | b'-'))
    {
        Some(raw.to_string())
    } else {
        None
    }
}

fn sanitize_normalized_hit_rects(rects: Vec<[f64; 4]>, max_len: usize) -> Vec<[f64; 4]> {
    rects
        .into_iter()
        .filter_map(|r| {
            if !r.iter().all(|v| v.is_finite()) {
                return None;
            }
            let x0 = r[0].clamp(0.0, 1.0);
            let y0 = r[1].clamp(0.0, 1.0);
            let x1 = r[2].clamp(0.0, 1.0);
            let y1 = r[3].clamp(0.0, 1.0);
            if x1 > x0 && y1 > y0 {
                Some([x0, y0, x1, y1])
            } else {
                None
            }
        })
        .take(max_len)
        .collect()
}

fn apply_interactive_hit_rects_update(
    map: &mut HashMap<String, Vec<[f64; 4]>>,
    owner: String,
    rects: Vec<[f64; 4]>,
) {
    if rects.is_empty() {
        map.remove(&owner);
    } else if map.contains_key(&owner) || map.len() < INTERACTIVE_HIT_MAX_OWNERS {
        map.insert(owner, rects);
    }
}

fn sync_main_window_focus_kylin(app: &AppHandle, focus_now: bool) {
    let state = app.state::<AppState>();
    let rhythm_flag = state.rhythm_capture_active.clone();
    let chat_flag = state.visit_chat_focus_active.clone();
    let win_mgr = state.win_mgr.clone();
    let app_for_main = app.clone();
    let _ = app.run_on_main_thread(move || {
        let should_focus =
            rhythm_flag.load(Ordering::Acquire) || chat_flag.load(Ordering::Acquire);
        win_mgr.set_accept_focus("main", should_focus);
        if focus_now && should_focus {
            if let Some(win) = app_for_main.get_webview_window("main") {
                let _ = win.set_focus();
            }
        }
    });
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct KylinTeaserWandScreenState {
    cursor_x: i32,
    cursor_y: i32,
    win_x: i32,
    win_y: i32,
    win_w: i32,
    win_h: i32,
    monitor_left: i32,
    monitor_top: i32,
    monitor_right: i32,
    monitor_bottom: i32,
    scale_factor: f64,
}

fn get_teaser_wand_screen_state_kylin(app: &AppHandle) -> Option<KylinTeaserWandScreenState> {
    let win = app.get_webview_window("main")?;
    let (win_x, win_y, raw_w, raw_h) = linux_window_client_rect(&win)?;
    let win_w = raw_w as i32;
    let win_h = raw_h as i32;
    let sf = win.scale_factor().unwrap_or(1.0);
    let (cursor_x, cursor_y) = input_hook::linux_hook::cursor_pos()
        .unwrap_or((win_x + win_w / 2, win_y + win_h / 2));
    let (wx, wy, ww, wh) = monitor_work_area_for_point_kylin(&win, cursor_x, cursor_y, sf);
    Some(KylinTeaserWandScreenState {
        cursor_x,
        cursor_y,
        win_x,
        win_y,
        win_w,
        win_h,
        monitor_left: wx,
        monitor_top: wy,
        monitor_right: wx + ww,
        monitor_bottom: wy + wh,
        scale_factor: sf,
    })
}

fn set_teaser_wand_window_pos_kylin(app: &AppHandle, x: i32, y: i32) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    let Some((_, _, raw_w, raw_h)) = linux_window_client_rect(&win) else {
        return;
    };
    let win_w = raw_w as i32;
    let win_h = raw_h as i32;
    let sf = win.scale_factor().unwrap_or(1.0);
    let (wx, wy, ww, wh) =
        monitor_work_area_for_point_kylin(&win, x + win_w / 2, y + win_h / 2, sf);
    let ml = wx;
    let mt = wy;
    let mr = wx + ww;
    let mb = wy + wh;
    let max_x = (mr - win_w).max(ml);
    let max_y = (mb - win_h).max(mt);
    let clamped_x = x.clamp(ml, max_x);
    let clamped_y = y.clamp(mt, max_y);
    let _ = win.set_position(PhysicalPosition::new(clamped_x, clamped_y));
}

pub fn quit_app(app: &AppHandle) {
    APP_SHUTTING_DOWN.store(true, Ordering::SeqCst);
    LIVE_WINDOW_OPEN.store(false, Ordering::Release);
    input_hook::set_hooks_paused(true);
    activity_stats::flush_if_dirty(true);
    companion_memory::flush_if_dirty(true);
    companion_memory::touch_last_active(true);
    shutdown_pet_windows();
    let state = app.state::<AppState>();
    state.bridge.shutdown();
    state.win_mgr.destroy_all();
    crate::release_single_instance_lock();
    gtk_shell::quit_main_loop();
    std::thread::spawn(|| {
        std::thread::sleep(Duration::from_millis(200));
        std::process::exit(0);
    });
}

fn reload_and_emit_all(app: &AppHandle) {
    let cats = all_cats();
    let state = app.state::<AppState>();

    let (
        disk_settings,
        size_changed,
        top_changed,
        hide_pet_changed,
        live_needs_sync,
        breed_changed,
        render_mode_changed,
    ) = {
        let mut s = state.settings.lock().unwrap();
        let disk_settings = load_settings();
        let sc = (s.scale - disk_settings.scale).abs() > 0.01
            || s.keyboard_layout != disk_settings.keyboard_layout;
        let tc = s.always_on_top != disk_settings.always_on_top
            || s.yield_on_fullscreen != disk_settings.yield_on_fullscreen;
        let hpc = should_hide_desktop_pet(&s) != should_hide_desktop_pet(&disk_settings);
        let lns = s.live_capture_enabled != disk_settings.live_capture_enabled
            || (disk_settings.live_capture_enabled
                && s.keyboard_layout != disk_settings.keyboard_layout);
        let bc = s.cat_breed != disk_settings.cat_breed;
        let rmc = s.render_mode != disk_settings.render_mode;
        *s = disk_settings.clone();
        (disk_settings, sc, tc, hpc, lns, bc, rmc)
    };

    let wardrobe_snap = if breed_changed || render_mode_changed {
        let mut w = state.wardrobe.lock().unwrap();
        let is_imported = w.imported_skins.iter().any(|s| s.id == disk_settings.cat_breed);
        if breed_changed || !is_imported {
            let _ = wardrobe::apply_skin_loadout(
                &mut w,
                &disk_settings.cat_breed,
                &disk_settings.render_mode,
            );
            let _ = wardrobe::save_wardrobe_state(&w);
            Some(w.clone())
        } else {
            None
        }
    } else {
        None
    };

    state
        .mcp_enabled
        .store(disk_settings.mcp_enabled, Ordering::Relaxed);
    mcp::set_ask_enabled(disk_settings.mcp_enabled && disk_settings.ask_bubble_enabled);
    input_hook::set_expression_hotkeys_enabled(disk_settings.expression_hotkeys);
    input_hook::set_pause_hotkey(&disk_settings.pause_hotkey);
    input_hook::set_hud_hotkey(&disk_settings.hud_hotkey);
    tray::remember_visible_hud_mode(&disk_settings.desktop_hud_mode);
    obs::sync_obs_server(app, disk_settings.obs_enabled, disk_settings.obs_port);
    if live_needs_sync
        || (disk_settings.live_capture_enabled && app.get_webview_window("live").is_none())
    {
        sync_live_capture_window(
            app,
            disk_settings.live_capture_enabled,
            &disk_settings.keyboard_layout,
        );
    }
    if hide_pet_changed && !state.paused_guard.load(Ordering::Relaxed) {
        set_pet_visible(app, !should_hide_desktop_pet(&disk_settings));
    }
    tray::sync_tray_from_app(app);

    if top_changed {
        set_pet_always_on_top(app, disk_settings.always_on_top);
    }
    if let Some(win) = app.get_webview_window("main") {
        if size_changed {
            let _ = resize_window_anchored_bottom_right(
                &win,
                &disk_settings.keyboard_layout,
                disk_settings.scale,
            );
        }
    }

    let _ = app.emit("kuro-cats", cats);
    if let Some(w_snap) = wardrobe_snap {
        let _ = app.emit("kuro-wardrobe", w_snap);
    }
    let _ = app.emit("kuro-settings", disk_settings);
    let p_store = piano_scores::load_piano_score_store();
    let _ = app.emit("kuro-piano-scores-updated", &p_store);
    if size_changed {
        reposition_context_menu_if_open(app);
        let _ = sync_aquarium_if_docked(app, None);
        reposition_piano_menu_if_open(app);
    }
}

fn file_mtime(path: &std::path::Path) -> Option<SystemTime> {
    std::fs::metadata(path).ok()?.modified().ok()
}

fn wake_and_recover_pet_window(app: &AppHandle) {
    let state = app.state::<AppState>();
    if state.paused_guard.load(Ordering::Relaxed) {
        tray::set_pause_guard(app, false);
        return;
    }
    set_pet_visible(app, true);
}

fn start_storage_watcher(app: AppHandle) {
    std::thread::Builder::new()
        .name("kuro-storage-watch".to_string())
        .spawn(move || {
            let c_path = cats_path();
            let s_path = config_path();
            let p_path = piano_scores::piano_scores_path();
            #[cfg(unix)]
            let wake_path = config::app_data_dir().join("kurocat.wake");
            #[cfg(unix)]
            let mut last_wake = file_mtime(&wake_path);
            let mut last_cats = file_mtime(&c_path);
            let mut last_settings = file_mtime(&s_path);
            let mut last_piano = file_mtime(&p_path);
            loop {
                std::thread::sleep(Duration::from_millis(400));
                if APP_SHUTTING_DOWN.load(Ordering::Acquire) {
                    break;
                }
                #[cfg(unix)]
                {
                    let cur_w = file_mtime(&wake_path);
                    if cur_w.is_some() && cur_w != last_wake {
                        last_wake = cur_w;
                        let _ = std::fs::remove_file(&wake_path);
                        let handle = app.clone();
                        let _ = app.run_on_main_thread(move || {
                            wake_and_recover_pet_window(&handle);
                        });
                    }
                }
                let cur_cats = file_mtime(&c_path);
                let cur_settings = file_mtime(&s_path);
                let cur_piano = file_mtime(&p_path);
                if cur_cats != last_cats || cur_settings != last_settings || cur_piano != last_piano {
                    last_cats = cur_cats;
                    last_settings = cur_settings;
                    last_piano = cur_piano;
                    reload_and_emit_all(&app);
                }
            }
        })
        .ok();
}

fn is_over_interactive_silhouette(rx: f64, ry: f64, layout: &str, peek_edge: &str) -> (bool, bool) {
    if peek_edge == "left" {
        let dx = (rx - 0.16) / 0.28;
        let dy = (ry - 0.50) / 0.34;
        let over_cat = dx * dx + dy * dy <= 1.0;
        return (over_cat, over_cat);
    }
    if peek_edge == "right" {
        let dx = (rx - 0.84) / 0.28;
        let dy = (ry - 0.50) / 0.34;
        let over_cat = dx * dx + dy * dy <= 1.0;
        return (over_cat, over_cat);
    }
    let (cat_cx, cat_rx, tail_max_x, desk_min_x, desk_max_x, desk_max_y) = match layout {
        "108" => (0.51, 0.21, 0.85, 0.04, 0.96, 0.95),
        "98" => (0.495, 0.23, 0.875, 0.05, 0.96, 0.94),
        _ => (0.48, 0.25, 0.90, 0.06, 0.95, 0.94),
    };
    let dx = (rx - cat_cx) / cat_rx;
    let dy = (ry - 0.49) / 0.27;
    let in_cat_body = dx * dx + dy * dy <= 1.0;
    let in_tail = rx >= 0.64 && rx <= tail_max_x && ry >= 0.48 && ry <= 0.72;
    let over_cat = in_cat_body || in_tail;
    let in_desk = rx >= desk_min_x && rx <= desk_max_x && ry >= 0.65 && ry <= desk_max_y;
    (over_cat, over_cat || in_desk)
}

pub(crate) fn linux_is_remote_desktop_wm_class(wm_class: &str) -> bool {
    let lower = wm_class.trim().to_ascii_lowercase();
    if lower.is_empty() {
        return false;
    }
    const RDP_CLASSES: &[&str] = &[
        "remmina",
        "org.remmina.remmina",
        "xfreerdp",
        "wlfreerdp",
        "freerdp",
        "rdesktop",
        "rustdesk",
        "todesk",
        "parsec",
        "teamviewer",
        "anydesk",
        "vncviewer",
        "tigervnc",
        "realvnc",
        "sunloginclient",
        "moonlight",
        "virt-viewer",
        "remote-viewer",
        "spicy",
        "wfica",
        "vmware-view",
    ];
    lower
        .split_whitespace()
        .any(|tok| RDP_CLASSES.iter().any(|&c| tok == c || tok.contains(c)))
}

/// Determines whether hover-peek transparency & temporary click-through should activate
/// for the current hit-test tick (#211).
fn compute_hover_fade_active(
    mode: &str,
    inside_pet: bool,
    click_through_locked: bool,
    alt_override: bool,
    ctrl_pressed: bool,
    suppressed_by_interaction: bool,
) -> bool {
    if !inside_pet || alt_override || suppressed_by_interaction {
        return false;
    }
    match mode {
        "ctrl" => ctrl_pressed,
        "locked" => ctrl_pressed || click_through_locked,
        _ => false,
    }
}

/// Decides whether `start_hit_test_loop` needs to emit a `kuro-cursor` WebView event (#161).
#[allow(clippy::too_many_arguments)]
fn should_emit_kuro_cursor(
    state_changed: bool,
    cursor_moved: bool,
    gap_elapsed: bool,
    inside_pet: bool,
    last_inside_pet: bool,
    over_cat: bool,
    last_over_cat: bool,
    alt_override: bool,
    last_alt_override: bool,
    near_local_gaze: bool,
    last_near_local_gaze: bool,
    eye_gaze_is_window: bool,
    has_recent_global_mouse: bool,
) -> bool {
    if state_changed {
        return true;
    }
    if !cursor_moved || !gap_elapsed {
        return false;
    }
    eye_gaze_is_window
        || !has_recent_global_mouse
        || inside_pet
        || last_inside_pet
        || over_cat
        || last_over_cat
        || alt_override
        || last_alt_override
        || near_local_gaze
        || last_near_local_gaze
}

fn start_hit_test_loop(app: AppHandle) {
    std::thread::Builder::new()
        .name("kuro-kylin-hittest".to_string())
        .spawn(move || {
            let mut last_cursor: (i32, i32) = (i32::MIN, i32::MIN);
            let mut last_over_cat = false;
            let mut last_inside_pet = false;
            let mut last_alt_override = false;
            let mut last_effective_locked = false;
            let mut last_hover_fade = false;
            let mut last_near_local_gaze = false;
            let mut last_cursor_emit = Instant::now() - Duration::from_secs(1);
            let mut last_region_spec: Option<LinuxInputRegionSpec> = None;
            let mut last_mon_sync = Instant::now() - Duration::from_secs(10);
            let mut unix_last_rdp_check = Instant::now() - Duration::from_secs(5);
            let mut unix_yielded_rdp = false;
            let mut sleep_ms: u64 = 25;

            loop {
                std::thread::sleep(Duration::from_millis(sleep_ms));
                if APP_SHUTTING_DOWN.load(Ordering::Acquire) {
                    break;
                }
                let state = app.state::<AppState>();
                if state.paused_guard.load(Ordering::Relaxed) {
                    sleep_ms = 120;
                    continue;
                }
                if state.display_sleeping.load(Ordering::Acquire) {
                    sleep_ms = 500;
                    continue;
                }
                let Some(win) = app.get_webview_window("main") else {
                    sleep_ms = 120;
                    continue;
                };
                if !win.is_visible().unwrap_or(false) {
                    sleep_ms = 120;
                    continue;
                }

                let sf = win.scale_factor().unwrap_or(1.0);
                if last_mon_sync.elapsed() >= Duration::from_secs(2) {
                    last_mon_sync = Instant::now();
                    if let Ok(mons) = win.available_monitors() {
                        if !mons.is_empty() {
                            input_hook::linux_hook::update_monitor_bounds(
                                mons.into_iter()
                                    .map(|m| {
                                        let mp = m.position();
                                        let ms = m.size();
                                        (mp.x, mp.y, ms.width as i32, ms.height as i32)
                                    })
                                    .collect(),
                            );
                        }
                    }
                }
                let Some((win_x, win_y, raw_w, raw_h)) = linux_window_client_rect(&win) else {
                    continue;
                };
                let win_w = raw_w.max(1) as f64;
                let win_h = raw_h.max(1) as f64;
                let win_log_w = (win_w / sf).round().max(1.0) as i32;
                let win_log_h = (win_h / sf).round().max(1.0) as i32;

                let (
                    locked,
                    hover_fade_mode,
                    always_on_top,
                    yield_on_fullscreen,
                    layout_str,
                    scale,
                    is_2d_stage,
                    eye_gaze_is_window,
                ) = {
                    let s = state.settings.lock().unwrap();
                    let hf_mode: &'static str = match s.hover_fade_mode.as_str() {
                        "ctrl" => "ctrl",
                        "locked" => "locked",
                        _ => "off",
                    };
                    (
                        s.click_through_locked,
                        hf_mode,
                        s.always_on_top,
                        s.yield_on_fullscreen,
                        s.keyboard_layout.clone(),
                        s.scale,
                        s.cat_breed == "dafeiyu"
                            || (s.render_mode == "2d" && s.cat_breed != "naiwa"),
                        s.eye_gaze_mode == "window",
                    )
                };
                let layout_static: &'static str = match layout_str.as_str() {
                    "108" => "108",
                    "98" => "98",
                    "macbook" => "macbook",
                    _ => "65",
                };
                let peek_str = state
                    .peek_edge
                    .lock()
                    .map(|g| g.clone())
                    .unwrap_or_else(|_| "none".to_string());
                let peek_static: &'static str = match peek_str.as_str() {
                    "left" => "left",
                    "right" => "right",
                    _ => "none",
                };
                let is_drag = state.dragging.load(Ordering::Acquire);
                let is_menu = state.menu_open.load(Ordering::Acquire)
                    || state.wardrobe_open.load(Ordering::Acquire);
                let is_banner = state.update_banner_open.load(Ordering::Acquire);
                let is_headroom_banner = state.headroom_banner_open.load(Ordering::Acquire);
                let is_treat = state.treat_active.load(Ordering::Acquire);
                let is_fishing = state.fishing_active.load(Ordering::Acquire);
                let is_rhythm_capture = state.rhythm_capture_active.load(Ordering::Acquire);
                let is_visit_chat_focus = state.visit_chat_focus_active.load(Ordering::Acquire);
                let is_teaser_wand = state.teaser_wand_active.load(Ordering::Acquire);
                let picker_bounds = *state.tail_picker_bounds.lock().unwrap();

                if always_on_top && !is_menu && picker_bounds.is_none() && !is_drag {
                    if unix_last_rdp_check.elapsed() >= Duration::from_millis(450) {
                        unix_last_rdp_check = Instant::now();
                        let should_yield =
                            input_hook::linux_hook::query_active_window_fullscreen_wm_class()
                                .is_some_and(|(cls, fs)| {
                                    fs && (yield_on_fullscreen
                                        || linux_is_remote_desktop_wm_class(&cls)
                                        || game_detect::is_game_active())
                                });
                        if should_yield != unix_yielded_rdp {
                            unix_yielded_rdp = should_yield;
                            let app_for_top = app.clone();
                            let _ = app.run_on_main_thread(move || {
                                if let Some(w) = app_for_top.get_webview_window("main") {
                                    let _ = w.set_always_on_top(!should_yield);
                                }
                            });
                        }
                    }
                } else if !always_on_top {
                    unix_yielded_rdp = false;
                }

                let alt_pressed = input_hook::linux_hook::is_alt_pressed();
                let alt_override = locked && alt_pressed;
                let effective_locked = locked && !alt_override;
                let ctrl_pressed = if hover_fade_mode != "off" {
                    input_hook::linux_hook::is_ctrl_pressed()
                } else {
                    false
                };
                let ctrl_click_through = (hover_fade_mode == "ctrl" || hover_fade_mode == "locked")
                    && !alt_pressed
                    && !is_drag
                    && !is_menu
                    && !is_banner
                    && !is_treat
                    && !is_rhythm_capture
                    && !is_visit_chat_focus
                    && picker_bounds.is_none()
                    && ctrl_pressed;

                let ins_log = bubble_headroom::sanitize_log_insets_for_window(
                    bubble_headroom::insets_log(&app),
                    f64::from(win_log_w),
                    f64::from(win_log_h),
                );
                let top_offset_log = ins_log
                    .top
                    .round()
                    .clamp(0.0, f64::from((win_log_h - 1).max(0)))
                    as i32;
                let left_offset_log = ins_log
                    .left
                    .round()
                    .clamp(0.0, f64::from((win_log_w - 1).max(0)))
                    as i32;
                let ins_phys = bubble_headroom::sanitize_insets_for_window(
                    bubble_headroom::insets_phys(&app),
                    win_w,
                    win_h,
                );
                let base_stage_phys_w =
                    (win_w - f64::from(ins_phys.left + ins_phys.right)).max(1.0);
                let hit_stage_phys_w = handover_stage::hit_width(&app, sf, base_stage_phys_w);
                let handover_right_log = ((base_stage_phys_w - hit_stage_phys_w) / sf)
                    .round()
                    .max(0.0) as i32;
                let bubble_right_log = ins_log
                    .right
                    .round()
                    .clamp(0.0, f64::from((win_log_w - 1 - left_offset_log).max(0)))
                    as i32;
                let right_offset_log = (bubble_right_log + handover_right_log)
                    .clamp(0, (win_log_w - 1 - left_offset_log).max(0));
                let stage_log_w = (win_log_w - left_offset_log - right_offset_log).max(1);
                let stage_log_h = (win_log_h - top_offset_log).max(1);
                let shift_rect = |r: (i32, i32, i32, i32)| {
                    (r.0 + left_offset_log, r.1 + top_offset_log, r.2, r.3)
                };
                let picker_rects = picker_bounds.map(|b| {
                    [
                        shift_rect(crate::linux_webview::norm_box_to_logical_rect(
                            b.toolbar,
                            stage_log_w,
                            stage_log_h,
                        )),
                        shift_rect(crate::linux_webview::norm_box_to_logical_rect(
                            b.keyboard,
                            stage_log_w,
                            stage_log_h,
                        )),
                        shift_rect(crate::linux_webview::norm_box_to_logical_rect(
                            b.close_button,
                            stage_log_w,
                            stage_log_h,
                        )),
                    ]
                });

                let skill_dock_active = state.skill_dock_active.load(Ordering::Relaxed);
                let is_skill_dock_dragging = state.skill_dock_dragging.load(Ordering::Relaxed);
                let skill_dock_rect = state
                    .skill_dock_hit_rect
                    .lock()
                    .ok()
                    .and_then(|g| *g)
                    .map(|r| crate::linux_webview::norm_box_to_logical_rect(r, win_log_w, win_log_h));
                let night_lamp_rect = state.night_lamp_hit_rect.lock().ok().and_then(|g| *g).map(|r| {
                    shift_rect(crate::linux_webview::norm_box_to_logical_rect(
                        r,
                        stage_log_w,
                        stage_log_h,
                    ))
                });
                let companion_gift_rect = state
                    .companion_gift_hit_rect
                    .lock()
                    .ok()
                    .and_then(|g| *g)
                    .map(|r| {
                        shift_rect(crate::linux_webview::norm_box_to_logical_rect(
                            r,
                            stage_log_w,
                            stage_log_h,
                        ))
                    });
                let ask_bubble_rect = state
                    .ask_bubble_hit_rect
                    .lock()
                    .ok()
                    .and_then(|g| *g)
                    .map(|r| crate::linux_webview::norm_box_to_logical_rect(r, win_log_w, win_log_h));
                let mut visit_rects: Vec<(i32, i32, i32, i32)> = state
                    .visit_hit_rects
                    .lock()
                    .map(|g| {
                        g.iter()
                            .map(|&r| {
                                crate::linux_webview::norm_box_to_logical_rect(
                                    r, win_log_w, win_log_h,
                                )
                            })
                            .filter(|&(_, _, rw, rh)| rw > 0 && rh > 0)
                            .collect()
                    })
                    .unwrap_or_default();
                visit_rects.sort_unstable();
                let has_visit_rects = !visit_rects.is_empty();
                let mut extra_rects: Vec<(i32, i32, i32, i32)> = state
                    .interactive_hit_rects
                    .lock()
                    .map(|g| {
                        g.values()
                            .flat_map(|rects| rects.iter())
                            .map(|&r| {
                                crate::linux_webview::norm_box_to_logical_rect(
                                    r, win_log_w, win_log_h,
                                )
                            })
                            .filter(|&(_, _, rw, rh)| rw > 0 && rh > 0)
                            .collect()
                    })
                    .unwrap_or_default();
                extra_rects.sort_unstable();

                let spec = LinuxInputRegionSpec {
                    win_log_w,
                    win_log_h,
                    full_capture: is_drag
                        || is_treat
                        || is_rhythm_capture
                        || is_skill_dock_dragging
                        || (is_fishing && !effective_locked && !ctrl_click_through),
                    locked: (effective_locked || ctrl_click_through) && !(is_treat || is_rhythm_capture),
                    layout: layout_static,
                    scale_millis: (scale.clamp(0.20, 2.00) * 1000.0).round() as u16,
                    peek_edge: peek_static,
                    banner_open: is_banner,
                    banner_height_log: state
                        .update_banner_height_log
                        .load(Ordering::Relaxed)
                        .clamp(54, 240) as u16,
                    headroom_banner_open: is_headroom_banner,
                    top_offset_log,
                    left_offset_log,
                    right_offset_log,
                    is_2d_stage,
                    skill_dock_active,
                    skill_dock_rect,
                    night_lamp_rect,
                    companion_gift_rect,
                    ask_bubble_rect,
                    picker_rects,
                    visit_rects,
                    extra_rects,
                };
                if last_region_spec.as_ref() != Some(&spec) {
                    let shape = build_linux_input_region_shape(&spec);
                    state.win_mgr.apply_input_region("main", &shape);
                    last_region_spec = Some(spec);
                }

                let Some((cx, cy)) = input_hook::linux_hook::cursor_pos() else {
                    sleep_ms = 60;
                    continue;
                };

                let ins = bubble_headroom::sanitize_insets_for_window(
                    bubble_headroom::insets_phys(&app),
                    win_w,
                    win_h,
                );
                let pet_x = win_x + ins.left;
                let pet_y = win_y + ins.top;
                let stage_w = handover_stage::hit_width(
                    &app,
                    sf,
                    (win_w - f64::from(ins.left + ins.right)).max(1.0),
                );
                let stage_h = (win_h - f64::from(ins.top)).max(1.0);
                let rx = (cx - pet_x) as f64 / stage_w;
                let ry = (cy - pet_y) as f64 / stage_h;
                let inside = (0.0..=1.0).contains(&rx) && (0.0..=1.0).contains(&ry);

                let (bw, bh) = base_dimensions(layout_static);
                let stage_log_w_f = (stage_w / sf).max(1.0);
                let stage_log_h_f = (stage_h / sf).max(1.0);
                let (pet_rx, pet_ry) = if is_2d_stage {
                    let cur_scale = scale.clamp(0.20, 2.00);
                    let pet_w_frac = ((bw * cur_scale) / stage_log_w_f).clamp(0.05, 1.0);
                    let pet_h_frac = ((bh * cur_scale) / stage_log_h_f).clamp(0.05, 1.0);
                    let pet_x0 = 1.0 - pet_w_frac;
                    let pet_y0 = 1.0 - pet_h_frac;
                    ((rx - pet_x0) / pet_w_frac, (ry - pet_y0) / pet_h_frac)
                } else {
                    (rx, ry)
                };
                let inside_pet = (0.0..=1.0).contains(&pet_rx) && (0.0..=1.0).contains(&pet_ry);
                let inside_pet_area = if peek_static == "left" || peek_static == "right" {
                    inside
                } else {
                    inside_pet
                };
                let over_headroom_banner = is_headroom_banner
                    && cx >= win_x
                    && cx <= win_x + (win_w as i32)
                    && cy >= win_y
                    && (cy - win_y) as f64
                        <= headroom_banner_hit_height_log(
                            f64::from(ins.top) / sf.max(0.1),
                            stage_log_h_f,
                            peek_static,
                        ) * sf;
                let hover_fade_suppressed = is_drag
                    || is_menu
                    || is_banner
                    || over_headroom_banner
                    || is_treat
                    || is_rhythm_capture
                    || is_visit_chat_focus
                    || is_skill_dock_dragging
                    || picker_bounds.is_some();
                let hover_fade_active = compute_hover_fade_active(
                    hover_fade_mode,
                    inside_pet_area,
                    locked,
                    alt_override,
                    ctrl_pressed,
                    hover_fade_suppressed,
                );

                let (raw_over_cat, _) = if peek_static == "left" || peek_static == "right" {
                    if inside {
                        is_over_interactive_silhouette(rx, ry, layout_static, peek_static)
                    } else {
                        (false, false)
                    }
                } else if inside_pet {
                    is_over_interactive_silhouette(pet_rx, pet_ry, layout_static, peek_static)
                } else {
                    (false, false)
                };
                let over_cat = if effective_locked || hover_fade_active {
                    false
                } else {
                    raw_over_cat
                };

                let state_changed = over_cat != last_over_cat
                    || inside_pet != last_inside_pet
                    || alt_override != last_alt_override
                    || effective_locked != last_effective_locked
                    || hover_fade_active != last_hover_fade;
                let cursor_moved = last_cursor.0 == i32::MIN
                    || (cx - last_cursor.0).abs() > 1
                    || (cy - last_cursor.1).abs() > 1;
                let game_now = game_detect::is_heavy_gpu_app_active();
                let min_emit_gap = if inside_pet {
                    Duration::from_millis(30)
                } else if game_now {
                    Duration::from_millis(80)
                } else {
                    Duration::from_millis(45)
                };
                let gap_elapsed = last_cursor_emit.elapsed() >= min_emit_gap;
                let near_local_gaze = (pet_rx - 0.5).hypot(pet_ry - 0.42) <= 0.95;
                let has_recent_global_mouse = input_hook::has_recent_global_mouse_emit(1_500);

                if cursor_moved
                    && gap_elapsed
                    && !input_hook::linux_hook::has_recent_motion_event(300)
                {
                    input_hook::linux_hook::emit_polled_mouse_move(cx, cy);
                }

                if should_emit_kuro_cursor(
                    state_changed,
                    cursor_moved,
                    gap_elapsed,
                    inside_pet,
                    last_inside_pet,
                    over_cat,
                    last_over_cat,
                    alt_override,
                    last_alt_override,
                    near_local_gaze,
                    last_near_local_gaze,
                    eye_gaze_is_window,
                    has_recent_global_mouse,
                ) {
                    last_cursor = (cx, cy);
                    last_over_cat = over_cat;
                    last_inside_pet = inside_pet;
                    last_alt_override = alt_override;
                    last_effective_locked = effective_locked;
                    last_hover_fade = hover_fade_active;
                    last_near_local_gaze = near_local_gaze;
                    last_cursor_emit = Instant::now();
                    let _ = app.emit_to(
                        "main",
                        "kuro-cursor",
                        WindowCursorInfo {
                            rel_x: pet_rx,
                            rel_y: pet_ry,
                            inside_window: inside_pet,
                            over_cat,
                            alt_override,
                            hover_fade: hover_fade_active,
                        },
                    );
                }

                let near = (-0.15..=1.15).contains(&rx) && (-0.15..=1.15).contains(&ry);
                sleep_ms = if near
                    || over_headroom_banner
                    || is_drag
                    || is_menu
                    || is_treat
                    || is_fishing
                    || is_teaser_wand
                    || is_visit_chat_focus
                    || has_visit_rects
                    || picker_bounds.is_some()
                    || alt_override
                    || hover_fade_active
                {
                    25
                } else if game_now {
                    80
                } else {
                    50
                };
            }
        })
        .ok();
}

pub fn dispatch_ipc_command(app: &AppHandle, label: &str, cmd: &str, args: Value) -> IpcReply {
    fn json_ok<T: Serialize>(v: T) -> IpcReply {
        IpcReply::Json(serde_json::to_string(&v).unwrap_or_else(|_| "null".to_string()))
    }
    let state = app.state::<AppState>();

    match cmd {
        "plugin:window|start_dragging" => {
            let target = args
                .get("label")
                .and_then(|v| v.as_str())
                .unwrap_or(label);
            if let Some(w) = app.get_webview_window(target) {
                let _ = w.start_dragging();
            }
            json_ok(Value::Null)
        }
        "plugin:window|close" => {
            let target = args
                .get("label")
                .and_then(|v| v.as_str())
                .unwrap_or(label);
            if target == "live" {
                close_live_capture_window(app);
            } else if target == "menu" {
                close_context_menu(app);
            } else if target == "wardrobe" {
                close_wardrobe_window(app);
            } else if target == "main" {
                quit_app(app);
            }
            json_ok(Value::Null)
        }
        "plugin:event|emit" => {
            if let Some(ev) = args.get("event").and_then(|v| v.as_str()) {
                let payload = args.get("payload").cloned().unwrap_or(Value::Null);
                let _ = app.emit(ev, payload);
            }
            json_ok(Value::Null)
        }
        "plugin:event|emit_to" => {
            if let Some(ev) = args.get("event").and_then(|v| v.as_str()) {
                let payload = args.get("payload").cloned().unwrap_or(Value::Null);
                if let Some(target_label) = args
                    .get("target")
                    .and_then(|t| t.get("label").or_else(|| t.as_str().map(|_| t)))
                    .and_then(|v| v.as_str())
                {
                    let _ = app.emit_to(target_label, ev, payload);
                } else {
                    let _ = app.emit(ev, payload);
                }
            }
            json_ok(Value::Null)
        }

        // Core KuroCat commands
        "get_settings" => {
            let s = state.settings.lock().unwrap().clone();
            IpcReply::Json(serde_json::to_string(&s).unwrap_or_else(|_| "{}".into()))
        }
        "get_cats" => {
            let cats = all_cats();
            IpcReply::Json(serde_json::to_string(&cats).unwrap_or_else(|_| "[]".into()))
        }
        "get_app_version" => json_ok(json!(updater::CURRENT_VERSION)),
        "get_resolved_locale" => json_ok(json!(crate::i18n::detect_system_locale())),
        "get_admin_status" => IpcReply::Json(
            serde_json::to_string(&AdminStatus {
                supported: false,
                elevated: false,
                mac_input_diag: false,
                linux_wayland_input_hint: input_hook::linux_hook::is_wayland_input_group_needed(),
            })
            .unwrap_or_else(|_| "{}".into()),
        ),
        "get_pet_runtime_status" => {
            let status = current_pet_runtime_status(app);
            IpcReply::Json(serde_json::to_string(&status).unwrap_or_else(|_| "{}".into()))
        }
        "set_pet_visible_from_menu" => {
            let visible = args
                .get("visible")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            if visible {
                if state.paused_guard.load(Ordering::SeqCst) {
                    tray::set_pause_guard(app, false);
                }
                let updated = {
                    let mut s = state.settings.lock().unwrap();
                    if s.obs_hide_pet || s.live_hide_pet {
                        s.obs_hide_pet = false;
                        s.live_hide_pet = false;
                        save_settings(&s);
                        Some(s.clone())
                    } else {
                        None
                    }
                };
                if let Some(updated) = updated {
                    tray::sync_tray_from_app(app);
                    let _ = app.emit("kuro-settings", updated);
                }
                set_pet_visible(app, true);
            } else {
                set_pet_visible(app, false);
            }
            let status = current_pet_runtime_status(app);
            IpcReply::Json(serde_json::to_string(&status).unwrap_or_else(|_| "{}".into()))
        }
        "toggle_pause_guard_from_menu" => {
            let _ = tray::toggle_pause_guard(app);
            let status = current_pet_runtime_status(app);
            IpcReply::Json(serde_json::to_string(&status).unwrap_or_else(|_| "{}".into()))
        }
        "get_display_selector_state" | "select_display_from_menu" => json_ok(json!({
            "supported": false,
            "selectedId": Value::Null,
            "displays": []
        })),
        "trackpad_unavailable" => json_ok(json!(true)),
        "is_win7_ulw_mode" => json_ok(json!(false)),
        "is_kylin_shell" => json_ok(json!(true)),
        "trim_idle_memory" => {
            let force = args.get("force").and_then(|v| v.as_bool()).unwrap_or(false);
            trim_kylin_memory(force);
            json_ok(Value::Null)
        }
        "linux_grant_input_access" => match input_hook::linux_hook::grant_input_access() {
            Ok(()) => json_ok(Value::Bool(true)),
            Err(e) => IpcReply::Error(e),
        },
        "win7_present_frame" | "win7_sync_overlay" | "restart_as_admin"
        | "diagnose_macos_input" => json_ok(Value::Null),
        "get_game_active" => json_ok(json!(game_detect::is_game_active())),
        "get_gpu_eco_active" => json_ok(json!(game_detect::is_heavy_gpu_app_active())),
        "get_tablet_active" => json_ok(json!(game_detect::is_tablet_active())),
        "get_gamepad_active" => json_ok(json!(gamepad::is_gamepad_active())),
        "get_pause_hotkey_status" => json_ok(json!(input_hook::pause_hotkey_status())),
        "get_hud_hotkey_status" => json_ok(json!(input_hook::hud_hotkey_status())),
        "toggle_desktop_hud_mode" => json_ok(json!(tray::toggle_desktop_hud_hidden(app))),
        "get_mcp_config" => json_ok(json!(get_mcp_config())),
        "copy_text_to_clipboard" => {
            let text = args
                .get("text")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            match crate::skills_image::copy_text_to_system_clipboard(text) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "get_agent_hooks_config" => json_ok(json!(get_agent_hooks_config(app))),
        "get_obs_url" => {
            let port = state.settings.lock().unwrap().obs_port;
            json_ok(json!(obs::obs_url(port)))
        }
        "load_local_whale_avatar" => {
            let resp = tauri::async_runtime::block_on(obs::load_local_whale_avatar(app.clone()));
            IpcReply::Binary(resp.into_bytes())
        }
        "update_settings" => {
            let raw_patch = args.get("patch").cloned().unwrap_or(Value::Null);
            match serde_json::from_value::<AppSettings>(raw_patch) {
                Ok(patch) => {
                    let updated = update_settings(app, patch);
                    IpcReply::Json(serde_json::to_string(&updated).unwrap_or_else(|_| "{}".into()))
                }
                Err(e) => IpcReply::Error(format!("Invalid settings payload: {}", e)),
            }
        }
        "set_autostart_mode" => {
            let autostart = args
                .get("autostart")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let mut patch = state.settings.lock().unwrap().clone();
            if let Err(e) = set_windows_autostart(autostart) {
                return IpcReply::Error(e);
            }
            patch.autostart = autostart;
            patch.autostart_admin = false;
            let _ = try_save_settings(&patch);
            let updated = update_settings(app, patch);
            IpcReply::Json(serde_json::to_string(&updated).unwrap_or_else(|_| "{}".into()))
        }
        "open_context_menu" => {
            let visual_bounds = args
                .get("visualBounds")
                .or_else(|| args.get("visual_bounds"))
                .cloned()
                .and_then(|v| serde_json::from_value::<VisualHorizontalBounds>(v).ok());
            match open_context_menu(app, visual_bounds) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "close_context_menu" => {
            close_context_menu(app);
            json_ok(Value::Null)
        }
        "open_wardrobe_window" => {
            let visual_bounds = args
                .get("visualBounds")
                .or_else(|| args.get("visual_bounds"))
                .cloned()
                .and_then(|v| serde_json::from_value::<VisualHorizontalBounds>(v).ok());
            match open_wardrobe_window(app, visual_bounds) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "close_wardrobe_window" => {
            close_wardrobe_window(app);
            json_ok(Value::Null)
        }
        "get_wardrobe_state" => {
            let w = state.wardrobe.lock().unwrap().clone();
            IpcReply::Json(serde_json::to_string(&w).unwrap_or_else(|_| "{}".into()))
        }
        "get_wardrobe_skin_assets" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let assets = wardrobe::load_skin_assets(id);
            IpcReply::Json(serde_json::to_string(&assets).unwrap_or_else(|_| "{}".into()))
        }
        "get_wardrobe_accessory_spec" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let spec = wardrobe::load_accessory_spec(id);
            IpcReply::Json(serde_json::to_string(&spec).unwrap_or_else(|_| "null".into()))
        }
        "import_wardrobe_skin" => {
            let payload = args.get("payload").cloned().unwrap_or(Value::Null);
            let result = {
                let mut w = state.wardrobe.lock().unwrap();
                match wardrobe::import_skin_package(&mut w, payload) {
                    Ok(res) => res,
                    Err(e) => return IpcReply::Error(e),
                }
            };
            let updated_settings = {
                let mut s = state.settings.lock().unwrap();
                s.cat_breed = result.skin.id.clone();
                if result.skin.has_sprite_2d
                    || (result.skin.has_custom_parts_2d && !result.skin.has_custom_parts_3d)
                    || result.skin.preferred_mode == "2d"
                {
                    s.render_mode = "2d".to_string();
                } else if result.skin.has_procedural_3d
                    || result.skin.has_glb_3d
                    || result.skin.preferred_mode == "3d"
                {
                    s.render_mode = "3d".to_string();
                }
                save_settings(&s);
                s.clone()
            };
            handover_stage::cancel(app);
            tray::sync_tray_from_app(app);
            let _ = app.emit("kuro-cats", all_cats());
            let _ = app.emit("kuro-wardrobe", result.wardrobe.clone());
            let _ = app.emit("kuro-settings", updated_settings);
            IpcReply::Json(serde_json::to_string(&result).unwrap_or_else(|_| "{}".into()))
        }
        "apply_wardrobe_skin" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let clean_id = sanitize_cat_id(id);
            if !cat_exists(&clean_id) {
                return IpcReply::Error(format!("未找到预设猫咪：{clean_id}"));
            }
            let cur_render_mode = {
                let s = state.settings.lock().unwrap();
                s.render_mode.clone()
            };
            let (wardrobe_snap, force_mode) = {
                let mut w = state.wardrobe.lock().unwrap();
                let mode = wardrobe::apply_skin_loadout(&mut w, &clean_id, &cur_render_mode);
                let _ = wardrobe::save_wardrobe_state(&w);
                (w.clone(), mode)
            };
            let updated_settings = {
                let mut s = state.settings.lock().unwrap();
                s.cat_breed = clean_id;
                if let Some(m) = force_mode {
                    s.render_mode = m;
                }
                save_settings(&s);
                s.clone()
            };
            handover_stage::cancel(app);
            tray::sync_tray_from_app(app);
            let _ = app.emit("kuro-wardrobe", wardrobe_snap.clone());
            let _ = app.emit("kuro-settings", updated_settings.clone());
            IpcReply::Json(
                serde_json::to_string(&(updated_settings, wardrobe_snap))
                    .unwrap_or_else(|_| "[]".into()),
            )
        }
        "delete_wardrobe_skin" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let clean_id = sanitize_cat_id(id);
            let (updated_settings, switched_to_black) = {
                let mut s = state.settings.lock().unwrap();
                let was_active = s.cat_breed == clean_id;
                if was_active {
                    s.cat_breed = "black".to_string();
                    save_settings(&s);
                }
                (s.clone(), was_active)
            };
            let wardrobe_snap = {
                let mut w = state.wardrobe.lock().unwrap();
                if let Err(e) = wardrobe::delete_imported_skin(&mut w, &clean_id) {
                    return IpcReply::Error(e);
                }
                if switched_to_black {
                    let _ = wardrobe::apply_skin_loadout(
                        &mut w,
                        &updated_settings.cat_breed,
                        &updated_settings.render_mode,
                    );
                    let _ = wardrobe::save_wardrobe_state(&w);
                }
                w.clone()
            };
            tray::sync_tray_from_app(app);
            let _ = app.emit("kuro-cats", all_cats());
            let _ = app.emit("kuro-wardrobe", wardrobe_snap.clone());
            let _ = app.emit("kuro-settings", updated_settings.clone());
            IpcReply::Json(
                serde_json::to_string(&(updated_settings, wardrobe_snap))
                    .unwrap_or_else(|_| "[]".into()),
            )
        }
        "set_active_wardrobe_accessories" => {
            let accessories = args.get("accessories").cloned().unwrap_or(Value::Null);
            let asset_skin_id = args
                .get("assetSkinId")
                .or_else(|| args.get("asset_skin_id"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let persist_to_skin = args
                .get("persistToSkin")
                .or_else(|| args.get("persist_to_skin"))
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let (active_breed, active_dim) = {
                let s = state.settings.lock().unwrap();
                (s.cat_breed.clone(), s.render_mode.clone())
            };
            let wardrobe_snap = {
                let mut w = state.wardrobe.lock().unwrap();
                w.active_accessories = wardrobe::strip_heavy_accessory_fields(&accessories);
                let owns_parts = w
                    .imported_skins
                    .iter()
                    .find(|s| s.id == active_breed)
                    .map(|s| {
                        s.has_custom_parts_2d
                            || s.has_custom_parts_3d
                            || s.has_sprite_2d
                            || s.has_procedural_3d
                            || s.has_glb_3d
                    })
                    .unwrap_or(false);
                if wardrobe::loadout_has_custom_slot_meta(&w.active_accessories) {
                    let explicit_owner = asset_skin_id
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(|s| s.to_string());
                    w.active_asset_skin_id = explicit_owner
                        .or_else(|| {
                            wardrobe::resolve_custom_asset_owner(
                                &w,
                                &active_dim,
                                &w.active_accessories,
                            )
                        })
                        .or_else(|| {
                            if owns_parts {
                                Some(active_breed.clone())
                            } else {
                                w.active_asset_skin_id.clone()
                            }
                        });
                } else if owns_parts {
                    w.active_asset_skin_id = Some(active_breed.clone());
                } else {
                    w.active_asset_skin_id = None;
                }
                wardrobe::sync_adjusted_accessories(
                    &mut w,
                    &active_breed,
                    &active_dim,
                    persist_to_skin,
                );
                if let Err(e) = wardrobe::save_wardrobe_state(&w) {
                    return IpcReply::Error(e);
                }
                w.clone()
            };
            let _ = app.emit("kuro-wardrobe", wardrobe_snap.clone());
            IpcReply::Json(serde_json::to_string(&wardrobe_snap).unwrap_or_else(|_| "{}".into()))
        }
        "import_wardrobe_accessory" => {
            let payload = args.get("payload").cloned().unwrap_or(Value::Null);
            let equip = args.get("equip").and_then(|v| v.as_bool()).unwrap_or(true);
            let (active_breed, active_dim) = {
                let s = state.settings.lock().unwrap();
                (s.cat_breed.clone(), s.render_mode.clone())
            };
            let result = {
                let mut w = state.wardrobe.lock().unwrap();
                let mut res = match wardrobe::import_single_accessory(&mut w, payload, equip) {
                    Ok(res) => res,
                    Err(e) => return IpcReply::Error(e),
                };
                if equip {
                    wardrobe::sync_adjusted_accessories(&mut w, &active_breed, &active_dim, true);
                    if let Err(e) = wardrobe::save_wardrobe_state(&w) {
                        return IpcReply::Error(e);
                    }
                    res.wardrobe = w.clone();
                }
                res
            };
            let _ = app.emit("kuro-wardrobe", result.wardrobe.clone());
            IpcReply::Json(serde_json::to_string(&result).unwrap_or_else(|_| "{}".into()))
        }
        "delete_wardrobe_accessory" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let wardrobe_snap = {
                let mut w = state.wardrobe.lock().unwrap();
                if let Err(e) = wardrobe::delete_imported_accessory(&mut w, id) {
                    return IpcReply::Error(e);
                }
                w.clone()
            };
            let _ = app.emit("kuro-wardrobe", wardrobe_snap.clone());
            IpcReply::Json(serde_json::to_string(&wardrobe_snap).unwrap_or_else(|_| "{}".into()))
        }
        "set_wardrobe_keep_open" => {
            let keep = args.get("keep").and_then(|v| v.as_bool()).unwrap_or(false);
            state.wardrobe_keep_open.store(keep, Ordering::Release);
            json_ok(Value::Null)
        }
        "get_wardrobe_thumbs" => {
            let keys: Vec<String> = args
                .get("keys")
                .and_then(|v| serde_json::from_value(v.clone()).ok())
                .unwrap_or_default();
            let mut out = std::collections::HashMap::new();
            for key in keys.into_iter().take(128) {
                if let Some(url) = wardrobe::load_thumb_data_url(&key) {
                    out.insert(key, url);
                }
            }
            IpcReply::Json(serde_json::to_string(&out).unwrap_or_else(|_| "{}".into()))
        }
        "save_wardrobe_thumb" => {
            let key = args.get("key").and_then(|v| v.as_str()).unwrap_or("");
            let data_url = args
                .get("dataUrl")
                .or_else(|| args.get("data_url"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            match wardrobe::save_thumb_data_url(key, data_url) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "delete_wardrobe_thumb_prefix" => {
            let prefix = args.get("prefix").and_then(|v| v.as_str()).unwrap_or("");
            wardrobe::delete_thumbs_with_prefix(prefix);
            json_ok(Value::Null)
        }
        "open_plaza_url" => {
            let trimmed = args
                .get("url")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            if !(trimmed.starts_with("http://127.0.0.1")
                || trimmed.starts_with("http://localhost")
                || trimmed.starts_with("https://"))
            {
                return IpcReply::Error(
                    "仅允许打开 http://127.0.0.1、http://localhost 或 https:// 链接".to_string(),
                );
            }
            updater::open_url_in_browser(trimmed);
            json_ok(Value::Null)
        }
        "skills_list" => json_ok(skills::list_installed_skills()),
        "skills_install" => {
            let code = args.get("code").and_then(|v| v.as_str()).unwrap_or("");
            match skills::install_skill_by_code(code) {
                Ok(res) => {
                    let _ = app.emit("kuro-skills-updated", &res.installed);
                    if let Some(cached) = skills::get_cached_skill_updates() {
                        let _ = app.emit("kuro-skills-updates-available", &cached);
                    }
                    if res.updated && app.get_webview_window("skill-host").is_some() {
                        let _ = app.emit_to("skill-host", "kuro-skill-select", &res.skill.id);
                    }
                    json_ok(res)
                }
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_get_cached_updates" => json_ok(skills::get_cached_skill_updates()),
        "skills_check_updates" => {
            let force = args.get("force").and_then(|v| v.as_bool()).unwrap_or(false);
            match skills::check_skill_updates(force) {
                Ok(res) => {
                    let _ = app.emit("kuro-skills-updates-available", &res);
                    json_ok(res)
                }
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_update_one" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match skills::update_skill_by_id(id) {
                Ok(res) => {
                    let _ = app.emit("kuro-skills-updated", &res.installed);
                    if let Some(cached) = skills::get_cached_skill_updates() {
                        let _ = app.emit("kuro-skills-updates-available", &cached);
                    }
                    if app.get_webview_window("skill-host").is_some() {
                        let _ = app.emit_to("skill-host", "kuro-skill-select", &res.skill.id);
                    }
                    json_ok(res)
                }
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_update_all" => match skills::update_all_compatible_skills() {
            Ok(res) => {
                let _ = app.emit("kuro-skills-updated", &res.installed);
                let _ = app.emit("kuro-skills-updates-available", &res.remaining);
                if let Some(first_id) = res.updated_ids.first() {
                    if app.get_webview_window("skill-host").is_some() {
                        let _ = app.emit_to("skill-host", "kuro-skill-select", first_id);
                    }
                }
                json_ok(res)
            }
            Err(e) => IpcReply::Error(e),
        },
        "skills_set_enabled" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let enabled = args.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false);
            match skills::set_skill_enabled(id, enabled) {
                Ok(list) => {
                    let _ = app.emit("kuro-skills-updated", &list);
                    if app.get_webview_window("skill-host").is_some() {
                        let snap = activity_stats::get_day_snapshot(None);
                        let _ = app.emit_to("skill-host", "kuro-activity-tick", snap);
                    }
                    json_ok(list)
                }
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_uninstall" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match skills::uninstall_skill(id) {
                Ok(list) => {
                    if let Some(win) = app.get_webview_window("skill-host") {
                        let _ = win.destroy();
                    }
                    if let Ok(mut modes) = kylin_skill_host_modes().lock() {
                        modes.remove("skill-host");
                    }
                    let _ = app.emit("kuro-skills-updated", &list);
                    json_ok(list)
                }
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_load_package" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match skills::load_skill_package(id) {
                Ok(pkg) => json_ok(pkg),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_storage_get" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let key = args.get("key").and_then(|v| v.as_str()).unwrap_or("");
            match skills::get_skill_storage(id, key) {
                Ok(val) => json_ok(val),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_storage_set" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let key = args.get("key").and_then(|v| v.as_str()).unwrap_or("");
            let val = args.get("value").cloned().unwrap_or(Value::Null);
            match skills::set_skill_storage(id, key, val) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_storage_list_keys" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match skills::list_skill_storage_keys(id) {
                Ok(keys) => json_ok(keys),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_storage_step_counter" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let key = args.get("key").and_then(|v| v.as_str()).unwrap_or("");
            let delta = args.get("delta").and_then(|v| v.as_i64()).unwrap_or(1);
            let min_val = args.get("minVal").and_then(|v| v.as_i64()).unwrap_or(0);
            let max_val = args.get("maxVal").and_then(|v| v.as_i64()).unwrap_or(9999);
            match skills::step_skill_storage_counter(id, key, delta, min_val, max_val) {
                Ok(next) => json_ok(next),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_get_system_status" => json_ok(skills::get_skill_system_status()),
        "skills_reminder_upsert" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let parsed = args
                .get("rule")
                .cloned()
                .and_then(|v| serde_json::from_value::<skills::SkillReminderInput>(v).ok());
            match parsed {
                Some(rule) => match skills::upsert_skill_reminder(id, rule) {
                    Ok(saved) => json_ok(saved),
                    Err(e) => IpcReply::Error(e),
                },
                None => IpcReply::Error("无效的提醒规则参数".to_string()),
            }
        }
        "skills_reminder_list" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match skills::list_skill_reminders(id) {
                Ok(list) => json_ok(list),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_reminder_remove" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let rule_id = args.get("ruleId").and_then(|v| v.as_str()).unwrap_or("");
            match skills::remove_skill_reminder(id, rule_id) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_reminder_clear" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match skills::clear_skill_reminders(id) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skill_pick_text_file" => {
            let title = args.get("title").and_then(|v| v.as_str());
            let exts: Option<Vec<String>> = args
                .get("extensions")
                .and_then(|v| serde_json::from_value(v.clone()).ok());
            match skills_file::pick_text_file(title, exts.as_deref()) {
                Ok(res) => json_ok(res),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skill_save_text_file" => {
            let title = args.get("title").and_then(|v| v.as_str());
            let default_name = args.get("defaultName").and_then(|v| v.as_str());
            let exts: Option<Vec<String>> = args
                .get("extensions")
                .and_then(|v| serde_json::from_value(v.clone()).ok());
            let content = args.get("content").and_then(|v| v.as_str()).unwrap_or("");
            match skills_file::save_text_file(title, default_name, exts.as_deref(), content) {
                Ok(res) => json_ok(res),
                Err(e) => IpcReply::Error(e),
            }
        }
        "fetch_plaza_asset_bytes" => {
            let url = args.get("url").and_then(|v| v.as_str()).unwrap_or("");
            match wardrobe::fetch_plaza_asset_bytes_sync(url) {
                Ok(bytes) => IpcReply::Binary(bytes),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_open_plaza_url" => {
            let cat = args.get("cat").and_then(|v| v.as_str()).map(str::trim);
            let url = match cat {
                Some("coop") => "https://kurocat.org/skills/?cat=coop",
                Some("companion") => "https://kurocat.org/skills/?cat=companion",
                Some("productivity") => "https://kurocat.org/skills/?cat=productivity",
                Some("guide") => "https://kurocat.org/skills/?tab=guide",
                _ => "https://kurocat.org/skills/",
            };
            updater::open_url_in_browser(url);
            json_ok(Value::Null)
        }
        "skills_open_source_url" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let Some(meta) = skills::get_installed_skill(id) else {
                return IpcReply::Error("技能未安装".to_string());
            };
            let url = meta.source_url.trim();
            if !(url.starts_with("https://github.com/qianyiai/KuroCat")
                || url.starts_with("https://cnb.cool/kurocat/"))
            {
                return IpcReply::Error("仅允许打开官方开源技能仓库源码链接".to_string());
            }
            updater::open_url_in_browser(url);
            json_ok(Value::Null)
        }
        "skills_open_window" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match open_skill_host_window_kylin(app, id) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_load_dev_dir" => {
            let dir = args.get("dir").and_then(|v| v.as_str()).unwrap_or("");
            match skills::load_dev_skill_from_dir(dir) {
                Ok(meta) => {
                    let _ = app.emit("kuro-skills-updated", skills::list_installed_skills());
                    json_ok(meta)
                }
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_reload_dev_package" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match skills::reload_dev_skill_package(id) {
                Ok(pkg) => json_ok(pkg),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skills_remove_dev" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let list = skills::remove_dev_skill(id);
            let _ = app.emit("kuro-skills-updated", &list);
            json_ok(list)
        }
        "skills_close_window" => {
            let target = match args.get("label").and_then(|v| v.as_str()) {
                None => "skill-host",
                Some("skill-host") => "skill-host",
                Some("skill-host-peer") => "skill-host-peer",
                Some(_) => return json_ok(Value::Null),
            };
            if let Some(win) = app.get_webview_window(target) {
                let _ = win.destroy();
            }
            if let Ok(mut modes) = kylin_skill_host_modes().lock() {
                modes.remove(target);
            }
            if target == "skill-host" {
                let _ = app.emit("kuro-skill-host-closed", target);
            }
            json_ok(Value::Null)
        }
        "skills_open_coop_dual_window" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if let Err(e) = open_skill_host_window_kylin_with_opts(app, id, "skill-host", Some("host")) {
                return IpcReply::Error(e);
            }
            match open_skill_host_window_kylin_with_opts(app, id, "skill-host-peer", Some("guest")) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skill_stage_get_screen_state" => json_ok(get_teaser_wand_screen_state_kylin(app)),
        "skill_stage_move_window" => {
            if let (Some(x), Some(y)) = (
                args.get("x").and_then(|v| v.as_f64()).map(|v| v.round() as i32),
                args.get("y").and_then(|v| v.as_f64()).map(|v| v.round() as i32),
            ) {
                set_teaser_wand_window_pos_kylin(app, x, y);
            }
            json_ok(Value::Null)
        }
        "skill_stage_set_overlay_bounds" => {
            let Some(win) = app.get_webview_window("skill-host") else {
                return IpcReply::Error("skill-host 窗口未打开".to_string());
            };
            let sf = win.scale_factor().unwrap_or(1.0).max(0.5);
            let x_log = args.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let y_log = args.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let w_log = args
                .get("width")
                .and_then(|v| v.as_f64())
                .unwrap_or(520.0)
                .clamp(200.0, 1280.0);
            let h_log = args
                .get("height")
                .and_then(|v| v.as_f64())
                .unwrap_or(420.0)
                .clamp(140.0, 900.0);
            let req_px = (x_log * sf).round() as i32;
            let req_py = (y_log * sf).round() as i32;
            let req_pw = (w_log * sf).round() as i32;
            let req_ph = (h_log * sf).round() as i32;
            let (wx, wy, ww, wh) = monitor_work_area_for_point_kylin(
                &win,
                req_px + req_pw / 2,
                req_py + req_ph / 2,
                sf,
            );
            let max_x = (wx + ww - req_pw).max(wx);
            let max_y = (wy + wh - req_ph).max(wy);
            let clamped_px = req_px.clamp(wx, max_x);
            let clamped_py = req_py.clamp(wy, max_y);
            let _ = win.set_logical_size(LogicalSize::new(w_log, h_log));
            let _ = win.set_position(PhysicalPosition::new(clamped_px, clamped_py));
            let _ = win.set_always_on_top(true);
            json_ok(Value::Null)
        }
        "skill_stage_set_click_through" => {
            let Some(_win) = app.get_webview_window("skill-host") else {
                return IpcReply::Error("skill-host 窗口未打开".to_string());
            };
            let ignore = args.get("ignore").and_then(|v| v.as_bool()).unwrap_or(false);
            let shape = if ignore {
                crate::linux_webview::LinuxInputRegionShape::Empty
            } else {
                crate::linux_webview::LinuxInputRegionShape::FullWindow
            };
            state.win_mgr.apply_input_region("skill-host", &shape);
            json_ok(Value::Null)
        }
        "skill_overlay_set_prop" | "skill_overlay_clear_prop" => json_ok(Value::Null),
        "activity_get_day" => {
            let date = args.get("date").and_then(|v| v.as_str());
            json_ok(activity_stats::get_day_snapshot(date))
        }
        "activity_get_live_state" => json_ok(activity_stats::get_live_activity_state()),
        "activity_get_history" => {
            let limit = args.get("limit").and_then(|v| v.as_u64()).unwrap_or(90) as usize;
            json_ok(activity_stats::get_recent_history(limit))
        }
        "activity_clock_out" => match activity_stats::clock_out_today() {
            Ok(snap) => {
                if app.get_webview_window("skill-host").is_some() {
                    let _ = app.emit_to("skill-host", "kuro-activity-tick", &snap);
                }
                json_ok(snap)
            }
            Err(e) => IpcReply::Error(e),
        },
        "activity_clear_clock_out" => match activity_stats::clear_clock_out_today() {
            Ok(snap) => {
                if app.get_webview_window("skill-host").is_some() {
                    let _ = app.emit_to("skill-host", "kuro-activity-tick", &snap);
                }
                json_ok(snap)
            }
            Err(e) => IpcReply::Error(e),
        },
        "activity_get_workday_config" => json_ok(activity_stats::get_workday_config()),
        "activity_set_workday_config" => {
            let parsed = args
                .get("config")
                .cloned()
                .and_then(|v| serde_json::from_value::<activity_stats::WorkdayConfig>(v).ok());
            match parsed {
                Some(cfg) => match activity_stats::set_workday_config(cfg) {
                    Ok(saved) => json_ok(saved),
                    Err(e) => IpcReply::Error(e),
                },
                None => IpcReply::Error("无效的下班提醒配置".to_string()),
            }
        }
        "companion_get_snapshot" => {
            let cat_id = args
                .get("catId")
                .or_else(|| args.get("cat_id"))
                .and_then(|v| v.as_str())
                .map(str::to_string)
                .unwrap_or_else(|| state.settings.lock().unwrap().cat_breed.clone());
            json_ok(companion_memory::get_snapshot(&cat_id))
        }
        "companion_record_interaction" => {
            let cat_id = args
                .get("catId")
                .or_else(|| args.get("cat_id"))
                .and_then(|v| v.as_str())
                .map(str::to_string)
                .unwrap_or_else(|| state.settings.lock().unwrap().cat_breed.clone());
            let kind = args.get("kind").and_then(|v| v.as_str()).unwrap_or("");
            let detail = args.get("detail").and_then(|v| v.as_str());
            json_ok(companion_memory::record_interaction(&cat_id, kind, detail))
        }
        "companion_record_trigger" => {
            let cat_id = args
                .get("catId")
                .or_else(|| args.get("cat_id"))
                .and_then(|v| v.as_str())
                .map(str::to_string)
                .unwrap_or_else(|| state.settings.lock().unwrap().cat_breed.clone());
            let scene_id = args
                .get("sceneId")
                .or_else(|| args.get("scene_id"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let counts_as_bubble = args
                .get("countsAsBubble")
                .or_else(|| args.get("counts_as_bubble"))
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let late_night_hour = args
                .get("lateNightHour")
                .or_else(|| args.get("late_night_hour"))
                .and_then(|v| v.as_u64())
                .map(|v| v.min(23) as u8);
            let milestone_note = args
                .get("milestoneNote")
                .or_else(|| args.get("milestone_note"))
                .and_then(|v| v.as_str());
            json_ok(companion_memory::record_scene_trigger(
                &cat_id,
                scene_id,
                counts_as_bubble,
                late_night_hour,
                milestone_note,
            ))
        }
        "companion_claim_gift" => {
            let cat_id = args
                .get("catId")
                .or_else(|| args.get("cat_id"))
                .and_then(|v| v.as_str())
                .map(str::to_string)
                .unwrap_or_else(|| state.settings.lock().unwrap().cat_breed.clone());
            let gift_id = args
                .get("giftId")
                .or_else(|| args.get("gift_id"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let kind = args.get("kind").and_then(|v| v.as_str()).unwrap_or("");
            let note = args.get("note").and_then(|v| v.as_str()).unwrap_or("");
            json_ok(companion_memory::claim_gift(&cat_id, gift_id, kind, note))
        }
        "trigger_worry_toss_from_menu" => {
            close_context_menu(app);
            set_pet_visible(app, true);
            let _ = app.emit("kuro-companion-worry-toss", ());
            json_ok(Value::Null)
        }
        "skill_save_png" => {
            let data_url = args
                .get("dataUrl")
                .or_else(|| args.get("data_url"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let filename = args
                .get("filename")
                .and_then(|v| v.as_str())
                .unwrap_or("KuroCat-Report.png");
            match skills_image::save_png_data_url(data_url, filename) {
                Ok(path) => json_ok(path),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skill_copy_png" => {
            let data_url = args
                .get("dataUrl")
                .or_else(|| args.get("data_url"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            match skills_image::copy_png_data_url(data_url) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "skill_request_cat_snapshot" => {
            let req_id = KYLIN_SNAPSHOT_REQ_SEQ.fetch_add(1, Ordering::Relaxed);
            let pose = args
                .get("pose")
                .and_then(|v| v.as_str())
                .unwrap_or("exhausted")
                .to_string();
            let width = args.get("width").and_then(|v| v.as_u64()).unwrap_or(960).clamp(320, 1440) as u32;
            let height = args.get("height").and_then(|v| v.as_u64()).unwrap_or(640).clamp(240, 1080) as u32;
            let (tx, rx) = std::sync::mpsc::channel::<KylinCatSnapshotReply>();
            if let Ok(mut map) = kylin_snapshot_waiters().lock() {
                map.insert(req_id, tx);
            }
            let ev = serde_json::json!({
                "reqId": req_id,
                "pose": pose,
                "width": width,
                "height": height,
            });
            if let Err(e) = app.emit_to("main", "kuro-capture-cat-snapshot", ev) {
                if let Ok(mut map) = kylin_snapshot_waiters().lock() {
                    map.remove(&req_id);
                }
                return IpcReply::Error(format!("无法向主窗口请求抓拍: {e}"));
            }
            let res = rx.recv_timeout(Duration::from_secs(4));
            if let Ok(mut map) = kylin_snapshot_waiters().lock() {
                map.remove(&req_id);
            }
            match res {
                Ok(reply) => json_ok(reply),
                Err(_) => IpcReply::Error("抓拍猫咪图像超时".to_string()),
            }
        }
        "skill_deliver_cat_snapshot" => {
            let req_id = args
                .get("reqId")
                .or_else(|| args.get("req_id"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            let data_url = args
                .get("dataUrl")
                .or_else(|| args.get("data_url"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let mode = args.get("mode").and_then(|v| v.as_str()).unwrap_or("2d").to_string();
            let breed = args.get("breed").and_then(|v| v.as_str()).unwrap_or("black").to_string();
            if let Ok(mut map) = kylin_snapshot_waiters().lock() {
                if let Some(tx) = map.remove(&req_id) {
                    let _ = tx.send(KylinCatSnapshotReply { data_url, mode, breed });
                }
            }
            json_ok(Value::Null)
        }
        "close_live_capture_window" => {
            close_live_capture_window(app);
            json_ok(Value::Null)
        }
        "open_tail_picker_from_menu" => {
            close_context_menu(app);
            set_pet_visible(app, true);
            let _ = app.emit("kuro-open-tail-picker", ());
            json_ok(Value::Null)
        }
        "start_treat_feed_from_menu" => {
            let flavor = args
                .get("flavor")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            trigger_treat_feed_internal(app, flavor);
            json_ok(Value::Null)
        }
        "set_treat_active" => {
            let active = args
                .get("active")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            state.treat_active.store(active, Ordering::Relaxed);
            json_ok(Value::Null)
        }
        "set_fishing_active" => {
            let active = args
                .get("active")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            state.fishing_active.store(active, Ordering::Release);
            if active {
                state.teaser_wand_active.store(false, Ordering::Release);
                handover_stage::cancel(app);
            }
            json_ok(Value::Null)
        }
        "set_teaser_wand_active" => {
            let active = args
                .get("active")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            state.teaser_wand_active.store(active, Ordering::Release);
            if active {
                state.fishing_active.store(false, Ordering::Release);
                handover_stage::cancel(app);
            } else {
                let updated = {
                    let mut guard = state.teaser_wand_snapshot.lock().unwrap();
                    if let Some(obj) = guard.as_mut().and_then(|v| v.as_object_mut()) {
                        obj.insert("active".to_string(), Value::Bool(false));
                        Some(Value::Object(obj.clone()))
                    } else {
                        None
                    }
                };
                if let Some(snap) = updated {
                    let _ = app.emit("kuro-teaser-wand-state", snap);
                }
            }
            json_ok(Value::Null)
        }
        "sync_teaser_wand_state" => {
            let snapshot = args.get("snapshot").cloned().unwrap_or(Value::Null);
            *state.teaser_wand_snapshot.lock().unwrap() = Some(snapshot.clone());
            let _ = app.emit("kuro-teaser-wand-state", snapshot.clone());
            json_ok(snapshot)
        }
        "get_teaser_wand_state" => {
            let snap = state.teaser_wand_snapshot.lock().unwrap().clone();
            json_ok(snap)
        }
        "teaser_wand_command_from_menu" => {
            let cmd_val = args.get("cmd").cloned().unwrap_or(Value::Null);
            let _ = app.emit("kuro-teaser-wand-cmd", cmd_val);
            json_ok(Value::Null)
        }
        "get_teaser_wand_screen_state" => json_ok(get_teaser_wand_screen_state_kylin(app)),
        "set_teaser_wand_window_pos" => {
            if let (Some(x), Some(y)) = (
                args.get("x").and_then(|v| v.as_f64()).map(|v| v.round() as i32),
                args.get("y").and_then(|v| v.as_f64()).map(|v| v.round() as i32),
            ) {
                set_teaser_wand_window_pos_kylin(app, x, y);
            }
            json_ok(Value::Null)
        }
        "set_main_keyboard_capture" => {
            let active = args
                .get("active")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            state.rhythm_capture_active.store(active, Ordering::Release);
            sync_main_window_focus_kylin(app, active);
            json_ok(Value::Null)
        }
        "set_skill_dock_active" => {
            let active = args.get("active").and_then(|v| v.as_bool()).unwrap_or(false);
            state.skill_dock_active.store(active, Ordering::Relaxed);
            if !active {
                state.skill_dock_dragging.store(false, Ordering::Relaxed);
                if let Ok(mut guard) = state.skill_dock_hit_rect.lock() {
                    *guard = None;
                }
            }
            json_ok(Value::Null)
        }
        "set_skill_dock_hit_rect" => {
            let parsed = args
                .get("rect")
                .cloned()
                .and_then(|v| serde_json::from_value::<Option<[f64; 4]>>(v).ok())
                .flatten()
                .filter(|r| r.iter().all(|v| v.is_finite()) && r[2] > r[0] && r[3] > r[1]);
            if let Ok(mut guard) = state.skill_dock_hit_rect.lock() {
                *guard = parsed;
            }
            json_ok(Value::Null)
        }
        "set_skill_dock_dragging" => {
            let dragging = args
                .get("dragging")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            state.skill_dock_dragging.store(dragging, Ordering::Relaxed);
            json_ok(Value::Null)
        }
        "set_night_lamp_hit_rect" => {
            let parsed = args
                .get("rect")
                .cloned()
                .and_then(|v| serde_json::from_value::<Option<[f64; 4]>>(v).ok())
                .flatten()
                .filter(|r| r.iter().all(|v| v.is_finite()) && r[2] > r[0] && r[3] > r[1]);
            if let Ok(mut guard) = state.night_lamp_hit_rect.lock() {
                *guard = parsed;
            }
            json_ok(Value::Null)
        }
        "set_companion_gift_hit_rect" => {
            let parsed = args
                .get("rect")
                .cloned()
                .and_then(|v| serde_json::from_value::<Option<[f64; 4]>>(v).ok())
                .flatten()
                .filter(|r| r.iter().all(|v| v.is_finite()) && r[2] > r[0] && r[3] > r[1]);
            if let Ok(mut guard) = state.companion_gift_hit_rect.lock() {
                *guard = parsed;
            }
            json_ok(Value::Null)
        }
        "set_ask_bubble_hit_rect" => {
            let parsed = args
                .get("rect")
                .cloned()
                .and_then(|v| serde_json::from_value::<Option<[f64; 4]>>(v).ok())
                .flatten()
                .filter(|r| r.iter().all(|v| v.is_finite()) && r[2] > r[0] && r[3] > r[1]);
            if let Ok(mut guard) = state.ask_bubble_hit_rect.lock() {
                *guard = parsed;
            }
            json_ok(Value::Null)
        }
        "answer_ask" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            let index = args.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
            json_ok(json!(mcp::resolve_ask(id, index)))
        }
        "set_visit_hit_rects" => {
            let raw_rects: Vec<[f64; 4]> = args
                .get("rects")
                .cloned()
                .and_then(|v| serde_json::from_value(v).ok())
                .unwrap_or_default();
            let clean = sanitize_normalized_hit_rects(raw_rects, VISIT_HIT_MAX_RECTS);
            if let Ok(mut guard) = state.visit_hit_rects.lock() {
                *guard = clean;
            }
            json_ok(Value::Null)
        }
        "set_interactive_hit_rects" => {
            let owner = args
                .get("owner")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            if let Some(clean_owner) = sanitize_interactive_hit_owner(owner) {
                let raw_rects: Vec<[f64; 4]> = args
                    .get("rects")
                    .cloned()
                    .and_then(|v| serde_json::from_value(v).ok())
                    .unwrap_or_default();
                let clean_rects =
                    sanitize_normalized_hit_rects(raw_rects, INTERACTIVE_HIT_MAX_RECTS_PER_OWNER);
                if let Ok(mut guard) = state.interactive_hit_rects.lock() {
                    apply_interactive_hit_rects_update(&mut guard, clean_owner, clean_rects);
                }
            }
            json_ok(Value::Null)
        }
        "set_visit_chat_focus" => {
            let focused = args
                .get("focused")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            state.visit_chat_focus_active.store(focused, Ordering::Release);
            sync_main_window_focus_kylin(app, focused);
            json_ok(Value::Null)
        }
        // Kylin/UOS/LoongArch64 renders visiting guest cats inline inside `main` (signaled via
        // `window.__KURO_KYLIN_SHELL__ = true` & `is_kylin_shell`), so separate guest/co-op window
        // IPCs cleanly succeed as safe no-ops without spawning a second transparent GTK window.
        "open_visit_guest_window"
        | "close_visit_guest_window"
        | "set_visit_guest_dock_mode"
        | "start_visit_guest_drag"
        | "visit_guest_finish_drag"
        | "set_visit_guest_chat_focus"
        | "enforce_visit_guest_stack_z_order"
        | "set_visit_main_priority_on_top"
        | "sync_visit_guest_dock"
        | "open_visit_coop_window"
        | "close_visit_coop_window" => json_ok(Value::Null),
        "get_visit_guest_near_main" => json_ok(json!(false)),
        "open_piano_menu" => match open_piano_menu_kylin(app) {
            Ok(v) => json_ok(json!(v)),
            Err(e) => IpcReply::Error(e),
        },
        "close_piano_menu" => {
            close_piano_menu_kylin(app);
            let _ = app.emit("kuro-piano-panel-closed", ());
            json_ok(Value::Null)
        }
        "reposition_piano_menu" => {
            reposition_piano_menu_if_open(app);
            json_ok(Value::Null)
        }
        "release_piano_menu_focus" => json_ok(Value::Null),
        "piano_history_list" => json_ok(piano_history::list_records()),
        "piano_history_add" => {
            let Some(rec_val) = args.get("record") else {
                return IpcReply::Error("Missing record payload".to_string());
            };
            match serde_json::from_value::<piano_history::PianoHistoryRecord>(rec_val.clone()) {
                Ok(rec) => match piano_history::add_record(rec) {
                    Ok(res) => {
                        let _ = app.emit(piano_history::HISTORY_CHANGED_EVENT, res.total);
                        json_ok(res)
                    }
                    Err(e) => IpcReply::Error(e),
                },
                Err(e) => IpcReply::Error(format!("Invalid record payload: {e}")),
            }
        }
        "piano_history_delete" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match piano_history::delete_record(id) {
                Ok(total) => {
                    let _ = app.emit(piano_history::HISTORY_CHANGED_EVENT, total);
                    json_ok(total)
                }
                Err(e) => IpcReply::Error(e),
            }
        }
        "piano_history_clear" => match piano_history::clear_records() {
            Ok(()) => {
                let _ = app.emit(piano_history::HISTORY_CHANGED_EVENT, 0usize);
                json_ok(Value::Null)
            }
            Err(e) => IpcReply::Error(e),
        },
        "piano_list_scores" => json_ok(piano_scores::load_piano_score_store()),
        "piano_delete_score" => {
            let id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match piano_scores::delete_piano_score(id) {
                Ok(store) => {
                    let _ = app.emit("kuro-piano-scores-updated", &store);
                    json_ok(store)
                }
                Err(e) => IpcReply::Error(e),
            }
        }
        "open_aquarium_window" => match open_aquarium_window_kylin(app) {
            Ok(info) => json_ok(info),
            Err(e) => IpcReply::Error(e),
        },
        "close_aquarium_window" => {
            close_aquarium_window_kylin(app);
            json_ok(Value::Null)
        }
        "aquarium_sync_dock" => json_ok(sync_aquarium_if_docked(app, None)),
        "aquarium_snap_to_pet" => json_ok(aquarium_snap_to_pet_kylin(app)),
        "start_aquarium_drag" => {
            state.aquarium_docked.store(false, Ordering::Release);
            match app.get_webview_window(AQUARIUM_WINDOW_LABEL) {
                Some(win) => match win.start_dragging() {
                    Ok(()) => json_ok(Value::Null),
                    Err(e) => IpcReply::Error(e.to_string()),
                },
                None => IpcReply::Error("aquarium window not open".to_string()),
            }
        }
        "aquarium_finish_drag" => json_ok(aquarium_finish_drag_kylin(app)),
        "aquarium_get_dock_info" => json_ok(aquarium_get_dock_info_kylin(app)),
        "aquarium_get_rect" => json_ok(aquarium_get_rect_kylin(app)),
        "aquarium_resize_proportional" => {
            let user_scale = args
                .get("userScale")
                .or_else(|| args.get("user_scale"))
                .and_then(|v| v.as_f64())
                .unwrap_or(1.0);
            let free_x = args
                .get("freeX")
                .or_else(|| args.get("free_x"))
                .and_then(|v| v.as_i64())
                .map(|v| v as i32);
            let free_y = args
                .get("freeY")
                .or_else(|| args.get("free_y"))
                .and_then(|v| v.as_i64())
                .map(|v| v as i32);
            json_ok(aquarium_resize_proportional_kylin(app, user_scale, free_x, free_y))
        }
        "aquarium_get_state" => {
            let mut guard = state.aquarium_snapshot.lock().unwrap();
            if guard.is_none() {
                *guard = load_aquarium_state_kylin();
            }
            let docked = state.aquarium_docked.load(Ordering::Acquire);
            let side = if state.aquarium_open.load(Ordering::Acquire) {
                state.aquarium_dock_side.lock().ok().map(|s| s.clone())
            } else {
                None
            };
            if let Some(ref mut snap) = *guard {
                patch_snapshot_dock_fields(snap, docked, side.as_deref());
            }
            json_ok(guard.clone())
        }
        "aquarium_sync_state" => {
            let mut snapshot = args.get("snapshot").cloned().unwrap_or(Value::Null);
            let docked = state.aquarium_docked.load(Ordering::Acquire);
            let side = if state.aquarium_open.load(Ordering::Acquire) {
                state.aquarium_dock_side.lock().ok().map(|s| s.clone())
            } else {
                None
            };
            patch_snapshot_dock_fields(&mut snapshot, docked, side.as_deref());
            let canonical = save_aquarium_state_kylin(&snapshot).unwrap_or(snapshot);
            let next_scale = extract_aquarium_user_scale(&Some(canonical.clone()));
            *state.aquarium_custom_scale.lock().unwrap() = next_scale;
            *state.aquarium_snapshot.lock().unwrap() = Some(canonical.clone());
            let _ = app.emit("kuro-aquarium-state", canonical.clone());
            json_ok(canonical)
        }
        "aquarium_emit_catch" => {
            let payload = args.get("payload").cloned().unwrap_or(Value::Null);
            if let Some(win) = app.get_webview_window(AQUARIUM_WINDOW_LABEL) {
                let _ = win.emit("kuro-aquarium-catch", payload);
            }
            json_ok(Value::Null)
        }
        "aquarium_feed_treat_from_tank" => {
            let clean = match args
                .get("flavor")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_ascii_lowercase()
                .as_str()
            {
                "salmon" => "salmon",
                "lobster" => "lobster",
                _ => "chicken",
            };
            if let Some(main_win) = app.get_webview_window("main") {
                let _ = main_win.emit("kuro-aquarium-feed-treat", clean);
            }
            json_ok(Value::Null)
        }
        "aquarium_exchange_treat_delta" => {
            let deltas = args.get("deltas").cloned().unwrap_or(Value::Null);
            if let Some(main_win) = app.get_webview_window("main") {
                let _ = main_win.emit("kuro-aquarium-treat-delta", deltas);
            }
            json_ok(Value::Null)
        }
        "sync_fishing_state" => {
            let snapshot = args.get("snapshot").cloned().unwrap_or(Value::Null);
            let canonical = crate::progress::save_fishing_state(&snapshot).unwrap_or(snapshot);
            *state.fishing_snapshot.lock().unwrap() = Some(canonical.clone());
            let _ = app.emit("kuro-fishing-state", canonical.clone());
            IpcReply::Json(serde_json::to_string(&canonical).unwrap_or_else(|_| "null".into()))
        }
        "get_fishing_state" => {
            let mut guard = state.fishing_snapshot.lock().unwrap();
            if guard.is_none() {
                *guard = crate::progress::load_fishing_state();
            }
            let snap = guard.clone();
            IpcReply::Json(serde_json::to_string(&snap).unwrap_or_else(|_| "null".into()))
        }
        "sync_knitting_state" => {
            let snapshot = args.get("snapshot").cloned().unwrap_or(Value::Null);
            let canonical = crate::progress::save_knitting_state(&snapshot).unwrap_or(snapshot);
            *state.knitting_snapshot.lock().unwrap() = Some(canonical.clone());
            let _ = app.emit("kuro-knitting-state", canonical.clone());
            IpcReply::Json(serde_json::to_string(&canonical).unwrap_or_else(|_| "null".into()))
        }
        "get_knitting_state" => {
            let mut guard = state.knitting_snapshot.lock().unwrap();
            if guard.is_none() {
                *guard = crate::progress::load_knitting_state();
            }
            let snap = guard.clone();
            IpcReply::Json(serde_json::to_string(&snap).unwrap_or_else(|_| "null".into()))
        }
        "fishing_command_from_menu" => {
            let cmd_val = args.get("cmd").cloned().unwrap_or(Value::Null);
            let action = cmd_val.get("action").and_then(|v| v.as_str());
            if matches!(
                action,
                Some("start" | "feed-treat" | "summon-test" | "cafe-start" | "piano-start")
            ) {
                close_context_menu(app);
                if !state.paused_guard.load(Ordering::Relaxed) {
                    set_pet_visible(app, true);
                }
                handover_stage::cancel(app);
            }
            let _ = app.emit("kuro-fishing-cmd", cmd_val);
            json_ok(Value::Null)
        }
        "record_treat_fed" => {
            let flavor = args
                .get("flavor")
                .and_then(|v| v.as_str())
                .map(config::normalize_treat_flavor);
            let updated = {
                let mut s = state.settings.lock().unwrap();
                s.treat_fed_count = s.treat_fed_count.saturating_add(1);
                if let Some(fl) = flavor {
                    s.treat_flavor = fl;
                }
                save_settings(&s);
                s.clone()
            };
            let _ = app.emit("kuro-settings", updated.clone());
            IpcReply::Json(serde_json::to_string(&updated).unwrap_or_else(|_| "{}".into()))
        }
        "preview_scale" => {
            if let Some(scale) = args.get("scale").and_then(|v| v.as_f64()) {
                let clamped = scale.clamp(0.20, 2.00);
                let _ = app.emit("kuro-scale-preview", clamped);
                let _ = sync_aquarium_if_docked(app, Some(clamped));
            }
            json_ok(Value::Null)
        }
        "preview_opacity" => {
            if let Some(op) = args.get("opacity").and_then(|v| v.as_f64()) {
                let clamped = config::normalize_opacity(op);
                let _ = app.emit("kuro-opacity-preview", clamped);
            }
            json_ok(Value::Null)
        }
        "preview_sound_volume" => {
            let vol = args
                .get("volume")
                .and_then(|v| v.as_f64())
                .map(config::normalize_sound_volume)
                .unwrap_or(1.0);
            let muted = args.get("muted").and_then(|v| v.as_bool()).unwrap_or(false);
            let _ = app.emit(
                "kuro-volume-preview",
                json!({ "volume": vol, "muted": muted }),
            );
            json_ok(Value::Null)
        }
        "broadcast_pet_interaction" => {
            let payload = args.get("payload").cloned().unwrap_or(Value::Null);
            let exclude_main = args
                .get("excludeMain")
                .or_else(|| args.get("exclude_main"))
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            obs::broadcast_pet_interaction(&payload);
            if exclude_main {
                if let Some(live) = app.get_webview_window("live") {
                    let _ = live.emit("kuro-pet-interaction", &payload);
                }
            } else {
                let _ = app.emit("kuro-pet-interaction", &payload);
            }
            json_ok(Value::Null)
        }
        "trigger_pet_emotion" => {
            let emotion = args
                .get("emotion")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_ascii_lowercase();
            let clean = match emotion.as_str() {
                "happy" | "pet" => "happy",
                "angry" | "cross" => "angry",
                "boop" | "sneeze" => "boop",
                "chin" | "heart" | "hearts" => "chin",
                "dizzy" => "dizzy",
                "sleep" | "nap" => "sleep",
                "curious" => "curious",
                "wake" | "reset" => "wake",
                _ => return json_ok(Value::Null),
            };
            let payload = json!({
                "kind": "emotion",
                "emotion": clean,
                "source": "menu",
            });
            obs::broadcast_pet_interaction(&payload);
            let _ = app.emit("kuro-pet-interaction", payload);
            json_ok(Value::Null)
        }
        "set_menu_open" => {
            let open = args.get("open").and_then(|v| v.as_bool()).unwrap_or(false);
            state.menu_open.store(open, Ordering::Relaxed);
            json_ok(Value::Null)
        }
        "set_tail_picker_bounds" => {
            let bounds = args
                .get("bounds")
                .cloned()
                .and_then(|v| serde_json::from_value::<Option<TailPickerBounds>>(v).ok())
                .flatten();
            *state.tail_picker_bounds.lock().unwrap() = bounds;
            json_ok(Value::Null)
        }
        "save_tail_picker_selection" => {
            let key_ids: Vec<String> = args
                .get("keyIds")
                .or_else(|| args.get("key_ids"))
                .and_then(|v| serde_json::from_value(v.clone()).ok())
                .unwrap_or_default();
            let mut updated = {
                let s = state.settings.lock().unwrap();
                s.clone()
            };
            updated.tail_key_mode = "custom".to_string();
            updated.tail_key_ids = normalize_tail_key_ids(&key_ids);
            if let Err(error) = try_save_settings(&updated) {
                return IpcReply::Error(format!("保存自定义尾巴按键失败: {error}"));
            }
            {
                let mut s = state.settings.lock().unwrap();
                s.tail_key_mode = updated.tail_key_mode.clone();
                s.tail_key_ids = updated.tail_key_ids.clone();
                updated = s.clone();
            }
            tray::sync_tray_from_app(app);
            let _ = app.emit("kuro-settings", updated.clone());
            IpcReply::Json(serde_json::to_string(&updated).unwrap_or_else(|_| "{}".into()))
        }
        "set_dragging" => {
            let dragging = args
                .get("dragging")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            if dragging {
                handover_stage::cancel(app);
                close_context_menu(app);
                close_wardrobe_window(app);
            }
            state.dragging.store(dragging, Ordering::Release);
            json_ok(Value::Null)
        }
        "set_peek_edge" => {
            handover_stage::cancel(app);
            let raw = args.get("edge").and_then(|v| v.as_str()).unwrap_or("none");
            let clean = match raw {
                "left" => "left",
                "right" => "right",
                _ => "none",
            };
            if let Ok(mut g) = state.peek_preview_edge.lock() {
                *g = "none".to_string();
            }
            if let Ok(mut g) = state.peek_edge.lock() {
                *g = clean.to_string();
            }
            let _ = app.emit("kuro-peek-preview", "none");
            let _ = app.emit("kuro-peek-edge", clean);
            json_ok(Value::Null)
        }
        "start_pet_drag" => json_ok(json!(run_linux_x11_native_drag(app))),
        "wait_linux_drag_end" => json_ok(json!(wait_linux_drag_end(app))),
        "sync_peek_edge_after_drag" => json_ok(json!(finalize_peek_edge_for_app(app))),
        "save_window_pos" => {
            save_window_pos(app);
            json_ok(Value::Null)
        }
        "reset_position" => {
            reset_window_position(app);
            json_ok(Value::Null)
        }
        "create_desktop_shortcut" => match config::create_desktop_shortcut() {
            Ok(msg) => json_ok(json!(msg)),
            Err(e) => IpcReply::Error(e),
        },
        "set_update_banner_open" => {
            let open = args.get("open").and_then(|v| v.as_bool()).unwrap_or(false);
            let h = if open {
                args.get("heightLog")
                    .or_else(|| args.get("height_log"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(54.0)
                    .round()
                    .clamp(54.0, 240.0) as u32
            } else {
                54
            };
            state.update_banner_open.store(open, Ordering::Relaxed);
            state.update_banner_height_log.store(h, Ordering::Relaxed);
            json_ok(Value::Null)
        }
        "set_headroom_banner_open" => {
            let open = args.get("open").and_then(|v| v.as_bool()).unwrap_or(false);
            state.headroom_banner_open.store(open, Ordering::Relaxed);
            json_ok(Value::Null)
        }
        "get_cached_update_info" => {
            let info = updater::get_cached_update_info();
            IpcReply::Json(serde_json::to_string(&info).unwrap_or_else(|_| "null".into()))
        }
        "sync_client_uid" => {
            let uid = args.get("uid").and_then(|v| v.as_str());
            json_ok(json!(updater::sync_client_uid(uid)))
        }
        "check_for_update" => match updater::check_latest_update() {
            Ok(info) => IpcReply::Json(serde_json::to_string(&info).unwrap_or_else(|_| "{}".into())),
            Err(e) => IpcReply::Error(e),
        },
        "install_update" => {
            let raw = args.get("info").cloned().unwrap_or(Value::Null);
            match serde_json::from_value::<updater::UpdateInfo>(raw) {
                Ok(info) => match updater::perform_update_install(app, info) {
                    Ok(()) => json_ok(Value::Null),
                    Err(e) => IpcReply::Error(e),
                },
                Err(e) => IpcReply::Error(format!("Invalid UpdateInfo: {}", e)),
            }
        }
        "open_release_page" => {
            let safe = resolve_safe_release_url(args.get("url").and_then(|v| v.as_str()));
            updater::open_url_in_browser(safe);
            json_ok(Value::Null)
        }
        "begin_handover_stage" => {
            let stage_id = args
                .get("stageId")
                .or_else(|| args.get("stage_id"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            match tauri::async_runtime::block_on(handover_stage::begin_handover_stage(
                app.clone(),
                stage_id,
            )) {
                Ok(b) => IpcReply::Json(serde_json::to_string(&b).unwrap_or_else(|_| "{}".into())),
                Err(e) => IpcReply::Error(e),
            }
        }
        "end_handover_stage" => {
            let stage_id = args
                .get("stageId")
                .or_else(|| args.get("stage_id"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            match tauri::async_runtime::block_on(handover_stage::end_handover_stage(
                app.clone(),
                stage_id,
            )) {
                Ok(()) => json_ok(Value::Null),
                Err(e) => IpcReply::Error(e),
            }
        }
        "set_agent_bubble_headroom" => {
            let requested_log = args
                .get("requestedLog")
                .or_else(|| args.get("requested_log"))
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            let requested_horiz_log = args
                .get("requestedHorizLog")
                .or_else(|| args.get("requested_horiz_log"))
                .and_then(|v| v.as_f64());
            let expected_epoch = args
                .get("expectedEpoch")
                .or_else(|| args.get("expected_epoch"))
                .and_then(|v| v.as_u64());
            match tauri::async_runtime::block_on(bubble_headroom::set_agent_bubble_headroom(
                app.clone(),
                requested_log,
                requested_horiz_log,
                expected_epoch,
            )) {
                Ok(insets) => {
                    let _ = sync_aquarium_if_docked(app, None);
                    IpcReply::Json(serde_json::to_string(&insets).unwrap_or_else(|_| "{}".into()))
                }
                Err(e) => IpcReply::Error(e),
            }
        }
        "quit_app" => {
            quit_app(app);
            json_ok(Value::Null)
        }
        _ => {
            eprintln!("[kurocat-kylin] unhandled IPC command: {}", cmd);
            IpcReply::Error(format!("unhandled IPC command: {}", cmd))
        }
    }
}

pub fn handle_window_event(app: &AppHandle, label: &str, kind: i32) -> bool {
    match (label, kind) {
        ("menu" | "wardrobe", gtk_shell::WIN_EVENT_FOCUS_IN) => {
            app.state::<AppState>()
                .wardrobe_keep_open
                .store(false, Ordering::Release);
            false
        }
        ("menu", gtk_shell::WIN_EVENT_FOCUS_OUT) => {
            let state = app.state::<AppState>();
            let elapsed = state.menu_opened_at.lock().unwrap().elapsed();
            if state.menu_open.load(Ordering::Acquire)
                && !state.wardrobe_keep_open.load(Ordering::Acquire)
                && elapsed >= Duration::from_millis(360)
            {
                close_context_menu(app);
            }
            false
        }
        ("menu", gtk_shell::WIN_EVENT_CLOSE_REQUESTED) => {
            close_context_menu(app);
            true
        }
        ("wardrobe", gtk_shell::WIN_EVENT_FOCUS_OUT) => {
            let state = app.state::<AppState>();
            let elapsed = state.wardrobe_opened_at.lock().unwrap().elapsed();
            if state.wardrobe_open.load(Ordering::Acquire)
                && !state.wardrobe_keep_open.load(Ordering::Acquire)
                && elapsed >= Duration::from_millis(360)
            {
                close_wardrobe_window(app);
            }
            false
        }
        ("wardrobe", gtk_shell::WIN_EVENT_CLOSE_REQUESTED) => {
            close_wardrobe_window(app);
            true
        }
        ("live", gtk_shell::WIN_EVENT_CLOSE_REQUESTED) => {
            close_live_capture_window(app);
            true
        }
        ("piano-menu", gtk_shell::WIN_EVENT_CLOSE_REQUESTED) => {
            close_piano_menu_kylin(app);
            let _ = app.emit("kuro-piano-panel-closed", ());
            true
        }
        ("aquarium", gtk_shell::WIN_EVENT_CLOSE_REQUESTED) => {
            close_aquarium_window_kylin(app);
            true
        }
        ("skill-host" | "skill-host-peer", gtk_shell::WIN_EVENT_CLOSE_REQUESTED) => {
            if let Some(win) = app.get_webview_window(label) {
                let _ = win.destroy();
            }
            if let Ok(mut modes) = kylin_skill_host_modes().lock() {
                modes.remove(label);
            }
            if label == "skill-host" {
                let _ = app.emit("kuro-skill-host-closed", label);
            }
            true
        }
        ("main", gtk_shell::WIN_EVENT_CLOSE_REQUESTED) => {
            quit_app(app);
            true
        }
        ("main", gtk_shell::WIN_EVENT_DISPLAY_SLEEP) => {
            let state = app.state::<AppState>();
            state.display_sleeping.store(true, Ordering::Release);
            let _ = app.emit_to("main", "kuro-display-sleep", true);
            let _ = std::thread::Builder::new()
                .name("kuro-kylin-sleep-trim".to_string())
                .spawn(|| {
                    trim_kylin_memory(true);
                });
            false
        }
        ("main", gtk_shell::WIN_EVENT_DISPLAY_WAKE) => {
            let state = app.state::<AppState>();
            state.display_sleeping.store(false, Ordering::Release);
            let _ = app.emit_to("main", "kuro-display-sleep", false);
            false
        }
        _ => false,
    }
}

pub fn run_kylin_app() -> Result<(), String> {
    let app = AppHandle::new();
    let app_for_win_ev = app.clone();
    let app_for_tray = app.clone();

    gtk_shell::init_gtk(
        move |label, kind| handle_window_event(&app_for_win_ev, label, kind),
        move |item_id| tray::handle_tray_action(&app_for_tray, item_id),
    )?;
    handover_stage::init_main_thread();
    bubble_headroom::init_main_thread();

    let (maj, min, mic) = gtk_shell::webkit_version();
    eprintln!(
        "[kurocat-kylin] GTK3 + WebKitGTK-4.0 initialized (WebKit {}.{}.{})",
        maj, min, mic
    );

    let win_mgr = Arc::new(GtkWindowManager::new());
    app.set_window_driver(win_mgr.clone());
    app.set_asset_lookup(crate::assets::load_dist_asset);
    app.set_main_thread_runner(|task| gtk_shell::dispatch_main_async(task));
    let app_for_exit = app.clone();
    app.set_exit_hook(move |_code| quit_app(&app_for_exit));

    let app_for_ipc = app.clone();
    let bridge = BridgeServer::start(Arc::new(move |label, cmd, args| {
        dispatch_ipc_command(&app_for_ipc, label, cmd, args)
    }))?;
    eprintln!(
        "[kurocat-kylin] local bridge listening on http://127.0.0.1:{}",
        bridge.port()
    );

    let bridge_for_emit = bridge.clone();
    app.set_emit_hook(move |target, event, payload_json| {
        bridge_for_emit.broadcast_event(target, event, payload_json);
    });

    let is_first_run = !config::config_path().exists();
    updater::init_first_run_flag(is_first_run);
    activity_stats::init_from_disk();
    companion_memory::init_from_disk();
    skills::sync_activity_tracking_flag();
    let mut initial_settings = load_settings();
    let mut initial_wardrobe = wardrobe::load_wardrobe_state();
    let dropin_updated_settings =
        wardrobe::ingest_dropin_packs(&mut initial_wardrobe, &mut initial_settings);
    if is_first_run && initial_settings.autostart {
        if set_windows_autostart(true).is_err() {
            initial_settings.autostart = false;
        }
        save_settings(&initial_settings);
    } else if dropin_updated_settings {
        save_settings(&initial_settings);
    }
    let (_, icon_png) = crate::assets::materialize_tray_icons();
    let icon_path = icon_png.to_string_lossy().into_owned();

    let settings_arc = Arc::new(Mutex::new(initial_settings.clone()));
    let mcp_enabled_arc = Arc::new(AtomicBool::new(initial_settings.mcp_enabled));
    let paused_arc = Arc::new(AtomicBool::new(false));

    app.manage(HandoverStage::default());
    app.manage(BubbleHeadroom::default());
    app.manage(AppState {
        settings: settings_arc.clone(),
        wardrobe: Arc::new(Mutex::new(initial_wardrobe)),
        menu_open: Arc::new(AtomicBool::new(false)),
        wardrobe_open: Arc::new(AtomicBool::new(false)),
        menu_anchor_tray: Arc::new(AtomicBool::new(false)),
        tail_picker_bounds: Arc::new(Mutex::new(None)),
        menu_creating: Arc::new(AtomicBool::new(false)),
        wardrobe_creating: Arc::new(AtomicBool::new(false)),
        wardrobe_keep_open: Arc::new(AtomicBool::new(false)),
        piano_menu_open: Arc::new(AtomicBool::new(false)),
        piano_menu_creating: Arc::new(AtomicBool::new(false)),
        live_creating: Arc::new(AtomicBool::new(false)),
        menu_close_gen: Arc::new(AtomicU64::new(0)),
        wardrobe_close_gen: Arc::new(AtomicU64::new(0)),
        menu_opened_at: Arc::new(Mutex::new(Instant::now())),
        wardrobe_opened_at: Arc::new(Mutex::new(Instant::now() - Duration::from_secs(10))),
        dragging: Arc::new(AtomicBool::new(false)),
        mcp_enabled: mcp_enabled_arc.clone(),
        update_banner_open: Arc::new(AtomicBool::new(false)),
        update_banner_height_log: Arc::new(std::sync::atomic::AtomicU32::new(54)),
        headroom_banner_open: Arc::new(AtomicBool::new(false)),
        treat_active: Arc::new(AtomicBool::new(false)),
        fishing_active: Arc::new(AtomicBool::new(false)),
        rhythm_capture_active: Arc::new(AtomicBool::new(false)),
        visit_chat_focus_active: Arc::new(AtomicBool::new(false)),
        skill_dock_active: Arc::new(AtomicBool::new(false)),
        skill_dock_hit_rect: Arc::new(Mutex::new(None)),
        skill_dock_dragging: Arc::new(AtomicBool::new(false)),
        night_lamp_hit_rect: Arc::new(Mutex::new(None)),
        companion_gift_hit_rect: Arc::new(Mutex::new(None)),
        ask_bubble_hit_rect: Arc::new(Mutex::new(None)),
        visit_hit_rects: Arc::new(Mutex::new(Vec::new())),
        interactive_hit_rects: Arc::new(Mutex::new(HashMap::new())),
        fishing_snapshot: Mutex::new(crate::progress::load_fishing_state()),
        teaser_wand_active: Arc::new(AtomicBool::new(false)),
        teaser_wand_snapshot: Arc::new(Mutex::new(None)),
        knitting_snapshot: Mutex::new(crate::progress::load_knitting_state()),
        aquarium_open: Arc::new(AtomicBool::new(false)),
        aquarium_creating: Arc::new(AtomicBool::new(false)),
        aquarium_docked: Arc::new(AtomicBool::new(true)),
        aquarium_dock_side: Arc::new(Mutex::new("right".to_string())),
        aquarium_free_pos: Arc::new(Mutex::new(None)),
        aquarium_custom_scale: {
            let loaded = load_aquarium_state_kylin();
            Arc::new(Mutex::new(extract_aquarium_user_scale(&loaded)))
        },
        aquarium_snapshot: Mutex::new(load_aquarium_state_kylin()),
        display_sleeping: Arc::new(AtomicBool::new(false)),
        paused_guard: paused_arc.clone(),
        peek_edge: Arc::new(Mutex::new("none".to_string())),
        peek_preview_edge: Arc::new(Mutex::new("none".to_string())),
        bridge: bridge.clone(),
        win_mgr: win_mgr.clone(),
        icon_path: icon_path.clone(),
    });

    // Create the main transparent frameless pet window
    let (lw, lh) = window_dimensions(&initial_settings.keyboard_layout, initial_settings.scale);
    let initial_visible = !should_hide_desktop_pet(&initial_settings);
    win_mgr
        .create_window(WindowCreateOptions {
            label: "main".to_string(),
            title: "KuroCat".to_string(),
            url: bridge.page_url("index.html"),
            init_script: bridge.build_init_script("main"),
            icon_path,
            width: lw.round() as i32,
            height: lh.round() as i32,
            decorated: false,
            resizable: false,
            transparent: true,
            always_on_top: initial_settings.always_on_top,
            skip_taskbar: true,
            accept_focus: false,
            initial_visible,
        })
        .map_err(|e| e.to_string())?;

    if let Some(main_win) = app.get_webview_window("main") {
        let sf = main_win.scale_factor().unwrap_or(1.0);
        let pw = (lw * sf).round() as i32;
        let ph = (lh * sf).round() as i32;
        let (mut tx, mut ty) = match (initial_settings.x, initial_settings.y) {
            (Some(x), Some(y)) => (x, y),
            _ => default_bottom_right_position(&app, pw, ph),
        };
        let mon_rects: Vec<(i32, i32, i32, i32)> = main_win
            .available_monitors()
            .unwrap_or_default()
            .into_iter()
            .map(|m| {
                let mp = m.position();
                let ms = m.size();
                (mp.x, mp.y, ms.width as i32, ms.height as i32)
            })
            .collect();
        let offscreen = is_sentinel_offscreen_pos(tx, ty)
            || (!mon_rects.is_empty()
                && !is_window_visible_on_monitors(tx, ty, pw, ph, &mon_rects));
        if offscreen {
            eprintln!(
                "[kurocat-kylin] saved startup position ({}, {}) is off-screen; recovering to primary display (#214)",
                tx, ty
            );
            let (rx, ry) = default_bottom_right_position(&app, pw, ph);
            tx = rx;
            ty = ry;
            if let Ok(mut guard) = settings_arc.lock() {
                guard.x = Some(tx);
                guard.y = Some(ty);
                save_settings(&guard);
            }
        }
        let _ = main_win.set_position(PhysicalPosition::new(tx, ty));
    }

    tray::setup_tray(&app, &initial_settings);

    // Start shared Linux native background watchers
    input_hook::set_expression_hotkeys_enabled(initial_settings.expression_hotkeys);
    input_hook::set_pause_hotkey(&initial_settings.pause_hotkey);
    input_hook::set_hud_hotkey(&initial_settings.hud_hotkey);
    tray::remember_visible_hud_mode(&initial_settings.desktop_hud_mode);
    input_hook::start_global_hooks(app.clone());
    privacy::start_password_privacy_watcher(app.clone(), settings_arc.clone(), paused_arc.clone());
    game_detect::start_game_detection_watcher(app.clone(), settings_arc, paused_arc.clone());
    gamepad::start_gamepad_watcher(app.clone(), paused_arc);
    start_hit_test_loop(app.clone());
    start_storage_watcher(app.clone());
    start_periodic_memory_trim(app.clone());
    updater::start_background_update_checker(app.clone());
    start_kylin_skills_workday_watcher(app.clone());

    // Start local HTTP MCP + Hook server
    let http_handle = app.clone();
    let agent_handle = app.clone();
    let ask_show_handle = app.clone();
    let ask_cancel_handle = app.clone();
    let mcp_port = if initial_settings.mcp_port == 0 {
        27420
    } else {
        initial_settings.mcp_port
    };
    if initial_settings.mcp_enabled {
        let _ = mcp::ensure_dsh_bridge_plugin(mcp_port);
    }
    mcp::set_ask_enabled(initial_settings.mcp_enabled && initial_settings.ask_bubble_enabled);
    mcp::register_ask_callbacks(
        move |ev| {
            let _ = ask_show_handle.emit_to("main", "kuro-ask", &ev);
        },
        move |cancel| {
            let _ = ask_cancel_handle.emit_to("main", "kuro-ask-cancel", &cancel);
        },
    );
    mcp::start_http_mcp_server(
        mcp_port,
        mcp_enabled_arc,
        move || reload_and_emit_all(&http_handle),
        move |ev| {
            let _ = agent_handle.emit("kuro-agent-event", &ev);
            if let Ok(raw) = serde_json::to_string(&ev) {
                obs::broadcast_raw("agentEvent", &raw);
            }
        },
    );

    // Forward state broadcasts to OBS SSE clients
    app.listen("kuro-settings", |ev| {
        obs::broadcast_raw("settings", ev.payload());
    });
    app.listen("kuro-cats", |ev| {
        obs::broadcast_raw("cats", ev.payload());
    });
    app.listen("kuro-privacy", |ev| {
        obs::set_privacy_active(ev.payload().trim() == "true");
    });
    app.listen("kuro-game-active", |ev| {
        let raw = ev.payload();
        let active = serde_json::from_str::<Value>(raw)
            .ok()
            .and_then(|v| v.get("active").and_then(|a| a.as_bool()))
            .unwrap_or(false);
        obs::set_game_active(active, raw);
    });
    app.listen("kuro-tablet-active", |ev| {
        let raw = ev.payload();
        let active = serde_json::from_str::<Value>(raw)
            .ok()
            .and_then(|v| v.get("active").and_then(|a| a.as_bool()))
            .unwrap_or(false);
        obs::set_tablet_active(active, raw);
    });
    app.listen("kuro-gamepad", |ev| {
        let raw = ev.payload();
        let active = serde_json::from_str::<Value>(raw)
            .ok()
            .and_then(|v| v.get("active").and_then(|a| a.as_bool()))
            .unwrap_or(false);
        obs::set_gamepad_state(active, raw);
    });

    obs::sync_obs_server(&app, initial_settings.obs_enabled, initial_settings.obs_port);
    if initial_settings.live_capture_enabled {
        sync_live_capture_window(&app, true, &initial_settings.keyboard_layout);
    }

    // Enter GTK3 main loop (blocks until quit_app)
    gtk_shell::run_main_loop();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn handover_stage_cancel_preserves_3d_cast_breed_switch() {
        let mut prev = AppSettings::default();
        prev.lao_wu_handover = true;
        prev.render_mode = "3d".to_string();
        prev.cat_breed = "black".to_string();

        let mut next_same = prev.clone();
        assert!(!should_cancel_handover_stage_on_settings_change(&prev, &next_same));

        next_same.cat_breed = "orange".to_string();
        assert!(!should_cancel_handover_stage_on_settings_change(&prev, &next_same));

        let mut next_dafeiyu = prev.clone();
        next_dafeiyu.cat_breed = "dafeiyu".to_string();
        assert!(should_cancel_handover_stage_on_settings_change(&prev, &next_dafeiyu));

        let mut next_scale = prev.clone();
        next_scale.cat_breed = "orange".to_string();
        next_scale.scale = 1.2;
        assert!(should_cancel_handover_stage_on_settings_change(&prev, &next_scale));

        let mut next_2d = prev.clone();
        next_2d.render_mode = "2d".to_string();
        next_2d.cat_breed = "orange".to_string();
        assert!(should_cancel_handover_stage_on_settings_change(&prev, &next_2d));
    }

    #[test]
    fn clamps_linux_drag_pos_with_edge_peek_margin_at_all_scales() {
        let screen = Some((0, 0, 1920, 1080));
        // Compact 35% scale (147x154): allows 35% horizontal edge push (~51px) without losing the pet
        let (lx, ly) = clamp_linux_drag_pos(-500, -500, 147, 154, screen);
        assert_eq!(lx, -51);
        assert_eq!(ly, -39);
        let (rx, ry) = clamp_linux_drag_pos(4000, 4000, 147, 154, screen);
        assert_eq!(rx, 1920 - 147 + 51);
        assert_eq!(ry, 1080 - 69);

        // Normal 100% scale (420x440) inside screen passes through unchanged
        assert_eq!(clamp_linux_drag_pos(800, 400, 420, 440, screen), (800, 400));
        // Unbounded fallback when no monitor metadata is available
        assert_eq!(clamp_linux_drag_pos(-200, 300, 147, 154, None), (-200, 300));
    }

    #[test]
    fn detects_linux_remote_desktop_wm_classes() {
        assert!(linux_is_remote_desktop_wm_class("org.remmina.Remmina"));
        assert!(linux_is_remote_desktop_wm_class("xfreerdp xfreerdp"));
        assert!(linux_is_remote_desktop_wm_class("RustDesk"));
        assert!(linux_is_remote_desktop_wm_class("ToDesk"));
        assert!(!linux_is_remote_desktop_wm_class("firefox"));
        assert!(!linux_is_remote_desktop_wm_class(""));
    }

    #[test]
    fn periodic_trim_gates_interval_interaction_and_shutdown() {
        let min = Duration::from_secs(PERIODIC_WEBVIEW_TRIM_MIN_INTERVAL_SECS);
        assert_eq!(min, Duration::from_secs(90));
        assert!(!should_run_periodic_webview_trim(
            Duration::from_secs(89),
            min,
            false,
            false,
            false,
            false,
        ));
        assert!(should_run_periodic_webview_trim(
            Duration::from_secs(90),
            min,
            false,
            false,
            false,
            false,
        ));
        assert!(!should_run_periodic_webview_trim(
            Duration::from_secs(120),
            min,
            true,
            false,
            false,
            false,
        ));
        assert!(!should_run_periodic_webview_trim(
            Duration::from_secs(120),
            min,
            false,
            true,
            false,
            false,
        ));
        assert!(!should_run_periodic_webview_trim(
            Duration::from_secs(120),
            min,
            false,
            false,
            true,
            false,
        ));
        assert!(!should_run_periodic_webview_trim(
            Duration::from_secs(120),
            min,
            false,
            false,
            false,
            true,
        ));
    }

    #[test]
    fn hover_fade_active_respects_all_three_modes_and_interaction_guards() {
        assert!(!compute_hover_fade_active("off", true, false, false, true, false));
        assert!(!compute_hover_fade_active("off", true, true, false, true, false));

        assert!(!compute_hover_fade_active("ctrl", true, false, false, false, false));
        assert!(compute_hover_fade_active("ctrl", true, false, false, true, false));
        assert!(compute_hover_fade_active("ctrl", true, true, false, true, false));
        assert!(!compute_hover_fade_active("ctrl", false, false, false, true, false));
        assert!(!compute_hover_fade_active("ctrl", true, false, true, true, false));
        assert!(!compute_hover_fade_active("ctrl", true, false, false, true, true));

        assert!(!compute_hover_fade_active("locked", true, false, false, false, false));
        assert!(compute_hover_fade_active("locked", true, false, false, true, false));
        assert!(compute_hover_fade_active("locked", true, true, false, false, false));
        assert!(!compute_hover_fade_active("locked", true, true, true, false, false));
        assert!(!compute_hover_fade_active("locked", true, true, true, true, false));
        assert!(!compute_hover_fade_active("locked", false, true, false, false, false));
        assert!(!compute_hover_fade_active("locked", true, true, false, false, true));
    }

    #[test]
    fn kuro_cursor_emit_skips_far_off_pet_noise_in_screen_gaze_mode() {
        assert!(!should_emit_kuro_cursor(
            false, true, true, false, false, false, false, false, false, false, false, false, true
        ));
        assert!(should_emit_kuro_cursor(
            false, true, true, false, false, false, false, false, false, true, false, false, true
        ));
        assert!(should_emit_kuro_cursor(
            false, true, true, true, false, false, false, false, false, true, false, false, true
        ));
        assert!(should_emit_kuro_cursor(
            true, false, false, false, false, false, false, false, false, false, false, false, true
        ));
        assert!(should_emit_kuro_cursor(
            false, true, true, false, false, false, false, false, false, false, false, true, true
        ));
        assert!(!should_emit_kuro_cursor(
            false, true, false, true, true, true, true, false, false, true, true, true, false
        ));
    }

    #[test]
    fn startup_offscreen_visibility_recovers_missing_pet_while_preserving_edge_peek() {
        let primary = [(0, 0, 1920, 1080)];
        let dual = [(0, 0, 1920, 1080), (-1920, 0, 1920, 1080)];

        assert!(is_window_visible_on_monitors(1472, 624, 420, 440, &primary));
        assert!(is_window_visible_on_monitors(-260, 300, 420, 440, &primary));
        assert!(is_window_visible_on_monitors(1760, 300, 420, 440, &primary));
        assert!(is_window_visible_on_monitors(-1000, 400, 420, 440, &dual));
        assert!(!is_window_visible_on_monitors(-1000, 400, 420, 440, &primary));
        assert!(is_sentinel_offscreen_pos(-32000, -32000));
        assert!(!is_window_visible_on_monitors(-32000, -32000, 420, 440, &primary));
    }

    #[test]
    fn banner_hit_ry_limit_scales_with_expanded_drawer_height() {
        assert!((banner_hit_ry_limit_with_height(440.0, 54.0) - 0.19).abs() < 1e-6);
        assert!((banner_hit_ry_limit_with_height(440.0, 37.0) - 0.19).abs() < 1e-6);
        let expanded = banner_hit_ry_limit_with_height(440.0, 196.0);
        assert!((expanded - (196.0 / 440.0)).abs() < 1e-6);
        let capped = banner_hit_ry_limit_with_height(260.0, 400.0);
        assert!((capped - 0.90).abs() < 1e-6);
    }

    #[test]
    fn open_release_page_allowlist_and_fallback() {
        assert_eq!(
            resolve_safe_release_url(Some(" https://github.com/YuanXia119/KuroCat-2K ")),
            "https://github.com/YuanXia119/KuroCat-2K"
        );
        assert_eq!(
            resolve_safe_release_url(Some("https://github.com/YuanXia119/KuroCat-2K/releases/tag/v5.2.7")),
            "https://github.com/YuanXia119/KuroCat-2K/releases/tag/v5.2.7"
        );
        assert_eq!(
            resolve_safe_release_url(Some("https://github.com/qianyiai/KuroCat")),
            "https://github.com/qianyiai/KuroCat"
        );
        assert_eq!(
            resolve_safe_release_url(Some("https://github.com/qianyiai/KuroCat/releases/tag/v5.2.2")),
            "https://github.com/qianyiai/KuroCat/releases/tag/v5.2.2"
        );
        assert_eq!(
            resolve_safe_release_url(Some("https://kurocat.net/evil")),
            "https://github.com/YuanXia119/KuroCat-2K/releases/latest"
        );
        assert_eq!(
            resolve_safe_release_url(None),
            "https://github.com/YuanXia119/KuroCat-2K/releases/latest"
        );
        assert_eq!(
            resolve_safe_release_url(Some("")),
            "https://github.com/YuanXia119/KuroCat-2K/releases/latest"
        );
    }

    #[test]
    fn aquarium_dock_centers_vertically_with_clean_10px_gap_and_redocks_on_overlap() {
        let work = (0, 0, 1920, 1030);
        let aq = (472, 364);

        // Wide Dual Fishing boat (540x380) on right half -> dead-level LEFT with 10px gap, 0 overlap
        let boat = (1300, 620, 540, 380);
        let (lx, ly, lside) = compute_aquarium_dock_pos(boat, work, aq, 10, 8);
        assert_eq!(lside, "left");
        assert_eq!(lx, 1300 - 472 - 10);
        assert_eq!(ly, 620 + (380 - 364) / 2);
        assert_eq!(rect_overlap_ratio((lx, ly, aq.0, aq.1), boat), 0.0);

        // Saved free pos overlapping > 8% with expanded Dual Fishing boat must auto-redock
        let slight_overlap = Some((900, 660));
        let ratio = rect_overlap_ratio((900, 660, aq.0, aq.1), boat);
        assert!(ratio > 0.08, "expected overlap > 8%, got {ratio}");
        let (rx, ry, rside, redocked) =
            resolve_aquarium_open_pos(false, slight_overlap, boat, work, Some(work), aq, 10, 8);
        assert!(redocked);
        assert_eq!((rx, ry, rside), (lx, ly, "left"));

        // Clear free pos far from boat stays free
        let (fx, fy, _, free_docked) =
            resolve_aquarium_open_pos(false, Some((40, 40)), boat, work, Some(work), aq, 10, 8);
        assert!(!free_docked);
        assert_eq!((fx, fy), (40, 40));

        // patch_snapshot_dock_fields updates docked/dockSide without touching unrelated fields
        let mut snap = json!({ "docked": false, "dockSide": "right", "userScale": 1.1 });
        assert!(patch_snapshot_dock_fields(&mut snap, true, Some("left")));
        assert_eq!(snap["docked"], json!(true));
        assert_eq!(snap["dockSide"], json!("left"));
        assert_eq!(snap["userScale"], json!(1.1));
        assert!(!patch_snapshot_dock_fields(&mut snap, true, Some("left")));
    }

    #[test]
    fn interactive_and_visit_hit_rects_sanitize_owners_bounds_and_caps() {
        assert_eq!(
            sanitize_interactive_hit_owner("visit:pill_1-a.b"),
            Some("visit:pill_1-a.b".to_string())
        );
        assert_eq!(sanitize_interactive_hit_owner(""), None);
        assert_eq!(sanitize_interactive_hit_owner("bad space"), None);
        assert_eq!(sanitize_interactive_hit_owner(&"a".repeat(65)), None);

        let sanitized = sanitize_normalized_hit_rects(
            vec![
                [-0.2, 0.1, 1.4, 0.5],
                [0.5, 0.5, 0.5, 0.9], // degenerate zero width
                [f64::NAN, 0.1, 0.2, 0.2],
            ],
            INTERACTIVE_HIT_MAX_RECTS_PER_OWNER,
        );
        assert_eq!(sanitized, vec![[0.0, 0.1, 1.0, 0.5]]);

        let capped = sanitize_normalized_hit_rects(
            vec![[0.1, 0.1, 0.2, 0.2]; 40],
            INTERACTIVE_HIT_MAX_RECTS_PER_OWNER,
        );
        assert_eq!(capped.len(), INTERACTIVE_HIT_MAX_RECTS_PER_OWNER);

        let mut map: HashMap<String, Vec<[f64; 4]>> = HashMap::new();
        for i in 0..INTERACTIVE_HIT_MAX_OWNERS {
            apply_interactive_hit_rects_update(
                &mut map,
                format!("owner-{i}"),
                vec![[0.1, 0.1, 0.2, 0.2]],
            );
        }
        apply_interactive_hit_rects_update(
            &mut map,
            "owner-overflow".to_string(),
            vec![[0.2, 0.2, 0.3, 0.3]],
        );
        assert_eq!(map.len(), INTERACTIVE_HIT_MAX_OWNERS);
        assert!(!map.contains_key("owner-overflow"));

        apply_interactive_hit_rects_update(&mut map, "owner-0".to_string(), Vec::new());
        assert_eq!(map.len(), INTERACTIVE_HIT_MAX_OWNERS - 1);
        apply_interactive_hit_rects_update(
            &mut map,
            "owner-new".to_string(),
            vec![[0.2, 0.2, 0.3, 0.3]],
        );
        assert_eq!(map.len(), INTERACTIVE_HIT_MAX_OWNERS);
    }
}
