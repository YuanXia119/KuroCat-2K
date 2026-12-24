import './style.css';
import { copyTextToClipboard } from './clipboardText';
import { syncDeskOptions } from './deskOptions';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { CAT_PIANO_SKILL_ID } from './piano/catPianoSkillMeta';
import {
  isCanonicalOwnUid,
  UID_NEW_PATTERN,
  UID_PATTERN,
  VISIT_EVENT_CMD,
  VISIT_EVENT_STATE,
  VISIT_UID_STORAGE_KEY,
  getOrCreateVisitUid,
  getRecentFriends,
  getSavedFriends,
  getSavedVisitDoorPolicy,
  getSavedVisitGuestProp,
  getSavedVisitNick,
  normalizeUidInput,
  normalizeVisitDoorPolicy,
  removeSavedFriend,
  resolveFriendDisplayName,
  saveVisitDoorPolicy,
  saveVisitNick,
  saveVisitUid,
  updateFriendRemark,
  upsertSavedFriend,
  type SavedFriendEntry,
  type VisitDoorPolicy,
  type VisitIncomingFriendRequest,
  type VisitMatchVibe,
  type VisitMenuCommand,
  type VisitPublicSnapshot,
  type VisitRouteEntry,
  type VisitRoutePool,
} from './visit/visitTypes';
import {
  OFFICIAL_IDENTITY_SCOPE,
  OFFICIAL_POOL_ID,
  SELF_HOSTED_POOL_ID,
  decodeRoutePoolShareCode,
  extractHostLabel,
  getActiveVisitRoutePool,
  getPoolIdentityScope,
  loadVisitRouteConfig,
  validateVisitWsUrl,
} from './visit/visitRoutes';
import {
  VISIT_CHAT_HISTORY_UPDATED_EVENT,
  clearVisitChatHistory,
  formatVisitChatTime,
  listVisitChatHistory,
  setVisitChatHistoryEnabled,
  type VisitChatHistoryUpdatedEvent,
  type VisitChatRecord,
} from './visit/visitChatHistory';
import {
  isSkillPinnedToDock,
  setSkillPinnedToDock,
  SKILL_DOCK_EVENT_PIN,
} from './skillDockPrefs';
import { DEFAULT_TAIL_KEY_IDS, type KeyboardOrientation, type TailKeyMode } from './tailKeyTypes';
import { DEFAULT_BUILTIN_CATS, isNonCatBreedId, type CatSkinConfig } from './catSkins';
import {
  getCompatiblePlazaAccessoryCount,
  getImportedNonPinnedSkinCount,
  getImportedSkinIds,
  getPinnedFirstSkinIds,
  hasActivePlazaNeckAccessory,
  initInlineWardrobe,
  isInlineTextInputFocused,
  isOpen2DOnlySkinId,
  isOpenCharacterSkinId,
  setInlineWardrobeState,
  syncInlineWardrobe,
} from './menuInlineWardrobe';
import {
  checkInlineSkillUpdates,
  clearSkillWorkflowActive,
  getEnabledPublicCoopSkills,
  setCoopSkillLiveRooms,
  hasLoadedInlineSkills,
  initInlineSkills,
  isSkillTextInputFocused,
  notifyInlineSkillsCafeState,
  notifyInlineSkillsPianoState,
  notifyInlineSkillsVisitState,
  refreshInlineSkills,
  getPreferredSkillWorkflowTab,
  shouldStayOnInteractTab,
} from './menuInlineSkills';
import type { WardrobeState } from './wardrobeTypes';
import {
  isNameTagMaterial,
  resolveCatNameTagEntry,
  sanitizeTagName,
  type CatNameTagEntry,
  type CatNameTagMap,
} from './catNameTag';
import type { TreatFlavor } from './treatTypes';
import {
  createDefaultTeaserWandSnapshot,
  type TeaserWandMenuCommand,
  type TeaserWandSnapshot,
} from './teaserWandTypes';
import {
  ALL_FISHING_CATCH_IDS,
  DEFAULT_FISHING_SNAPSHOT,
  FISHING_UNLIMITED_CASTS_TEST,
  KEYS_PER_FISHING_CAST,
  isFishingUnlimitedCasts,
  normalizeFishingRuleMode,
  normalizeFishingSceneId,
  normalizeFishingTreatFlavor,
  type FishingCatchId,
  type FishingMenuCommand,
  type FishingRuleMode,
  type FishingSnapshot,
  type FishingTreatFlavor,
} from './fishingTypes';
import {
  KNITTING_SCARF_TARGET_SECONDS,
  KNITTING_STORAGE_KEY,
  KNITTING_TARGET_SECONDS,
  loadKnittingPersisted,
  mergeKnittingPersisted,
  saveKnittingPersisted,
  type KnittingPersistedState,
} from './knittingState';
import { isKeyboardLayoutId, normalizeKeyboardLayout, type KeyboardLayoutId } from './keyboardLayout';
import { normalizeObsEyeAnchor, type ObsEyeAnchor } from './obsEyeAnchor';
import {
  applyDomTranslations,
  getActiveLocale,
  isMacPlatform,
  isWindowsPlatform,
  localizeBreedName,
  normalizeLanguageSetting,
  onLocaleLoaded,
  localeDirection,
  setActiveLocale,
  setActiveLocaleAsync,
  t,
} from './i18n';

interface AppSettings {
  x: number | null;
  y: number | null;
  displayId?: string | null;
  windowsDisplayId?: string | null;
  scale: number;
  opacity?: number;
  alwaysOnTop: boolean;
  yieldOnFullscreen?: boolean;
  clickThroughLocked: boolean;
  showKeyBubbles: boolean;
  soundEnabled: boolean;
  idlePurrEnabled?: boolean;
  typingSoundEnabled?: boolean;
  soundVolume?: number;
  soundMuted?: boolean;
  expressionHotkeys?: boolean;
  pauseHotkey?: string;
  desktopHudMode?: 'auto' | 'always' | 'hidden';
  hudHotkey?: string;
  autostart: boolean;
  autostartAdmin?: boolean;
  catBreed: string;
  laoWuHandover?: boolean;
  mcpEnabled: boolean;
  mcpPort: number;
  askBubbleEnabled: boolean;
  keyboardLayout: KeyboardLayoutId;
  trackpadEnabled?: boolean;
  whiteKeyboard?: boolean;
  keyboardOrientation: KeyboardOrientation;
  privacyPasswordGuard: boolean;
  hideFromCapture?: boolean;
  tailKeyMode: TailKeyMode;
  tailKeyIds: string[];
  obsEnabled: boolean;
  obsPort: number;
  obsHidePet: boolean;
  obsEyeAnchor?: ObsEyeAnchor;
  liveCaptureEnabled?: boolean;
  liveChromaColor?: 'blue' | 'green' | 'magenta';
  liveHidePet?: boolean;
  renderMode?: '2d' | '3d';
  collarColor?: 'none' | 'red' | 'blue' | 'pink' | 'green';
  catNameTags?: CatNameTagMap;
  headphoneMode?: 'auto' | 'on' | 'off';
  tabletMode?: 'auto' | 'mouse' | 'tablet';
  gamepadMode?: 'auto' | 'off' | 'on';
  eyeGazeMode?: 'screen' | 'window';
  hoverFadeMode?: 'off' | 'ctrl' | 'locked';
  fpsCap?: number;
  language?: string;
  treatFlavor?: TreatFlavor;
  treatFedCount?: number;
  companionMode?: 'quiet' | 'clingy';
  companionBubbleStyle?: 'text' | 'emoji';
  companionNightLamp?: boolean;
}

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  changelogUrl?: string;
  assetName: string | null;
  downloadUrl: string | null;
  assetSha256: string | null;
  assetSize: number | null;
  installKind: string;
  notesSummary: string;
  releaseNotes?: string[];
}

interface UpdateProgressEvent {
  stage: 'checking' | 'available' | 'up_to_date' | 'downloading' | 'verifying' | 'installing' | 'error';
  message: string;
  info?: UpdateInfo | null;
}

interface AdminStatus {
  supported: boolean;
  elevated: boolean;
  macInputDiag?: boolean;
  linuxWaylandInputHint?: boolean;
  captureExclusionSupported?: boolean;
}

interface PetRuntimeStatus {
  visible: boolean;
  pausedGuard: boolean;
}

interface DisplayOption {
  id: string;
  name: string;
  index: number;
  primary: boolean;
}

interface DisplaySelectorState {
  supported: boolean;
  selectedId: string | null;
  displays: DisplayOption[];
}

type MenuTabId = 'appearance' | 'interact' | 'visit' | 'system';
type SystemAccordionSectionId =
  | 'sysAudio'
  | 'sysInput'
  | 'sysVisual'
  | 'sysPrivacy'
  | 'sysStream'
  | 'sysMcp'
  | 'sysMaint';
type InteractSectionId =
  | 'style'
  | 'display'
  | 'fishing'
  | 'treat'
  | 'piano'
  | 'companionMode'
  | SystemAccordionSectionId;

const SYSTEM_ACCORDION_SECTIONS: readonly SystemAccordionSectionId[] = [
  'sysAudio',
  'sysInput',
  'sysVisual',
  'sysPrivacy',
  'sysStream',
  'sysMcp',
  'sysMaint',
];

const BREED_COLLAPSED_STORAGE_KEY = 'kurocat_breed_collapsed';
const LEGACY_BUILTIN_BREEDS_COLLAPSED_STORAGE_KEY = 'kurocat_builtin_breeds_collapsed';
const INTERACT_COLLAPSED_STORAGE_KEY = 'kurocat_interact_collapsed_v6';

const DEFAULT_INTERACT_COLLAPSED: Record<InteractSectionId, boolean> = {
  style: true,
  display: true,
  fishing: true,
  treat: true,
  piano: true,
  companionMode: true,
  sysAudio: true,
  sysInput: true,
  sysVisual: true,
  sysPrivacy: true,
  sysStream: true,
  sysMcp: true,
  sysMaint: true,
};

function loadBreedCollapsed(): boolean {
  try {
    return window.localStorage.getItem(BREED_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveBreedCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(BREED_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function purgeLegacyBuiltinBreedsCollapsed(): void {
  try {
    window.localStorage.removeItem(LEGACY_BUILTIN_BREEDS_COLLAPSED_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function loadInteractCollapsed(): Record<InteractSectionId, boolean> {
  const out: Record<InteractSectionId, boolean> = { ...DEFAULT_INTERACT_COLLAPSED };
  try {
    const raw = window.localStorage.getItem(INTERACT_COLLAPSED_STORAGE_KEY);
    if (!raw) return out;
    const parsed = JSON.parse(raw) as Partial<Record<InteractSectionId, unknown>>;
    (Object.keys(out) as InteractSectionId[]).forEach((k) => {
      if (typeof parsed[k] === 'boolean') {
        out[k] = parsed[k] as boolean;
      }
    });
  } catch {
    // ignore storage errors
  }
  return out;
}

function saveInteractCollapsed(state: Record<InteractSectionId, boolean>): void {
  try {
    window.localStorage.setItem(INTERACT_COLLAPSED_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

let settings: AppSettings = {
  x: null,
  y: null,
  scale: 1,
  opacity: 1,
  alwaysOnTop: true,
  yieldOnFullscreen: false,
  clickThroughLocked: false,
  showKeyBubbles: true,
  soundEnabled: true,
  idlePurrEnabled: false,
  typingSoundEnabled: false,
  soundVolume: 1,
  soundMuted: false,
  expressionHotkeys: true,
  pauseHotkey: 'Alt+Shift+P',
  desktopHudMode: 'auto',
  hudHotkey: 'Alt+Shift+H',
  autostart: true,
  autostartAdmin: false,
  catBreed: 'black',
  laoWuHandover: true,
  mcpEnabled: true,
  mcpPort: 27420,
  askBubbleEnabled: true,
  keyboardLayout: isMacPlatform() ? 'macbook' : '65',
  trackpadEnabled: false,
  whiteKeyboard: false,
  keyboardOrientation: 'cat',
  privacyPasswordGuard: true,
  hideFromCapture: false,
  tailKeyMode: 'smart',
  tailKeyIds: [...DEFAULT_TAIL_KEY_IDS],
  obsEnabled: false,
  obsPort: 27421,
  obsHidePet: false,
  obsEyeAnchor: 'center',
  liveCaptureEnabled: false,
  liveChromaColor: 'blue',
  liveHidePet: false,
  renderMode: '3d',
  collarColor: 'none',
  catNameTags: {},
  headphoneMode: 'off',
  tabletMode: 'auto',
  gamepadMode: 'auto',
  eyeGazeMode: 'screen',
  hoverFadeMode: 'off',
  fpsCap: 0,
  language: 'auto',
  treatFlavor: 'chicken',
  treatFedCount: 0,
  companionMode: 'clingy',
  companionBubbleStyle: 'text',
  companionNightLamp: true,
};

function cloneDefaultFishingSnapshot(): FishingSnapshot {
  return {
    ...DEFAULT_FISHING_SNAPSHOT,
    ingredients: { ...DEFAULT_FISHING_SNAPSHOT.ingredients },
    treatBag: { ...DEFAULT_FISHING_SNAPSHOT.treatBag },
    dexCounts: { ...DEFAULT_FISHING_SNAPSHOT.dexCounts },
  };
}

let inTauriMode = true;
let fishingState: FishingSnapshot = cloneDefaultFishingSnapshot();

let catList: CatSkinConfig[] = [...DEFAULT_BUILTIN_CATS];
let resolvedBackendLocale: string | null = null;
let sliderDragging = false;
let opacitySliderDragging = false;
let volumeSliderDragging = false;
let currentAppVersion = '5.2.0';
let cachedUpdateInfo: UpdateInfo | null = null;
let updateBusy = false;
const LAST_MENU_TAB_STORAGE_KEY = 'kurocat_menu_last_tab';
const LAST_BREED_SUBTAB_STORAGE_KEY = 'kurocat_menu_last_breed_subtab';
const LAST_ACC_SUBTAB_STORAGE_KEY = 'kurocat_menu_last_acc_subtab';
const LAST_VISIT_SUBTAB_STORAGE_KEY = 'kurocat_menu_last_visit_subtab';
const LAST_MENU_SCROLL_STORAGE_KEY = 'kurocat_menu_last_scroll_v1';

type BreedSubtabId = 'builtin' | 'adopted';
type AccSubtabId = 'base' | 'plaza';
type VisitMenuSubTab = 'friends' | 'match';

function loadLastMenuTab(): MenuTabId {
  try {
    const raw = window.localStorage.getItem(LAST_MENU_TAB_STORAGE_KEY);
    if (raw === 'appearance' || raw === 'interact' || raw === 'visit' || raw === 'system') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'appearance';
}

function saveLastMenuTab(tab: MenuTabId): void {
  try {
    window.localStorage.setItem(LAST_MENU_TAB_STORAGE_KEY, tab);
  } catch {
    // ignore storage errors
  }
}

function loadLastBreedSubtab(): BreedSubtabId | null {
  try {
    const raw = window.localStorage.getItem(LAST_BREED_SUBTAB_STORAGE_KEY);
    if (raw === 'builtin' || raw === 'adopted') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveLastBreedSubtab(sub: BreedSubtabId): void {
  try {
    window.localStorage.setItem(LAST_BREED_SUBTAB_STORAGE_KEY, sub);
  } catch {
    // ignore storage errors
  }
}

function loadLastAccSubtab(): AccSubtabId | null {
  try {
    const raw = window.localStorage.getItem(LAST_ACC_SUBTAB_STORAGE_KEY);
    if (raw === 'base' || raw === 'plaza') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveLastAccSubtab(sub: AccSubtabId): void {
  try {
    window.localStorage.setItem(LAST_ACC_SUBTAB_STORAGE_KEY, sub);
  } catch {
    // ignore storage errors
  }
}

function loadLastVisitSubtab(): VisitMenuSubTab | null {
  try {
    const raw = window.localStorage.getItem(LAST_VISIT_SUBTAB_STORAGE_KEY);
    if (raw === 'friends' || raw === 'match') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveLastVisitSubtab(sub: VisitMenuSubTab): void {
  try {
    window.localStorage.setItem(LAST_VISIT_SUBTAB_STORAGE_KEY, sub);
  } catch {
    // ignore storage errors
  }
}

const LAST_VISIT_MATCH_VIBE_STORAGE_KEY = 'kurocat_visit_match_vibe_v1';

function normalizeMenuMatchVibe(raw: unknown): VisitMatchVibe {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'chill' || s === 'study') {
    return 'chill';
  }
  if (s === 'fishing' || s === 'cafe' || s === 'piano') {
    return s;
  }
  if (s.startsWith('plugin:')) {
    const pid = s.slice('plugin:'.length);
    if (/^[a-z0-9][a-z0-9_-]{1,47}$/.test(pid)) {
      return `plugin:${pid}`;
    }
  }
  return 'any';
}

function loadLastVisitMatchVibe(): VisitMatchVibe {
  try {
    return normalizeMenuMatchVibe(window.localStorage.getItem(LAST_VISIT_MATCH_VIBE_STORAGE_KEY));
  } catch {
    return 'any';
  }
}

function saveLastVisitMatchVibe(vibe: VisitMatchVibe): void {
  try {
    window.localStorage.setItem(LAST_VISIT_MATCH_VIBE_STORAGE_KEY, vibe);
  } catch {
    // ignore storage errors
  }
}

function loadMenuTabScrollMap(): Partial<Record<MenuTabId, number>> {
  const out: Partial<Record<MenuTabId, number>> = {};
  try {
    const raw = window.localStorage.getItem(LAST_MENU_SCROLL_STORAGE_KEY);
    if (!raw) return out;
    const parsed = JSON.parse(raw) as Partial<Record<MenuTabId, unknown>>;
    const tabs: MenuTabId[] = ['appearance', 'interact', 'visit', 'system'];
    for (const tab of tabs) {
      const val = parsed?.[tab];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        out[tab] = Math.round(val);
      }
    }
  } catch {
    // ignore storage errors
  }
  return out;
}

function saveMenuTabScrollMap(map: Partial<Record<MenuTabId, number>>): void {
  try {
    window.localStorage.setItem(LAST_MENU_SCROLL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

let activeTab: MenuTabId = loadLastMenuTab();
const menuTabScrollMap: Partial<Record<MenuTabId, number>> = loadMenuTabScrollMap();
let userTabClickEpoch = 0;
let breedCollapsed = loadBreedCollapsed();
purgeLegacyBuiltinBreedsCollapsed();
let interactCollapsed: Record<InteractSectionId, boolean> = loadInteractCollapsed();
let shouldScrollActiveBreed = (menuTabScrollMap.appearance ?? 0) <= 0;
let settingsPatchSeq = 0;
let padUnavailable = false;
let adminStatus: AdminStatus = { supported: false, elevated: false, macInputDiag: false };
let waylandGrantInFlight = false;
let petRuntimeStatus: PetRuntimeStatus = { visible: true, pausedGuard: false };
let displaySelectorState: DisplaySelectorState = {
  supported: false,
  selectedId: null,
  displays: [],
};
let pauseHotkeyStatus: 'active' | 'conflict' | 'disabled' = 'active';
let recordingPauseHotkey = false;
let hudHotkeyStatus: 'active' | 'conflict' | 'disabled' = 'active';
let recordingHudHotkey = false;
let hudHotkeyDrawerOpen = false;
const savedBreedSubtab = loadLastBreedSubtab();
let activeBreedSubtab: BreedSubtabId = savedBreedSubtab ?? 'builtin';
let breedSubtabUserPicked = savedBreedSubtab !== null;
const savedAccSubtab = loadLastAccSubtab();
let activeAccSubtab: AccSubtabId = savedAccSubtab ?? 'base';
let accSubtabUserPicked = savedAccSubtab !== null;
let nameTagComposing = false;
let nameTagDebounceTimer: number | null = null;
let lastSyncedTagBreed = '';

const menuEl = document.getElementById('context-menu') as HTMLDivElement;
const tabBodyEl = document.getElementById('menu-tab-body') as HTMLDivElement | null;

let scrollSaveTimer: number | null = null;
let scrollRestoreSeq = 0;
let isRestoringScroll = false;
let userScrollSeq = 0;
let scrollHydratedForTab: MenuTabId | null = null;

function saveCurrentTabScroll(tab: MenuTabId = activeTab): void {
  if (!tabBodyEl) return;
  if (isRestoringScroll) return;
  if (tabBodyEl.clientHeight <= 0) return;
  if (scrollHydratedForTab !== tab) return;
  const top = Math.max(0, Math.round(tabBodyEl.scrollTop));
  if (menuTabScrollMap[tab] === top) return;
  menuTabScrollMap[tab] = top;
  saveMenuTabScrollMap(menuTabScrollMap);
}

function flushCurrentTabScroll(tab: MenuTabId = activeTab): void {
  if (scrollSaveTimer !== null) {
    window.clearTimeout(scrollSaveTimer);
    scrollSaveTimer = null;
  }
  saveCurrentTabScroll(tab);
}

function restoreCurrentTabScroll(): void {
  if (!tabBodyEl) return;
  const targetTab = activeTab;
  const raw = menuTabScrollMap[targetTab];
  const savedTop = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  const seq = ++scrollRestoreSeq;
  isRestoringScroll = true;
  const applyScroll = () => {
    if (!tabBodyEl || activeTab !== targetTab || scrollRestoreSeq !== seq) return;
    tabBodyEl.scrollTop = savedTop;
    if (tabBodyEl.clientHeight > 0) {
      scrollHydratedForTab = targetTab;
    }
  };
  applyScroll();
  requestAnimationFrame(() => {
    applyScroll();
    requestAnimationFrame(() => {
      applyScroll();
      requestAnimationFrame(() => {
        if (scrollRestoreSeq === seq) {
          isRestoringScroll = false;
        }
      });
    });
  });
}

if (tabBodyEl) {
  const cancelPendingRestore = () => {
    if (isRestoringScroll) {
      scrollRestoreSeq += 1;
      isRestoringScroll = false;
    }
    userScrollSeq += 1;
  };
  tabBodyEl.addEventListener('wheel', cancelPendingRestore, { passive: true });
  tabBodyEl.addEventListener('touchstart', cancelPendingRestore, { passive: true });
  tabBodyEl.addEventListener(
    'scroll',
    () => {
      if (isRestoringScroll || !tabBodyEl || tabBodyEl.clientHeight <= 0) return;
      scrollHydratedForTab = activeTab;
      userScrollSeq += 1;
      if (scrollSaveTimer !== null) {
        window.clearTimeout(scrollSaveTimer);
      }
      scrollSaveTimer = window.setTimeout(() => {
        scrollSaveTimer = null;
        saveCurrentTabScroll();
      }, 80);
    },
    { passive: true },
  );
}
const breedCardEl = document.getElementById('breed-card') as HTMLElement | null;
const btnBreedCollapseEl = document.getElementById('btn-breed-collapse') as HTMLButtonElement | null;
const breedActivePreviewEl = document.getElementById('breed-active-preview') as HTMLSpanElement | null;
const builtinBreedsWrapEl = document.getElementById('builtin-breeds-wrap') as HTMLDivElement | null;
const builtinBreedsCountEl = document.getElementById('builtin-breeds-count') as HTMLSpanElement | null;
const breedPillsEl = document.getElementById('breed-pills') as HTMLDivElement;
const breedCountEl = document.getElementById('breed-count') as HTMLSpanElement | null;
const scaleSliderEl = document.getElementById('scale-slider') as HTMLInputElement;
const scaleValueEl = document.getElementById('scale-value') as HTMLButtonElement;
const opacitySliderEl = document.getElementById('opacity-slider') as HTMLInputElement | null;
const opacityValueEl = document.getElementById('opacity-value') as HTMLButtonElement | null;
const volumeSliderEl = document.getElementById('volume-slider') as HTMLInputElement | null;
const volumeValueEl = document.getElementById('volume-value') as HTMLButtonElement | null;
const btnVolumeMuteEl = document.getElementById('btn-volume-mute') as HTMLButtonElement | null;
const btnHeaderMuteEl = document.getElementById('btn-header-mute') as HTMLButtonElement | null;
const volumePopoverEl = document.getElementById('volume-popover') as HTMLDivElement | null;
const btnHeaderVolumeMuteEl = document.getElementById('btn-header-volume-mute') as HTMLButtonElement | null;
const headerVolumeSliderEl = document.getElementById('header-volume-slider') as HTMLInputElement | null;
const headerVolumeValueEl = document.getElementById('header-volume-value') as HTMLButtonElement | null;
let volumePopoverOpen = false;
let volumePopoverPinned = false;
let volumeHoverOpenTimer: number | null = null;
let volumeHoverCloseTimer: number | null = null;
const btnHeaderFollowEl = document.getElementById('btn-header-follow') as HTMLButtonElement | null;
const followPopoverEl = document.getElementById('follow-popover') as HTMLDivElement | null;
const followPopoverTitleEl = document.getElementById('follow-popover-title') as HTMLDivElement | null;
const followPopoverSubEl = document.getElementById('follow-popover-sub') as HTMLDivElement | null;
const followPopoverEnEl = document.getElementById('follow-popover-en') as HTMLDivElement | null;
const btnFollowOpenGhEl = document.getElementById('btn-follow-open-gh') as HTMLButtonElement | null;
const btnFollowOpenDiscEl = document.getElementById('btn-follow-open-disc') as HTMLButtonElement | null;
const btnFollowOpenUpstreamEl = document.getElementById('btn-follow-open-upstream') as HTMLButtonElement | null;

let followPopoverOpen = false;
let followPopoverPinned = false;
let followHoverOpenTimer: number | null = null;
let followHoverCloseTimer: number | null = null;

interface FollowPopoverCopy {
  btnTitle: string;
  title: string;
  sub: string;
  ghBtn: string;
  discBtn: string;
  upstreamBtn: string;
}

function getFollowPopoverCopy(): FollowPopoverCopy {
  const loc = getActiveLocale();
  if (loc === 'zh-CN') {
    return {
      btnTitle: '关于 KuroCat-2K / 反馈建议',
      title: 'KuroCat-2K · 开源二次开发版',
      sub: '基于 qianyiai/KuroCat 二次开发 · 独立维护',
      ghBtn: '⭐ GitHub 仓库 (KuroCat-2K) ↗',
      discBtn: '💬 问题反馈 / Issues ↗',
      upstreamBtn: '🙏 原项目 qianyiai/KuroCat ↗',
    };
  }
  if (loc === 'zh-TW') {
    return {
      btnTitle: '關於 KuroCat-2K / 回饋建議',
      title: 'KuroCat-2K · 開源二次開發版',
      sub: '基於 qianyiai/KuroCat 二次開發 · 獨立維護',
      ghBtn: '⭐ GitHub 倉庫 (KuroCat-2K) ↗',
      discBtn: '💬 問題回饋 / Issues ↗',
      upstreamBtn: '🙏 原專案 qianyiai/KuroCat ↗',
    };
  }
  const byOverseas: Record<string, FollowPopoverCopy> = {
    'ja-JP': {
      btnTitle: 'KuroCat-2K について / フィードバック',
      title: 'KuroCat-2K (Community Fork)',
      sub: 'qianyiai/KuroCat をベースに二次開発',
      ghBtn: '⭐ GitHub (KuroCat-2K) ↗',
      discBtn: '💬 Issues / フィードバック ↗',
      upstreamBtn: '🙏 元プロジェクト qianyiai/KuroCat ↗',
    },
    'ko-KR': {
      btnTitle: 'KuroCat-2K 정보 / 피드백',
      title: 'KuroCat-2K (Community Fork)',
      sub: 'qianyiai/KuroCat 기반 포크',
      ghBtn: '⭐ GitHub (KuroCat-2K) ↗',
      discBtn: '💬 Issues / 피드백 ↗',
      upstreamBtn: '🙏 원본 프로젝트 qianyiai/KuroCat ↗',
    },
    'es-ES': {
      btnTitle: 'Acerca de KuroCat-2K / Feedback',
      title: 'KuroCat-2K (Community Fork)',
      sub: 'Basado en qianyiai/KuroCat (MIT)',
      ghBtn: '⭐ GitHub (KuroCat-2K) ↗',
      discBtn: '💬 Issues / Feedback ↗',
      upstreamBtn: '🙏 Proyecto original qianyiai/KuroCat ↗',
    },
    'pt-BR': {
      btnTitle: 'Sobre KuroCat-2K / Feedback',
      title: 'KuroCat-2K (Community Fork)',
      sub: 'Baseado em qianyiai/KuroCat (MIT)',
      ghBtn: '⭐ GitHub (KuroCat-2K) ↗',
      discBtn: '💬 Issues / Feedback ↗',
      upstreamBtn: '🙏 Projeto original qianyiai/KuroCat ↗',
    },
    'ru-RU': {
      btnTitle: 'О KuroCat-2K / Обратная связь',
      title: 'KuroCat-2K (Community Fork)',
      sub: 'Форк на базе qianyiai/KuroCat (MIT)',
      ghBtn: '⭐ GitHub (KuroCat-2K) ↗',
      discBtn: '💬 Issues / Обратная связь ↗',
      upstreamBtn: '🙏 Оригинал qianyiai/KuroCat ↗',
    },
    'de-DE': {
      btnTitle: 'Über KuroCat-2K / Feedback',
      title: 'KuroCat-2K (Community Fork)',
      sub: 'Fork basierend auf qianyiai/KuroCat (MIT)',
      ghBtn: '⭐ GitHub (KuroCat-2K) ↗',
      discBtn: '💬 Issues / Feedback ↗',
      upstreamBtn: '🙏 Originalprojekt qianyiai/KuroCat ↗',
    },
    'ar-EG': {
      btnTitle: 'حول KuroCat-2K / اقتراحات',
      title: 'KuroCat-2K (Community Fork)',
      sub: 'نسخة مطورة من qianyiai/KuroCat (MIT)',
      ghBtn: '⭐ GitHub (KuroCat-2K) ↗',
      discBtn: '💬 Issues / الملاحظات ↗',
      upstreamBtn: '🙏 المشروع الأصلي qianyiai/KuroCat ↗',
    },
  };
  return (
    byOverseas[loc] ?? {
      btnTitle: 'About KuroCat-2K / Feedback',
      title: 'KuroCat-2K (Community Fork)',
      sub: 'Fork based on qianyiai/KuroCat (MIT)',
      ghBtn: '⭐ GitHub (KuroCat-2K) ↗',
      discBtn: '💬 Issues / Feedback ↗',
      upstreamBtn: '🙏 Upstream qianyiai/KuroCat ↗',
    }
  );
}

function clearFollowHoverTimers(): void {
  if (followHoverOpenTimer !== null) {
    window.clearTimeout(followHoverOpenTimer);
    followHoverOpenTimer = null;
  }
  if (followHoverCloseTimer !== null) {
    window.clearTimeout(followHoverCloseTimer);
    followHoverCloseTimer = null;
  }
}

function positionHeaderPopoverCaret(triggerEl: HTMLElement | null, popoverEl: HTMLElement | null): void {
  if (!triggerEl || !popoverEl) return;
  const popWidth = popoverEl.offsetWidth;
  if (popWidth <= 0) return;
  const btnRect = triggerEl.getBoundingClientRect();
  if (btnRect.width <= 0) return;
  const parentEl = (popoverEl.offsetParent as HTMLElement | null) || document.documentElement;
  const parentRect = parentEl.getBoundingClientRect();
  const popLeft = parentRect.left + popoverEl.offsetLeft;
  const centerX = btnRect.left + btnRect.width / 2 - popLeft - 4.5;
  const clamped = Math.max(14, Math.min(popWidth - 23, centerX));
  popoverEl.style.setProperty('--caret-left', `${clamped.toFixed(1)}px`);
}

function positionFollowPopoverCaret(): void {
  positionHeaderPopoverCaret(btnHeaderFollowEl, followPopoverEl);
}

function syncFollowPopoverUI(): void {
  const copy = getFollowPopoverCopy();
  if (btnHeaderFollowEl) {
    btnHeaderFollowEl.title = copy.btnTitle;
    btnHeaderFollowEl.setAttribute('aria-label', copy.btnTitle);
  }
  if (followPopoverEl) {
    followPopoverEl.setAttribute('aria-label', copy.title);
  }
  if (followPopoverTitleEl) followPopoverTitleEl.textContent = copy.title;
  if (followPopoverSubEl) followPopoverSubEl.textContent = copy.sub;
  if (followPopoverEnEl) followPopoverEnEl.classList.remove('hidden');
  if (btnFollowOpenGhEl) btnFollowOpenGhEl.textContent = copy.ghBtn;
  if (btnFollowOpenDiscEl) btnFollowOpenDiscEl.textContent = copy.discBtn;
  if (btnFollowOpenUpstreamEl) btnFollowOpenUpstreamEl.textContent = copy.upstreamBtn;
}

function clearVolumeHoverTimers(): void {
  if (volumeHoverOpenTimer !== null) {
    window.clearTimeout(volumeHoverOpenTimer);
    volumeHoverOpenTimer = null;
  }
  if (volumeHoverCloseTimer !== null) {
    window.clearTimeout(volumeHoverCloseTimer);
    volumeHoverCloseTimer = null;
  }
}

function positionVolumePopoverCaret(): void {
  positionHeaderPopoverCaret(btnHeaderMuteEl, volumePopoverEl);
}

function setVolumePopoverState(open: boolean, pinned?: boolean): void {
  if (open && (followPopoverOpen || followPopoverPinned)) {
    closeFollowPopover();
  }
  volumePopoverOpen = open;
  if (typeof pinned === 'boolean') {
    volumePopoverPinned = pinned;
  } else if (!open) {
    volumePopoverPinned = false;
  }
  if (volumePopoverEl) {
    volumePopoverEl.classList.toggle('is-hidden', !volumePopoverOpen);
    volumePopoverEl.setAttribute('aria-hidden', String(!volumePopoverOpen));
  }
  if (btnHeaderMuteEl) {
    btnHeaderMuteEl.classList.toggle('is-volume-open', volumePopoverOpen || volumePopoverPinned);
    btnHeaderMuteEl.setAttribute('aria-expanded', String(volumePopoverOpen));
  }
  if (volumePopoverOpen) {
    positionVolumePopoverCaret();
  }
}

function closeVolumePopover(): void {
  clearVolumeHoverTimers();
  if (volumePopoverOpen || volumePopoverPinned) {
    setVolumePopoverState(false, false);
  }
}

function setFollowPopoverState(open: boolean, pinned?: boolean): void {
  if (open && (volumePopoverOpen || volumePopoverPinned)) {
    closeVolumePopover();
  }
  followPopoverOpen = open;
  if (typeof pinned === 'boolean') {
    followPopoverPinned = pinned;
  } else if (!open) {
    followPopoverPinned = false;
  }
  if (followPopoverEl) {
    followPopoverEl.classList.toggle('is-hidden', !followPopoverOpen);
    followPopoverEl.setAttribute('aria-hidden', String(!followPopoverOpen));
  }
  if (btnHeaderFollowEl) {
    btnHeaderFollowEl.classList.toggle('is-follow-active', followPopoverOpen || followPopoverPinned);
    btnHeaderFollowEl.setAttribute('aria-expanded', String(followPopoverOpen));
  }
  if (followPopoverOpen) {
    positionFollowPopoverCaret();
  }
}

function closeFollowPopover(): void {
  clearFollowHoverTimers();
  if (followPopoverOpen || followPopoverPinned) {
    setFollowPopoverState(false, false);
  }
}
const tailModeBadgeEl = document.getElementById('tail-mode-badge') as HTMLSpanElement;
const tailKeysCountEl = document.getElementById('tail-keys-count') as HTMLSpanElement;
const treatFedBadgeEl = document.getElementById('treat-fed-badge') as HTMLSpanElement | null;
const btnOpenTailPickerEl = document.getElementById('btn-open-tail-picker') as HTMLButtonElement | null;
const langSelectEl = document.getElementById('lang-select') as HTMLSelectElement | null;
const petStatusBannerEl = document.getElementById('pet-status-banner') as HTMLDivElement | null;
const petStatusTextEl = document.getElementById('pet-status-text') as HTMLSpanElement | null;
const btnPetStatusRestoreEl = document.getElementById('btn-pet-status-restore') as HTMLButtonElement | null;
const displaySelectRowEl = document.getElementById('display-select-row') as HTMLDivElement | null;
const displaySelectEl = document.getElementById('display-select') as HTMLSelectElement | null;
const btnHeaderAdminEl = document.getElementById('btn-header-admin') as HTMLButtonElement | null;
const btnFooterAdminEl = document.getElementById('btn-footer-admin') as HTMLButtonElement | null;
const footerAdminLabelEl = document.getElementById('footer-admin-label') as HTMLSpanElement | null;
const sysAdminBannerEl = document.getElementById('sys-admin-banner') as HTMLDivElement | null;
const swAutostartEl = document.getElementById('sw-autostart') as HTMLButtonElement | null;
const autostartAdminWrapEl = document.getElementById('autostart-admin-wrap') as HTMLDivElement | null;
const swAutostartAdminEl = document.getElementById('sw-autostart-admin') as HTMLButtonElement | null;
const btnMacInputDiagEl = document.getElementById('btn-mac-input-diag') as HTMLButtonElement | null;
const macInputDiagLabelEl = document.getElementById('mac-input-diag-label') as HTMLSpanElement | null;
const btnHeaderLockEl = document.getElementById('btn-header-lock') as HTMLButtonElement | null;
const mcpCardBodyEl = document.getElementById('mcp-card-body') as HTMLDivElement | null;
const companionCardBodyEl = document.getElementById('companion-card-body') as HTMLDivElement | null;
const obsCardBodyEl = document.getElementById('obs-card-body') as HTMLDivElement | null;
const obsPortPillEl = document.getElementById('obs-port-pill') as HTMLSpanElement | null;
const liveCardBodyEl = document.getElementById('live-card-body') as HTMLDivElement | null;
const streamPaneObsEl = document.getElementById('stream-pane-obs') as HTMLDivElement | null;
const streamPaneLiveEl = document.getElementById('stream-pane-live') as HTMLDivElement | null;
let activeStreamTab: 'obs' | 'live' = 'obs';
let streamTabUserSelected = false;
const btnCheckUpdateEl = document.getElementById('btn-check-update') as HTMLButtonElement | null;
const btnUpdateChangelogEl = document.getElementById('btn-update-changelog') as HTMLButtonElement | null;
const lockKbdEl = document.getElementById('lock-kbd') as HTMLElement | null;
const emotionHotkeysKbdEl = document.getElementById('emotion-hotkeys-kbd') as HTMLElement | null;
const btnPauseHotkeyEl = document.getElementById('btn-pause-hotkey') as HTMLButtonElement | null;
const btnPauseHotkeyClearEl = document.getElementById('btn-pause-hotkey-clear') as HTMLButtonElement | null;
const pauseHotkeyHintEl = document.getElementById('pause-hotkey-hint') as HTMLDivElement | null;
const btnHudHotkeyEl = document.getElementById('btn-hud-hotkey') as HTMLButtonElement | null;
const btnHudHotkeyClearEl = document.getElementById('btn-hud-hotkey-clear') as HTMLButtonElement | null;
const hudHotkeyHintEl = document.getElementById('hud-hotkey-hint') as HTMLDivElement | null;
const hudHotkeyWrapEl = document.getElementById('hud-hotkey-wrap') as HTMLDivElement | null;
const btnHudHotkeyToggleEl = document.getElementById('btn-hud-hotkey-toggle') as HTMLButtonElement | null;
const nameTagSwitch = document.querySelector<HTMLInputElement>('#nametag-enabled');
const nameTagRowEl = document.getElementById('nametag-row') as HTMLDivElement | null;
const nameTagInputEl = document.getElementById('nametag-input') as HTMLInputElement | null;
const nameTagClearBtnEl = document.getElementById('nametag-clear-btn') as HTMLButtonElement | null;
const nameTagMatRowEl = document.getElementById('nametag-mat-row') as HTMLDivElement | null;

const tabFishingLiveDotEl = document.getElementById('tab-fishing-live-dot') as HTMLSpanElement | null;
const crownRowLabelEl = document.getElementById('crown-row-label') as HTMLSpanElement | null;
const crownRowEl = document.getElementById('crown-row') as HTMLDivElement | null;
const crownLockBadgeEl = document.getElementById('crown-lock-badge') as HTMLSpanElement | null;
const swWearCrownEl = document.getElementById('sw-wear-crown') as HTMLButtonElement | null;
const diamondCrownRowEl = document.getElementById('diamond-crown-row') as HTMLDivElement | null;
const diamondCrownRowLabelEl = document.getElementById('diamond-crown-row-label') as HTMLSpanElement | null;
const swWearDiamondCrownEl = document.getElementById('sw-wear-diamond-crown') as HTMLButtonElement | null;
const twinCrownRowEl = document.getElementById('twin-crown-row') as HTMLDivElement | null;
const twinCrownRowLabelEl = document.getElementById('twin-crown-row-label') as HTMLSpanElement | null;
const swWearTwinCrownEl = document.getElementById('sw-wear-twin-crown') as HTMLButtonElement | null;
const santaHatRowEl = document.getElementById('santa-hat-row') as HTMLDivElement | null;
const santaHatRowLabelEl = document.getElementById('santa-hat-row-label') as HTMLSpanElement | null;
const swWearSantaHatEl = document.getElementById('sw-wear-santa-hat') as HTMLButtonElement | null;
const christmasScarfRowEl = document.getElementById('christmas-scarf-row') as HTMLDivElement | null;
const christmasScarfRowLabelEl = document.getElementById(
  'christmas-scarf-row-label',
) as HTMLSpanElement | null;
const swWearChristmasScarfEl = document.getElementById(
  'sw-wear-christmas-scarf',
) as HTMLButtonElement | null;

let knittingState: KnittingPersistedState = loadKnittingPersisted();
const knittingChannel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('kurocat-knitting-v1') : null;

function refreshKnittingStateFromStorage(): void {
  knittingState = mergeKnittingPersisted(knittingState, loadKnittingPersisted());
  syncSantaHatUI();
  syncInteractCollapseUI();
}

if (knittingChannel) {
  knittingChannel.onmessage = (ev) => {
    const msg = ev.data as { type?: string; state?: unknown } | null;
    if (msg?.type === 'set-state' && msg.state) {
      knittingState = mergeKnittingPersisted(knittingState, msg.state);
      syncSantaHatUI();
      syncInteractCollapseUI();
    }
  };
}
let visitDrawerInitialized = false;
let visitDrawerReportedOpen = false;
let matchStatsPollTimer: number | null = null;
let lastMatchStatsReqAt = 0;

function shouldPollMatchStats(): boolean {
  if (!visitDrawerInitialized || !visitDrawerReportedOpen) return false;
  if (document.hidden || activeTab !== 'visit') return false;
  const hasGuest = Boolean(
    lastMenuVisitSnap &&
      (lastMenuVisitSnap.phase === 'visiting' || lastMenuVisitSnap.phase === 'peeking'),
  );
  return !hasGuest && visitSubTab === 'match';
}

function stopMatchStatsPolling(): void {
  if (matchStatsPollTimer !== null) {
    window.clearInterval(matchStatsPollTimer);
    matchStatsPollTimer = null;
  }
}

function syncMatchStatsPolling(forceImmediate = false): void {
  if (!shouldPollMatchStats()) {
    stopMatchStatsPolling();
    return;
  }
  const now = Date.now();
  if (matchStatsPollTimer === null || (forceImmediate && now - lastMatchStatsReqAt >= 1500)) {
    lastMatchStatsReqAt = now;
    void sendVisitMenuCmd({ action: 'request-match-stats' });
  }
  if (matchStatsPollTimer === null) {
    matchStatsPollTimer = window.setInterval(() => {
      if (!shouldPollMatchStats()) {
        stopMatchStatsPolling();
        return;
      }
      lastMatchStatsReqAt = Date.now();
      void sendVisitMenuCmd({ action: 'request-match-stats' });
    }, 5000);
  }
}

function syncVisitDrawerOpenState(open: boolean): void {
  if (!visitDrawerInitialized) return;
  if (visitDrawerReportedOpen === open) {
    syncMatchStatsPolling();
    return;
  }
  visitDrawerReportedOpen = open;
  void sendVisitMenuCmd({ action: open ? 'visit-drawer-open' : 'visit-drawer-close' });
  syncMatchStatsPolling(open);
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key === KNITTING_STORAGE_KEY) {
      refreshKnittingStateFromStorage();
    }
  });
  window.addEventListener('focus', () => {
    refreshKnittingStateFromStorage();
    if (!document.hidden && activeTab === 'visit') {
      syncVisitDrawerOpenState(true);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      volumeSliderDragging = false;
      closeFollowPopover();
      closeVolumePopover();
      flushCurrentTabScroll();
      syncVisitDrawerOpenState(false);
    } else {
      refreshKnittingStateFromStorage();
      if (activeTab === 'visit') {
        syncVisitDrawerOpenState(true);
      }
    }
  });
  window.addEventListener('beforeunload', () => {
    flushCurrentTabScroll();
  });
  window.addEventListener('pagehide', () => {
    flushCurrentTabScroll();
    syncVisitDrawerOpenState(false);
  });
}

function broadcastKnittingState(state: KnittingPersistedState): void {
  const merged = mergeKnittingPersisted(loadKnittingPersisted(), state);
  knittingState = merged;
  saveKnittingPersisted(merged);
  try {
    knittingChannel?.postMessage({ type: 'set-state', state: merged });
  } catch {
    // ignore closed channel
  }
}

function syncSantaHatUI(): void {
  const unlocked = Boolean(knittingState.santaHatUnlocked);
  const scarfUnlocked = Boolean(knittingState.christmasScarfUnlocked);
  const isNaiwa = settings.catBreed === 'naiwa';
  const isNonCat = isNonCatBreedId(settings.catBreed);
  // Keep handmade knitwear completely hidden (surprise!) until the cat finishes knitting each item.
  const label = t('menu.santa_hat_label');
  if (santaHatRowLabelEl) santaHatRowLabelEl.textContent = label;
  if (swWearSantaHatEl) swWearSantaHatEl.setAttribute('aria-label', label);

  if (santaHatRowEl) {
    santaHatRowEl.classList.toggle('hidden', !unlocked);
    santaHatRowEl.title = unlocked ? t('knitting.unlock_bubble') : '';
  }
  if (swWearSantaHatEl) {
    setToggleSwitch('sw-wear-santa-hat', Boolean(unlocked && knittingState.wearSantaHat));
  }

  const scarfLabel = t('menu.christmas_scarf_label');
  if (christmasScarfRowLabelEl) christmasScarfRowLabelEl.textContent = scarfLabel;
  if (swWearChristmasScarfEl) swWearChristmasScarfEl.setAttribute('aria-label', scarfLabel);
  if (christmasScarfRowEl) {
    christmasScarfRowEl.classList.toggle('hidden', !scarfUnlocked || isNonCat);
    christmasScarfRowEl.title = scarfUnlocked ? t('knitting.scarf_unlock_bubble') : '';
  }
  if (swWearChristmasScarfEl) {
    setToggleSwitch(
      'sw-wear-christmas-scarf',
      Boolean(scarfUnlocked && !isNonCat && knittingState.wearChristmasScarf),
    );
  }
  if (isNaiwa) {
    document
      .getElementById('style-card')
      ?.classList.toggle(
        'hidden',
        !fishingState.crownUnlocked &&
          !fishingState.diamondCrownUnlocked &&
          !fishingState.twinCrownUnlocked &&
          !unlocked,
      );
  }
}
const goldRodFishingRowEl = document.getElementById('gold-rod-fishing-row') as HTMLDivElement | null;
const goldRodFishingLabelEl = document.getElementById('gold-rod-fishing-label') as HTMLSpanElement | null;
const swUseGoldRodFishingEl = document.getElementById('sw-use-gold-rod-fishing') as HTMLButtonElement | null;
const diamondRodFishingRowEl = document.getElementById('diamond-rod-fishing-row') as HTMLDivElement | null;
const diamondRodFishingLabelEl = document.getElementById('diamond-rod-fishing-label') as HTMLSpanElement | null;
const swUseDiamondRodFishingEl = document.getElementById('sw-use-diamond-rod-fishing') as HTMLButtonElement | null;
const fishingCardEl = document.getElementById('fishing-card') as HTMLElement | null;
const fishingCardTitleEl = document.getElementById('fishing-card-title') as HTMLSpanElement | null;
const fishingCastsBadgeEl = document.getElementById('fishing-casts-badge') as HTMLSpanElement | null;
const fishRuleLabelEl = document.getElementById('fish-rule-label') as HTMLSpanElement | null;
const btnFishRuleCasualEl = document.getElementById('btn-fishrule-casual') as HTMLButtonElement | null;
const btnFishRuleFocusEl = document.getElementById('btn-fishrule-focus') as HTMLButtonElement | null;
const fishingModeHintEl = document.getElementById('fishing-mode-hint') as HTMLDivElement | null;
const fishingProgressBoxEl = document.getElementById('fishing-progress-box') as HTMLDivElement | null;
const menuTypingFillEl = document.getElementById('menu-typing-fill') as HTMLDivElement | null;
const menuTypingTextEl = document.getElementById('menu-typing-text') as HTMLSpanElement | null;
const menuTypingPrivacyEl = document.getElementById('menu-typing-privacy') as HTMLSpanElement | null;
const btnToggleFishingEl = document.getElementById('btn-toggle-fishing') as HTMLButtonElement | null;
const btnToggleFishingLabelEl = document.getElementById('btn-toggle-fishing-label') as HTMLSpanElement | null;
const fishReelLabelEl = document.getElementById('fish-reel-label') as HTMLSpanElement | null;
const btnFishReelBarEl = document.getElementById('btn-fishreel-bar') as HTMLButtonElement | null;
const btnFishReelWheelEl = document.getElementById('btn-fishreel-wheel') as HTMLButtonElement | null;
const fishPlayLabelEl = document.getElementById('fish-play-label') as HTMLSpanElement | null;
const btnFishPlayCompanionEl = document.getElementById('btn-fishplay-companion') as HTMLButtonElement | null;
const btnFishPlayManualEl = document.getElementById('btn-fishplay-manual') as HTMLButtonElement | null;
const dexPillDrumstickEl = document.getElementById('dex-pill-drumstick') as HTMLSpanElement | null;
const dexPillSalmonEl = document.getElementById('dex-pill-salmon') as HTMLSpanElement | null;
const dexPillLobsterEl = document.getElementById('dex-pill-lobster') as HTMLSpanElement | null;
const fishDexStripEl = document.getElementById('menu-fish-dex-strip') as HTMLDivElement | null;
const dexPillCrownEl = document.getElementById('dex-pill-crown') as HTMLSpanElement | null;
const dexPillDiamondCrownEl = document.getElementById('dex-pill-diamond-crown') as HTMLSpanElement | null;
const dexPillTwinCrownEl = document.getElementById('dex-pill-twin-crown') as HTMLSpanElement | null;
const swAquariumEnabledEl = document.getElementById('sw-aquarium-enabled') as HTMLButtonElement | null;
let aquariumEnabled = true;
const treatCardTitleEl = document.getElementById('treat-card-title') as HTMLSpanElement | null;
const treatLabelLobsterEl = document.getElementById('treat-label-lobster') as HTMLSpanElement | null;
const treatMetaChickenEl = document.getElementById('treat-meta-chicken') as HTMLSpanElement | null;
const treatMetaSalmonEl = document.getElementById('treat-meta-salmon') as HTMLSpanElement | null;
const treatMetaLobsterEl = document.getElementById('treat-meta-lobster') as HTMLSpanElement | null;
const btnFeedTreatEl = document.getElementById('btn-feed-treat') as HTMLButtonElement | null;
const btnFeedTreatLabelEl = document.getElementById('btn-feed-treat-label') as HTMLSpanElement | null;
const wardrobeCurrentCharEl = document.getElementById('wardrobe-current-char') as HTMLDivElement | null;
const interactVisitLockToastEl = document.getElementById('interact-visit-lock-toast') as HTMLDivElement | null;
let interactVisitLockToastTimer: number | null = null;
const tileModeFishingEl = document.getElementById('tile-mode-fishing') as HTMLDivElement | null;
const btnTileFishingEl = document.getElementById('btn-tile-fishing') as HTMLButtonElement | null;
const tileFishingTitleEl = document.getElementById('tile-fishing-title') as HTMLSpanElement | null;
const tileFishingSubEl = document.getElementById('tile-fishing-sub') as HTMLSpanElement | null;
const tileModeTeaserWandEl = document.getElementById('tile-mode-teaser-wand') as HTMLDivElement | null;
const btnTileTeaserWandEl = document.getElementById('btn-tile-teaser-wand') as HTMLButtonElement | null;
const tileTeaserWandTitleEl = document.getElementById('tile-teaser-wand-title') as HTMLSpanElement | null;
const tileTeaserWandSubEl = document.getElementById('tile-teaser-wand-sub') as HTMLSpanElement | null;
let teaserWandState: TeaserWandSnapshot = {
  ...createDefaultTeaserWandSnapshot(),
  hideHud: true,
};
const tileModeTreatEl = document.getElementById('tile-mode-treat') as HTMLDivElement | null;
const btnTileTreatEl = document.getElementById('btn-tile-treat') as HTMLButtonElement | null;
const tileTreatSubEl = document.getElementById('tile-treat-sub') as HTMLSpanElement | null;
const tileModePianoEl = document.getElementById('tile-mode-piano') as HTMLDivElement | null;
const btnTilePianoEl = document.getElementById('btn-tile-piano') as HTMLButtonElement | null;
const tilePianoTitleEl = document.getElementById('tile-piano-title') as HTMLSpanElement | null;
const tilePianoSubEl = document.getElementById('tile-piano-sub') as HTMLSpanElement | null;
const btnPianoDockPinEl = document.getElementById('btn-piano-dock-pin') as HTMLButtonElement | null;
const tileModeCompanionEl = document.getElementById('tile-mode-companion') as HTMLDivElement | null;
const btnTileCompanionEl = document.getElementById('btn-tile-companion') as HTMLButtonElement | null;
const tileCompanionSubEl = document.getElementById('tile-companion-sub') as HTMLSpanElement | null;
const CAFE_ACTIVE_STORAGE_KEY = 'kurocat_cafe_active_v1';
let cafeActive = (() => {
  try {
    return localStorage.getItem(CAFE_ACTIVE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
})();
let cafeTodayCups = 0;
const PIANO_ACTIVE_STORAGE_KEY = 'kurocat_piano_active_v1';
let pianoActive = (() => {
  try {
    return localStorage.getItem(PIANO_ACTIVE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
})();
let pianoPieceTitle = '';
const treatSummaryPillEl = document.getElementById('treat-summary-pill') as HTMLSpanElement | null;
const styleSummaryPillEl = document.getElementById('style-summary-pill') as HTMLSpanElement | null;
const displaySummaryPillEl = document.getElementById('display-summary-pill') as HTMLSpanElement | null;
const sysSumInputEl = document.getElementById('sys-sum-input') as HTMLSpanElement | null;
const sysSumAudioEl = document.getElementById('sys-sum-audio') as HTMLSpanElement | null;
const sysSumVisualEl = document.getElementById('sys-sum-visual') as HTMLSpanElement | null;
const sysSumPrivacyEl = document.getElementById('sys-sum-privacy') as HTMLSpanElement | null;
const sysSumStreamEl = document.getElementById('sys-sum-stream') as HTMLSpanElement | null;
const sysSumMcpEl = document.getElementById('sys-sum-mcp') as HTMLSpanElement | null;
const sysSumMaintEl = document.getElementById('sys-sum-maint') as HTMLSpanElement | null;
const breedSubtabsEl = document.getElementById('breed-subtabs') as HTMLDivElement | null;
const importedSkinsWrapMenuEl = document.getElementById('inline-imported-skins-wrap') as HTMLDivElement | null;
const breedHandoverDividerEl = document.querySelector<HTMLDivElement>(
  '#breed-card-body .breed-handover-divider',
);
const breedHandoverRowEl = document.querySelector<HTMLDivElement>(
  '#breed-card-body .breed-handover-row',
);
const accSubtabsEl = document.getElementById('acc-subtabs') as HTMLDivElement | null;
const accPaneBaseEl = document.getElementById('acc-pane-base') as HTMLDivElement | null;
const accPanePlazaEl = document.getElementById('inline-plaza-acc-section') as HTMLDivElement | null;

const STANDALONE_HOTKEY_CODES = new Set([
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'Pause', 'ScrollLock',
]);

function normalizeKeyboardEventToPauseHotkey(e: KeyboardEvent): string | null {
  const code = e.code || '';
  if (
    !code ||
    code.startsWith('Control') ||
    code.startsWith('Alt') ||
    code.startsWith('Shift') ||
    code.startsWith('Meta') ||
    code === 'OSLeft' ||
    code === 'OSRight'
  ) {
    return null;
  }

  let keyPart: string | null = null;
  if (/^Key[A-Z]$/.test(code)) {
    keyPart = code.slice(3);
  } else if (/^Digit[0-9]$/.test(code)) {
    keyPart = code.slice(5);
  } else if (/^F([1-9]|1[0-2])$/.test(code)) {
    keyPart = code;
  } else if (
    code === 'Pause' ||
    code === 'ScrollLock' ||
    code === 'Insert' ||
    code === 'Delete' ||
    code === 'Home' ||
    code === 'End' ||
    code === 'PageUp' ||
    code === 'PageDown' ||
    code === 'Space' ||
    code === 'Backquote' ||
    code === 'Minus' ||
    code === 'Equal' ||
    code === 'BracketLeft' ||
    code === 'BracketRight' ||
    code === 'Semicolon' ||
    code === 'Quote' ||
    code === 'Comma' ||
    code === 'Period' ||
    code === 'Slash' ||
    code === 'Backslash'
  ) {
    keyPart = code;
  }
  if (!keyPart) return null;

  const hasCtrl = e.ctrlKey || e.metaKey;
  const hasAlt = e.altKey;
  const hasShift = e.shiftKey;
  if (!STANDALONE_HOTKEY_CODES.has(keyPart) && !hasCtrl && !hasAlt && !hasShift) {
    return null;
  }

  const parts: string[] = [];
  if (hasCtrl) parts.push('Ctrl');
  if (hasAlt) parts.push('Alt');
  if (hasShift) parts.push('Shift');
  parts.push(keyPart);
  return parts.join('+');
}

function renderPauseHotkeyUI(): void {
  const spec = (settings.pauseHotkey ?? '').trim();
  if (btnPauseHotkeyEl) {
    btnPauseHotkeyEl.classList.toggle('is-recording', recordingPauseHotkey);
    btnPauseHotkeyEl.classList.toggle('is-unset', !recordingPauseHotkey && !spec);
    btnPauseHotkeyEl.classList.toggle(
      'is-conflict',
      !recordingPauseHotkey && Boolean(spec) && pauseHotkeyStatus === 'conflict',
    );
    if (recordingPauseHotkey) {
      btnPauseHotkeyEl.textContent = t('menu.pause_hotkey_recording');
    } else if (spec) {
      btnPauseHotkeyEl.textContent = isMacPlatform()
        ? spec.replace(/Ctrl/g, '⌃').replace(/Alt/g, '⌥').replace(/Shift/g, '⇧')
        : spec;
    } else {
      btnPauseHotkeyEl.textContent = t('menu.pause_hotkey_unset');
    }
  }
  if (btnPauseHotkeyClearEl) {
    btnPauseHotkeyClearEl.classList.toggle('hidden', !spec && !recordingPauseHotkey);
    btnPauseHotkeyClearEl.setAttribute('aria-label', t('menu.pause_hotkey_clear'));
  }
  if (pauseHotkeyHintEl) {
    const showConflict = !recordingPauseHotkey && Boolean(spec) && pauseHotkeyStatus === 'conflict';
    pauseHotkeyHintEl.classList.toggle('hidden', !showConflict);
    pauseHotkeyHintEl.textContent = showConflict ? t('menu.pause_hotkey_conflict') : '';
  }
}

function renderHudHotkeyUI(): void {
  const spec = (settings.hudHotkey ?? '').trim();
  if (btnHudHotkeyEl) {
    btnHudHotkeyEl.classList.toggle('is-recording', recordingHudHotkey);
    btnHudHotkeyEl.classList.toggle('is-unset', !recordingHudHotkey && !spec);
    btnHudHotkeyEl.classList.toggle(
      'is-conflict',
      !recordingHudHotkey && Boolean(spec) && hudHotkeyStatus === 'conflict',
    );
    if (recordingHudHotkey) {
      btnHudHotkeyEl.textContent = t('menu.pause_hotkey_recording');
    } else if (spec) {
      btnHudHotkeyEl.textContent = isMacPlatform()
        ? spec.replace(/Ctrl/g, '⌃').replace(/Alt/g, '⌥').replace(/Shift/g, '⇧')
        : spec;
    } else {
      btnHudHotkeyEl.textContent = t('menu.pause_hotkey_unset');
    }
  }
  if (btnHudHotkeyClearEl) {
    btnHudHotkeyClearEl.classList.toggle('hidden', !spec && !recordingHudHotkey);
    btnHudHotkeyClearEl.setAttribute('aria-label', t('menu.pause_hotkey_clear'));
  }
  if (hudHotkeyHintEl) {
    const showConflict = !recordingHudHotkey && Boolean(spec) && hudHotkeyStatus === 'conflict';
    hudHotkeyHintEl.classList.toggle('hidden', !showConflict);
    hudHotkeyHintEl.textContent = showConflict ? t('menu.pause_hotkey_conflict') : '';
  }
  const showHotkeyDrawer =
    settings.desktopHudMode === 'hidden' ||
    hudHotkeyDrawerOpen ||
    recordingHudHotkey ||
    (Boolean(spec) && hudHotkeyStatus === 'conflict');
  if (hudHotkeyWrapEl) {
    hudHotkeyWrapEl.classList.toggle('hidden', !showHotkeyDrawer);
  }
  if (btnHudHotkeyToggleEl) {
    btnHudHotkeyToggleEl.classList.toggle('is-open', showHotkeyDrawer);
    btnHudHotkeyToggleEl.setAttribute('aria-expanded', showHotkeyDrawer ? 'true' : 'false');
  }
}

function syncAppearanceSubtabs(): void {
  const importedCount = getImportedNonPinnedSkinCount();
  const hasImported = importedCount > 0;
  if (hasImported && !breedSubtabUserPicked) {
    const importedIds = getImportedSkinIds();
    const pinnedIds = getPinnedFirstSkinIds();
    const isWearingAdopted = importedIds.has(settings.catBreed) && !pinnedIds.has(settings.catBreed);
    activeBreedSubtab = isWearingAdopted ? 'adopted' : 'builtin';
  }
  const effectiveBreedSubtab: BreedSubtabId = hasImported ? activeBreedSubtab : 'builtin';
  const showingAdopted = hasImported && effectiveBreedSubtab === 'adopted';
  breedSubtabsEl?.classList.toggle('hidden', !hasImported);
  document.querySelectorAll<HTMLButtonElement>('[data-breedsub]').forEach((btn) => {
    const isActive = btn.dataset.breedsub === effectiveBreedSubtab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  importedSkinsWrapMenuEl?.classList.toggle('hidden', !showingAdopted);
  builtinBreedsWrapEl?.classList.toggle('hidden', showingAdopted);
  breedHandoverDividerEl?.classList.toggle('hidden', showingAdopted);
  breedHandoverRowEl?.classList.toggle('hidden', showingAdopted);

  const plazaCount = getCompatiblePlazaAccessoryCount();
  const isNaiwa = settings.catBreed === 'naiwa';
  const naiwaHasBaseGear =
    fishingState.crownUnlocked ||
    fishingState.diamondCrownUnlocked ||
    fishingState.twinCrownUnlocked ||
    knittingState.santaHatUnlocked;
  const showBasePane = !isNaiwa || naiwaHasBaseGear;
  const hasPlaza = plazaCount > 0;
  if (hasPlaza && showBasePane && !accSubtabUserPicked) {
    activeAccSubtab = 'base';
  }
  const effectiveAccSubtab: AccSubtabId = !hasPlaza
    ? 'base'
    : !showBasePane
      ? 'plaza'
      : activeAccSubtab;
  accSubtabsEl?.classList.toggle('hidden', !(hasPlaza && showBasePane));
  document.querySelectorAll<HTMLButtonElement>('[data-accsub]').forEach((btn) => {
    const isActive = btn.dataset.accsub === effectiveAccSubtab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  accPaneBaseEl?.classList.toggle('hidden', !showBasePane || (hasPlaza && effectiveAccSubtab !== 'base'));
  accPanePlazaEl?.classList.toggle('hidden', !hasPlaza || (showBasePane && effectiveAccSubtab !== 'plaza'));
}

function formatBreedPillLabel(cat: CatSkinConfig): string {
  const displayName = localizeBreedName(cat.id, cat.name, cat.builtin);
  const fallbackEmoji = cat.id === 'naiwa' ? '🐸' : cat.id === 'dafeiyu' ? '🐳' : '🐱';
  const emoji = cat.emoji || fallbackEmoji;
  return displayName.startsWith(emoji) ? displayName : `${emoji} ${displayName}`;
}

function formatHeaderCatName(cat: CatSkinConfig): string {
  const emoji = cat.emoji || (cat.id === 'naiwa' ? '🐸' : cat.id === 'dafeiyu' ? '🐳' : '🐱');
  const displayName = localizeBreedName(cat.id, cat.name, cat.builtin);
  const bareName =
    cat.emoji && displayName.startsWith(cat.emoji)
      ? displayName.slice(cat.emoji.length).trimStart()
      : displayName;
  return `${emoji} KuroCat · ${bareName}`;
}

function switchTab(nextTab: MenuTabId, persist = true): void {
  const prevTab = activeTab;
  if (nextTab !== prevTab && tabBodyEl) {
    flushCurrentTabScroll(prevTab);
  }
  activeTab = nextTab;
  if (persist) {
    saveLastMenuTab(nextTab);
  }
  const scrollSeqAtSwitch = userScrollSeq;
  if (nextTab === 'interact') {
    void refreshInlineSkills().then(() => {
      if (activeTab === 'interact' && userScrollSeq === scrollSeqAtSwitch) {
        restoreCurrentTabScroll();
      }
    });
  }
  syncVisitDrawerOpenState(!document.hidden && nextTab === 'visit');
  if (nextTab === 'visit' && visitDrawerInitialized && nextTab !== prevTab) {
    void sendVisitMenuCmd({ action: 'request-state' });
  }
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    const isActive = btn.dataset.tab === activeTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLElement>('[data-tab-panel]').forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.tabPanel !== activeTab);
  });
  restoreCurrentTabScroll();
}

function renderFooterUpdateState(customLabel?: string, ready = false): void {
  const hint = document.getElementById('update-hint');
  const hasUpd = Boolean(cachedUpdateInfo?.hasUpdate);
  const isReady = ready || hasUpd;
  if (btnCheckUpdateEl) {
    btnCheckUpdateEl.classList.toggle('update-ready', isReady);
    if (hasUpd && cachedUpdateInfo) {
      const notesPreview =
        cachedUpdateInfo.releaseNotes && cachedUpdateInfo.releaseNotes.length > 0
          ? cachedUpdateInfo.releaseNotes.join('\n')
          : cachedUpdateInfo.notesSummary || '';
      const verSpan = `v${currentAppVersion} → v${cachedUpdateInfo.latestVersion}`;
      btnCheckUpdateEl.title = notesPreview
        ? `${verSpan}\n${notesPreview}`
        : `${verSpan} · ${t('menu.update_ready', { ver: cachedUpdateInfo.latestVersion })}`;
    } else {
      btnCheckUpdateEl.title = `v${currentAppVersion}`;
    }
  }
  if (btnUpdateChangelogEl) {
    btnUpdateChangelogEl.classList.toggle('hidden', !hasUpd);
    if (hasUpd && cachedUpdateInfo) {
      const baseTitle = t('menu.update_changelog_title', { ver: cachedUpdateInfo.latestVersion });
      const notesPreview =
        cachedUpdateInfo.releaseNotes && cachedUpdateInfo.releaseNotes.length > 0
          ? cachedUpdateInfo.releaseNotes.join('\n')
          : cachedUpdateInfo.notesSummary || '';
      btnUpdateChangelogEl.title = notesPreview ? `${baseTitle}\n${notesPreview}` : baseTitle;
    }
  }
  if (!hint) return;
  if (customLabel) {
    hint.textContent = customLabel;
  } else if (hasUpd && cachedUpdateInfo) {
    hint.textContent = `⬆ v${currentAppVersion}→${cachedUpdateInfo.latestVersion}`;
  } else {
    hint.textContent = t('menu.check_update', { ver: currentAppVersion });
  }
}

function closeMenu(): void {
  closeFollowPopover();
  closeVolumePopover();
  flushCurrentTabScroll();
  syncVisitDrawerOpenState(false);
  void invoke('close_context_menu');
}

function updateDisplaySummaryPill(scaleVal: number, opacityVal: number | undefined): void {
  if (!displaySummaryPillEl) return;
  const isNonCatNow = isNonCatBreedId(settings.catBreed);
  const dimLabel = isNonCatNow
    ? settings.catBreed === 'dafeiyu'
      ? '2D'
      : '3D'
    : settings.renderMode === '2d'
      ? t('menu.render_2d_short')
      : t('menu.render_3d_short');
  const scalePct = Math.round(Math.max(20, Math.min(200, scaleVal * 100)));
  const opacityPct = Math.round(normalizeOpacity(opacityVal) * 100);
  displaySummaryPillEl.textContent =
    opacityPct < 100
      ? `${dimLabel} · ${scalePct}% · ${opacityPct}%`
      : `${dimLabel} · ${scalePct}%`;
}

function updateScaleSliderVisual(scaleVal: number): void {
  const pctNum = Math.round(Math.max(20, Math.min(200, scaleVal * 100)));
  if (scaleSliderEl) {
    scaleSliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (200 - 20)) * 100;
    scaleSliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (scaleValueEl) {
    scaleValueEl.textContent = `${pctNum}%`;
  }
  updateDisplaySummaryPill(scaleVal, settings.opacity);
}

function normalizeOpacity(opacityVal: number | undefined): number {
  if (typeof opacityVal !== 'number' || !Number.isFinite(opacityVal)) return 1;
  const normalized = opacityVal >= 10 && opacityVal <= 100 ? opacityVal / 100 : opacityVal;
  return Math.max(0.2, Math.min(1, normalized));
}

function updateOpacitySliderVisual(opacityVal: number | undefined): void {
  const pctNum = Math.round(normalizeOpacity(opacityVal) * 100);
  if (opacitySliderEl) {
    opacitySliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (100 - 20)) * 100;
    opacitySliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (opacityValueEl) {
    opacityValueEl.textContent = `${pctNum}%`;
  }
  updateDisplaySummaryPill(settings.scale, opacityVal);
}

function normalizeVolume(volumeVal: number | undefined): number {
  if (typeof volumeVal !== 'number' || !Number.isFinite(volumeVal)) return 1;
  const normalized = volumeVal >= 10 && volumeVal <= 100 ? volumeVal / 100 : volumeVal;
  return Math.max(0, Math.min(1, normalized));
}

function updateVolumeSliderVisual(volumeVal: number | undefined, mutedFlag: boolean | undefined): void {
  const norm = normalizeVolume(volumeVal);
  const pctNum = Math.round(norm * 100);
  const effectivelyMuted = Boolean(mutedFlag) || pctNum === 0;
  if (volumeSliderEl) {
    volumeSliderEl.value = String(pctNum);
    volumeSliderEl.style.setProperty('--pct', `${pctNum}%`);
    volumeSliderEl.classList.toggle('is-muted', effectivelyMuted);
  }
  if (headerVolumeSliderEl) {
    headerVolumeSliderEl.value = String(pctNum);
    headerVolumeSliderEl.style.setProperty('--pct', `${pctNum}%`);
    headerVolumeSliderEl.classList.toggle('is-muted', effectivelyMuted);
  }
  if (volumeValueEl) {
    volumeValueEl.textContent = effectivelyMuted ? t('menu.muted_short') : `${pctNum}%`;
    volumeValueEl.classList.toggle('is-muted', effectivelyMuted);
  }
  if (headerVolumeValueEl) {
    headerVolumeValueEl.textContent = effectivelyMuted ? t('menu.muted_short') : `${pctNum}%`;
    headerVolumeValueEl.classList.toggle('is-muted', effectivelyMuted);
  }
  if (btnVolumeMuteEl) {
    btnVolumeMuteEl.classList.toggle('is-muted', effectivelyMuted);
    btnVolumeMuteEl.setAttribute('aria-pressed', effectivelyMuted ? 'true' : 'false');
  }
  if (btnHeaderVolumeMuteEl) {
    btnHeaderVolumeMuteEl.classList.toggle('is-muted', effectivelyMuted);
    btnHeaderVolumeMuteEl.setAttribute('aria-pressed', effectivelyMuted ? 'true' : 'false');
  }
  if (btnHeaderMuteEl) {
    btnHeaderMuteEl.classList.toggle('is-muted', effectivelyMuted);
    btnHeaderMuteEl.setAttribute('aria-pressed', effectivelyMuted ? 'true' : 'false');
  }
  if (sysSumAudioEl) {
    sysSumAudioEl.textContent = effectivelyMuted ? t('menu.muted_short') : `${pctNum}%`;
  }
}

function renderBreedPills(): void {
  if (!breedPillsEl) return;

  const importedIds = getImportedSkinIds();
  const pinnedFirstIds = getPinnedFirstSkinIds();
  // Keep 3D-only builtin companions (e.g. Naiwa) visible in 2D mode too (#292):
  // clicking Naiwa automatically switches back to 3D mode instead of making it vanish.
  const visibleAll = catList;
  const pinnedCats = visibleAll.filter((c) => pinnedFirstIds.has(c.id));
  const regularCats = visibleAll.filter((c) => !importedIds.has(c.id) && !pinnedFirstIds.has(c.id));
  const visibleCats = [...pinnedCats, ...regularCats];
  if (breedCountEl) {
    breedCountEl.textContent = String(visibleAll.length);
  }
  if (breedCardEl) {
    breedCardEl.classList.toggle('is-collapsed', breedCollapsed);
  }
  if (btnBreedCollapseEl) {
    btnBreedCollapseEl.setAttribute('aria-expanded', breedCollapsed ? 'false' : 'true');
  }
  if (builtinBreedsWrapEl) {
    // Nested built-in collapse was removed in v5.2.6; always keep built-in breeds visible when card is expanded.
    builtinBreedsWrapEl.classList.remove('is-collapsed');
  }
  if (builtinBreedsCountEl) {
    builtinBreedsCountEl.textContent = String(visibleCats.length);
  }

  const activeCat = visibleAll.find((c) => c.id === settings.catBreed) ?? visibleAll[0];
  if (breedActivePreviewEl) {
    breedActivePreviewEl.textContent = activeCat ? formatBreedPillLabel(activeCat) : '';
    breedActivePreviewEl.classList.toggle('hidden', !breedCollapsed || !activeCat);
  }

  breedPillsEl.innerHTML = '';

  let activeBtn: HTMLButtonElement | null = null;
  for (const cat of visibleCats) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'breed-pill';
    btn.dataset.breed = cat.id;
    const label = formatBreedPillLabel(cat);
    btn.title = label;

    const swatch = document.createElement('span');
    swatch.className = 'breed-swatch';
    swatch.style.background = cat.furColor || cat.accentColor || '#c8f538';
    btn.appendChild(swatch);

    const text = document.createElement('span');
    text.className = 'breed-pill-label';
    text.textContent = label;
    btn.appendChild(text);

    if (cat.id === 'naiwa' && settings.renderMode === '2d') {
      const badge3d = document.createElement('span');
      badge3d.className = 'breed-3d-tag';
      badge3d.setAttribute('aria-hidden', 'true');
      badge3d.textContent = '3D';
      btn.appendChild(badge3d);
      btn.title = `${label} (3D)`;
    }

    if (cat.builtin === false) {
      const dot = document.createElement('span');
      dot.className = 'breed-custom-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.textContent = '✦';
      btn.appendChild(dot);
    }

    const accent = cat.accentColor || (cat.id === 'ragdoll' ? '#7ac7ff' : '#c8f538');
    btn.style.setProperty('--pill-accent', accent);
    const isActive = cat.id === settings.catBreed;
    btn.classList.toggle('active', isActive);
    if (isActive) activeBtn = btn;
    breedPillsEl.appendChild(btn);
  }

  if (!breedCollapsed && shouldScrollActiveBreed && activeBtn) {
    shouldScrollActiveBreed = false;
    if (!builtinBreedsWrapEl?.classList.contains('hidden') && (menuTabScrollMap.appearance ?? 0) <= 0) {
      requestAnimationFrame(() => {
        activeBtn?.scrollIntoView({ block: 'nearest' });
      });
    }
  }
}

function applyFishingSnapshot(raw: Partial<FishingSnapshot> | null | undefined): void {
  if (!raw || typeof raw !== 'object') return;
  const base = cloneDefaultFishingSnapshot();
  const legacyIngChicken = Math.max(0, Math.floor(Number(raw.ingredients?.chicken ?? 0) || 0));
  const legacyIngSalmon = Math.max(0, Math.floor(Number(raw.ingredients?.salmon ?? 0) || 0));
  const legacyIngLobster = Math.max(0, Math.floor(Number(raw.ingredients?.lobster ?? 0) || 0));
  const ruleMode: FishingRuleMode = normalizeFishingRuleMode(raw.ruleMode, raw.typingCountEnabled);
  const twinCrownUnlocked = Boolean(
    raw.twinCrownUnlocked || Number(raw.dexCounts?.twin_bond_crown ?? 0) > 0,
  );
  const wearTwinCrown = Boolean(twinCrownUnlocked && raw.wearTwinCrown);
  const diamondCrownUnlocked = Boolean(
    raw.diamondCrownUnlocked || Number(raw.dexCounts?.diamond_crown ?? 0) > 0,
  );
  const wearDiamondCrown = Boolean(diamondCrownUnlocked && raw.wearDiamondCrown && !wearTwinCrown);
  const crownUnlocked = Boolean(raw.crownUnlocked || Number(raw.dexCounts?.crown ?? 0) > 0);
  const wearCrown = Boolean(crownUnlocked && raw.wearCrown && !wearDiamondCrown && !wearTwinCrown);
  fishingState = {
    ...base,
    ...raw,
    active: Boolean(raw.active),
    ruleMode,
    playMode: raw.playMode === 'manual' ? 'manual' : 'companion',
    reelMode: raw.reelMode === 'wheel' ? 'wheel' : 'bar',
    sceneId: normalizeFishingSceneId(raw.sceneId),
    typingCountEnabled: ruleMode === 'focus',
    keysPerCast: KEYS_PER_FISHING_CAST,
    typingProgress:
      typeof raw.typingProgress === 'number' && Number.isFinite(raw.typingProgress)
        ? Math.max(0, Math.min(KEYS_PER_FISHING_CAST - 1, Math.floor(raw.typingProgress)))
        : 0,
    typingTotalKeys:
      typeof raw.typingTotalKeys === 'number' && Number.isFinite(raw.typingTotalKeys)
        ? Math.max(0, Math.floor(raw.typingTotalKeys))
        : 0,
    fishingCasts:
      typeof raw.fishingCasts === 'number' && Number.isFinite(raw.fishingCasts)
        ? Math.max(0, Math.floor(raw.fishingCasts))
        : base.fishingCasts,
    caughtCount:
      typeof raw.caughtCount === 'number' && Number.isFinite(raw.caughtCount)
        ? Math.max(0, Math.floor(raw.caughtCount))
        : 0,
    perfectCount:
      typeof raw.perfectCount === 'number' && Number.isFinite(raw.perfectCount)
        ? Math.max(0, Math.floor(raw.perfectCount))
        : 0,
    luckyCastsLeft:
      typeof raw.luckyCastsLeft === 'number' && Number.isFinite(raw.luckyCastsLeft)
        ? Math.max(0, Math.floor(raw.luckyCastsLeft))
        : 0,
    ingredients: {
      chicken: 0,
      salmon: 0,
      lobster: 0,
    },
    treatBag: {
      chicken:
        Math.max(0, Math.floor(Number(raw.treatBag?.chicken ?? base.treatBag.chicken) || 0)) +
        legacyIngChicken,
      salmon:
        Math.max(0, Math.floor(Number(raw.treatBag?.salmon ?? base.treatBag.salmon) || 0)) +
        legacyIngSalmon,
      lobster:
        Math.max(0, Math.floor(Number(raw.treatBag?.lobster ?? base.treatBag.lobster) || 0)) +
        legacyIngLobster,
    },
    crownUnlocked,
    wearCrown,
    goldRodUnlocked: Boolean(
      raw.goldRodUnlocked || raw.crownUnlocked || Number(raw.dexCounts?.crown ?? 0) > 0,
    ),
    useGoldRod:
      Boolean(raw.goldRodUnlocked || raw.crownUnlocked || Number(raw.dexCounts?.crown ?? 0) > 0) &&
      !(
        Boolean(
          raw.diamondRodUnlocked ||
            raw.diamondCrownUnlocked ||
            Number(raw.dexCounts?.diamond_crown ?? 0) > 0,
        ) &&
        (typeof raw.useDiamondRod === 'boolean' ? raw.useDiamondRod : true)
      )
        ? typeof raw.useGoldRod === 'boolean'
          ? raw.useGoldRod
          : true
        : false,
    diamondCrownUnlocked,
    wearDiamondCrown,
    diamondRodUnlocked: Boolean(
      raw.diamondRodUnlocked ||
        raw.diamondCrownUnlocked ||
        Number(raw.dexCounts?.diamond_crown ?? 0) > 0,
    ),
    useDiamondRod: Boolean(
      raw.diamondRodUnlocked ||
        raw.diamondCrownUnlocked ||
        Number(raw.dexCounts?.diamond_crown ?? 0) > 0,
    )
      ? typeof raw.useDiamondRod === 'boolean'
        ? raw.useDiamondRod
        : true
      : false,
    twinCrownUnlocked,
    wearTwinCrown,
    dexCounts: ALL_FISHING_CATCH_IDS.reduce(
      (acc, id) => {
        acc[id] = Math.max(0, Math.floor(Number(raw.dexCounts?.[id] ?? 0) || 0));
        return acc;
      },
      {} as Record<FishingCatchId, number>,
    ),
  };
}

function simulateFishingCommandPreview(cmd: FishingMenuCommand): void {
  switch (cmd.action) {
    case 'start':
      fishingState.active = true;
      break;
    case 'stop':
      fishingState.active = false;
      break;
    case 'set-rule-mode': {
      const next = normalizeFishingRuleMode(cmd.mode);
      fishingState.ruleMode = next;
      fishingState.typingCountEnabled = next === 'focus';
      break;
    }
    case 'set-reel-mode':
      fishingState.reelMode = cmd.mode;
      break;
    case 'set-play-mode':
      fishingState.playMode = cmd.mode;
      break;
    case 'set-scene':
      fishingState.sceneId = normalizeFishingSceneId(cmd.sceneId);
      break;
    case 'set-typing-count': {
      const next: FishingRuleMode = cmd.enabled ? 'focus' : 'casual';
      fishingState.ruleMode = next;
      fishingState.typingCountEnabled = next === 'focus';
      break;
    }
    case 'exchange-treat':
      if (fishingState.ingredients[cmd.flavor] >= 1) {
        fishingState.ingredients[cmd.flavor] -= 1;
        fishingState.treatBag[cmd.flavor] += 1;
      }
      break;
    case 'feed-treat':
      if (isNonCatBreedId(settings.catBreed)) break;
      if (fishingState.treatBag[cmd.flavor] >= 1) {
        fishingState.treatBag[cmd.flavor] -= 1;
        settings.treatFedCount = (settings.treatFedCount ?? 0) + 1;
      } else if (fishingState.ingredients[cmd.flavor] >= 1) {
        fishingState.ingredients[cmd.flavor] -= 1;
        settings.treatFedCount = (settings.treatFedCount ?? 0) + 1;
      }
      break;
    case 'toggle-crown':
      if (fishingState.crownUnlocked) {
        fishingState.wearCrown = typeof cmd.wear === 'boolean' ? cmd.wear : !fishingState.wearCrown;
        if (fishingState.wearCrown) {
          fishingState.wearDiamondCrown = false;
          fishingState.wearTwinCrown = false;
        }
      }
      break;
    case 'toggle-diamond-crown':
      if (fishingState.diamondCrownUnlocked) {
        fishingState.wearDiamondCrown =
          typeof cmd.wear === 'boolean' ? cmd.wear : !fishingState.wearDiamondCrown;
        if (fishingState.wearDiamondCrown) {
          fishingState.wearCrown = false;
          fishingState.wearTwinCrown = false;
        }
      }
      break;
    case 'toggle-twin-crown':
      if (fishingState.twinCrownUnlocked) {
        fishingState.wearTwinCrown =
          typeof cmd.wear === 'boolean' ? cmd.wear : !fishingState.wearTwinCrown;
        if (fishingState.wearTwinCrown) {
          fishingState.wearCrown = false;
          fishingState.wearDiamondCrown = false;
        }
      }
      break;
    case 'toggle-gold-rod':
      if (fishingState.goldRodUnlocked) {
        fishingState.useGoldRod = typeof cmd.use === 'boolean' ? cmd.use : !fishingState.useGoldRod;
        if (fishingState.useGoldRod) fishingState.useDiamondRod = false;
      }
      break;
    case 'toggle-diamond-rod':
      if (fishingState.diamondRodUnlocked) {
        fishingState.useDiamondRod =
          typeof cmd.use === 'boolean' ? cmd.use : !fishingState.useDiamondRod;
        if (fishingState.useDiamondRod) fishingState.useGoldRod = false;
      }
      break;
    case 'summon-test':
      break;
    case 'cafe-start':
      cafeActive = true;
      fishingState.active = false;
      pianoActive = false;
      break;
    case 'cafe-stop':
      cafeActive = false;
      break;
    case 'cafe-toggle':
      cafeActive = !cafeActive;
      if (cafeActive) {
        fishingState.active = false;
        pianoActive = false;
      }
      break;
    case 'piano-start':
      pianoActive = true;
      fishingState.active = false;
      cafeActive = false;
      break;
    case 'piano-stop':
      pianoActive = false;
      break;
    case 'piano-toggle':
      pianoActive = !pianoActive;
      if (pianoActive) {
        fishingState.active = false;
        cafeActive = false;
      }
      break;
  }
}

function isVisitMultiplayerLocked(): boolean {
  return Boolean(
    lastMenuVisitSnap?.room &&
      (lastMenuVisitSnap.phase === 'visiting' || lastMenuVisitSnap.phase === 'peeking'),
  );
}

function getVisitSoloLockSubText(): string {
  const loc = getActiveLocale();
  if (loc === 'zh-TW') return '聯機中 · 請用「✨ 互動」雙人同玩';
  if (loc.toLowerCase().startsWith('zh')) return '联机中 · 请用「✨ 互动」双人同玩';
  return 'In Visit · Use Co-op';
}

function getVisitSoloLockCtaText(): string {
  const loc = getActiveLocale();
  if (loc === 'zh-TW') return '🔒 聯機中 · 請用「✨ 互動」雙人同玩';
  if (loc.toLowerCase().startsWith('zh')) return '🔒 联机中 · 请用「✨ 互动」双人同玩';
  return '🔒 In Visit · Use Co-op';
}

function getVisitSoloLockNoticeText(): string {
  const loc = getActiveLocale();
  if (loc === 'zh-TW') {
    return '🐾 串門聯機中暫不可進入單人玩法，請點擊小貓下方「✨ 互動」發起雙人同玩~';
  }
  if (loc.toLowerCase().startsWith('zh')) {
    return '🐾 串门联机中暂不可进入单人玩法，请点击小猫下方「✨ 互动」发起双人同玩~';
  }
  return '🐾 Solo games are paused during a visit. Tap "✨ Interact" under your cat for Co-op!';
}

function hideSoloGameVisitLockNotice(): void {
  if (interactVisitLockToastTimer !== null) {
    window.clearTimeout(interactVisitLockToastTimer);
    interactVisitLockToastTimer = null;
  }
  if (interactVisitLockToastEl) {
    interactVisitLockToastEl.classList.add('hidden');
    interactVisitLockToastEl.classList.remove('is-pulse');
    interactVisitLockToastEl.textContent = '';
  }
}

function showSoloGameVisitLockNotice(): void {
  if (!interactVisitLockToastEl) return;
  if (interactVisitLockToastTimer !== null) {
    window.clearTimeout(interactVisitLockToastTimer);
    interactVisitLockToastTimer = null;
  }
  interactVisitLockToastEl.textContent = getVisitSoloLockNoticeText();
  interactVisitLockToastEl.classList.remove('hidden', 'is-pulse');
  void interactVisitLockToastEl.offsetWidth;
  interactVisitLockToastEl.classList.add('is-pulse');
  interactVisitLockToastTimer = window.setTimeout(() => {
    interactVisitLockToastTimer = null;
    interactVisitLockToastEl.classList.add('hidden');
    interactVisitLockToastEl.classList.remove('is-pulse');
  }, 4500);
}

async function sendTeaserWandCommand(cmd: TeaserWandMenuCommand): Promise<void> {
  if (
    (cmd.action === 'start' || (cmd.action === 'toggle' && !teaserWandState.active)) &&
    isVisitMultiplayerLocked()
  ) {
    showSoloGameVisitLockNotice();
    return;
  }
  if (!inTauriMode) {
    if (cmd.action === 'start' || (cmd.action === 'toggle' && !teaserWandState.active)) {
      fishingState.active = false;
      teaserWandState = { ...createDefaultTeaserWandSnapshot(), active: true, hideHud: teaserWandState.hideHud };
    } else if (cmd.action === 'set-hide-hud') {
      teaserWandState = { ...teaserWandState, hideHud: Boolean(cmd.hideHud) };
    } else {
      teaserWandState = { ...teaserWandState, active: false };
    }
    syncFishingUI();
    return;
  }
  await invoke('teaser_wand_command_from_menu', { cmd }).catch(() => {});
}

function syncTeaserWandUI(): void {
  const active = Boolean(teaserWandState.active);
  const visitLocked = isVisitMultiplayerLocked() && !active;
  const lockNotice = visitLocked ? getVisitSoloLockNoticeText() : '';
  if (tileModeTeaserWandEl) {
    tileModeTeaserWandEl.classList.toggle('is-active', active);
    tileModeTeaserWandEl.classList.toggle('is-visit-locked', visitLocked);
  }
  if (btnTileTeaserWandEl) {
    btnTileTeaserWandEl.setAttribute('aria-pressed', active ? 'true' : 'false');
    btnTileTeaserWandEl.setAttribute('aria-disabled', visitLocked ? 'true' : 'false');
    btnTileTeaserWandEl.title = lockNotice;
  }
  if (tileTeaserWandTitleEl) {
    tileTeaserWandTitleEl.textContent = active ? '结束逗猫棒' : '玩逗猫棒';
  }
  if (tileTeaserWandSubEl) {
    tileTeaserWandSubEl.textContent = active
      ? `进行中 · 怒气 ${teaserWandState.anger}%`
      : visitLocked
        ? getVisitSoloLockSubText()
        : '全屏逗猫 · 扑中消气';
    tileTeaserWandSubEl.title = lockNotice;
  }
}

async function sendFishingCommand(cmd: FishingMenuCommand): Promise<void> {
  const isSoloStartCmd =
    cmd.action === 'start' ||
    cmd.action === 'feed-treat' ||
    cmd.action === 'cafe-start' ||
    (cmd.action === 'cafe-toggle' && !cafeActive) ||
    cmd.action === 'piano-start' ||
    (cmd.action === 'piano-toggle' && !pianoActive);
  if (isSoloStartCmd && isVisitMultiplayerLocked()) {
    showSoloGameVisitLockNotice();
    return;
  }
  if (!inTauriMode) {
    simulateFishingCommandPreview(cmd);
    syncUI();
    return;
  }
  try {
    await invoke('fishing_command_from_menu', { cmd });
  } catch (err) {
    console.warn('Fishing command failed:', cmd, err);
  }
}

function getTwinCrownLabel(): string {
  const loc = getActiveLocale();
  if (loc === 'zh-TW') return '羈絆貝殼皇冠';
  if (loc.toLowerCase().startsWith('zh')) return '羁绊贝壳皇冠';
  return 'Pearl Shell Crown';
}

function getTwinCrownDexPillText(): string {
  const loc = getActiveLocale();
  if (loc === 'zh-TW') return '🐚 貝殼皇冠';
  if (loc.toLowerCase().startsWith('zh')) return '🐚 贝壳皇冠';
  return '🐚 Pearl Crown';
}

function getTwinCrownDexPillTip(): string {
  const loc = getActiveLocale();
  if (loc === 'zh-TW') return '雙人出海專屬 · 可在小貓頭頂佩戴的珍珠貝殼皇冠';
  if (loc.toLowerCase().startsWith('zh')) return '双人出海专属 · 可在小猫头顶佩戴的珍珠贝壳皇冠';
  return 'Co-op fishing exclusive · Wearable pearl shell crown for your cat';
}

function syncCustomBilingualLabels(): void {
  const crownLabel = t('menu.crown_label');
  if (crownRowLabelEl) crownRowLabelEl.textContent = crownLabel;
  if (swWearCrownEl) swWearCrownEl.setAttribute('aria-label', crownLabel);
  const diamondCrownLabel = t('menu.diamond_crown_label');
  if (diamondCrownRowLabelEl) diamondCrownRowLabelEl.textContent = diamondCrownLabel;
  if (swWearDiamondCrownEl) swWearDiamondCrownEl.setAttribute('aria-label', diamondCrownLabel);
  const twinCrownLabel = getTwinCrownLabel();
  if (twinCrownRowLabelEl) twinCrownRowLabelEl.textContent = twinCrownLabel;
  if (swWearTwinCrownEl) swWearTwinCrownEl.setAttribute('aria-label', twinCrownLabel);
  const goldRodLabel = t('menu.gold_rod_label');
  const goldRodTip = t('menu.gold_rod_tip');
  if (goldRodFishingLabelEl) goldRodFishingLabelEl.textContent = goldRodLabel;
  if (goldRodFishingRowEl) goldRodFishingRowEl.title = goldRodTip;
  if (swUseGoldRodFishingEl) swUseGoldRodFishingEl.setAttribute('aria-label', goldRodLabel);
  const diamondRodLabel = t('menu.diamond_rod_label');
  const diamondRodTip = t('menu.diamond_rod_tip');
  if (diamondRodFishingLabelEl) diamondRodFishingLabelEl.textContent = diamondRodLabel;
  if (diamondRodFishingRowEl) diamondRodFishingRowEl.title = diamondRodTip;
  if (swUseDiamondRodFishingEl) swUseDiamondRodFishingEl.setAttribute('aria-label', diamondRodLabel);
  if (fishingCardTitleEl) fishingCardTitleEl.textContent = t('menu.section_fishing_settings');
  if (fishRuleLabelEl) fishRuleLabelEl.textContent = t('menu.fishing_rule_mode');
  if (btnFishRuleCasualEl) btnFishRuleCasualEl.textContent = t('menu.fishing_rule_casual');
  if (btnFishRuleFocusEl) btnFishRuleFocusEl.textContent = t('menu.fishing_rule_focus');
  if (menuTypingPrivacyEl) menuTypingPrivacyEl.textContent = t('menu.fishing_typing_privacy');
  if (fishReelLabelEl) fishReelLabelEl.textContent = t('menu.fishing_reel_mode');
  if (btnFishReelBarEl) btnFishReelBarEl.textContent = t('menu.fishing_reel_bar');
  if (btnFishReelWheelEl) btnFishReelWheelEl.textContent = t('menu.fishing_reel_wheel');
  if (fishPlayLabelEl) fishPlayLabelEl.textContent = t('menu.fishing_play_mode');
  if (btnFishPlayCompanionEl) btnFishPlayCompanionEl.textContent = t('menu.fishing_play_companion');
  if (btnFishPlayManualEl) btnFishPlayManualEl.textContent = t('menu.fishing_play_manual');
  if (treatCardTitleEl) treatCardTitleEl.textContent = t('menu.section_treat_flavors');
  if (treatLabelLobsterEl) {
    const lobsterLabel = t('menu.treat_flavor_lobster');
    treatLabelLobsterEl.textContent = lobsterLabel;
    const lobsterBtn = treatLabelLobsterEl.closest<HTMLButtonElement>('[data-treatflavor="lobster"]');
    if (lobsterBtn) lobsterBtn.title = lobsterLabel;
  }
}

function syncFishingUI(): void {
  const activeFlavor: FishingTreatFlavor = normalizeTreatFlavor(settings.treatFlavor);
  const visitLocked = isVisitMultiplayerLocked();
  const visitLockSub = visitLocked ? getVisitSoloLockSubText() : '';
  const visitLockCta = visitLocked ? getVisitSoloLockCtaText() : '';
  const visitLockNotice = visitLocked ? getVisitSoloLockNoticeText() : '';

  if (interactVisitLockToastEl && !interactVisitLockToastEl.classList.contains('hidden')) {
    if (!visitLocked) {
      hideSoloGameVisitLockNotice();
    } else {
      interactVisitLockToastEl.textContent = visitLockNotice;
    }
  }

  if (tabFishingLiveDotEl) {
    tabFishingLiveDotEl.classList.toggle(
      'hidden',
      !fishingState.active && !cafeActive && !pianoActive && !teaserWandState.active,
    );
  }
  syncTeaserWandUI();

  if (fishingCardEl) {
    fishingCardEl.classList.remove('hidden');
  }

  // Secret Easter-egg Golden Crown, Diamond Crown & Pearl Shell Twin Bond Crown: completely hidden until actually caught & unlocked!
  const showCrownRow = Boolean(fishingState.crownUnlocked);
  const showDiamondCrownRow = Boolean(fishingState.diamondCrownUnlocked);
  const showTwinCrownRow = Boolean(fishingState.twinCrownUnlocked);
  if (crownRowEl) {
    crownRowEl.classList.toggle('hidden', !showCrownRow);
  }
  if (diamondCrownRowEl) {
    diamondCrownRowEl.classList.toggle('hidden', !showDiamondCrownRow);
  }
  if (twinCrownRowEl) {
    twinCrownRowEl.classList.toggle('hidden', !showTwinCrownRow);
  }
  if (settings.catBreed === 'naiwa') {
    document
      .getElementById('style-card')
      ?.classList.toggle(
        'hidden',
        !showCrownRow &&
          !showDiamondCrownRow &&
          !showTwinCrownRow &&
          !knittingState.santaHatUnlocked,
      );
  }
  syncSantaHatUI();
  if (crownLockBadgeEl) {
    crownLockBadgeEl.classList.add('hidden');
  }
  if (swWearCrownEl) {
    swWearCrownEl.classList.toggle('hidden', !showCrownRow);
    setToggleSwitch('sw-wear-crown', Boolean(fishingState.crownUnlocked && fishingState.wearCrown));
  }
  if (swWearDiamondCrownEl) {
    setToggleSwitch(
      'sw-wear-diamond-crown',
      Boolean(fishingState.diamondCrownUnlocked && fishingState.wearDiamondCrown),
    );
  }
  if (swWearTwinCrownEl) {
    setToggleSwitch(
      'sw-wear-twin-crown',
      Boolean(fishingState.twinCrownUnlocked && fishingState.wearTwinCrown),
    );
  }
  const hasGoldRod = Boolean(fishingState.goldRodUnlocked || fishingState.crownUnlocked);
  const hasDiamondRod = Boolean(
    fishingState.diamondRodUnlocked || fishingState.diamondCrownUnlocked,
  );
  const usingDiamondRod = Boolean(hasDiamondRod && fishingState.useDiamondRod);
  const usingGoldRod = Boolean(hasGoldRod && fishingState.useGoldRod && !usingDiamondRod);
  if (goldRodFishingRowEl) {
    goldRodFishingRowEl.classList.toggle('hidden', !hasGoldRod);
  }
  if (swUseGoldRodFishingEl) {
    setToggleSwitch('sw-use-gold-rod-fishing', usingGoldRod);
  }
  if (diamondRodFishingRowEl) {
    diamondRodFishingRowEl.classList.toggle('hidden', !hasDiamondRod);
  }
  if (swUseDiamondRodFishingEl) {
    setToggleSwitch('sw-use-diamond-rod-fishing', usingDiamondRod);
  }
  if (swAquariumEnabledEl) {
    setToggleSwitch('sw-aquarium-enabled', aquariumEnabled);
  }

  // Fishing rule mode ('casual' unlimited + 10-15s bite vs 'focus' anti-slack 500 inputs = 1 cast)
  const ruleMode: FishingRuleMode = normalizeFishingRuleMode(
    fishingState.ruleMode,
    fishingState.typingCountEnabled,
  );
  const isFocusMode = ruleMode === 'focus';
  const isUnlimited = isFishingUnlimitedCasts({ ruleMode });
  const keysPerCast = Math.max(1, Math.floor(fishingState.keysPerCast || KEYS_PER_FISHING_CAST));

  // Casts badge & mode hint
  const casts = Math.max(0, Math.floor(fishingState.fishingCasts));
  let castsSummaryText = '';
  if (FISHING_UNLIMITED_CASTS_TEST) {
    castsSummaryText = t('menu.fishing_casts_unlimited');
  } else if (isUnlimited) {
    castsSummaryText = t('menu.fishing_casts_casual');
  } else {
    castsSummaryText = t('menu.fishing_casts_left', { count: casts });
  }
  if (fishingCastsBadgeEl) {
    fishingCastsBadgeEl.textContent = castsSummaryText;
    fishingCastsBadgeEl.classList.toggle('is-empty', !FISHING_UNLIMITED_CASTS_TEST && !isUnlimited && casts <= 0);
  }

  // Scheme D Hero Tile 1: Fishing
  const fishingVisitLocked = visitLocked && !fishingState.active;
  if (tileModeFishingEl) {
    tileModeFishingEl.classList.toggle('is-active', fishingState.active);
    tileModeFishingEl.classList.toggle('is-visit-locked', fishingVisitLocked);
  }
  if (btnTileFishingEl) {
    btnTileFishingEl.setAttribute('aria-pressed', fishingState.active ? 'true' : 'false');
    btnTileFishingEl.setAttribute('aria-disabled', fishingVisitLocked ? 'true' : 'false');
    btnTileFishingEl.title = fishingVisitLocked ? visitLockNotice : '';
  }
  if (tileFishingTitleEl) {
    tileFishingTitleEl.textContent = fishingState.active
      ? t('menu.tile_fishing_active')
      : t('menu.tile_fishing_title');
  }
  if (tileFishingSubEl) {
    tileFishingSubEl.textContent = fishingVisitLocked ? visitLockSub : castsSummaryText;
    tileFishingSubEl.title = fishingVisitLocked ? visitLockNotice : '';
  }

  document.querySelectorAll<HTMLButtonElement>('[data-fishrule]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fishrule === ruleMode);
  });
  if (fishingModeHintEl) {
    fishingModeHintEl.textContent = isFocusMode
      ? t('menu.fishing_rule_focus_hint', { keys: keysPerCast })
      : t('menu.fishing_rule_casual_hint');
    fishingModeHintEl.classList.toggle('hidden', !isFocusMode);
  }

  // Input progress bar is automatically enabled & visible in Focus (anti-slack) mode
  if (fishingProgressBoxEl) {
    fishingProgressBoxEl.classList.toggle('hidden', !isFocusMode);
  }
  const prog = Math.max(0, Math.min(keysPerCast, Math.floor(fishingState.typingProgress)));
  const pct = Math.min(100, Math.max(0, (prog / keysPerCast) * 100));
  if (menuTypingFillEl) {
    menuTypingFillEl.style.width = `${pct.toFixed(1)}%`;
  }
  if (menuTypingTextEl) {
    menuTypingTextEl.textContent = t('menu.fishing_typing_progress', {
      progress: prog,
      total: keysPerCast,
    });
  }

  // Primary Fishing CTA
  if (btnToggleFishingEl) {
    btnToggleFishingEl.classList.toggle('is-active', fishingState.active);
    btnToggleFishingEl.classList.toggle('is-visit-locked', fishingVisitLocked);
    btnToggleFishingEl.setAttribute('aria-pressed', fishingState.active ? 'true' : 'false');
    btnToggleFishingEl.setAttribute('aria-disabled', fishingVisitLocked ? 'true' : 'false');
    btnToggleFishingEl.title = fishingVisitLocked ? visitLockNotice : '';
  }
  if (btnToggleFishingLabelEl) {
    btnToggleFishingLabelEl.textContent = fishingState.active
      ? t('menu.fishing_stop_btn')
      : fishingVisitLocked
        ? visitLockCta
        : t('menu.fishing_start_btn');
  }

  // Reel & Play mode segments
  document.querySelectorAll<HTMLButtonElement>('[data-fishreel]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fishreel === fishingState.reelMode);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-fishplay]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fishplay === fishingState.playMode);
  });

  // 4-item Trophy / Dex strip
  const drumstickN = fishingState.dexCounts.drumstick;
  const salmonN = fishingState.dexCounts.salmon;
  const lobsterN = fishingState.dexCounts.lobster;
  if (dexPillDrumstickEl) {
    dexPillDrumstickEl.textContent = t('menu.fishing_dex_drumstick', { count: drumstickN });
    dexPillDrumstickEl.classList.toggle('has-count', drumstickN > 0);
  }
  if (dexPillSalmonEl) {
    dexPillSalmonEl.textContent = t('menu.fishing_dex_salmon', { count: salmonN });
    dexPillSalmonEl.classList.toggle('has-count', salmonN > 0);
  }
  if (dexPillLobsterEl) {
    dexPillLobsterEl.textContent = t('menu.fishing_dex_lobster', { count: lobsterN });
    dexPillLobsterEl.classList.toggle('has-count', lobsterN > 0);
  }
  if (fishDexStripEl) {
    fishDexStripEl.classList.toggle(
      'has-crown',
      Boolean(
        fishingState.crownUnlocked ||
          fishingState.diamondCrownUnlocked ||
          fishingState.twinCrownUnlocked,
      ),
    );
  }
  if (dexPillCrownEl) {
    const hasGoldRod = Boolean(fishingState.goldRodUnlocked || fishingState.crownUnlocked);
    dexPillCrownEl.textContent = hasGoldRod
      ? t('menu.fishing_dex_crown_rod')
      : t('menu.fishing_dex_crown_owned');
    dexPillCrownEl.title = hasGoldRod ? t('menu.fishing_dex_crown_rod_tip') : '';
    dexPillCrownEl.classList.toggle('hidden', !fishingState.crownUnlocked);
    dexPillCrownEl.classList.toggle('is-unlocked', fishingState.crownUnlocked);
  }
  if (dexPillDiamondCrownEl) {
    const hasDiamond = Boolean(fishingState.diamondCrownUnlocked);
    dexPillDiamondCrownEl.textContent = t('menu.fishing_dex_diamond_crown');
    dexPillDiamondCrownEl.title = hasDiamond ? t('menu.diamond_rod_tip') : '';
    dexPillDiamondCrownEl.classList.toggle('hidden', !hasDiamond);
    dexPillDiamondCrownEl.classList.toggle('is-unlocked', hasDiamond);
  }
  if (dexPillTwinCrownEl) {
    const hasTwin = Boolean(fishingState.twinCrownUnlocked);
    dexPillTwinCrownEl.textContent = getTwinCrownDexPillText();
    dexPillTwinCrownEl.title = hasTwin ? getTwinCrownDexPillTip() : '';
    dexPillTwinCrownEl.classList.toggle('hidden', !hasTwin);
    dexPillTwinCrownEl.classList.toggle('is-unlocked', hasTwin);
  }

  // 3-Flavor ready-to-feed cat treat stock (caught fish auto-converts directly)
  const chickenStock = fishingState.treatBag.chicken + fishingState.ingredients.chicken;
  const salmonStock = fishingState.treatBag.salmon + fishingState.ingredients.salmon;
  const lobsterStock = fishingState.treatBag.lobster + fishingState.ingredients.lobster;
  if (treatMetaChickenEl) {
    treatMetaChickenEl.textContent = `×${chickenStock}`;
  }
  if (treatMetaSalmonEl) {
    treatMetaSalmonEl.textContent = `×${salmonStock}`;
  }
  if (treatMetaLobsterEl) {
    treatMetaLobsterEl.textContent = `×${lobsterStock}`;
  }

  // Feed action button (strictly disabled for non-cat characters such as Naiwa & DaFeiYu!)
  const isNonCat = isNonCatBreedId(settings.catBreed);
  const selectedStock = fishingState.treatBag[activeFlavor] + fishingState.ingredients[activeFlavor];
  const canFeed = !isNonCat && selectedStock >= 1;
  const treatVisitLocked = visitLocked && !isNonCat;
  if (btnFeedTreatEl) {
    btnFeedTreatEl.disabled = isNonCat || (!treatVisitLocked && !canFeed);
    btnFeedTreatEl.classList.toggle('is-empty', !treatVisitLocked && !canFeed);
    btnFeedTreatEl.classList.toggle('is-visit-locked', treatVisitLocked);
    btnFeedTreatEl.setAttribute('aria-disabled', isNonCat || treatVisitLocked || !canFeed ? 'true' : 'false');
    btnFeedTreatEl.title = treatVisitLocked ? visitLockNotice : '';
  }
  if (btnFeedTreatLabelEl) {
    btnFeedTreatLabelEl.textContent = isNonCat
      ? t('menu.treat_feed_cats_only')
      : treatVisitLocked
        ? visitLockCta
        : canFeed
          ? t('menu.treat_feed_action')
          : t('menu.treat_feed_empty');
  }

  // Scheme D Hero Tile 2: Feed Treat + Collapsible Flavor Summary Pill
  const activeFlavorName = t(`menu.treat_flavor_${activeFlavor}`);
  const treatSubText = isNonCat
    ? t('menu.treat_feed_cats_only')
    : `${activeFlavorName} ×${selectedStock}`;
  if (tileModeTreatEl) {
    tileModeTreatEl.classList.toggle('is-disabled', isNonCat);
    tileModeTreatEl.classList.toggle('is-visit-locked', treatVisitLocked);
    tileModeTreatEl.classList.toggle('is-empty', !isNonCat && !treatVisitLocked && selectedStock <= 0);
  }
  if (btnTileTreatEl) {
    btnTileTreatEl.disabled = isNonCat;
    btnTileTreatEl.setAttribute('aria-disabled', isNonCat || treatVisitLocked ? 'true' : 'false');
    btnTileTreatEl.title = treatVisitLocked ? visitLockNotice : '';
  }
  if (tileTreatSubEl) {
    tileTreatSubEl.textContent = treatVisitLocked ? visitLockSub : treatSubText;
    tileTreatSubEl.title = treatVisitLocked ? visitLockNotice : '';
  }
  if (treatSummaryPillEl) {
    treatSummaryPillEl.textContent = treatSubText;
    treatSummaryPillEl.classList.toggle('hidden', !interactCollapsed.treat);
  }

  // Scheme D Hero Tile 3: Built-in Default Concert Grand Piano (permanent, non-removable)
  const pianoUnsupported = isOpen2DOnlySkinId(settings.catBreed);
  const pianoVisitLocked = visitLocked && !pianoActive && !pianoUnsupported;
  const isZhLoc = getActiveLocale().toLowerCase().startsWith('zh');
  if (tileModePianoEl) {
    tileModePianoEl.classList.toggle('is-active', pianoActive && !pianoUnsupported);
    tileModePianoEl.classList.toggle('is-disabled', pianoUnsupported);
    tileModePianoEl.classList.toggle('is-visit-locked', pianoVisitLocked);
  }
  if (btnTilePianoEl) {
    btnTilePianoEl.disabled = pianoUnsupported;
    btnTilePianoEl.setAttribute('aria-pressed', pianoActive && !pianoUnsupported ? 'true' : 'false');
    btnTilePianoEl.setAttribute('aria-disabled', pianoUnsupported || pianoVisitLocked ? 'true' : 'false');
    btnTilePianoEl.title = pianoVisitLocked ? visitLockNotice : '';
  }
  if (tilePianoTitleEl) {
    tilePianoTitleEl.textContent =
      pianoActive && !pianoUnsupported
        ? isZhLoc ? '退出钢琴厅' : 'Exit Piano'
        : isZhLoc ? '猫猫钢琴厅' : 'Cat Piano';
  }
  if (tilePianoSubEl) {
    const isOpen3DSkin =
      isOpenCharacterSkinId(settings.catBreed) && !isOpen2DOnlySkinId(settings.catBreed);
    const is2DPianoNow =
      settings.catBreed === 'dafeiyu' ||
      (settings.renderMode === '2d' && settings.catBreed !== 'naiwa' && !isOpen3DSkin);
    if (pianoUnsupported) {
      tilePianoSubEl.textContent = isZhLoc ? '暂不支持 2D 开放角色' : '2D open skins unsupported';
    } else if (pianoActive) {
      tilePianoSubEl.textContent = pianoPieceTitle
        ? isZhLoc ? `演奏中 · ${pianoPieceTitle}` : `Playing · ${pianoPieceTitle}`
        : isZhLoc ? '演奏中 · 点此退出' : 'Playing · Exit';
    } else if (pianoVisitLocked) {
      tilePianoSubEl.textContent = visitLockSub;
    } else {
      tilePianoSubEl.textContent = is2DPianoNow
        ? isZhLoc ? '2D 沙龙钢琴' : '2D Salon Piano'
        : isZhLoc ? '3D 三角钢琴' : '3D Grand Piano';
    }
    tilePianoSubEl.title = pianoVisitLocked ? visitLockNotice : '';
  }
  if (btnPianoDockPinEl) {
    const pinned = isSkillPinnedToDock(CAT_PIANO_SKILL_ID);
    btnPianoDockPinEl.classList.toggle('is-on', pinned);
    btnPianoDockPinEl.setAttribute('aria-checked', pinned ? 'true' : 'false');
  }
}

function syncStreamTabUI(): void {
  if (!streamTabUserSelected) {
    if (settings.liveCaptureEnabled && !settings.obsEnabled) {
      activeStreamTab = 'live';
    } else if (settings.obsEnabled) {
      activeStreamTab = 'obs';
    }
  }
  document.querySelectorAll<HTMLButtonElement>('[data-streamtab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.streamtab === activeStreamTab);
  });
  if (streamPaneObsEl) {
    streamPaneObsEl.classList.toggle('hidden', activeStreamTab !== 'obs');
  }
  if (streamPaneLiveEl) {
    streamPaneLiveEl.classList.toggle('hidden', activeStreamTab !== 'live');
  }
}

function syncInteractCollapseUI(): void {
  const kbLayout: KeyboardLayoutId = normalizeKeyboardLayout(settings.keyboardLayout);
  const kbLabelKey =
    kbLayout === '98'
      ? 'menu.kb_98_short'
      : kbLayout === '108'
        ? 'menu.kb_108_short'
        : kbLayout === 'macbook'
          ? 'menu.kb_macbook'
          : 'menu.kb_65_short';
  if (styleSummaryPillEl) {
    const extras: string[] = [];
    if (!isNonCatBreedId(settings.catBreed)) {
      if (settings.collarColor && settings.collarColor !== 'none') extras.push('🔔');
      if (settings.headphoneMode === 'on') extras.push('🎧');
    }
    if (fishingState.twinCrownUnlocked && fishingState.wearTwinCrown) extras.push('🐚');
    else if (fishingState.diamondCrownUnlocked && fishingState.wearDiamondCrown) extras.push('💎');
    else if (fishingState.crownUnlocked && fishingState.wearCrown) extras.push('👑');
    if (knittingState.santaHatUnlocked && knittingState.wearSantaHat) extras.push('🎅');
    if (
      !isNonCatBreedId(settings.catBreed) &&
      knittingState.christmasScarfUnlocked &&
      knittingState.wearChristmasScarf
    ) {
      extras.push('🧣');
    }
    styleSummaryPillEl.textContent = extras.join(' ');
    styleSummaryPillEl.classList.toggle('hidden', !interactCollapsed.style || extras.length === 0);
  }

  if (displaySummaryPillEl) {
    const isNonCatNow = isNonCatBreedId(settings.catBreed);
    const dimLabel = isNonCatNow
      ? settings.catBreed === 'dafeiyu'
        ? '2D'
        : '3D'
      : settings.renderMode === '2d'
        ? t('menu.render_2d_short')
        : t('menu.render_3d_short');
    const scalePct = Math.round(Math.max(20, Math.min(200, settings.scale * 100)));
    const opacityPct = Math.round(Math.max(20, Math.min(100, (settings.opacity ?? 1) * 100)));
    displaySummaryPillEl.textContent =
      opacityPct < 100
        ? `${dimLabel} · ${scalePct}% · ${opacityPct}%`
        : `${dimLabel} · ${scalePct}%`;
  }

  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  if (sysSumInputEl) {
    const tailShort =
      tailMode === 'custom'
        ? t('menu.tail_keys_count', { count: tailIds.length })
        : t(`menu.tail_${tailMode}`);
    sysSumInputEl.textContent = `${t(kbLabelKey)} · ${tailShort}`;
  }

  if (sysSumAudioEl) {
    const volPct = Math.round(normalizeVolume(settings.soundVolume) * 100);
    sysSumAudioEl.textContent = settings.soundMuted ? t('menu.muted_short') : `${volPct}%`;
  }

  const fpsLabel = t(
    settings.fpsCap === 30
      ? 'menu.fps_eco'
      : settings.fpsCap === 60
        ? 'menu.fps_60'
        : settings.fpsCap === 999
          ? 'menu.fps_uncapped'
          : 'menu.fps_auto',
  );
  if (sysSumVisualEl) {
    sysSumVisualEl.textContent = settings.showKeyBubbles
      ? `${fpsLabel} · ${t('menu.toggle_bubbles')}`
      : fpsLabel;
  }

  if (sysSumPrivacyEl) {
    if (petRuntimeStatus.pausedGuard) {
      sysSumPrivacyEl.textContent = t('menu.summary_startup_paused');
      sysSumPrivacyEl.className = 'sys-acc-summary is-warn';
    } else {
      const captureHideSupported =
        adminStatus.captureExclusionSupported !== undefined
          ? adminStatus.captureExclusionSupported
          : isWindowsPlatform() || isMacPlatform();
      const captureHideOn = captureHideSupported && Boolean(settings.hideFromCapture);
      const privacyOn = settings.privacyPasswordGuard !== false;
      if (captureHideOn && privacyOn) {
        sysSumPrivacyEl.textContent = `${t('menu.summary_privacy_on')} · ${t('menu.summary_capture_hide_on')}`;
      } else if (captureHideOn) {
        sysSumPrivacyEl.textContent = t('menu.summary_capture_hide_on');
      } else {
        sysSumPrivacyEl.textContent = t(
          privacyOn ? 'menu.summary_privacy_on' : 'menu.summary_privacy_off',
        );
      }
      sysSumPrivacyEl.className = 'sys-acc-summary';
    }
  }

  if (sysSumMaintEl) {
    const petVis = petRuntimeStatus.visible && !petRuntimeStatus.pausedGuard;
    sysSumMaintEl.textContent = petVis ? t('menu.sys_maint_summary') : t('menu.pet_hidden_banner');
    sysSumMaintEl.className = petVis ? 'sys-acc-summary' : 'sys-acc-summary is-warn';
  }

  if (sysSumStreamEl) {
    const obsOn = Boolean(settings.obsEnabled);
    const liveOn = Boolean(settings.liveCaptureEnabled);
    if (obsOn && liveOn) {
      sysSumStreamEl.textContent = t('menu.sys_stream_both');
      sysSumStreamEl.className = 'sys-acc-summary is-live';
    } else if (obsOn) {
      sysSumStreamEl.textContent = `OBS :${settings.obsPort || 27421}`;
      sysSumStreamEl.className = 'sys-acc-summary is-live';
    } else if (liveOn) {
      sysSumStreamEl.textContent = t('menu.sys_stream_live_tab');
      sysSumStreamEl.className = 'sys-acc-summary is-live';
    } else {
      sysSumStreamEl.textContent = t('menu.sys_status_off');
      sysSumStreamEl.className = 'sys-acc-summary';
    }
  }

  if (sysSumMcpEl) {
    if (settings.mcpEnabled) {
      sysSumMcpEl.textContent = t('menu.sys_status_on');
      sysSumMcpEl.className = 'sys-acc-summary is-live';
    } else {
      sysSumMcpEl.textContent = t('menu.sys_status_off');
      sysSumMcpEl.className = 'sys-acc-summary';
    }
  }

  (Object.keys(interactCollapsed) as InteractSectionId[]).forEach((sectionId) => {
    const collapsed = interactCollapsed[sectionId];
    const card = document.querySelector<HTMLElement>(`[data-collapse-card="${sectionId}"]`);
    if (card) card.classList.toggle('is-collapsed', collapsed);
    document
      .querySelectorAll<HTMLButtonElement>(`[data-collapse-toggle="${sectionId}"]`)
      .forEach((btn) => {
        btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        btn.classList.toggle('is-open', !collapsed);
      });
  });
  if (treatSummaryPillEl) {
    treatSummaryPillEl.classList.toggle('hidden', !interactCollapsed.treat);
  }
  if (tileModeFishingEl) {
    tileModeFishingEl.classList.toggle('is-drawer-open', !interactCollapsed.fishing);
  }
  if (tileModeTreatEl) {
    tileModeTreatEl.classList.toggle(
      'is-drawer-open',
      !isNonCatBreedId(settings.catBreed) && !interactCollapsed.treat,
    );
  }
  if (tileModePianoEl) {
    tileModePianoEl.classList.toggle('is-drawer-open', !interactCollapsed.piano);
  }
  if (tileModeCompanionEl) {
    tileModeCompanionEl.classList.toggle('is-drawer-open', !interactCollapsed.companionMode);
  }
  syncStreamTabUI();
}

function normalizeTreatFlavor(raw: string | undefined): FishingTreatFlavor {
  return normalizeFishingTreatFlavor(raw);
}

function setToggleSwitch(id: string, on: boolean): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle('is-on', on);
  el.setAttribute('aria-checked', on ? 'true' : 'false');
}

function syncPetRuntimeUI(): void {
  setToggleSwitch('sw-pet-visible', petRuntimeStatus.visible && !petRuntimeStatus.pausedGuard);
  setToggleSwitch('sw-pause-guard', petRuntimeStatus.pausedGuard);
  syncInteractCollapseUI();

  if (petStatusBannerEl) {
    const showBanner = petRuntimeStatus.pausedGuard || !petRuntimeStatus.visible;
    petStatusBannerEl.classList.toggle('hidden', !showBanner);
    petStatusBannerEl.classList.toggle('is-paused', petRuntimeStatus.pausedGuard);
    if (petStatusTextEl) {
      const statusText = t(
        petRuntimeStatus.pausedGuard ? 'menu.pet_paused_banner' : 'menu.pet_hidden_banner',
      );
      petStatusTextEl.textContent = statusText;
      petStatusTextEl.title = statusText;
    }
    if (btnPetStatusRestoreEl) {
      btnPetStatusRestoreEl.textContent = t(
        petRuntimeStatus.pausedGuard ? 'menu.resume_pet_btn' : 'menu.show_pet_btn',
      );
    }
  }
}

function syncDisplaySelectTooltip(): void {
  if (!displaySelectEl) return;
  const selectedOpt = displaySelectEl.options[displaySelectEl.selectedIndex];
  displaySelectEl.title = selectedOpt?.textContent ?? '';
}

function syncDisplaySelectorUI(): void {
  if (!displaySelectRowEl || !displaySelectEl) return;
  const shouldShow =
    displaySelectorState.supported &&
    (displaySelectorState.displays.length > 1 || Boolean(displaySelectorState.selectedId));
  displaySelectRowEl.classList.toggle('hidden', !shouldShow);
  if (!shouldShow) {
    displaySelectEl.title = '';
    return;
  }

  const currentVal = displaySelectorState.selectedId ?? '';
  displaySelectEl.innerHTML = '';

  const freeOpt = document.createElement('option');
  freeOpt.value = '';
  freeOpt.textContent = t('menu.display_free');
  displaySelectEl.appendChild(freeOpt);

  for (const d of displaySelectorState.displays) {
    const opt = document.createElement('option');
    opt.value = d.id;
    const role = d.primary ? t('menu.display_primary') : t('menu.display_nth', { n: d.index });
    opt.textContent = d.name ? `${d.name} (${role})` : role;
    displaySelectEl.appendChild(opt);
  }

  displaySelectEl.value = currentVal;
  syncDisplaySelectTooltip();
}

function syncUI(): void {
  setActiveLocale(settings.language, resolvedBackendLocale);
  const curLoc = getActiveLocale();
  document.documentElement.lang = curLoc;
  document.documentElement.dir = localeDirection(curLoc);
  applyDomTranslations();
  syncCustomBilingualLabels();
  syncFollowPopoverUI();

  if (lockKbdEl) {
    lockKbdEl.textContent = isMacPlatform() ? 'Option' : 'Alt';
  }
  const macModPrefix = isMacPlatform() ? '⌥⇧' : 'Alt+Shift+';
  if (emotionHotkeysKbdEl) {
    emotionHotkeysKbdEl.textContent = `${macModPrefix}1~6`;
  }
  document.querySelectorAll<HTMLButtonElement>('[data-emotion]').forEach((btn) => {
    const key = btn.dataset.hotkey;
    const emo = btn.dataset.emotion;
    if (key && emo) {
      btn.title = `${t(`menu.emotion_${emo}`)} (${macModPrefix}${key})`;
    } else if (key) {
      btn.title = `${macModPrefix}${key}`;
    }
  });

  setToggleSwitch('sw-privacy', settings.privacyPasswordGuard !== false);
  setToggleSwitch('sw-hide-from-capture', Boolean(settings.hideFromCapture));
  const swHideFromCaptureEl = document.getElementById('sw-hide-from-capture');
  if (swHideFromCaptureEl) {
    const captureHideSupported =
      adminStatus.captureExclusionSupported !== undefined
        ? adminStatus.captureExclusionSupported
        : isWindowsPlatform() || isMacPlatform();
    swHideFromCaptureEl.classList.toggle('hidden', !captureHideSupported);
  }
  setToggleSwitch('sw-bubbles', settings.showKeyBubbles);
  setToggleSwitch('sw-lock', settings.clickThroughLocked);
  setToggleSwitch('sw-sound', settings.soundEnabled);
  setToggleSwitch('sw-idle-purr', Boolean(settings.idlePurrEnabled));
  setToggleSwitch('sw-typing-sound', Boolean(settings.typingSoundEnabled));
  setToggleSwitch('sw-switch-animation', settings.laoWuHandover !== false);
  setToggleSwitch('sw-emotion-hotkeys', settings.expressionHotkeys !== false);
  setToggleSwitch('sw-top', settings.alwaysOnTop);
  setToggleSwitch('sw-yield-fullscreen', Boolean(settings.yieldOnFullscreen));
  setToggleSwitch('sw-autostart', settings.autostart);
  setToggleSwitch('sw-autostart-admin', Boolean(settings.autostart && settings.autostartAdmin));
  renderPauseHotkeyUI();
  renderHudHotkeyUI();
  if (autostartAdminWrapEl) {
    autostartAdminWrapEl.classList.toggle('hidden', !(adminStatus.supported && settings.autostart));
  }
  syncPetRuntimeUI();
  syncDisplaySelectorUI();
  setToggleSwitch('sw-mcp', settings.mcpEnabled);
  setToggleSwitch('sw-ask-bubble', Boolean(settings.mcpEnabled && settings.askBubbleEnabled));
  setToggleSwitch('sw-obs', Boolean(settings.obsEnabled));
  setToggleSwitch('sw-obs-hide', Boolean(settings.obsEnabled && settings.obsHidePet));
  setToggleSwitch('sw-live', Boolean(settings.liveCaptureEnabled));
  setToggleSwitch('sw-live-hide', Boolean(settings.liveCaptureEnabled && settings.liveHidePet));

  if (btnHeaderLockEl) {
    btnHeaderLockEl.classList.toggle('is-locked', settings.clickThroughLocked);
    btnHeaderLockEl.setAttribute('aria-pressed', settings.clickThroughLocked ? 'true' : 'false');
  }

  const adminText = t(adminStatus.elevated ? 'menu.admin_ready' : 'menu.admin_restart');
  const macDiagText = t('menu.mac_input_diag');
  const waylandDiagText = t('menu.wayland_input_hint');
  const showWaylandDiag = !adminStatus.supported && !adminStatus.macInputDiag && Boolean(adminStatus.linuxWaylandInputHint);
  // Deduplicate Windows game-capture button: Windows uses the descriptive footer pill (`🎮 捕获游戏`),
  // while macOS / Linux Wayland keep the top-bar shield icon for input diagnostics.
  const showHeaderShield = Boolean(adminStatus.macInputDiag) || showWaylandDiag;
  if (btnHeaderAdminEl) {
    btnHeaderAdminEl.classList.toggle('hidden', !showHeaderShield);
    btnHeaderAdminEl.classList.toggle('is-elevated', adminStatus.supported && adminStatus.elevated);
    btnHeaderAdminEl.disabled = adminStatus.supported && adminStatus.elevated;
    btnHeaderAdminEl.dataset.action = adminStatus.supported
      ? 'restart-admin'
      : adminStatus.macInputDiag
        ? 'mac-input-diag'
        : 'wayland-input-hint';
    const headerTip = adminStatus.supported
      ? adminText
      : adminStatus.macInputDiag
        ? macDiagText
        : waylandDiagText;
    btnHeaderAdminEl.title = headerTip;
    btnHeaderAdminEl.setAttribute('aria-label', headerTip);
  }
  if (btnFooterAdminEl) {
    btnFooterAdminEl.classList.toggle('hidden', !adminStatus.supported);
    btnFooterAdminEl.classList.toggle('is-elevated', adminStatus.elevated);
    btnFooterAdminEl.disabled = adminStatus.elevated;
    btnFooterAdminEl.title = adminText;
    btnFooterAdminEl.setAttribute('aria-label', adminText);
  }
  if (footerAdminLabelEl) {
    footerAdminLabelEl.textContent = t(adminStatus.elevated ? 'menu.admin_pill_ready' : 'menu.admin_pill');
  }
  const showDiagBtn = Boolean(adminStatus.macInputDiag) || showWaylandDiag;
  if (sysAdminBannerEl) {
    sysAdminBannerEl.classList.toggle('hidden', !showDiagBtn);
  }
  if (btnMacInputDiagEl) {
    btnMacInputDiagEl.classList.toggle('hidden', !showDiagBtn);
    btnMacInputDiagEl.dataset.action = adminStatus.macInputDiag ? 'mac-input-diag' : 'wayland-input-hint';
    btnMacInputDiagEl.title = adminStatus.macInputDiag ? macDiagText : waylandDiagText;
  }
  if (macInputDiagLabelEl) {
    macInputDiagLabelEl.textContent = adminStatus.macInputDiag ? macDiagText : waylandDiagText;
  }

  // Conditionally reveal MCP, OBS & Live Capture bodies only when enabled
  if (mcpCardBodyEl) {
    mcpCardBodyEl.classList.toggle('hidden', !settings.mcpEnabled);
  }
  if (obsCardBodyEl) {
    obsCardBodyEl.classList.toggle('hidden', !settings.obsEnabled);
  }
  if (obsPortPillEl) {
    obsPortPillEl.textContent = `:${settings.obsPort || 27421}`;
    obsPortPillEl.classList.toggle('hidden', !settings.obsEnabled);
  }
  if (liveCardBodyEl) {
    liveCardBodyEl.classList.toggle('hidden', !settings.liveCaptureEnabled);
  }
  const liveChromaColor =
    settings.liveChromaColor === 'green' || settings.liveChromaColor === 'magenta'
      ? settings.liveChromaColor
      : 'blue';
  document.querySelectorAll<HTMLButtonElement>('[data-livechroma]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.livechroma === liveChromaColor);
  });
  const obsEyeAnchor = normalizeObsEyeAnchor(settings.obsEyeAnchor);
  document.querySelectorAll<HTMLSelectElement>('[data-obs-eye-anchor-select]').forEach((sel) => {
    sel.value = obsEyeAnchor;
  });

  const obsHint = document.getElementById('obs-copy-hint');
  if (obsHint && !obsHint.classList.contains('copied')) {
    obsHint.textContent = t('menu.obs_hint');
  }
  const mcpHint = document.getElementById('mcp-copy-hint');
  if (mcpHint && !mcpHint.classList.contains('copied')) {
    mcpHint.textContent = t('menu.copy_mcp');
  }
  const hooksHint = document.getElementById('hooks-copy-hint');
  if (hooksHint && !hooksHint.classList.contains('copied')) {
    hooksHint.textContent = t('menu.copy_hooks');
  }
  const shortcutHint = document.getElementById('shortcut-hint');
  if (shortcutHint && !shortcutHint.classList.contains('copied')) {
    shortcutHint.textContent = t('menu.desktop_shortcut_short');
  }

  if (!sliderDragging) {
    updateScaleSliderVisual(settings.scale);
  }
  if (!opacitySliderDragging) {
    updateOpacitySliderVisual(settings.opacity);
  }
  if (!volumeSliderDragging) {
    updateVolumeSliderVisual(settings.soundVolume, settings.soundMuted);
  }

  const kbLayout: KeyboardLayoutId = normalizeKeyboardLayout(settings.keyboardLayout);
  const kbOrient: KeyboardOrientation = settings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat';
  syncDeskOptions(settings, isMacPlatform(), padUnavailable);
  document.querySelectorAll<HTMLButtonElement>('[data-kblayout]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kblayout === kbLayout);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-kborient]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kborient === kbOrient);
  });

  const fpsCap =
    settings.fpsCap === 30
      ? '30'
      : settings.fpsCap === 60
        ? '60'
        : settings.fpsCap === 999
          ? '999'
          : '0';
  document.querySelectorAll<HTMLButtonElement>('[data-fpscap]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fpscap === fpsCap);
  });

  const langSetting = normalizeLanguageSetting(settings.language);
  if (langSelectEl) {
    langSelectEl.value = langSetting;
  }

  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  document.querySelectorAll<HTMLButtonElement>('[data-tailmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tailmode === tailMode);
  });
  if (tailModeBadgeEl) {
    tailModeBadgeEl.textContent = t(`menu.tail_badge_${tailMode}`);
  }
  if (tailKeysCountEl) {
    tailKeysCountEl.textContent = t('menu.tail_keys_count', { count: tailIds.length });
  }
  if (btnOpenTailPickerEl) {
    btnOpenTailPickerEl.classList.toggle('hidden', tailMode !== 'custom');
  }

  const treatFlavor = normalizeTreatFlavor(settings.treatFlavor);
  document.querySelectorAll<HTMLButtonElement>('[data-treatflavor]').forEach((btn) => {
    const isActive = btn.dataset.treatflavor === treatFlavor;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });
  if (treatFedBadgeEl) {
    const fedCount = typeof settings.treatFedCount === 'number' && Number.isFinite(settings.treatFedCount)
      ? Math.max(0, Math.floor(settings.treatFedCount))
      : 0;
    treatFedBadgeEl.textContent = t('menu.treat_fed_count', { count: fedCount });
    treatFedBadgeEl.classList.toggle('hidden', fedCount <= 0);
  }

  syncInteractCollapseUI();

  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  renderBreedPills();

  const renderMode = settings.renderMode === '2d' ? '2d' : '3d';
  const collarColor =
    settings.collarColor === 'red' ||
    settings.collarColor === 'blue' ||
    settings.collarColor === 'pink' ||
    settings.collarColor === 'green'
      ? settings.collarColor
      : 'none';
  document.querySelectorAll<HTMLButtonElement>('[data-rendermode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.rendermode === renderMode);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-collar]').forEach((btn) => {
    const isActive = btn.dataset.collar === collarColor;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });

  const isNonCat = isNonCatBreedId(settings.catBreed);
  const curBreedId = (settings.catBreed || 'black').trim();
  const activeTagEntry: CatNameTagEntry = resolveCatNameTagEntry(
    curBreedId,
    settings.catNameTags,
    activeCat?.name,
    activeCat?.builtin !== false,
  );
  const breedSwitched = lastSyncedTagBreed !== curBreedId;
  lastSyncedTagBreed = curBreedId;

  const isDafeiyu = settings.catBreed === 'dafeiyu';
  const isNaiwa = settings.catBreed === 'naiwa';
  // DaFeiYu is 2D-only and Naiwa is 3D-only — hide render mode switcher (and its divider) for both!
  document.getElementById('render-mode-row')?.classList.toggle('hidden', isNonCat);
  document.getElementById('render-mode-divider')?.classList.toggle('hidden', isNonCat);
  document.getElementById('treat-card')?.classList.toggle('hidden', isNonCat);
  // Naiwa wears 3D hats/glasses in Plaza Accessories + unlocked Golden Crown / Knitted Santa Hat in style-card
  document
    .getElementById('style-card')
    ?.classList.toggle(
      'hidden',
      isNaiwa &&
        !fishingState.crownUnlocked &&
        !fishingState.diamondCrownUnlocked &&
        !fishingState.twinCrownUnlocked &&
        !knittingState.santaHatUnlocked &&
        getCompatiblePlazaAccessoryCount() === 0,
    );
  syncAppearanceSubtabs();
  const collarRowEl = document.getElementById('collar-row');
  if (collarRowEl) {
    collarRowEl.classList.toggle('hidden', isNonCat);
  }
  if (nameTagSwitch) nameTagSwitch.checked = !activeTagEntry.hidden;
  if (nameTagInputEl?.parentElement) nameTagInputEl.parentElement.hidden = !!activeTagEntry.hidden;
  if (nameTagRowEl) {
    nameTagRowEl.classList.toggle('hidden', isNonCat);
  }
  if (
    nameTagInputEl &&
    (breedSwitched || (!nameTagComposing && document.activeElement !== nameTagInputEl))
  ) {
    nameTagInputEl.value = activeTagEntry.name;
  }
  if (nameTagClearBtnEl) {
    const displayedVal = nameTagInputEl ? nameTagInputEl.value.trim() : activeTagEntry.name;
    nameTagClearBtnEl.classList.toggle('hidden', displayedVal.length === 0);
  }
  if (nameTagMatRowEl) {
    const hasPlazaNeck = hasActivePlazaNeckAccessory();
    nameTagMatRowEl.classList.toggle(
      'hidden',
      isNonCat || !!activeTagEntry.hidden || activeTagEntry.name.length === 0 || (collarColor === 'none' && !hasPlazaNeck),
    );
  }
  document.querySelectorAll<HTMLButtonElement>('[data-tagmat]').forEach((btn) => {
    const isActive = btn.dataset.tagmat === activeTagEntry.material;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });

  const headphoneMode =
    settings.headphoneMode === 'auto' || settings.headphoneMode === 'on'
      ? settings.headphoneMode
      : 'off';
  document.querySelectorAll<HTMLButtonElement>('[data-headphonemode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.headphonemode === headphoneMode);
  });

  const companionEnabled = settings.companionMode !== 'quiet';
  setToggleSwitch('sw-companion-enabled', companionEnabled);
  if (companionCardBodyEl) {
    companionCardBodyEl.classList.toggle('hidden', !companionEnabled);
  }
  if (tileModeCompanionEl) {
    // Keep the companion tile in the same neutral default color as other built-in skills whether on or off
    tileModeCompanionEl.classList.remove('is-active');
  }
  if (btnTileCompanionEl) {
    btnTileCompanionEl.setAttribute('aria-pressed', companionEnabled ? 'true' : 'false');
  }
  if (tileCompanionSubEl) {
    const isZhLoc = getActiveLocale().toLowerCase().startsWith('zh');
    const lampOn = settings.companionNightLamp !== false && companionEnabled;
    if (!companionEnabled) {
      tileCompanionSubEl.textContent = isZhLoc ? '已关闭' : 'Off';
    } else if (lampOn) {
      tileCompanionSubEl.textContent = isZhLoc ? '气泡 · 夜灯' : 'Chat · Lamp';
    } else {
      tileCompanionSubEl.textContent = isZhLoc ? '仅气泡' : 'Chat only';
    }
  }
  const nightLampBtn = document.getElementById('btn-companion-night-lamp') as HTMLButtonElement | null;
  if (nightLampBtn) {
    const on = settings.companionNightLamp !== false && companionEnabled;
    nightLampBtn.classList.toggle('active', on);
    nightLampBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  const headphoneRowEl = document.getElementById('headphone-row');
  if (headphoneRowEl) {
    headphoneRowEl.classList.toggle('hidden', isNonCat);
  }

  const tabletMode =
    settings.tabletMode === 'mouse' || settings.tabletMode === 'tablet'
      ? settings.tabletMode
      : 'auto';
  document.querySelectorAll<HTMLButtonElement>('[data-tabletmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tabletmode === tabletMode);
  });
  const tabletRowEl = document.getElementById('tablet-row');
  if (tabletRowEl) {
    tabletRowEl.classList.toggle('hidden', isNonCat);
  }

  const gamepadMode =
    settings.gamepadMode === 'off' || settings.gamepadMode === 'on'
      ? settings.gamepadMode
      : 'auto';
  document.querySelectorAll<HTMLButtonElement>('[data-gamepadmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.gamepadmode === gamepadMode);
  });

  const eyeGazeMode: 'screen' | 'window' = settings.eyeGazeMode === 'window' ? 'window' : 'screen';
  document.querySelectorAll<HTMLButtonElement>('[data-eyegazemode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.eyegazemode === eyeGazeMode);
  });
  const hoverFadeMode: 'off' | 'ctrl' | 'locked' =
    settings.hoverFadeMode === 'ctrl' || settings.hoverFadeMode === 'locked'
      ? settings.hoverFadeMode
      : 'off';
  document.querySelectorAll<HTMLButtonElement>('[data-hoverfade]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.hoverfade === hoverFadeMode);
  });
  const desktopHudMode: 'auto' | 'always' | 'hidden' =
    settings.desktopHudMode === 'always' || settings.desktopHudMode === 'hidden'
      ? settings.desktopHudMode
      : 'auto';
  document.querySelectorAll<HTMLButtonElement>('[data-hudmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.hudmode === desktopHudMode);
  });
  document.getElementById('eye-gaze-row')?.classList.toggle('hidden', isDafeiyu);
  document.getElementById('eye-gaze-divider')?.classList.toggle('hidden', isDafeiyu);
  const gamepadRowEl = document.getElementById('gamepad-row');
  if (gamepadRowEl) {
    gamepadRowEl.classList.remove('hidden');
  }

  syncFishingUI();
  syncInlineWardrobe();

  const headerEl = document.getElementById('menu-header');
  if (headerEl && activeCat) {
    headerEl.textContent = formatHeaderCatName(activeCat);
    headerEl.style.color = activeCat.accentColor || '#c8f538';
  }
  if (wardrobeCurrentCharEl && activeCat) {
    wardrobeCurrentCharEl.textContent = formatBreedPillLabel(activeCat);
  }

  if (!updateBusy) {
    renderFooterUpdateState();
  }
}

async function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  const seq = ++settingsPatchSeq;
  settings = { ...settings, ...patch };
  syncUI();
  if (!inTauriMode) return;
  try {
    const updated = await invoke<AppSettings>('update_settings', { patch: settings });
    if (seq !== settingsPatchSeq) return;
    settings = updated;
    syncUI();
  } catch (err) {
    console.error('Failed to update settings:', err);
  }
}

let autostartBusy = false;

async function applyAutostartMode(nextAutostart: boolean, nextAdmin: boolean): Promise<void> {
  if (autostartBusy) return;
  autostartBusy = true;
  if (swAutostartEl) swAutostartEl.disabled = true;
  if (swAutostartAdminEl) swAutostartAdminEl.disabled = true;
  try {
    const updated = await invoke<AppSettings>('set_autostart_mode', {
      autostart: nextAutostart,
      autostartAdmin: nextAutostart && nextAdmin,
    });
    settings = { ...settings, ...updated };
    syncUI();
  } catch (err) {
    // UAC cancelled or OS denied: refresh UI from honest backend state
    console.warn('Autostart mode change aborted:', err);
    syncUI();
  } finally {
    autostartBusy = false;
    if (swAutostartEl) swAutostartEl.disabled = false;
    if (swAutostartAdminEl) swAutostartAdminEl.disabled = false;
  }
}

async function copyMcpConfig(): Promise<void> {
  const hint = document.getElementById('mcp-copy-hint');
  try {
    await copyTextToClipboard(invoke<string>('get_mcp_config'));
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.copy_mcp');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to copy MCP config:', err);
  }
}

async function copyAgentHooksConfig(): Promise<void> {
  const hint = document.getElementById('hooks-copy-hint');
  try {
    await copyTextToClipboard(invoke<string>('get_agent_hooks_config'));
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.copy_hooks');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to copy Agent hooks config:', err);
  }
}

async function copyObsUrl(): Promise<void> {
  const hint = document.getElementById('obs-copy-hint');
  try {
    const urlPromise = (async () => {
      if (!settings.obsEnabled) {
        await applySettingsPatch({ obsEnabled: true });
      }
      return invoke<string>('get_obs_url');
    })();
    await copyTextToClipboard(urlPromise);
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.classList.remove('copied');
        hint.textContent = t('menu.obs_hint');
      }, 2000);
    }
  } catch (err) {
    console.error('Failed to copy OBS url:', err);
  }
}

async function createDesktopShortcut(): Promise<void> {
  const hint = document.getElementById('shortcut-hint');
  try {
    await invoke<string>('create_desktop_shortcut');
    if (hint) {
      hint.textContent = t('menu.created_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.desktop_shortcut_short');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to create shortcut:', err);
    if (hint) {
      hint.textContent = '✕';
      setTimeout(() => {
        hint.textContent = t('menu.desktop_shortcut_short');
      }, 1800);
    }
  }
}

async function triggerManualUpdateCheck(): Promise<void> {
  if (updateBusy) return;
  if (cachedUpdateInfo?.hasUpdate) {
    if (cachedUpdateInfo.downloadUrl) {
      updateBusy = true;
      renderFooterUpdateState(t('menu.checking_short'), true);
      closeMenu();
      try {
        await invoke('install_update', { info: cachedUpdateInfo });
      } catch {
        updateBusy = false;
        renderFooterUpdateState();
      }
      return;
    }
    const openUrl = cachedUpdateInfo.changelogUrl || cachedUpdateInfo.releaseUrl;
    if (openUrl) {
      void invoke('open_release_page', { url: openUrl });
      closeMenu();
      return;
    }
  }

  updateBusy = true;
  renderFooterUpdateState(t('menu.checking_short'), false);
  // Also refresh installed skills registry in parallel (silent unless updates appear in Interact tab)
  void checkInlineSkillUpdates(true, true);
  try {
    const info = await invoke<UpdateInfo>('check_for_update');
    updateBusy = false;
    if (info.hasUpdate) {
      cachedUpdateInfo = info;
      renderFooterUpdateState(`⬆ ${t('menu.update_ready', { ver: info.latestVersion })}`, true);
    } else {
      cachedUpdateInfo = info;
      renderFooterUpdateState(`✓ v${info.currentVersion}`, false);
      setTimeout(() => {
        renderFooterUpdateState();
      }, 2200);
    }
  } catch {
    updateBusy = false;
    renderFooterUpdateState(t('menu.update_retry'), false);
    setTimeout(() => {
      renderFooterUpdateState();
    }, 2200);
  }
}

async function bootstrap(): Promise<void> {
  if (!isWindowsPlatform()) {
    const shortcutBtn = document.getElementById('btn-desktop-shortcut');
    if (shortcutBtn) shortcutBtn.classList.add('hidden');
    const actionRow = document.getElementById('sys-action-row');
    if (actionRow) actionRow.classList.add('single-action');
  }

  let resolveInitReady!: () => void;
  const initReadyPromise = new Promise<void>((resolve) => {
    resolveInitReady = resolve;
  });

  // Register menu click delegation immediately so fast clicks right after side-menu
  // recreation (post 25s idle destroy) are queued behind initial IPC load rather than dropped.
  menuEl.addEventListener('click', (e) => {
    const tabBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
    if (tabBtn) {
      const next = tabBtn.dataset.tab;
      if (next === 'appearance' || next === 'interact' || next === 'visit' || next === 'system') {
        userTabClickEpoch += 1;
        if (next !== 'interact') {
          clearSkillWorkflowActive();
        }
        switchTab(next);
      }
      return;
    }

    const streamTabBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-streamtab]');
    if (streamTabBtn) {
      const nextStreamTab = streamTabBtn.dataset.streamtab;
      if (nextStreamTab === 'obs' || nextStreamTab === 'live') {
        streamTabUserSelected = true;
        activeStreamTab = nextStreamTab;
        syncStreamTabUI();
      }
      return;
    }

    const breedSubBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-breedsub]');
    if (breedSubBtn) {
      const nextSub = breedSubBtn.dataset.breedsub;
      if (nextSub === 'adopted' || nextSub === 'builtin') {
        breedSubtabUserPicked = true;
        activeBreedSubtab = nextSub;
        saveLastBreedSubtab(nextSub);
        syncAppearanceSubtabs();
      }
      return;
    }

    const accSubBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-accsub]');
    if (accSubBtn) {
      const nextSub = accSubBtn.dataset.accsub;
      if (nextSub === 'base' || nextSub === 'plaza') {
        accSubtabUserPicked = true;
        activeAccSubtab = nextSub;
        saveLastAccSubtab(nextSub);
        syncAppearanceSubtabs();
      }
      return;
    }

    const collapseBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-collapse-toggle]');
    if (collapseBtn) {
      if (e.detail > 0) collapseBtn.blur();
      const section = collapseBtn.dataset.collapseToggle as InteractSectionId | undefined;
      if (section && section in interactCollapsed) {
        if (section === 'treat' && isNonCatBreedId(settings.catBreed)) {
          return;
        }
        const nextCollapsed = !interactCollapsed[section];
        interactCollapsed[section] = nextCollapsed;
        // Keep the 3 Appearance cards (Characters / Accessories / Display) mutually exclusive
        if (!nextCollapsed && (section === 'style' || section === 'display')) {
          if (!breedCollapsed) {
            breedCollapsed = true;
            saveBreedCollapsed(true);
            renderBreedPills();
          }
          if (section !== 'style') interactCollapsed.style = true;
          if (section !== 'display') interactCollapsed.display = true;
        }
        // Keep the top Hero inline drawers mutually exclusive so Interact tab stays ultra clean
        if (!nextCollapsed && (section === 'fishing' || section === 'treat' || section === 'piano' || section === 'companionMode')) {
          if (section !== 'fishing') interactCollapsed.fishing = true;
          if (section !== 'treat') interactCollapsed.treat = true;
          if (section !== 'piano') interactCollapsed.piano = true;
          if (section !== 'companionMode') interactCollapsed.companionMode = true;
        }
        // Keep the 5 System Tab accordion sections mutually exclusive so System tab never balloons
        const isSysAcc = (SYSTEM_ACCORDION_SECTIONS as readonly string[]).includes(section);
        if (!nextCollapsed && isSysAcc) {
          for (const other of SYSTEM_ACCORDION_SECTIONS) {
            if (other !== section) interactCollapsed[other] = true;
          }
        }
        saveInteractCollapsed(interactCollapsed);
        syncInteractCollapseUI();
        if (!nextCollapsed && isSysAcc) {
          const openedCard = document.querySelector<HTMLElement>(`[data-collapse-card="${section}"]`);
          if (openedCard) {
            requestAnimationFrame(() => {
              openedCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
          }
        }
      }
      return;
    }

    const target = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-action], [data-emotion], [data-treatflavor], [data-fishrule], [data-fishreel], [data-fishplay], [data-breed], [data-rendermode], [data-collar], [data-tagmat], [data-headphonemode], [data-tabletmode], [data-gamepadmode], [data-eyegazemode], [data-hoverfade], [data-hudmode], [data-kblayout], [data-kborient], [data-pointer], [data-finish], [data-tailmode], [data-fpscap], [data-livechroma]',
    );
    if (!target) return;

    void initReadyPromise.then(() => {
      const fishRuleAttr = target.dataset.fishrule;
      if (fishRuleAttr === 'casual' || fishRuleAttr === 'focus') {
        fishingState.ruleMode = fishRuleAttr;
        fishingState.typingCountEnabled = fishRuleAttr === 'focus';
        syncFishingUI();
        void sendFishingCommand({ action: 'set-rule-mode', mode: fishRuleAttr });
        return;
      }

      const fishReelAttr = target.dataset.fishreel;
      if (fishReelAttr === 'bar' || fishReelAttr === 'wheel') {
        fishingState.reelMode = fishReelAttr;
        syncFishingUI();
        void sendFishingCommand({ action: 'set-reel-mode', mode: fishReelAttr });
        return;
      }

      const fishPlayAttr = target.dataset.fishplay;
      if (fishPlayAttr === 'companion' || fishPlayAttr === 'manual') {
        fishingState.playMode = fishPlayAttr;
        syncFishingUI();
        void sendFishingCommand({ action: 'set-play-mode', mode: fishPlayAttr });
        return;
      }

      const treatFlavorAttr = target.dataset.treatflavor;
      if (
        treatFlavorAttr === 'chicken' ||
        treatFlavorAttr === 'salmon' ||
        treatFlavorAttr === 'lobster'
      ) {
        void applySettingsPatch({ treatFlavor: treatFlavorAttr });
        return;
      }

      const emotionAttr = target.dataset.emotion;
      if (emotionAttr) {
        target.classList.add('is-fired');
        window.setTimeout(() => target.classList.remove('is-fired'), 180);
        void invoke('trigger_pet_emotion', { emotion: emotionAttr }).catch(() => {});
        return;
      }

      const liveChromaAttr = target.dataset.livechroma;
      if (liveChromaAttr === 'blue' || liveChromaAttr === 'green' || liveChromaAttr === 'magenta') {
        void applySettingsPatch({ liveChromaColor: liveChromaAttr });
        return;
      }

      const fpsAttr = target.dataset.fpscap;
      if (fpsAttr === '0' || fpsAttr === '30' || fpsAttr === '60' || fpsAttr === '999') {
        void applySettingsPatch({
          fpsCap: fpsAttr === '30' ? 30 : fpsAttr === '60' ? 60 : fpsAttr === '999' ? 999 : 0,
        });
        return;
      }

      const headphoneAttr = target.dataset.headphonemode;
      if (headphoneAttr === 'auto' || headphoneAttr === 'on' || headphoneAttr === 'off') {
        void applySettingsPatch({ headphoneMode: headphoneAttr });
        return;
      }

      const tabletAttr = target.dataset.tabletmode;
      if (tabletAttr === 'auto' || tabletAttr === 'mouse' || tabletAttr === 'tablet') {
        void applySettingsPatch({ tabletMode: tabletAttr });
        return;
      }

      const gamepadAttr = target.dataset.gamepadmode;
      if (gamepadAttr === 'auto' || gamepadAttr === 'off' || gamepadAttr === 'on') {
        void applySettingsPatch({ gamepadMode: gamepadAttr });
        return;
      }

      const eyeGazeAttr = target.dataset.eyegazemode;
      if (eyeGazeAttr === 'screen' || eyeGazeAttr === 'window') {
        void applySettingsPatch({ eyeGazeMode: eyeGazeAttr });
        return;
      }

      const hoverFadeAttr = target.dataset.hoverfade;
      if (hoverFadeAttr === 'off' || hoverFadeAttr === 'ctrl' || hoverFadeAttr === 'locked') {
        void applySettingsPatch({ hoverFadeMode: hoverFadeAttr });
        return;
      }

      const hudModeAttr = target.dataset.hudmode;
      if (hudModeAttr === 'auto' || hudModeAttr === 'always' || hudModeAttr === 'hidden') {
        if (hudModeAttr !== 'hidden') {
          hudHotkeyDrawerOpen = false;
        }
        void applySettingsPatch({ desktopHudMode: hudModeAttr });
        return;
      }

      const renderModeAttr = target.dataset.rendermode;
      if (renderModeAttr === '2d' || renderModeAttr === '3d') {
        const patch: Partial<AppSettings> = { renderMode: renderModeAttr };
        if (renderModeAttr === '2d' && settings.catBreed === 'naiwa') {
          patch.catBreed = 'black';
        }
        void applySettingsPatch(patch);
        return;
      }

      const collarAttr = target.dataset.collar;
      if (
        collarAttr === 'none' ||
        collarAttr === 'red' ||
        collarAttr === 'blue' ||
        collarAttr === 'pink' ||
        collarAttr === 'green'
      ) {
        void applySettingsPatch({ collarColor: collarAttr });
        return;
      }

      const tagMatAttr = target.dataset.tagmat;
      if (isNameTagMaterial(tagMatAttr)) {
        const curId = (settings.catBreed || 'black').trim();
        if (!isNonCatBreedId(curId)) {
          const activeCat = catList.find((c) => c.id === curId) ?? catList[0];
          const curEntry = resolveCatNameTagEntry(
            curId,
            settings.catNameTags,
            activeCat?.name,
            activeCat?.builtin !== false,
          );
          void applySettingsPatch({
            catNameTags: {
              ...(settings.catNameTags ?? {}),
              [curId]: { ...curEntry, material: tagMatAttr },
            },
          });
        }
        return;
      }

      const pointer = target.dataset.pointer;
      if (pointer === 'mouse' || pointer === 'trackpad') {
        void applySettingsPatch({ trackpadEnabled: pointer === 'trackpad' });
        return;
      }

      const finish = target.dataset.finish;
      if (finish === 'black' || finish === 'white') {
        void applySettingsPatch({ whiteKeyboard: finish === 'white' });
        return;
      }

      const kbLayoutAttr = target.dataset.kblayout;
      if (isKeyboardLayoutId(kbLayoutAttr)) {
        void applySettingsPatch({ keyboardLayout: kbLayoutAttr });
        return;
      }

      const kbOrientAttr = target.dataset.kborient;
      if (kbOrientAttr === 'cat' || kbOrientAttr === 'viewer') {
        void applySettingsPatch({ keyboardOrientation: kbOrientAttr });
        return;
      }

      const tailModeAttr = target.dataset.tailmode;
      if (
        tailModeAttr === 'smart' ||
        tailModeAttr === 'custom' ||
        tailModeAttr === 'edge' ||
        tailModeAttr === 'off'
      ) {
        void applySettingsPatch({ tailKeyMode: tailModeAttr });
        return;
      }

      const breedAttr = target.dataset.breed;
      if (breedAttr) {
        if (nameTagDebounceTimer !== null) {
          window.clearTimeout(nameTagDebounceTimer);
          nameTagDebounceTimer = null;
        }
        nameTagComposing = false;
        const patch: Partial<AppSettings> = { catBreed: breedAttr };
        if (breedAttr === 'naiwa') patch.renderMode = '3d';
        void applySettingsPatch(patch);
        return;
      }

      switch (target.dataset.action) {
        case 'toggle-privacy':
          void applySettingsPatch({ privacyPasswordGuard: !(settings.privacyPasswordGuard !== false) });
          break;
        case 'toggle-hide-from-capture':
          void applySettingsPatch({ hideFromCapture: !settings.hideFromCapture });
          break;
        case 'toggle-bubbles':
          void applySettingsPatch({ showKeyBubbles: !settings.showKeyBubbles });
          break;
        case 'toggle-lock':
          void applySettingsPatch({ clickThroughLocked: !settings.clickThroughLocked });
          closeMenu();
          break;
        case 'toggle-sound':
          void applySettingsPatch({ soundEnabled: !settings.soundEnabled });
          break;
        case 'toggle-idle-purr':
          void applySettingsPatch({ idlePurrEnabled: !settings.idlePurrEnabled });
          break;
        case 'toggle-typing-sound':
          void applySettingsPatch({ typingSoundEnabled: !settings.typingSoundEnabled });
          break;
        case 'toggle-companion-enabled': {
          const curEnabled = settings.companionMode !== 'quiet';
          void applySettingsPatch({
            companionMode: curEnabled ? 'quiet' : 'clingy',
          });
          break;
        }
        case 'toggle-companion-night-lamp':
          void applySettingsPatch({ companionNightLamp: !(settings.companionNightLamp !== false) });
          break;
        case 'toggle-companion-worry': {
          const drawer = document.getElementById('companion-worry-drawer');
          const toggleBtn = document.getElementById('btn-companion-worry-toggle');
          const input = document.getElementById('companion-worry-input') as HTMLInputElement | null;
          if (drawer) {
            const nextOpen = drawer.classList.contains('hidden');
            drawer.classList.toggle('hidden', !nextOpen);
            toggleBtn?.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
            if (nextOpen && input) {
              requestAnimationFrame(() => input.focus());
            }
          }
          break;
        }
        case 'toggle-mute': {
          const curVol = normalizeVolume(settings.soundVolume);
          const currentlyMuted = Boolean(settings.soundMuted) || curVol <= 0.001;
          if (currentlyMuted) {
            const nextVol = curVol <= 0.001 ? 0.5 : curVol;
            void invoke('preview_sound_volume', { volume: nextVol, muted: false }).catch(() => {});
            void applySettingsPatch({ soundMuted: false, soundVolume: nextVol });
          } else {
            void invoke('preview_sound_volume', { volume: curVol, muted: true }).catch(() => {});
            void applySettingsPatch({ soundMuted: true });
          }
          break;
        }
        case 'toggle-expression-hotkeys':
          void applySettingsPatch({ expressionHotkeys: !(settings.expressionHotkeys !== false) });
          break;
        case 'toggle-top':
          void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
          break;
        case 'restore-pet-status':
          void invoke<PetRuntimeStatus>('set_pet_visible_from_menu', { visible: true })
            .then((next) => {
              petRuntimeStatus = next;
              syncPetRuntimeUI();
            })
            .catch(() => {});
          break;
        case 'toggle-pet-visible': {
          const currentlyVisible = petRuntimeStatus.visible && !petRuntimeStatus.pausedGuard;
          void invoke<PetRuntimeStatus>('set_pet_visible_from_menu', {
            visible: !currentlyVisible,
          })
            .then((next) => {
              petRuntimeStatus = next;
              syncPetRuntimeUI();
            })
            .catch(() => {});
          break;
        }
        case 'toggle-pause-guard':
          void invoke<PetRuntimeStatus>('toggle_pause_guard_from_menu')
            .then((next) => {
              petRuntimeStatus = next;
              syncPetRuntimeUI();
            })
            .catch(() => {});
          break;
        case 'toggle-yield-fullscreen':
          void applySettingsPatch({ yieldOnFullscreen: !settings.yieldOnFullscreen });
          break;
        case 'toggle-autostart':
          void applyAutostartMode(!settings.autostart, false);
          break;
        case 'toggle-autostart-admin':
          if (adminStatus.supported) {
            void applyAutostartMode(true, !(settings.autostart && settings.autostartAdmin));
          }
          break;
        case 'toggle-obs': {
          const nextObs = !settings.obsEnabled;
          void applySettingsPatch({
            obsEnabled: nextObs,
            obsHidePet: nextObs ? settings.obsHidePet : false,
          });
          break;
        }
        case 'copy-obs':
          void copyObsUrl();
          break;
        case 'toggle-obs-hide': {
          const nextHide = !settings.obsHidePet;
          void applySettingsPatch({ obsHidePet: nextHide });
          if (nextHide) {
            closeMenu();
          }
          break;
        }
        case 'toggle-live-capture': {
          const nextLive = !settings.liveCaptureEnabled;
          void applySettingsPatch({
            liveCaptureEnabled: nextLive,
            liveHidePet: nextLive ? Boolean(settings.liveHidePet) : false,
          });
          break;
        }
        case 'toggle-live-hide': {
          const nextHide = !settings.liveHidePet;
          void applySettingsPatch({ liveHidePet: nextHide });
          if (nextHide) {
            closeMenu();
          }
          break;
        }
        case 'toggle-mcp':
          void applySettingsPatch({ mcpEnabled: !settings.mcpEnabled });
          break;
        case 'toggle-ask-bubble':
          void applySettingsPatch({ askBubbleEnabled: !settings.askBubbleEnabled });
          break;
        case 'toggle-switch-animation':
          void applySettingsPatch({ laoWuHandover: settings.laoWuHandover === false });
          break;
        case 'toggle-hud-hotkey-row':
          hudHotkeyDrawerOpen = !hudHotkeyDrawerOpen;
          renderHudHotkeyUI();
          break;
        case 'copy-mcp':
          void copyMcpConfig();
          break;
        case 'copy-hooks':
          void copyAgentHooksConfig();
          break;
        case 'open-wardrobe':
          void invoke('open_wardrobe_window').catch(() => {});
          break;
        case 'copy-visit-uid': {
          void resolveCanonicalMenuVisitUid(inTauriMode, getCurrentMenuIdentityScope()).then((uid) =>
            copyTextToClipboard(uid).then((ok) => {
              if (ok) {
                showMenuVisitBanner(`✓ 已复制 ${uid}！快发给好友`, 'ok', false);
              }
            }),
          );
          break;
        }
        case 'visit-knock': {
          const knockBtn = document.getElementById('btn-visit-knock') as HTMLButtonElement | null;
          if (knockBtn?.classList.contains('is-waiting')) {
            cancelMenuOutgoingKnock();
            break;
          }
          const input = document.getElementById('visit-target-uid-input') as HTMLInputElement | null;
          const uid = normalizeUidInput(input?.value || '');
          if (!UID_PATTERN.test(uid)) {
            showMenuVisitBanner('请输入正确的好友 UID（如 KC-7K9M3P2）', 'error', false);
            if (input) {
              input.classList.remove('is-shake');
              void input.offsetWidth;
              input.classList.add('is-shake');
              input.focus();
            }
            break;
          }
          if (input) input.value = uid;
          const scope = getCurrentMenuIdentityScope();
          const savedMatch = (lastMenuVisitSnap?.savedFriends ?? getSavedFriends(scope)).find((f) => f.uid === uid);
          const recentMatch = (lastMenuVisitSnap?.recentFriends ?? getRecentFriends(scope)).find((f) => f.uid === uid);
          const displayLabel = savedMatch
            ? savedMatch.remark || savedMatch.lastNick || uid
            : recentMatch?.nick;
          startOptimisticMenuKnock(uid, displayLabel);
          void sendVisitMenuCmd({ action: 'knock', targetUid: uid, mode: 'desk' });
          break;
        }
        case 'visit-cancel-knock':
          cancelMenuOutgoingKnock();
          break;
        case 'visit-dismiss-notice':
          showMenuVisitBanner('', 'info', false);
          void sendVisitMenuCmd({ action: 'clear-notice' });
          break;
        case 'visit-save-friend': {
          const uidInput = document.getElementById('visit-target-uid-input') as HTMLInputElement | null;
          const uid = normalizeUidInput(uidInput?.value || '');
          if (!UID_PATTERN.test(uid)) {
            showMenuVisitBanner('请输入正确的好友 UID（如 KC-7K9M3P2）', 'error', false);
            if (uidInput) {
              uidInput.classList.remove('is-shake');
              void uidInput.offsetWidth;
              uidInput.classList.add('is-shake');
              uidInput.focus();
            }
            break;
          }
          if (uidInput) uidInput.value = uid;
          const myUid = lastMenuVisitSnap?.myUid || readStoredLocalVisitUid();
          if (myUid && uid === myUid) {
            showMenuVisitBanner('不能加自己为好友哦~', 'warn', false);
            break;
          }
          showMenuVisitBanner(`📨 正在向 ${uid} 发送好友申请，等待对方同意…`, 'waiting', false);
          void sendVisitMenuCmd({ action: 'send-uid-friend-req', targetUid: uid, note: '' });
          break;
        }
        case 'visit-save-current-peer': {
          const peer = lastMenuVisitSnap?.room?.peer;
          if (!peer || !UID_PATTERN.test(peer.uid)) break;
          showMenuVisitBanner(`📨 已向「${peer.nick}」发送好友申请，等待对方同意…`, 'waiting', false);
          void sendVisitMenuCmd({ action: 'send-uid-friend-req', targetUid: peer.uid, note: '刚刚一起串门呀~' });
          break;
        }
        case 'visit-switch-subtab': {
          const rawTab = target.dataset.subtab;
          if (rawTab === 'friends' || rawTab === 'match') {
            visitSubTab = rawTab;
            saveLastVisitSubtab(rawTab);
            syncVisitSubtabDom(lastMenuVisitSnap);
          }
          break;
        }
        case 'visit-cycle-door-policy': {
          if (target.dataset.mode === 'match-scope' || isVisitMatchScopeHeader(lastMenuVisitSnap)) {
            break;
          }
          const cur = normalizeVisitDoorPolicy(lastMenuVisitSnap?.doorPolicy ?? getSavedVisitDoorPolicy());
          const order: VisitDoorPolicy[] = ['friends', 'all', 'dnd'];
          const nextPolicy = order[(order.indexOf(cur) + 1) % order.length];
          const policy = saveVisitDoorPolicy(nextPolicy);
          void sendVisitMenuCmd({ action: 'set-door-policy', policy });
          const label =
            policy === 'friends'
              ? '⭐ 已切为「仅好友可敲门」，防陌生人打扰'
              : policy === 'dnd'
                ? '🌙 已开启串门勿扰模式'
                : '🔓 已允许凭 UID 敲门串门';
          if (lastMenuVisitSnap) {
            const nextFriends =
              policy === 'dnd' && lastMenuVisitSnap.phase === 'idle' && !lastMenuVisitSnap.outgoingKnock && !lastMenuVisitSnap.matching
                ? (lastMenuVisitSnap.savedFriends ?? []).map((f) => (f.online ? { ...f, online: false } : f))
                : lastMenuVisitSnap.savedFriends;
            renderMenuVisitSnapshot({ ...lastMenuVisitSnap, doorPolicy: policy, savedFriends: nextFriends });
          } else {
            syncDoorCycleBtn(policy);
            document.getElementById('visit-card')?.classList.toggle('is-visit-dnd', policy === 'dnd' && visitSubTab === 'friends');
          }
          showMenuVisitBanner(label, 'info', false);
          break;
        }
        case 'visit-set-door-policy': {
          const policy = saveVisitDoorPolicy(normalizeVisitDoorPolicy(target.dataset.policy));
          void sendVisitMenuCmd({ action: 'set-door-policy', policy });
          const label =
            policy === 'friends'
              ? '⭐ 已切为「仅好友可敲门」，防路人打扰'
              : policy === 'dnd'
                ? '🌙 已开启串门勿扰模式'
                : '🔓 已允许凭 UID 敲门串门';
          if (lastMenuVisitSnap) {
            const nextFriends =
              policy === 'dnd' && lastMenuVisitSnap.phase === 'idle' && !lastMenuVisitSnap.outgoingKnock && !lastMenuVisitSnap.matching
                ? (lastMenuVisitSnap.savedFriends ?? []).map((f) => (f.online ? { ...f, online: false } : f))
                : lastMenuVisitSnap.savedFriends;
            renderMenuVisitSnapshot({ ...lastMenuVisitSnap, doorPolicy: policy, savedFriends: nextFriends });
          }
          showMenuVisitBanner(label, 'info', false);
          break;
        }
        case 'visit-pick-vibe': {
          const vibe = normalizeMenuMatchVibe(target.dataset.vibe);
          if (lastMenuVisitSnap?.matching) {
            if (vibe !== selectedMenuMatchVibe) {
              const hintEl = document.getElementById('visit-match-vibe-hint');
              if (hintEl) {
                hintEl.textContent = '⏳ 正在匹配中，点上方取消后再切换玩法';
              }
            }
            break;
          }
          // Clicking an already-selected intent toggles back to pure full-pool random matching ('any')
          selectedMenuMatchVibe = selectedMenuMatchVibe === vibe ? 'any' : vibe;
          saveLastVisitMatchVibe(selectedMenuMatchVibe);
          renderMenuMatchVibeGrid(lastMenuVisitSnap);
          break;
        }
        case 'visit-match-toggle': {
          if (lastMenuVisitSnap?.matching) {
            void sendVisitMenuCmd({ action: 'match-cancel' });
          } else {
            const picked = resolveMenuMatchVibeOption(selectedMenuMatchVibe);
            const bannerText =
              selectedMenuMatchVibe === 'any'
                ? '🎲 正在加入全形态匿名盲盒匹配池…'
                : `${picked.emoji} 正在匹配「${picked.ctaLabel}」，同选玩家将直接开局…`;
            showMenuVisitBanner(bannerText, 'waiting', false);
            void sendVisitMenuCmd({ action: 'match-join', vibe: selectedMenuMatchVibe });
          }
          break;
        }
        case 'visit-toggle-route-panel': {
          toggleVisitRoutePanel();
          break;
        }
        case 'visit-probe-routes': {
          setVisitRouteStatus('正在并发探测当前服务池线路延迟…', false);
          void sendVisitMenuCmd({ action: 'route-probe' });
          break;
        }
        case 'visit-toggle-route-editor': {
          toggleVisitRouteEditor();
          break;
        }
        case 'visit-add-route-row': {
          appendVisitRouteEditorRow('', '');
          break;
        }
        case 'visit-save-route-pool': {
          submitVisitRouteEditor();
          break;
        }
        case 'visit-toggle-share-key': {
          visitShareIncludeKey = !visitShareIncludeKey;
          syncVisitShareKeyToggleUI();
          break;
        }
        case 'visit-clear-route-key': {
          visitRouteClearKeyRequested = !visitRouteClearKeyRequested;
          syncVisitRouteClearKeyUI();
          break;
        }
        case 'visit-delete-route-pool': {
          const targetId = visitRouteEditingPoolId;
          if (!targetId || targetId === OFFICIAL_POOL_ID || targetId === SELF_HOSTED_POOL_ID) break;
          document.getElementById('visit-route-editor')?.classList.add('hidden');
          visitRouteEditingPoolId = null;
          visitRouteClearKeyRequested = false;
          setVisitRouteStatus('已删除该自定义服务池', false);
          void sendVisitMenuCmd({ action: 'route-delete-pool', poolId: targetId });
          break;
        }
        case 'visit-copy-route-share': {
          const cfg = lastMenuVisitSnap?.routeConfig ?? loadVisitRouteConfig();
          const pool = getActiveVisitRoutePool(cfg);
          if (!pool.entries.some((e) => e.enabled)) {
            setVisitRouteStatus('当前服务池暂无可分享的线路入口', true);
            break;
          }
          const includeKey = Boolean(pool.hasAccessKey && visitShareIncludeKey);
          visitShareIncludeKey = false;
          syncVisitShareKeyToggleUI();
          setVisitRouteStatus(
            includeKey
              ? `✓ 已请求复制「${pool.name}」分享码（含密钥，请妥善保管）`
              : `✓ 已请求复制「${pool.name}」分享码（不含访问密钥）`,
            false,
          );
          void sendVisitMenuCmd({ action: 'route-copy-share', poolId: pool.id, includeKey });
          break;
        }
        case 'visit-toggle-route-import': {
          toggleVisitRouteImportBox();
          break;
        }
        case 'visit-submit-route-import': {
          const input = document.getElementById('vr-import-input') as HTMLInputElement | null;
          const raw = input?.value.trim() || '';
          const decoded = decodeRoutePoolShareCode(raw);
          if (!decoded.ok) {
            setVisitRouteStatus(`⚠️ ${decoded.error}`, true);
            break;
          }
          if (input) input.value = '';
          document.getElementById('visit-route-import-box')?.classList.add('hidden');
          setVisitRouteStatus(`✓ 正在导入并切换至「${decoded.pool.name}」…`, false);
          void sendVisitMenuCmd({ action: 'route-import-share', code: raw });
          break;
        }
        case 'visit-friend-request': {
          void sendVisitMenuCmd({ action: 'friend-request' });
          break;
        }
        case 'visit-friend-accept': {
          void sendVisitMenuCmd({ action: 'friend-reply', accept: true });
          break;
        }
        case 'visit-friend-decline': {
          void sendVisitMenuCmd({ action: 'friend-reply', accept: false });
          break;
        }
        case 'visit-send-preset': {
          const presetId = target.dataset.preset || '';
          if (presetId) {
            void sendVisitMenuCmd({ action: 'send-preset-bubble', presetId });
          }
          break;
        }
        case 'visit-accept':
          void sendVisitMenuCmd({ action: 'accept' });
          closeMenu();
          break;
        case 'visit-decline':
          void sendVisitMenuCmd({ action: 'decline' });
          break;
        case 'visit-leave':
          void sendVisitMenuCmd({ action: 'leave' });
          break;
        case 'visit-open-piano':
          void sendVisitMenuCmd({ action: 'open-piano-coop' });
          closeMenu();
          break;
        case 'visit-send-bubble': {
          const input = document.getElementById('visit-bubble-input') as HTMLInputElement | null;
          const txt = (input?.value || '').trim().slice(0, 24);
          if (!txt) break;
          if (input) input.value = '';
          void sendVisitMenuCmd({ action: 'send-bubble', text: txt });
          break;
        }
        case 'visit-demo-knock':
          void sendVisitMenuCmd({ action: 'demo-knock', breed: 'orange-tabby', nick: '大橘猫' });
          closeMenu();
          break;
        case 'open-tail-picker':
          void invoke('open_tail_picker_from_menu');
          break;
        case 'toggle-fishing':
          if (!fishingState.active && isVisitMultiplayerLocked()) {
            showSoloGameVisitLockNotice();
            break;
          }
          void sendFishingCommand({ action: fishingState.active ? 'stop' : 'start' });
          break;
        case 'toggle-teaser-wand':
          if (!teaserWandState.active && isVisitMultiplayerLocked()) {
            showSoloGameVisitLockNotice();
            break;
          }
          void sendTeaserWandCommand({ action: teaserWandState.active ? 'stop' : 'start' });
          break;
        case 'toggle-cafe':
          if (settings.catBreed === 'dafeiyu' || isOpenCharacterSkinId(settings.catBreed)) break;
          if (!cafeActive && isVisitMultiplayerLocked()) {
            showSoloGameVisitLockNotice();
            break;
          }
          void sendFishingCommand({ action: cafeActive ? 'cafe-stop' : 'cafe-start' });
          break;
        case 'toggle-piano':
          if (isOpen2DOnlySkinId(settings.catBreed)) break;
          if (!pianoActive && isVisitMultiplayerLocked()) {
            showSoloGameVisitLockNotice();
            break;
          }
          void sendFishingCommand({ action: pianoActive ? 'piano-stop' : 'piano-start' });
          break;
        case 'toggle-piano-dock': {
          const nextPinned = !isSkillPinnedToDock(CAT_PIANO_SKILL_ID);
          setSkillPinnedToDock(CAT_PIANO_SKILL_ID, nextPinned);
          if (inTauriMode) {
            void emit(SKILL_DOCK_EVENT_PIN, {
              skillId: CAT_PIANO_SKILL_ID,
              pinned: nextPinned,
            }).catch(() => {});
          }
          syncFishingUI();
          break;
        }
        case 'open-piano-guide':
          if (inTauriMode) {
            void invoke('skills_open_window', { id: CAT_PIANO_SKILL_ID }).catch(() => {});
          }
          break;
        case 'toggle-fishing-typing': {
          const nextMode: FishingRuleMode = fishingState.ruleMode === 'focus' ? 'casual' : 'focus';
          fishingState.ruleMode = nextMode;
          fishingState.typingCountEnabled = nextMode === 'focus';
          syncFishingUI();
          void sendFishingCommand({ action: 'set-rule-mode', mode: nextMode });
          break;
        }
        case 'feed-treat': {
          if (isNonCatBreedId(settings.catBreed)) break;
          if (isVisitMultiplayerLocked()) {
            showSoloGameVisitLockNotice();
            break;
          }
          const flavor = normalizeTreatFlavor(settings.treatFlavor);
          if (fishingState.treatBag[flavor] >= 1 || fishingState.ingredients[flavor] >= 1) {
            void sendFishingCommand({ action: 'feed-treat', flavor });
          } else {
            // If current flavor is empty, auto-expand the flavor drawer so user can switch or see stock
            interactCollapsed.treat = false;
            saveInteractCollapsed(interactCollapsed);
            syncInteractCollapseUI();
          }
          break;
        }
        case 'toggle-wear-crown':
          if (fishingState.crownUnlocked) {
            const nextWear = !fishingState.wearCrown;
            fishingState.wearCrown = nextWear;
            if (nextWear && fishingState.wearDiamondCrown) {
              fishingState.wearDiamondCrown = false;
            }
            if (nextWear && fishingState.wearTwinCrown) {
              fishingState.wearTwinCrown = false;
            }
            if (nextWear && knittingState.wearSantaHat) {
              knittingState = { ...knittingState, wearSantaHat: false };
              broadcastKnittingState(knittingState);
            }
            syncFishingUI();
            syncInteractCollapseUI();
            void sendFishingCommand({ action: 'toggle-crown', wear: nextWear });
          }
          break;
        case 'toggle-wear-diamond-crown':
          if (fishingState.diamondCrownUnlocked) {
            const nextWear = !fishingState.wearDiamondCrown;
            fishingState.wearDiamondCrown = nextWear;
            if (nextWear && fishingState.wearCrown) {
              fishingState.wearCrown = false;
            }
            if (nextWear && fishingState.wearTwinCrown) {
              fishingState.wearTwinCrown = false;
            }
            if (nextWear && knittingState.wearSantaHat) {
              knittingState = { ...knittingState, wearSantaHat: false };
              broadcastKnittingState(knittingState);
            }
            syncFishingUI();
            syncInteractCollapseUI();
            void sendFishingCommand({ action: 'toggle-diamond-crown', wear: nextWear });
          }
          break;
        case 'toggle-wear-twin-crown':
          if (fishingState.twinCrownUnlocked) {
            const nextWear = !fishingState.wearTwinCrown;
            fishingState.wearTwinCrown = nextWear;
            if (nextWear && fishingState.wearCrown) {
              fishingState.wearCrown = false;
            }
            if (nextWear && fishingState.wearDiamondCrown) {
              fishingState.wearDiamondCrown = false;
            }
            if (nextWear && knittingState.wearSantaHat) {
              knittingState = { ...knittingState, wearSantaHat: false };
              broadcastKnittingState(knittingState);
            }
            syncFishingUI();
            syncInteractCollapseUI();
            void sendFishingCommand({ action: 'toggle-twin-crown', wear: nextWear });
          }
          break;
        case 'toggle-wear-santa-hat':
          if (knittingState.santaHatUnlocked) {
            const nextWear = !knittingState.wearSantaHat;
            knittingState = { ...knittingState, wearSantaHat: nextWear };
            if (nextWear && fishingState.wearCrown) {
              fishingState.wearCrown = false;
              void sendFishingCommand({ action: 'toggle-crown', wear: false });
            }
            if (nextWear && fishingState.wearDiamondCrown) {
              fishingState.wearDiamondCrown = false;
              void sendFishingCommand({ action: 'toggle-diamond-crown', wear: false });
            }
            if (nextWear && fishingState.wearTwinCrown) {
              fishingState.wearTwinCrown = false;
              void sendFishingCommand({ action: 'toggle-twin-crown', wear: false });
            }
            broadcastKnittingState(knittingState);
            syncFishingUI();
            syncInteractCollapseUI();
          }
          break;
        case 'toggle-wear-christmas-scarf':
          if (knittingState.christmasScarfUnlocked && !isNonCatBreedId(settings.catBreed)) {
            const nextWear = !knittingState.wearChristmasScarf;
            knittingState = { ...knittingState, wearChristmasScarf: nextWear };
            broadcastKnittingState(knittingState);
            syncFishingUI();
            syncInteractCollapseUI();
          }
          break;
        case 'toggle-gold-rod':
          if (fishingState.goldRodUnlocked || fishingState.crownUnlocked) {
            const nextUse = !fishingState.useGoldRod;
            fishingState.goldRodUnlocked = true;
            fishingState.useGoldRod = nextUse;
            if (nextUse) fishingState.useDiamondRod = false;
            syncFishingUI();
            void sendFishingCommand({ action: 'toggle-gold-rod', use: nextUse });
          }
          break;
        case 'toggle-diamond-rod':
          if (fishingState.diamondRodUnlocked || fishingState.diamondCrownUnlocked) {
            const nextUse = !fishingState.useDiamondRod;
            fishingState.diamondRodUnlocked = true;
            fishingState.useDiamondRod = nextUse;
            if (nextUse) fishingState.useGoldRod = false;
            syncFishingUI();
            void sendFishingCommand({ action: 'toggle-diamond-rod', use: nextUse });
          }
          break;
        case 'toggle-aquarium': {
          const nextEnabled = !aquariumEnabled;
          aquariumEnabled = nextEnabled;
          syncFishingUI();
          void sendFishingCommand({ action: 'toggle-aquarium', enabled: nextEnabled });
          break;
        }
        case 'restart-admin':
          if (adminStatus.supported && !adminStatus.elevated) {
            closeMenu();
            void invoke('restart_as_admin').catch(() => {});
          }
          break;
        case 'mac-input-diag':
          if (adminStatus.macInputDiag) {
            closeMenu();
            void invoke('diagnose_macos_input').catch(() => {});
          }
          break;
        case 'wayland-input-hint':
          if (adminStatus.linuxWaylandInputHint && !waylandGrantInFlight) {
            waylandGrantInFlight = true;
            const cmd = 'sudo usermod -aG input "$USER"';
            const label = macInputDiagLabelEl;
            if (btnMacInputDiagEl) btnMacInputDiagEl.disabled = true;
            if (btnHeaderAdminEl) btnHeaderAdminEl.disabled = true;
            const restoreLabel = () => {
              if (label && adminStatus.linuxWaylandInputHint) {
                label.textContent = t('menu.wayland_input_hint');
              }
            };
            // Preferred: one-click polkit authorization (adds `input` group + live ACL, takes
            // effect within seconds). Fall back to copying the manual command.
            invoke('linux_grant_input_access')
              .then(() => {
                adminStatus.linuxWaylandInputHint = false;
                if (label) label.textContent = t('toast.wayland_grant_ok');
                window.setTimeout(() => {
                  syncUI();
                }, 2600);
              })
              .catch(() => {
                void copyTextToClipboard(cmd)
                  .then(() => {
                    if (label) label.textContent = `${t('toast.wayland_grant_denied')} (${cmd})`;
                  })
                  .catch(() => {});
                window.setTimeout(restoreLabel, 5000);
              })
              .finally(() => {
                waylandGrantInFlight = false;
                if (btnMacInputDiagEl) btnMacInputDiagEl.disabled = false;
                if (btnHeaderAdminEl) {
                  btnHeaderAdminEl.disabled = adminStatus.supported && adminStatus.elevated;
                }
              });
          }
          break;
        case 'desktop-shortcut':
          void createDesktopShortcut();
          break;
        case 'reset-pos':
          void invoke('reset_position');
          closeMenu();
          break;
        case 'check-update':
          void triggerManualUpdateCheck();
          break;
        case 'open-update-changelog': {
          const url =
            cachedUpdateInfo?.changelogUrl ||
            cachedUpdateInfo?.releaseUrl ||
            'https://github.com/YuanXia119/KuroCat-2K/releases/latest';
          void invoke('open_release_page', { url });
          closeMenu();
          break;
        }
        case 'quit':
          flushCurrentTabScroll();
          void invoke('quit_app');
          break;
      }
    });
  });

  if (langSelectEl) {
    langSelectEl.addEventListener('change', () => {
      void initReadyPromise.then(() => {
        void applySettingsPatch({ language: normalizeLanguageSetting(langSelectEl.value) });
      });
    });
  }

  document.querySelectorAll<HTMLSelectElement>('[data-obs-eye-anchor-select]').forEach((sel) => {
    sel.addEventListener('change', () => {
      void initReadyPromise.then(() => {
        void applySettingsPatch({ obsEyeAnchor: normalizeObsEyeAnchor(sel.value) });
      });
    });
  });

  if (displaySelectEl) {
    displaySelectEl.addEventListener('change', () => {
      syncDisplaySelectTooltip();
      const nextId = displaySelectEl.value || null;
      void initReadyPromise.then(() =>
        invoke<DisplaySelectorState>('select_display_from_menu', { displayId: nextId })
          .then((next) => {
            displaySelectorState = next;
            syncDisplaySelectorUI();
          })
          .catch(() => {}),
      );
    });
  }

  const commitNameTagInput = (immediate: boolean) => {
    if (!nameTagInputEl) return;
    if (nameTagClearBtnEl) {
      nameTagClearBtnEl.classList.toggle('hidden', nameTagInputEl.value.trim().length === 0);
    }
    if (nameTagDebounceTimer !== null) {
      window.clearTimeout(nameTagDebounceTimer);
      nameTagDebounceTimer = null;
    }
    const flush = () => {
      nameTagDebounceTimer = null;
      const curId = (settings.catBreed || 'black').trim();
      if (isNonCatBreedId(curId)) return;
      const activeCat = catList.find((c) => c.id === curId) ?? catList[0];
      const curEntry = resolveCatNameTagEntry(
        curId,
        settings.catNameTags,
        activeCat?.name,
        activeCat?.builtin !== false,
      );
      const clean = sanitizeTagName(nameTagInputEl.value);
      if (clean === curEntry.name) {
        return;
      }
      const curCollar =
        settings.collarColor === 'red' ||
        settings.collarColor === 'blue' ||
        settings.collarColor === 'pink' ||
        settings.collarColor === 'green'
          ? settings.collarColor
          : 'none';
      const nextTags: CatNameTagMap = {
        ...(settings.catNameTags ?? {}),
        [curId]: { ...curEntry, name: clean },
      };
      const patch: Partial<AppSettings> = { catNameTags: nextTags };
      if (clean.length > 0 && curCollar === 'none' && !hasActivePlazaNeckAccessory()) {
        patch.collarColor = 'red';
      }
      void initReadyPromise.then(() => applySettingsPatch(patch));
    };
    if (immediate) {
      flush();
    } else {
      nameTagDebounceTimer = window.setTimeout(flush, 150);
    }
  };

  nameTagSwitch?.addEventListener('change', () => {
    const hidden = !nameTagSwitch.checked;
    void initReadyPromise.then(() => {
      const id = settings.catBreed || 'black';
      const cat = catList.find((c) => c.id === id);
      const entry = resolveCatNameTagEntry(id, settings.catNameTags, cat?.name, cat?.builtin !== false);
      return applySettingsPatch({
        catNameTags: { ...settings.catNameTags, [id]: { ...entry, hidden } },
      });
    });
  });

  if (nameTagInputEl) {
    nameTagInputEl.addEventListener('compositionstart', () => {
      nameTagComposing = true;
    });
    nameTagInputEl.addEventListener('compositionend', () => {
      nameTagComposing = false;
      commitNameTagInput(true);
    });
    nameTagInputEl.addEventListener('input', () => {
      if (nameTagComposing) {
        if (nameTagClearBtnEl) {
          nameTagClearBtnEl.classList.toggle('hidden', nameTagInputEl.value.trim().length === 0);
        }
        return;
      }
      commitNameTagInput(false);
    });
    nameTagInputEl.addEventListener('blur', () => {
      if (nameTagComposing) return;
      const clean = sanitizeTagName(nameTagInputEl.value);
      nameTagInputEl.value = clean;
      commitNameTagInput(true);
    });
    nameTagInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && !nameTagComposing) {
        e.preventDefault();
        const clean = sanitizeTagName(nameTagInputEl.value);
        nameTagInputEl.value = clean;
        commitNameTagInput(true);
        nameTagInputEl.blur();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        if (!e.isComposing && !nameTagComposing) {
          nameTagInputEl.blur();
        }
      }
    });
  }

  if (nameTagClearBtnEl) {
    nameTagClearBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (nameTagDebounceTimer !== null) {
        window.clearTimeout(nameTagDebounceTimer);
        nameTagDebounceTimer = null;
      }
      void refreshMenuChatHistory(viewingChatFriendUid, false);
      nameTagComposing = false;
      if (nameTagInputEl) {
        nameTagInputEl.value = '';
      }
      const curId = (settings.catBreed || 'black').trim();
      if (isNonCatBreedId(curId)) return;
      const activeCat = catList.find((c) => c.id === curId) ?? catList[0];
      const curEntry = resolveCatNameTagEntry(
        curId,
        settings.catNameTags,
        activeCat?.name,
        activeCat?.builtin !== false,
      );
      void initReadyPromise.then(() =>
        applySettingsPatch({
          catNameTags: {
            ...(settings.catNameTags ?? {}),
            [curId]: { ...curEntry, name: '' },
          },
        }),
      );
    });
  }

  // Immediately restore remembered tab on first paint to avoid flashing Appearance on recreate
  switchTab(shouldStayOnInteractTab() ? 'interact' : activeTab, false);

  let inTauri = true;
  let loadedWardrobeState: WardrobeState | null = null;
  try {
    const [
      loadedSettings,
      loadedCats,
      loadedWardrobe,
      ver,
      cachedUpd,
      resolvedLoc,
      loadedAdmin,
      loadedRuntime,
      loadedDisplays,
      loadedFishing,
      loadedTeaserWand,
    ] = await Promise.all([
      invoke<AppSettings>('get_settings'),
      invoke<CatSkinConfig[]>('get_cats'),
      invoke<WardrobeState | null>('get_wardrobe_state').catch(() => null),
      invoke<string>('get_app_version'),
      invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
      invoke<string>('get_resolved_locale').catch(() => ''),
      invoke<AdminStatus>('get_admin_status').catch(() => ({ supported: false, elevated: false })),
      invoke<PetRuntimeStatus>('get_pet_runtime_status').catch(() => ({
        visible: true,
        pausedGuard: false,
      })),
      invoke<DisplaySelectorState>('get_display_selector_state').catch(() => ({
        supported: false,
        selectedId: null,
        displays: [],
      })),
      invoke<FishingSnapshot | null>('get_fishing_state').catch(() => null),
      invoke<TeaserWandSnapshot | null>('get_teaser_wand_state').catch(() => null),
    ]);
    settings = loadedSettings;
    loadedWardrobeState = loadedWardrobe;
    adminStatus = loadedAdmin;
    petRuntimeStatus = loadedRuntime;
    displaySelectorState = loadedDisplays;
    if (loadedFishing) {
      applyFishingSnapshot(loadedFishing);
    }
    if (loadedTeaserWand) {
      teaserWandState = loadedTeaserWand;
    }
    // Preserve the user's last active tab across closes/restarts; only force Interact during an active skill workflow.
    if (userTabClickEpoch === 0) {
      activeTab = shouldStayOnInteractTab() ? 'interact' : loadLastMenuTab();
    }
    const filterRemovedBuiltins = (list: CatSkinConfig[]) =>
      list.filter(
        (c) =>
          c.builtin === false ||
          (c.id !== 'silver-shaded' && c.id !== 'maodie' && c.id !== 'banana-cat' && c.id !== 'doge'),
      );
    if (Array.isArray(loadedCats) && loadedCats.length > 0) {
      catList = filterRemovedBuiltins(loadedCats);
    }
    if (ver) {
      currentAppVersion = ver;
    }
    if (cachedUpd) {
      cachedUpdateInfo = cachedUpd;
    }
    if (resolvedLoc) {
      resolvedBackendLocale = resolvedLoc;
    }
  } catch (err) {
    inTauri = false;
    console.warn('Running menu outside Tauri IPC:', err);
    // Allow static browser layout verification via ?lang=en-US&tab=fishing&fishing=1&crown=1
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get('lang');
    if (qLang) {
      settings.language = qLang;
      setActiveLocale(settings.language, resolvedBackendLocale);
      const qLoc = getActiveLocale();
      document.documentElement.lang = qLoc;
      document.documentElement.dir = localeDirection(qLoc);
    }
    if (params.get('obs') === '1') settings.obsEnabled = true;
    if (params.get('live') === '1') settings.liveCaptureEnabled = true;
    if (params.get('mcp') === '0') settings.mcpEnabled = false;
    const qTail = params.get('tail');
    if (qTail === 'smart' || qTail === 'custom' || qTail === 'edge' || qTail === 'off') {
      settings.tailKeyMode = qTail;
    }
    const qBreed = params.get('breed');
    if (qBreed) settings.catBreed = qBreed;
    const qMode = params.get('mode');
    if (qMode === '2d' || qMode === '3d') settings.renderMode = qMode;
    const qCollar = params.get('collar');
    if (
      qCollar === 'none' ||
      qCollar === 'red' ||
      qCollar === 'blue' ||
      qCollar === 'pink' ||
      qCollar === 'green'
    ) {
      settings.collarColor = qCollar;
    }
    const qNameTag = params.get('nametag');
    const qTagMat = params.get('tagmat');
    if (qNameTag !== null || isNameTagMaterial(qTagMat)) {
      const targetId = (settings.catBreed || 'black').trim();
      const baseEntry = resolveCatNameTagEntry(targetId, settings.catNameTags);
      const nextName = qNameTag !== null ? sanitizeTagName(qNameTag) : baseEntry.name;
      const nextMat = isNameTagMaterial(qTagMat) ? qTagMat : baseEntry.material;
      settings.catNameTags = {
        ...(settings.catNameTags ?? {}),
        [targetId]: { name: nextName, material: nextMat },
      };
      if (nextName && settings.collarColor === 'none') {
        settings.collarColor = 'red';
      }
    }
    const qTab = params.get('tab');
    if (qTab === 'appearance' || qTab === 'interact' || qTab === 'visit' || qTab === 'system') {
      activeTab = qTab;
    } else if (qTab === 'fishing') {
      activeTab = 'interact';
    }
    if (params.get('muted') === '1') settings.soundMuted = true;
    const qVol = params.get('vol');
    if (qVol !== null && Number.isFinite(Number(qVol))) {
      settings.soundVolume = normalizeVolume(Number(qVol));
    }
    if (params.get('collapsed') === '1') breedCollapsed = true;
    if (params.get('startup') === '1') interactCollapsed.sysPrivacy = false;
    const qSysAcc = params.get('sysAcc');
    if (qSysAcc && (SYSTEM_ACCORDION_SECTIONS as readonly string[]).includes(qSysAcc)) {
      for (const sec of SYSTEM_ACCORDION_SECTIONS) {
        interactCollapsed[sec] = sec !== qSysAcc;
      }
    }
    if (params.get('admin') === '1') adminStatus = { supported: true, elevated: false };
    const qFed = params.get('fed');
    if (qFed !== null && Number.isFinite(Number(qFed))) {
      settings.treatFedCount = Math.max(0, Math.floor(Number(qFed)));
    }
    const qFlavor = params.get('flavor');
    if (qFlavor === 'chicken' || qFlavor === 'salmon' || qFlavor === 'lobster') {
      settings.treatFlavor = qFlavor;
    }
    if (params.get('fishing') === '1') fishingState.active = true;
    const qCasts = params.get('casts');
    if (qCasts !== null && Number.isFinite(Number(qCasts))) {
      fishingState.fishingCasts = Math.max(0, Math.floor(Number(qCasts)));
    }
    const qTyping = params.get('typing');
    if (qTyping !== null && Number.isFinite(Number(qTyping))) {
      fishingState.typingProgress = Math.max(0, Math.floor(Number(qTyping)));
    }
    const qRule = params.get('rule');
    const qTypingOn = params.get('typingOn');
    if (qRule === 'focus' || qTypingOn === '1' || qTypingOn === 'true') {
      fishingState.ruleMode = 'focus';
      fishingState.typingCountEnabled = true;
    } else if (qRule === 'casual') {
      fishingState.ruleMode = 'casual';
      fishingState.typingCountEnabled = false;
    }
    const qCrown = params.get('crown');
    if (qCrown === '1') {
      fishingState.crownUnlocked = true;
      fishingState.wearCrown = true;
      fishingState.goldRodUnlocked = true;
      fishingState.useGoldRod = true;
      fishingState.dexCounts.crown = 1;
    } else if (qCrown === 'unlocked') {
      fishingState.crownUnlocked = true;
      fishingState.wearCrown = false;
      fishingState.goldRodUnlocked = true;
      fishingState.useGoldRod = true;
      fishingState.dexCounts.crown = 1;
    }
    const qSanta = params.get('santa');
    if (qSanta === '1') {
      knittingState = { ...knittingState, totalSeconds: KNITTING_TARGET_SECONDS, santaHatUnlocked: true, wearSantaHat: true, santaHatBubbleDismissed: true };
    } else if (qSanta === 'unlocked') {
      knittingState = { ...knittingState, totalSeconds: KNITTING_TARGET_SECONDS, santaHatUnlocked: true, wearSantaHat: false, santaHatBubbleDismissed: true };
    } else if (qSanta === 'knitting') {
      knittingState = { ...knittingState, totalSeconds: Math.round(KNITTING_TARGET_SECONDS * 0.48), santaHatUnlocked: false, wearSantaHat: false, santaHatBubbleDismissed: false };
    }
    const qScarf = params.get('scarf');
    if (qScarf === '1') {
      knittingState = {
        ...knittingState,
        totalSeconds: Math.max(knittingState.totalSeconds, KNITTING_TARGET_SECONDS),
        santaHatUnlocked: true,
        scarfSeconds: KNITTING_SCARF_TARGET_SECONDS,
        christmasScarfUnlocked: true,
        wearChristmasScarf: true,
        christmasScarfBubbleDismissed: true,
      };
    } else if (qScarf === 'unlocked') {
      knittingState = {
        ...knittingState,
        totalSeconds: Math.max(knittingState.totalSeconds, KNITTING_TARGET_SECONDS),
        santaHatUnlocked: true,
        scarfSeconds: KNITTING_SCARF_TARGET_SECONDS,
        christmasScarfUnlocked: true,
        wearChristmasScarf: false,
        christmasScarfBubbleDismissed: true,
      };
    }
    const qIng = params.get('ing');
    if (qIng) {
      const [c, s, l] = qIng.split(',').map((v) => Math.max(0, Math.floor(Number(v) || 0)));
      fishingState.treatBag = { chicken: c ?? 0, salmon: s ?? 0, lobster: l ?? 0 };
      fishingState.dexCounts.drumstick = Math.max(fishingState.dexCounts.drumstick, c ?? 0);
      fishingState.dexCounts.salmon = Math.max(fishingState.dexCounts.salmon, s ?? 0);
      fishingState.dexCounts.lobster = Math.max(fishingState.dexCounts.lobster, l ?? 0);
    }
    const qBag = params.get('bag');
    if (qBag) {
      const [c, s, l] = qBag.split(',').map((v) => Math.max(0, Math.floor(Number(v) || 0)));
      fishingState.treatBag = { chicken: c ?? 0, salmon: s ?? 0, lobster: l ?? 0 };
    }
    // Populate built-in characters (+ optional ?custom=N for multi-skin layout verification outside Tauri)
    catList = [
      ...DEFAULT_BUILTIN_CATS.slice(0, 2),
      { ...DEFAULT_BUILTIN_CATS[0], id: 'orange-tabby', name: '大橘猫', emoji: '🍊', furColor: '#e89844', accentColor: '#ff9f43', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'calico', name: '三花猫', emoji: '🌸', furColor: '#fbf7f0', accentColor: '#ff7eb3', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'tuxedo', name: '奶牛猫', emoji: '🐄', furColor: '#1a1b1f', accentColor: '#d0d7de', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'siamese', name: '暹罗猫', emoji: '☕', furColor: '#eee5d8', accentColor: '#c9a679', builtin: true },
      ...DEFAULT_BUILTIN_CATS.slice(2),
    ];
    const customN = Math.max(0, Math.min(24, Number(params.get('custom') || '0') || 0));
    for (let i = 1; i <= customN; i++) {
      catList.push({
        ...DEFAULT_BUILTIN_CATS[0],
        id: `custom-pet-${i}`,
        name: `定制萌宠 ${i}`,
        emoji: i % 2 === 0 ? '🦊' : '🐯',
        furColor: i % 3 === 0 ? '#7ec8e3' : i % 3 === 1 ? '#f4a261' : '#e76f51',
        accentColor: '#c8f538',
        builtin: false,
      });
    }
  }
  inTauriMode = inTauri;
  initInlineWardrobe({
    isTauri: () => inTauriMode,
    getCatBreed: () => settings.catBreed || 'black',
    getRenderMode: () => (settings.renderMode === '2d' ? '2d' : '3d'),
    onAppliedSkin: (nextSettings, nextWardrobe) => {
      if (nextSettings && typeof nextSettings === 'object') {
        settings = nextSettings as AppSettings;
      }
      setInlineWardrobeState(nextWardrobe);
      syncUI();
    },
    onRefreshRequested: async () => {
      if (!inTauriMode) return;
      try {
        const [latestSettings, latestCats, latestWardrobe] = await Promise.all([
          invoke<AppSettings>('get_settings'),
          invoke<CatSkinConfig[]>('get_cats'),
          invoke<WardrobeState | null>('get_wardrobe_state').catch(() => null),
        ]);
        settings = latestSettings;
        if (Array.isArray(latestCats) && latestCats.length > 0) {
          catList = latestCats.filter(
            (c) =>
              c.builtin === false ||
              (c.id !== 'silver-shaded' && c.id !== 'maodie' && c.id !== 'banana-cat' && c.id !== 'doge'),
          );
        }
        if (latestWardrobe) setInlineWardrobeState(latestWardrobe);
        syncUI();
      } catch {}
    },
    onRevealImportedSkins: (opts) => {
      if (breedCollapsed) {
        breedCollapsed = false;
        saveBreedCollapsed(false);
      }
      interactCollapsed.style = true;
      interactCollapsed.display = true;
      saveInteractCollapsed(interactCollapsed);
      syncInteractCollapseUI();
      breedSubtabUserPicked = true;
      activeBreedSubtab = opts?.pinnedFirst ? 'builtin' : 'adopted';
      saveLastBreedSubtab(activeBreedSubtab);
      shouldScrollActiveBreed = true;
      renderBreedPills();
      syncAppearanceSubtabs();
    },
    onRevealPlazaAccessories: () => {
      if (!breedCollapsed) {
        breedCollapsed = true;
        saveBreedCollapsed(true);
        renderBreedPills();
      }
      interactCollapsed.style = false;
      interactCollapsed.display = true;
      saveInteractCollapsed(interactCollapsed);
      syncInteractCollapseUI();
      accSubtabUserPicked = true;
      activeAccSubtab = 'plaza';
      saveLastAccSubtab('plaza');
      syncAppearanceSubtabs();
    },
    onWardrobeDomSynced: () => {
      syncAppearanceSubtabs();
    },
  });
  if (loadedWardrobeState) {
    setInlineWardrobeState(loadedWardrobeState);
  }
  initInlineSkills({
    isTauri: () => inTauriMode,
    onSwitchToInteractTab: () => {
      userTabClickEpoch += 1;
      switchTab('interact');
    },
    onSwitchToVisitGamesTab: () => {
      userTabClickEpoch += 1;
      switchTab('visit');
    },
    onInviteCoopSkill: (skill) => {
      const loc = getActiveLocale();
      const skillName =
        skill.name?.[loc] ||
        skill.name?.['zh-CN'] ||
        skill.name?.['en-US'] ||
        Object.values(skill.name || {})[0] ||
        skill.code ||
        skill.id;
      void sendVisitMenuCmd({
        action: 'invite-coop-skill',
        pluginId: skill.id,
        skillCode: skill.code || '',
        skillName,
        version: skill.version || '1.0.0',
      });
    },
    onCoopSkillsCountChanged: () => {
      syncVisitSubtabDom(lastMenuVisitSnap);
      renderMenuMatchVibeGrid(lastMenuVisitSnap);
    },
    onCheckAppUpdate: () => {
      void triggerManualUpdateCheck();
    },
    isNonCatBreed: () =>
      settings.catBreed === 'dafeiyu' || isOpenCharacterSkinId(settings.catBreed),
    isPianoUnsupportedBreed: () => isOpen2DOnlySkinId(settings.catBreed),
    isCafeActive: () => cafeActive,
    getCafeTodayCups: () => cafeTodayCups,
    onToggleCafeDesktop: () => {
      if (settings.catBreed === 'dafeiyu' || isOpenCharacterSkinId(settings.catBreed)) return;
      if (!cafeActive && isVisitMultiplayerLocked()) {
        showSoloGameVisitLockNotice();
        return;
      }
      void sendFishingCommand({ action: cafeActive ? 'cafe-stop' : 'cafe-start' });
    },
    onStopCafeDesktop: () => {
      if (cafeActive) {
        void sendFishingCommand({ action: 'cafe-stop' });
      }
    },
    isPianoActive: () => pianoActive,
    getPianoPieceTitle: () => pianoPieceTitle,
    onTogglePianoDesktop: () => {
      if (isOpen2DOnlySkinId(settings.catBreed)) return;
      if (!pianoActive && isVisitMultiplayerLocked()) {
        showSoloGameVisitLockNotice();
        return;
      }
      void sendFishingCommand({ action: pianoActive ? 'piano-stop' : 'piano-start' });
    },
    onStopPianoDesktop: () => {
      if (pianoActive) {
        void sendFishingCommand({ action: 'piano-stop' });
      }
    },
    onVisitSoloLockedClick: () => {
      showSoloGameVisitLockNotice();
    },
  });
  await setActiveLocaleAsync(settings.language, resolvedBackendLocale);
  const initLoc = getActiveLocale();
  document.documentElement.lang = initLoc;
  document.documentElement.dir = localeDirection(initLoc);
  onLocaleLoaded(() => {
    const loc = getActiveLocale();
    document.documentElement.lang = loc;
    document.documentElement.dir = localeDirection(loc);
    syncUI();
    renderFooterUpdateState();
  });
  syncUI();
  renderFooterUpdateState();
  await initMenuVisitDrawer(inTauri);
  switchTab(activeTab, false);
  resolveInitReady();

  if (btnBreedCollapseEl) {
    btnBreedCollapseEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.detail > 0) btnBreedCollapseEl.blur();
      breedCollapsed = !breedCollapsed;
      saveBreedCollapsed(breedCollapsed);
      if (!breedCollapsed) {
        interactCollapsed.style = true;
        interactCollapsed.display = true;
        saveInteractCollapsed(interactCollapsed);
        syncInteractCollapseUI();
        shouldScrollActiveBreed = true;
      }
      renderBreedPills();
    });
  }

  if (inTauri) {
    const [isWin7, hkStatus, hudHkStatus] = await Promise.all([
      invoke<boolean>('is_win7_ulw_mode').catch(() => false),
      invoke<string>('get_pause_hotkey_status').catch(() => 'active'),
      invoke<string>('get_hud_hotkey_status').catch(() => 'active'),
    ]);
    if (hkStatus === 'conflict' || hkStatus === 'disabled' || hkStatus === 'active') {
      pauseHotkeyStatus = hkStatus;
    }
    if (hudHkStatus === 'conflict' || hudHkStatus === 'disabled' || hudHkStatus === 'active') {
      hudHotkeyStatus = hudHkStatus;
    }
    if (isWin7) {
      document.documentElement.classList.add('win7-ulw-mode');
    }
    syncUI();
    if (isMacPlatform()) {
      await listen<boolean>('kuro-trackpad-unavailable', (ev) => {
        padUnavailable = ev.payload;
        syncUI();
      });
      padUnavailable = await invoke<boolean>('trackpad_unavailable').catch(() => false);
      syncUI();
    }
  }

  document.getElementById('btn-close-menu')?.addEventListener('click', () => closeMenu());

  if (btnHeaderFollowEl && followPopoverEl) {
    syncFollowPopoverUI();
    btnHeaderFollowEl.addEventListener('mouseenter', () => {
      clearFollowHoverTimers();
      if (!followPopoverOpen) {
        followHoverOpenTimer = window.setTimeout(() => {
          followHoverOpenTimer = null;
          setFollowPopoverState(true);
        }, 140);
      }
    });
    btnHeaderFollowEl.addEventListener('mouseleave', () => {
      if (followPopoverPinned) return;
      clearFollowHoverTimers();
      followHoverCloseTimer = window.setTimeout(() => {
        followHoverCloseTimer = null;
        setFollowPopoverState(false, false);
      }, 180);
    });
    followPopoverEl.addEventListener('mouseenter', () => {
      clearFollowHoverTimers();
    });
    followPopoverEl.addEventListener('mouseleave', () => {
      if (followPopoverPinned) return;
      clearFollowHoverTimers();
      followHoverCloseTimer = window.setTimeout(() => {
        followHoverCloseTimer = null;
        setFollowPopoverState(false, false);
      }, 180);
    });
    btnHeaderFollowEl.addEventListener('click', (e) => {
      e.stopPropagation();
      clearFollowHoverTimers();
      if (followPopoverOpen && followPopoverPinned) {
        setFollowPopoverState(false, false);
      } else {
        setFollowPopoverState(true, true);
      }
    });
    followPopoverEl.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }

  const openFollowUrl = (url: string) => {
    closeFollowPopover();
    if (!inTauriMode) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    void invoke('open_release_page', { url }).catch(() => {});
  };

  btnFollowOpenGhEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    openFollowUrl('https://github.com/YuanXia119/KuroCat-2K');
  });

  btnFollowOpenDiscEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    openFollowUrl('https://github.com/YuanXia119/KuroCat-2K/issues');
  });

  btnFollowOpenUpstreamEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    openFollowUrl('https://github.com/qianyiai/KuroCat');
  });

  if (btnHeaderMuteEl && volumePopoverEl) {
    btnHeaderMuteEl.addEventListener('mouseenter', () => {
      clearVolumeHoverTimers();
      if (!volumePopoverOpen) {
        volumeHoverOpenTimer = window.setTimeout(() => {
          volumeHoverOpenTimer = null;
          setVolumePopoverState(true);
        }, 120);
      }
    });
    btnHeaderMuteEl.addEventListener('mouseleave', () => {
      if (volumePopoverPinned || volumeSliderDragging) return;
      clearVolumeHoverTimers();
      volumeHoverCloseTimer = window.setTimeout(() => {
        volumeHoverCloseTimer = null;
        if (!volumePopoverPinned && !volumeSliderDragging) {
          setVolumePopoverState(false, false);
        }
      }, 180);
    });
    volumePopoverEl.addEventListener('mouseenter', () => {
      clearVolumeHoverTimers();
    });
    volumePopoverEl.addEventListener('mouseleave', () => {
      if (volumePopoverPinned || volumeSliderDragging) return;
      clearVolumeHoverTimers();
      volumeHoverCloseTimer = window.setTimeout(() => {
        volumeHoverCloseTimer = null;
        if (!volumePopoverPinned && !volumeSliderDragging) {
          setVolumePopoverState(false, false);
        }
      }, 180);
    });
    btnHeaderMuteEl.addEventListener('click', (e) => {
      e.stopPropagation();
      clearVolumeHoverTimers();
      if (volumePopoverOpen && volumePopoverPinned) {
        setVolumePopoverState(false, false);
      } else {
        setVolumePopoverState(true, true);
      }
    });
    let wheelVolumeCommitTimer: number | null = null;
    const nudgeHeaderVolume = (e: WheelEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      const curPct = Math.round(normalizeVolume(settings.soundVolume) * 100);
      const basePct = settings.soundMuted ? 0 : curPct;
      const step = e.deltaY < 0 ? 5 : -5;
      const nextPct = Math.max(0, Math.min(100, basePct + step));
      const nextVol = nextPct / 100;
      const nextMuted = nextPct === 0;
      settings.soundVolume = nextVol;
      settings.soundMuted = nextMuted;
      updateVolumeSliderVisual(nextVol, nextMuted);
      void invoke('preview_sound_volume', { volume: nextVol, muted: nextMuted }).catch(() => {});
      if (wheelVolumeCommitTimer !== null) {
        window.clearTimeout(wheelVolumeCommitTimer);
      }
      wheelVolumeCommitTimer = window.setTimeout(() => {
        wheelVolumeCommitTimer = null;
        void applySettingsPatch({ soundVolume: nextVol, soundMuted: nextMuted });
      }, 180);
    };
    btnHeaderMuteEl.addEventListener('wheel', nudgeHeaderVolume, { passive: false });
    volumePopoverEl.addEventListener('wheel', nudgeHeaderVolume, { passive: false });
  }

  if (headerVolumeSliderEl) {
    headerVolumeSliderEl.addEventListener('pointerdown', () => {
      volumeSliderDragging = true;
      clearVolumeHoverTimers();
    });
    headerVolumeSliderEl.addEventListener('input', () => {
      volumeSliderDragging = true;
      const nextVol = Math.max(0, Math.min(1, Number(headerVolumeSliderEl.value) / 100));
      const nextMuted = nextVol <= 0.001;
      updateVolumeSliderVisual(nextVol, nextMuted);
      void invoke('preview_sound_volume', { volume: nextVol, muted: nextMuted }).catch(() => {});
    });
    const commitHeaderSliderVolume = () => {
      volumeSliderDragging = false;
      const nextVol = Math.max(0, Math.min(1, Number(headerVolumeSliderEl.value) / 100));
      const nextMuted = nextVol <= 0.001;
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: nextMuted });
    };
    const finishSliderDrag = (ev?: PointerEvent) => {
      if (!volumeSliderDragging) return;
      volumeSliderDragging = false;
      if (
        volumePopoverOpen &&
        !volumePopoverPinned &&
        ev &&
        ev.target instanceof Node &&
        !volumePopoverEl?.contains(ev.target) &&
        !btnHeaderMuteEl?.contains(ev.target)
      ) {
        clearVolumeHoverTimers();
        volumeHoverCloseTimer = window.setTimeout(() => {
          volumeHoverCloseTimer = null;
          if (!volumePopoverPinned && !volumeSliderDragging) {
            setVolumePopoverState(false, false);
          }
        }, 180);
      }
    };
    headerVolumeSliderEl.addEventListener('change', commitHeaderSliderVolume);
    headerVolumeSliderEl.addEventListener('pointerup', finishSliderDrag);
    window.addEventListener('pointerup', finishSliderDrag);
    window.addEventListener('pointercancel', finishSliderDrag);
  }

  if (headerVolumeValueEl) {
    headerVolumeValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      volumeSliderDragging = false;
      const curVol = normalizeVolume(settings.soundVolume);
      const currentlyMuted = Boolean(settings.soundMuted) || curVol <= 0.001;
      const nextVol = currentlyMuted ? (curVol <= 0.001 ? 1.0 : curVol) : 1.0;
      updateVolumeSliderVisual(nextVol, false);
      void invoke('preview_sound_volume', { volume: nextVol, muted: false }).catch(() => {});
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: false });
    });
  }

  if (btnPauseHotkeyEl) {
    btnPauseHotkeyEl.addEventListener('click', (e) => {
      e.stopPropagation();
      recordingHudHotkey = false;
      recordingPauseHotkey = !recordingPauseHotkey;
      renderPauseHotkeyUI();
      renderHudHotkeyUI();
    });
  }

  if (btnPauseHotkeyClearEl) {
    btnPauseHotkeyClearEl.addEventListener('click', (e) => {
      e.stopPropagation();
      recordingPauseHotkey = false;
      pauseHotkeyStatus = 'disabled';
      void applySettingsPatch({ pauseHotkey: '' });
      renderPauseHotkeyUI();
    });
  }

  if (btnHudHotkeyEl) {
    btnHudHotkeyEl.addEventListener('click', (e) => {
      e.stopPropagation();
      recordingPauseHotkey = false;
      recordingHudHotkey = !recordingHudHotkey;
      renderPauseHotkeyUI();
      renderHudHotkeyUI();
    });
  }

  if (btnHudHotkeyClearEl) {
    btnHudHotkeyClearEl.addEventListener('click', (e) => {
      e.stopPropagation();
      recordingHudHotkey = false;
      hudHotkeyStatus = 'disabled';
      void applySettingsPatch({ hudHotkey: '' });
      renderHudHotkeyUI();
    });
  }

  window.addEventListener('blur', () => {
    volumeSliderDragging = false;
    closeFollowPopover();
    closeVolumePopover();
    flushCurrentTabScroll();
    syncVisitDrawerOpenState(false);
    if (recordingPauseHotkey) {
      recordingPauseHotkey = false;
      renderPauseHotkeyUI();
    }
    if (recordingHudHotkey) {
      recordingHudHotkey = false;
      renderHudHotkeyUI();
    }
  });

  // Disable the browser's default right-click menu on the menu page (#237),
  // while keeping native copy/paste context menus inside text inputs.
  window.addEventListener('contextmenu', (e) => {
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'input[type="text"], input[type="search"], input[type="url"], input:not([type]), textarea, [contenteditable="true"]',
      )
    ) {
      return;
    }
    e.preventDefault();
  });

  window.addEventListener('click', (e) => {
    if (
      followPopoverOpen &&
      e.target instanceof Node &&
      !followPopoverEl?.contains(e.target) &&
      !btnHeaderFollowEl?.contains(e.target)
    ) {
      closeFollowPopover();
    }
    if (
      volumePopoverOpen &&
      !volumeSliderDragging &&
      e.target instanceof Node &&
      !volumePopoverEl?.contains(e.target) &&
      !btnHeaderMuteEl?.contains(e.target)
    ) {
      closeVolumePopover();
    }
    if (
      recordingPauseHotkey &&
      e.target instanceof Node &&
      !btnPauseHotkeyEl?.contains(e.target) &&
      !btnPauseHotkeyClearEl?.contains(e.target)
    ) {
      recordingPauseHotkey = false;
      renderPauseHotkeyUI();
    }
    if (
      recordingHudHotkey &&
      e.target instanceof Node &&
      !btnHudHotkeyEl?.contains(e.target) &&
      !btnHudHotkeyClearEl?.contains(e.target)
    ) {
      recordingHudHotkey = false;
      renderHudHotkeyUI();
    }
  });

  // Cross-platform browser accelerator blocker (macOS WKWebView & Linux WebKitGTK lack Windows SetAreBrowserAcceleratorKeysEnabled)
  window.addEventListener(
    'keydown',
    (e) => {
      if (recordingPauseHotkey || recordingHudHotkey) return;
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      const isReload = e.key === 'F5' || (mod && k === 'r');
      const isBrowserChrome = mod && (k === 'p' || k === 'f' || k === 'g' || k === '+' || k === '-' || k === '=' || k === '0');
      const isHistoryNav = e.altKey && !mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight');
      if (isReload || isBrowserChrome || isHistoryNav) {
        e.preventDefault();
      }
    },
    true,
  );

  window.addEventListener('keydown', (e) => {
    if (recordingPauseHotkey) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        recordingPauseHotkey = false;
        renderPauseHotkeyUI();
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        recordingPauseHotkey = false;
        pauseHotkeyStatus = 'disabled';
        void applySettingsPatch({ pauseHotkey: '' });
        renderPauseHotkeyUI();
        return;
      }
      const combo = normalizeKeyboardEventToPauseHotkey(e);
      if (combo) {
        recordingPauseHotkey = false;
        void applySettingsPatch({ pauseHotkey: combo });
        renderPauseHotkeyUI();
      }
      return;
    }
    if (recordingHudHotkey) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        recordingHudHotkey = false;
        renderHudHotkeyUI();
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        recordingHudHotkey = false;
        hudHotkeyStatus = 'disabled';
        void applySettingsPatch({ hudHotkey: '' });
        renderHudHotkeyUI();
        return;
      }
      const combo = normalizeKeyboardEventToPauseHotkey(e);
      if (combo) {
        recordingHudHotkey = false;
        void applySettingsPatch({ hudHotkey: combo });
        renderHudHotkeyUI();
      }
      return;
    }
    const worryInputEl = document.getElementById('companion-worry-input');
    const activeEl = document.activeElement;
    const isVisitInputFocused =
      activeEl instanceof HTMLInputElement && Boolean(activeEl.closest('#visit-card'));
    if (
      e.key === 'Escape' &&
      !e.isComposing &&
      !nameTagComposing &&
      activeEl !== nameTagInputEl &&
      activeEl !== worryInputEl &&
      !isVisitInputFocused &&
      !isInlineTextInputFocused() &&
      !isSkillTextInputFocused()
    ) {
      if (followPopoverOpen || volumePopoverOpen) {
        e.preventDefault();
        closeFollowPopover();
        closeVolumePopover();
        return;
      }
      closeMenu();
    }
  });

  // Companion v1 Worry Paper Ball: text is wiped immediately in memory and NEVER persisted or sent via IPC.
  const companionWorryInputEl = document.getElementById(
    'companion-worry-input',
  ) as HTMLInputElement | null;
  const companionWorrySendBtn = document.getElementById(
    'btn-companion-worry-send',
  ) as HTMLButtonElement | null;
  const companionWorryDrawerEl = document.getElementById('companion-worry-drawer');
  const companionWorryToggleBtn = document.getElementById('btn-companion-worry-toggle');
  const submitCompanionWorry = (): void => {
    if (companionWorryInputEl) {
      companionWorryInputEl.value = '';
    }
    companionWorryDrawerEl?.classList.add('hidden');
    companionWorryToggleBtn?.setAttribute('aria-expanded', 'false');
    void invoke('trigger_worry_toss_from_menu').catch(() => {});
  };
  companionWorrySendBtn?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    submitCompanionWorry();
  });
  companionWorryInputEl?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.isComposing) {
      ev.preventDefault();
      submitCompanionWorry();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      companionWorryInputEl.value = '';
      companionWorryDrawerEl?.classList.add('hidden');
      companionWorryToggleBtn?.setAttribute('aria-expanded', 'false');
    }
  });

  if (scaleSliderEl) {
    scaleSliderEl.addEventListener('pointerdown', () => {
      sliderDragging = true;
    });
    scaleSliderEl.addEventListener('input', () => {
      sliderDragging = true;
      const nextScale = Math.max(0.2, Math.min(2.0, Number(scaleSliderEl.value) / 100));
      updateScaleSliderVisual(nextScale);
      void invoke('preview_scale', { scale: nextScale }).catch(() => {});
    });
    const commitSliderScale = () => {
      sliderDragging = false;
      const nextScale = Math.max(0.2, Math.min(2.0, Number(scaleSliderEl.value) / 100));
      void applySettingsPatch({ scale: nextScale });
    };
    scaleSliderEl.addEventListener('change', commitSliderScale);
    scaleSliderEl.addEventListener('pointerup', () => {
      sliderDragging = false;
    });
  }

  if (scaleValueEl) {
    scaleValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      sliderDragging = false;
      updateScaleSliderVisual(1.0);
      void applySettingsPatch({ scale: 1.0 });
    });
  }

  if (opacitySliderEl) {
    opacitySliderEl.addEventListener('pointerdown', () => {
      opacitySliderDragging = true;
    });
    opacitySliderEl.addEventListener('input', () => {
      opacitySliderDragging = true;
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(opacitySliderEl.value) / 100));
      updateOpacitySliderVisual(nextOpacity);
      void invoke('preview_opacity', { opacity: nextOpacity }).catch(() => {});
    });
    const commitSliderOpacity = () => {
      opacitySliderDragging = false;
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(opacitySliderEl.value) / 100));
      void applySettingsPatch({ opacity: nextOpacity });
    };
    opacitySliderEl.addEventListener('change', commitSliderOpacity);
    opacitySliderEl.addEventListener('pointerup', () => {
      opacitySliderDragging = false;
    });
  }

  if (opacityValueEl) {
    opacityValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      opacitySliderDragging = false;
      updateOpacitySliderVisual(1.0);
      void invoke('preview_opacity', { opacity: 1.0 }).catch(() => {});
      void applySettingsPatch({ opacity: 1.0 });
    });
  }

  if (volumeSliderEl) {
    volumeSliderEl.addEventListener('pointerdown', () => {
      volumeSliderDragging = true;
    });
    volumeSliderEl.addEventListener('input', () => {
      volumeSliderDragging = true;
      const nextVol = Math.max(0, Math.min(1, Number(volumeSliderEl.value) / 100));
      const nextMuted = nextVol <= 0.001;
      updateVolumeSliderVisual(nextVol, nextMuted);
      void invoke('preview_sound_volume', { volume: nextVol, muted: nextMuted }).catch(() => {});
    });
    const commitSliderVolume = () => {
      volumeSliderDragging = false;
      const nextVol = Math.max(0, Math.min(1, Number(volumeSliderEl.value) / 100));
      const nextMuted = nextVol <= 0.001;
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: nextMuted });
    };
    volumeSliderEl.addEventListener('change', commitSliderVolume);
    volumeSliderEl.addEventListener('pointerup', () => {
      volumeSliderDragging = false;
    });
  }

  if (volumeValueEl) {
    volumeValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      volumeSliderDragging = false;
      const curVol = normalizeVolume(settings.soundVolume);
      const currentlyMuted = Boolean(settings.soundMuted) || curVol <= 0.001;
      const nextVol = currentlyMuted ? (curVol <= 0.001 ? 1.0 : curVol) : 1.0;
      updateVolumeSliderVisual(nextVol, false);
      void invoke('preview_sound_volume', { volume: nextVol, muted: false }).catch(() => {});
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: false });
    });
  }

  if (!inTauri) return;

  await listen<AppSettings>('kuro-settings', (ev) => {
    const prevWinDisplayId = settings.windowsDisplayId ?? null;
    const prevMacDisplayId = settings.displayId ?? null;
    settings = ev.payload;
    const nextWinDisplayId = settings.windowsDisplayId ?? null;
    const nextMacDisplayId = settings.displayId ?? null;
    syncUI();
    if (
      prevWinDisplayId !== nextWinDisplayId ||
      prevMacDisplayId !== nextMacDisplayId
    ) {
      void invoke<DisplaySelectorState>('get_display_selector_state')
        .then((next) => {
          displaySelectorState = next;
          syncDisplaySelectorUI();
        })
        .catch(() => {});
    }
  });

  await listen<boolean>('kuro-pet-visibility', (ev) => {
    petRuntimeStatus = { ...petRuntimeStatus, visible: Boolean(ev.payload) };
    syncPetRuntimeUI();
  });

  await listen<boolean>('kuro-pause-guard', (ev) => {
    const paused = Boolean(ev.payload);
    petRuntimeStatus = {
      ...petRuntimeStatus,
      pausedGuard: paused,
      visible: paused ? false : petRuntimeStatus.visible,
    };
    syncPetRuntimeUI();
  });

  await listen<string>('kuro-pause-hotkey-status', (ev) => {
    const st = ev.payload;
    if (st === 'active' || st === 'conflict' || st === 'disabled') {
      pauseHotkeyStatus = st;
      renderPauseHotkeyUI();
    }
  });

  await listen<string>('kuro-hud-hotkey-status', (ev) => {
    const st = ev.payload;
    if (st === 'active' || st === 'conflict' || st === 'disabled') {
      hudHotkeyStatus = st;
      renderHudHotkeyUI();
    }
  });

  await listen<WardrobeState>('kuro-wardrobe', (ev) => {
    if (ev.payload) {
      setInlineWardrobeState(ev.payload);
      renderBreedPills();
    }
  });

  await listen<FishingSnapshot>('kuro-fishing-state', (ev) => {
    applyFishingSnapshot(ev.payload);
    syncFishingUI();
  });

  await listen<TeaserWandSnapshot>('kuro-teaser-wand-state', (ev) => {
    if (ev.payload) {
      teaserWandState = ev.payload;
      syncFishingUI();
    }
  });

  await listen<{ enabled?: boolean }>('kuro-aquarium-state', (ev) => {
    if (typeof ev.payload?.enabled === 'boolean') {
      aquariumEnabled = ev.payload.enabled;
      syncFishingUI();
    }
  });

  void invoke<{ enabled?: boolean } | null>('aquarium_get_state')
    .then((st) => {
      if (st && typeof st.enabled === 'boolean') {
        aquariumEnabled = st.enabled;
        syncFishingUI();
      }
    })
    .catch(() => {});

  await listen<{ active?: boolean; todayCups?: number }>('kuro-cafe-state', (ev) => {
    cafeActive = Boolean(ev.payload?.active);
    if (typeof ev.payload?.todayCups === 'number') {
      cafeTodayCups = ev.payload.todayCups;
    }
    syncFishingUI();
    notifyInlineSkillsCafeState();
  });

  await listen<{ active?: boolean; pieceTitle?: string }>('kuro-piano-state', (ev) => {
    pianoActive = Boolean(ev.payload?.active);
    if (typeof ev.payload?.pieceTitle === 'string') {
      pianoPieceTitle = ev.payload.pieceTitle;
    }
    syncFishingUI();
    notifyInlineSkillsPianoState();
  });

  await listen<CatSkinConfig[]>('kuro-cats', (ev) => {
    if (Array.isArray(ev.payload) && ev.payload.length > 0) {
      catList = ev.payload.filter(
        (c) =>
          c.builtin === false ||
          (c.id !== 'silver-shaded' && c.id !== 'maodie' && c.id !== 'banana-cat' && c.id !== 'doge'),
      );
      syncUI();
    }
  });

  await listen<UpdateProgressEvent>('kuro-update-status', (ev) => {
    if (ev.payload.info) {
      cachedUpdateInfo = ev.payload.info;
    }
    if (ev.payload.stage === 'available' && cachedUpdateInfo?.hasUpdate) {
      updateBusy = false;
      renderFooterUpdateState();
    } else if (
      ev.payload.stage === 'downloading' ||
      ev.payload.stage === 'verifying' ||
      ev.payload.stage === 'installing'
    ) {
      updateBusy = true;
      renderFooterUpdateState(t('menu.checking_short'), true);
    } else if (ev.payload.stage === 'up_to_date' || ev.payload.stage === 'error') {
      updateBusy = false;
      renderFooterUpdateState();
    }
  });

  await listen<{ tab?: MenuTabId; drawer?: InteractSectionId | 'visit'; subtab?: 'friends' | 'match' }>(
    'kuro-menu-navigate',
    (ev) => {
      const target = ev.payload;
      if (!target) return;
      userTabClickEpoch += 1;
      if (target.drawer === 'visit' || target.tab === 'visit') {
        switchTab('visit', true);
        if (target.subtab === 'friends' || target.subtab === 'match') {
          visitSubTab = target.subtab;
          saveLastVisitSubtab(target.subtab);
        }
        syncVisitSubtabDom(lastMenuVisitSnap);
        syncVisitDrawerOpenState(true);
        void sendVisitMenuCmd({ action: 'request-state' });
        return;
      }
      if (target.tab) {
        switchTab(target.tab, true);
      }
      if (target.drawer && target.drawer in interactCollapsed) {
        const drawerKey = target.drawer as InteractSectionId;
        interactCollapsed[drawerKey] = false;
        if (
          drawerKey === 'fishing' ||
          drawerKey === 'treat' ||
          drawerKey === 'piano' ||
          drawerKey === 'companionMode'
        ) {
          if (drawerKey !== 'fishing') interactCollapsed.fishing = true;
          if (drawerKey !== 'treat') interactCollapsed.treat = true;
          if (drawerKey !== 'piano') interactCollapsed.piano = true;
          if (drawerKey !== 'companionMode') interactCollapsed.companionMode = true;
        }
        saveInteractCollapsed(interactCollapsed);
        syncInteractCollapseUI();
        const openedCard = document.querySelector<HTMLElement>(`[data-collapse-card="${drawerKey}"]`);
        if (openedCard) {
          requestAnimationFrame(() => {
            openedCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
        }
      }
      if (activeTab === 'visit') {
        void sendVisitMenuCmd({ action: 'request-state' });
      }
    },
  );

  await listen('kuro-menu-opened', async () => {
    volumeSliderDragging = false;
    closeFollowPopover();
    closeVolumePopover();
    const openEpoch = userTabClickEpoch;
    try {
      const [
        latestSettings,
        latestCats,
        latestWardrobe,
        cachedUpd,
        resolvedLoc,
        hkStatus,
        hudHkStatus,
        latestRuntime,
        latestDisplays,
        latestFishing,
        latestTeaserWand,
      ] = await Promise.all([
        invoke<AppSettings>('get_settings'),
        invoke<CatSkinConfig[]>('get_cats'),
        invoke<WardrobeState | null>('get_wardrobe_state').catch(() => null),
        invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
        invoke<string>('get_resolved_locale').catch(() => ''),
        invoke<string>('get_pause_hotkey_status').catch(() => 'active'),
        invoke<string>('get_hud_hotkey_status').catch(() => 'active'),
        invoke<PetRuntimeStatus>('get_pet_runtime_status').catch(() => petRuntimeStatus),
        invoke<DisplaySelectorState>('get_display_selector_state').catch(
          () => displaySelectorState,
        ),
        invoke<FishingSnapshot | null>('get_fishing_state').catch(() => null),
        invoke<TeaserWandSnapshot | null>('get_teaser_wand_state').catch(() => null),
      ]);
      settings = latestSettings;
      knittingState = loadKnittingPersisted();
      if (latestWardrobe) {
        setInlineWardrobeState(latestWardrobe);
      }
      petRuntimeStatus = latestRuntime;
      displaySelectorState = latestDisplays;
      if (latestFishing) {
        applyFishingSnapshot(latestFishing);
      }
      if (latestTeaserWand) {
        teaserWandState = latestTeaserWand;
      }
      // Preserve user's last active tab when reopening the menu (never force back to Appearance).
      if (userTabClickEpoch === openEpoch) {
        const preferredSkillTab = getPreferredSkillWorkflowTab();
        switchTab(preferredSkillTab ?? (shouldStayOnInteractTab() ? 'interact' : activeTab), false);
      }
      recordingPauseHotkey = false;
      recordingHudHotkey = false;
      nameTagComposing = false;
      if (nameTagDebounceTimer !== null) {
        window.clearTimeout(nameTagDebounceTimer);
        nameTagDebounceTimer = null;
      }
      void refreshMenuChatHistory(viewingChatFriendUid, false);
      if (hkStatus === 'active' || hkStatus === 'conflict' || hkStatus === 'disabled') {
        pauseHotkeyStatus = hkStatus;
      }
      if (hudHkStatus === 'active' || hudHkStatus === 'conflict' || hudHkStatus === 'disabled') {
        hudHotkeyStatus = hudHkStatus;
      }
      if (Array.isArray(latestCats) && latestCats.length > 0) {
        catList = latestCats.filter(
          (c) =>
            c.builtin === false ||
            (c.id !== 'silver-shaded' && c.id !== 'maodie' && c.id !== 'banana-cat' && c.id !== 'doge'),
        );
      }
      if (cachedUpd) {
        cachedUpdateInfo = cachedUpd;
      }
      if (resolvedLoc) {
        resolvedBackendLocale = resolvedLoc;
      }
      syncUI();
      renderFooterUpdateState();
      if (activeTab === 'visit') {
        if (!document.hidden) {
          syncVisitDrawerOpenState(true);
        }
        void sendVisitMenuCmd({ action: 'request-state' });
      }
      restoreCurrentTabScroll();
    } catch {}
  });
}

const visitBridgeChannel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('kurocat-visit-bridge') : null;

async function sendVisitMenuCmd(cmd: VisitMenuCommand): Promise<void> {
  if (inTauriMode) {
    try {
      await emit(VISIT_EVENT_CMD, cmd);
      return;
    } catch {
      // fallback below
    }
  }
  visitBridgeChannel?.postMessage({ type: 'cmd', payload: cmd });
}

let visitWasWaitingOutgoing = false;
let visitWasMatching = false;
let lastMenuVisitSnap: VisitPublicSnapshot | null = null;
let expandedFriendUid: string | null = null;
let editingFriendUid: string | null = null;
let confirmDeleteFriendUid: string | null = null;
let confirmDeleteFriendTimer: number | null = null;
let viewingChatFriendUid: string | null = null;
let viewingChatFriendName = '';
let viewingChatRecords: VisitChatRecord[] = [];
let menuChatHistoryEnabled = true;
let menuChatPeerCounts: Record<string, number> = {};
let menuChatClearConfirmUntil = 0;
let menuChatClearConfirmTimer: number | null = null;
let menuChatLoadSeq = 0;
let visitFriendSearchQuery = '';
let selectedMenuMatchVibe: VisitMatchVibe = loadLastVisitMatchVibe();
let visitSubTab: VisitMenuSubTab = loadLastVisitSubtab() ?? 'friends';
let lastMatchVibeGridSignature = '';
let lastMatchOnlineBadgeKey = '';

interface MenuMatchVibeOption {
  vibe: VisitMatchVibe;
  emoji: string;
  pillLabel: string;
  ctaLabel: string;
  fullLabel: string;
}

function formatCompactMatchCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  if (count < 1000) return String(Math.floor(count));
  if (count < 10000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `${(count / 10000).toFixed(1).replace(/\.0$/, '')}w`;
}

function getMenuMatchVibeOptions(): MenuMatchVibeOption[] {
  const list: MenuMatchVibeOption[] = [
    {
      vibe: 'chill',
      emoji: '🐾',
      pillLabel: '挂机陪坐',
      ctaLabel: '挂机陪坐',
      fullLabel: '挂机陪坐（安静打字/摸鱼）',
    },
    {
      vibe: 'fishing',
      emoji: '🎣',
      pillLabel: '钓鱼',
      ctaLabel: '双猫钓鱼',
      fullLabel: '双猫钓鱼',
    },
    {
      vibe: 'cafe',
      emoji: '☕',
      pillLabel: '咖啡厅',
      ctaLabel: '双猫咖啡厅',
      fullLabel: '双猫咖啡厅',
    },
    {
      vibe: 'piano',
      emoji: '🎹',
      pillLabel: '4K 音游',
      ctaLabel: '4K 音游',
      fullLabel: '双猫 4K 音游',
    },
  ];
  const pickCoopSkillEmoji = (id: string): string => {
    const low = id.toLowerCase();
    if (low.includes('gomoku') || low.includes('gobang') || low.includes('reversi') || low.includes('othello')) return '⚫';
    if (low.includes('chess') || low.includes('xiangqi')) return '♟️';
    if (low.includes('mahjong')) return '🀄';
    if (low.includes('poker') || low.includes('card') || low.includes('guandan')) return '🃏';
    if (low.includes('draw') || low.includes('paint') || low.includes('canvas')) return '🎨';
    if (low.includes('tetris') || low.includes('puzzle') || low.includes('block') || low.includes('2048')) return '🧩';
    if (low.includes('rhythm') || low.includes('music') || low.includes('drum')) return '🎵';
    if (low.includes('pong') || low.includes('tennis') || low.includes('hockey')) return '🏓';
    if (low.includes('tank') || low.includes('battle') || low.includes('duel')) return '⚔️';
    return '🎮';
  };
  for (const skill of getEnabledPublicCoopSkills()) {
    list.push({
      vibe: `plugin:${skill.id}`,
      emoji: pickCoopSkillEmoji(skill.id),
      pillLabel: skill.name,
      ctaLabel: skill.name,
      fullLabel: skill.name,
    });
  }
  return list;
}

function resolveMenuMatchVibeOption(vibe: VisitMatchVibe): MenuMatchVibeOption {
  if (vibe === 'any') {
    return {
      vibe: 'any',
      emoji: '🎲',
      pillLabel: '随机匹配',
      ctaLabel: '随机匹配',
      fullLabel: '全池随机秒配',
    };
  }
  const options = getMenuMatchVibeOptions();
  const hit = options.find((o) => o.vibe === vibe);
  if (hit) return hit;
  if (vibe.startsWith('plugin:')) {
    const pid = vibe.slice('plugin:'.length);
    return {
      vibe,
      emoji: pid.includes('gomoku') ? '⚫' : '🎮',
      pillLabel: pid,
      ctaLabel: pid,
      fullLabel: pid,
    };
  }
  return {
    vibe: 'any',
    emoji: '🎲',
    pillLabel: '随机匹配',
    ctaLabel: '随机匹配',
    fullLabel: '全池随机秒配',
  };
}

function getMenuMatchVibeCounts(
  vibe: VisitMatchVibe,
  snap: VisitPublicSnapshot | null,
): { playing: number; waiting: number; rooms: number } {
  const stats = snap?.matchLobbyStats;
  if (!stats) return { playing: 0, waiting: 0, rooms: 0 };
  if (vibe === 'any' || vibe === 'chill') {
    const pluginsSum = Object.values(stats.playing.plugins || {}).reduce(
      (acc, n) => acc + (Number.isFinite(n) && n > 0 ? n : 0),
      0,
    );
    const gamesSum =
      (stats.playing.fishing || 0) +
      (stats.playing.cafe || 0) +
      (stats.playing.piano || 0) +
      pluginsSum;
    return {
      playing: Math.max(0, (stats.playing.any || 0) - gamesSum),
      waiting: stats.waiting.any || 0,
      rooms: 0,
    };
  }
  if (vibe === 'fishing') {
    const pl = stats.playing.fishing || 0;
    return { playing: pl, waiting: stats.waiting.fishing || 0, rooms: Math.floor(pl / 2) };
  }
  if (vibe === 'cafe') {
    const pl = stats.playing.cafe || 0;
    return { playing: pl, waiting: stats.waiting.cafe || 0, rooms: Math.floor(pl / 2) };
  }
  if (vibe === 'piano') {
    const pl = stats.playing.piano || 0;
    return { playing: pl, waiting: stats.waiting.piano || 0, rooms: Math.floor(pl / 2) };
  }
  if (vibe.startsWith('plugin:')) {
    const pid = vibe.slice('plugin:'.length);
    const pl = stats.playing.plugins[pid] || 0;
    const rm = stats.pluginRooms?.[pid] || Math.floor(pl / 2);
    return {
      playing: pl,
      waiting: stats.waiting.plugins[pid] || 0,
      rooms: rm,
    };
  }
  return { playing: 0, waiting: 0, rooms: 0 };
}

function syncMatchToggleButtonAndHint(snap: VisitPublicSnapshot | null): void {
  const matchToggleBtn = document.getElementById('btn-visit-match-toggle') as HTMLButtonElement | null;
  const hintEl = document.getElementById('visit-match-vibe-hint');
  const isMatching = Boolean(snap?.matching);
  const cur = resolveMenuMatchVibeOption(selectedMenuMatchVibe);

  if (matchToggleBtn) {
    if (isMatching) {
      matchToggleBtn.textContent =
        selectedMenuMatchVibe === 'any'
          ? '⏳ 匹配中… 点此取消'
          : `⏳ 匹配「${cur.pillLabel}」中… 点此取消`;
    } else {
      matchToggleBtn.textContent =
        selectedMenuMatchVibe === 'any'
          ? '🎲 随机匹配'
          : `${cur.emoji} 匹配 · ${cur.ctaLabel}`;
    }
    matchToggleBtn.classList.toggle('is-waiting', isMatching);
  }

  if (hintEl) {
    if (isMatching) {
      hintEl.textContent =
        selectedMenuMatchVibe === 'any'
          ? '正在全池寻找有缘猫友，匹配成功立刻见面…'
          : `优先匹配同选「${cur.pillLabel}」玩家，无同选自动全池偶遇…`;
    } else if (selectedMenuMatchVibe === 'any') {
      hintEl.textContent = '直接点上方全池秒配 · 或点选下方指定玩法';
    } else if (selectedMenuMatchVibe === 'chill') {
      hintEl.textContent = '优先配同样安静挂机陪坐的猫友 · 再点一次取消';
    } else if (selectedMenuMatchVibe.startsWith('plugin:')) {
      hintEl.textContent = '优先同选直开 · 再点一次取消回到随机';
    } else {
      hintEl.textContent = `优先同选「${cur.pillLabel}」直开 · 再点一次取消`;
    }
  }
}

function renderMenuMatchVibeGrid(snap: VisitPublicSnapshot | null): void {
  const gridEl = document.getElementById('visit-match-vibe-grid');
  const onlineBadgeEl = document.getElementById('visit-match-online-badge');
  const options = getMenuMatchVibeOptions();
  const isMatching = Boolean(snap?.matching);

  if (
    !isMatching &&
    selectedMenuMatchVibe !== 'any' &&
    hasLoadedInlineSkills() &&
    !options.some((o) => o.vibe === selectedMenuMatchVibe)
  ) {
    selectedMenuMatchVibe = 'any';
    saveLastVisitMatchVibe('any');
  }

  if (onlineBadgeEl) {
    const totalPlaying = snap?.matchLobbyStats?.playing.any ?? 0;
    const badgeKey = totalPlaying > 0 ? String(totalPlaying) : '';
    if (badgeKey !== lastMatchOnlineBadgeKey) {
      lastMatchOnlineBadgeKey = badgeKey;
      if (totalPlaying > 0) {
        onlineBadgeEl.classList.remove('hidden');
        onlineBadgeEl.textContent = '';
        const dot = document.createElement('span');
        dot.className = 'visit-match-live-dot';
        const numEl = document.createElement('span');
        numEl.className = 'visit-match-online-num';
        numEl.textContent = formatCompactMatchCount(totalPlaying);
        const unitEl = document.createElement('span');
        unitEl.className = 'visit-match-online-unit';
        unitEl.textContent = '猫正在联机';
        onlineBadgeEl.append(dot, numEl, unitEl);
      } else {
        onlineBadgeEl.classList.add('hidden');
        onlineBadgeEl.textContent = '';
      }
    }
  }

  setCoopSkillLiveRooms(snap?.matchLobbyStats?.pluginRooms);

  if (gridEl) {
    const sig =
      `${selectedMenuMatchVibe}|m:${isMatching ? 1 : 0}|` +
      options
        .map((o) => {
          const c = getMenuMatchVibeCounts(o.vibe, snap);
          return `${o.vibe}:${o.pillLabel}:${c.playing}:${c.rooms}`;
        })
        .join(',');

    if (sig !== lastMatchVibeGridSignature) {
      lastMatchVibeGridSignature = sig;
      gridEl.textContent = '';
      for (const opt of options) {
        const isActive = opt.vibe === selectedMenuMatchVibe;
        const { playing, rooms } = getMenuMatchVibeCounts(opt.vibe, snap);
        const isPluginVibe = opt.vibe.startsWith('plugin:');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'visit-vibe-pill';
        if (isActive) btn.classList.add('active');
        if (isMatching && !isActive) btn.classList.add('is-locked');
        btn.dataset.action = 'visit-pick-vibe';
        btn.dataset.vibe = opt.vibe;
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');

        if (isMatching && !isActive) {
          btn.title = '正在匹配中，点上方取消后再切换玩法';
        } else if (isPluginVibe && rooms > 0) {
          btn.title = `${opt.fullLabel} · 当前 ${rooms} 房热玩中${playing > 0 ? `（${playing} 猫）` : ''}`;
        } else if (playing > 0) {
          btn.title =
            opt.vibe === 'chill'
              ? `${opt.fullLabel} · 当前 ${playing} 猫正在桌面陪坐`
              : `${opt.fullLabel} · 当前 ${playing} 猫正在同玩${rooms > 0 ? `（${rooms} 房）` : ''}`;
        } else {
          btn.title = opt.fullLabel;
        }

        const main = document.createElement('span');
        main.className = 'visit-vibe-pill-main';
        const emojiEl = document.createElement('span');
        emojiEl.className = 'visit-vibe-pill-emoji';
        emojiEl.textContent = opt.emoji;
        const labelEl = document.createElement('span');
        labelEl.className = 'visit-vibe-pill-label';
        labelEl.textContent = opt.pillLabel;
        main.append(emojiEl, labelEl);
        btn.appendChild(main);

        if (isPluginVibe && rooms > 0) {
          const badge = document.createElement('span');
          badge.className = 'visit-vibe-badge is-playing';
          const num = document.createElement('span');
          num.className = 'visit-vibe-badge-num';
          num.textContent = formatCompactMatchCount(rooms);
          const unit = document.createElement('span');
          unit.className = 'visit-vibe-badge-unit';
          unit.textContent = '房';
          badge.append(num, unit);
          btn.appendChild(badge);
        } else if (playing > 0) {
          const badge = document.createElement('span');
          badge.className = 'visit-vibe-badge is-playing';
          const num = document.createElement('span');
          num.className = 'visit-vibe-badge-num';
          num.textContent = formatCompactMatchCount(playing);
          const unit = document.createElement('span');
          unit.className = 'visit-vibe-badge-unit';
          unit.textContent = '猫';
          badge.append(num, unit);
          btn.appendChild(badge);
        }

        gridEl.appendChild(btn);
      }
    }
  }

  syncMatchToggleButtonAndHint(snap);
}

function isVisitMatchScopeHeader(snap: VisitPublicSnapshot | null): boolean {
  const hasGuest = Boolean(snap && (snap.phase === 'visiting' || snap.phase === 'peeking'));
  return !hasGuest && visitSubTab === 'match';
}

function syncDoorCycleBtn(policy: VisitDoorPolicy): void {
  const labelEl = document.getElementById('visit-door-label');
  const btn = document.getElementById('btn-visit-door-cycle') as HTMLButtonElement | null;
  if (labelEl) {
    labelEl.textContent = '🚪 敲门权限';
  }
  if (!btn) return;
  const cleanPolicy = normalizeVisitDoorPolicy(policy);
  delete btn.dataset.mode;
  btn.disabled = false;
  btn.removeAttribute('aria-disabled');
  btn.tabIndex = 0;
  btn.dataset.policy = cleanPolicy;
  if (cleanPolicy === 'all') {
    btn.textContent = '🔓 所有人 ▾';
    btn.title = '敲门权限：任何知道 UID 的人都可敲门（点击切换 勿扰 / 仅好友）';
  } else if (cleanPolicy === 'dnd') {
    btn.textContent = '🌙 勿扰 ▾';
    btn.title = '敲门权限：勿扰模式，拒收全部敲门（点击切换 仅好友 / 所有人）';
  } else {
    btn.textContent = '⭐ 仅好友 ▾';
    btn.title = '敲门权限：仅好友可敲门（默认，点击切换 所有人 / 勿扰）';
  }
}

function syncVisitTopRow(snap: VisitPublicSnapshot | null): void {
  const visitCardEl = document.getElementById('visit-card');
  if (isVisitMatchScopeHeader(snap)) {
    visitCardEl?.classList.remove('is-visit-dnd');
    const labelEl = document.getElementById('visit-door-label');
    const btn = document.getElementById('btn-visit-door-cycle') as HTMLButtonElement | null;
    if (labelEl) {
      labelEl.textContent = '🌐 匹配范围';
    }
    if (btn) {
      btn.dataset.mode = 'match-scope';
      btn.removeAttribute('data-policy');
      btn.disabled = false;
      btn.setAttribute('aria-disabled', 'true');
      btn.tabIndex = -1;
      btn.textContent = '🔓 所有玩家';
      btn.title = '盲盒随机匹配面向所有在线玩家，不影响你的 UID 敲门防骚扰权限';
    }
    return;
  }
  const curDoorPolicy: VisitDoorPolicy = normalizeVisitDoorPolicy(
    snap?.doorPolicy ?? getSavedVisitDoorPolicy(),
  );
  syncDoorCycleBtn(curDoorPolicy);
  const isDndIdle =
    curDoorPolicy === 'dnd' &&
    (!snap || (snap.phase === 'idle' && !snap.outgoingKnock && !snap.matching));
  visitCardEl?.classList.toggle('is-visit-dnd', isDndIdle);
}

function syncVisitSubtabDom(snap: VisitPublicSnapshot | null): void {
  const subtabsBar = document.getElementById('visit-subtabs');
  const friendsBtn = document.getElementById('btn-visit-subtab-friends');
  const matchBtn = document.getElementById('btn-visit-subtab-match');
  const paneFriends = document.getElementById('visit-pane-friends');
  const paneMatch = document.getElementById('visit-pane-match');
  const friendsCount = (snap?.savedFriends ?? getSavedFriends(getCurrentMenuIdentityScope())).length;
  const reqCount = snap?.incomingFriendRequests?.length ?? 0;
  const hasGuest = Boolean(snap && (snap.phase === 'visiting' || snap.phase === 'peeking'));
  const isMatching = Boolean(snap?.matching);

  if (friendsBtn) {
    friendsBtn.textContent =
      reqCount > 0
        ? `👥 好友 ·${reqCount}新`
        : friendsCount > 0
          ? `👥 好友 ${friendsCount}`
          : '👥 好友';
    friendsBtn.classList.toggle('active', visitSubTab === 'friends');
    friendsBtn.classList.toggle('has-req', reqCount > 0);
  }
  if (matchBtn) {
    matchBtn.textContent = isMatching ? '🎲 匹配中…' : '🎲 盲盒';
    matchBtn.classList.toggle('active', visitSubTab === 'match');
    matchBtn.classList.toggle('is-matching', isMatching);
  }

  subtabsBar?.classList.toggle('hidden', hasGuest);
  // Keep Friends list visible even during active visiting so users can see online friends, accept requests, or switch peers!
  paneFriends?.classList.toggle('hidden', !hasGuest && visitSubTab !== 'friends');
  paneMatch?.classList.toggle('hidden', hasGuest || visitSubTab !== 'match');
  syncVisitTopRow(snap);
  syncMatchStatsPolling(!hasGuest && visitSubTab === 'match');
}

function renderMenuIncomingFriendRequests(snap: VisitPublicSnapshot): void {
  const box = document.getElementById('visit-friend-reqs-box');
  const titleEl = document.getElementById('visit-friend-reqs-title');
  const listEl = document.getElementById('visit-friend-reqs-list');
  if (!box || !listEl) return;

  const reqs: VisitIncomingFriendRequest[] = snap.incomingFriendRequests ?? [];
  if (reqs.length === 0) {
    box.classList.add('hidden');
    listEl.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  if (titleEl) {
    titleEl.textContent = `📩 新好友申请 (${reqs.length})`;
  }
  listEl.innerHTML = '';
  for (const r of reqs) {
    const item = document.createElement('div');
    item.className = 'visit-friend-req-card';

    const info = document.createElement('div');
    info.className = 'visit-friend-req-info';
    const top = document.createElement('div');
    top.className = 'visit-friend-req-who';
    top.textContent = `${r.fromNick} (${r.fromUid})`;
    info.appendChild(top);
    if (r.note) {
      const noteEl = document.createElement('div');
      noteEl.className = 'visit-friend-req-note';
      noteEl.textContent = `「${r.note}」`;
      info.appendChild(noteEl);
    }

    const btns = document.createElement('div');
    btns.className = 'visit-friend-req-btns';
    const yesBtn = document.createElement('button');
    yesBtn.type = 'button';
    yesBtn.className = 'visit-mini-btn primary';
    yesBtn.textContent = '同意';
    yesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      void sendVisitMenuCmd({ action: 'reply-uid-friend-req', reqId: r.reqId, fromUid: r.fromUid, accept: true });
      showMenuVisitBanner(`🎉 已同意「${r.fromNick}」的好友申请！`, 'ok', false);
    });
    const noBtn = document.createElement('button');
    noBtn.type = 'button';
    noBtn.className = 'visit-mini-btn';
    noBtn.textContent = '拒绝';
    noBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      void sendVisitMenuCmd({ action: 'reply-uid-friend-req', reqId: r.reqId, fromUid: r.fromUid, accept: false });
      showMenuVisitBanner(`已拒绝 ${r.fromNick} 的好友申请`, 'info', false);
    });
    btns.append(yesBtn, noBtn);
    item.append(info, btns);
    listEl.appendChild(item);
  }
}

function resetMenuChatClearConfirm(): void {
  menuChatClearConfirmUntil = 0;
  if (menuChatClearConfirmTimer !== null) {
    window.clearTimeout(menuChatClearConfirmTimer);
    menuChatClearConfirmTimer = null;
  }
  const clearBtn = document.getElementById('btn-vfcp-clear') as HTMLButtonElement | null;
  if (clearBtn) {
    clearBtn.classList.remove('is-confirm');
    clearBtn.textContent = '🗑️';
  }
}

function closeMenuFriendChatViewer(): void {
  viewingChatFriendUid = null;
  viewingChatFriendName = '';
  viewingChatRecords = [];
  resetMenuChatClearConfirm();
  renderMenuFriendChatPanel(false);
  if (lastMenuVisitSnap) renderMenuSavedFriendsList(lastMenuVisitSnap);
}

async function refreshMenuChatHistory(peerUid?: string | null, scrollToBottom = false): Promise<void> {
  const targetUid = peerUid ?? viewingChatFriendUid;
  const seq = ++menuChatLoadSeq;
  const res = await listVisitChatHistory(targetUid, getCurrentMenuIdentityScope());
  if (seq !== menuChatLoadSeq) return;
  menuChatHistoryEnabled = res.enabled;
  menuChatPeerCounts = res.peerCounts;
  if (targetUid && viewingChatFriendUid === targetUid) {
    viewingChatRecords = res.records;
  } else if (!viewingChatFriendUid) {
    viewingChatRecords = [];
  }
  renderMenuFriendChatPanel(scrollToBottom);
  if (lastMenuVisitSnap) renderMenuSavedFriendsList(lastMenuVisitSnap);
}

function renderMenuFriendChatPanel(scrollToBottom = false): void {
  const panel = document.getElementById('visit-friend-chat-panel');
  const titleEl = document.getElementById('vfcp-title');
  const privacyEl = document.getElementById('vfcp-privacy');
  const toggleBtn = document.getElementById('btn-vfcp-save-toggle') as HTMLButtonElement | null;
  const clearBtn = document.getElementById('btn-vfcp-clear') as HTMLButtonElement | null;
  const listEl = document.getElementById('vfcp-list');
  if (!panel || !listEl) return;

  if (!viewingChatFriendUid) {
    panel.classList.add('hidden');
    listEl.innerHTML = '';
    return;
  }
  panel.classList.remove('hidden');

  const count = viewingChatRecords.length;
  if (titleEl) {
    titleEl.textContent =
      count > 0
        ? `💬 ${viewingChatFriendName || viewingChatFriendUid} · ${count}条`
        : `💬 ${viewingChatFriendName || viewingChatFriendUid}`;
  }
  if (privacyEl) {
    privacyEl.textContent = menuChatHistoryEnabled
      ? '🔒 仅存本机 · 服务端不留存（保留30天）'
      : '🫥 阅后即焚已开启 · 新消息不写本机';
    privacyEl.classList.toggle('is-off', !menuChatHistoryEnabled);
  }
  if (toggleBtn) {
    toggleBtn.textContent = menuChatHistoryEnabled ? '💾' : '🫥';
    toggleBtn.classList.toggle('is-off', !menuChatHistoryEnabled);
    toggleBtn.title = menuChatHistoryEnabled
      ? '本机留存已开启（服务端从不存储）；点击切换为阅后即焚'
      : '当前为阅后即焚（新消息不写硬盘）；点击恢复本机留存';
  }
  if (clearBtn) {
    clearBtn.disabled = count === 0;
  }

  listEl.innerHTML = '';
  if (count === 0) {
    const empty = document.createElement('div');
    empty.className = 'vfcp-empty';
    empty.textContent = '暂无与该好友的本机聊天记录\n下次串门发气泡或贴小纸条后会自动留在这里';
    listEl.appendChild(empty);
    return;
  }

  const nowMs = Date.now();
  const frag = document.createDocumentFragment();
  for (const rec of viewingChatRecords) {
    const row = document.createElement('div');
    row.className = `vfcp-msg-row ${rec.dir === 'self' ? 'is-self' : 'is-peer'}${rec.kind === 'note' ? ' is-note' : ''}`;

    const bubble = document.createElement('button');
    bubble.type = 'button';
    bubble.className = 'vfcp-msg-bubble';
    bubble.title = '点击复制此消息';
    const prefix = rec.kind === 'note' ? `${rec.gift || '📝'} ` : '';
    bubble.textContent = `${prefix}${rec.text}`;

    const meta = document.createElement('span');
    meta.className = 'vfcp-msg-meta';
    const who = rec.dir === 'self' ? '我' : (rec.senderNick || viewingChatFriendName || viewingChatFriendUid);
    const timeStr = formatVisitChatTime(rec.ts, nowMs);
    meta.textContent = timeStr ? `${who} · ${timeStr}` : who;

    bubble.addEventListener('click', (e) => {
      e.stopPropagation();
      void copyTextToClipboard(rec.text).then((ok) => {
        if (!ok) return;
        bubble.classList.add('is-copied');
        const prevMeta = meta.textContent;
        meta.textContent = '✓ 已复制';
        window.setTimeout(() => {
          bubble.classList.remove('is-copied');
          meta.textContent = prevMeta;
        }, 900);
      });
    });

    row.append(bubble, meta);
    frag.appendChild(row);
  }
  listEl.appendChild(frag);
  if (scrollToBottom) {
    listEl.scrollTop = listEl.scrollHeight;
  }
}

function renderMenuSavedFriendsList(snap: VisitPublicSnapshot): void {
  const sec = document.getElementById('visit-friends-section');
  const emptyEl = document.getElementById('visit-empty-friends');
  const titleEl = document.getElementById('visit-friends-title');
  const searchEl = document.getElementById('visit-friend-search-input') as HTMLInputElement | null;
  const listEl = document.getElementById('visit-friends-list');
  if (!sec || !listEl) return;

  const friends: SavedFriendEntry[] = snap.savedFriends ?? getSavedFriends(getCurrentMenuIdentityScope());
  if (friends.length === 0) {
    sec.classList.add('hidden');
    emptyEl?.classList.remove('hidden');
    return;
  }
  sec.classList.remove('hidden');
  emptyEl?.classList.add('hidden');

  if (searchEl) {
    const showSearch = friends.length >= 6 || visitFriendSearchQuery.trim().length > 0;
    searchEl.classList.toggle('hidden', !showSearch);
  }

  const isDndDisconnected =
    normalizeVisitDoorPolicy(snap.doorPolicy ?? getSavedVisitDoorPolicy()) === 'dnd' &&
    snap.phase === 'idle' &&
    !snap.outgoingKnock &&
    !snap.matching;

  if (titleEl) {
    const onlineCnt = isDndDisconnected ? 0 : friends.filter((f) => f.online).length;
    titleEl.textContent =
      onlineCnt > 0
        ? `⭐ 我的好友 (${onlineCnt} 在线 / 共 ${friends.length} 位)`
        : `⭐ 我的好友 (共 ${friends.length} 位)`;
  }

  const q = visitFriendSearchQuery.trim().toLowerCase();
  const filtered = q
    ? friends.filter(
        (f) =>
          (f.remark || '').toLowerCase().includes(q) ||
          (f.lastNick || '').toLowerCase().includes(q) ||
          f.uid.toLowerCase().includes(q),
      )
    : friends;

  listEl.innerHTML = '';
  for (const f of filtered) {
    const isExpanded = expandedFriendUid === f.uid;
    const isEditing = editingFriendUid === f.uid;
    const isConfirmingDel = confirmDeleteFriendUid === f.uid;
    const isKnockingThisFriend = Boolean(snap.phase === 'idle' && snap.outgoingKnock?.targetUid === f.uid);
    const displayName = f.remark || f.lastNick || f.uid;

    const card = document.createElement('div');
    card.className = `visit-friend-item${isExpanded ? ' is-expanded' : ''}${isKnockingThisFriend ? ' is-knocking' : ''}`;
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (expandedFriendUid === f.uid) {
        expandedFriendUid = null;
        editingFriendUid = null;
        confirmDeleteFriendUid = null;
      } else {
        expandedFriendUid = f.uid;
        editingFriendUid = null;
        confirmDeleteFriendUid = null;
      }
      renderMenuSavedFriendsList(snap);
    });

    const mainRow = document.createElement('div');
    mainRow.className = 'visit-friend-main';

    const isFriendOnline = !isDndDisconnected && Boolean(f.online);
    const dot = document.createElement('span');
    dot.className = `visit-friend-dot${isFriendOnline ? ' online' : ''}`;
    dot.title = isFriendOnline ? '在线' : '离线';
    mainRow.appendChild(dot);

    const meta = document.createElement('div');
    meta.className = 'visit-friend-meta';
    const remarkEl = document.createElement('span');
    remarkEl.className = 'visit-friend-remark';
    remarkEl.textContent = displayName;
    const subEl = document.createElement('span');
    subEl.className = 'visit-friend-uid';
    subEl.textContent = f.lastNick && f.lastNick !== f.remark ? `${f.lastNick} · ${f.uid}` : f.uid;
    meta.append(remarkEl, subEl);
    mainRow.appendChild(meta);

    const acts = document.createElement('div');
    acts.className = 'visit-friend-actions';

    const isCurrentPeer = Boolean(snap.phase === 'visiting' && snap.room?.peer.uid === f.uid);
    const knockBtn = document.createElement('button');
    knockBtn.type = 'button';
    if (isCurrentPeer) {
      knockBtn.className = 'vf-btn knock';
      knockBtn.textContent = '🐾 串门中';
      knockBtn.disabled = true;
      knockBtn.title = `正在和 ${displayName} 桌面串门中`;
    } else if (isKnockingThisFriend) {
      knockBtn.className = 'vf-btn cancel-knock';
      knockBtn.dataset.action = 'visit-cancel-knock';
      knockBtn.textContent = '✕ 取消';
      knockBtn.title = `取消敲 ${displayName} 的门`;
    } else {
      knockBtn.className = 'vf-btn knock';
      knockBtn.textContent = '🚪 敲门';
      knockBtn.title = `给 ${displayName} 敲门`;
      knockBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const uidInp = document.getElementById('visit-target-uid-input') as HTMLInputElement | null;
        if (uidInp) uidInp.value = f.uid;
        startOptimisticMenuKnock(f.uid, displayName);
        void sendVisitMenuCmd({ action: 'knock', targetUid: f.uid, mode: 'desk' });
      });
    }

    const chatCount = menuChatPeerCounts[f.uid] ?? 0;
    const isViewingChat = viewingChatFriendUid === f.uid;
    const chatBtn = document.createElement('button');
    chatBtn.type = 'button';
    chatBtn.className = `vf-btn chat${isViewingChat ? ' active' : ''}${chatCount > 0 ? ' has-history' : ''}`;
    chatBtn.textContent = '💬';
    chatBtn.title =
      chatCount > 0
        ? `查看与 ${displayName} 的本机聊天记录（共 ${chatCount} 条，离线可看）`
        : `查看与 ${displayName} 的本机聊天记录（离线可看，仅存本机）`;
    chatBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (viewingChatFriendUid === f.uid) {
        closeMenuFriendChatViewer();
        return;
      }
      viewingChatFriendUid = f.uid;
      viewingChatFriendName = displayName;
      resetMenuChatClearConfirm();
      renderMenuSavedFriendsList(snap);
      void refreshMenuChatHistory(f.uid, true).then(() => {
        const panelEl = document.getElementById('visit-friend-chat-panel');
        panelEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    });

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = `vf-btn more${isExpanded ? ' active' : ''}`;
    moreBtn.textContent = '⋯';
    moreBtn.title = '更多（改备注 / 复制 UID / 删除好友）';
    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (expandedFriendUid === f.uid) {
        expandedFriendUid = null;
        editingFriendUid = null;
        confirmDeleteFriendUid = null;
      } else {
        expandedFriendUid = f.uid;
        editingFriendUid = null;
        confirmDeleteFriendUid = null;
      }
      renderMenuSavedFriendsList(snap);
    });

    acts.append(knockBtn, chatBtn, moreBtn);
    mainRow.appendChild(acts);
    card.appendChild(mainRow);

    if (isExpanded) {
      if (isEditing) {
        const editRow = document.createElement('div');
        editRow.className = 'visit-friend-drawer';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.maxLength = 16;
        inp.className = 'visit-friend-edit-input';
        inp.value = f.remark === f.uid ? '' : f.remark;
        inp.placeholder = '输入新备注名…';
        const commit = () => {
          const nextRemark = inp.value.trim().slice(0, 16);
          editingFriendUid = null;
          expandedFriendUid = null;
          const nextList = updateFriendRemark(f.uid, nextRemark, getCurrentMenuIdentityScope());
          void sendVisitMenuCmd({ action: 'update-friend-remark', uid: f.uid, remark: nextRemark });
          showMenuVisitBanner(`✏️ 已备注「${nextRemark || f.lastNick || f.uid}」`, 'ok', false);
          renderMenuSavedFriendsList({ ...snap, savedFriends: nextList });
        };
        inp.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            editingFriendUid = null;
            renderMenuSavedFriendsList(snap);
          }
        });
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'vf-btn knock';
        saveBtn.textContent = '保存';
        saveBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          commit();
        });
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'vf-btn';
        cancelBtn.textContent = '取消';
        cancelBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          editingFriendUid = null;
          renderMenuSavedFriendsList(snap);
        });
        editRow.append(inp, saveBtn, cancelBtn);
        card.appendChild(editRow);
        window.setTimeout(() => {
          inp.focus();
          inp.select();
        }, 20);
      } else if (isConfirmingDel) {
        const confirmRow = document.createElement('div');
        confirmRow.className = 'visit-friend-confirm';
        const lbl = document.createElement('span');
        lbl.className = 'visit-friend-confirm-lbl';
        lbl.textContent = `移除「${displayName}」？`;
        const btns = document.createElement('span');
        btns.className = 'visit-friend-confirm-btns';

        const yesBtn = document.createElement('button');
        yesBtn.type = 'button';
        yesBtn.className = 'vf-btn del is-confirm';
        yesBtn.textContent = '确认删除';
        yesBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirmDeleteFriendTimer !== null) {
            window.clearTimeout(confirmDeleteFriendTimer);
            confirmDeleteFriendTimer = null;
          }
          confirmDeleteFriendUid = null;
          expandedFriendUid = null;
          if (viewingChatFriendUid === f.uid) {
            closeMenuFriendChatViewer();
          }
          const nextList = removeSavedFriend(f.uid, getCurrentMenuIdentityScope());
          void sendVisitMenuCmd({ action: 'delete-friend', uid: f.uid });
          showMenuVisitBanner(`🗑️ 已移除好友「${displayName}」`, 'info', false);
          renderMenuVisitSnapshot({ ...snap, savedFriends: nextList });
        });

        const noBtn = document.createElement('button');
        noBtn.type = 'button';
        noBtn.className = 'vf-btn';
        noBtn.textContent = '取消';
        noBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirmDeleteFriendTimer !== null) {
            window.clearTimeout(confirmDeleteFriendTimer);
            confirmDeleteFriendTimer = null;
          }
          confirmDeleteFriendUid = null;
          renderMenuSavedFriendsList(snap);
        });

        btns.append(yesBtn, noBtn);
        confirmRow.append(lbl, btns);
        card.appendChild(confirmRow);
      } else {
        const drawer = document.createElement('div');
        drawer.className = 'visit-friend-drawer';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'vf-btn';
        editBtn.style.flex = '1';
        editBtn.textContent = '✏️ 改备注';
        editBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          editingFriendUid = f.uid;
          confirmDeleteFriendUid = null;
          renderMenuSavedFriendsList(snap);
        });

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'vf-btn';
        copyBtn.style.flex = '1';
        copyBtn.textContent = '📋 复制UID';
        copyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          void copyTextToClipboard(f.uid).then(() => {
            expandedFriendUid = null;
            showMenuVisitBanner(`✓ 已复制 ${displayName} 的 UID (${f.uid})`, 'ok', false);
            renderMenuSavedFriendsList(snap);
          });
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'vf-btn del';
        delBtn.textContent = '🗑️ 删除';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          confirmDeleteFriendUid = f.uid;
          if (confirmDeleteFriendTimer !== null) window.clearTimeout(confirmDeleteFriendTimer);
          confirmDeleteFriendTimer = window.setTimeout(() => {
            confirmDeleteFriendTimer = null;
            if (confirmDeleteFriendUid === f.uid) {
              confirmDeleteFriendUid = null;
              if (lastMenuVisitSnap) renderMenuSavedFriendsList(lastMenuVisitSnap);
            }
          }, 4000);
          renderMenuSavedFriendsList(snap);
        });

        drawer.append(editBtn, copyBtn, delBtn);
        card.appendChild(drawer);
      }
    }

    listEl.appendChild(card);
  }
}

function renderMenuRecentFriends(snap: VisitPublicSnapshot): void {
  const recentRow = document.getElementById('visit-recent-row');
  if (!recentRow) return;
  recentRow.innerHTML = '';
  const savedFriends = snap.savedFriends ?? getSavedFriends(getCurrentMenuIdentityScope());
  const savedUids = new Set(savedFriends.map((f) => f.uid));
  const unsavedRecent = snap.recentFriends.filter((f) => !savedUids.has(f.uid));
  if (snap.phase === 'idle' && unsavedRecent.length > 0) {
    recentRow.classList.remove('hidden');
    for (const f of unsavedRecent.slice(0, 3)) {
      const isKnockingThisRecent = Boolean(snap.outgoingKnock?.targetUid === f.uid);
      const chip = document.createElement('button');
      chip.type = 'button';
      if (isKnockingThisRecent) {
        chip.className = 'visit-recent-chip is-knocking-cancel';
        chip.dataset.action = 'visit-cancel-knock';
        chip.textContent = `✕ 取消 · ${f.nick}`;
        chip.title = `正在敲 ${f.nick} (${f.uid}) 的门，点击取消`;
      } else {
        chip.className = 'visit-recent-chip';
        chip.textContent = `🕘 ${f.nick} (${f.uid})`;
        chip.title = `给 ${f.nick} (${f.uid}) 敲门`;
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          const inp = document.getElementById('visit-target-uid-input') as HTMLInputElement | null;
          if (inp) inp.value = f.uid;
          startOptimisticMenuKnock(f.uid, f.nick);
          void sendVisitMenuCmd({ action: 'knock', targetUid: f.uid, mode: 'desk' });
        });
      }
      recentRow.appendChild(chip);
    }
  } else {
    recentRow.classList.add('hidden');
  }
}

function setMenuKnockButtonWaiting(waiting: boolean): void {
  const knockBtn = document.getElementById('btn-visit-knock') as HTMLButtonElement | null;
  if (!knockBtn) return;
  knockBtn.classList.toggle('is-waiting', waiting);
  knockBtn.textContent = waiting ? '✕ 取消' : '🚪敲门';
  knockBtn.title = waiting ? '取消本次敲门' : '敲好友的门一起桌面串门';
}

function startOptimisticMenuKnock(targetUid: string, targetLabel?: string): void {
  visitWasWaitingOutgoing = true;
  setMenuKnockButtonWaiting(true);
  if (lastMenuVisitSnap && lastMenuVisitSnap.phase === 'idle') {
    lastMenuVisitSnap = {
      ...lastMenuVisitSnap,
      outgoingKnock: {
        targetUid,
        targetNick: targetLabel,
        sentAt: Date.now(),
      },
    };
    renderMenuSavedFriendsList(lastMenuVisitSnap);
    renderMenuRecentFriends(lastMenuVisitSnap);
  }
}

function cancelMenuOutgoingKnock(): void {
  visitWasWaitingOutgoing = false;
  setMenuKnockButtonWaiting(false);
  if (lastMenuVisitSnap && lastMenuVisitSnap.outgoingKnock) {
    lastMenuVisitSnap = {
      ...lastMenuVisitSnap,
      outgoingKnock: null,
    };
    renderMenuSavedFriendsList(lastMenuVisitSnap);
    renderMenuRecentFriends(lastMenuVisitSnap);
  }
  showMenuVisitBanner('已取消本次敲门', 'info', false);
  void sendVisitMenuCmd({ action: 'cancel-knock' });
}

function showMenuVisitBanner(
  _text: string,
  _kind: 'info' | 'waiting' | 'ok' | 'warn' | 'error',
  _showCancel: boolean,
): void {
  // Inline status/notice banner intentionally removed from the Visit tab UI.
}

function renderMenuVisitSnapshot(snap: VisitPublicSnapshot): void {
  const prevVisitLocked = isVisitMultiplayerLocked();
  lastMenuVisitSnap = snap;
  const nextVisitLocked = isVisitMultiplayerLocked();
  notifyInlineSkillsVisitState(nextVisitLocked);
  if (prevVisitLocked !== nextVisitLocked) {
    if (!nextVisitLocked) {
      hideSoloGameVisitLockNotice();
    }
    syncFishingUI();
  }
  const uidEl = document.getElementById('visit-drawer-uid');
  const visitTabDotEl = document.getElementById('tab-visit-live-dot');
  const visitTabBadgeEl = document.getElementById('tab-visit-badge');
  const netDotEl = document.getElementById('visit-net-dot');
  const netTextEl = document.getElementById('visit-net-text');
  const onlineEl = document.getElementById('visit-online-tag');
  const nickInput = document.getElementById('visit-nick-input') as HTMLInputElement | null;
  const activeBox = document.getElementById('visit-active-box');
  const activeLabel = document.getElementById('visit-active-label');
  const savePeerBtn = document.getElementById('btn-visit-save-current-peer');
  const reqFriendBtn = document.getElementById('btn-visit-req-friend') as HTMLButtonElement | null;
  const friendReqBar = document.getElementById('visit-friend-req-bar');
  const friendReqText = document.getElementById('visit-friend-req-text');
  const presetChatBox = document.getElementById('visit-preset-chat-box');
  const bubbleRow = document.getElementById('visit-bubble-row');
  const peekActions = document.getElementById('visit-peeking-actions');
  const roomControls = document.getElementById('visit-room-controls');
  const playIdleBox = document.getElementById('visit-play-idle');
  const demoRow = document.getElementById('visit-demo-row');
  const savedFriends = snap.savedFriends ?? getSavedFriends(getCurrentMenuIdentityScope());

  const hadWaiting = visitWasWaitingOutgoing;
  const hadMatching = visitWasMatching;
  const isWaitingOutgoing = Boolean(snap.outgoingKnock) && snap.phase === 'idle';
  visitWasWaitingOutgoing = isWaitingOutgoing;
  visitWasMatching = Boolean(snap.matching);

  if (uidEl) uidEl.textContent = snap.myUid;
  if (nickInput && document.activeElement !== nickInput) {
    nickInput.value = snap.myNick;
  }
  if (netDotEl) {
    netDotEl.className = `visit-net-dot ${snap.status === 'online' ? 'online' : snap.status === 'offline' ? 'offline' : ''}`;
  }
  if (netTextEl) {
    const shortPool = snap.route?.poolKind === 'self-hosted' ? '自建' : '官方';
    if (snap.status === 'online') netTextEl.textContent = `${shortPool} · ${snap.rttMs}ms`;
    else if (snap.status === 'reconnecting') netTextEl.textContent = `${shortPool} · 重连中`;
    else if (snap.status === 'connecting') netTextEl.textContent = `${shortPool} · 连接中`;
    else netTextEl.textContent = `${shortPool} · 未连线`;
  }
  if (onlineEl) {
    onlineEl.textContent = `${snap.onlineCount} 猫`;
    onlineEl.classList.toggle('hidden', snap.status !== 'online');
  }
  renderMenuVisitRoutes(snap);
  const incomingReqCount = snap.incomingFriendRequests?.length ?? 0;
  const isVisitLive = snap.phase !== 'idle' || isWaitingOutgoing || Boolean(snap.matching);
  if (visitTabBadgeEl) {
    visitTabBadgeEl.textContent = incomingReqCount > 9 ? '9+' : String(incomingReqCount);
    visitTabBadgeEl.classList.toggle('hidden', incomingReqCount <= 0);
  }
  if (visitTabDotEl) {
    visitTabDotEl.classList.toggle('hidden', incomingReqCount > 0 || !isVisitLive);
  }
  setMenuKnockButtonWaiting(isWaitingOutgoing);

  // Friend accepted our knock or blind-box matched -> auto-close menu cleanly so user sees both desktop cats immediately!
  if ((hadWaiting || hadMatching) && snap.phase === 'visiting' && snap.room) {
    window.setTimeout(() => {
      closeMenu();
    }, 480);
  }

  renderMenuIncomingFriendRequests(snap);
  renderMenuSavedFriendsList(snap);
  syncVisitSubtabDom(snap);

  const curDoorPolicy: VisitDoorPolicy = normalizeVisitDoorPolicy(
    snap.doorPolicy ?? getSavedVisitDoorPolicy(),
  );
  document.querySelectorAll<HTMLButtonElement>('#visit-door-chips [data-policy]').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.policy === curDoorPolicy);
  });

  renderMenuRecentFriends(snap);

  // Keep subtabs clean: hide Demo link while visiting; toggle Play idle box vs active box
  demoRow?.classList.toggle('hidden', snap.phase !== 'idle');
  playIdleBox?.classList.toggle('hidden', snap.phase !== 'idle');
  if (snap.matching && snap.matchVibe) {
    selectedMenuMatchVibe = normalizeMenuMatchVibe(snap.matchVibe);
  }
  renderMenuMatchVibeGrid(snap);

  if (activeBox && activeLabel && peekActions && roomControls) {
    if (snap.pendingKnock) {
      const disp = resolveFriendDisplayName(snap.pendingKnock.fromUid, snap.pendingKnock.fromNick, savedFriends);
      activeBox.classList.remove('hidden');
      peekActions.classList.remove('hidden');
      roomControls.classList.toggle('hidden', !(snap.phase === 'visiting' && snap.room));
      savePeerBtn?.classList.add('hidden');
      reqFriendBtn?.classList.add('hidden');
      friendReqBar?.classList.add('hidden');
      activeLabel.textContent =
        snap.phase === 'visiting' && snap.room
          ? `🚪 ${disp} (${snap.pendingKnock.fromUid}) 来敲门啦（开门将切换串门对象）`
          : `🚪 ${disp} (${snap.pendingKnock.fromUid}) 正在桌面探头敲门！`;
    } else if (snap.phase === 'visiting' && snap.room) {
      const isAnon = Boolean(snap.room.anonymous);
      const freeUnlocked = snap.room.freeChatUnlocked !== false;
      const fState = snap.room.friendState ?? (isAnon ? 'none' : 'friends');
      const disp = isAnon
        ? snap.room.peer.nick
        : resolveFriendDisplayName(snap.room.peer.uid, snap.room.peer.nick, savedFriends);
      const alreadySaved = !isAnon && savedFriends.some((f) => f.uid === snap.room?.peer.uid);
      activeBox.classList.remove('hidden');
      peekActions.classList.add('hidden');
      roomControls.classList.remove('hidden');
      savePeerBtn?.classList.toggle('hidden', isAnon || alreadySaved || snap.demoMode);
      if (reqFriendBtn) {
        const showReq = isAnon && !snap.demoMode;
        reqFriendBtn.classList.toggle('hidden', !showReq);
        if (showReq) {
          if (fState === 'sent') {
            reqFriendBtn.textContent = '⏳ 待同意';
            reqFriendBtn.disabled = true;
          } else if (fState === 'declined' || snap.room.friendReqUsed) {
            reqFriendBtn.textContent = '已申请(1/1)';
            reqFriendBtn.disabled = true;
          } else if (fState === 'received') {
            reqFriendBtn.textContent = '⭐ 同意互加';
            reqFriendBtn.disabled = false;
          } else {
            reqFriendBtn.textContent = '⭐ 加好友';
            reqFriendBtn.disabled = false;
          }
        }
      }
      if (friendReqBar) {
        const showIncoming = isAnon && fState === 'received' && !snap.demoMode;
        friendReqBar.classList.toggle('hidden', !showIncoming);
        if (showIncoming && friendReqText) {
          friendReqText.textContent = `⭐ ${snap.room.incomingFriendReqNick || disp} 想和你互加好友`;
        }
      }
      presetChatBox?.classList.toggle('hidden', freeUnlocked || snap.demoMode);
      bubbleRow?.classList.toggle('hidden', !freeUnlocked && !snap.demoMode);
      activeLabel.textContent = snap.demoMode
        ? `🐾 ${disp}（本地试看 · 可拖窗/叠叠乐）`
        : isAnon
          ? `🎲 ${disp}（匿名盲盒 · UID 隐藏）`
          : `🐾 ${disp} (${snap.room.peer.uid}) 正在桌面串门`;
    } else {
      activeBox.classList.add('hidden');
      peekActions.classList.add('hidden');
      roomControls.classList.add('hidden');
      savePeerBtn?.classList.add('hidden');
      reqFriendBtn?.classList.add('hidden');
      friendReqBar?.classList.add('hidden');
    }
  }
}

function getCurrentCatNameTagFallback(): string {
  const curCat = catList.find((c) => c.id === settings.catBreed);
  const entry = resolveCatNameTagEntry(
    settings.catBreed || 'black',
    settings.catNameTags,
    curCat?.name,
    curCat?.builtin !== false,
  );
  return entry?.name?.trim().slice(0, 16) || '';
}

function getCurrentMenuIdentityScope(): string {
  if (lastMenuVisitSnap?.identityScope) return lastMenuVisitSnap.identityScope;
  return getPoolIdentityScope(getActiveVisitRoutePool(loadVisitRouteConfig()));
}

function readStoredLocalVisitUid(scope?: string): string {
  const effectiveScope = scope ?? getCurrentMenuIdentityScope();
  const key =
    !effectiveScope || effectiveScope === OFFICIAL_IDENTITY_SCOPE
      ? VISIT_UID_STORAGE_KEY
      : `${VISIT_UID_STORAGE_KEY}__${effectiveScope}`;
  try {
    const existing = localStorage.getItem(key);
    if (existing && isCanonicalOwnUid(existing)) return existing;
  } catch {
    // ignore storage errors
  }
  return '';
}

let visitRoutePanelOpen = false;
let visitRouteEditingPoolId: string | null = null;
let visitRouteStatusTimer: number | null = null;
let visitShareIncludeKey = false;
let visitRouteClearKeyRequested = false;

function syncVisitShareKeyToggleUI(): void {
  const btn = document.getElementById('btn-visit-share-with-key') as HTMLButtonElement | null;
  if (!btn) return;
  btn.textContent = visitShareIncludeKey ? '🔑 含密钥：开（谨慎）' : '🔑 含密钥：关';
  btn.classList.toggle('is-warn', visitShareIncludeKey);
  btn.setAttribute('aria-pressed', visitShareIncludeKey ? 'true' : 'false');
}

function syncVisitRouteClearKeyUI(): void {
  const btn = document.getElementById('btn-vr-clear-key') as HTMLButtonElement | null;
  if (!btn) return;
  btn.textContent = visitRouteClearKeyRequested ? '取消清除' : '清除密钥';
  btn.classList.toggle('is-warn', visitRouteClearKeyRequested);
}

function setVisitRouteStatus(text: string, isError = false): void {
  const el = document.getElementById('visit-route-status');
  if (!el) return;
  if (!text) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  el.textContent = text;
  el.classList.toggle('is-error', isError);
  el.classList.remove('hidden');
  if (visitRouteStatusTimer !== null) window.clearTimeout(visitRouteStatusTimer);
  visitRouteStatusTimer = window.setTimeout(() => {
    visitRouteStatusTimer = null;
    el.classList.add('hidden');
  }, 4200);
}

function toggleVisitRoutePanel(force?: boolean): void {
  visitRoutePanelOpen = force !== undefined ? force : !visitRoutePanelOpen;
  const body = document.getElementById('visit-route-body');
  const head = document.getElementById('btn-visit-route-accordion');
  body?.classList.toggle('hidden', !visitRoutePanelOpen);
  head?.setAttribute('aria-expanded', visitRoutePanelOpen ? 'true' : 'false');
  if (visitRoutePanelOpen && lastMenuVisitSnap) {
    renderMenuVisitRoutes(lastMenuVisitSnap);
  }
}

function appendVisitRouteEditorRow(label: string, wsUrl: string): void {
  const container = document.getElementById('vr-entry-rows');
  if (!container) return;
  const row = document.createElement('div');
  row.className = 'vr-entry-row';

  const labelInput = document.createElement('input');
  labelInput.type = 'text';
  labelInput.className = 'visit-mini-input vr-entry-label';
  labelInput.placeholder = '备注';
  labelInput.maxLength = 24;
  labelInput.value = label;

  const urlInput = document.createElement('input');
  urlInput.type = 'text';
  urlInput.className = 'visit-mini-input vr-entry-url';
  urlInput.placeholder = 'wss://relay.example.com/ws/visit';
  urlInput.maxLength = 512;
  urlInput.value = wsUrl;
  urlInput.spellcheck = false;

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'vf-btn del';
  delBtn.textContent = '✕';
  delBtn.title = '移除此入口';
  delBtn.addEventListener('click', () => {
    if (container.querySelectorAll('.vr-entry-row').length > 1) {
      row.remove();
    } else {
      labelInput.value = '';
      urlInput.value = '';
    }
  });

  row.append(labelInput, urlInput, delBtn);
  container.appendChild(row);
}

function toggleVisitRouteEditor(): void {
  const editor = document.getElementById('visit-route-editor');
  const importBox = document.getElementById('visit-route-import-box');
  if (!editor) return;
  const opening = editor.classList.contains('hidden');
  importBox?.classList.add('hidden');
  editor.classList.toggle('hidden', !opening);
  if (!opening) {
    visitRouteEditingPoolId = null;
    return;
  }

  toggleVisitRoutePanel(true);
  const cfg = lastMenuVisitSnap?.routeConfig ?? loadVisitRouteConfig();
  const activePool = getActiveVisitRoutePool(cfg);
  const targetPool =
    activePool.kind === 'self-hosted'
      ? activePool
      : cfg.pools.find((p) => p.id === SELF_HOSTED_POOL_ID) ?? activePool;
  visitRouteEditingPoolId = targetPool.id;

  const nameInput = document.getElementById('vr-pool-name') as HTMLInputElement | null;
  const keyInput = document.getElementById('vr-pool-key') as HTMLInputElement | null;
  const clearKeyBtn = document.getElementById('btn-vr-clear-key') as HTMLButtonElement | null;
  const delPoolBtn = document.getElementById('btn-vr-delete-pool') as HTMLButtonElement | null;
  const rowsWrap = document.getElementById('vr-entry-rows');
  visitRouteClearKeyRequested = false;
  syncVisitRouteClearKeyUI();
  if (nameInput) nameInput.value = targetPool.name || '自建中继';
  if (keyInput) {
    // Never prefill plaintext accessKey in the menu window.
    keyInput.value = '';
    keyInput.placeholder = targetPool.hasAccessKey
      ? '已存密钥（留空保持不变，输入新值覆盖）'
      : '可选 Access Key（留空无密钥）';
  }
  clearKeyBtn?.classList.toggle('hidden', !targetPool.hasAccessKey);
  delPoolBtn?.classList.toggle(
    'hidden',
    Boolean(targetPool.builtin) || targetPool.id === OFFICIAL_POOL_ID || targetPool.id === SELF_HOSTED_POOL_ID,
  );
  if (rowsWrap) {
    rowsWrap.innerHTML = '';
    if (targetPool.entries.length > 0) {
      for (const e of targetPool.entries) {
        appendVisitRouteEditorRow(e.label, e.wsUrl);
      }
    } else {
      appendVisitRouteEditorRow('主线', '');
    }
  }
}

function toggleVisitRouteImportBox(): void {
  const importBox = document.getElementById('visit-route-import-box');
  const editor = document.getElementById('visit-route-editor');
  if (!importBox) return;
  const opening = importBox.classList.contains('hidden');
  editor?.classList.add('hidden');
  visitRouteEditingPoolId = null;
  importBox.classList.toggle('hidden', !opening);
  if (opening) {
    toggleVisitRoutePanel(true);
    (document.getElementById('vr-import-input') as HTMLInputElement | null)?.focus();
  }
}

function submitVisitRouteEditor(): void {
  const nameInput = document.getElementById('vr-pool-name') as HTMLInputElement | null;
  const keyInput = document.getElementById('vr-pool-key') as HTMLInputElement | null;
  const rowsWrap = document.getElementById('vr-entry-rows');
  if (!rowsWrap) return;

  const name = nameInput?.value.trim() || '自建中继';
  const typedKey = keyInput?.value.trim() || '';
  const keyMode: 'keep' | 'set' | 'clear' = typedKey
    ? 'set'
    : visitRouteClearKeyRequested
      ? 'clear'
      : 'keep';
  const entries: VisitRouteEntry[] = [];
  let invalidCount = 0;

  rowsWrap.querySelectorAll('.vr-entry-row').forEach((row, idx) => {
    const label = (row.querySelector('.vr-entry-label') as HTMLInputElement | null)?.value.trim() || '';
    const rawUrl = (row.querySelector('.vr-entry-url') as HTMLInputElement | null)?.value.trim() || '';
    if (!rawUrl) return;
    const valid = validateVisitWsUrl(rawUrl);
    if (!valid) {
      invalidCount += 1;
      return;
    }
    entries.push({
      id: `sh-${idx + 1}`,
      label: label || (idx === 0 ? '主线' : `备线 ${idx}`),
      wsUrl: valid,
      enabled: true,
    });
  });

  if (invalidCount > 0) {
    setVisitRouteStatus('⚠️ 存在非法地址：公网须使用 wss://，ws:// 仅限本机/局域网/Tailscale', true);
    return;
  }
  if (entries.length === 0) {
    setVisitRouteStatus('请至少填写 1 条合法的 WebSocket 入口地址', true);
    return;
  }

  const poolId = visitRouteEditingPoolId && visitRouteEditingPoolId !== 'official'
    ? visitRouteEditingPoolId
    : SELF_HOSTED_POOL_ID;
  const prevCfg = lastMenuVisitSnap?.routeConfig ?? loadVisitRouteConfig();
  const prevPool = prevCfg.pools.find((p) => p.id === poolId);
  const pool: VisitRoutePool = {
    id: poolId,
    name,
    kind: 'self-hosted',
    builtin: Boolean(prevPool?.builtin) || poolId === SELF_HOSTED_POOL_ID,
    identityScope: prevPool?.identityScope,
    ...(keyMode === 'set' ? { accessKey: typedKey } : {}),
    pinnedEntryId: null,
    entries,
  };
  document.getElementById('visit-route-editor')?.classList.add('hidden');
  visitRouteEditingPoolId = null;
  visitRouteClearKeyRequested = false;
  syncVisitRouteClearKeyUI();
  setVisitRouteStatus(`✓ 已保存「${name}」（${entries.length} 条入口），正在连接…`, false);
  void sendVisitMenuCmd({ action: 'route-save-pool', pool, activate: true, keyMode });
}

function renderMenuVisitRoutes(snap: VisitPublicSnapshot): void {
  const cfg = snap.routeConfig ?? loadVisitRouteConfig();
  const activePool = getActiveVisitRoutePool(cfg);
  const route = snap.route;

  const poolBadge = document.getElementById('visit-route-pool-badge');
  const rttCue = document.getElementById('visit-route-rtt-cue');
  const poolsEl = document.getElementById('visit-route-pools');
  const entriesEl = document.getElementById('visit-route-entries');
  const probeBtn = document.getElementById('btn-visit-probe-routes') as HTMLButtonElement | null;

  if (poolBadge) {
    poolBadge.textContent = activePool.kind === 'self-hosted' ? activePool.name : '官方';
  }
  if (rttCue) {
    if (route?.probing) {
      rttCue.textContent = '测速中…';
    } else if (snap.status === 'online') {
      rttCue.textContent = `${snap.rttMs}ms`;
    } else if (snap.status === 'reconnecting') {
      rttCue.textContent = '重连中';
    } else {
      rttCue.textContent = `${activePool.entries.filter((e) => e.enabled).length} 入口`;
    }
  }
  if (probeBtn) {
    probeBtn.disabled = Boolean(route?.probing);
    probeBtn.textContent = route?.probing ? '⏳ 测速中' : '⚡ 测速';
  }
  const shareOptsEl = document.getElementById('visit-route-share-opts');
  if (shareOptsEl) {
    shareOptsEl.classList.toggle('hidden', !activePool.hasAccessKey);
    if (!activePool.hasAccessKey && visitShareIncludeKey) {
      visitShareIncludeKey = false;
    }
    syncVisitShareKeyToggleUI();
  }

  if (poolsEl) {
    poolsEl.innerHTML = '';
    for (const pool of cfg.pools) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `visit-route-pool-pill${pool.id === activePool.id ? ' active' : ''}`;
      const icon = pool.kind === 'self-hosted' ? '🏠 ' : '☁️ ';
      btn.textContent = `${icon}${pool.name}`;
      btn.title = pool.entries.length > 0 ? `${pool.entries.length} 条入口` : '暂未配置入口，点击编辑添加';
      btn.addEventListener('click', () => {
        if (!pool.entries.some((e) => e.enabled)) {
          toggleVisitRoutePanel(true);
          const editor = document.getElementById('visit-route-editor');
          if (editor?.classList.contains('hidden')) toggleVisitRouteEditor();
          setVisitRouteStatus('请先填写自建中继 WebSocket 地址并保存', false);
          return;
        }
        void sendVisitMenuCmd({ action: 'route-select-pool', poolId: pool.id });
      });
      poolsEl.appendChild(btn);
    }
  }

  if (entriesEl) {
    entriesEl.innerHTML = '';
    const probeMap = new Map((route?.probes ?? []).map((p) => [p.entryId, p]));
    const enabledEntries = activePool.entries.filter((e) => e.enabled);
    if (enabledEntries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'visit-route-hint';
      empty.textContent = '暂未配置入口，点击下方「编辑」添加或「导入」好友分享码';
      entriesEl.appendChild(empty);
    } else {
      for (const entry of enabledEntries) {
        const isCurrent = route?.entryId === entry.id;
        const isPinned = activePool.pinnedEntryId === entry.id;
        const probe = probeMap.get(entry.id);

        const rowBtn = document.createElement('button');
        rowBtn.type = 'button';
        rowBtn.className = `visit-route-entry${isCurrent ? ' is-active' : ''}`;
        rowBtn.title = isPinned ? '已锁定此线路（点击下方按钮恢复自动择优）' : '点击锁定使用此线路';

        const left = document.createElement('div');
        left.className = 'visit-route-entry-left';
        const nameEl = document.createElement('span');
        nameEl.className = 'visit-route-entry-name';
        const prefix = isPinned ? '📌 ' : isCurrent ? '● ' : '○ ';
        nameEl.textContent = `${prefix}${entry.label}`;
        const hostEl = document.createElement('span');
        hostEl.className = 'visit-route-entry-host';
        hostEl.textContent = extractHostLabel(entry.wsUrl);
        left.append(nameEl, hostEl);

        const rttEl = document.createElement('span');
        rttEl.className = 'visit-route-rtt';
        if (probe) {
          if (!probe.ok) {
            rttEl.textContent = probe.error === 'timeout' ? '超时' : '离线';
            rttEl.classList.add('bad');
          } else if (probe.fallback) {
            rttEl.textContent = '可达';
            rttEl.classList.add('good');
          } else {
            rttEl.textContent = `${probe.rttMs}ms`;
            rttEl.classList.add(probe.rttMs <= 80 ? 'good' : probe.rttMs <= 220 ? 'warn' : 'bad');
          }
        } else if (isCurrent && snap.status === 'online') {
          rttEl.textContent = `${snap.rttMs}ms`;
          rttEl.classList.add(snap.rttMs <= 80 ? 'good' : snap.rttMs <= 220 ? 'warn' : 'bad');
        } else {
          rttEl.textContent = '待测';
        }

        rowBtn.append(left, rttEl);
        rowBtn.addEventListener('click', () => {
          void sendVisitMenuCmd({ action: 'route-pin-entry', entryId: isPinned ? null : entry.id });
        });
        entriesEl.appendChild(rowBtn);
      }

      if (activePool.pinnedEntryId && enabledEntries.length > 1) {
        const autoBtn = document.createElement('button');
        autoBtn.type = 'button';
        autoBtn.className = 'visit-mini-btn visit-route-auto-btn';
        autoBtn.textContent = '⚡ 取消锁定，恢复自动择优';
        autoBtn.addEventListener('click', () => {
          void sendVisitMenuCmd({ action: 'route-pin-entry', entryId: null });
        });
        entriesEl.appendChild(autoBtn);
      }
    }
  }
}

async function resolveCanonicalMenuVisitUid(useTauri: boolean, scope: string): Promise<string> {
  if (
    lastMenuVisitSnap?.myUid &&
    lastMenuVisitSnap?.identityScope === scope &&
    isCanonicalOwnUid(lastMenuVisitSnap.myUid)
  ) {
    return lastMenuVisitSnap.myUid;
  }
  const existingLocalUid = readStoredLocalVisitUid(scope);
  if (useTauri && scope === OFFICIAL_IDENTITY_SCOPE) {
    try {
      const synced = await invoke<string>('sync_client_uid', { uid: existingLocalUid || '' });
      if (synced && isCanonicalOwnUid(synced)) {
        return saveVisitUid(synced, scope);
      }
    } catch {
      // fall through to local UID fallback
    }
  }
  return existingLocalUid || getOrCreateVisitUid(scope);
}

async function initMenuVisitDrawer(inTauri: boolean): Promise<void> {
  const initialScope = getCurrentMenuIdentityScope();
  const uid = await resolveCanonicalMenuVisitUid(inTauri, initialScope);
  const nick = getSavedVisitNick(getCurrentCatNameTagFallback());
  renderMenuVisitSnapshot({
    myUid: uid,
    myNick: nick,
    identityScope: initialScope,
    status: 'connecting',
    rttMs: 0,
    onlineCount: 1,
    phase: 'idle',
    demoMode: false,
    guestAside: false,
    myGuestProp: getSavedVisitGuestProp(),
    doorPolicy: normalizeVisitDoorPolicy(getSavedVisitDoorPolicy()),
    pendingKnock: null,
    room: null,
    recentFriends: getRecentFriends(initialScope),
    savedFriends: getSavedFriends(initialScope),
  });

  const nickInput = document.getElementById('visit-nick-input') as HTMLInputElement | null;
  if (nickInput) {
    nickInput.value = nick;
    const commitNick = () => {
      const saved = saveVisitNick(nickInput.value, getCurrentCatNameTagFallback());
      nickInput.value = saved;
      void sendVisitMenuCmd({ action: 'update-nick', nick: saved });
    };
    nickInput.addEventListener('change', commitNick);
    nickInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        commitNick();
        nickInput.blur();
      }
    });
  }

  const targetInput = document.getElementById('visit-target-uid-input') as HTMLInputElement | null;
  targetInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      document.getElementById('btn-visit-knock')?.click();
    }
  });

  const searchInput = document.getElementById('visit-friend-search-input') as HTMLInputElement | null;
  searchInput?.addEventListener('input', () => {
    visitFriendSearchQuery = searchInput.value;
    if (lastMenuVisitSnap) renderMenuSavedFriendsList(lastMenuVisitSnap);
  });

  document.getElementById('btn-vfcp-close')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeMenuFriendChatViewer();
  });
  document.getElementById('btn-vfcp-save-toggle')?.addEventListener('click', (e) => {
    e.stopPropagation();
    void setVisitChatHistoryEnabled(!menuChatHistoryEnabled).then((next) => {
      menuChatHistoryEnabled = next;
      renderMenuFriendChatPanel(false);
      showMenuVisitBanner(
        next ? '💾 已开启本机留存（仅存本机，服务端不留存）' : '🫥 已开启阅后即焚（新消息不写入本机）',
        'info',
        false,
      );
    });
  });
  document.getElementById('btn-vfcp-clear')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!viewingChatFriendUid || viewingChatRecords.length === 0) return;
    const now = Date.now();
    if (now > menuChatClearConfirmUntil) {
      menuChatClearConfirmUntil = now + 3500;
      const clearBtn = document.getElementById('btn-vfcp-clear') as HTMLButtonElement | null;
      if (clearBtn) {
        clearBtn.classList.add('is-confirm');
        clearBtn.textContent = '确认?';
      }
      if (menuChatClearConfirmTimer !== null) window.clearTimeout(menuChatClearConfirmTimer);
      menuChatClearConfirmTimer = window.setTimeout(() => {
        resetMenuChatClearConfirm();
      }, 3550);
      return;
    }
    const targetUid = viewingChatFriendUid;
    const targetName = viewingChatFriendName || targetUid;
    resetMenuChatClearConfirm();
    void clearVisitChatHistory(targetUid, getCurrentMenuIdentityScope()).then(() => {
      viewingChatRecords = [];
      delete menuChatPeerCounts[targetUid];
      renderMenuFriendChatPanel(false);
      if (lastMenuVisitSnap) renderMenuSavedFriendsList(lastMenuVisitSnap);
      showMenuVisitBanner(`🗑️ 已清空与「${targetName}」的本机聊天记录`, 'info', false);
    });
  });

  const bubbleInput = document.getElementById('visit-bubble-input') as HTMLInputElement | null;
  bubbleInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const txt = bubbleInput.value.trim().slice(0, 24);
      if (txt) {
        bubbleInput.value = '';
        void sendVisitMenuCmd({ action: 'send-bubble', text: txt });
      }
    }
  });

  if (inTauri) {
    try {
      await listen<VisitPublicSnapshot>(VISIT_EVENT_STATE, (ev) => {
        if (ev.payload) renderMenuVisitSnapshot(ev.payload);
      });
      await listen<VisitChatHistoryUpdatedEvent>(VISIT_CHAT_HISTORY_UPDATED_EVENT, (ev) => {
        const payload = ev.payload;
        if (payload) {
          menuChatHistoryEnabled = payload.enabled !== false;
        }
        void refreshMenuChatHistory(viewingChatFriendUid, Boolean(viewingChatFriendUid));
      });
    } catch {
      // ignore listener registration failure in non-Tauri / fallback environments
    }
  }
  void refreshMenuChatHistory(null, false);
  if (visitBridgeChannel) {
    visitBridgeChannel.onmessage = (ev) => {
      const msg = ev.data as { type?: string; payload?: VisitPublicSnapshot } | null;
      if (msg?.type === 'state' && msg.payload) {
        renderMenuVisitSnapshot(msg.payload);
      }
    };
  }
  visitDrawerInitialized = true;
  if (activeTab === 'visit') {
    if (!document.hidden) {
      syncVisitDrawerOpenState(true);
    }
    void sendVisitMenuCmd({ action: 'request-state' });
  }
}

void bootstrap();
