import './pet.css';
import { copyTextToClipboard as copyPlainTextToClipboard } from './clipboardText';
import type { PadPoint } from './trackpad';
import { syncDeskOptions } from './deskOptions';
import { invoke } from '@tauri-apps/api/core';
import { emit, emitTo, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  DEFAULT_TAIL_KEY_IDS,
  type KeyboardOrientation,
  type TailKeyMode,
} from './tailKeyTypes';
import type { KuroCatEngine, PeekEdge } from './catEngine';
import { catAudio } from './audio';
import {
  AgentCompanionController,
  computeAgentBubbleAnchor,
  type AgentBubbleHeadwearTier,
  type AgentBubbleSkinProfile,
  type AgentCompanionEvent,
} from './agentCompanion';
import {
  AskBubbleController,
  type AskCancelEvent,
  type AskPromptEvent,
} from './askBubble';
import { applyPetInteraction, type PetInteractionEvent } from './petInteraction';
import {
  OverheadSkillBubbleController,
  SKILL_HUD_CHANNEL_NAME,
  normalizeSkillBubbleAccent,
  type SkillHudBroadcastMessage,
} from './overheadStack';
import { SkillDockController } from './skillDock';
import { SkillStageBridge } from './skillStageBridge';
import { STAGE_PRIORITY, StageArbiter } from './core/stageArbiter';
import { ActivityRegistry, InteractiveSceneHost } from './core/activityHost';
import { CompanionDirector } from './companion/director';
import type { CompanionHabitFlags } from './companion/types';
import {
  DEFAULT_BUILTIN_CATS,
  isNonCatBreedId,
  isPlazaAccessorySlotSupportedForBreed,
  supportsAnyPlazaAccessories,
  type CatSkinConfig,
} from './catSkins';
import {
  buildNameTagConfigForCat,
  isNameTagMaterial,
  resolveCatNameTagEntry,
  sanitizeTagName,
  type CatNameTagEntry,
  type CatNameTagMap,
} from './catNameTag';
import {
  getKeyboardLayout,
  isKeyboardLayoutId,
  normalizeKeyboardLayout,
  resolveKeyByVk,
  type KeyboardLayoutDef,
  type KeyboardLayoutId,
  type KeySpec,
} from './keyboardLayout';
import type { ImportedPianoPiece } from './piano/pianoImport';
import type { DesktopVisitManager } from './visit/desktopVisit';
import {
  getActiveVisitRoutePool,
  getPoolIdentityScope,
  loadVisitRouteConfig,
} from './visit/visitRoutes';
import {
  isCanonicalOwnUid,
  VISIT_DOOR_POLICY_STORAGE_KEY,
  VISIT_EVENT_CMD,
  VISIT_UID_STORAGE_KEY,
  getSavedFriends,
  saveVisitUid,
  type VisitCatAppearance,
  type VisitCoopGameId,
  type VisitRoomState,
} from './visit/visitTypes';
import type { CoopDemoModule } from './visit/demos/coopDemoTypes';
import {
  coopTransitionOverlay,
  yieldFrame,
  yieldTwoFrames,
} from './visit/coopTransitionOverlay';
import type { CollarColorId, CustomCharacter3DInput, KuroCatEngine3D } from './catEngine3d';
import {
  DEFAULT_KNITTING_PERSISTED,
  KNITTING_SCARF_TARGET_SECONDS,
  KNITTING_STORAGE_KEY,
  KNITTING_TARGET_SECONDS,
  loadKnittingPersisted,
  mergeKnittingPersisted,
  normalizeKnittingPersisted,
  saveKnittingPersisted,
  type KnittingPersistedState,
} from './knittingState';
import type { AccessoryStage3D } from './wardrobeAccessories';
import type { CustomParts3DStage } from './wardrobeParts3d';
import {
  drawCustomFishingArm2D,
  drawCustomParts2D,
  drawHeterochromiaEyeOverlay2D,
  hasAnyCustomParts2D,
} from './wardrobeParts2d';
import {
  createEmptyLoadout,
  isFelineImportedSkin,
  type AccessoryLoadout,
  type AccessoryPackageSpec,
  type AccessorySlot,
  type AccessoryTabSlot,
  type CommunitySlotAccessory,
  type CustomCatParts2D,
  type CustomSlotAccessory,
  type Sprite2DSpec,
  type WardrobeSkinAssets,
  type WardrobeState,
} from './wardrobeTypes';
import { resolveAdoptCode } from './wardrobeCodec';
import type { PlazaCharacter3DInput } from './plazaCharacter3d';
import type { DesktopFishingController } from './fishingDesktop';
import type { DesktopFishingController2D } from './fishingDesktop2d';
import type { DesktopCafeController } from './catCafeDesktop';
import type {
  DesktopPianoCallbacks,
  DesktopPianoController,
  StoredMcpPianoScore,
} from './piano/catPianoDesktop';
import {
  ALL_FISHING_CATCH_IDS,
  CROWN_BONUS_CASTS,
  FISHING_STORAGE_KEY,
  cloneFishingSnapshot,
  consumeFishingTreatOnSnapshot,
  hasFishingTreatStock,
  isModifierVk,
  loadFishingSnapshot,
  mergeFishingSnapshots,
  normalizeFishingRuleMode,
  normalizeFishingSnapshot,
  normalizeFishingTreatFlavor,
  recordTypingKeyOnSnapshot,
  saveFishingSnapshot,
  type DesktopFishingCallbacks,
  type DesktopFishingLike,
  type FishingCatchId,
  type FishingMenuCommand,
  type FishingRuleMode,
  type FishingSnapshot,
  type FishingTreatFlavor,
  type LiveFishingCatchEvent,
} from './fishingTypes';
import {
  AQUARIUM_CHANNEL_NAME,
  AQUARIUM_MAX_SLOTS,
  AQUARIUM_SPECIES_MAP,
  addCaughtFishToAquarium,
  calcAquariumTreatYield,
  isLiveAquariumSpeciesId,
  loadAquariumState,
  normalizeAquariumState,
  saveAquariumState,
  seedAquariumFromFishingSnapshot,
  type AquariumCatchEventPayload,
  type AquariumDockSide,
  type AquariumState,
} from './aquariumTypes';
import type { HandoverStageGeometry, HandoverStageHost } from './handoverStage';
import { TREAT_FLAVORS, type TreatFlavor, type TreatStatusSnapshot } from './treatTypes';
import { TeaserWandController } from './teaserWandController';
import {
  createDefaultTeaserWandSnapshot,
  type TeaserWandMenuCommand,
  type TeaserWandSnapshot,
} from './teaserWandTypes';
import {
  applyDomTranslations,
  getActiveLocale,
  isMacPlatform,
  isWindowsPlatform,
  localizeBreedName,
  normalizeLanguageSetting,
  onLocaleLoaded,
  setActiveLocale,
  setActiveLocaleAsync,
  t,
} from './i18n';

type DesktopRenderMode = '2d' | '3d';
type HeadphoneMode = 'auto' | 'on' | 'off';

interface AppSettings {
  x: number | null;
  y: number | null;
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
  obsEnabled?: boolean;
  obsPort?: number;
  obsHidePet?: boolean;
  obsEyeAnchor?: string;
  liveCaptureEnabled?: boolean;
  liveChromaColor?: 'blue' | 'green' | 'magenta';
  liveHidePet?: boolean;
  renderMode?: DesktopRenderMode;
  collarColor?: CollarColorId;
  catNameTags?: CatNameTagMap;
  headphoneMode?: HeadphoneMode;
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

type InputEvent =
  | { kind: 'keyDown'; vk: number; scan: number; repeat: boolean }
  | { kind: 'keyUp'; vk: number; scan: number }
  | { kind: 'trackpad'; points: PadPoint[] }
  | { kind: 'mouseDown'; button: string; point?: PadPoint }
  | { kind: 'mouseUp'; button: string }
  | { kind: 'mouseWheel'; delta: number }
  | { kind: 'mouseMove'; x: number; y: number; nx: number; ny: number }
  | { kind: 'privacyTyping' };

interface WindowCursorInfo {
  relX: number;
  relY: number;
  insideWindow: boolean;
  overCat: boolean;
  altOverride?: boolean;
  hoverFade?: boolean;
}

interface GamepadPayload {
  active?: boolean;
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  lt: number;
  rt: number;
  buttons: number;
}

interface KuroWindowDispatchBridge extends Window {
  __kuroDispatchInput?: (payload: InputEvent) => void;
  __kuroDispatchCursor?: (payload: WindowCursorInfo) => void;
  __kuroDispatchGamepad?: (payload: GamepadPayload | null | undefined) => void;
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
  stage: string;
  message: string;
  info: UpdateInfo | null;
}

const DISMISSED_UPDATE_STORAGE_KEY = 'kurocat_dismissed_update_version';

function loadDismissedVersion(): string | null {
  try {
    const saved = window.localStorage.getItem(DISMISSED_UPDATE_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : null;
  } catch {
    return null;
  }
}

function saveDismissedVersion(version: string): void {
  try {
    window.localStorage.setItem(DISMISSED_UPDATE_STORAGE_KEY, version);
  } catch {
    // Ignore storage quota/sandbox errors
  }
}

let appVersion = '5.2.0';
let latestUpdateInfo: UpdateInfo | null = null;
let updateBusy = false;
let dismissedVersion: string | null = loadDismissedVersion();
let currentToastKind: 'update' | 'admin' | 'wayland' | 'transient' | null = null;
let toastAutoHideTimer: number | null = null;
const ADMIN_HINT_DISMISSED_KEY = 'kurocat_admin_game_hint_dismissed';
const WAYLAND_HINT_DISMISSED_KEY = 'kurocat_wayland_input_hint_dismissed';
const WAYLAND_INPUT_FIX_CMD = 'sudo usermod -aG input "$USER"';
let adminHintShownThisSession = false;
let sliderDragging = false;
let opacitySliderDragging = false;
let volumeSliderDragging = false;
let altOverride = false;
const HOVER_FADE_TARGET_OPACITY = 0.14;
const HOVER_FADE_RESTORE_DELAY_MS = 160;
let hoverFadeBackendActive = false;
let hoverFadeVisualActive = false;
let hoverFadeRestoreTimer: number | null = null;
let previewOpacityOverride: number | null = null;
let opacityPreviewDragTimer: number | null = null;
let displaySleeping = false;
let lastKnownLockState: boolean | null = null;
let syncWin7OverlayFn: ((focusMenu?: boolean) => void) | null = null;
let tailPickerOpen = false;
let tailPickerLoading = false;
let tailPickerSaving = false;
let tailPickerSelection = new Set<string>();
let tailPickerStatusOverride: string | null = null;
let resolvedBackendLocale: string | null = null;
const ARROW_KEY_IDS = new Set(['up', 'down', 'left', 'right']);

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
  autostart: false,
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
  treatFlavor: 'tuna',
  treatFedCount: 0,
  companionMode: 'clingy',
  companionBubbleStyle: 'text',
  companionNightLamp: true,
};

let catList: CatSkinConfig[] = [...DEFAULT_BUILTIN_CATS];

const canvas = document.getElementById('pet-canvas') as HTMLCanvasElement;
let canvas3d = document.getElementById('pet-canvas-3d') as HTMLCanvasElement;
let canvas3dMouseDownListener: ((e: MouseEvent) => void) | null = null;
let canvas3dMouseMoveListener: ((e: MouseEvent) => void) | null = null;
let canvas3dMouseLeaveListener: ((e: MouseEvent) => void) | null = null;
let canvas3dContextMenuListener: ((e: MouseEvent) => void) | null = null;
let canvas3dDblClickListener: (() => void) | null = null;
let canvas3dDirty = false;
let settingsPatchSeq = 0;
let menuEl: HTMLDivElement | null = null;
let breedPillsEl: HTMLDivElement | null = null;
let scaleSliderEl: HTMLInputElement | null = null;
let scaleValueEl: HTMLButtonElement | null = null;
let opacitySliderEl: HTMLInputElement | null = null;
let opacityValueEl: HTMLButtonElement | null = null;
let volumeSliderEl: HTMLInputElement | null = null;
let volumeValueEl: HTMLButtonElement | null = null;
let btnVolumeMuteEl: HTMLButtonElement | null = null;
const updateToastEl = document.getElementById('update-toast') as HTMLDivElement;
const updateToastTextEl = document.getElementById('update-toast-text') as HTMLSpanElement;
const updateToastDrawerEl = document.getElementById('update-toast-drawer') as HTMLDivElement | null;
const updateToastNotesEl = document.getElementById('update-toast-notes') as HTMLUListElement | null;
const btnToastInstallEl = document.getElementById('btn-toast-install') as HTMLButtonElement;
const btnToastDetailsEl = document.getElementById('btn-toast-details') as HTMLButtonElement | null;
const btnToastChangelogLinkEl = document.getElementById('btn-toast-changelog-link') as HTMLButtonElement | null;
const btnToastUnlockEl = document.getElementById('btn-toast-unlock') as HTMLButtonElement;
const btnToastAdminEl = document.getElementById('btn-toast-admin') as HTMLButtonElement | null;
const btnToastOpenEl = document.getElementById('btn-toast-open') as HTMLButtonElement;
const btnToastCloseEl = document.getElementById('btn-toast-close') as HTMLButtonElement;
const tailPickerBarEl = document.getElementById('tail-picker-bar') as HTMLDivElement;
const tailPickerTitleEl = document.getElementById('tail-picker-title') as HTMLSpanElement;
const tailPresetButtons = tailPickerBarEl.querySelectorAll<HTMLButtonElement>('.tail-picker-presets [data-tailpreset]');
const btnTailDoneEl = document.getElementById('btn-tail-done') as HTMLButtonElement;
const btnTailCancelEl = document.getElementById('btn-tail-cancel') as HTMLButtonElement;
let tailModeBadgeEl: HTMLSpanElement | null = null;
let tailKeysCountEl: HTMLSpanElement | null = null;
let nameTagSwitch: HTMLInputElement | null = null;
let nameTagRowEl: HTMLDivElement | null = null;
let nameTagInputEl: HTMLInputElement | null = null;
let nameTagClearBtnEl: HTMLButtonElement | null = null;
let nameTagMatRowEl: HTMLDivElement | null = null;
let inlineMenuListenersBound = false;
let bindInlineMenuSliderListeners: (() => void) | null = null;
let bindInlineMenuActionListeners: (() => void) | null = null;
let inlineMenuMountPromise: Promise<HTMLDivElement | null> | null = null;

async function ensureInlineContextMenuMounted(): Promise<HTMLDivElement | null> {
  if (menuEl) return menuEl;
  if (inlineMenuMountPromise) return inlineMenuMountPromise;
  inlineMenuMountPromise = (async () => {
    const tpl = document.getElementById('context-menu-tpl') as HTMLTemplateElement | null;
    if (!tpl) return null;
    await import('./style.css');
    document.body.appendChild(tpl.content.cloneNode(true));
    menuEl = document.getElementById('context-menu') as HTMLDivElement | null;
    breedPillsEl = document.getElementById('breed-pills') as HTMLDivElement | null;
    scaleSliderEl = document.getElementById('scale-slider') as HTMLInputElement | null;
    scaleValueEl = document.getElementById('scale-value') as HTMLButtonElement | null;
    opacitySliderEl = document.getElementById('opacity-slider') as HTMLInputElement | null;
    opacityValueEl = document.getElementById('opacity-value') as HTMLButtonElement | null;
    volumeSliderEl = document.getElementById('volume-slider') as HTMLInputElement | null;
    volumeValueEl = document.getElementById('volume-value') as HTMLButtonElement | null;
    btnVolumeMuteEl = document.getElementById('btn-volume-mute') as HTMLButtonElement | null;
    tailModeBadgeEl = document.getElementById('tail-mode-badge') as HTMLSpanElement | null;
    tailKeysCountEl = document.getElementById('tail-keys-count') as HTMLSpanElement | null;
    nameTagSwitch = document.querySelector<HTMLInputElement>('#nametag-enabled');
    nameTagRowEl = document.getElementById('nametag-row') as HTMLDivElement | null;
    nameTagInputEl = document.getElementById('nametag-input') as HTMLInputElement | null;
    nameTagClearBtnEl = document.getElementById('nametag-clear-btn') as HTMLButtonElement | null;
    nameTagMatRowEl = document.getElementById('nametag-mat-row') as HTMLDivElement | null;
    if (!isWindowsPlatform()) {
      const shortcutBtn = document.getElementById('btn-desktop-shortcut');
      if (shortcutBtn) shortcutBtn.style.display = 'none';
    }
    if (menuEl && !inlineMenuListenersBound) {
      inlineMenuListenersBound = true;
      bindInlineMenuSliderListeners?.();
      bindInlineMenuActionListeners?.();
    }
    syncMenuUI();
    return menuEl;
  })();
  return inlineMenuMountPromise;
}
let nameTagComposing = false;
let nameTagDebounceTimer: number | null = null;
let lastSyncedTagBreed = '';
const petStageEl = document.getElementById('pet-stage') as HTMLDivElement | null;
const skillDockEl = document.getElementById('skill-dock') as HTMLDivElement | null;
const overheadStackEl = document.getElementById('overhead-stack') as HTMLDivElement | null;
const askBubbleEl = document.getElementById('ask-bubble') as HTMLDivElement | null;
const agentBubbleEl = document.getElementById('agent-bubble') as HTMLDivElement | null;
const skillBubbleLaneEl = document.getElementById('skill-bubble-lane') as HTMLDivElement | null;
const companionBubbleEl = document.getElementById('companion-bubble') as HTMLDivElement | null;
const companionNightLampEl = document.getElementById('companion-night-lamp') as HTMLDivElement | null;
const companionGiftChipEl = document.getElementById('companion-gift-chip') as HTMLButtonElement | null;
const companionLampCloseEl = document.getElementById('companion-lamp-close') as HTMLButtonElement | null;
const companionWorryBallEl = document.getElementById('companion-worry-ball') as HTMLDivElement | null;
const santaHatBubbleEl = document.getElementById('santa-hat-bubble') as HTMLDivElement | null;
const santaHatBubbleTextEl = document.getElementById(
  'santa-hat-bubble-text',
) as HTMLSpanElement | null;
const btnSantaHatBubbleCloseEl = document.getElementById(
  'btn-santa-hat-bubble-close',
) as HTMLButtonElement | null;
const treatHudPillEl = document.getElementById('treat-hud-pill') as HTMLDivElement | null;
const treatHudDotEl = document.getElementById('treat-hud-dot') as HTMLSpanElement | null;
const treatHudTextEl = document.getElementById('treat-hud-text') as HTMLSpanElement | null;
const treatHudBarFillEl = document.getElementById('treat-hud-bar-fill') as HTMLSpanElement | null;
// Lazy-loaded 2D Canvas engine (NEVER imported or instantiated in default 3D mode -> saves JS parse/bytecode + 2D canvas surface!)
let engine: KuroCatEngine | null = null;
let loading2dPromise: Promise<KuroCatEngine | null> | null = null;
let dispose2dTimer: number | null = null;
const IDLE_2D_DISPOSE_MS = 12000;
let currentPeekEdge: PeekEdge = 'none';
let currentPeekPreviewEdge: PeekEdge = 'none';
let pausedGuardActive = false;
let win7AfterRenderHook: ((fromAfterRender?: boolean) => void) | null = null;
let win7ResetFrameCacheFn: (() => void) | null = null;
const isTauriRuntime = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
const stageArbiter = new StageArbiter();
const activityRegistry = new ActivityRegistry();
const interactiveSceneHost = new InteractiveSceneHost(activityRegistry, {
  stageArbiter,
  onMountError: (activityId, err) => {
    console.error(`[KuroCat-Activity] failed to mount "${activityId}":`, err);
  },
});
let lastSkillPetReactAt = 0;
let lastSkillPetSfxAt = 0;

function triggerSkillPetReaction(action: string, durationMs = 2400): void {
  if (
    privacyActive ||
    fishingSnapshot.active ||
    cafeModeActive ||
    pianoModeActive ||
    treatModeActive ||
    tailPickerOpen
  ) {
    return;
  }
  const now = performance.now();
  if (now - lastSkillPetReactAt < 1100) return;
  lastSkillPetReactAt = now;
  const dur = Math.max(800, Math.min(6000, Math.round(durationMs)));
  switch (action) {
    case 'happy':
      if (active3d && engine3d) engine3d.triggerHappyDemo(dur / 1000);
      else engine?.triggerHappyDemo(dur);
      break;
    case 'cheer':
      if (active3d && engine3d) engine3d.triggerCheerDemo();
      else engine?.triggerCheerDemo();
      break;
    case 'wave':
      if (active3d && engine3d) engine3d.triggerWaveDemo();
      else engine?.triggerWaveDemo();
      break;
    case 'curious':
      if (active3d && engine3d) engine3d.triggerCuriousDemo(dur / 1000);
      else engine?.triggerCuriousDemo(dur);
      break;
    case 'doze':
      if (active3d && engine3d) engine3d.triggerDozeDemo();
      else engine?.triggerDozeDemo();
      break;
    case 'yawn':
      if (active3d && engine3d) engine3d.triggerYawnDemo();
      else engine?.triggerYawnDemo();
      break;
    case 'stretch':
      if (active3d && engine3d) engine3d.triggerStretchDemo();
      else engine?.triggerStretchDemo();
      break;
    case 'groom':
      if (active3d && engine3d) engine3d.triggerGroomDemo();
      else engine?.triggerGroomDemo();
      break;
    case 'knead':
      if (active3d && engine3d) engine3d.triggerKneadDemo();
      else engine?.triggerKneadDemo();
      break;
    case 'slow_blink':
      if (active3d && engine3d) engine3d.triggerSlowBlinkDemo();
      else engine?.triggerSlowBlinkDemo();
      break;
    case 'chin_scratch':
      if (active3d && engine3d) engine3d.triggerChinScratchDemo(dur / 1000);
      else engine?.triggerChinScratchDemo(dur);
      break;
    case 'tail_pat':
      if (active3d && engine3d) engine3d.triggerTailPatDemo();
      else engine?.triggerTailPatDemo();
      break;
    case 'purr':
      if (!isPurrMutedCharacter()) {
        if (active3d && engine3d) engine3d.triggerSoftPurr(dur / 1000);
        else engine?.triggerSoftPurr(dur);
      }
      break;
    case 'wake':
      if (active3d && engine3d) engine3d.triggerWakeDemo();
      else engine?.triggerWakeDemo();
      break;
    default:
      break;
  }
}

function playSkillPetSfx(sound: string): void {
  if (privacyActive) return;
  const now = performance.now();
  if (now - lastSkillPetSfxAt < 750) return;
  lastSkillPetSfxAt = now;
  switch (sound) {
    case 'chime':
      catAudio.playAgentNotice('done');
      break;
    case 'notice':
      catAudio.playAgentNotice('waiting');
      break;
    case 'alert':
      catAudio.playAgentNotice('error');
      break;
    case 'sneeze':
      catAudio.playBoopSneeze();
      break;
    case 'meow':
      catAudio.playTailFlick(false);
      break;
    case 'purr':
      if (!isPurrMutedCharacter()) {
        if (active3d && engine3d) engine3d.triggerSoftPurr(1.8);
        else engine?.triggerSoftPurr(1800);
      }
      break;
    case 'land':
      catAudio.playSoftLand();
      break;
    case 'click':
      catAudio.playLampPullClick(true);
      break;
    default:
      break;
  }
}

const skillDock = new SkillDockController({
  rootEl: skillDockEl,
  petStageEl,
  overheadStackEl,
  isTauri: () => isTauriRuntime,
  onOpenCafe: () => {
    void startCafeDesktop();
  },
  onOpenPiano: () => {
    void startPianoDesktop();
  },
  onVisibilityChange: () => {
    scheduleAgentBubbleLayout();
    requestAnimationFrame(() => {
      skillDock.syncHitRect();
      syncWin7OverlayFn?.(false);
    });
  },
  onPlacementChange: () => {
    scheduleAgentBubbleLayout();
    requestAnimationFrame(() => {
      skillDock.syncHitRect();
      syncWin7OverlayFn?.(false);
    });
  },
  onCountdownVisualTick: () => {
    requestAnimationFrame(() => syncWin7OverlayFn?.(false));
  },
  onCountdownBubble: (skillId, bubble) => {
    overheadSkillBubbles.push({
      id: `skill:${skillId}`,
      skillId,
      icon: bubble.icon || '✨',
      title: bubble.title,
      sub: bubble.sub || '',
      accent: normalizeSkillBubbleAccent(bubble.accent),
      actionLabel: bubble.actionLabel || '',
      ttlMs: bubble.ttlMs ?? 12_000,
    });
  },
  onQuickReaction: (action, durationMs) => {
    triggerSkillPetReaction(action, durationMs);
  },
  onQuickSfx: (sound) => {
    playSkillPetSfx(sound);
  },
});
const overheadSkillBubbles = new OverheadSkillBubbleController({
  laneEl: skillBubbleLaneEl,
  isTauri: () => isTauriRuntime,
  onLayoutChange: () => {
    syncStageArbiterState();
    syncTopInteractiveBannerState();
    scheduleAgentBubbleLayout();
    requestAnimationFrame(() => syncWin7OverlayFn?.(false));
  },
});
const skillHudChannel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(SKILL_HUD_CHANNEL_NAME) : null;

function broadcastSkillHudFromMain(msg: SkillHudBroadcastMessage): void {
  if (skillHudChannel) {
    try {
      skillHudChannel.postMessage(msg);
    } catch {
      // ignore closed channel
    }
    return;
  }
  if (isTauriRuntime) {
    void emitTo('skill-host', 'kuro-skill-hud-msg', msg).catch(() => {});
  }
}

const skillStageBridge = new SkillStageBridge({
  isTauri: () => isTauriRuntime,
  isPrivacyActive: () => Boolean(privacyActive),
  getEngine3D: () => engine3d,
  getEngine2D: () => engine,
  onStopConflictingModes: () => {
    if (teaserWandSnapshot.active || teaserWandController?.isActive()) {
      stopTeaserWandDesktop('switch_mode');
    }
    if (fishingSnapshot.active || fishingController?.isActive()) {
      stopFishingDesktop();
    }
    if (activeVisitCoopGame || visitCoopLoadingGame) stopVisitCoopDesktop();
    if (cafeModeActive) stopCafeDesktop();
    if (isPianoActiveOrLoading()) stopPianoDesktop();
    if (treatModeActive) cleanupTreatModeDesktop(true);
    if (tailPickerOpen) closeTailPicker();
    closeContextMenu();
  },
  onStageClaimChanged: () => {
    syncSkillDockState();
  },
  onSetPeripheralsHidden: (hidden) => {
    applyTeaserWandPeripheralsHidden(hidden);
  },
  onPeerSkillPose: (channels) => {
    desktopVisit?.applyPeerSkillPose(channels);
  },
  onPeerSkillMotion: (payload) => {
    desktopVisit?.playPeerSkillMotion(payload);
  },
  onClearPeerSkillPose: () => {
    desktopVisit?.clearPeerSkillPose();
  },
  broadcastToSkills: broadcastSkillHudFromMain,
});

let skillAvatarRefreshTimer: number | null = null;
let skillAvatarRetryTimers: number[] = [];
let skillHostSkinRefreshTimer: number | null = null;

function clearSkillAvatarRetryTimers(): void {
  if (skillAvatarRefreshTimer !== null) {
    window.clearTimeout(skillAvatarRefreshTimer);
    skillAvatarRefreshTimer = null;
  }
  for (const tid of skillAvatarRetryTimers) {
    window.clearTimeout(tid);
  }
  skillAvatarRetryTimers = [];
}

function scheduleHostSkillAvatarRefresh(): void {
  if (skillHostSkinRefreshTimer !== null) window.clearTimeout(skillHostSkinRefreshTimer);
  skillHostSkinRefreshTimer = window.setTimeout(() => {
    skillHostSkinRefreshTimer = null;
    if (desktopVisit) {
      void pushSkillVisitStateSnapshot('', true);
    }
  }, 240);
}

function broadcastSkillVisitStateNow(
  skillId: string,
  cap?: {
    selfAvatar: string | null;
    peerAvatar: string | null;
    selfPaw: string | null;
    peerPaw: string | null;
  },
): void {
  const room = desktopVisit?.getSkillVisitRoom(skillId || undefined) ?? null;
  const curBreedId = (settings.catBreed || 'black').trim();
  const collarTagName = resolveCatNameTagEntry(curBreedId, settings.catNameTags).name?.trim() || '';
  const selfName = desktopVisit?.getMyNick()?.trim() || collarTagName || '小黑猫';
  const avatarUrl = cap?.selfAvatar || room?.self?.avatarDataUrl || undefined;
  const pawUrl = cap?.selfPaw || room?.self?.pawDataUrl || undefined;
  broadcastSkillHudFromMain({
    type: 'visit-state-push',
    skillId,
    payload: {
      room,
      selfMeta: {
        name: selfName,
        breed: settings.catBreed || 'black',
        ...(avatarUrl ? { avatarDataUrl: avatarUrl } : {}),
        ...(pawUrl ? { pawDataUrl: pawUrl } : {}),
      },
    },
  });
}

async function captureStandaloneHostSkillAvatars(): Promise<{
  selfAvatar: string | null;
  peerAvatar: string | null;
  selfPaw: string | null;
  peerPaw: string | null;
}> {
  const captureHost2dCanvas = (): string | null => {
    const c2d = document.getElementById('pet-canvas') as HTMLCanvasElement | null;
    if (!c2d || c2d.width < 2 || c2d.height < 2) return null;
    try {
      return c2d.toDataURL('image/png');
    } catch {
      return null;
    }
  };
  const eng3d = active3d ? engine3d : null;
  const eng2d = !eng3d ? engine : null;
  const headRaw = eng3d?.captureHeadPortraitDataUrl() ?? null;
  const pawRaw =
    eng3d?.captureArmPawDataUrl('right') ??
    eng2d?.captureArmPawDataUrl?.('right') ??
    null;
  const {
    centerSquareFromDirectHeadCapture,
    cropHeadPortraitFromDataUrl,
    trimVerticalArmSpriteFromDataUrl,
  } = await import('./visit/headPortrait');
  let selfAvatar: string | null = null;
  if (headRaw) {
    selfAvatar = await centerSquareFromDirectHeadCapture(headRaw, 144).catch(() => null);
  }
  if (!selfAvatar) {
    const freshEng3d = active3d ? engine3d : null;
    const freshEng2d = !freshEng3d ? engine : null;
    const hostRaw =
      freshEng3d?.captureFrameDataUrl() ??
      freshEng2d?.captureCharacterFrameNoDeskDataUrl?.() ??
      captureHost2dCanvas();
    selfAvatar = await cropHeadPortraitFromDataUrl(hostRaw, 144).catch(() => null);
  }
  const selfPaw = pawRaw
    ? await trimVerticalArmSpriteFromDataUrl(pawRaw, 280).catch(() => null)
    : null;
  return { selfAvatar, peerAvatar: null, selfPaw, peerPaw: null };
}

async function pushSkillVisitStateSnapshot(skillId: string, captureFreshAvatars: boolean): Promise<void> {
  if (captureFreshAvatars) {
    let settledEarly = false;
    const capPromise = (
      desktopVisit
        ? desktopVisit.captureSkillVisitAvatars()
        : captureStandaloneHostSkillAvatars()
    )
      .then((res) => {
        settledEarly = true;
        return res;
      })
      .catch(() => {
        settledEarly = true;
        return { selfAvatar: null, peerAvatar: null, selfPaw: null, peerPaw: null };
      });

    const initialCap = await Promise.race([
      capPromise,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 350)),
    ]);

    broadcastSkillVisitStateNow(skillId, initialCap ?? undefined);

    if (!settledEarly) {
      void capPromise.then((lateCap) => {
        if (lateCap.selfAvatar || lateCap.peerAvatar || lateCap.selfPaw || lateCap.peerPaw) {
          broadcastSkillVisitStateNow(skillId, lateCap);
        }
      });
    }
    return;
  }
  broadcastSkillVisitStateNow(skillId);
}

function handleSkillHudMessageFromSkill(msg: SkillHudBroadcastMessage | null | undefined): void {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'visit-state-req') {
    void pushSkillVisitStateSnapshot(msg.skillId || '', true);
    return;
  }
  if (msg.type === 'visit-plugin-send' && msg.payload) {
    const sent = desktopVisit?.sendPluginRelay(msg.payload);
    if (!sent) {
      broadcastSkillHudFromMain({
        type: 'visit-plugin-error',
        skillId: msg.skillId || '',
        payload: { code: 'NOT_IN_ROOM', msg: '当前未在双人联机房间内' },
      });
    }
    return;
  }
  if (msg.type === 'visit-social-action' && msg.payload) {
    desktopVisit?.handleSkillSocialAction(msg.payload);
    return;
  }
  if (!msg.skillId) return;
  if (skillStageBridge.handleBroadcast(msg)) {
    return;
  }
  if (msg.type === 'bubble-show' && msg.payload) {
    const p = msg.payload;
    overheadSkillBubbles.push({
      id: `skill:${msg.skillId}`,
      skillId: msg.skillId,
      icon: typeof p.icon === 'string' ? p.icon : '✨',
      title: typeof p.title === 'string' ? p.title : '',
      sub: typeof p.sub === 'string' ? p.sub : '',
      accent: normalizeSkillBubbleAccent(p.accent),
      actionLabel: typeof p.actionLabel === 'string' ? p.actionLabel : '',
      ttlMs: typeof p.ttlMs === 'number' ? p.ttlMs : 12_000,
    });
  } else if (msg.type === 'bubble-dismiss') {
    overheadSkillBubbles.dismissBySkill(msg.skillId);
  } else if (msg.type === 'pet-react' && msg.payload) {
    const action = typeof msg.payload.action === 'string' ? msg.payload.action : '';
    const dur = typeof msg.payload.durationMs === 'number' ? msg.payload.durationMs : 2400;
    if (action) triggerSkillPetReaction(action, dur);
  } else if (msg.type === 'pet-sfx' && msg.payload) {
    const sound = typeof msg.payload.sound === 'string' ? msg.payload.sound : '';
    if (sound) playSkillPetSfx(sound);
  }
}

if (skillHudChannel) {
  skillHudChannel.onmessage = (ev: MessageEvent<SkillHudBroadcastMessage>) => {
    handleSkillHudMessageFromSkill(ev.data);
  };
} else if (isTauriRuntime) {
  void listen<SkillHudBroadcastMessage>(
    'kuro-skill-hud-msg',
    (ev) => {
      handleSkillHudMessageFromSkill(ev.payload);
    },
    { target: 'main' },
  ).catch(() => {});
}
let companionNightLampActive = false;
let companionLampHovering = false;
let companionLampCloseHovering = false;
let companionLampHideTimer: number | null = null;
let lastNightLampDismissAt = 0;
let lastNightLampHitRectKey = 'none';
let lastLampClosePillW = 0;
let lastLampClosePillH = 0;
let lastCompanionGiftHitRectKey = 'none';
let lastAskBubbleHitRectKey = 'none';

function isAskBubbleSuppressedByVisitOverlay(): boolean {
  return (
    document.body.classList.contains('visit-knock-priority') ||
    document.body.classList.contains('visit-outgoing-invite-priority') ||
    document.documentElement.classList.contains('visit-coop-desktop-active')
  );
}

function syncAskBubbleHitRectToBackend(forceClear = false): void {
  if (!isTauriRuntime) return;
  const blocked =
    forceClear ||
    !askBubbleEl ||
    askBubbleEl.classList.contains('hidden') ||
    privacyActive ||
    !askBubbleController?.isPromptOpen() ||
    isAskBubbleSuppressedByVisitOverlay();
  if (blocked) {
    if (lastAskBubbleHitRectKey !== 'none') {
      lastAskBubbleHitRectKey = 'none';
      void invoke('set_ask_bubble_hit_rect', { rect: null }).catch(() => {});
    }
    return;
  }
  const winW = Math.max(1, window.innerWidth);
  const winH = Math.max(1, window.innerHeight);
  const card = askBubbleEl.querySelector<HTMLElement>('.ask-card') ?? askBubbleEl;
  const r = card.getBoundingClientRect();
  if (r.width < 10 || r.height < 10) {
    if (lastAskBubbleHitRectKey !== 'none') {
      lastAskBubbleHitRectKey = 'none';
      void invoke('set_ask_bubble_hit_rect', { rect: null }).catch(() => {});
    }
    return;
  }
  const x0 = Math.max(0, Math.min(1, (r.left - 6) / winW));
  const y0 = Math.max(0, Math.min(1, (r.top - 6) / winH));
  const x1 = Math.max(x0, Math.min(1, (r.right + 6) / winW));
  const y1 = Math.max(y0, Math.min(1, (r.bottom + 6) / winH));
  const key = `${x0.toFixed(3)},${y0.toFixed(3)},${x1.toFixed(3)},${y1.toFixed(3)}`;
  if (key === lastAskBubbleHitRectKey) return;
  lastAskBubbleHitRectKey = key;
  void invoke('set_ask_bubble_hit_rect', { rect: [x0, y0, x1, y1] }).catch(() => {});
}
let exclusiveModeLaunchSeq = 0;

function syncExclusiveSceneActiveToBackend(): void {
  if (!isTauriRuntime) return;
  const active = Boolean(
    fishingSnapshot.active ||
      cafeModeActive ||
      pianoModeActive ||
      pianoLoadingOverlayActive ||
      pianoCoopOpening ||
      activeVisitCoopGame !== null,
  );
  void invoke('set_fishing_active', { active }).catch(() => {});
}

function syncCompanionGiftHitRectToBackend(forceClear = false): void {
  if (!isTauriRuntime) return;
  const blocked =
    forceClear ||
    !companionGiftChipEl ||
    companionGiftChipEl.classList.contains('hidden') ||
    privacyActive ||
    treatModeActive ||
    fishingSnapshot.active ||
    cafeModeActive ||
    pianoModeActive ||
    tailPickerOpen ||
    currentPeekEdge !== 'none';
  if (blocked || !petStageEl) {
    if (lastCompanionGiftHitRectKey !== 'none') {
      lastCompanionGiftHitRectKey = 'none';
      void invoke('set_companion_gift_hit_rect', { rect: null }).catch(() => {});
    }
    return;
  }
  const stageRect = petStageEl.getBoundingClientRect();
  const r = companionGiftChipEl.getBoundingClientRect();
  if (stageRect.width < 10 || stageRect.height < 10 || r.width < 2 || r.height < 2) {
    if (lastCompanionGiftHitRectKey !== 'none') {
      lastCompanionGiftHitRectKey = 'none';
      void invoke('set_companion_gift_hit_rect', { rect: null }).catch(() => {});
    }
    return;
  }
  const x0 = Math.max(0, Math.min(1, (r.left - 6 - stageRect.left) / stageRect.width));
  const y0 = Math.max(0, Math.min(1, (r.top - 6 - stageRect.top) / stageRect.height));
  const x1 = Math.max(x0, Math.min(1, (r.right + 6 - stageRect.left) / stageRect.width));
  const y1 = Math.max(y0, Math.min(1, (r.bottom + 6 - stageRect.top) / stageRect.height));
  const key = `${x0.toFixed(3)},${y0.toFixed(3)},${x1.toFixed(3)},${y1.toFixed(3)}`;
  if (key === lastCompanionGiftHitRectKey) return;
  lastCompanionGiftHitRectKey = key;
  void invoke('set_companion_gift_hit_rect', { rect: [x0, y0, x1, y1] }).catch(() => {});
}

function computeNightLampClosePillPlacement(
  stageRect: DOMRect,
  topPt: { x: number; y: number },
): { relX: number; relY: number; pillW: number; pillH: number } {
  const isMini = stageRect.width <= 185 || stageRect.height <= 185;
  const isCompact = !isMini && (stageRect.width <= 260 || stageRect.height <= 260);
  if (companionLampCloseEl) {
    companionLampCloseEl.classList.toggle('is-compact', isCompact);
    companionLampCloseEl.classList.toggle('is-mini', isMini);
  }
  let pillW = 0;
  let pillH = 0;
  if (companionLampCloseEl && !companionLampCloseEl.classList.contains('hidden')) {
    const ow = companionLampCloseEl.offsetWidth;
    const oh = companionLampCloseEl.offsetHeight;
    if (ow > 1 && oh > 1) {
      pillW = ow;
      pillH = oh;
      lastLampClosePillW = ow;
      lastLampClosePillH = oh;
    }
  }
  if (pillH <= 1) {
    pillH = lastLampClosePillH > 1 ? lastLampClosePillH : isMini ? 17 : isCompact ? 19 : 22;
  }
  if (pillW <= 1) {
    const labelLen = Math.max(3, Math.min(16, (companionLampCloseEl?.textContent || '').trim().length || 4));
    const estW = Math.max(46, Math.round(labelLen * (isMini ? 7.5 : isCompact ? 8.2 : 9.2) + 18));
    pillW = Math.min(Math.max(36, stageRect.width - 6), lastLampClosePillW > 1 ? Math.max(lastLampClosePillW, estW) : estW);
  }
  const halfW = Math.ceil(pillW * 0.5);
  const minX = Math.min(stageRect.width * 0.5, halfW + 3);
  const maxX = Math.max(minX, stageRect.width - halfW - 3);
  const relX = Math.max(minX, Math.min(maxX, topPt.x - stageRect.left));
  const minY = Math.min(stageRect.height - 4, pillH + 4);
  const relY = Math.max(minY, Math.min(stageRect.height - 6, topPt.y - stageRect.top - 4));
  return { relX, relY, pillW, pillH };
}

function syncNightLampHitRectToBackend(forceClear = false): void {
  if (!isTauriRuntime) return;
  const blocked =
    forceClear ||
    !companionNightLampActive ||
    privacyActive ||
    treatModeActive ||
    fishingSnapshot.active ||
    cafeModeActive ||
    pianoModeActive ||
    tailPickerOpen;
  if (blocked || !petStageEl) {
    if (lastNightLampHitRectKey !== 'none') {
      lastNightLampHitRectKey = 'none';
      void invoke('set_night_lamp_hit_rect', { rect: null }).catch(() => {});
    }
    return;
  }
  const stageRect = petStageEl.getBoundingClientRect();
  if (stageRect.width < 10 || stageRect.height < 10) return;

  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  const bounds =
    active3d && engine3d
      ? engine3d.getNightLampScreenBounds()
      : engine?.getNightLampScreenBounds() ?? null;
  const topPt =
    active3d && engine3d
      ? engine3d.getNightLampTopClientPoint()
      : engine?.getNightLampTopClientPoint() ?? null;

  const pillVisible = Boolean(
    companionLampCloseEl && !companionLampCloseEl.classList.contains('hidden'),
  );

  // Keep the click-through hit-rect tightly bounded to the lamp silhouette when idle so it
  // never steals clicks in transparent space around the lamp (#310); only expand upward to
  // cover the floating `× 关灯` pill while the user is actually hovering the lamp.
  if (bounds) {
    left = Math.min(left, bounds.left - 2);
    top = Math.min(top, bounds.top - (pillVisible ? 10 : 2));
    right = Math.max(right, bounds.right + 2);
    bottom = Math.max(bottom, bounds.bottom + 2);
  } else if (topPt) {
    left = Math.min(left, topPt.x - 24);
    top = Math.min(top, topPt.y - (pillVisible ? 10 : 2));
    right = Math.max(right, topPt.x + 24);
    bottom = Math.max(bottom, topPt.y + 84);
  }

  if (pillVisible && topPt) {
    const p = computeNightLampClosePillPlacement(stageRect, topPt);
    const halfW = Math.max(26, Math.ceil(p.pillW * 0.5));
    left = Math.min(left, stageRect.left + p.relX - halfW - 6);
    right = Math.max(right, stageRect.left + p.relX + halfW + 6);
    top = Math.min(top, stageRect.top + p.relY - p.pillH - 6);
    bottom = Math.max(bottom, stageRect.top + p.relY + 10);
  }
  if (pillVisible && companionLampCloseEl) {
    const r = companionLampCloseEl.getBoundingClientRect();
    if (r.width > 1 && r.height > 1) {
      left = Math.min(left, r.left - 6);
      top = Math.min(top, r.top - 6);
      right = Math.max(right, r.right + 6);
      bottom = Math.max(bottom, r.bottom + 10);
    }
  }

  if (!Number.isFinite(left) || !Number.isFinite(top)) {
    // Lamp is locally suppressed (e.g. DaFeiYu, Naiwa standing, Gamepad, Tablet, Open 3D char):
    // clear any previously sent phantom hit-rect so transparent space stays click-through!
    if (lastNightLampHitRectKey !== 'none') {
      lastNightLampHitRectKey = 'none';
      void invoke('set_night_lamp_hit_rect', { rect: null }).catch(() => {});
    }
    return;
  }
  const x0 = Math.max(0, Math.min(1, (left - stageRect.left) / stageRect.width));
  const y0 = Math.max(0, Math.min(1, (top - stageRect.top) / stageRect.height));
  const x1 = Math.max(x0, Math.min(1, (right - stageRect.left) / stageRect.width));
  const y1 = Math.max(y0, Math.min(1, (bottom - stageRect.top) / stageRect.height));
  const key = `${x0.toFixed(3)},${y0.toFixed(3)},${x1.toFixed(3)},${y1.toFixed(3)}`;
  if (key === lastNightLampHitRectKey) return;
  lastNightLampHitRectKey = key;
  void invoke('set_night_lamp_hit_rect', { rect: [x0, y0, x1, y1] }).catch(() => {});
}

function isPointOverLampClosePill(clientX: number, clientY: number): boolean {
  if (!companionLampCloseEl || companionLampCloseEl.classList.contains('hidden')) return false;
  const r = companionLampCloseEl.getBoundingClientRect();
  return (
    r.width > 1 &&
    r.height > 1 &&
    clientX >= r.left - 10 &&
    clientX <= r.right + 10 &&
    clientY >= r.top - 10 &&
    clientY <= r.bottom + 14
  );
}

function hideNightLampClosePillImmediate(): void {
  if (companionLampHideTimer !== null) {
    window.clearTimeout(companionLampHideTimer);
    companionLampHideTimer = null;
  }
  companionLampHovering = false;
  companionLampCloseHovering = false;
  companionLampCloseEl?.classList.add('hidden');
  engine3d?.setNightLampHovered(false);
  engine?.setNightLampHovered(false);
  syncNightLampHitRectToBackend();
  requestAnimationFrame(() => syncWin7OverlayFn?.(false));
}

function positionNightLampClosePill(): boolean {
  if (!companionLampCloseEl || !petStageEl || !companionNightLampActive) return false;
  const topPt =
    active3d && engine3d
      ? engine3d.getNightLampTopClientPoint()
      : engine?.getNightLampTopClientPoint() ?? null;
  if (!topPt) return false;
  const stageRect = petStageEl.getBoundingClientRect();
  if (stageRect.width < 10 || stageRect.height < 10) return false;
  const { relX, relY } = computeNightLampClosePillPlacement(stageRect, topPt);
  companionLampCloseEl.style.left = `${Math.round(relX)}px`;
  companionLampCloseEl.style.top = `${Math.round(relY)}px`;
  return true;
}

function refreshNightLampOverlayAndHitRect(): void {
  if (companionLampCloseEl && !companionLampCloseEl.classList.contains('hidden')) {
    positionNightLampClosePill();
  }
  syncNightLampHitRectToBackend();
}

function hitTestNightLampInteractive(clientX: number, clientY: number): boolean {
  if (
    !companionNightLampActive ||
    privacyActive ||
    treatModeActive ||
    fishingSnapshot.active ||
    cafeModeActive ||
    pianoModeActive ||
    tailPickerOpen
  ) {
    return false;
  }
  if (isPointOverLampClosePill(clientX, clientY)) return true;
  const rayHit =
    active3d && engine3d
      ? engine3d.hitTestNightLampAtClientPoint(clientX, clientY)
      : engine?.hitTestNightLampAtClientPoint(clientX, clientY) ?? false;
  if (rayHit) return true;
  // Generous 2D screen-bounds fallback so small-scale (20%–60%) clicks on the shade/chain edge never miss
  const bounds =
    active3d && engine3d
      ? engine3d.getNightLampScreenBounds()
      : engine?.getNightLampScreenBounds() ?? null;
  return Boolean(
    bounds &&
      clientX >= bounds.left - 6 &&
      clientX <= bounds.right + 6 &&
      clientY >= bounds.top - 6 &&
      clientY <= bounds.bottom + 6,
  );
}

function syncNightLampHoverAt(clientX: number, clientY: number, interactive = true): boolean {
  if (!interactive || !companionNightLampActive) {
    if (companionLampHovering || (companionLampCloseEl && !companionLampCloseEl.classList.contains('hidden'))) {
      hideNightLampClosePillImmediate();
    }
    return false;
  }
  const overPill = isPointOverLampClosePill(clientX, clientY);
  const overLamp =
    !overPill &&
    !privacyActive &&
    !treatModeActive &&
    !fishingSnapshot.active &&
    !cafeModeActive &&
    !pianoModeActive &&
    !tailPickerOpen &&
    (active3d && engine3d
      ? engine3d.hitTestNightLampAtClientPoint(clientX, clientY)
      : engine?.hitTestNightLampAtClientPoint(clientX, clientY) ?? false);
  const activeHover = overLamp || overPill || companionLampCloseHovering;

  if (activeHover) {
    if (companionLampHideTimer !== null) {
      window.clearTimeout(companionLampHideTimer);
      companionLampHideTimer = null;
    }
    companionLampHovering = true;
    if (active3d && engine3d) engine3d.setNightLampHovered(true);
    else engine?.setNightLampHovered(true);
    if (companionLampCloseEl) {
      const wasHidden = companionLampCloseEl.classList.contains('hidden');
      if (wasHidden) companionLampCloseEl.classList.remove('hidden');
      if (positionNightLampClosePill()) {
        syncNightLampHitRectToBackend();
        if (wasHidden) requestAnimationFrame(() => syncWin7OverlayFn?.(false));
      } else if (wasHidden) {
        companionLampCloseEl.classList.add('hidden');
      }
    }
    return true;
  }

  if (companionLampHovering) {
    companionLampHovering = false;
    engine3d?.setNightLampHovered(false);
    engine?.setNightLampHovered(false);
    if (companionLampHideTimer === null && companionLampCloseEl && !companionLampCloseEl.classList.contains('hidden')) {
      companionLampHideTimer = window.setTimeout(() => {
        companionLampHideTimer = null;
        if (!companionLampHovering && !companionLampCloseHovering) {
          companionLampCloseEl?.classList.add('hidden');
          syncNightLampHitRectToBackend();
          requestAnimationFrame(() => syncWin7OverlayFn?.(false));
        }
      }, 260);
    }
  }
  return false;
}

function dismissNightLampInteractive(): boolean {
  const now = performance.now();
  if (now - lastNightLampDismissAt < 350) return false;
  if (!companionNightLampActive) return false;
  lastNightLampDismissAt = now;
  hideNightLampClosePillImmediate();
  syncNightLampHitRectToBackend(true);
  companionDirector?.dismissNightLampForEvening();
  return true;
}

if (companionLampCloseEl) {
  companionLampCloseEl.addEventListener('mousedown', (ev) => {
    ev.stopPropagation();
    if (ev.button === 0) {
      ev.preventDefault();
      dismissNightLampInteractive();
    }
  });
  companionLampCloseEl.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    if (ev.button === 0) {
      ev.preventDefault();
      dismissNightLampInteractive();
    }
  });
  companionLampCloseEl.addEventListener('mouseup', (ev) => {
    ev.stopPropagation();
    if (ev.button === 0) {
      dismissNightLampInteractive();
    }
  });
  companionLampCloseEl.addEventListener('mouseenter', () => {
    companionLampCloseHovering = true;
    if (companionLampHideTimer !== null) {
      window.clearTimeout(companionLampHideTimer);
      companionLampHideTimer = null;
    }
  });
  companionLampCloseEl.addEventListener('mouseleave', () => {
    companionLampCloseHovering = false;
    if (!companionLampHovering) {
      companionLampHideTimer = window.setTimeout(() => {
        companionLampHideTimer = null;
        if (!companionLampHovering && !companionLampCloseHovering) {
          companionLampCloseEl?.classList.add('hidden');
          syncNightLampHitRectToBackend();
          requestAnimationFrame(() => syncWin7OverlayFn?.(false));
        }
      }, 220);
    }
  });
  companionLampCloseEl.addEventListener('click', (ev) => {
    ev.stopPropagation();
    dismissNightLampInteractive();
  });
}
let latestCompanionHabits: CompanionHabitFlags = { chinAnticipate: false, tailGuard: false };
let companionDirector: CompanionDirector | null = null;

function syncStageArbiterState(): void {
  const visitCoopExclusive = Boolean(activeVisitCoopGame || visitCoopLoadingGame);
  const teaserWandExclusive = Boolean(teaserWandSnapshot.active);
  const skillStageExclusive = skillStageBridge.isStageActive();
  stageArbiter.setClaim('privacy', STAGE_PRIORITY.PRIVACY, Boolean(privacyActive));
  stageArbiter.setClaim('peek', STAGE_PRIORITY.PHYSICAL, currentPeekEdge !== 'none');
  stageArbiter.setClaim('fishing', STAGE_PRIORITY.EXCLUSIVE, Boolean(fishingSnapshot.active));
  stageArbiter.setClaim('cafe', STAGE_PRIORITY.EXCLUSIVE, Boolean(cafeModeActive));
  stageArbiter.setClaim('piano', STAGE_PRIORITY.EXCLUSIVE, Boolean(pianoModeActive));
  stageArbiter.setClaim('treat', STAGE_PRIORITY.EXCLUSIVE, Boolean(treatModeActive));
  stageArbiter.setClaim('tail-picker', STAGE_PRIORITY.EXCLUSIVE, Boolean(tailPickerOpen));
  stageArbiter.setClaim('visit-coop', STAGE_PRIORITY.EXCLUSIVE, visitCoopExclusive);
  stageArbiter.setClaim('teaser-wand', STAGE_PRIORITY.EXCLUSIVE, teaserWandExclusive);
  stageArbiter.setClaim('skill-stage', STAGE_PRIORITY.EXCLUSIVE, skillStageExclusive);
  stageArbiter.setClaim('game', STAGE_PRIORITY.EXCLUSIVE, Boolean(gameActive));
  stageArbiter.setClaim('paused', STAGE_PRIORITY.EXCLUSIVE, Boolean(pausedGuardActive));
  stageArbiter.setClaim(
    'ai-bubble',
    STAGE_PRIORITY.AI_BUBBLE,
    Boolean(agentCompanion && agentCompanion.getActiveSessionCount() > 0),
  );
  stageArbiter.setClaim('skill-bubble', STAGE_PRIORITY.COMPANION, overheadSkillBubbles.isVisible());
}

function syncSkillDockState(): void {
  syncStageArbiterState();
  const visitCoopExclusive = Boolean(activeVisitCoopGame || visitCoopLoadingGame);
  const teaserWandExclusive = Boolean(teaserWandSnapshot.active) || skillStageBridge.isStageActive();
  skillDock.setSuppressed({
    fishing: Boolean(fishingSnapshot.active),
    cafe: Boolean(cafeModeActive),
    piano: Boolean(pianoModeActive),
    treat: Boolean(treatModeActive),
    tailPicker: Boolean(tailPickerOpen),
    visitCoop: visitCoopExclusive,
    teaserWand: teaserWandExclusive,
    peek: false,
    privacy: Boolean(privacyActive),
    paused: Boolean(pausedGuardActive),
  });
  overheadSkillBubbles.setSuppressed(
    Boolean(
      privacyActive ||
        fishingSnapshot.active ||
        cafeModeActive ||
        pianoModeActive ||
        treatModeActive ||
        tailPickerOpen ||
        visitCoopExclusive ||
        teaserWandExclusive ||
        pausedGuardActive,
    ),
  );
}

let dualTrackDemoActive = false;

function createDualTrackDevTools() {
  const pushSampleSkill = (preset: 'workday' | 'hydrate' | 'pomodoro' = 'workday') => {
    const snap = skillDock.getSnapshot();
    const keys = Math.max(snap.totalKeys, 2611).toLocaleString();
    if (preset === 'workday') {
      overheadSkillBubbles.push({
        id: 'dev-sample:workday',
        skillId: 'daily-typing-report',
        icon: '🌆',
        title: `18:30 下班啦！今日狂敲 ${keys} 键`,
        sub: 'KCS-DAILY-STATS · 点击打开今日打字战绩卡',
        accent: 'violet',
        actionLabel: '打开战绩',
        ttlMs: 18_000,
      });
    } else if (preset === 'hydrate') {
      overheadSkillBubbles.push({
        id: 'dev-sample:hydrate',
        icon: '💧',
        title: '连续敲键 50 分钟啦，喝口温水歇会儿？',
        sub: 'KCS-HYDRATE · 头顶统一防撞栈 L2 提醒',
        accent: 'sky',
        actionLabel: '+1 杯',
        ttlMs: 16_000,
        onAction: () => {
          if (active3d && engine3d) engine3d.triggerHappyDemo(2.0);
          else engine?.triggerHappyDemo(2000);
        },
      });
    } else {
      overheadSkillBubbles.push({
        id: 'dev-sample:pomodoro',
        icon: '🍅',
        title: '25 分钟专注达成！起身活动 5 分钟',
        sub: 'KCS-POMODORO · 脚下倒计时联动提醒',
        accent: 'amber',
        actionLabel: '开始休息',
        ttlMs: 16_000,
      });
    }
  };

  const stress = () => {
    dualTrackDemoActive = true;
    skillDock.enableDemoPreview({
      totalKeys: Math.max(skillDock.getSnapshot().totalKeys, 2611),
      totalClicks: Math.max(skillDock.getSnapshot().totalClicks, 989),
      extraChips: [
        {
          id: 'salary-report',
          accent: 'lime',
          valueText: '¥148.62',
          tooltip: '今日摸鱼赚薪 · 双轨压测示例槽位',
        },
      ],
    });
    agentCompanion.handleEvent({
      kind: 'status',
      source: 'Claude',
      session: 'Claude',
      status: 'working',
      text: '正在重构统一防撞栈并运行测试…',
      cost: 0.04,
      inputTokens: 12400,
      outputTokens: 1800,
      cacheReadTokens: 10200,
      autoType: false,
      ttlMs: 120_000,
    });
    agentCompanion.handleEvent({
      kind: 'status',
      source: 'Codex',
      session: 'Codex',
      status: 'thinking',
      text: '正在核验窄窗 Headroom 扩容边界…',
      autoType: false,
      ttlMs: 120_000,
    });
    pushSampleSkill('hydrate');
    pushSampleSkill('workday');
    syncSkillDockState();
    scheduleAgentBubbleLayout(true);
  };

  const clear = () => {
    dualTrackDemoActive = false;
    skillDock.disableDemoPreview();
    overheadSkillBubbles.clear();
    agentCompanion.handleEvent({ kind: 'status', session: 'Claude', status: 'idle' });
    agentCompanion.handleEvent({ kind: 'status', session: 'Codex', status: 'idle' });
    syncSkillDockState();
    scheduleAgentBubbleLayout(true);
  };

  const toggleStress = () => {
    if (dualTrackDemoActive) clear();
    else stress();
  };

  const audit = () => {
    const els: HTMLElement[] = [];
    document
      .querySelectorAll<HTMLElement>(
        '#agent-bubble > .agent-bubble, #skill-bubble-lane > *, #companion-bubble:not(.hidden), #santa-hat-bubble:not(.hidden), #update-toast:not(.hidden), #skill-dock:not(.hidden) .skill-dock-tray',
      )
      .forEach((el) => {
        if (el.offsetParent !== null && el.offsetWidth > 0 && el.offsetHeight > 0) {
          els.push(el);
        }
      });
    let overlapPairs = 0;
    let overlapAreaPx = 0;
    const rects = els.map((e) => e.getBoundingClientRect());
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const iw = Math.min(rects[i].right, rects[j].right) - Math.max(rects[i].left, rects[j].left);
        const ih = Math.min(rects[i].bottom, rects[j].bottom) - Math.max(rects[i].top, rects[j].top);
        if (iw > 1.5 && ih > 1.5) {
          overlapPairs += 1;
          overlapAreaPx += Math.round(iw * ih);
        }
      }
    }
    return {
      visibleCount: els.length,
      overlapPairs,
      overlapAreaPx,
      headroomTopLog: appliedBubbleHeadroomLog,
      apronHorizLog: appliedBubbleLeftLog + appliedBubbleRightLog,
      dockVisible: skillDock.getSnapshot().visible,
    };
  };

  return { stress, clear, toggleStress, pushSampleSkill, audit };
}

function mountCompanionLocalhostBar(dualTrack: ReturnType<typeof createDualTrackDevTools>): void {
  if (document.getElementById('companion-localhost-bar')) return;

  // Give browser localhost preview a realistic desktop pet stage + dark desk backdrop + bottom single-row trigger bar
  // so every bubble lane (AI L1 / Skill L2 / Companion L3) above the cat's head is 100% unobstructed!
  const styleTag = document.createElement('style');
  styleTag.id = 'companion-localhost-demo-style';
  styleTag.textContent = `
    html, body {
      background: radial-gradient(circle at 50% 56%, rgba(255, 198, 112, 0.08), transparent 52%), #0b0f17 !important;
      overflow: hidden !important;
    }
    #pet-stage {
      width: 440px !important;
      height: 450px !important;
      left: 50% !important;
      bottom: 84px !important;
      transform: translateX(-50%) !important;
    }
    #overhead-stack {
      left: 50% !important;
      width: 424px !important;
      max-width: calc(100vw - 24px) !important;
      bottom: 456px !important;
      transform: translateX(-50%) !important;
    }
    #companion-localhost-bar {
      position: fixed;
      bottom: 12px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 99999;
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      gap: 5px;
      max-width: calc(100vw - 20px);
      overflow-x: auto;
      padding: 7px 10px;
      border-radius: 13px;
      background: rgba(16, 20, 29, 0.94);
      border: 1px solid rgba(255, 204, 128, 0.30);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.52);
      -webkit-backdrop-filter: blur(12px);
      backdrop-filter: blur(12px);
      pointer-events: auto;
      font-family: "PingFang SC", "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
    }
    #companion-localhost-bar::-webkit-scrollbar {
      height: 4px;
    }
    #companion-localhost-bar button:hover {
      filter: brightness(1.16);
      transform: translateY(-1px);
    }
  `;
  document.head.appendChild(styleTag);
  requestAnimationFrame(() => {
    engine3d?.resize();
    engine?.resize();
  });

  // Ensure habits are unlocked in localhost preview so hovering chin/tail works immediately
  latestCompanionHabits = { chinAnticipate: true, tailGuard: true };
  engine3d?.setCompanionHabits(latestCompanionHabits);
  engine?.setCompanionHabits(latestCompanionHabits);

  const bar = document.createElement('div');
  bar.id = 'companion-localhost-bar';

  const stop = (ev: Event) => ev.stopPropagation();
  bar.addEventListener('mousedown', stop);
  bar.addEventListener('pointerdown', stop);

  const statusBadge = document.createElement('span');
  statusBadge.id = 'companion-localhost-audit';
  statusBadge.style.cssText = [
    'position:fixed',
    'top:12px',
    'right:16px',
    'z-index:99999',
    'font-size:11px',
    'font-family:ui-monospace,Consolas,monospace',
    'color:#d4f044',
    'padding:4px 9px',
    'border-radius:999px',
    'background:rgba(16,20,29,0.9)',
    'border:1px solid rgba(212,240,68,0.34)',
    'box-shadow:0 4px 14px rgba(0,0,0,0.35)',
    'white-space:nowrap',
  ].join(';');
  statusBadge.textContent = '✓ 0 px² 重叠';

  const refreshAudit = () => {
    window.setTimeout(() => {
      scheduleAgentBubbleLayout(true);
      const a = dualTrack.audit();
      statusBadge.textContent =
        a.overlapPairs === 0
          ? `✓ 0 px² 重叠 · 同屏 ${a.visibleCount} 项`
          : `⚠ 重叠 ${a.overlapPairs} 对 (${a.overlapAreaPx} px²)`;
      statusBadge.style.color = a.overlapPairs === 0 ? '#d4f044' : '#fb7185';
    }, 120);
  };

  let skillCycleIdx = 0;
  let anniversaryCycleIdx = 0;
  let aiBubbleOn = false;
  const skillPresets: Array<'workday' | 'hydrate' | 'pomodoro'> = ['workday', 'hydrate', 'pomodoro'];
  const anniversaryPresets = [7, 30, 52, 60, 90, 100, 180, 365, 520, 521, 730, 1000];

  const makeBtn = (label: string, onClick: (btn: HTMLButtonElement) => void, tone: 'warm' | 'cyan' | 'muted' = 'warm') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    const borderCol =
      tone === 'cyan'
        ? 'rgba(88,199,255,0.38)'
        : tone === 'muted'
          ? 'rgba(255,255,255,0.14)'
          : 'rgba(255,204,128,0.3)';
    const bgCol =
      tone === 'cyan'
        ? 'rgba(88,199,255,0.12)'
        : tone === 'muted'
          ? 'rgba(255,255,255,0.06)'
          : 'rgba(255,198,112,0.12)';
    const fgCol = tone === 'cyan' ? '#dff4ff' : tone === 'muted' ? '#d4dce9' : '#ffe9c6';
    b.style.cssText = [
      `border:1px solid ${borderCol}`,
      `background:${bgCol}`,
      `color:${fgCol}`,
      'border-radius:8px',
      'padding:4px 8px',
      'font-size:11px',
      'font-weight:600',
      'line-height:1.25',
      'cursor:pointer',
      'white-space:nowrap',
      'transition:filter 0.12s ease, transform 0.1s ease',
    ].join(';');
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      onClick(b);
      refreshAudit();
    });
    bar.appendChild(b);
    return b;
  };

  makeBtn('☕ 负荷暴涨', () => companionDirector?.previewScene('load_surge'));
  makeBtn('🏆 破纪录', () => companionDirector?.previewScene('new_record'));
  makeBtn('🌙 深夜陪熬', () => {
    companionDirector?.setNightLampPreview(true);
    companionDirector?.previewScene('late_night');
  });
  makeBtn('☀️ 次日哈欠', () => companionDirector?.previewScene('morning_after_late'));
  makeBtn('💧 专注50分', () => companionDirector?.previewScene('focus_break'));
  makeBtn('💛 久别重逢', () => companionDirector?.previewScene('reunion'));
  makeBtn('🎂 纪念日循环', (btn) => {
    const d = anniversaryPresets[anniversaryCycleIdx % anniversaryPresets.length];
    anniversaryCycleIdx += 1;
    const tag = d >= 365 && d % 365 === 0 ? `${d / 365}周年` : d === 52 ? '52.1天' : `${d}天`;
    btn.textContent = `🎂 ${tag}`;
    companionDirector?.previewScene('anniversary', d);
  });
  makeBtn('🗞️ 拍飞烦恼', () => companionDirector?.previewScene('worry_toss'));
  makeBtn('🎁 桌角礼物', () => companionDirector?.previewScene('gift_drop'));
  makeBtn('💡 拉线夜灯', () => companionDirector?.previewScene('night_lamp'), 'warm');
  makeBtn(
    '⚡ 叠Skill提醒',
    () => {
      const preset = skillPresets[skillCycleIdx % skillPresets.length];
      skillCycleIdx += 1;
      dualTrack.pushSampleSkill(preset);
    },
    'cyan',
  );
  makeBtn(
    '🤖 叠AI气泡',
    () => {
      aiBubbleOn = !aiBubbleOn;
      agentCompanion.handleEvent({
        kind: 'status',
        session: 'Claude',
        source: 'Claude',
        status: aiBubbleOn ? 'working' : 'idle',
        text: aiBubbleOn ? '正在运行单元测试…' : '',
        autoType: false,
        ttlMs: 120_000,
      });
    },
    'cyan',
  );
  makeBtn(
    '🧹 清空',
    () => {
      aiBubbleOn = false;
      dualTrack.clear();
      companionDirector?.hideBubble();
      companionDirector?.setNightLampPreview(false);
    },
    'muted',
  );

  document.body.appendChild(bar);
  document.body.appendChild(statusBadge);

  // Open immediately with Companion bubble + Skill reminder stacked together and the cat pulling the vintage lamp ON!
  window.setTimeout(() => {
    dualTrack.pushSampleSkill('hydrate');
    companionDirector?.previewScene('load_surge');
    companionDirector?.setNightLampPreview(true);
    refreshAudit();
  }, 650);
}
const stageHost: HandoverStageHost | undefined = isTauriRuntime
  ? {
      begin: async (stageId) => {
        const domW = Math.max(1, Math.round(petStageEl?.clientWidth || window.innerWidth));
        const g = await invoke<HandoverStageGeometry>('begin_handover_stage', { stageId });
        if (
          g &&
          Number.isFinite(g.baseWidth) &&
          g.baseWidth > 0 &&
          Number.isFinite(g.width) &&
          g.width > g.baseWidth + 2
        ) {
          document.documentElement.style.removeProperty('--bubble-stage-w');
          document.documentElement.style.removeProperty('--bubble-pad-left');
          document.documentElement.style.removeProperty('--bubble-pad-right');
          document.documentElement.style.setProperty(
            '--pet-stage-w',
            `${Math.min(domW, g.baseWidth)}px`,
          );
        }
        return g;
      },
      end: async (stageId) => {
        await invoke('end_handover_stage', { stageId });
      },
      onSettled: () => {
        document.documentElement.style.removeProperty('--pet-stage-w');
      },
    }
  : undefined;
let appliedCatId: string | null = null;
let appliedCatSkin: CatSkinConfig | null = null;

// Wardrobe state (locally imported plaza skins, 2D/3D custom parts & 2D/3D accessories)
let wardrobeState: WardrobeState = {
  plazaBaseUrl: 'https://kurocat.org/skins',
  activeAccessories: createEmptyLoadout(),
  activeAssetSkinId: null,
  importedSkins: [],
  importedAccessories: [],
};
const wardrobeAssetsCache = new Map<string, WardrobeSkinAssets>();
const wardrobeSkinTimestamps = new Map<string, number>();
const wardrobeAssetsPending = new Set<string>();
const wardrobeCommunityAccCache = new Map<string, AccessoryPackageSpec | null>();
const wardrobeCommunityAccTimestamps = new Map<string, number>();
const wardrobeCommunityAccPending = new Set<string>();
let wardrobeAcc3d: AccessoryStage3D | null = null;
let wardrobeParts3d: CustomParts3DStage | null = null;
let wardrobeAccMod: typeof import('./wardrobeAccessories') | null = null;
let wardrobeAccModPromise: Promise<typeof import('./wardrobeAccessories')> | null = null;
let wardrobe2dPhase = 0;
let wardrobe2dLastTs = performance.now();

function loadWardrobeAccModule(): Promise<typeof import('./wardrobeAccessories')> {
  if (wardrobeAccMod) return Promise.resolve(wardrobeAccMod);
  if (!wardrobeAccModPromise) {
    wardrobeAccModPromise = import('./wardrobeAccessories').then((m) => {
      wardrobeAccMod = m;
      return m;
    });
  }
  return wardrobeAccModPromise;
}

function collectActiveCustomSlotOwnerIds(state: WardrobeState = wardrobeState): string[] {
  const out: string[] = [];
  const cmeta = state.activeAccessories?.customSlotMeta;
  if (cmeta) {
    for (const m of Object.values(cmeta)) {
      if (m?.sourceSkinId && !out.includes(m.sourceSkinId)) {
        out.push(m.sourceSkinId);
      }
    }
  }
  return out;
}

function getEffectiveWardrobeLoadout(): AccessoryLoadout {
  const base: AccessoryLoadout = {
    ...createEmptyLoadout(),
    ...(wardrobeState.activeAccessories || {}),
  };
  const assetOwnerId = wardrobeState.activeAssetSkinId || settings.catBreed;
  if (base.customSlotMeta) {
    const activeSlots: Partial<Record<AccessoryTabSlot, CustomSlotAccessory | null>> = {};
    for (const slot of Object.keys(base.customSlotMeta) as AccessoryTabSlot[]) {
      const meta = base.customSlotMeta[slot];
      const slotOwnerId = meta?.sourceSkinId || assetOwnerId;
      const entry =
        (slotOwnerId ? wardrobeAssetsCache.get(slotOwnerId)?.customSlotAccessories?.[slot] : undefined) ??
        (assetOwnerId && assetOwnerId !== slotOwnerId
          ? wardrobeAssetsCache.get(assetOwnerId)?.customSlotAccessories?.[slot]
          : undefined) ??
        (settings.catBreed && settings.catBreed !== slotOwnerId && settings.catBreed !== assetOwnerId
          ? wardrobeAssetsCache.get(settings.catBreed)?.customSlotAccessories?.[slot]
          : undefined);
      if (entry?.dataUrl) activeSlots[slot] = entry;
    }
    if (Object.keys(activeSlots).length > 0) {
      base.customSlotAccessories = activeSlots;
    }
  }
  const stickerAssets =
    (assetOwnerId ? wardrobeAssetsCache.get(assetOwnerId) : undefined) ??
    (settings.catBreed && settings.catBreed !== assetOwnerId
      ? wardrobeAssetsCache.get(settings.catBreed)
      : undefined);
  if (stickerAssets?.customSticker?.dataUrl) {
    base.customSticker = stickerAssets.customSticker;
  }
  if (base.communitySlotMeta) {
    const activeCommunity: Partial<Record<AccessorySlot, CommunitySlotAccessory | null>> = {};
    for (const slot of ['headTop', 'face', 'neck'] as const) {
      const meta = base.communitySlotMeta[slot];
      if (!meta?.id) continue;
      const spec = wardrobeCommunityAccCache.get(meta.id);
      if (spec) {
        activeCommunity[slot] = {
          id: meta.id,
          shortCode: meta.shortCode,
          name: meta.name,
          spec,
        };
      }
    }
    if (Object.keys(activeCommunity).length > 0) {
      base.communitySlotAccessories = activeCommunity;
    }
  }
  return base;
}

function hasPlazaHeadTop(lo: AccessoryLoadout): boolean {
  return Boolean(
    lo.headTop ||
      lo.customSlotAccessories?.headTop?.dataUrl ||
      lo.customSlotMeta?.headTop ||
      lo.communitySlotAccessories?.headTop?.spec ||
      lo.communitySlotMeta?.headTop,
  );
}

function getPlazaHeadTopSignature(state: WardrobeState): string {
  const acc = state.activeAccessories;
  if (!acc) return '';
  const customMeta = acc.customSlotMeta?.headTop;
  const customKey = customMeta
    ? `${customMeta.name || 'custom'}:${customMeta.imageHash || ''}:${customMeta.sourceSkinId || state.activeAssetSkinId || ''}`
    : '';
  const communityMeta = acc.communitySlotMeta?.headTop;
  const communityKey = communityMeta ? `${communityMeta.id}:${communityMeta.shortCode || ''}` : '';
  return `${acc.headTop || ''}|${customKey}|${communityKey}`;
}

let knittingPersisted: KnittingPersistedState = loadKnittingPersisted();
let lastKnittingSaveMs = 0;
let progressHydrated = false;
const knittingChannel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('kurocat-knitting-v1') : null;

function persistKnittingState(force = false): void {
  const now = performance.now();
  if (!force && now - lastKnittingSaveMs < 15_000) return;
  lastKnittingSaveMs = now;
  saveKnittingPersisted(knittingPersisted);
  if (isTauriRuntime && progressHydrated) {
    void invoke('sync_knitting_state', { snapshot: knittingPersisted }).catch(() => {});
  }
  try {
    knittingChannel?.postMessage({ type: 'set-state', state: knittingPersisted });
  } catch {
    // ignore closed channel
  }
}

function syncTopInteractiveBannerState(): void {
  syncNightLampHitRectToBackend();
  syncCompanionGiftHitRectToBackend();
  syncAskBubbleHitRectToBackend();
  const askBubbleOpen = Boolean(!privacyActive && askBubbleController?.isPromptOpen());
  const toastOpen = Boolean(
    !privacyActive && updateToastEl && !updateToastEl.classList.contains('hidden'),
  );
  const santaBubbleOpen = Boolean(
    !privacyActive && santaHatBubbleEl && !santaHatBubbleEl.classList.contains('hidden'),
  );
  const companionBubbleOpen = Boolean(
    !privacyActive && companionBubbleEl && !companionBubbleEl.classList.contains('hidden'),
  );
  const skillBubbleOpen = Boolean(!privacyActive && overheadSkillBubbles.isVisible());
  const pianoRhythmHeaderOpen = Boolean(
    !privacyActive &&
      pianoModeActive &&
      (document.documentElement.classList.contains('piano-rhythm-active') ||
        pianoController?.hasActiveConsentBar()),
  );
  if (toastOpen) {
    requestAnimationFrame(() => {
      const stillOpen = Boolean(
        !privacyActive && updateToastEl && !updateToastEl.classList.contains('hidden'),
      );
      if (!stillOpen) {
        void invoke('set_update_banner_open', { open: false, heightLog: 54 }).catch(() => {});
        return;
      }
      const rect = updateToastEl.getBoundingClientRect();
      const rawH = Math.ceil(rect.bottom - appliedBubbleHeadroomLog + 8);
      const heightLog = Math.max(54, Math.min(240, Number.isFinite(rawH) ? rawH : 54));
      void invoke('set_update_banner_open', { open: true, heightLog }).catch(() => {});
    });
  } else {
    void invoke('set_update_banner_open', { open: false, heightLog: 54 }).catch(() => {});
  }
  void invoke('set_headroom_banner_open', {
    open:
      askBubbleOpen ||
      santaBubbleOpen ||
      companionBubbleOpen ||
      skillBubbleOpen ||
      toastOpen ||
      pianoRhythmHeaderOpen,
  }).catch(() => {});
}

function getActiveKnittingUnlockBubbleKind(): 'hat' | 'scarf' | null {
  if (
    privacyActive ||
    treatModeActive ||
    fishingSnapshot.active ||
    cafeModeActive ||
    pianoModeActive ||
    tailPickerOpen ||
    isVisitSuppressingKnitting()
  ) {
    return null;
  }
  if (knittingPersisted.santaHatUnlocked && !knittingPersisted.santaHatBubbleDismissed) {
    return 'hat';
  }
  if (knittingPersisted.christmasScarfUnlocked && !knittingPersisted.christmasScarfBubbleDismissed) {
    return 'scarf';
  }
  return null;
}

function syncSantaHatBubbleUI(): void {
  syncSkillDockState();
  if (!santaHatBubbleEl) return;
  const kind = getActiveKnittingUnlockBubbleKind();
  const show = kind !== null;
  if (santaHatBubbleTextEl && kind) {
    const key = kind === 'scarf' ? 'knitting.scarf_unlock_bubble' : 'knitting.unlock_bubble';
    santaHatBubbleTextEl.dataset.i18n = key;
    santaHatBubbleTextEl.textContent = t(key);
  }
  const wasHidden = santaHatBubbleEl.classList.contains('hidden');
  const prevKind = santaHatBubbleEl.dataset.knitBubbleKind || '';
  if (show === !wasHidden && (!show || prevKind === kind)) return;
  santaHatBubbleEl.dataset.knitBubbleKind = kind || '';
  santaHatBubbleEl.classList.toggle('hidden', !show);
  syncTopInteractiveBannerState();
  scheduleAgentBubbleLayout();
  requestAnimationFrame(() => syncWin7OverlayFn?.(false));
}

function dismissSantaHatBubble(): void {
  const kind = getActiveKnittingUnlockBubbleKind();
  if (kind === 'scarf') {
    if (knittingPersisted.christmasScarfBubbleDismissed) {
      syncSantaHatBubbleUI();
      return;
    }
    knittingPersisted = { ...knittingPersisted, christmasScarfBubbleDismissed: true };
    engine3d?.setKnittingState({ christmasScarfBubbleDismissed: true });
    persistKnittingState(true);
    syncSantaHatBubbleUI();
    return;
  }
  if (knittingPersisted.santaHatBubbleDismissed) {
    syncSantaHatBubbleUI();
    return;
  }
  knittingPersisted = { ...knittingPersisted, santaHatBubbleDismissed: true };
  engine3d?.setKnittingState({ santaHatBubbleDismissed: true });
  persistKnittingState(true);
  syncSantaHatBubbleUI();
}

if (santaHatBubbleEl) {
  const stopBubbleEvent = (e: Event) => {
    e.stopPropagation();
  };
  santaHatBubbleEl.addEventListener('mousedown', stopBubbleEvent);
  santaHatBubbleEl.addEventListener('pointerdown', stopBubbleEvent);
  santaHatBubbleEl.addEventListener('click', stopBubbleEvent);
}
if (btnSantaHatBubbleCloseEl) {
  const handleSantaBubbleClose = (e: Event) => {
    if (e instanceof MouseEvent && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    dismissSantaHatBubble();
  };
  btnSantaHatBubbleCloseEl.addEventListener('pointerdown', handleSantaBubbleClose);
  btnSantaHatBubbleCloseEl.addEventListener('click', handleSantaBubbleClose);
}

function applyExternalKnittingState(nextRaw: unknown, forceReplace = false): void {
  const next = forceReplace
    ? normalizeKnittingPersisted(nextRaw)
    : mergeKnittingPersisted(knittingPersisted, nextRaw);
  const prevWear = knittingPersisted.wearSantaHat;
  const prevUnlocked = knittingPersisted.santaHatUnlocked;
  const prevWearScarf = knittingPersisted.wearChristmasScarf;
  const prevScarfUnlocked = knittingPersisted.christmasScarfUnlocked;
  knittingPersisted = next;

  if (
    next.wearSantaHat &&
    next.santaHatUnlocked &&
    (fishingSnapshot.wearCrown || fishingSnapshot.wearDiamondCrown || fishingSnapshot.wearTwinCrown)
  ) {
    fishingSnapshot.wearCrown = false;
    fishingSnapshot.wearDiamondCrown = false;
    fishingSnapshot.wearTwinCrown = false;
    syncCrownOnRenderEngines();
    fishingController?.applySnapshotFromStore(fishingSnapshot);
    syncFishingSnapshotToBackend(true);
  }
  if (engine3d) {
    const hatOnlyToggled =
      next.santaHatUnlocked === prevUnlocked &&
      next.wearSantaHat !== prevWear &&
      next.wearChristmasScarf === prevWearScarf &&
      next.christmasScarfUnlocked === prevScarfUnlocked;
    const scarfOnlyToggled =
      next.christmasScarfUnlocked === prevScarfUnlocked &&
      next.wearChristmasScarf !== prevWearScarf &&
      next.wearSantaHat === prevWear &&
      next.santaHatUnlocked === prevUnlocked;
    if (hatOnlyToggled) {
      engine3d.setSantaHatVisible(next.wearSantaHat, true);
    } else if (scarfOnlyToggled) {
      engine3d.setChristmasScarfVisible(next.wearChristmasScarf, true);
    } else {
      engine3d.setKnittingState(next);
    }
  }
  engine?.setSantaHatVisible(isSantaHatActive());
  engine?.setChristmasScarfVisible(isChristmasScarfActive());
  if (active3d && engine3d && wardrobeAcc3d) {
    const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
    const effectiveAcc = filterWardrobeLoadoutForBreed(activeCat?.id, getRenderWardrobeLoadout());
    wardrobeAcc3d.apply({
      ...effectiveAcc,
      headset: isNonCatBreedId(activeCat?.id) ? false : shouldWearHeadphonesNow(),
    });
  }
  syncSantaHatBubbleUI();
  scheduleAgentBubbleLayout();
  notifyHostAppearanceUpdated();
}

if (knittingChannel) {
  knittingChannel.onmessage = (ev) => {
    const msg = ev.data as { type?: string; state?: unknown } | null;
    if (msg?.type === 'set-state' && msg.state) {
      applyExternalKnittingState(msg.state);
    }
  };
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key === KNITTING_STORAGE_KEY && ev.newValue) {
      try {
        applyExternalKnittingState(JSON.parse(ev.newValue));
      } catch {
        // ignore malformed storage
      }
    }
  });
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__kurocatKnittingDev = {
      unlock: () => {
        const next: KnittingPersistedState = {
          ...knittingPersisted,
          totalSeconds: KNITTING_TARGET_SECONDS,
          santaHatUnlocked: true,
          wearSantaHat: true,
          santaHatBubbleDismissed: false,
        };
        applyExternalKnittingState(next, true);
        persistKnittingState(true);
      },
      setProgress: (pct: number) => {
        const p = Math.max(0, Math.min(1, pct));
        const next: KnittingPersistedState = {
          ...knittingPersisted,
          totalSeconds: Math.round(p * KNITTING_TARGET_SECONDS),
          santaHatUnlocked: p >= 1,
          wearSantaHat: p >= 1,
          santaHatBubbleDismissed: false,
        };
        applyExternalKnittingState(next, true);
        persistKnittingState(true);
      },
      unlockScarf: () => {
        const next: KnittingPersistedState = {
          ...knittingPersisted,
          totalSeconds: Math.max(knittingPersisted.totalSeconds, KNITTING_TARGET_SECONDS),
          santaHatUnlocked: true,
          santaHatBubbleDismissed: true,
          scarfSeconds: KNITTING_SCARF_TARGET_SECONDS,
          christmasScarfUnlocked: true,
          wearChristmasScarf: true,
          christmasScarfBubbleDismissed: false,
        };
        applyExternalKnittingState(next, true);
        persistKnittingState(true);
      },
      setScarfProgress: (pct: number) => {
        const p = Math.max(0, Math.min(1, pct));
        const next: KnittingPersistedState = {
          ...knittingPersisted,
          totalSeconds: Math.max(knittingPersisted.totalSeconds, KNITTING_TARGET_SECONDS),
          santaHatUnlocked: true,
          santaHatBubbleDismissed: true,
          scarfSeconds: Math.round(p * KNITTING_SCARF_TARGET_SECONDS),
          christmasScarfUnlocked: p >= 1,
          wearChristmasScarf: p >= 1,
          christmasScarfBubbleDismissed: false,
        };
        applyExternalKnittingState(next, true);
        persistKnittingState(true);
      },
      reset: () => {
        const next: KnittingPersistedState = { ...DEFAULT_KNITTING_PERSISTED };
        applyExternalKnittingState(next, true);
        persistKnittingState(true);
      },
      fastKnit: (scale = 360) => {
        engine3d?.setKnittingTimeScale(scale);
        engine3d?.startKnittingDemo();
      },
      fastKnitScarf: (scale = 360) => {
        const next: KnittingPersistedState = {
          ...knittingPersisted,
          totalSeconds: Math.max(knittingPersisted.totalSeconds, KNITTING_TARGET_SECONDS),
          santaHatUnlocked: true,
          santaHatBubbleDismissed: true,
          scarfSeconds: 0,
          christmasScarfUnlocked: false,
          wearChristmasScarf: false,
          christmasScarfBubbleDismissed: false,
        };
        applyExternalKnittingState(next, true);
        engine3d?.setKnittingTimeScale(scale);
        engine3d?.startKnittingDemo('scarf');
      },
    };
  }
}

function getActiveCrownVariant(): 'gold' | 'diamond' | 'twin' {
  if (fishingSnapshot.twinCrownUnlocked && fishingSnapshot.wearTwinCrown) {
    return 'twin';
  }
  return fishingSnapshot.diamondCrownUnlocked && fishingSnapshot.wearDiamondCrown
    ? 'diamond'
    : 'gold';
}

function isGoldenCrownActive(): boolean {
  return Boolean(
    (fishingSnapshot.twinCrownUnlocked && fishingSnapshot.wearTwinCrown) ||
      (fishingSnapshot.diamondCrownUnlocked && fishingSnapshot.wearDiamondCrown) ||
      (fishingSnapshot.crownUnlocked && fishingSnapshot.wearCrown),
  );
}

function syncCrownOnRenderEngines(): void {
  const visible = isGoldenCrownActive();
  const variant = getActiveCrownVariant();
  engine3d?.setCrownVisible(visible, variant);
  engine?.setCrownVisible(visible, variant);
  notifyHostAppearanceUpdated();
}

function isSantaHatActive(): boolean {
  return Boolean(
    knittingPersisted.santaHatUnlocked &&
      knittingPersisted.wearSantaHat &&
      !isGoldenCrownActive(),
  );
}

function isChristmasScarfActive(): boolean {
  return Boolean(
    knittingPersisted.christmasScarfUnlocked &&
      knittingPersisted.wearChristmasScarf &&
      !isNonCatBreedId(settings.catBreed),
  );
}

function getRenderWardrobeLoadout(): AccessoryLoadout {
  let lo = getEffectiveWardrobeLoadout();
  if (
    isPlazaAccessorySlotSupportedForBreed(settings.catBreed, 'headTop') &&
    (isGoldenCrownActive() || isSantaHatActive()) &&
    hasPlazaHeadTop(lo)
  ) {
    const next: AccessoryLoadout = { ...lo, headTop: null };
    if (lo.customSlotAccessories?.headTop) {
      const restSlots = { ...lo.customSlotAccessories };
      delete restSlots.headTop;
      next.customSlotAccessories = restSlots;
    }
    if (lo.communitySlotAccessories?.headTop) {
      const restCommunity = { ...lo.communitySlotAccessories };
      delete restCommunity.headTop;
      next.communitySlotAccessories = restCommunity;
    }
    if (lo.communitySlotMeta?.headTop) {
      const restMeta = { ...lo.communitySlotMeta };
      delete restMeta.headTop;
      next.communitySlotMeta = Object.keys(restMeta).length > 0 ? restMeta : undefined;
    }
    lo = next;
  }
  // Piano Mode wears a formal bowtie / cravat by default -> temporarily remove Plaza neck accessories
  if (isPianoNeckSuppressedNow()) {
    const next: AccessoryLoadout = { ...lo, neck: null };
    if (lo.customSlotAccessories?.neck) {
      const restSlots = { ...lo.customSlotAccessories };
      delete restSlots.neck;
      next.customSlotAccessories = restSlots;
    }
    if (lo.customSlotMeta?.neck) {
      const restCustomMeta = { ...lo.customSlotMeta };
      delete restCustomMeta.neck;
      next.customSlotMeta = Object.keys(restCustomMeta).length > 0 ? restCustomMeta : undefined;
    }
    if (lo.communitySlotAccessories?.neck) {
      const restCommunity = { ...lo.communitySlotAccessories };
      delete restCommunity.neck;
      next.communitySlotAccessories = restCommunity;
    }
    if (lo.communitySlotMeta?.neck) {
      const restMeta = { ...lo.communitySlotMeta };
      delete restMeta.neck;
      next.communitySlotMeta = Object.keys(restMeta).length > 0 ? restMeta : undefined;
    }
    lo = next;
  }
  return lo;
}

function filterWardrobeLoadoutForBreed(
  breedId: string | null | undefined,
  lo: AccessoryLoadout,
): AccessoryLoadout {
  if (!supportsAnyPlazaAccessories(breedId)) return createEmptyLoadout();
  if (!isNonCatBreedId(breedId)) return lo;

  const allowHead = isPlazaAccessorySlotSupportedForBreed(breedId, 'headTop');
  const allowFace = isPlazaAccessorySlotSupportedForBreed(breedId, 'face');
  const allowNeck = isPlazaAccessorySlotSupportedForBreed(breedId, 'neck');
  const allowHeadset = isPlazaAccessorySlotSupportedForBreed(breedId, 'headset');

  const next: AccessoryLoadout = {
    headTop: allowHead ? lo.headTop : null,
    headTopColor: allowHead ? lo.headTopColor : undefined,
    headTopAccent: allowHead ? lo.headTopAccent : undefined,
    face: allowFace ? lo.face : null,
    neck: allowNeck ? lo.neck : null,
    neckColor: allowNeck ? lo.neckColor : undefined,
    neckAccent: allowNeck ? lo.neckAccent : undefined,
    headset: allowHeadset ? lo.headset : false,
  };

  if (lo.customSlotAccessories) {
    const filteredSlots: Partial<Record<AccessoryTabSlot, CustomSlotAccessory | null>> = {};
    for (const slot of Object.keys(lo.customSlotAccessories) as AccessoryTabSlot[]) {
      if (isPlazaAccessorySlotSupportedForBreed(breedId, slot)) {
        filteredSlots[slot] = lo.customSlotAccessories[slot];
      }
    }
    if (Object.keys(filteredSlots).length > 0) next.customSlotAccessories = filteredSlots;
  }

  if (lo.customSlotMeta) {
    const filteredMeta: NonNullable<AccessoryLoadout['customSlotMeta']> = {};
    for (const slot of Object.keys(lo.customSlotMeta) as AccessoryTabSlot[]) {
      if (isPlazaAccessorySlotSupportedForBreed(breedId, slot)) {
        filteredMeta[slot] = lo.customSlotMeta[slot];
      }
    }
    if (Object.keys(filteredMeta).length > 0) next.customSlotMeta = filteredMeta;
  }

  if (lo.communitySlotAccessories) {
    const filteredCommunity: Partial<Record<AccessorySlot, CommunitySlotAccessory | null>> = {};
    for (const slot of ['headTop', 'face', 'neck'] as const) {
      if (lo.communitySlotAccessories[slot] && isPlazaAccessorySlotSupportedForBreed(breedId, slot)) {
        filteredCommunity[slot] = lo.communitySlotAccessories[slot];
      }
    }
    if (Object.keys(filteredCommunity).length > 0) next.communitySlotAccessories = filteredCommunity;
  }

  if (lo.communitySlotMeta) {
    const filteredCMeta: NonNullable<AccessoryLoadout['communitySlotMeta']> = {};
    for (const slot of ['headTop', 'face', 'neck'] as const) {
      if (lo.communitySlotMeta[slot] && isPlazaAccessorySlotSupportedForBreed(breedId, slot)) {
        filteredCMeta[slot] = lo.communitySlotMeta[slot];
      }
    }
    if (Object.keys(filteredCMeta).length > 0) next.communitySlotMeta = filteredCMeta;
  }

  if (lo.transforms) {
    const filteredTf: NonNullable<AccessoryLoadout['transforms']> = {};
    for (const slot of Object.keys(lo.transforms) as AccessoryTabSlot[]) {
      if (isPlazaAccessorySlotSupportedForBreed(breedId, slot)) {
        filteredTf[slot] = lo.transforms[slot];
      }
    }
    if (Object.keys(filteredTf).length > 0) next.transforms = filteredTf;
  }

  return next;
}

function hasAnyActiveWardrobeAccessory(lo: AccessoryLoadout): boolean {
  const hasCustomSlot = Boolean(
    (lo.customSlotAccessories && Object.values(lo.customSlotAccessories).some((x) => Boolean(x?.dataUrl))) ||
      (lo.customSlotMeta && Object.keys(lo.customSlotMeta).length > 0),
  );
  const hasCommunitySlot = Boolean(
    (lo.communitySlotAccessories && Object.values(lo.communitySlotAccessories).some((x) => Boolean(x?.spec))) ||
      (lo.communitySlotMeta && Object.keys(lo.communitySlotMeta).length > 0),
  );
  return Boolean(lo.headTop || lo.face || lo.neck || hasCustomSlot || hasCommunitySlot || lo.customSticker?.dataUrl);
}

function getActiveCustomParts2D(): CustomCatParts2D | null {
  const curId = settings.catBreed || 'black';
  const entry = wardrobeState.importedSkins.find((s) => s.id === curId);
  if (!entry?.hasCustomParts2D) return null;
  const cached = wardrobeAssetsCache.get(curId);
  if (!cached?.customParts2D || !hasAnyCustomParts2D(cached.customParts2D)) return null;
  return cached.customParts2D;
}

function getActiveCustomParts3D(): CustomCatParts2D | null {
  const curId = settings.catBreed || 'black';
  const entry = wardrobeState.importedSkins.find((s) => s.id === curId);
  if (!entry?.hasCustomParts3D) return null;
  const cached = wardrobeAssetsCache.get(curId);
  if (!cached?.customParts3D || !hasAnyCustomParts2D(cached.customParts3D)) return null;
  return cached.customParts3D;
}

function isActiveOpenCharacter(id?: string): boolean {
  const targetId = id || settings.catBreed || 'black';
  const entry = wardrobeState.importedSkins.find((s) => s.id === targetId);
  if (!entry) return false;
  return Boolean(
    entry.hasSprite2D ||
      entry.hasProcedural3D ||
      entry.hasGlb3D ||
      entry.characterKind === 'sprite_2d' ||
      entry.characterKind === 'procedural_3d' ||
      entry.characterKind === 'glb_3d',
  );
}

function isPurrMutedCharacter(id?: string): boolean {
  const targetId = id || settings.catBreed || 'black';
  if (isNonCatBreedId(targetId)) return true;
  const entry = wardrobeState.importedSkins.find((s) => s.id === targetId);
  if (!entry) return false;
  return !isFelineImportedSkin(entry);
}

function getActivePlazaSprite2D(): Sprite2DSpec | null {
  const curId = settings.catBreed || 'black';
  const entry = wardrobeState.importedSkins.find((s) => s.id === curId);
  if (!entry?.hasSprite2D && entry?.characterKind !== 'sprite_2d') return null;
  const cached = wardrobeAssetsCache.get(curId);
  if (!cached?.sprite2d || !cached.sprite2d.layers || Object.keys(cached.sprite2d.layers).length === 0) {
    return null;
  }
  return cached.sprite2d;
}

function getActivePlaza3DCharacter(): PlazaCharacter3DInput | null {
  const curId = settings.catBreed || 'black';
  const entry = wardrobeState.importedSkins.find((s) => s.id === curId);
  if (!entry) return null;
  const cached = wardrobeAssetsCache.get(curId);
  if (
    (entry.hasProcedural3D || entry.characterKind === 'procedural_3d') &&
    cached?.procedural3d &&
    Array.isArray(cached.procedural3d.primitives) &&
    cached.procedural3d.primitives.length > 0
  ) {
    return { kind: 'procedural_3d', id: curId, procedural3d: cached.procedural3d };
  }
  if (
    (entry.hasGlb3D || entry.characterKind === 'glb_3d') &&
    cached?.glb3d &&
    (cached.glb3d.dataUrl || cached.glb3d.url)
  ) {
    return { kind: 'glb_3d', id: curId, glb3d: cached.glb3d };
  }
  return null;
}

const legacyOpenSkinRepairAttempted = new Set<string>();

function maybeAutoHealLegacyOpenSkin(curSkin: WardrobeState['importedSkins'][number] | undefined): void {
  if (!curSkin || !isTauriRuntime) return;
  if (
    curSkin.hasSprite2D ||
    curSkin.hasProcedural3D ||
    curSkin.hasGlb3D ||
    curSkin.hasCustomParts2D ||
    curSkin.hasCustomParts3D
  ) {
    return;
  }
  if (!/^KC(?:2D|3D)-[A-Z0-9]{4,12}$/i.test(curSkin.shortCode || '')) return;
  if ((curSkin.skin?.furColor || '').toLowerCase() !== '#17161c') return;
  if (legacyOpenSkinRepairAttempted.has(curSkin.id)) return;
  legacyOpenSkinRepairAttempted.add(curSkin.id);

  void resolveAdoptCode(curSkin.shortCode, wardrobeState.plazaBaseUrl)
    .then((resolved) => {
      if (!resolved.ok) return;
      const pkg = resolved.pkg;
      if (!pkg.sprite2d && !pkg.procedural3d && !pkg.glb3d) return;
      return invoke('import_wardrobe_skin', { payload: pkg });
    })
    .catch(() => {});
}

function pruneUnusedWardrobeAssets(): void {
  if (wardrobeAssetsCache.size > 0) {
    const keep = new Set<string>();
    if (settings.catBreed) keep.add(settings.catBreed);
    if (wardrobeState.activeAssetSkinId) keep.add(wardrobeState.activeAssetSkinId);
    const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
    const activeImported = findVisitImportedSkinEntry(activeCat);
    if (activeImported?.id) keep.add(activeImported.id);
    for (const ownerId of collectActiveCustomSlotOwnerIds()) {
      keep.add(ownerId);
    }
    for (const key of Array.from(wardrobeAssetsCache.keys())) {
      if (!keep.has(key)) {
        wardrobeAssetsCache.delete(key);
      }
    }
  }
  if (wardrobeCommunityAccCache.size > 0) {
    const keepAcc = new Set<string>();
    const cmeta = wardrobeState.activeAccessories?.communitySlotMeta;
    if (cmeta) {
      for (const m of Object.values(cmeta)) {
        if (m?.id) keepAcc.add(m.id);
      }
    }
    for (const key of Array.from(wardrobeCommunityAccCache.keys())) {
      if (!keepAcc.has(key)) {
        wardrobeCommunityAccCache.delete(key);
      }
    }
  }
}

function ensureWardrobeAssetsLoaded(): void {
  pruneUnusedWardrobeAssets();
  const ids = new Set<string>();
  const curSkin = wardrobeState.importedSkins.find((s) => s.id === settings.catBreed);
  maybeAutoHealLegacyOpenSkin(curSkin);
  const curSkinHasCustomSlots = Boolean(
    curSkin?.accessories?.customSlotMeta && Object.keys(curSkin.accessories.customSlotMeta).length > 0,
  );
  if (
    curSkin?.hasCustomParts2D ||
    curSkin?.hasCustomParts3D ||
    curSkin?.hasSprite2D ||
    curSkin?.hasProcedural3D ||
    curSkin?.hasGlb3D ||
    curSkinHasCustomSlots
  ) {
    ids.add(curSkin!.id);
  }
  if (wardrobeState.activeAssetSkinId) ids.add(wardrobeState.activeAssetSkinId);
  const activeCatForAssets = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  const fallbackImportedSkin = findVisitImportedSkinEntry(activeCatForAssets);
  if (
    fallbackImportedSkin?.hasCustomParts2D ||
    fallbackImportedSkin?.hasCustomParts3D ||
    fallbackImportedSkin?.hasSprite2D ||
    fallbackImportedSkin?.hasProcedural3D ||
    fallbackImportedSkin?.hasGlb3D
  ) {
    ids.add(fallbackImportedSkin.id);
  }
  for (const ownerId of collectActiveCustomSlotOwnerIds()) {
    ids.add(ownerId);
  }

  for (const id of ids) {
    if (wardrobeAssetsCache.has(id) || wardrobeAssetsPending.has(id)) continue;
    wardrobeAssetsPending.add(id);
    void invoke<WardrobeSkinAssets>('get_wardrobe_skin_assets', { id })
      .then((assets) => {
        const curActiveCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
        const stillNeeded =
          id === settings.catBreed ||
          id === wardrobeState.activeAssetSkinId ||
          id === findVisitImportedSkinEntry(curActiveCat)?.id ||
          collectActiveCustomSlotOwnerIds().includes(id);
        if (!stillNeeded) return;
        wardrobeAssetsCache.set(id, assets || {});
        if (!wardrobeAccMod && hasAnyActiveWardrobeAccessory(getEffectiveWardrobeLoadout())) {
          void loadWardrobeAccModule().then(() => {
            if (active3d && engine3d) syncEngine3DState();
            else if (engine) syncEngine2DState();
            if (pianoModeActive && !isPianoUnsupportedBreedNow()) {
              pianoController?.syncPerformerBreed(settings.catBreed || 'black');
            }
            notifyHostAppearanceUpdated();
          });
          return;
        }
        if (active3d && engine3d) {
          syncEngine3DState();
        } else if (engine) {
          syncEngine2DState();
        }
        if (pianoModeActive && !isPianoUnsupportedBreedNow()) {
          pianoController?.syncPerformerBreed(settings.catBreed || 'black');
        }
        notifyHostAppearanceUpdated();
      })
      .catch(() => {})
      .finally(() => {
        wardrobeAssetsPending.delete(id);
      });
  }

  const cmeta = wardrobeState.activeAccessories?.communitySlotMeta;
  if (cmeta) {
    for (const m of Object.values(cmeta)) {
      const cid = m?.id;
      if (!cid || wardrobeCommunityAccCache.has(cid) || wardrobeCommunityAccPending.has(cid)) continue;
      wardrobeCommunityAccPending.add(cid);
      void invoke<AccessoryPackageSpec | null>('get_wardrobe_accessory_spec', { id: cid })
        .then((spec) => {
          wardrobeCommunityAccCache.set(cid, spec && typeof spec === 'object' ? spec : null);
          if (active3d && engine3d) {
            syncEngine3DState();
          } else if (engine) {
            syncEngine2DState();
          }
          notifyHostAppearanceUpdated();
        })
        .catch(() => {})
        .finally(() => {
          wardrobeCommunityAccPending.delete(cid);
        });
    }
  }

  const lo = getEffectiveWardrobeLoadout();
  const needsOverlayHeadset = shouldWearHeadphonesNow() && Boolean(curSkin?.hasCustomParts2D);
  if ((hasAnyActiveWardrobeAccessory(lo) || needsOverlayHeadset) && !wardrobeAccMod) {
    void loadWardrobeAccModule().then(() => {
      if (active3d && engine3d) syncEngine3DState();
      else if (engine) syncEngine2DState();
      notifyHostAppearanceUpdated();
    });
  }
}

function renderWardrobe2DPass(
  ctx: CanvasRenderingContext2D,
  target: KuroCatEngine,
  opts: { inCatSpace: boolean; skipArms: boolean; skipOverlays: boolean },
): void {
  if (isNonCatBreedId(settings.catBreed) || isActiveOpenCharacter(settings.catBreed)) return;
  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  const parts2d = getActiveCustomParts2D();
  const hasParts = Boolean(parts2d);
  if (parts2d && activeCat) {
    drawCustomParts2D(ctx, target, parts2d, activeCat, opts);
  }
  if (activeCat) {
    drawHeterochromiaEyeOverlay2D(ctx, target, activeCat, { inCatSpace: opts.inCatSpace });
  }
  const lo: AccessoryLoadout = {
    ...getRenderWardrobeLoadout(),
    headset: shouldWearHeadphonesNow(),
  };
  const needsOverlayHeadset =
    Boolean(lo.headset) &&
    Boolean(wardrobeAccMod) &&
    !wardrobeAccMod!.shouldUseNative2DHeadset(lo, hasParts);
  if ((hasAnyActiveWardrobeAccessory(lo) || needsOverlayHeadset) && wardrobeAccMod) {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - wardrobe2dLastTs) / 1000));
    wardrobe2dLastTs = now;
    wardrobe2dPhase = (wardrobe2dPhase + dt) % 628;
    wardrobeAccMod.drawAccessories2D(ctx, target, lo, wardrobe2dPhase, hasParts, opts.inCatSpace);
  }
}

function attachEngine2DAfterRender(target: KuroCatEngine): void {
  target.onRenderFishingCatOverlay = (ctx, fishingActive) => {
    renderWardrobe2DPass(ctx, target, {
      inCatSpace: true,
      skipArms: fishingActive,
      skipOverlays: true,
    });
  };
  target.onDrawCustomFishingArm = (ctx, side, sx, sy, px, py, squash) => {
    if (isNonCatBreedId(settings.catBreed) || isActiveOpenCharacter(settings.catBreed)) return false;
    const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
    const parts2d = getActiveCustomParts2D();
    if (!parts2d || !activeCat) return false;
    return drawCustomFishingArm2D(ctx, target, parts2d, activeCat, side, sx, sy, px, py, squash);
  };
  target.onAfterRender = () => {
    if (!target.isFishing2DSceneActive()) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        renderWardrobe2DPass(ctx, target, {
          inCatSpace: false,
          skipArms: false,
          skipOverlays: false,
        });
      }
    }
    win7AfterRenderHook?.(true);
  };
  target.setOnCustomCharacterLoaded(() => {
    scheduleHostSkillAvatarRefresh();
  });
}

function attachEngine3DAfterRender(target: KuroCatEngine3D): void {
  target.onAfterRender = () => {
    win7AfterRenderHook?.(true);
  };
  target.setOnCustomCharacterLoaded(() => {
    scheduleHostSkillAvatarRefresh();
  });
}

function setAllPeekEdge(edge: PeekEdge): void {
  currentPeekEdge = edge;
  engine?.setPeekEdge(edge);
  engine3d?.setPeekEdge(edge);
  skillDock.setPeekEdge(edge);
  syncSkillDockState();
  syncTopInteractiveBannerState();
}

function setAllPeekPreview(edge: PeekEdge): void {
  currentPeekPreviewEdge = edge;
  engine?.setPeekPreview(edge);
  engine3d?.setPeekPreview(edge);
}

let lastPetSyncAt = 0;
let lastDragVelSyncAt = 0;
function syncPetInteractionToLive(ev: PetInteractionEvent): void {
  const now = performance.now();
  if (ev.kind === 'pet') {
    const z = ev.zone === 'chin' ? 'chin' : 'head';
    companionDirector?.recordPetInteraction(z);
    if (now - lastPetSyncAt < 140) return;
    lastPetSyncAt = now;
    skillStageBridge.emitPetInteraction(z);
  } else if (ev.kind === 'tap') {
    if (ev.zone === 'tail') {
      companionDirector?.recordPetInteraction('tail');
      skillStageBridge.emitPetInteraction('tail');
    } else if (ev.zone === 'nose') {
      companionDirector?.recordPetInteraction('nose');
      skillStageBridge.emitPetInteraction('nose');
    } else if (ev.zone === 'chin') {
      companionDirector?.recordPetInteraction('chin');
      skillStageBridge.emitPetInteraction('chin');
    } else if (ev.zone === 'head') {
      companionDirector?.recordPetInteraction('head');
      skillStageBridge.emitPetInteraction('head');
    }
  } else if (ev.kind === 'drag' && (typeof ev.vx === 'number' || typeof ev.vy === 'number')) {
    if (Math.hypot(ev.vx ?? 0, ev.vy ?? 0) > 1.8) {
      companionDirector?.recordPetInteraction('scruff');
    }
    if (now - lastDragVelSyncAt < 45) return;
    lastDragVelSyncAt = now;
  }
  void invoke('broadcast_pet_interaction', { payload: ev, excludeMain: true }).catch(() => {});
}

let treatModeActive = false;
let treatActiveFlavor: TreatFlavor = 'tuna';
let treatPointerDown = false;
let lastTreatClientX = 0;
let lastTreatClientY = 0;
let lastTreatDomMoveAt = 0;
let lastTreatFedCount2d = 0;
let lastTreatFedCount3d = 0;
let suppressTreatEndSync = false;

function normalizeTreatFlavor(raw: string | undefined): TreatFlavor {
  if (raw === 'chicken' || raw === 'salmon' || raw === 'bonito' || raw === 'lobster') return raw;
  return 'chicken';
}

function getActiveTreatEngine(): KuroCatEngine | KuroCatEngine3D | null {
  return active3d && engine3d ? engine3d : engine;
}

function renderTreatHud(st: TreatStatusSnapshot): void {
  if (!treatHudPillEl) return;
  if (!st.active) {
    if (!treatHudPillEl.classList.contains('hidden')) {
      treatHudPillEl.classList.add('hidden');
      syncWin7OverlayFn?.(false);
    }
    return;
  }

  const spec = TREAT_FLAVORS[st.flavor] ?? TREAT_FLAVORS.tuna;
  const pct = Math.round(Math.max(0, Math.min(1, st.amount)) * 100);
  if (treatHudDotEl) {
    treatHudDotEl.style.background = spec.tubePrimary;
  }
  if (treatHudBarFillEl) {
    treatHudBarFillEl.style.width = `${pct}%`;
    treatHudBarFillEl.style.background = `linear-gradient(90deg, ${spec.tubePrimary}, ${spec.pureeColor})`;
  }
  if (treatHudTextEl) {
    const compact = window.innerWidth < 250;
    if (st.phase === 'licking') {
      treatHudTextEl.textContent = compact ? `😋 ${pct}%` : t('toast.treat_hint_licking', { pct });
    } else if (st.phase === 'impatient') {
      treatHudTextEl.textContent = compact ? '💢' : t('toast.treat_hint_impatient');
    } else if (st.phase === 'afterglow') {
      treatHudTextEl.textContent = compact ? '✨ 💛' : t('toast.treat_hint_afterglow');
    } else {
      treatHudTextEl.textContent = compact ? `${spec.icon} ${pct}%` : t('toast.treat_hint_track');
    }
  }
  treatHudPillEl.dataset.phase = st.phase;
  const wasHidden = treatHudPillEl.classList.contains('hidden');
  treatHudPillEl.classList.remove('hidden');
  if (wasHidden) {
    requestAnimationFrame(() => syncWin7OverlayFn?.(false));
  }
}

function cleanupTreatModeDesktop(stopEngines: boolean): void {
  const wasActive = treatModeActive;
  treatModeActive = false;
  treatPointerDown = false;
  canvas.classList.remove('treat-mode');
  canvas3d.classList.remove('treat-mode');
  if (stopEngines) {
    suppressTreatEndSync = true;
    engine?.stopTreatMode();
    engine3d?.stopTreatMode();
    suppressTreatEndSync = false;
  }
  if (treatHudPillEl && !treatHudPillEl.classList.contains('hidden')) {
    treatHudPillEl.classList.add('hidden');
  }
  if (wasActive || stopEngines) {
    void invoke('set_treat_active', { active: false }).catch(() => {});
  }
  syncSantaHatBubbleUI();
  syncWin7OverlayFn?.(false);
}

function handleTreatEngineUpdate(source: '2d' | '3d', st: TreatStatusSnapshot): void {
  if (source === '2d' && st.fedCount > lastTreatFedCount2d) {
    lastTreatFedCount2d = st.fedCount;
    if (!st.autoDemo) {
      void invoke('record_treat_fed', { flavor: st.flavor }).catch(() => {});
      companionDirector?.recordPetInteraction('treat', st.flavor);
      skillStageBridge.emitPetInteraction('treat', st.flavor);
      onDesktopTreatFinished(st.flavor);
    }
  } else if (source === '3d' && st.fedCount > lastTreatFedCount3d) {
    lastTreatFedCount3d = st.fedCount;
    if (!st.autoDemo) {
      void invoke('record_treat_fed', { flavor: st.flavor }).catch(() => {});
      companionDirector?.recordPetInteraction('treat', st.flavor);
      skillStageBridge.emitPetInteraction('treat', st.flavor);
      onDesktopTreatFinished(st.flavor);
    }
  }

  const activeSource: '2d' | '3d' = active3d && engine3d ? '3d' : '2d';
  if (source !== activeSource) return;

  treatActiveFlavor = st.flavor;
  if (!st.active) {
    if (suppressTreatEndSync) return;
    if (treatModeActive) {
      cleanupTreatModeDesktop(false);
    } else {
      renderTreatHud(st);
    }
    return;
  }
  renderTreatHud(st);
}

function startTreatModeDesktop(flavor?: string): void {
  if (isMultiplayerVisitBlockingSolo()) {
    desktopVisit?.notifySoloBlockedInVisit?.('喂猫条');
    void invoke('set_treat_active', { active: false }).catch(() => {});
    syncExclusiveSceneActiveToBackend();
    return;
  }
  if (teaserWandSnapshot.active || teaserWandController?.isActive()) {
    stopTeaserWandDesktop('switch_mode');
  }
  const resolved = normalizeTreatFlavor(flavor ?? settings.treatFlavor);
  if (
    privacyActive ||
    isNonCatBreedId(settings.catBreed) ||
    !hasFishingTreatStock(fishingSnapshot, resolved)
  ) {
    void invoke('set_treat_active', { active: false }).catch(() => {});
    return;
  }
  closeContextMenu();
  engine3d?.cancelHandover();
  if (tailPickerOpen) closeTailPicker();
  if (activeVisitCoopGame || visitCoopLoadingGame) stopVisitCoopDesktop();
  if (cafeModeActive) stopCafeDesktop();
  if (isPianoActiveOrLoading()) stopPianoDesktop();
  if (currentPeekEdge !== 'none' || (engine?.getPeekEdge() ?? 'none') !== 'none' || (engine3d?.getPeekEdge() ?? 'none') !== 'none') {
    setAllPeekEdge('none');
    scheduleAgentBubbleLayout();
    void invoke('set_peek_edge', { edge: 'none' }).catch(() => {});
  }

  treatActiveFlavor = resolved;
  treatModeActive = true;
  syncSkillDockState();
  treatPointerDown = false;
  lastTreatDomMoveAt = 0;
  canvas.classList.add('treat-mode');
  canvas3d.classList.add('treat-mode');
  void invoke('set_treat_active', { active: true }).catch(() => {});

  suppressTreatEndSync = true;
  if (active3d && engine3d) {
    engine?.stopTreatMode();
    engine3d.startTreatMode(resolved);
  } else {
    engine3d?.stopTreatMode();
    engine?.startTreatMode(resolved);
  }
  suppressTreatEndSync = false;
  const activeTreatEngine = getActiveTreatEngine();
  if (activeTreatEngine) {
    renderTreatHud(activeTreatEngine.getTreatStatus());
  }
  syncSantaHatBubbleUI();
}

// ---- Desktop 3D & 2D Fishing Mode (Cats + DaFeiYu) & Typing-to-Cast Bridge ----
const fishingHudCanvasEl = document.getElementById('fishing-hud-canvas') as HTMLCanvasElement | null;
const fishingTopBarEl = document.getElementById('fishing-top-bar') as HTMLElement | null;
const fishingCrownChoiceEl = document.getElementById('fishing-crown-choice') as HTMLElement | null;
const fishingCatchFusionEl = document.getElementById('fishing-catch-fusion-card') as HTMLElement | null;
const fcfImgEl = document.getElementById('fcf-img') as HTMLImageElement | null;
const fcfNameEl = document.getElementById('fcf-name') as HTMLElement | null;
const fcfBadgeEl = document.getElementById('fcf-badge') as HTMLElement | null;
const fcfMetaEl = document.getElementById('fcf-meta') as HTMLElement | null;
const fcfBtnTankEl = document.getElementById('fcf-btn-tank') as HTMLButtonElement | null;
const fcfBtnTreatEl = document.getElementById('fcf-btn-treat') as HTMLButtonElement | null;
const fcfBtnCloseEl = document.getElementById('fcf-btn-close') as HTMLButtonElement | null;
const fcfTimerFillEl = document.getElementById('fcf-timer-fill') as HTMLElement | null;

let fishingSnapshot: FishingSnapshot = loadFishingSnapshot();
let aquariumState: AquariumState = loadAquariumState();
let aquariumHydrated = false;
const aquariumBroadcastChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(AQUARIUM_CHANNEL_NAME) : null;

const CATCH_DECISION_MS = 3500;
let pendingCatchEvent: LiveFishingCatchEvent | null = null;
let pendingCatchRemainingMs = 0;
let pendingCatchHovered = false;
let pendingCatchLastTickMs = 0;
let pendingCatchRafId: number | null = null;

function isEnglishLocale(): boolean {
  const loc = getActiveLocale();
  return !loc.toLowerCase().startsWith('zh');
}

function getAquariumPillSnapshot() {
  const dupCount = aquariumState.tankFish.reduce((sum, f) => sum + Math.max(0, f.extraCount || 0), 0);
  return {
    enabled: aquariumState.enabled,
    count: aquariumState.tankFish.length,
    maxSlots: aquariumState.maxSlots || AQUARIUM_MAX_SLOTS,
    duplicateCount: dupCount,
  };
}

function syncAquariumStateToBackend(broadcast = true): void {
  aquariumState = normalizeAquariumState(aquariumState);
  saveAquariumState(aquariumState);
  fishingController?.refreshAquariumBadge?.();
  if (broadcast) {
    aquariumBroadcastChannel?.postMessage({ type: 'state', state: aquariumState });
    if (isTauriRuntime && aquariumHydrated) {
      void invoke('aquarium_sync_state', { snapshot: aquariumState }).catch(() => {});
    }
  }
}

let aquariumOpenDelayTimer: number | null = null;

function cancelPendingAquariumOpen(): void {
  if (aquariumOpenDelayTimer !== null) {
    window.clearTimeout(aquariumOpenDelayTimer);
    aquariumOpenDelayTimer = null;
  }
}

function scheduleAquariumOpenAfterPaint(): void {
  cancelPendingAquariumOpen();
  if (
    !isTauriRuntime ||
    !(fishingSnapshot.active || activeVisitCoopGame === 'fishing') ||
    !aquariumState.enabled
  ) {
    return;
  }
  // Let Fishing's first 3D frames paint smoothly before WebView2 spawns the side aquarium window.
  requestAnimationFrame(() => {
    if (!(fishingSnapshot.active || activeVisitCoopGame === 'fishing') || !aquariumState.enabled) {
      return;
    }
    aquariumOpenDelayTimer = window.setTimeout(() => {
      aquariumOpenDelayTimer = null;
      if ((fishingSnapshot.active || activeVisitCoopGame === 'fishing') && aquariumState.enabled) {
        void syncAquariumWindowForFishingState();
      }
    }, 180);
  });
}

async function syncAquariumWindowForFishingState(): Promise<void> {
  if (!isTauriRuntime) return;
  cancelPendingAquariumOpen();
  const shouldShow = Boolean(
    (fishingSnapshot.active || activeVisitCoopGame === 'fishing') && aquariumState.enabled,
  );
  if (shouldShow) {
    try {
      const dock = await invoke<{ docked: boolean; dockSide: AquariumDockSide }>('open_aquarium_window');
      if (dock) {
        aquariumState.docked = Boolean(dock.docked);
        aquariumState.dockSide = dock.dockSide === 'left' ? 'left' : 'right';
        saveAquariumState(aquariumState);
      }
    } catch {
      // ignore if window not yet ready
    }
  } else {
    void invoke('close_aquarium_window').catch(() => {});
  }
}

async function setAquariumEnabled(enabled: boolean): Promise<void> {
  aquariumState.enabled = enabled;
  syncAquariumStateToBackend(true);
  visitCoopModule?.syncAquariumState?.(enabled);
  await syncAquariumWindowForFishingState();
}

function closeCatchFusionCard(): void {
  pendingCatchEvent = null;
  pendingCatchRemainingMs = 0;
  pendingCatchHovered = false;
  if (pendingCatchRafId !== null) {
    window.cancelAnimationFrame(pendingCatchRafId);
    pendingCatchRafId = null;
  }
  fishingCatchFusionEl?.classList.add('hidden');
  syncWin7OverlayFn?.(false);
}

function resolveCatchToTreat(ev: LiveFishingCatchEvent): void {
  const yieldInfo = calcAquariumTreatYield(ev.speciesId, ev.quality);
  fishingSnapshot.treatBag[yieldInfo.flavor] =
    (fishingSnapshot.treatBag[yieldInfo.flavor] ?? 0) + yieldInfo.count;
  fishingController?.applySnapshotFromStore(fishingSnapshot);
  syncFishingSnapshotToBackend(true);
}

function resolveCatchToAquarium(ev: LiveFishingCatchEvent): void {
  const result = addCaughtFishToAquarium(aquariumState, {
    speciesId: ev.speciesId,
    cm: ev.cm,
    quality: ev.quality,
  });
  if (result.tankFullRejected) {
    resolveCatchToTreat(ev);
    return;
  }
  aquariumState = result.nextState;
  syncAquariumStateToBackend(true);
  if (aquariumState.enabled) {
    const payload: AquariumCatchEventPayload = {
      speciesId: ev.speciesId,
      cm: ev.cm,
      quality: ev.quality,
      isNew: ev.isNew,
      fromSide: aquariumState.dockSide,
      justUpgraded: result.upgradedRecord,
      isDuplicate: result.wasDuplicate,
    };
    if (isTauriRuntime) {
      void invoke('aquarium_emit_catch', { payload }).catch(() => {});
    } else {
      aquariumBroadcastChannel?.postMessage({ type: 'catch', payload });
    }
  }
}

function flushPendingCatchDefault(): void {
  if (!pendingCatchEvent) return;
  const ev = pendingCatchEvent;
  closeCatchFusionCard();
  resolveCatchToAquarium(ev);
}

function startCatchFusionCountdown(): void {
  if (pendingCatchRafId !== null) window.cancelAnimationFrame(pendingCatchRafId);
  pendingCatchLastTickMs = performance.now();
  const step = (now: number) => {
    if (!pendingCatchEvent) {
      pendingCatchRafId = null;
      return;
    }
    const dtMs = Math.min(100, Math.max(0, now - pendingCatchLastTickMs));
    pendingCatchLastTickMs = now;
    if (!pendingCatchHovered) {
      pendingCatchRemainingMs = Math.max(0, pendingCatchRemainingMs - dtMs);
    }
    if (fcfTimerFillEl) {
      const pct = Math.max(0, Math.min(1, pendingCatchRemainingMs / CATCH_DECISION_MS));
      fcfTimerFillEl.style.transform = `scaleX(${pct.toFixed(4)})`;
    }
    if (pendingCatchRemainingMs <= 0) {
      flushPendingCatchDefault();
      return;
    }
    pendingCatchRafId = window.requestAnimationFrame(step);
  };
  pendingCatchRafId = window.requestAnimationFrame(step);
}

function handleLiveFishCaught(ev: LiveFishingCatchEvent): void {
  // Resolve any earlier pending catch cleanly to aquarium first so no catch is ever lost
  if (pendingCatchEvent) {
    flushPendingCatchDefault();
  }

  const alreadyInTank = aquariumState.tankFish.some((f) => f.speciesId === ev.speciesId);
  if (alreadyInTank && aquariumState.autoExchangeDuplicates) {
    resolveCatchToTreat(ev);
    return;
  }

  if (!fishingCatchFusionEl) {
    resolveCatchToAquarium(ev);
    return;
  }

  const spec = AQUARIUM_SPECIES_MAP[ev.speciesId];
  const yieldInfo = calcAquariumTreatYield(ev.speciesId, ev.quality);
  const en = isEnglishLocale();
  const flavorIcon =
    yieldInfo.flavor === 'salmon' ? '🍣' : yieldInfo.flavor === 'lobster' ? '🦞' : '🍗';
  const qualityNames = en ? ['Normal', 'Silver', 'Gold', 'Prismatic'] : ['普通', '银星', '金星', '幻彩'];

  pendingCatchEvent = ev;
  pendingCatchRemainingMs = CATCH_DECISION_MS;
  pendingCatchHovered = false;

  if (fcfImgEl) {
    fcfImgEl.src = spec.spriteUrl;
    fcfImgEl.alt = en ? spec.nameEn : spec.nameZh;
  }
  if (fcfNameEl) {
    fcfNameEl.textContent = en ? spec.nameEn : spec.nameZh;
  }
  if (fcfBadgeEl) {
    if (ev.isNew) {
      fcfBadgeEl.textContent = 'NEW';
      fcfBadgeEl.classList.remove('hidden');
    } else if (alreadyInTank) {
      fcfBadgeEl.textContent = en ? 'DUP +1' : '重复 +1';
      fcfBadgeEl.classList.remove('hidden');
    } else {
      fcfBadgeEl.classList.add('hidden');
    }
  }
  if (fcfMetaEl) {
    const rName = en ? spec.rarityLabelEn : spec.rarityLabelZh;
    fcfMetaEl.textContent = `${rName} · ${qualityNames[ev.quality]} · ${ev.cm}cm`;
  }
  if (fcfBtnTankEl) {
    fcfBtnTankEl.textContent = en
      ? alreadyInTank
        ? '🐠 +1 Tank'
        : '🐠 Into Tank'
      : alreadyInTank
        ? '🐠 重复进缸'
        : '🐠 噗通进缸';
  }
  if (fcfBtnTreatEl) {
    fcfBtnTreatEl.textContent = en
      ? `🍖 ${flavorIcon}×${yieldInfo.count}`
      : `🍖 换 ${flavorIcon}×${yieldInfo.count}`;
  }
  if (fcfBtnCloseEl) {
    const closeLabel = en ? 'Close notification' : '关闭通知';
    fcfBtnCloseEl.title = closeLabel;
    fcfBtnCloseEl.setAttribute('aria-label', closeLabel);
  }
  if (fcfTimerFillEl) {
    fcfTimerFillEl.style.transform = 'scaleX(1)';
  }

  fishingCatchFusionEl.classList.remove('hidden');
  syncWin7OverlayFn?.(false);
  startCatchFusionCountdown();
}

fishingCatchFusionEl?.addEventListener('mouseenter', () => {
  pendingCatchHovered = true;
});
fishingCatchFusionEl?.addEventListener('mouseleave', () => {
  pendingCatchHovered = false;
  pendingCatchLastTickMs = performance.now();
});
fcfBtnTankEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  flushPendingCatchDefault();
});
fcfBtnTreatEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!pendingCatchEvent) return;
  const ev = pendingCatchEvent;
  closeCatchFusionCard();
  resolveCatchToTreat(ev);
});
fcfBtnCloseEl?.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
});
fcfBtnCloseEl?.addEventListener('mousedown', (e) => {
  e.stopPropagation();
});
fcfBtnCloseEl?.addEventListener('mouseenter', () => {
  if (!fcfBtnCloseEl) return;
  fcfBtnCloseEl.style.background = 'rgba(248, 113, 113, 0.24)';
  fcfBtnCloseEl.style.borderColor = 'rgba(248, 113, 113, 0.5)';
  fcfBtnCloseEl.style.color = '#ffffff';
});
fcfBtnCloseEl?.addEventListener('mouseleave', () => {
  if (!fcfBtnCloseEl) return;
  fcfBtnCloseEl.style.background = 'rgba(255, 255, 255, 0.08)';
  fcfBtnCloseEl.style.borderColor = 'rgba(186, 230, 253, 0.22)';
  fcfBtnCloseEl.style.color = 'rgba(226, 232, 240, 0.88)';
});
fcfBtnCloseEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (pendingCatchEvent) {
    flushPendingCatchDefault();
  } else {
    closeCatchFusionCard();
  }
});
let fishingController: DesktopFishingLike | null = null;
let fishingControllerKind: '3d' | '2d' | null = null;
let fishingControllerEngine: KuroCatEngine3D | KuroCatEngine | null = null;
let fishingLoading3dPromise: Promise<DesktopFishingController | null> | null = null;
let fishingLoading2dPromise: Promise<DesktopFishingController2D | null> | null = null;
let fishingPersistTimer: number | null = null;
let fishingIdleDisposeTimer: number | null = null;
let fishingPostTrimTimer: number | null = null;

// Peer exclusive interactive mode: Teaser Wand (mutually exclusive with Fishing, Treat, Cafe & Piano)
let teaserWandSnapshot: TeaserWandSnapshot = {
  ...createDefaultTeaserWandSnapshot(),
  hideHud: true,
};
let teaserWandController: TeaserWandController | null = null;

function syncTeaserWandSnapshotToBackend(): void {
  if (!isTauriRuntime) return;
  void invoke('sync_teaser_wand_state', { snapshot: teaserWandSnapshot }).catch(() => {});
}

function applyTeaserWandPeripheralsHidden(hidden: boolean): void {
  engine3d?.setDeskPeripheralsHidden(hidden);
  engine?.setDeskPeripheralsHidden(hidden);
}

function stopTeaserWandDesktop(reason: TeaserWandSnapshot['exitReason'] = 'manual'): void {
  const wasActive = teaserWandSnapshot.active || Boolean(teaserWandController?.isActive());
  if (teaserWandController?.isActive()) {
    teaserWandController.stop(reason);
  }
  applyTeaserWandPeripheralsHidden(false);
  teaserWandSnapshot = {
    ...(teaserWandController ? teaserWandController.getSnapshot() : teaserWandSnapshot),
    active: false,
    exitReason: reason,
  };
  if (wasActive) {
    syncTeaserWandSnapshotToBackend();
  }
  syncSkillDockState();
}

async function startTeaserWandDesktop(): Promise<void> {
  if (isMultiplayerVisitBlockingSolo()) {
    desktopVisit?.notifySoloBlockedInVisit?.('逗猫棒');
    void invoke('set_teaser_wand_active', { active: false }).catch(() => {});
    syncTeaserWandSnapshotToBackend();
    syncExclusiveSceneActiveToBackend();
    return;
  }
  if (privacyActive) {
    void invoke('set_teaser_wand_active', { active: false }).catch(() => {});
    return;
  }
  // Strict mutual exclusion with Fishing, Cafe, Piano, Treat & Skill Stage
  if (skillStageBridge.isStageActive()) {
    skillStageBridge.forceRelease('switch_mode');
  }
  if (fishingSnapshot.active || fishingController?.isActive()) {
    stopFishingDesktop();
  }
  if (activeVisitCoopGame || visitCoopLoadingGame) stopVisitCoopDesktop();
  if (cafeModeActive) stopCafeDesktop();
  if (isPianoActiveOrLoading()) stopPianoDesktop();
  closeContextMenu();
  engine3d?.cancelHandover();
  if (tailPickerOpen) closeTailPicker();
  if (treatModeActive) cleanupTreatModeDesktop(true);
  if (
    currentPeekEdge !== 'none' ||
    (engine?.getPeekEdge() ?? 'none') !== 'none' ||
    (engine3d?.getPeekEdge() ?? 'none') !== 'none'
  ) {
    setAllPeekEdge('none');
    scheduleAgentBubbleLayout();
    void invoke('set_peek_edge', { edge: 'none' }).catch(() => {});
  }

  if (!teaserWandController) {
    teaserWandController = new TeaserWandController(isTauriRuntime, {
      onSnapshotChanged: (snap) => {
        teaserWandSnapshot = snap;
        syncTeaserWandSnapshotToBackend();
        syncSkillDockState();
      },
      onAutoExit: () => {
        applyTeaserWandPeripheralsHidden(false);
        syncSkillDockState();
      },
      onWallBonk: () => {
        engine3d?.triggerBoopDemo();
        engine?.triggerBoopDemo();
      },
      onVisualsUpdate: (visuals) => {
        engine3d?.setTeaserWandVisuals(visuals);
        engine?.setTeaserWandVisuals(visuals);
      },
    });
  }

  applyTeaserWandPeripheralsHidden(true);
  await teaserWandController.start();
  if (isMultiplayerVisitBlockingSolo()) {
    stopTeaserWandDesktop('switch_mode');
    return;
  }
  teaserWandSnapshot = teaserWandController.getSnapshot();
  syncTeaserWandSnapshotToBackend();
  syncSkillDockState();
}

function handleTeaserWandMenuCommand(cmd: TeaserWandMenuCommand): void {
  if (!cmd || typeof cmd.action !== 'string') return;
  switch (cmd.action) {
    case 'start':
      void startTeaserWandDesktop();
      break;
    case 'stop':
      stopTeaserWandDesktop('manual');
      break;
    case 'toggle':
      if (teaserWandSnapshot.active || teaserWandController?.isActive()) {
        stopTeaserWandDesktop('manual');
      } else {
        void startTeaserWandDesktop();
      }
      break;
    case 'set-hide-hud':
      break;
  }
}

const IDLE_FISHING_DISPOSE_MS = 8000;
let fishingPendingStart = false;
let fishingPendingTestCatch: FishingCatchId | null = null;
let requestFishingWindowDrag: (() => void) | null = null;

function cloneControllerFishingSnapshot(nextSnap: FishingSnapshot): FishingSnapshot {
  const prevTwinUnlocked = fishingSnapshot.twinCrownUnlocked;
  const prevWearTwin = fishingSnapshot.wearTwinCrown;
  const prevResetGen = fishingSnapshot.resetGen ?? 0;
  const cloned = cloneFishingSnapshot(nextSnap);
  cloned.resetGen = Math.max(cloned.resetGen ?? 0, prevResetGen);
  if (prevTwinUnlocked && !cloned.twinCrownUnlocked) {
    cloned.twinCrownUnlocked = true;
  }
  if (
    prevWearTwin &&
    !cloned.wearTwinCrown &&
    !(cloned.crownUnlocked && cloned.wearCrown) &&
    !(cloned.diamondCrownUnlocked && cloned.wearDiamondCrown)
  ) {
    cloned.wearTwinCrown = cloned.twinCrownUnlocked;
  }
  return cloned;
}

function buildFishingCallbacks(): DesktopFishingCallbacks {
  return {
    onSnapshotChange(nextSnap) {
      fishingSnapshot = cloneControllerFishingSnapshot(nextSnap);
      syncFishingSnapshotToBackend(true);
    },
    onStartTreatFeeding(flavor) {
      stopFishingDesktop();
      if (!isNonCatBreedId(settings.catBreed)) {
        startTreatModeDesktop(flavor);
      }
    },
    onExitRequested() {
      stopFishingDesktop();
    },
    onWearCrownChange(wear) {
      const visible = fishingSnapshot.crownUnlocked && wear;
      fishingSnapshot.wearCrown = visible;
      if (visible) {
        fishingSnapshot.wearDiamondCrown = false;
        fishingSnapshot.wearTwinCrown = false;
      }
      if (visible && knittingPersisted.wearSantaHat) {
        knittingPersisted = { ...knittingPersisted, wearSantaHat: false };
        persistKnittingState(true);
      }
      syncCrownOnRenderEngines();
      engine?.setSantaHatVisible(isSantaHatActive());
      if (!fishingSnapshot.active) {
        if (active3d && engine3d) syncEngine3DState();
        else if (engine) syncEngine2DState();
      }
      syncFishingSnapshotToBackend(true);
    },
    onWearDiamondCrownChange(wear) {
      const visible = fishingSnapshot.diamondCrownUnlocked && wear;
      fishingSnapshot.wearDiamondCrown = visible;
      if (visible) {
        fishingSnapshot.wearCrown = false;
        fishingSnapshot.wearTwinCrown = false;
      }
      if (visible && knittingPersisted.wearSantaHat) {
        knittingPersisted = { ...knittingPersisted, wearSantaHat: false };
        persistKnittingState(true);
      }
      syncCrownOnRenderEngines();
      engine?.setSantaHatVisible(isSantaHatActive());
      if (!fishingSnapshot.active) {
        if (active3d && engine3d) syncEngine3DState();
        else if (engine) syncEngine2DState();
      }
      syncFishingSnapshotToBackend(true);
    },
    onDragWindowRequested() {
      requestFishingWindowDrag?.();
    },
    onLiveFishCaught(ev) {
      handleLiveFishCaught(ev);
    },
    onToggleAquariumRequested() {
      void setAquariumEnabled(!aquariumState.enabled);
    },
    getAquariumPillState() {
      return getAquariumPillSnapshot();
    },
    hasCustomHeadAccessory() {
      if (!isPlazaAccessorySlotSupportedForBreed(settings.catBreed, 'headTop')) return false;
      return hasPlazaHeadTop(getEffectiveWardrobeLoadout());
    },
    isSoundMuted() {
      return Boolean(settings.soundMuted);
    },
    getSoundVolume() {
      const v = settings.soundVolume;
      if (typeof v !== 'number' || !Number.isFinite(v)) return 1;
      return v > 1 ? Math.max(0, Math.min(1, v / 100)) : Math.max(0, Math.min(1, v));
    },
  };
}

function cancelPendingFishingDispose(): void {
  if (fishingIdleDisposeTimer !== null) {
    window.clearTimeout(fishingIdleDisposeTimer);
    fishingIdleDisposeTimer = null;
  }
  if (fishingPostTrimTimer !== null) {
    window.clearTimeout(fishingPostTrimTimer);
    fishingPostTrimTimer = null;
  }
}

function scheduleFishingIdleDispose(): void {
  cancelPendingFishingDispose();
  if (!fishingController || fishingSnapshot.active) return;
  fishingIdleDisposeTimer = window.setTimeout(() => {
    fishingIdleDisposeTimer = null;
    if (!fishingSnapshot.active && fishingController) {
      disposeFishingController();
      void invoke('trim_idle_memory', { force: true }).catch(() => {});
      // Follow-up OS working-set trim once V8 GC settles freed WebGL/2D fishing buffers
      fishingPostTrimTimer = window.setTimeout(() => {
        fishingPostTrimTimer = null;
        if (!fishingSnapshot.active && !fishingController) {
          void invoke('trim_idle_memory', { force: true }).catch(() => {});
        }
      }, 1800);
    }
  }, IDLE_FISHING_DISPOSE_MS);
}

function syncFishingSnapshotToBackend(immediate = false): void {
  if (isTauriRuntime && !progressHydrated) return;
  const flush = () => {
    if (isTauriRuntime) {
      const payload = cloneFishingSnapshot(fishingSnapshot);
      void invoke('sync_fishing_state', { snapshot: payload }).catch(() => {});
    }
    saveFishingSnapshot(fishingSnapshot);
  };
  if (immediate) {
    if (fishingPersistTimer !== null) {
      window.clearTimeout(fishingPersistTimer);
      fishingPersistTimer = null;
    }
    flush();
  } else if (fishingPersistTimer === null) {
    // Coalesce high-frequency typing-count ticks (#295): avoid writing fishing.json /
    // WebView2 Local Storage every 300ms while typing; cast earns & exit still flush immediately.
    fishingPersistTimer = window.setTimeout(() => {
      fishingPersistTimer = null;
      flush();
    }, 8_000);
  }
}

function onDesktopTreatFinished(flavor?: string): void {
  consumeFishingTreatOnSnapshot(fishingSnapshot, flavor ?? treatActiveFlavor);
  fishingSnapshot.luckyCastsLeft = 3;
  fishingController?.applySnapshotFromStore(fishingSnapshot);
  fishingController?.onTreatFeedingFinished(true);
  syncFishingSnapshotToBackend(true);
}

function disposeFishingController(): void {
  flushPendingCatchDefault();
  cancelPendingFishingDispose();
  cancelPendingAquariumOpen();
  exclusiveModeLaunchSeq += 1;
  const prevKind = fishingControllerKind;
  if (fishingController) {
    try {
      fishingController.dispose();
    } catch {
      // ignore dispose errors
    }
    fishingController = null;
    fishingControllerKind = null;
    fishingControllerEngine = null;
  }
  if (prevKind === '3d' || prevKind === null) {
    if (!cafeModeActive && !pianoModeActive) {
      engine3d?.setExternalRenderHook(null);
      if (prevKind === '3d') {
        engine3d?.onExternalResourcesDisposed();
      }
    }
    canvas3d.classList.remove('fishing-mode');
  }
  if (prevKind === '2d' || prevKind === null) {
    if (!cafeModeActive && !pianoModeActive) {
      engine?.setFishing2DHook(null);
    }
    canvas.classList.remove('fishing-mode');
  }
  fishingPendingStart = false;
  fishingPendingTestCatch = null;
  if (fishingSnapshot.active) {
    fishingSnapshot.active = false;
    syncFishingSnapshotToBackend(true);
  }
  syncExclusiveSceneActiveToBackend();
  agentCompanion.syncExternalActivityState();
  syncSkillDockState();
}

function stopFishingDesktop(): void {
  flushPendingCatchDefault();
  cancelPendingAquariumOpen();
  exclusiveModeLaunchSeq += 1;
  fishingPendingStart = false;
  fishingPendingTestCatch = null;
  if (fishingController?.isActive()) {
    fishingController.stop();
  }
  if (!cafeModeActive && !pianoModeActive) {
    engine3d?.setExternalRenderHook(null);
    engine?.setFishing2DHook(null);
  }
  canvas3d.classList.remove('fishing-mode');
  canvas.classList.remove('fishing-mode');
  if (fishingSnapshot.active) {
    fishingSnapshot.active = false;
  }
  if (interactiveSceneHost.getActiveId() === 'fishing') {
    interactiveSceneHost.deactivate('fishing');
  }
  syncExclusiveSceneActiveToBackend();
  void syncAquariumWindowForFishingState();
  syncFishingSnapshotToBackend(true);
  agentCompanion.syncExternalActivityState();
  syncSantaHatBubbleUI();
  scheduleFishingIdleDispose();
}

async function ensureFishingController3D(): Promise<DesktopFishingController | null> {
  if (!engine3d || !fishingHudCanvasEl || !fishingTopBarEl || !fishingCrownChoiceEl) {
    return null;
  }
  if (fishingController && fishingControllerKind === '3d' && fishingControllerEngine === engine3d) {
    return fishingController as DesktopFishingController;
  }
  if (fishingController) {
    disposeFishingController();
  }
  if (!fishingLoading3dPromise) {
    const targetEngine = engine3d;
    fishingLoading3dPromise = import('./fishingDesktop')
      .then(({ DesktopFishingController }) => {
        if (!engine3d || engine3d !== targetEngine || engine3d.isContextLost()) {
          return null;
        }
        const ctrl = new DesktopFishingController(
          engine3d,
          fishingHudCanvasEl,
          fishingTopBarEl,
          fishingCrownChoiceEl,
          cloneFishingSnapshot(fishingSnapshot),
          buildFishingCallbacks(),
        );
        fishingController = ctrl;
        fishingControllerKind = '3d';
        fishingControllerEngine = engine3d;
        return ctrl;
      })
      .catch((err) => {
        console.error('[KuroCat-Fishing] failed to load 3D fishing module:', err);
        return null;
      })
      .finally(() => {
        fishingLoading3dPromise = null;
      });
  }
  return await fishingLoading3dPromise;
}

async function ensureFishingController2D(): Promise<DesktopFishingController2D | null> {
  if (!engine || !fishingHudCanvasEl || !fishingTopBarEl || !fishingCrownChoiceEl) {
    return null;
  }
  if (fishingController && fishingControllerKind === '2d' && fishingControllerEngine === engine) {
    return fishingController as DesktopFishingController2D;
  }
  if (fishingController) {
    disposeFishingController();
  }
  if (!fishingLoading2dPromise) {
    const targetEngine = engine;
    fishingLoading2dPromise = import('./fishingDesktop2d')
      .then(({ DesktopFishingController2D }) => {
        if (!engine || engine !== targetEngine) {
          return null;
        }
        const ctrl = new DesktopFishingController2D(
          engine,
          fishingHudCanvasEl,
          fishingTopBarEl,
          fishingCrownChoiceEl,
          cloneFishingSnapshot(fishingSnapshot),
          buildFishingCallbacks(),
        );
        fishingController = ctrl;
        fishingControllerKind = '2d';
        fishingControllerEngine = engine;
        return ctrl;
      })
      .catch((err) => {
        console.error('[KuroCat-Fishing] failed to load 2D fishing module:', err);
        return null;
      })
      .finally(() => {
        fishingLoading2dPromise = null;
      });
  }
  return await fishingLoading2dPromise;
}

function restoreDeskVisibleIfIdle(): void {
  if (fishingSnapshot.active || pianoModeActive || cafeModeActive || !engine3d) return;
  const intern = engine3d as unknown as {
    desk?: { deskGroup?: { visible: boolean; position: { y: number } } };
    wakeRendering?: () => void;
  };
  if (intern.desk?.deskGroup) {
    intern.desk.deskGroup.visible = true;
    intern.desk.deskGroup.position.y = 0;
  }
  intern.wakeRendering?.();
}

async function startFishingDesktop(testCatchId?: FishingCatchId): Promise<void> {
  if (isMultiplayerVisitBlockingSolo()) {
    fishingPendingStart = false;
    fishingPendingTestCatch = null;
    desktopVisit?.notifySoloBlockedInVisit?.('摸鱼钓鱼');
    syncExclusiveSceneActiveToBackend();
    return;
  }
  cancelPendingFishingDispose();
  cancelPendingAquariumOpen();
  if (privacyActive) {
    syncExclusiveSceneActiveToBackend();
    return;
  }
  if (teaserWandSnapshot.active || teaserWandController?.isActive()) {
    stopTeaserWandDesktop('switch_mode');
  }
  closeContextMenu();
  engine3d?.cancelHandover();
  if (tailPickerOpen) closeTailPicker();
  if (treatModeActive) cleanupTreatModeDesktop(true);
  if (activeVisitCoopGame || visitCoopLoadingGame) stopVisitCoopDesktop();
  if (cafeModeActive) stopCafeDesktop();
  const handedOffFromPiano = pianoModeActive;
  if (isPianoActiveOrLoading()) stopPianoDesktop({ handoffToExclusive: handedOffFromPiano });
  const launchSeq = ++exclusiveModeLaunchSeq;
  if (
    currentPeekEdge !== 'none' ||
    (engine?.getPeekEdge() ?? 'none') !== 'none' ||
    (engine3d?.getPeekEdge() ?? 'none') !== 'none'
  ) {
    setAllPeekEdge('none');
    scheduleAgentBubbleLayout();
    void invoke('set_peek_edge', { edge: 'none' }).catch(() => {});
  }

  const use3d = wants3DNow();
  if (use3d) {
    if (!engine3d || !active3d) {
      fishingPendingStart = true;
      fishingPendingTestCatch = testCatchId ?? null;
      activateRenderEngine();
      return;
    }
    const ctrl = await ensureFishingController3D();
    if (ctrl && !engine3d.isContextLost()) {
      await ctrl.warmupGpu();
    }
    if (
      launchSeq !== exclusiveModeLaunchSeq ||
      privacyActive ||
      isMultiplayerVisitBlockingSolo() ||
      cafeModeActive ||
      pianoModeActive ||
      treatModeActive ||
      tailPickerOpen ||
      !ctrl ||
      !engine3d ||
      !active3d
    ) {
      if (handedOffFromPiano) restoreDeskVisibleIfIdle();
      syncExclusiveSceneActiveToBackend();
      return;
    }
    ctrl.applySnapshotFromStore(fishingSnapshot);
    syncCrownOnRenderEngines();
    engine3d.setExternalRenderHook((dt) => {
      ctrl.stepFrame(dt);
    });
    canvas3d.classList.add('fishing-mode');
    ctrl.start();
    if (testCatchId) {
      ctrl.triggerBite(testCatchId);
    } else if (import.meta.env.DEV && !isTauriRuntime) {
      const q = new URLSearchParams(window.location.search);
      const qPhase = q.get('fishingPhase');
      const qCatch = q.get('catch') as FishingCatchId | null;
      if (qPhase === 'reeling' || qPhase === 'caught') {
        const catchId: FishingCatchId =
          qCatch && ALL_FISHING_CATCH_IDS.includes(qCatch) ? qCatch : 'salmon';
        ctrl.debugForcePhase(qPhase, catchId);
      }
    }
    fishingSnapshot = cloneControllerFishingSnapshot(ctrl.getSnapshot());
    fishingSnapshot.active = true;
    triggerDesktopHudIntroReveal();
    agentCompanion.syncExternalActivityState();
    syncSantaHatBubbleUI();
    syncExclusiveSceneActiveToBackend();
    syncFishingSnapshotToBackend(true);
    scheduleAquariumOpenAfterPaint();
    return;
  }

  // Native pure-2D Fishing path (works for 2D Cats, DaFeiYu, Win7, and WebGL-fallback machines!)
  if (active3d || !engine) {
    activateRenderEngine();
    const loaded = await ensureEngine2D();
    if (
      launchSeq !== exclusiveModeLaunchSeq ||
      privacyActive ||
      isMultiplayerVisitBlockingSolo() ||
      cafeModeActive ||
      pianoModeActive ||
      treatModeActive ||
      tailPickerOpen ||
      !loaded ||
      wants3DNow()
    ) {
      syncExclusiveSceneActiveToBackend();
      return;
    }
    canvas3d.classList.add('hidden');
    canvas.classList.remove('hidden');
    syncEngine2DState();
    loaded.start();
  }
  const ctrl2d = await ensureFishingController2D();
  if (
    launchSeq !== exclusiveModeLaunchSeq ||
    privacyActive ||
    isMultiplayerVisitBlockingSolo() ||
    cafeModeActive ||
    pianoModeActive ||
    treatModeActive ||
    tailPickerOpen ||
    !ctrl2d ||
    !engine ||
    active3d
  ) {
    syncExclusiveSceneActiveToBackend();
    return;
  }
  ctrl2d.applySnapshotFromStore(fishingSnapshot);
  syncCrownOnRenderEngines();
  canvas.classList.add('fishing-mode');
  ctrl2d.start();
  if (testCatchId) {
    ctrl2d.triggerBite(testCatchId);
  }
  fishingSnapshot = cloneControllerFishingSnapshot(ctrl2d.getSnapshot());
  fishingSnapshot.active = true;
  triggerDesktopHudIntroReveal();
  agentCompanion.syncExternalActivityState();
  syncSantaHatBubbleUI();
  syncExclusiveSceneActiveToBackend();
  syncFishingSnapshotToBackend(true);
  scheduleAquariumOpenAfterPaint();
}

function handleFishingMenuCommand(cmd: FishingMenuCommand): void {
  if (!cmd || typeof cmd.action !== 'string') return;
  switch (cmd.action) {
    case 'start':
      void startFishingDesktop();
      break;
    case 'stop':
      stopFishingDesktop();
      break;
    case 'set-rule-mode': {
      const nextMode: FishingRuleMode = normalizeFishingRuleMode(cmd.mode);
      fishingSnapshot.ruleMode = nextMode;
      fishingSnapshot.typingCountEnabled = nextMode === 'focus';
      fishingController?.setRuleMode(nextMode);
      syncFishingSnapshotToBackend(true);
      break;
    }
    case 'set-reel-mode':
      fishingSnapshot.reelMode = 'bar';
      fishingController?.setReelMode('bar');
      syncFishingSnapshotToBackend(true);
      break;
    case 'set-play-mode':
      if (cmd.mode === 'companion' || cmd.mode === 'manual') {
        fishingSnapshot.playMode = cmd.mode;
        fishingController?.setPlayMode(cmd.mode);
        syncFishingSnapshotToBackend(true);
      }
      break;
    case 'set-scene':
      fishingSnapshot.sceneId = 'boat';
      fishingController?.setSceneId('boat');
      syncFishingSnapshotToBackend(true);
      break;
    case 'set-typing-count': {
      const nextMode: FishingRuleMode = cmd.enabled ? 'focus' : 'casual';
      fishingSnapshot.ruleMode = nextMode;
      fishingSnapshot.typingCountEnabled = nextMode === 'focus';
      fishingController?.setRuleMode(nextMode);
      syncFishingSnapshotToBackend(true);
      break;
    }
    case 'exchange-treat': {
      const flv: FishingTreatFlavor = normalizeFishingTreatFlavor(cmd.flavor);
      if (fishingController) {
        fishingController.exchangeTreat(flv);
        fishingSnapshot = cloneControllerFishingSnapshot(fishingController.getSnapshot());
        syncFishingSnapshotToBackend(true);
      } else if (fishingSnapshot.ingredients[flv] >= 1) {
        fishingSnapshot.ingredients[flv] -= 1;
        fishingSnapshot.treatBag[flv] += 1;
        syncFishingSnapshotToBackend(true);
      }
      break;
    }
    case 'feed-treat': {
      // Strictly forbid non-cat characters (e.g. Naiwa, DaFeiYu) from eating or consuming cat treats!
      const flv: FishingTreatFlavor = normalizeFishingTreatFlavor(cmd.flavor);
      if (
        privacyActive ||
        isNonCatBreedId(settings.catBreed) ||
        !hasFishingTreatStock(fishingSnapshot, flv)
      ) {
        syncFishingSnapshotToBackend(true);
        return;
      }
      // Do NOT deduct stock upfront (#239): consume 1 treat only in `onDesktopTreatFinished()`
      // once the cat actually finishes eating!
      if (fishingSnapshot.active) {
        stopFishingDesktop();
      }
      startTreatModeDesktop(flv);
      break;
    }
    case 'toggle-crown': {
      if (!fishingSnapshot.crownUnlocked) return;
      const nextWear = typeof cmd.wear === 'boolean' ? cmd.wear : !fishingSnapshot.wearCrown;
      fishingSnapshot.wearCrown = nextWear;
      if (nextWear) {
        fishingSnapshot.wearDiamondCrown = false;
        fishingSnapshot.wearTwinCrown = false;
      }
      if (nextWear && knittingPersisted.wearSantaHat) {
        knittingPersisted = { ...knittingPersisted, wearSantaHat: false };
        persistKnittingState(true);
      }
      syncCrownOnRenderEngines();
      engine?.setSantaHatVisible(isSantaHatActive());
      if (fishingController) {
        fishingController.setWearCrown(nextWear);
      } else {
        if (active3d && engine3d) syncEngine3DState();
        else if (engine) syncEngine2DState();
        syncFishingSnapshotToBackend(true);
      }
      break;
    }
    case 'toggle-diamond-crown': {
      if (!fishingSnapshot.diamondCrownUnlocked) return;
      const nextWear =
        typeof cmd.wear === 'boolean' ? cmd.wear : !fishingSnapshot.wearDiamondCrown;
      fishingSnapshot.wearDiamondCrown = nextWear;
      if (nextWear) {
        fishingSnapshot.wearCrown = false;
        fishingSnapshot.wearTwinCrown = false;
      }
      if (nextWear && knittingPersisted.wearSantaHat) {
        knittingPersisted = { ...knittingPersisted, wearSantaHat: false };
        persistKnittingState(true);
      }
      syncCrownOnRenderEngines();
      engine?.setSantaHatVisible(isSantaHatActive());
      if (fishingController?.setWearDiamondCrown) {
        fishingController.setWearDiamondCrown(nextWear);
      } else {
        if (active3d && engine3d) syncEngine3DState();
        else if (engine) syncEngine2DState();
        syncFishingSnapshotToBackend(true);
      }
      break;
    }
    case 'toggle-twin-crown': {
      if (!fishingSnapshot.twinCrownUnlocked) return;
      const nextWear =
        typeof cmd.wear === 'boolean' ? cmd.wear : !fishingSnapshot.wearTwinCrown;
      fishingSnapshot.wearTwinCrown = nextWear;
      if (nextWear) {
        fishingSnapshot.wearCrown = false;
        fishingSnapshot.wearDiamondCrown = false;
      }
      if (nextWear && knittingPersisted.wearSantaHat) {
        knittingPersisted = { ...knittingPersisted, wearSantaHat: false };
        persistKnittingState(true);
        engine3d?.setSantaHatVisible(false, false);
      }
      syncCrownOnRenderEngines();
      engine?.setSantaHatVisible(isSantaHatActive());
      fishingController?.applySnapshotFromStore(fishingSnapshot);
      if (!fishingSnapshot.active) {
        if (active3d && engine3d) syncEngine3DState();
        else if (engine) syncEngine2DState();
      }
      syncFishingSnapshotToBackend(true);
      break;
    }
    case 'toggle-gold-rod': {
      if (!fishingSnapshot.goldRodUnlocked) return;
      const nextUse = typeof cmd.use === 'boolean' ? cmd.use : !fishingSnapshot.useGoldRod;
      fishingSnapshot.useGoldRod = nextUse;
      if (nextUse) fishingSnapshot.useDiamondRod = false;
      fishingController?.setUseGoldRod(nextUse);
      syncFishingSnapshotToBackend(true);
      break;
    }
    case 'toggle-diamond-rod': {
      if (!fishingSnapshot.diamondRodUnlocked) return;
      const nextUse = typeof cmd.use === 'boolean' ? cmd.use : !fishingSnapshot.useDiamondRod;
      fishingSnapshot.useDiamondRod = nextUse;
      if (nextUse) fishingSnapshot.useGoldRod = false;
      fishingController?.setUseDiamondRod?.(nextUse);
      syncFishingSnapshotToBackend(true);
      break;
    }
    case 'toggle-aquarium': {
      const nextEnabled = typeof cmd.enabled === 'boolean' ? cmd.enabled : !aquariumState.enabled;
      void setAquariumEnabled(nextEnabled);
      break;
    }
    case 'summon-test':
      void startFishingDesktop(cmd.catchId);
      break;
    case 'cafe-start':
      void startCafeDesktop();
      break;
    case 'cafe-stop':
      stopCafeDesktop();
      break;
    case 'cafe-toggle':
      if (cafeModeActive) stopCafeDesktop();
      else void startCafeDesktop();
      break;
    case 'piano-start':
      void startPianoDesktop();
      break;
    case 'piano-stop':
      stopPianoDesktop();
      break;
    case 'piano-toggle':
      if (isPianoActiveOrLoading()) stopPianoDesktop();
      else void startPianoDesktop();
      break;
  }
}

// ---- Desktop 3D Cat Café Mode (Fishing-Style Seamless 3D Diorama) ----
const cafeHudCanvasEl = document.getElementById('cafe-hud-canvas') as HTMLCanvasElement | null;
const cafeTopBarEl = document.getElementById('cafe-top-bar') as HTMLElement | null;
const CAFE_ACTIVE_STORAGE_KEY = 'kurocat_cafe_active_v1';
try {
  localStorage.setItem(CAFE_ACTIVE_STORAGE_KEY, '0');
} catch {
  // ignore storage errors
}

let cafeModeActive = false;
let cafeController: DesktopCafeController | null = null;
let cafeControllerEngine: KuroCatEngine3D | null = null;
let cafeLoadingPromise: Promise<DesktopCafeController | null> | null = null;
let cafePendingStart = false;

function broadcastCafeState(): void {
  try {
    localStorage.setItem(CAFE_ACTIVE_STORAGE_KEY, cafeModeActive ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  const todayCups = cafeController?.getSnapshot().todayCups ?? 0;
  if (todayCups > 0) {
    skillDock.notifyCafeCups(todayCups);
  }
  if (isTauriRuntime) {
    void emit('kuro-cafe-state', { active: cafeModeActive, todayCups }).catch(() => {});
  }
}

function disposeCafeController(): void {
  const wasActive = cafeModeActive;
  exclusiveModeLaunchSeq += 1;
  if (cafeController) {
    try {
      cafeController.dispose();
    } catch {
      // ignore dispose errors
    }
    cafeController = null;
    cafeControllerEngine = null;
  }
  cafeModeActive = false;
  cafePendingStart = false;
  if (!fishingSnapshot.active && !pianoModeActive) {
    engine3d?.setExternalRenderHook(null);
  }
  syncExclusiveSceneActiveToBackend();
  if (wasActive) {
    broadcastCafeState();
    agentCompanion.syncExternalActivityState();
    syncSkillDockState();
  }
}

function stopCafeDesktop(): void {
  const wasActive = cafeModeActive || Boolean(cafeController?.isActive());
  exclusiveModeLaunchSeq += 1;
  cafePendingStart = false;
  if (cafeController?.isActive()) {
    cafeController.stop();
  }
  cafeModeActive = false;
  if (interactiveSceneHost.getActiveId() === 'cafe') {
    interactiveSceneHost.deactivate('cafe');
  }
  if (!fishingSnapshot.active && !pianoModeActive) {
    engine3d?.setExternalRenderHook(null);
  }
  syncExclusiveSceneActiveToBackend();
  broadcastCafeState();
  agentCompanion.syncExternalActivityState();
  syncSantaHatBubbleUI();
  requestAnimationFrame(() => syncWin7OverlayFn?.(false));
  if (wasActive && settings.renderMode === '2d' && active3d) {
    activateRenderEngine();
  }
}

async function ensureCafeController(): Promise<DesktopCafeController | null> {
  if (!engine3d || !cafeHudCanvasEl || !cafeTopBarEl) return null;
  if (cafeController && cafeControllerEngine === engine3d) {
    return cafeController;
  }
  if (cafeController) {
    disposeCafeController();
  }
  if (!cafeLoadingPromise) {
    const targetEngine = engine3d;
    cafeLoadingPromise = import('./catCafeDesktop')
      .then(({ DesktopCafeController }) => {
        if (!engine3d || engine3d !== targetEngine || engine3d.isContextLost()) {
          return null;
        }
        const ctrl = new DesktopCafeController(engine3d, cafeHudCanvasEl, cafeTopBarEl, {
          onExitRequested: () => stopCafeDesktop(),
          onDragWindowRequested: () => requestFishingWindowDrag?.(),
          isSoundMuted: () => Boolean(settings.soundMuted),
          getSoundVolume: () => normalizeVolume(settings.soundVolume),
          isPrivacyActive: () => privacyActive,
          onSnapshotChange: () => {
            if (cafeModeActive) broadcastCafeState();
          },
        });
        cafeController = ctrl;
        cafeControllerEngine = engine3d;
        return ctrl;
      })
      .catch((err) => {
        console.error('[KuroCat-Cafe] failed to load desktop cafe module:', err);
        return null;
      })
      .finally(() => {
        cafeLoadingPromise = null;
      });
  }
  return await cafeLoadingPromise;
}

function isCafeUnsupportedBreedNow(): boolean {
  return settings.catBreed === 'dafeiyu' || isActiveOpenCharacter(settings.catBreed);
}

async function startCafeDesktop(): Promise<void> {
  if (isMultiplayerVisitBlockingSolo()) {
    cafePendingStart = false;
    desktopVisit?.notifySoloBlockedInVisit?.('猫咪咖啡厅');
    syncExclusiveSceneActiveToBackend();
    return;
  }
  if (
    privacyActive ||
    isCafeUnsupportedBreedNow() ||
    webgl3dUnavailable
  ) {
    syncExclusiveSceneActiveToBackend();
    return;
  }
  closeContextMenu();
  engine3d?.cancelHandover();
  if (tailPickerOpen) closeTailPicker();
  if (treatModeActive) cleanupTreatModeDesktop(true);
  if (activeVisitCoopGame || visitCoopLoadingGame) stopVisitCoopDesktop();
  if (fishingSnapshot.active) stopFishingDesktop();
  const handedOffFromPiano = pianoModeActive;
  if (isPianoActiveOrLoading()) stopPianoDesktop({ handoffToExclusive: handedOffFromPiano });
  if (teaserWandSnapshot.active || teaserWandController?.isActive()) {
    stopTeaserWandDesktop('switch_mode');
  }
  const launchSeq = ++exclusiveModeLaunchSeq;
  if (
    currentPeekEdge !== 'none' ||
    (engine?.getPeekEdge() ?? 'none') !== 'none' ||
    (engine3d?.getPeekEdge() ?? 'none') !== 'none'
  ) {
    setAllPeekEdge('none');
    scheduleAgentBubbleLayout();
    void invoke('set_peek_edge', { edge: 'none' }).catch(() => {});
  }

  if (!engine3d || !active3d) {
    cafePendingStart = true;
    activateRenderEngine();
    return;
  }

  const ctrl = await ensureCafeController();
  if (
    launchSeq !== exclusiveModeLaunchSeq ||
    privacyActive ||
    isMultiplayerVisitBlockingSolo() ||
    isCafeUnsupportedBreedNow() ||
    fishingSnapshot.active ||
    pianoModeActive ||
    treatModeActive ||
    tailPickerOpen ||
    !ctrl ||
    !engine3d ||
    !active3d
  ) {
    cafePendingStart = false;
    if (handedOffFromPiano) restoreDeskVisibleIfIdle();
    syncExclusiveSceneActiveToBackend();
    return;
  }

  cafePendingStart = false;
  cafeModeActive = true;
  if (isTauriRuntime) {
    void getCurrentWindow().show().catch(() => {});
  }
  syncExclusiveSceneActiveToBackend();
  ctrl.start();
  triggerDesktopHudIntroReveal();
  broadcastCafeState();
  agentCompanion.syncExternalActivityState();
  syncSantaHatBubbleUI();
  requestAnimationFrame(() => syncWin7OverlayFn?.(false));
}

// ---- Desktop 3D Concert Grand Piano Skill (`cat-piano` / `KCS-CAT-PIANO`) ----
const pianoRhythmCanvasEl = document.getElementById('piano-rhythm-canvas') as HTMLCanvasElement | null;
const pianoTopBarEl = document.getElementById('piano-top-bar') as HTMLElement | null;
const PIANO_ACTIVE_STORAGE_KEY = 'kurocat_piano_active_v1';
try {
  localStorage.setItem(PIANO_ACTIVE_STORAGE_KEY, '0');
} catch {
  // ignore storage errors
}

let pianoModeActive = false;
let pianoController: DesktopPianoController | null = null;
let pianoControllerKind: '3d' | '2d' | null = null;
let pianoControllerEngine: KuroCatEngine3D | KuroCatEngine | null = null;
let pianoLoading3dPromise: Promise<DesktopPianoController | null> | null = null;
let pianoLoading2dPromise: Promise<DesktopPianoController | null> | null = null;
let pianoPendingStart = false;
let pianoPendingPieceKey: string | undefined = undefined;
let latestMcpPianoScores: StoredMcpPianoScore[] = [];
let lastHandledMcpPianoNonce = 0;
let appliedPianoTopBarPushY = 0;
let appliedPianoRhythmLiftY = 0;

function setPianoTopBarPushY(px: number): void {
  const next = Math.max(0, Math.round(px));
  if (next === appliedPianoTopBarPushY) return;
  appliedPianoTopBarPushY = next;
  if (next > 0) {
    document.documentElement.style.setProperty('--piano-topbar-push-y', `${next}px`);
  } else {
    document.documentElement.style.removeProperty('--piano-topbar-push-y');
  }
  pianoController?.syncLayoutMetrics();
}

function setPianoRhythmLiftY(px: number): void {
  const next = Math.max(0, Math.round(px));
  if (next === appliedPianoRhythmLiftY) return;
  appliedPianoRhythmLiftY = next;
  if (next > 0) {
    document.documentElement.style.setProperty('--piano-rhythm-lift-y', `${next}px`);
  } else {
    document.documentElement.style.removeProperty('--piano-rhythm-lift-y');
  }
  pianoController?.syncLayoutMetrics();
}

interface BackendPianoScoreStore {
  scores?: StoredMcpPianoScore[];
  playRequestId?: string | null;
  playRequestNonce?: number;
}

function handleBackendPianoScoreStore(store: BackendPianoScoreStore | null | undefined, allowAutoPlay: boolean): void {
  if (!store || typeof store !== 'object') return;
  const list = Array.isArray(store.scores) ? store.scores : [];
  latestMcpPianoScores = list;
  pianoController?.applyStoredMcpScores(list);

  const nonce = typeof store.playRequestNonce === 'number' && Number.isFinite(store.playRequestNonce)
    ? store.playRequestNonce
    : 0;
  if (!allowAutoPlay) {
    lastHandledMcpPianoNonce = Math.max(lastHandledMcpPianoNonce, nonce);
    return;
  }
  if (nonce > lastHandledMcpPianoNonce) {
    lastHandledMcpPianoNonce = nonce;
    const targetId = typeof store.playRequestId === 'string' && store.playRequestId.trim()
      ? store.playRequestId.trim()
      : undefined;
    if (targetId) {
      if (pianoModeActive && pianoController) {
        pianoController.playPieceKey(targetId);
      } else {
        void startPianoDesktop(targetId);
      }
    }
  }
}

function isPianoUnsupportedBreedNow(): boolean {
  const targetId = settings.catBreed || 'black';
  const entry = wardrobeState.importedSkins.find((s) => s.id === targetId);
  if (!entry) return false;
  const has3D = Boolean(
    entry.hasProcedural3D ||
      entry.hasGlb3D ||
      entry.characterKind === 'procedural_3d' ||
      entry.characterKind === 'glb_3d',
  );
  const hasSprite2D = Boolean(entry.hasSprite2D || entry.characterKind === 'sprite_2d');
  if (has3D) {
    return Boolean(webgl3dUnavailable);
  }
  return hasSprite2D;
}

/** Piano mode wears formal bowtie/cravat by default -> temporarily take off collar & neck accessories so they never clip! */
function isPianoNeckSuppressedNow(): boolean {
  if (!pianoModeActive) return false;
  const attire = pianoController?.getSnapshot().attire ?? 'white-tie';
  return attire !== 'none';
}

let lastPianoNeckSuppressed = false;
function syncPianoNeckAccessories(force = false): void {
  const next = isPianoNeckSuppressedNow();
  if (!force && next === lastPianoNeckSuppressed) return;
  lastPianoNeckSuppressed = next;
  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  const isNonCat = isNonCatBreedId(activeCat?.id);
  const collar: CollarColorId =
    settings.collarColor === 'red' ||
    settings.collarColor === 'blue' ||
    settings.collarColor === 'pink' ||
    settings.collarColor === 'green'
      ? settings.collarColor
      : 'none';
  if (engine3d) {
    const plaza3d = isNonCat ? null : getActivePlaza3DCharacter();
    const isNonCat3d = isNonCat || Boolean(plaza3d) || isActiveOpenCharacter(activeCat?.id);
    const effectiveAcc = filterWardrobeLoadoutForBreed(activeCat?.id, getRenderWardrobeLoadout());
    const hasPlazaNeck = Boolean(
      effectiveAcc.neck ||
        effectiveAcc.customSlotAccessories?.neck?.dataUrl ||
        effectiveAcc.customSlotMeta?.neck ||
        effectiveAcc.communitySlotAccessories?.neck?.spec ||
        effectiveAcc.communitySlotMeta?.neck,
    );
    if (wardrobeAcc3d) {
      wardrobeAcc3d.apply({
        ...effectiveAcc,
        headset: isNonCat3d ? false : shouldWearHeadphonesNow(),
      });
    }
    const suppressCollar = isNonCat3d || hasPlazaNeck || next;
    engine3d.setCollar(suppressCollar ? 'none' : collar);
    engine3d.setNameTag(
      isNonCat3d || next
        ? { enabled: false, name: '' }
        : buildNameTagConfigForCat({
            catId: activeCat?.id ?? settings.catBreed,
            customCatName: activeCat?.name,
            builtin: activeCat?.builtin !== false,
            collarColor: collar,
            catNameTags: settings.catNameTags,
            hasPlazaNeck,
          }),
    );
  }
  if (engine) {
    const nextCatId = activeCat?.id || 'black';
    const plazaSprite2d = isNonCatBreedId(nextCatId) ? null : getActivePlazaSprite2D();
    const isOpen2d = Boolean(plazaSprite2d) || isActiveOpenCharacter(nextCatId);
    const effectiveAcc2d = getRenderWardrobeLoadout();
    const hasPlazaNeck2d = Boolean(
      effectiveAcc2d.neck ||
        effectiveAcc2d.customSlotAccessories?.neck?.dataUrl ||
        effectiveAcc2d.customSlotMeta?.neck ||
        effectiveAcc2d.communitySlotAccessories?.neck?.spec ||
        effectiveAcc2d.communitySlotMeta?.neck,
    );
    engine.setNameTag(
      isOpen2d || next
        ? { enabled: false, name: '' }
        : buildNameTagConfigForCat({
            catId: activeCat?.id ?? settings.catBreed,
            customCatName: activeCat?.name,
            builtin: activeCat?.builtin !== false,
            collarColor: collar,
            catNameTags: settings.catNameTags,
            hasPlazaNeck: hasPlazaNeck2d,
          }),
    );
  }
}

function broadcastPianoState(): void {
  try {
    localStorage.setItem(PIANO_ACTIVE_STORAGE_KEY, pianoModeActive ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  const pieceTitle = pianoController?.getSnapshot().pieceTitle ?? '';
  if (isTauriRuntime) {
    void emit('kuro-piano-state', { active: pianoModeActive, pieceTitle }).catch(() => {});
  }
}

const PIANO_DOM_CODE_TO_VK: Record<string, number> = {
  Escape: 27,
  Space: 32,
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
  Semicolon: 186,
  Equal: 187,
  Comma: 188,
  Minus: 189,
  Period: 190,
  Slash: 191,
  BracketLeft: 219,
  BracketRight: 221,
  Quote: 222,
};

const PIANO_VK_TO_DOM_CODE: Record<number, string> = {
  27: 'Escape',
  32: 'Space',
  37: 'ArrowLeft',
  38: 'ArrowUp',
  39: 'ArrowRight',
  40: 'ArrowDown',
  186: 'Semicolon',
  187: 'Equal',
  188: 'Comma',
  189: 'Minus',
  190: 'Period',
  191: 'Slash',
  219: 'BracketLeft',
  221: 'BracketRight',
  222: 'Quote',
};

function mapDomEventToPianoVk(e: KeyboardEvent): number {
  const code = e.code;
  if (code) {
    const direct = PIANO_DOM_CODE_TO_VK[code];
    if (direct !== undefined) return direct;
    if (code.length === 4 && code.startsWith('Key')) {
      const ch = code.charCodeAt(3);
      if (ch >= 65 && ch <= 90) return ch;
    }
    if (code.length === 6 && code.startsWith('Digit')) {
      const ch = code.charCodeAt(5);
      if (ch >= 48 && ch <= 57) return ch;
    }
  }
  const keyUpper = e.key.toUpperCase();
  if (keyUpper.length === 1 && ((keyUpper >= 'A' && keyUpper <= 'Z') || (keyUpper >= '0' && keyUpper <= '9'))) {
    return keyUpper.charCodeAt(0);
  }
  return e.keyCode || 0;
}

function resolvePianoDedupCode(vk: number, domCode?: string): string {
  if (domCode) return domCode;
  const direct = PIANO_VK_TO_DOM_CODE[vk];
  if (direct) return direct;
  if (vk >= 65 && vk <= 90) return `Key${String.fromCharCode(vk)}`;
  if (vk >= 48 && vk <= 57) return `Digit${String.fromCharCode(vk)}`;
  return `KeyVK${vk}`;
}

const PIANO_CROSS_SOURCE_DEDUP_MS = 45;
const pianoKeyDownByCode = new Map<string, { source: 'hook' | 'dom'; at: number }>();

function dispatchPianoKeyDown(
  source: 'hook' | 'dom',
  vk: number,
  repeat: boolean,
  domCode?: string,
  domKey?: string,
): void {
  if (!pianoModeActive || repeat) return;
  if (desktopVisit?.isChatInputFocused()) return;
  if (vk !== 27 && domCode !== 'Escape' && privacyActive) return;
  const dedupKey = resolvePianoDedupCode(vk, domCode);
  const now = performance.now();
  const prev = pianoKeyDownByCode.get(dedupKey);
  if (prev && prev.source !== source && now - prev.at < PIANO_CROSS_SOURCE_DEDUP_MS) {
    return;
  }
  pianoKeyDownByCode.set(dedupKey, { source, at: now });
  pianoController?.onGlobalKeyDown(vk, repeat, domCode, domKey);
}

let lastMainKeyboardCaptureActive = false;

function syncPianoTopBarFit(): void {
  if (!pianoTopBarEl || !pianoModeActive || pianoTopBarEl.classList.contains('hidden')) return;
  const inner = pianoTopBarEl.querySelector<HTMLElement>('.kc-piano-topbar-inner');
  if (!inner) return;
  const winW = Math.max(80, window.innerWidth || 0);
  const stageRect = petStageEl?.getBoundingClientRect();
  const stageCenterX =
    stageRect && stageRect.width >= 10
      ? stageRect.left + stageRect.width * 0.5
      : winW * 0.5;
  const symmetricClearance = Math.min(stageCenterX, winW - stageCenterX) * 2;
  const availW = Math.max(
    86,
    Math.min(416, Math.floor(Math.min(winW, Math.max(86, symmetricClearance))) - 6),
  );
  const isMini = availW <= 165;
  pianoTopBarEl.classList.toggle('kc-piano-compact-icons', availW <= 340);
  pianoTopBarEl.classList.toggle('kc-piano-compact-tight', availW <= 220);
  pianoTopBarEl.classList.toggle('kc-piano-compact-mini', isMini);
  inner.style.setProperty('--piano-bar-max-w', isMini ? 'none' : `${availW}px`);
  if (!isMini && inner.scrollWidth > inner.offsetWidth + 1) {
    // Never let non-shrinking action buttons spill outside the gold capsule border.
    inner.style.setProperty('--piano-bar-max-w', 'none');
  }
  const rawW = Math.max(inner.offsetWidth, inner.scrollWidth);
  const scale = rawW > availW ? Math.max(0.42, availW / rawW) : 1;
  inner.style.setProperty('--piano-bar-scale', scale < 0.999 ? scale.toFixed(4) : '1');
}

if (typeof ResizeObserver !== 'undefined') {
  const pianoFitObserver = new ResizeObserver(() => {
    if (pianoModeActive) syncPianoTopBarFit();
  });
  if (petStageEl) pianoFitObserver.observe(petStageEl);
  if (pianoTopBarEl) pianoFitObserver.observe(pianoTopBarEl);
}
window.addEventListener('resize', () => {
  if (pianoModeActive) syncPianoTopBarFit();
});

function syncPianoRhythmKeyboardCapture(forceRefocus = false): void {
  if (!isTauriRuntime) return;
  const active = Boolean(
    pianoModeActive &&
      !pausedGuardActive &&
      !privacyActive &&
      document.documentElement.classList.contains('piano-rhythm-active'),
  );
  if (!forceRefocus && active === lastMainKeyboardCaptureActive) return;
  lastMainKeyboardCaptureActive = active;
  void invoke('set_main_keyboard_capture', { active }).catch(() => {});
  desktopVisit?.onStageLayoutUpdated();
}

if (pianoRhythmCanvasEl) {
  pianoRhythmCanvasEl.addEventListener('pointerdown', () => {
    if (
      isTauriRuntime &&
      pianoModeActive &&
      document.documentElement.classList.contains('piano-rhythm-active') &&
      !document.hasFocus()
    ) {
      syncPianoRhythmKeyboardCapture(true);
    }
  });
}

const deferredPianoDisposals: Array<{ ctrl: DesktopPianoController; kind: '2d' | '3d' | null }> = [];
let deferredPianoDisposeTimer: number | null = null;
const DEFERRED_PIANO_DISPOSE_MS = 420;

function flushDeferredPianoDisposals(allowRendererTrim = false): void {
  if (deferredPianoDisposeTimer !== null) {
    window.clearTimeout(deferredPianoDisposeTimer);
    deferredPianoDisposeTimer = null;
  }
  if (deferredPianoDisposals.length === 0) return;
  const batch = deferredPianoDisposals.splice(0, deferredPianoDisposals.length);
  let disposedAny3d = false;
  for (const item of batch) {
    if (item.kind === '3d') disposedAny3d = true;
    try {
      item.ctrl.dispose();
    } catch {
      // ignore dispose errors
    }
  }
  if (
    allowRendererTrim &&
    disposedAny3d &&
    !fishingSnapshot.active &&
    !cafeModeActive &&
    !pianoModeActive &&
    !activeVisitCoopGame &&
    !visitCoopLoadingGame &&
    !visitCoopHostEnginePaused
  ) {
    engine3d?.onExternalResourcesDisposed();
    if (isTauriRuntime) {
      void invoke('trim_idle_memory', { force: true }).catch(() => {});
    }
  }
}

function scheduleDeferredPianoDisposal(ctrl: DesktopPianoController, kind: '2d' | '3d' | null): void {
  deferredPianoDisposals.push({ ctrl, kind });
  if (deferredPianoDisposeTimer !== null) {
    window.clearTimeout(deferredPianoDisposeTimer);
  }
  // Dispose heavy Piano WebGL VBOs/textures, PianoNaiwa3D GLB, and WebAudio AudioContext
  // shortly after the transition frame settles so Piano -> Fishing / Desktop never stutters!
  deferredPianoDisposeTimer = window.setTimeout(() => {
    deferredPianoDisposeTimer = null;
    flushDeferredPianoDisposals(true);
  }, DEFERRED_PIANO_DISPOSE_MS);
}

function disposePianoController(): void {
  const wasActive = pianoModeActive;
  const prevKind = pianoControllerKind;
  exclusiveModeLaunchSeq += 1;
  pianoKeyDownByCode.clear();
  if (pianoController) {
    try {
      pianoController.dispose();
    } catch {
      // ignore dispose errors
    }
    pianoController = null;
    pianoControllerKind = null;
    pianoControllerEngine = null;
  }
  flushDeferredPianoDisposals(false);
  if (!fishingSnapshot.active && !cafeModeActive) {
    if (prevKind === '3d' || prevKind === null) {
      engine3d?.setExternalRenderHook(null);
    }
    if (prevKind === '2d' || prevKind === null) {
      engine?.setFishing2DHook(null);
    }
  }
  pianoModeActive = false;
  pianoPendingStart = false;
  syncPianoRhythmKeyboardCapture();
  setPianoTopBarPushY(0);
  setPianoRhythmLiftY(0);
  syncTopInteractiveBannerState();
  syncExclusiveSceneActiveToBackend();
  if (wasActive) {
    broadcastPianoState();
    agentCompanion.syncExternalActivityState();
    syncSkillDockState();
    scheduleAgentBubbleLayout();
    requestAnimationFrame(() => syncWin7OverlayFn?.(false));
  }
}

function isPianoActiveOrLoading(): boolean {
  return pianoModeActive || pianoCoopOpening || pianoLoadingOverlayActive || pianoPendingStart;
}

function stopPianoDesktop(
  options?: boolean | { handoffToExclusive?: boolean; fromRemote?: boolean },
  fromRemoteArg = false,
): void {
  const handoff = typeof options === 'boolean' ? options : Boolean(options?.handoffToExclusive);
  const fromRemote =
    typeof options === 'boolean' ? fromRemoteArg : Boolean(options?.fromRemote || fromRemoteArg);
  const wasActive = pianoModeActive;
  const wasCoopLoading = pianoCoopOpening;
  const prevKind = pianoControllerKind;
  const detachedCtrl = pianoController;
  pianoPendingStart = false;
  pianoPendingPieceKey = undefined;
  pianoLoadingOverlayActive = false;
  pianoCoopOpening = false;
  pianoCoopLaunchSeq += 1;
  exclusiveModeLaunchSeq += 1;
  pianoKeyDownByCode.clear();
  if (coopTransitionOverlay.getCurrentGame() === 'piano') {
    coopTransitionOverlay.hide(true);
  }

  // If the local user cancels mid-load before pianoController is active, still send p_bye so partner exits too.
  if (!fromRemote && wasCoopLoading && (!detachedCtrl || !detachedCtrl.isActive())) {
    desktopVisit?.sendPianoRelay?.({ t: 'p_bye', exit: true });
  }

  // Silence audio & hide Piano 3D/DOM immediately, then defer heavy GPU/GLB/AudioContext
  // disposal by ~420ms so switching Piano -> Fishing / Cafe / Desktop has zero frame hitch
  // while RAM still returns cleanly to baseline right after transition!
  if (detachedCtrl) {
    try {
      detachedCtrl.stop(handoff, fromRemote);
    } catch {
      // ignore stop errors
    }
    pianoController = null;
    pianoControllerKind = null;
    pianoControllerEngine = null;
    scheduleDeferredPianoDisposal(detachedCtrl, prevKind);
  }
  if (!handoff && !fishingSnapshot.active && !cafeModeActive) {
    if (prevKind === '3d' || prevKind === null) {
      engine3d?.setExternalRenderHook(null);
    }
    if (prevKind === '2d' || prevKind === null) {
      engine?.setFishing2DHook(null);
    }
  }
  pianoModeActive = false;
  if (interactiveSceneHost.getActiveId() === 'piano') {
    interactiveSceneHost.deactivate('piano');
  }
  syncPianoRhythmKeyboardCapture();
  setPianoTopBarPushY(0);
  setPianoRhythmLiftY(0);
  syncTopInteractiveBannerState();
  if (!handoff) {
    syncExclusiveSceneActiveToBackend();
  }
  if (wasActive) {
    broadcastPianoState();
    if (!handoff) {
      agentCompanion.syncExternalActivityState();
      syncSkillDockState();
    }
  }
  syncPianoNeckAccessories(!handoff);
  if (!handoff) {
    syncSantaHatBubbleUI();
    desktopVisit?.onStageLayoutUpdated();
    scheduleAgentBubbleLayout();
    requestAnimationFrame(() => syncWin7OverlayFn?.(false));
  }
}

let desktopVisit: DesktopVisitManager | null = null;
let desktopVisitInitPromise: Promise<DesktopVisitManager> | null = null;
const pendingEarlyVisitCommands: unknown[] = [];
const VISIT_STICKY_NOTE_STORAGE_KEY = 'kurocat_visit_sticky_note_v1';
const VISIT_OPTED_IN_STORAGE_KEY = 'kurocat_visit_opted_in_v1';

function shouldAutoBootDesktopVisit(): boolean {
  try {
    const stickyRaw = window.localStorage.getItem(VISIT_STICKY_NOTE_STORAGE_KEY);
    if (stickyRaw) {
      const parsed = JSON.parse(stickyRaw) as { text?: unknown } | null;
      if (parsed && typeof parsed.text === 'string' && parsed.text.trim().length > 0) {
        return true;
      }
    }
  } catch {
    // ignore storage / parse errors
  }
  try {
    const rawPolicy = window.localStorage.getItem(VISIT_DOOR_POLICY_STORAGE_KEY);
    if (rawPolicy === 'dnd') {
      return false;
    }
    if (rawPolicy === 'all') {
      return true;
    }
    if (window.localStorage.getItem(VISIT_OPTED_IN_STORAGE_KEY) === '1') {
      return true;
    }
    // Default door policy is 'friends': auto-boot when saved friends exist in the active pool or user opted in.
    const activeScope = getPoolIdentityScope(getActiveVisitRoutePool(loadVisitRouteConfig()));
    return getSavedFriends(activeScope).length > 0;
  } catch {
    return false;
  }
}
const pendingTransientFriendScores = new Map<string, ImportedPianoPiece>();

function isCompactPlazaShortCode(raw: string | null | undefined): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length < 4 || trimmed.length > 24) return false;
  const upper = trimmed.toUpperCase();
  if (upper === 'KC-CUSTOM' || upper === 'KC3D-CUSTOM' || upper === 'KC2D-CUSTOM') return false;
  if (/^KCAT/i.test(upper)) return false;
  return /^[A-Z0-9-]+$/.test(upper);
}

function findVisitImportedSkinEntry(
  activeCat: CatSkinConfig | undefined,
): WardrobeState['importedSkins'][number] | undefined {
  const catId = activeCat?.id;
  if (!catId) return undefined;
  const skins = wardrobeState.importedSkins || [];
  const exact = skins.find((s) => s.id === catId);
  if (exact) return exact;
  if (activeCat.builtin === false) {
    const stripped = catId.replace(/-(?:3d|2d)$/i, '');
    if (stripped) {
      const byStripped = skins.find(
        (s) => s.id === stripped || s.id.replace(/-(?:3d|2d)$/i, '') === stripped,
      );
      if (byStripped) return byStripped;
    }
    if (wardrobeState.activeAssetSkinId) {
      const byAssetId = skins.find((s) => s.id === wardrobeState.activeAssetSkinId);
      if (byAssetId) return byAssetId;
    }
  }
  return undefined;
}

function resolveHostCustomParts3D(
  activeCat: CatSkinConfig | undefined = catList.find((c) => c.id === settings.catBreed) ?? catList[0],
  importedEntry: WardrobeState['importedSkins'][number] | undefined = findVisitImportedSkinEntry(activeCat),
): CustomCatParts2D | null {
  const catId = activeCat?.id ?? settings.catBreed;
  if (isNonCatBreedId(catId) || isActiveOpenCharacter(catId)) return null;
  const direct = getActiveCustomParts3D();
  if (direct) return direct;
  if (importedEntry?.hasCustomParts3D) {
    const cached = wardrobeAssetsCache.get(importedEntry.id);
    if (cached?.customParts3D && hasAnyCustomParts2D(cached.customParts3D)) {
      return cached.customParts3D;
    }
  }
  return null;
}

function isMultiplayerVisitBlockingSolo(): boolean {
  return Boolean(desktopVisit?.isMultiplayerSessionActive?.());
}

function isVisitSuppressingKnitting(): boolean {
  return Boolean(
    desktopVisit?.isVisitKnittingSuppressed?.() ||
      activeVisitCoopGame !== null ||
      visitCoopLoadingGame !== null,
  );
}

function syncHostKnittingSuppressionForVisit(): void {
  engine3d?.setKnittingSuppressed(isVisitSuppressingKnitting());
  syncSantaHatBubbleUI();
}

function exitAllSoloGamesForVisit(): void {
  syncHostKnittingSuppressionForVisit();
  fishingPendingStart = false;
  fishingPendingTestCatch = null;
  cafePendingStart = false;
  if (!pianoCoopOpening) {
    pianoPendingStart = false;
    pianoPendingPieceKey = undefined;
  }
  if (fishingSnapshot.active || fishingController?.isActive()) {
    stopFishingDesktop();
  }
  if (cafeModeActive) {
    stopCafeDesktop();
  }
  const hasActiveCoop = Boolean(activeVisitCoopGame || visitCoopLoadingGame);
  if (isPianoActiveOrLoading() && !pianoCoopOpening && !hasActiveCoop) {
    stopPianoDesktop();
  }
  if (teaserWandSnapshot.active || teaserWandController?.isActive()) {
    stopTeaserWandDesktop('switch_mode');
  }
  if (treatModeActive) {
    cleanupTreatModeDesktop(true);
  }
  if (!pianoCoopOpening && !hasActiveCoop) {
    exclusiveModeLaunchSeq += 1;
  }
}

function buildHostVisitAppearance(): VisitCatAppearance {
  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  const collar: CollarColorId =
    settings.collarColor === 'red' ||
    settings.collarColor === 'blue' ||
    settings.collarColor === 'pink' ||
    settings.collarColor === 'green'
      ? settings.collarColor
      : 'none';

  const importedEntry = findVisitImportedSkinEntry(activeCat);
  const plazaShortCode = isCompactPlazaShortCode(importedEntry?.shortCode)
    ? importedEntry.shortCode.trim().toUpperCase()
    : undefined;

  const isOpenChar = isActiveOpenCharacter(activeCat?.id);
  const is3DOpenChar = Boolean(
    importedEntry?.hasProcedural3D ||
      importedEntry?.hasGlb3D ||
      importedEntry?.characterKind === 'procedural_3d' ||
      importedEntry?.characterKind === 'glb_3d',
  );
  const isSprite2D = Boolean(
    !is3DOpenChar && (importedEntry?.hasSprite2D || importedEntry?.characterKind === 'sprite_2d'),
  );
  const hostRenderMode: '2d' | '3d' =
    activeCat?.id === 'dafeiyu' || isSprite2D || webgl3dUnavailable
      ? '2d'
      : activeCat?.id === 'naiwa' || is3DOpenChar
        ? '3d'
        : settings.renderMode === '2d'
          ? '2d'
          : '3d';
  const activeCustomParts3D = resolveHostCustomParts3D(activeCat, importedEntry);
  const hasCustomParts3D =
    !isNonCatBreedId(activeCat?.id) &&
    !isOpenChar &&
    Boolean(importedEntry?.hasCustomParts3D || activeCustomParts3D);
  const rawAcc = isOpenChar
    ? createEmptyLoadout()
    : filterWardrobeLoadoutForBreed(activeCat?.id, getRenderWardrobeLoadout());
  const hasPlazaNeck = Boolean(
    rawAcc.neck ||
      rawAcc.customSlotAccessories?.neck?.dataUrl ||
      rawAcc.customSlotMeta?.neck ||
      rawAcc.communitySlotAccessories?.neck?.spec ||
      rawAcc.communitySlotMeta?.neck,
  );
  const nameTag = buildNameTagConfigForCat({
    catId: activeCat?.id ?? settings.catBreed,
    customCatName: activeCat?.name,
    builtin: activeCat?.builtin !== false,
    collarColor: collar,
    catNameTags: settings.catNameTags,
    hasPlazaNeck,
  });
  const communityCodes: Partial<Record<'headTop' | 'face' | 'neck', string>> = {};
  if (rawAcc.communitySlotMeta) {
    for (const slot of ['headTop', 'face', 'neck'] as const) {
      const code = rawAcc.communitySlotMeta[slot]?.shortCode;
      if (isCompactPlazaShortCode(code)) {
        communityCodes[slot] = code.trim().toUpperCase();
      }
    }
  }
  const customSlotShortCodes: Partial<Record<'headTop' | 'face' | 'neck' | 'headset', string>> = {};
  if (rawAcc.customSlotMeta) {
    for (const slot of ['headTop', 'face', 'neck', 'headset'] as const) {
      const ownerId = rawAcc.customSlotMeta[slot]?.sourceSkinId || wardrobeState.activeAssetSkinId || activeCat?.id;
      const ownerSkin = ownerId ? wardrobeState.importedSkins.find((s) => s.id === ownerId) : undefined;
      if (isCompactPlazaShortCode(ownerSkin?.shortCode)) {
        customSlotShortCodes[slot] = ownerSkin.shortCode.trim().toUpperCase();
      }
    }
  }
  const headphonesOn = isNonCatBreedId(activeCat?.id) || isOpenChar ? false : shouldWearHeadphonesNow();

  return {
    skin: activeCat,
    collar,
    nameTag,
    renderMode: hostRenderMode,
    santaHat: isSantaHatActive(),
    christmasScarf: isChristmasScarfActive(),
    crown: {
      visible: isGoldenCrownActive(),
      variant: getActiveCrownVariant(),
    },
    ...(plazaShortCode ? { plazaShortCode } : {}),
    ...(is3DOpenChar ? { hasOpen3D: true } : {}),
    ...(isSprite2D ? { hasSprite2D: true } : {}),
    hasCustomParts3D,
    accessories: {
      headTop: rawAcc.headTop ?? null,
      ...(rawAcc.headTopColor ? { headTopColor: rawAcc.headTopColor } : {}),
      ...(rawAcc.headTopAccent ? { headTopAccent: rawAcc.headTopAccent } : {}),
      face: rawAcc.face ?? null,
      neck: rawAcc.neck ?? null,
      ...(rawAcc.neckColor ? { neckColor: rawAcc.neckColor } : {}),
      ...(rawAcc.neckAccent ? { neckAccent: rawAcc.neckAccent } : {}),
      headset: headphonesOn,
      ...(rawAcc.transforms && Object.keys(rawAcc.transforms).length > 0 ? { transforms: rawAcc.transforms } : {}),
      ...(Object.keys(communityCodes).length > 0 ? { communityCodes } : {}),
      ...(Object.keys(customSlotShortCodes).length > 0 ? { customSlotShortCodes } : {}),
    },
  };
}

// ---- Transparent Desktop Dual-Cat Co-op Stage (🎣 双猫钓鱼 / ☕ 双猫咖啡厅) ----
const visitCoopDesktopLayerEl = document.getElementById('visit-coop-desktop-layer') as HTMLElement | null;
const FISHING_CATCH_ID_SET = new Set<string>(ALL_FISHING_CATCH_IDS);
let activeVisitCoopGame: VisitCoopGameId | null = null;
let visitCoopLoadingGame: VisitCoopGameId | null = null;
let visitCoopModule: CoopDemoModule | null = null;
let visitCoopLaunchSeq = 0;
let visitCoopActiveSessionSeq = 0;
let visitCoopExitNotifiedSeq = 0;
let visitCoopPendingRelays: Array<Record<string, unknown>> = [];
let visitCoopStageReadyTimer: number | null = null;
let visitCoopHostEnginePaused = false;
let pianoCoopLaunchSeq = 0;
let pianoCoopOpening = false;
let pianoLoadingOverlayActive = false;

function resolveHostCoopPlazaCharacter(): CustomCharacter3DInput | null {
  const curId = settings.catBreed || 'black';
  if (curId === 'dafeiyu') {
    return { kind: 'dafeiyu_2d', id: 'dafeiyu' };
  }
  const plaza3d = getActivePlaza3DCharacter();
  if (plaza3d) return plaza3d;
  const sprite2d = getActivePlazaSprite2D();
  if (sprite2d) {
    return { kind: 'sprite_2d', id: curId, sprite2d };
  }
  return null;
}

function syncActiveVisitCoopAppearances(): void {
  if (!activeVisitCoopGame || !visitCoopModule) return;
  visitCoopModule.updateDesktopAppearance?.(
    buildHostVisitAppearance(),
    desktopVisit?.getPeerAppearance() ?? null,
    resolveHostCustomParts3D(),
    desktopVisit?.getPeerCustomParts3D() ?? null,
    resolveHostCoopPlazaCharacter(),
  );
}

function notifyHostAppearanceUpdated(): void {
  desktopVisit?.onHostAppearanceChanged();
  syncActiveVisitCoopAppearances();
  syncPianoDuetPartnerFromVisit();
  scheduleHostSkillAvatarRefresh();
}

function recordCoopFishCaughtToSolo(info: { catchId: FishingCatchId; cm: number }): void {
  if (!info || !FISHING_CATCH_ID_SET.has(info.catchId)) return;
  const prevCount = fishingSnapshot.dexCounts[info.catchId] ?? 0;
  const isNew = prevCount === 0;
  fishingSnapshot.caughtCount += 1;
  fishingSnapshot.dexCounts[info.catchId] = prevCount + 1;

  let crownVisualChanged = false;
  if (info.catchId === 'drumstick') {
    // Parity with solo fishingDesktop.ts: directly auto-craft non-aquarium drumstick into ready-to-feed chicken treats.
    const safeCm = Number.isFinite(info.cm) && info.cm > 0 ? Math.round(info.cm) : 18;
    const ratio = (safeCm - 14) / 8;
    const treatCount = ratio >= 0.92 ? 2 : 1;
    fishingSnapshot.treatBag.chicken = (fishingSnapshot.treatBag.chicken ?? 0) + treatCount;
  } else if (info.catchId === 'crown') {
    const firstGold = !fishingSnapshot.crownUnlocked;
    const firstGoldRod = !fishingSnapshot.goldRodUnlocked;
    fishingSnapshot.crownUnlocked = true;
    fishingSnapshot.goldRodUnlocked = true;
    if ((firstGold || firstGoldRod) && !(fishingSnapshot.diamondRodUnlocked && fishingSnapshot.useDiamondRod)) {
      fishingSnapshot.useGoldRod = true;
    }
    fishingSnapshot.fishingCasts += CROWN_BONUS_CASTS;
    if (firstGold && !(fishingSnapshot.diamondCrownUnlocked && fishingSnapshot.wearDiamondCrown)) {
      fishingSnapshot.wearCrown = true;
      fishingSnapshot.wearTwinCrown = false;
      if (knittingPersisted.wearSantaHat) {
        knittingPersisted = { ...knittingPersisted, wearSantaHat: false };
        persistKnittingState(true);
      }
      crownVisualChanged = true;
    }
  } else if (info.catchId === 'diamond_crown') {
    const firstDiamond = !fishingSnapshot.diamondCrownUnlocked;
    const firstDiamondRod = !fishingSnapshot.diamondRodUnlocked;
    fishingSnapshot.diamondCrownUnlocked = true;
    fishingSnapshot.diamondRodUnlocked = true;
    if (firstDiamond || firstDiamondRod) {
      fishingSnapshot.useDiamondRod = true;
      fishingSnapshot.useGoldRod = false;
    }
    fishingSnapshot.fishingCasts += CROWN_BONUS_CASTS;
    if (firstDiamond) {
      fishingSnapshot.wearDiamondCrown = true;
      fishingSnapshot.wearCrown = false;
      fishingSnapshot.wearTwinCrown = false;
      if (knittingPersisted.wearSantaHat) {
        knittingPersisted = { ...knittingPersisted, wearSantaHat: false };
        persistKnittingState(true);
      }
      crownVisualChanged = true;
    }
  } else if (info.catchId === 'twin_bond_crown') {
    const firstTwin = !fishingSnapshot.twinCrownUnlocked;
    fishingSnapshot.twinCrownUnlocked = true;
    if (firstTwin) {
      fishingSnapshot.wearTwinCrown = true;
      fishingSnapshot.wearCrown = false;
      fishingSnapshot.wearDiamondCrown = false;
      if (knittingPersisted.wearSantaHat) {
        knittingPersisted = { ...knittingPersisted, wearSantaHat: false };
        persistKnittingState(true);
      }
      crownVisualChanged = true;
    }
  }

  if (crownVisualChanged) {
    syncCrownOnRenderEngines();
    engine3d?.setSantaHatVisible(isSantaHatActive(), false);
    engine?.setSantaHatVisible(isSantaHatActive());
    if (active3d && engine3d) syncEngine3DState();
    else if (engine) syncEngine2DState();
    syncActiveVisitCoopAppearances();
  }

  fishingController?.applySnapshotFromStore(fishingSnapshot);
  syncFishingSnapshotToBackend(true);

  if (isLiveAquariumSpeciesId(info.catchId)) {
    const spec = AQUARIUM_SPECIES_MAP[info.catchId];
    const safeCm =
      Number.isFinite(info.cm) && info.cm > 0
        ? Math.round(info.cm)
        : Math.round((spec.minCm + spec.maxCm) * 0.5);
    const span = Math.max(1, spec.maxCm - spec.minCm);
    const ratio = (safeCm - spec.minCm) / span;
    const quality: 0 | 1 | 2 | 3 =
      ratio >= 0.92 ? 3 : ratio >= 0.72 ? 2 : ratio >= 0.45 ? 1 : 0;
    resolveCatchToAquarium({
      speciesId: info.catchId,
      cm: safeCm,
      quality,
      isNew,
      byCatAuto: false,
    });
  }
}

function isContextMenuEditableTarget(target: EventTarget | null): boolean {
  const el =
    target instanceof HTMLElement
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  return Boolean(
    el && el.closest('input, textarea, [contenteditable="true"], [contenteditable=""]') !== null,
  );
}

if (visitCoopDesktopLayerEl) {
  visitCoopDesktopLayerEl.addEventListener('contextmenu', (ev) => {
    if (isContextMenuEditableTarget(ev.target)) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (isTauriRuntime) {
      broadcastCafeState();
      broadcastPianoState();
      void invoke('open_context_menu').catch(() => {
        openContextMenu(ev.clientX, ev.clientY);
      });
    } else {
      openContextMenu(ev.clientX, ev.clientY);
    }
  });
}

function clearVisitCoopStageReadyTimer(): void {
  if (visitCoopStageReadyTimer !== null) {
    window.clearTimeout(visitCoopStageReadyTimer);
    visitCoopStageReadyTimer = null;
  }
}

function stopVisitCoopDesktop(fromRemote = false): void {
  const prevGame = activeVisitCoopGame ?? visitCoopLoadingGame;
  const prevSessionSeq = visitCoopActiveSessionSeq;
  const wasActive = prevGame !== null || visitCoopModule !== null;
  const shouldResumeHostEngine = visitCoopHostEnginePaused || wasActive;
  visitCoopHostEnginePaused = false;

  clearVisitCoopStageReadyTimer();
  const curOverlayGame = coopTransitionOverlay.getCurrentGame();
  if (curOverlayGame === 'fishing' || curOverlayGame === 'cafe') {
    coopTransitionOverlay.hide(true);
  }

  // Always notify the partner BEFORE tearing down the overlay when exiting locally (any path: ✕ / Esc / menu / mode switch / cancel during load).
  if (
    !fromRemote &&
    prevGame !== null &&
    prevSessionSeq > 0 &&
    visitCoopExitNotifiedSeq !== prevSessionSeq
  ) {
    visitCoopExitNotifiedSeq = prevSessionSeq;
    desktopVisit?.sendCoopRelay({
      t: prevGame === 'cafe' ? 'v_cafe_exit' : 'v_fish_exit',
    });
  }

  visitCoopLaunchSeq += 1;
  visitCoopPendingRelays = [];
  visitCoopLoadingGame = null;
  visitCoopActiveSessionSeq = 0;
  if (visitCoopModule) {
    try {
      visitCoopModule.unmount();
    } catch {
      // ignore unmount errors
    }
    visitCoopModule = null;
  }
  activeVisitCoopGame = null;
  document.documentElement.classList.remove('visit-coop-desktop-active');
  syncAskBubbleHitRectToBackend();
  if (visitCoopDesktopLayerEl) {
    visitCoopDesktopLayerEl.classList.add('hidden');
    visitCoopDesktopLayerEl.innerHTML = '';
  }
  if (shouldResumeHostEngine) {
    activateRenderEngine();
    if (active3d && engine3d) {
      if (!displaySleeping) {
        engine3d.resize();
        engine3d.start();
      }
    } else if (engine) {
      canvas3d.classList.add('hidden');
      canvas.classList.remove('hidden');
      engine.resize();
      if (!displaySleeping) {
        engine.start();
      }
    }
    requestAnimationFrame(() => syncWin7OverlayFn?.(false));
  }
  if (wasActive) {
    const activeHostId = interactiveSceneHost.getActiveId();
    if (activeHostId === 'dual-fishing' || activeHostId === 'dual-cafe') {
      interactiveSceneHost.deactivate(activeHostId);
    }
    void syncAquariumWindowForFishingState();
    syncExclusiveSceneActiveToBackend();
    syncSkillDockState();
    desktopVisit?.onCoopDesktopStateChanged(null);
    scheduleAgentBubbleLayout();
    restoreDeskVisibleIfIdle();
    agentCompanion.syncExternalActivityState();
    syncHostKnittingSuppressionForVisit();
  }
}

async function startVisitCoopDesktop(game: VisitCoopGameId): Promise<void> {
  if (privacyActive || !visitCoopDesktopLayerEl) return;
  syncHostKnittingSuppressionForVisit();
  desktopVisit?.clearOutgoingInvite(false);
  if ((activeVisitCoopGame === game || visitCoopLoadingGame === game) && !privacyActive) {
    return;
  }
  closeContextMenu();
  hideNightLampClosePillImmediate();
  syncNightLampHitRectToBackend(true);
  engine3d?.cancelHandover();
  if (tailPickerOpen) closeTailPicker();
  if (treatModeActive) cleanupTreatModeDesktop(true);
  if (fishingSnapshot.active) stopFishingDesktop();
  if (cafeModeActive) stopCafeDesktop();
  if (isPianoActiveOrLoading()) stopPianoDesktop();
  if (teaserWandSnapshot.active || teaserWandController?.isActive()) {
    stopTeaserWandDesktop('switch_mode');
  }
  if (activeVisitCoopGame || visitCoopLoadingGame) {
    stopVisitCoopDesktop(false);
  }
  if (
    currentPeekEdge !== 'none' ||
    (engine?.getPeekEdge() ?? 'none') !== 'none' ||
    (engine3d?.getPeekEdge() ?? 'none') !== 'none'
  ) {
    setAllPeekEdge('none');
    void invoke('set_peek_edge', { edge: 'none' }).catch(() => {});
  }

  const seq = ++visitCoopLaunchSeq;
  visitCoopActiveSessionSeq = seq;
  visitCoopLoadingGame = game;
  activeVisitCoopGame = game;
  syncSkillDockState();
  visitCoopPendingRelays = [];
  clearVisitCoopStageReadyTimer();

  const previewRoom = desktopVisit?.getRoom() ?? null;
  const previewHostApp = buildHostVisitAppearance();
  const previewHostNick = desktopVisit?.getMyNick() || previewHostApp.nameTag?.name || '我的猫';
  const previewPeerNick = desktopVisit?.getPeerDisplayNamePublic() || previewRoom?.peer.nick || '好友猫';

  // Show the unified GPU-composited loading card at 0ms latency BEFORE dynamically importing the 3D co-op bundle!
  document.documentElement.classList.add('visit-coop-desktop-active');
  syncAskBubbleHitRectToBackend();
  visitCoopDesktopLayerEl.classList.remove('hidden');
  visitCoopDesktopLayerEl.innerHTML = '';
  // Pause the hidden host engine & release transient GPU caches while the full-stage co-op scene hides #pet-stage.
  visitCoopHostEnginePaused = true;
  engine3d?.stop();
  engine3d?.releaseCachedResources();
  engine?.stop();
  coopTransitionOverlay.showLoading({
    game,
    title: game === 'cafe' ? '双猫咖啡吧台' : '双猫大帆船',
    badge: `${previewHostNick} × ${previewPeerNick}`,
    subtitle: game === 'cafe' ? '正在预热浓缩机与双人拉花台…' : '正在展开海面与双猫钓竿…',
    progress: 0.16,
    onCancel: () => stopVisitCoopDesktop(false),
  });
  if (isTauriRuntime) {
    void getCurrentWindow().show().catch(() => {});
  }
  syncExclusiveSceneActiveToBackend();
  desktopVisit?.onCoopDesktopStateChanged(game);
  scheduleAgentBubbleLayout();

  try {
    // Yield 2 animation frames so WebView2 smoothly paints & animates the GPU spinner/shimmer before heavy module evaluation.
    await yieldTwoFrames();
    if (seq !== visitCoopLaunchSeq) {
      return;
    }
    if (privacyActive) {
      stopVisitCoopDesktop(false);
      return;
    }

    const mod =
      game === 'cafe'
        ? (await import('./visit/demos/catCafeDuoDemo')).createCatCafeDuoDemo()
        : (await import('./visit/demos/dualFishingDemo')).createDualFishingDemo();
    if (seq !== visitCoopLaunchSeq) {
      return;
    }
    if (privacyActive) {
      stopVisitCoopDesktop(false);
      return;
    }

    coopTransitionOverlay.updateLoading('正在布置 3D 舞台与猫猫…', 0.48);
    await yieldFrame();
    if (seq !== visitCoopLaunchSeq) {
      return;
    }
    if (privacyActive) {
      stopVisitCoopDesktop(false);
      return;
    }

    ensureWardrobeAssetsLoaded();
    const room = desktopVisit?.getRoom() ?? null;
    const hostApp = buildHostVisitAppearance();
    const peerApp = desktopVisit?.getPeerAppearance() ?? null;
    const hostNick = desktopVisit?.getMyNick() || hostApp.nameTag?.name || '我的猫';
    const peerNick = desktopVisit?.getPeerDisplayNamePublic() || room?.peer.nick || '好友猫';
    const pairLabel = `${hostNick} × ${peerNick}`;
    const isLivePeer = Boolean(desktopVisit && !desktopVisit.isDemoMode());

    visitCoopModule = mod;
    visitCoopLoadingGame = null;
    visitCoopDesktopLayerEl.innerHTML = '';

    let stageReadyDone = false;
    visitCoopStageReadyTimer = window.setTimeout(() => {
      visitCoopStageReadyTimer = null;
      if (stageReadyDone || seq !== visitCoopLaunchSeq) return;
      stageReadyDone = true;
      if (coopTransitionOverlay.getCurrentGame() === game) {
        coopTransitionOverlay.hide(false);
      }
      if (game === 'fishing' && aquariumState.enabled && !privacyActive) {
        void syncAquariumWindowForFishingState();
      }
    }, 3500);

    mod.mount(visitCoopDesktopLayerEl, {
      desktop: {
        role: room?.role,
        hostNick,
        peerNick,
        hostBreed: settings.catBreed || 'black',
        peerBreed: room?.peer.breed || 'orange-tabby',
        hostAppearance: hostApp,
        peerAppearance: peerApp,
        hostCustomParts3D: resolveHostCustomParts3D(),
        peerCustomParts3D: desktopVisit?.getPeerCustomParts3D() ?? null,
        hostPlazaCharacter: resolveHostCoopPlazaCharacter(),
        isSoundMuted: () => Boolean(settings.soundMuted),
        getSoundVolume: () => normalizeVolume(settings.soundVolume),
        aquariumOpen: Boolean(aquariumState.enabled),
        onToggleAquarium: () => {
          void setAquariumEnabled(!aquariumState.enabled);
        },
        onExitRequested: () => stopVisitCoopDesktop(false),
        onDragWindowRequested: () => requestFishingWindowDrag?.(),
        onFishCaught: (info) => recordCoopFishCaughtToSolo(info),
        onLoadingProgress: (stepText, p) => {
          if (seq !== visitCoopLaunchSeq || stageReadyDone) return;
          coopTransitionOverlay.updateLoading(stepText, p, pairLabel);
        },
        onStageReady: () => {
          if (stageReadyDone || seq !== visitCoopLaunchSeq || privacyActive) return;
          stageReadyDone = true;
          clearVisitCoopStageReadyTimer();
          if (game === 'fishing' && aquariumState.enabled) {
            void syncAquariumWindowForFishingState();
          }
          void coopTransitionOverlay.startCountdown({
            game,
            subtitle: pairLabel,
            beatMs: 640,
            isMuted: () => Boolean(settings.soundMuted),
            getVolume: () => normalizeVolume(settings.soundVolume),
          });
        },
        sendRelay: isLivePeer
          ? (payload) => {
              if (payload.t === 'v_fish_exit' || payload.t === 'v_cafe_exit') {
                if (visitCoopExitNotifiedSeq === seq) return;
                visitCoopExitNotifiedSeq = seq;
              }
              desktopVisit?.sendCoopRelay(payload);
            }
          : undefined,
      },
    });
    const buffered = visitCoopPendingRelays.splice(0);
    for (const pendingMsg of buffered) {
      if (seq !== visitCoopLaunchSeq || !visitCoopModule) break;
      visitCoopModule.handleRemoteRelay?.(pendingMsg);
    }
    desktopVisit?.onStageLayoutUpdated();
    agentCompanion.syncExternalActivityState();
    syncSantaHatBubbleUI();
  } catch (err) {
    console.error('[KuroCat-CoopDesktop] failed to start desktop co-op game:', err);
    if (seq === visitCoopLaunchSeq) {
      stopVisitCoopDesktop(false);
    }
  }
}

function registerBuiltinDesktopActivities(): void {
  const registerOnce = (desc: Parameters<ActivityRegistry['register']>[0]) => {
    if (!activityRegistry.has(desc.id)) {
      activityRegistry.register(desc);
    }
  };
  registerOnce({
    id: 'fishing',
    source: 'builtin',
    tier: 'desktop-exclusive',
    players: 'solo',
    title: '摸鱼钓鱼',
    async mount(ctx) {
      const testCatchId = ctx.params?.testCatchId as FishingCatchId | undefined;
      ctx.scope.add(() => {
        if (fishingSnapshot.active || fishingPendingStart) {
          stopFishingDesktop();
        }
      });
      await startFishingDesktop(testCatchId);
    },
  });
  registerOnce({
    id: 'cafe',
    source: 'builtin',
    tier: 'desktop-exclusive',
    players: 'solo',
    title: '猫咪咖啡厅',
    async mount(ctx) {
      ctx.scope.add(() => {
        if (cafeModeActive || cafePendingStart) {
          stopCafeDesktop();
        }
      });
      await startCafeDesktop();
    },
  });
  registerOnce({
    id: 'piano',
    source: 'builtin',
    tier: 'desktop-exclusive',
    players: 'both',
    title: '钢琴厅',
    async mount(ctx) {
      const pieceKey = typeof ctx.params?.pieceKey === 'string' ? ctx.params.pieceKey : undefined;
      ctx.scope.add(() => {
        if (isPianoActiveOrLoading()) {
          stopPianoDesktop();
        }
      });
      await startPianoDesktop(pieceKey);
    },
  });
  registerOnce({
    id: 'dual-fishing',
    source: 'builtin',
    tier: 'desktop-exclusive',
    players: 'duo',
    title: '双猫大帆船',
    async mount(ctx) {
      ctx.scope.add(() => {
        if (activeVisitCoopGame === 'fishing' || visitCoopLoadingGame === 'fishing') {
          stopVisitCoopDesktop(false);
        }
      });
      await startVisitCoopDesktop('fishing');
    },
  });
  registerOnce({
    id: 'dual-cafe',
    source: 'builtin',
    tier: 'desktop-exclusive',
    players: 'duo',
    title: '双猫咖啡吧台',
    async mount(ctx) {
      ctx.scope.add(() => {
        if (activeVisitCoopGame === 'cafe' || visitCoopLoadingGame === 'cafe') {
          stopVisitCoopDesktop(false);
        }
      });
      await startVisitCoopDesktop('cafe');
    },
  });
}
registerBuiltinDesktopActivities();

async function ensureDesktopVisitInitialized(): Promise<DesktopVisitManager> {
  if (desktopVisit) return desktopVisit;
  if (desktopVisitInitPromise) return desktopVisitInitPromise;
  const initPromise = import('./visit/desktopVisit')
    .then(({ DesktopVisitManager: DesktopVisitManagerCtor }) => {
      if (desktopVisit) return desktopVisit;
      const mgr = new DesktopVisitManagerCtor({
        isTauri: isTauriRuntime,
        allowIndependentGuestWindow:
          isTauriRuntime && !isWin7Ulw && !Boolean((window as unknown as Record<string, unknown>).__KURO_KYLIN_SHELL__),
        externalTauriCmdBridge: isTauriRuntime,
    getHostBreed: () => settings.catBreed || 'black',
    getHostAppearance: () => buildHostVisitAppearance(),
    getHostCustomParts3D: () => resolveHostCustomParts3D(),
    findLocalSkin: (breedId: string) => catList.find((c) => c.id === breedId) ?? null,
    getHostEngine3D: () => (active3d ? engine3d : null),
    getHostEngine2D: () => (!active3d ? engine : null),
    getKeyboardOrientation: () => settings.keyboardOrientation,
    isPianoActive: () => pianoModeActive,
    getActiveCoopGame: () => activeVisitCoopGame ?? visitCoopLoadingGame,
    onRequestOpenCoopGame: (game: VisitCoopGameId) => {
      void startVisitCoopDesktop(game);
    },
    onCloseCoopGame: (fromRemote?: boolean) => {
      if (activeVisitCoopGame || visitCoopLoadingGame) stopVisitCoopDesktop(Boolean(fromRemote));
    },
    onVisitEnteredLive: () => exitAllSoloGamesForVisit(),
    onRemoteCoopMessage: (msg) => {
      const t = String(msg.t || '');
      if (t === 'v_fish_exit' || t === 'v_cafe_exit') {
        const exitedGame: VisitCoopGameId = t === 'v_cafe_exit' ? 'cafe' : 'fishing';
        const curGame = activeVisitCoopGame ?? visitCoopLoadingGame;
        if (curGame !== exitedGame) return;
        stopVisitCoopDesktop(true);
        showUpdateToast(
          exitedGame === 'cafe'
            ? '🚪 好友已结束猫咖，回到串门模式啦~'
            : '🚪 好友已结束一起钓鱼，回到串门模式啦~',
          { autoHideMs: 3600, kind: 'transient' },
        );
        return;
      }
      if (visitCoopModule) {
        visitCoopModule.handleRemoteRelay?.(msg);
      } else if (visitCoopLoadingGame !== null && visitCoopPendingRelays.length < 24) {
        visitCoopPendingRelays.push(msg);
      }
    },
    getPreferredPianoPiece: () => {
      const snap = pianoController?.getSnapshot();
      if (snap?.pieceKey) {
        return { key: snap.pieceKey, title: snap.pieceTitle || snap.pieceKey };
      }
      return { key: 'canon', title: '卡农 D 大调' };
    },
    getCustomPianoPieceByKey: (key: string) => {
      return pianoController?.getCustomPieceByKey(key) ?? pendingTransientFriendScores.get(key) ?? null;
    },
    onReceivedTransientCustomPiece: (piece: ImportedPianoPiece) => {
      pendingTransientFriendScores.set(piece.customId, piece);
      pianoController?.registerTransientCoopPiece(piece);
    },
    capturePianoDuetGuestFrame: () => pianoController?.captureDuetGuestFrameDataUrl() ?? null,
    getHorizontalAprons: () => ({
      left: appliedBubbleLeftLog,
      right: appliedBubbleRightLog,
    }),
    requestLayoutRefresh: () => {
      scheduleAgentBubbleLayout();
      requestAnimationFrame(() => syncWin7OverlayFn?.(false));
    },
    onOpenVisitMenu: () => {
      const visualBounds = fishingController?.isActive()
        ? (fishingController.getVisualHorizontalBounds?.() ?? null)
        : null;
      const navPayload = { tab: 'visit', subtab: 'friends' };
      void invoke('open_context_menu', visualBounds ? { visualBounds } : {})
        .then(() => {
          void emitTo('menu', 'kuro-menu-navigate', navPayload).catch(() => {});
          window.setTimeout(() => {
            void emitTo('menu', 'kuro-menu-navigate', navPayload).catch(() => {});
          }, 220);
        })
        .catch(() => {});
    },
    onOpenContextMenu: () => {
      openContextMenu(window.innerWidth * 0.5, window.innerHeight * 0.5);
    },
    onRequestOpenPianoCoop: (req) => {
      desktopVisit?.clearOutgoingInvite(false);
      const openAndStart = async () => {
        if (privacyActive || isPianoUnsupportedBreedNow()) return;
        const coopSeq = ++pianoCoopLaunchSeq;
        pianoCoopOpening = true;
        syncExclusiveSceneActiveToBackend();
        if (pianoController?.isActive()) {
          pianoController.getPerformance().stopScheduler();
        }

        const hostNick =
          desktopVisit?.getMyNick() || buildHostVisitAppearance().nameTag?.name || '我的猫';
        const peerNick = desktopVisit?.getPeerDisplayNamePublic() || req.peer?.nick || '好友猫';
        const knownTitle =
          pendingTransientFriendScores.get(req.pieceKey)?.title ||
          pianoController?.getCustomPieceByKey(req.pieceKey)?.title;
        const sectionLabel = req.section === 'full' ? '完整版' : '精华版';
        const initialBadge = knownTitle
          ? `${knownTitle} · ${req.lanes}K · ${sectionLabel}`
          : `${hostNick} × ${peerNick} · ${req.lanes}K · ${sectionLabel}`;

        // 0ms silky GPU loading card BEFORE heavy Three.js PianoStage3D + PianoDuetOverlay + synth init!
        coopTransitionOverlay.showLoading({
          game: 'piano',
          title: '双猫钢琴合奏',
          badge: initialBadge,
          subtitle: '正在展开 3D 音乐厅与同步乐谱…',
          progress: 0.18,
          onCancel: () => stopPianoDesktop(),
        });
        if (isTauriRuntime) {
          void getCurrentWindow().show().catch(() => {});
        }

        try {
          await yieldTwoFrames();
          if (coopSeq !== pianoCoopLaunchSeq) return;
          if (privacyActive) {
            stopPianoDesktop();
            return;
          }

          if (!pianoModeActive) {
            await startPianoDesktop(req.pieceKey, { externalCoopLoader: true });
            if (!pianoModeActive && loading3dPromise) {
              await loading3dPromise;
              if (coopSeq !== pianoCoopLaunchSeq) return;
              if (privacyActive) {
                stopPianoDesktop();
                return;
              }
              if (!pianoModeActive) {
                await startPianoDesktop(req.pieceKey, { externalCoopLoader: true });
              }
            }
          }
          if (coopSeq !== pianoCoopLaunchSeq) return;
          if (privacyActive || !pianoModeActive || !pianoController) {
            stopPianoDesktop();
            return;
          }

          for (const piece of pendingTransientFriendScores.values()) {
            pianoController.registerTransientCoopPiece(piece);
          }

          const resolvedTitle =
            pendingTransientFriendScores.get(req.pieceKey)?.title ||
            pianoController.getCustomPieceByKey(req.pieceKey)?.title ||
            pianoController.getSnapshot().pieceTitle ||
            knownTitle ||
            `${hostNick} × ${peerNick}`;
          coopTransitionOverlay.updateLoading(
            '正在布置双猫合奏席位…',
            0.52,
            `${resolvedTitle} · ${req.lanes}K · ${sectionLabel}`,
          );
          await yieldFrame();
          if (coopSeq !== pianoCoopLaunchSeq) return;
          if (privacyActive || !pianoModeActive || !pianoController) {
            stopPianoDesktop();
            return;
          }

          syncPianoDuetPartnerFromVisit();
          coopTransitionOverlay.updateLoading('正在加载同步乐谱与音游轨道…', 0.78);
          await yieldFrame();
          if (coopSeq !== pianoCoopLaunchSeq) return;
          if (privacyActive || !pianoModeActive || !pianoController) {
            stopPianoDesktop();
            return;
          }

          await pianoController.startSyncedCoopRhythm({
            pieceKey: req.pieceKey,
            difficulty: req.difficulty,
            lanes: req.lanes,
            section: req.section,
            waitForSyncStart: req.waitForSyncStart,
          });
        } catch (err) {
          console.error('[KuroCat-PianoCoop] failed to open piano co-op:', err);
          if (coopSeq === pianoCoopLaunchSeq) {
            stopPianoDesktop();
          }
        } finally {
          if (coopSeq === pianoCoopLaunchSeq) {
            pianoCoopOpening = false;
            syncExclusiveSceneActiveToBackend();
          }
        }
      };
      void openAndStart();
    },
    onVisitRoomChanged: (_room: VisitRoomState | null) => {
      syncHostKnittingSuppressionForVisit();
      syncPianoDuetPartnerFromVisit();
      syncActiveVisitCoopAppearances();
      void pushSkillVisitStateSnapshot('', false);
      clearSkillAvatarRetryTimers();
      if (_room) {
        // Re-capture once the peer's skin / independent guest window finishes rendering,
        // with clean belt-and-suspenders retries for slow cold CDN GLB skins (auto-skips once populated).
        skillAvatarRefreshTimer = window.setTimeout(() => {
          skillAvatarRefreshTimer = null;
          void pushSkillVisitStateSnapshot('', true);
        }, 550);
        for (const delayMs of [1600, 3400]) {
          const tid = window.setTimeout(() => {
            const cur = desktopVisit?.getSkillVisitRoom();
            if (cur && !cur.peer.avatarDataUrl) {
              void pushSkillVisitStateSnapshot('', true);
            }
          }, delayMs);
          skillAvatarRetryTimers.push(tid);
        }
      }
    },
    onRemotePluginMessage: (msg) => {
      const pid = typeof msg.pluginId === 'string' ? msg.pluginId : '';
      broadcastSkillHudFromMain({
        type: 'visit-plugin-recv',
        skillId: pid,
        payload: msg,
      });
    },
    onPluginRelayError: (code, msg) => {
      broadcastSkillHudFromMain({
        type: 'visit-plugin-error',
        skillId: '',
        payload: { code, msg },
      });
    },
    onRemotePianoMessage: (msg) => {
      const msgType = typeof msg?.t === 'string' ? msg.t : '';
      if (msgType === 'p_bye' && (pianoCoopOpening || pianoLoadingOverlayActive)) {
        stopPianoDesktop(false, true);
        showUpdateToast('🚪 好友已结束双猫音游，回到串门模式啦~', {
          autoHideMs: 3600,
          kind: 'transient',
        });
        return;
      }
      pianoController?.handleRemotePianoMessage(msg);
    },
      });
      desktopVisit = mgr;
      while (pendingEarlyVisitCommands.length > 0) {
        const queued = pendingEarlyVisitCommands.shift();
        mgr.handleExternalCommand(queued);
      }
      return mgr;
    })
    .catch((err) => {
      if (desktopVisitInitPromise === initPromise) {
        desktopVisitInitPromise = null;
      }
      throw err;
    });
  desktopVisitInitPromise = initPromise;
  return initPromise;
}

function syncPianoDuetPartnerFromVisit(): void {
  if (!pianoController) return;
  const room = desktopVisit?.getRoom() ?? null;
  if (!room) {
    pianoController.setDuetPartner(null);
    return;
  }
  pianoController.setDuetPartner({
    uid: room.peer.uid,
    nick: room.peer.nick,
    breed: room.peer.breed,
    role: room.role,
    demoMode: desktopVisit?.isDemoMode() ?? false,
    appearance: desktopVisit?.getPeerAppearance() ?? null,
  });
}

function buildPianoCallbacks(): DesktopPianoCallbacks {
  return {
    onExitRequested: () => stopPianoDesktop(),
    onDragWindowRequested: () => requestFishingWindowDrag?.(),
    isSoundMuted: () => Boolean(settings.soundMuted),
    getSoundVolume: () => normalizeVolume(settings.soundVolume),
    isPrivacyActive: () => privacyActive,
    getCurrentBreedId: () => settings.catBreed || 'black',
    getCurrentBreedLabel: () => {
      const activeCat = catList.find((c) => c.id === settings.catBreed);
      return activeCat
        ? localizeBreedName(activeCat.id, activeCat.name, activeCat.builtin)
        : settings.catBreed || 'KuroCat';
    },
    getHostNick: () => {
      const visitNick = desktopVisit?.getMyNick()?.trim();
      if (visitNick) return visitNick;
      const appName = buildHostVisitAppearance().nameTag?.name?.trim();
      if (appName) return appName;
      const activeCat = catList.find((c) => c.id === settings.catBreed);
      return activeCat
        ? localizeBreedName(activeCat.id, activeCat.name, activeCat.builtin)
        : '我的猫';
    },
    getHostEngine3D: () => (active3d && engine3d ? engine3d : null),
    captureHostRawFrameDataUrl: () => (active3d && engine3d ? engine3d.captureFrameDataUrl() : null),
    onSnapshotChange: () => {
      if (pianoModeActive) broadcastPianoState();
      syncPianoRhythmKeyboardCapture();
      syncPianoNeckAccessories(false);
      syncPianoTopBarFit();
      scheduleAgentBubbleLayout();
      requestAnimationFrame(() => {
        syncPianoTopBarFit();
        syncWin7OverlayFn?.(false);
      });
    },
    onLayoutChange: () => {
      syncPianoRhythmKeyboardCapture();
      syncTopInteractiveBannerState();
      syncPianoTopBarFit();
      scheduleAgentBubbleLayout();
      requestAnimationFrame(() => {
        syncPianoTopBarFit();
        syncWin7OverlayFn?.(false);
      });
    },
    onDuetRelayOut: (msg) => {
      desktopVisit?.sendPianoRelay(msg);
    },
    onPartnerExitedCoop: () => {
      stopPianoDesktop(false, true);
      showUpdateToast('🚪 好友已结束双猫音游，回到串门模式啦~', {
        autoHideMs: 3600,
        kind: 'transient',
      });
    },
    getServerNowMs: () => desktopVisit?.getServerNowMs() ?? Date.now(),
  };
}

async function ensurePianoController3D(): Promise<DesktopPianoController | null> {
  if (!engine3d || !pianoRhythmCanvasEl || !pianoTopBarEl) return null;
  if (pianoController && pianoControllerKind === '3d' && pianoControllerEngine === engine3d) {
    return pianoController;
  }
  if (pianoController) {
    disposePianoController();
  }
  flushDeferredPianoDisposals(false);
  if (!pianoLoading3dPromise) {
    const targetEngine = engine3d;
    pianoLoading3dPromise = Promise.all([
      import('./piano/catPianoDesktop'),
      import('./piano/pianoStage3d'),
    ])
      .then(([{ DesktopPianoController }, { PianoStage3D }]) => {
        if (!engine3d || engine3d !== targetEngine || engine3d.isContextLost()) {
          return null;
        }
        const ctrl = new DesktopPianoController(
          {
            kind: '3d',
            canvas: canvas3d,
            createStage: (perf) => new PianoStage3D(targetEngine, canvas3d, perf),
          },
          pianoRhythmCanvasEl,
          pianoTopBarEl,
          buildPianoCallbacks(),
        );
        pianoController = ctrl;
        pianoControllerKind = '3d';
        pianoControllerEngine = targetEngine;
        if (latestMcpPianoScores.length > 0) {
          ctrl.applyStoredMcpScores(latestMcpPianoScores);
        }
        for (const piece of pendingTransientFriendScores.values()) {
          ctrl.registerTransientCoopPiece(piece);
        }
        return ctrl;
      })
      .catch((err) => {
        console.error('[KuroCat-Piano] failed to load 3D desktop piano module:', err);
        return null;
      })
      .finally(() => {
        pianoLoading3dPromise = null;
      });
  }
  return await pianoLoading3dPromise;
}

async function ensurePianoController2D(): Promise<DesktopPianoController | null> {
  if (!engine || !pianoRhythmCanvasEl || !pianoTopBarEl) return null;
  if (pianoController && pianoControllerKind === '2d' && pianoControllerEngine === engine) {
    return pianoController;
  }
  if (pianoController) {
    disposePianoController();
  }
  flushDeferredPianoDisposals(false);
  if (!pianoLoading2dPromise) {
    const targetEngine = engine;
    pianoLoading2dPromise = Promise.all([
      import('./piano/catPianoDesktop'),
      import('./piano/pianoStage2d'),
    ])
      .then(([{ DesktopPianoController }, { PianoStage2D }]) => {
        if (!engine || engine !== targetEngine) {
          return null;
        }
        const ctrl = new DesktopPianoController(
          {
            kind: '2d',
            canvas,
            createStage: (perf) => new PianoStage2D(targetEngine, canvas, perf),
          },
          pianoRhythmCanvasEl,
          pianoTopBarEl,
          buildPianoCallbacks(),
        );
        pianoController = ctrl;
        pianoControllerKind = '2d';
        pianoControllerEngine = targetEngine;
        if (latestMcpPianoScores.length > 0) {
          ctrl.applyStoredMcpScores(latestMcpPianoScores);
        }
        for (const piece of pendingTransientFriendScores.values()) {
          ctrl.registerTransientCoopPiece(piece);
        }
        return ctrl;
      })
      .catch((err) => {
        console.error('[KuroCat-Piano] failed to load 2D desktop piano module:', err);
        return null;
      })
      .finally(() => {
        pianoLoading2dPromise = null;
      });
  }
  return await pianoLoading2dPromise;
}

async function startPianoDesktop(
  preferredPieceKey?: string,
  options?: { externalCoopLoader?: boolean },
): Promise<void> {
  if (isMultiplayerVisitBlockingSolo() && !options?.externalCoopLoader && !pianoCoopOpening) {
    pianoPendingStart = false;
    pianoPendingPieceKey = undefined;
    desktopVisit?.notifySoloBlockedInVisit?.('钢琴厅');
    syncExclusiveSceneActiveToBackend();
    return;
  }
  if (privacyActive || isPianoUnsupportedBreedNow()) {
    syncExclusiveSceneActiveToBackend();
    return;
  }
  const ownSoloLoader = !options?.externalCoopLoader && !pianoCoopOpening && !pianoModeActive;
  const deferScheduler = Boolean(options?.externalCoopLoader || pianoCoopOpening);
  closeContextMenu();
  hideNightLampClosePillImmediate();
  syncNightLampHitRectToBackend(true);
  engine3d?.cancelHandover();
  if (tailPickerOpen) closeTailPicker();
  if (treatModeActive) cleanupTreatModeDesktop(true);
  if (activeVisitCoopGame || visitCoopLoadingGame) stopVisitCoopDesktop();
  if (fishingSnapshot.active) stopFishingDesktop();
  if (cafeModeActive) stopCafeDesktop();
  if (teaserWandSnapshot.active || teaserWandController?.isActive()) {
    stopTeaserWandDesktop('switch_mode');
  }
  const launchSeq = ++exclusiveModeLaunchSeq;
  if (
    currentPeekEdge !== 'none' ||
    (engine?.getPeekEdge() ?? 'none') !== 'none' ||
    (engine3d?.getPeekEdge() ?? 'none') !== 'none'
  ) {
    setAllPeekEdge('none');
    scheduleAgentBubbleLayout();
    void invoke('set_peek_edge', { edge: 'none' }).catch(() => {});
  }

  const cleanupSoloLoaderOnAbort = () => {
    if (!ownSoloLoader) return;
    pianoLoadingOverlayActive = false;
    if (coopTransitionOverlay.getCurrentGame() === 'piano') {
      coopTransitionOverlay.hide(true);
    }
    syncExclusiveSceneActiveToBackend();
  };

  if (ownSoloLoader) {
    pianoLoadingOverlayActive = true;
    syncExclusiveSceneActiveToBackend();
    if (coopTransitionOverlay.isVisible() && coopTransitionOverlay.getCurrentGame() === 'piano') {
      coopTransitionOverlay.updateLoading('正在布置三角钢琴舞台…', 0.45);
    } else {
      coopTransitionOverlay.showLoading({
        game: 'piano',
        title: 'KuroCat 钢琴厅',
        subtitle: '正在调音三角钢琴…',
        progress: 0.25,
        onCancel: () => stopPianoDesktop(),
      });
    }
    if (isTauriRuntime) {
      void getCurrentWindow().show().catch(() => {});
    }
    await yieldTwoFrames();
    if (
      launchSeq !== exclusiveModeLaunchSeq ||
      privacyActive ||
      (ownSoloLoader && isMultiplayerVisitBlockingSolo()) ||
      isPianoUnsupportedBreedNow() ||
      fishingSnapshot.active ||
      cafeModeActive ||
      treatModeActive ||
      tailPickerOpen
    ) {
      cleanupSoloLoaderOnAbort();
      return;
    }
  }

  const use3d = wants3DNow();
  if (use3d) {
    if (!engine3d || !active3d) {
      if (ownSoloLoader) {
        coopTransitionOverlay.updateLoading('正在唤醒 3D 舞台引擎…', 0.36);
      }
      pianoPendingStart = true;
      pianoPendingPieceKey = preferredPieceKey;
      activateRenderEngine();
      return;
    }
    ensureWardrobeAssetsLoaded();
    syncEngine3DState();
    const ctrl = await ensurePianoController3D();
    if (
      launchSeq !== exclusiveModeLaunchSeq ||
      privacyActive ||
      (ownSoloLoader && isMultiplayerVisitBlockingSolo()) ||
      isPianoUnsupportedBreedNow() ||
      fishingSnapshot.active ||
      cafeModeActive ||
      treatModeActive ||
      tailPickerOpen ||
      !ctrl ||
      !engine3d ||
      !active3d
    ) {
      pianoPendingStart = false;
      pianoPendingPieceKey = undefined;
      cleanupSoloLoaderOnAbort();
      syncExclusiveSceneActiveToBackend();
      return;
    }
    if (ownSoloLoader) {
      coopTransitionOverlay.updateLoading('正在展开演奏厅与乐谱…', 0.72);
      await yieldFrame();
      if (
        launchSeq !== exclusiveModeLaunchSeq ||
        privacyActive ||
        isMultiplayerVisitBlockingSolo() ||
        isPianoUnsupportedBreedNow() ||
        fishingSnapshot.active ||
        cafeModeActive ||
        treatModeActive ||
        tailPickerOpen ||
        !engine3d ||
        !active3d
      ) {
        pianoPendingStart = false;
        pianoPendingPieceKey = undefined;
        cleanupSoloLoaderOnAbort();
        return;
      }
    }
    pianoPendingStart = false;
    pianoPendingPieceKey = undefined;
    pianoLoadingOverlayActive = false;
    pianoModeActive = true;
    if (isTauriRuntime) {
      void getCurrentWindow().show().catch(() => {});
    }
    syncExclusiveSceneActiveToBackend();
    ensureWardrobeAssetsLoaded();
    syncEngine3DState();
    ctrl.start(preferredPieceKey, deferScheduler ? { deferScheduler: true } : undefined);
    syncPianoDuetPartnerFromVisit();
    desktopVisit?.onStageLayoutUpdated();
    syncPianoNeckAccessories(true);
    broadcastPianoState();
    agentCompanion.syncExternalActivityState();
    syncSantaHatBubbleUI();
    scheduleAgentBubbleLayout();
    if (ownSoloLoader) {
      coopTransitionOverlay.updateLoading('三角钢琴准备就绪 ♪', 1);
      await yieldTwoFrames();
      if (
        launchSeq === exclusiveModeLaunchSeq &&
        coopTransitionOverlay.getCurrentGame() === 'piano' &&
        ctrl.getCurrentPlayMode() !== 'rhythm'
      ) {
        coopTransitionOverlay.hide(false);
      }
    }
    return;
  }

  // Native pure-2D Piano path (all 2D cats, DaFeiYu, Win7 ULW, WebGL fallback, `?mode=2d&piano=1`)
  if (active3d || !engine) {
    if (ownSoloLoader) {
      coopTransitionOverlay.updateLoading('正在唤醒 2D 舞台引擎…', 0.42);
    }
    activateRenderEngine();
    const loaded = await ensureEngine2D();
    if (
      launchSeq !== exclusiveModeLaunchSeq ||
      privacyActive ||
      (ownSoloLoader && isMultiplayerVisitBlockingSolo()) ||
      isPianoUnsupportedBreedNow() ||
      fishingSnapshot.active ||
      cafeModeActive ||
      treatModeActive ||
      tailPickerOpen ||
      !loaded ||
      wants3DNow()
    ) {
      pianoPendingStart = false;
      pianoPendingPieceKey = undefined;
      cleanupSoloLoaderOnAbort();
      syncExclusiveSceneActiveToBackend();
      return;
    }
    canvas3d.classList.add('hidden');
    canvas.classList.remove('hidden');
    syncEngine2DState();
    loaded.start();
  }
  const ctrl2d = await ensurePianoController2D();
  if (
    launchSeq !== exclusiveModeLaunchSeq ||
    privacyActive ||
    (ownSoloLoader && isMultiplayerVisitBlockingSolo()) ||
    isPianoUnsupportedBreedNow() ||
    fishingSnapshot.active ||
    cafeModeActive ||
    treatModeActive ||
    tailPickerOpen ||
    !ctrl2d ||
    !engine ||
    active3d
  ) {
    pianoPendingStart = false;
    pianoPendingPieceKey = undefined;
    cleanupSoloLoaderOnAbort();
    syncExclusiveSceneActiveToBackend();
    return;
  }
  if (ownSoloLoader) {
    coopTransitionOverlay.updateLoading('正在展开演奏厅与乐谱…', 0.76);
    await yieldFrame();
    if (
      launchSeq !== exclusiveModeLaunchSeq ||
      privacyActive ||
      isMultiplayerVisitBlockingSolo() ||
      isPianoUnsupportedBreedNow() ||
      fishingSnapshot.active ||
      cafeModeActive ||
      treatModeActive ||
      tailPickerOpen ||
      !engine ||
      active3d
    ) {
      pianoPendingStart = false;
      pianoPendingPieceKey = undefined;
      cleanupSoloLoaderOnAbort();
      return;
    }
  }
  pianoPendingStart = false;
  pianoPendingPieceKey = undefined;
  pianoLoadingOverlayActive = false;
  pianoModeActive = true;
  if (isTauriRuntime) {
    void getCurrentWindow().show().catch(() => {});
  }
  syncExclusiveSceneActiveToBackend();
  ctrl2d.start(preferredPieceKey, deferScheduler ? { deferScheduler: true } : undefined);
  syncPianoDuetPartnerFromVisit();
  desktopVisit?.onStageLayoutUpdated();
  syncPianoNeckAccessories(true);
  broadcastPianoState();
  agentCompanion.syncExternalActivityState();
  syncSantaHatBubbleUI();
  scheduleAgentBubbleLayout();
  requestAnimationFrame(() => syncWin7OverlayFn?.(false));
  if (ownSoloLoader) {
    coopTransitionOverlay.updateLoading('三角钢琴准备就绪 ♪', 1);
    await yieldTwoFrames();
    if (
      launchSeq === exclusiveModeLaunchSeq &&
      coopTransitionOverlay.getCurrentGame() === 'piano' &&
      ctrl2d.getCurrentPlayMode() !== 'rhythm'
    ) {
      coopTransitionOverlay.hide(false);
    }
  }
}

// Lazy-loaded Three.js 3D engine (NEVER imported when user stays in 2D mode -> +0 MB overhead!)
let engine3d: KuroCatEngine3D | null = null;
let loading3dPromise: Promise<void> | null = null;
let dispose3dTimer: number | null = null;
const IDLE_3D_DISPOSE_MS = 8000;
let webgl3dUnavailable = false;
let webglContextLostRecoveryAttempts = 0;
let webglContextLostRecoveryTimer: number | null = null;
let deferred3DRecoveryPending = false;
const WEBGL_RECOVERY_BACKOFF_MS = [500, 1500, 3000, 6000] as const;

function scheduleDeferred3DRecovery(delayMs: number): void {
  if (webglContextLostRecoveryTimer !== null) {
    window.clearTimeout(webglContextLostRecoveryTimer);
    webglContextLostRecoveryTimer = null;
  }
  webglContextLostRecoveryTimer = window.setTimeout(() => {
    webglContextLostRecoveryTimer = null;
    if (gameActive || gpuEcoActive || displaySleeping) {
      deferred3DRecoveryPending = true;
      return;
    }
    if (wants3DNow() && !engine3d && !loading3dPromise) {
      activateRenderEngine();
    }
  }, delayMs);
}
let isWin7Ulw = false;
let lastPadPoints: readonly PadPoint[] = [];
let padUnavailable = false;
let active3d = false;
let privacyActive = false;
let gameActive = false;
let gpuEcoActive = false;
let tabletActive = false;
let gamepadActive = false;

const MIN_BUBBLE_STAGE_W_LOG = 280;

type BubbleHeadroomInsets = {
  top: number;
  left: number;
  right: number;
  epoch?: number;
  stale?: boolean;
  baseWidth?: number;
  baseHeight?: number;
};
type BubbleHeadroomRequest = { top: number; horiz: number };

let appliedBubbleHeadroomLog = 0;
let appliedBubbleLeftLog = 0;
let appliedBubbleRightLog = 0;
let canonicalBaseStageW = 0;
let canonicalBaseStageH = 0;
let bubbleHeadroomEpoch = 0;
let lastBubbleReqTop = 0;
let lastBubbleReqHoriz = 0;
let lastClampedReqTop = 0;
let lastClampedReqHoriz = 0;
let bubbleHeadroomInFlight = false;
let pendingResizeAfterHeadroom = false;
let awaitingHeadroomWmSize = false;
let headroomWmSizeTimer: number | null = null;
let bubbleHeadroomQueuedReq: BubbleHeadroomRequest | null = null;
let bubbleHeadroomShrinkTimer: number | null = null;
let bubbleLayoutRafId: number | null = null;
let bubbleViewportSettleTimer: number | null = null;

function scheduleBubbleViewportSettleCheck(): void {
  if (bubbleViewportSettleTimer !== null) {
    window.clearTimeout(bubbleViewportSettleTimer);
    bubbleViewportSettleTimer = null;
  }
  requestAnimationFrame(() => {
    if (bubbleHeadroomInFlight) return;
    applyAgentBubbleStackPosition();
    syncAskBubbleHitRectToBackend();
    const expectedH = getPetStageHeight() + appliedBubbleHeadroomLog;
    if (appliedBubbleHeadroomLog > 0 && Math.abs(window.innerHeight - expectedH) > 2) {
      bubbleViewportSettleTimer = window.setTimeout(() => {
        bubbleViewportSettleTimer = null;
        if (!bubbleHeadroomInFlight) {
          applyAgentBubbleStackPosition();
          syncAskBubbleHitRectToBackend();
        }
      }, 64);
    }
  });
}

function isBubbleHeadroomActiveOrInFlight(): boolean {
  return (
    bubbleHeadroomInFlight ||
    appliedBubbleHeadroomLog > 0 ||
    appliedBubbleLeftLog > 0 ||
    appliedBubbleRightLog > 0
  );
}

function updateCanonicalBaseStage(baseWidth?: number, baseHeight?: number): void {
  if (typeof baseWidth === 'number' && Number.isFinite(baseWidth) && baseWidth > 0) {
    canonicalBaseStageW = Math.max(1, Math.round(baseWidth));
  }
  if (typeof baseHeight === 'number' && Number.isFinite(baseHeight) && baseHeight > 0) {
    canonicalBaseStageH = Math.max(1, Math.round(baseHeight));
  }
}

function syncBubblePadCssFromApplied(): void {
  if (appliedBubbleLeftLog > 0 || appliedBubbleRightLog > 0) {
    document.documentElement.style.setProperty('--bubble-pad-left', `${appliedBubbleLeftLog}px`);
    document.documentElement.style.setProperty('--bubble-pad-right', `${appliedBubbleRightLog}px`);
  } else {
    document.documentElement.style.removeProperty('--bubble-pad-left');
    document.documentElement.style.removeProperty('--bubble-pad-right');
  }
}

/**
 * Syncs `--bubble-headroom` and `--bubble-pad-left/right` from Rust-applied insets, clamped
 * strictly against the real extra viewport space (`window.innerHeight - canonicalBaseStageH`,
 * `window.innerWidth - canonicalBaseStageW`). Guarantees `.pet-stage` (`calc(100vh - headroom)`)
 * can NEVER shrink the pet if WebView2 lags behind native `WM_SIZE` or OS clamps the window.
 */
function syncBubbleInsetsCssClampedToViewport(): void {
  let effTop = appliedBubbleHeadroomLog;
  if (effTop > 0 && canonicalBaseStageH > 0 && window.innerHeight > 0) {
    const actualExtraH = Math.max(0, Math.round(window.innerHeight - canonicalBaseStageH));
    if (actualExtraH < effTop - 2) {
      effTop = actualExtraH;
    }
  }
  document.documentElement.style.setProperty('--bubble-headroom', `${effTop}px`);

  const appliedHoriz = appliedBubbleLeftLog + appliedBubbleRightLog;
  if (appliedHoriz > 0) {
    let effLeft = appliedBubbleLeftLog;
    let effRight = appliedBubbleRightLog;
    if (canonicalBaseStageW > 0 && window.innerWidth > 0) {
      const actualExtraW = Math.max(0, Math.round(window.innerWidth - canonicalBaseStageW));
      if (actualExtraW < appliedHoriz - 2) {
        const ratio = appliedBubbleLeftLog / appliedHoriz;
        effLeft = Math.round(actualExtraW * ratio);
        effRight = Math.max(0, actualExtraW - effLeft);
      }
    }
    document.documentElement.style.setProperty('--bubble-pad-left', `${effLeft}px`);
    document.documentElement.style.setProperty('--bubble-pad-right', `${effRight}px`);
  } else {
    document.documentElement.style.removeProperty('--bubble-pad-left');
    document.documentElement.style.removeProperty('--bubble-pad-right');
  }
}

/**
 * Mirrors Rust `compute_horizontal_extension` (symmetric split with bezel spill) so in-flight
 * CSS `--bubble-pad-left` matches Rust's exact `left / (left + right)` ratio even when parked
 * against the right/left screen bezel (#232).
 */
function estimateInFlightLeftRatio(baseStageW: number, requestedHoriz: number): number {
  if (requestedHoriz <= 0 || typeof window === 'undefined' || !window.screen) {
    return 0.5;
  }
  const scr = window.screen as Screen & { availLeft?: number };
  const winLeft = Number.isFinite(window.screenX) ? window.screenX : NaN;
  const availLeft =
    typeof scr.availLeft === 'number' && Number.isFinite(scr.availLeft) ? scr.availLeft : 0;
  const availWidth =
    Number.isFinite(scr.availWidth) && scr.availWidth > 0 ? scr.availWidth : NaN;
  if (!Number.isFinite(winLeft) || !Number.isFinite(availWidth)) {
    return 0.5;
  }
  const workLeft = availLeft;
  const workRight = availLeft + availWidth;
  if (winLeft + baseStageW < workLeft - 2 || winLeft > workRight + 2) {
    return 0.5;
  }
  const petLeft = winLeft + appliedBubbleLeftLog;
  const availL = Math.max(0, petLeft - workLeft);
  const availR = Math.max(0, workRight - (petLeft + baseStageW));
  const total = Math.min(requestedHoriz, availL + availR);
  if (total <= 0) {
    return 0.5;
  }
  const idealLeft = total / 2;
  const idealRight = total - idealLeft;
  let estLeft: number;
  if (idealLeft > availL) {
    estLeft = availL;
  } else if (idealRight > availR) {
    const estRight = availR;
    estLeft = Math.min(total - estRight, availL);
  } else {
    estLeft = idealLeft;
  }
  const ratio = estLeft / total;
  return Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0.5;
}

function setInFlightBubblePadLeft(baseStageW: number, ratio: number): void {
  if (ratio <= 0.001) {
    document.documentElement.style.setProperty('--bubble-pad-left', '0px');
  } else if (ratio >= 0.999) {
    document.documentElement.style.setProperty(
      '--bubble-pad-left',
      `calc(100vw - ${baseStageW}px)`,
    );
  } else {
    document.documentElement.style.setProperty(
      '--bubble-pad-left',
      `calc((100vw - ${baseStageW}px) * ${ratio.toFixed(6)})`,
    );
  }
}

function clearHeadroomWmSizeWait(): void {
  awaitingHeadroomWmSize = false;
  if (headroomWmSizeTimer !== null) {
    window.clearTimeout(headroomWmSizeTimer);
    headroomWmSizeTimer = null;
  }
}

function clearTransientStageLocks(): void {
  document.documentElement.style.removeProperty('--pet-stage-h');
  document.documentElement.style.removeProperty('--bubble-stage-w');
}

function resetBubbleHeadroomCss(nextEpoch?: number): void {
  clearHeadroomWmSizeWait();
  if (typeof nextEpoch === 'number' && Number.isFinite(nextEpoch) && nextEpoch > bubbleHeadroomEpoch) {
    bubbleHeadroomEpoch = nextEpoch;
  } else {
    bubbleHeadroomEpoch += 1;
  }
  appliedBubbleHeadroomLog = 0;
  appliedBubbleLeftLog = 0;
  appliedBubbleRightLog = 0;
  canonicalBaseStageW = 0;
  canonicalBaseStageH = 0;
  lastBubbleReqTop = 0;
  lastBubbleReqHoriz = 0;
  lastClampedReqTop = 0;
  lastClampedReqHoriz = 0;
  bubbleHeadroomQueuedReq = null;
  if (bubbleHeadroomShrinkTimer !== null) {
    window.clearTimeout(bubbleHeadroomShrinkTimer);
    bubbleHeadroomShrinkTimer = null;
  }
  if (bubbleViewportSettleTimer !== null) {
    window.clearTimeout(bubbleViewportSettleTimer);
    bubbleViewportSettleTimer = null;
  }
  document.documentElement.style.setProperty('--bubble-headroom', '0px');
  document.documentElement.style.removeProperty('--bubble-pad-left');
  document.documentElement.style.removeProperty('--bubble-pad-right');
  clearTransientStageLocks();
}

function applyBubbleHeadroomSync(raw: BubbleHeadroomInsets | null): void {
  if (!raw || typeof raw !== 'object' || raw.stale) return;
  const nextEpoch = typeof raw.epoch === 'number' && Number.isFinite(raw.epoch) ? raw.epoch : 0;
  if (nextEpoch < bubbleHeadroomEpoch) return;

  const nextTop = Number.isFinite(raw.top) && raw.top > 0 ? raw.top : 0;
  const nextLeft = Number.isFinite(raw.left) && raw.left > 0 ? raw.left : 0;
  const nextRight = Number.isFinite(raw.right) && raw.right > 0 ? raw.right : 0;

  const insetsChanged =
    Math.abs(nextTop - appliedBubbleHeadroomLog) > 0.01 ||
    Math.abs(nextLeft - appliedBubbleLeftLog) > 0.01 ||
    Math.abs(nextRight - appliedBubbleRightLog) > 0.01;

  const epochAdvanced = nextEpoch > bubbleHeadroomEpoch;
  bubbleHeadroomEpoch = nextEpoch;
  appliedBubbleHeadroomLog = nextTop;
  appliedBubbleLeftLog = nextLeft;
  appliedBubbleRightLog = nextRight;
  lastBubbleReqTop = Math.round(nextTop);
  lastBubbleReqHoriz = Math.round(nextLeft + nextRight);
  lastClampedReqTop = 0;
  lastClampedReqHoriz = 0;
  if (epochAdvanced) {
    bubbleHeadroomQueuedReq = null;
  }
  if (nextTop <= 0 && nextLeft <= 0 && nextRight <= 0 && bubbleHeadroomShrinkTimer !== null) {
    window.clearTimeout(bubbleHeadroomShrinkTimer);
    bubbleHeadroomShrinkTimer = null;
  }
  updateCanonicalBaseStage(raw.baseWidth, raw.baseHeight);

  clearHeadroomWmSizeWait();
  syncBubbleInsetsCssClampedToViewport();
  clearTransientStageLocks();
  if (insetsChanged) {
    engine?.resize();
    engine3d?.resize();
    desktopVisit?.onStageLayoutUpdated();
    refreshNightLampOverlayAndHitRect();
    syncCompanionGiftHitRectToBackend();
    syncAskBubbleHitRectToBackend();
    if (pianoModeActive) {
      syncPianoTopBarFit();
      pianoController?.syncLayoutMetrics();
    }
  }
  applyAgentBubbleStackPosition();
}

function getPetStageHeight(): number {
  if (!isBubbleHeadroomActiveOrInFlight()) {
    if (window.innerHeight > 0) {
      canonicalBaseStageH = Math.max(1, Math.round(window.innerHeight));
    }
    const raw = petStageEl?.clientHeight
      ? Math.min(petStageEl.clientHeight, window.innerHeight)
      : Math.max(1, Math.round(window.innerHeight));
    return Math.max(1, raw);
  }
  if (canonicalBaseStageH > 0) {
    return canonicalBaseStageH;
  }
  const insetDerived = Math.max(1, Math.round(window.innerHeight - appliedBubbleHeadroomLog));
  const raw = petStageEl?.clientHeight ? Math.min(petStageEl.clientHeight, window.innerHeight) : insetDerived;
  return Math.max(1, raw);
}

function getPetStageWidth(): number {
  if (!isBubbleHeadroomActiveOrInFlight()) {
    const handoverActive = Boolean(document.documentElement.style.getPropertyValue('--pet-stage-w'));
    if (!handoverActive && window.innerWidth > 0) {
      canonicalBaseStageW = Math.max(1, Math.round(window.innerWidth));
    }
    const raw = petStageEl?.clientWidth
      ? Math.min(petStageEl.clientWidth, window.innerWidth)
      : Math.max(1, Math.round(window.innerWidth));
    return Math.max(1, raw);
  }
  if (canonicalBaseStageW > 0) {
    return canonicalBaseStageW;
  }
  const insetDerived = Math.max(
    1,
    Math.round(window.innerWidth - appliedBubbleLeftLog - appliedBubbleRightLog),
  );
  const raw = petStageEl?.clientWidth ? Math.min(petStageEl.clientWidth, window.innerWidth) : insetDerived;
  return Math.max(1, raw);
}

function getActiveBubbleHeadwearTier(): AgentBubbleHeadwearTier {
  const breedId = settings.catBreed;
  if (isGoldenCrownActive()) {
    return 'crown';
  }
  if (isSantaHatActive()) {
    return 'hat';
  }
  if (isPlazaAccessorySlotSupportedForBreed(breedId, 'headTop')) {
    const lo = getEffectiveWardrobeLoadout();
    const headId = lo.headTop;
    const headTf = lo.transforms?.headTop;
    const boosted = Boolean(headTf && ((headTf.scale ?? 1) > 1.25 || (headTf.y ?? 0) > 0.25));
    if (
      headId === 'witch-hat' ||
      headId === 'chef-hat' ||
      headId === 'halo' ||
      lo.communitySlotAccessories?.headTop?.spec ||
      lo.communitySlotMeta?.headTop
    ) {
      return 'tall';
    }
    if (headId || lo.customSlotAccessories?.headTop?.dataUrl || lo.customSlotMeta?.headTop) {
      return boosted ? 'tall' : 'hat';
    }
  }
  if (!isNonCatBreedId(breedId) && Boolean(fishingController?.isActive() || fishingSnapshot.active)) {
    return 'hat';
  }
  return 'none';
}

function getActiveBubbleSkinProfile(): AgentBubbleSkinProfile {
  const breedId = settings.catBreed || 'black';
  if (isNonCatBreedId(breedId)) {
    return 'cat';
  }
  const entry = wardrobeState.importedSkins.find((s) => s.id === breedId);
  if (active3d && engine3d) {
    if (
      getActivePlaza3DCharacter() ||
      entry?.hasProcedural3D ||
      entry?.hasGlb3D ||
      entry?.characterKind === 'procedural_3d' ||
      entry?.characterKind === 'glb_3d'
    ) {
      return 'plaza_3d';
    }
    return 'cat';
  }
  if (getActivePlazaSprite2D() || entry?.hasSprite2D || entry?.characterKind === 'sprite_2d') {
    return 'plaza_sprite_2d';
  }
  return 'cat';
}

function applyAgentBubbleStackPosition(): {
  neededHeadroomLog: number;
  neededHorizLog: number;
  visible: boolean;
} {
  if (!overheadStackEl && !agentBubbleEl && !santaHatBubbleEl && !companionBubbleEl) {
    return { neededHeadroomLog: 0, neededHorizLog: 0, visible: false };
  }
  const peek = currentPeekEdge;
  if (overheadStackEl) overheadStackEl.dataset.peek = peek;
  if (agentBubbleEl) agentBubbleEl.dataset.peek = peek;
  if (santaHatBubbleEl) santaHatBubbleEl.dataset.peek = peek;
  if (companionBubbleEl) companionBubbleEl.dataset.peek = peek;

  const stageH = getPetStageHeight();
  const stageW = getPetStageWidth();
  const skinProfile = getActiveBubbleSkinProfile();
  const anchor = computeAgentBubbleAnchor({
    stageHeight: stageH,
    peekEdge: peek,
    is3D: Boolean(active3d && engine3d),
    keyboardLayout: settings.keyboardLayout,
    headphonesOn:
      isNonCatBreedId(settings.catBreed) || skinProfile !== 'cat' ? false : shouldWearHeadphonesNow(),
    catBreed: settings.catBreed,
    headwear: getActiveBubbleHeadwearTier(),
    skinProfile,
  });

  const askVisible = Boolean(
    !privacyActive && askBubbleEl && !askBubbleEl.classList.contains('hidden'),
  );
  const agentVisible = Boolean(
    !privacyActive &&
      agentBubbleEl &&
      !agentBubbleEl.classList.contains('hidden') &&
      agentCompanion.getActiveSessionCount() > 0,
  );
  const skillVisible = Boolean(
    !privacyActive &&
      skillBubbleLaneEl &&
      !skillBubbleLaneEl.classList.contains('hidden') &&
      overheadSkillBubbles.isVisible(),
  );
  const companionVisible = Boolean(
    !privacyActive && companionBubbleEl && !companionBubbleEl.classList.contains('hidden'),
  );
  const santaVisible = Boolean(
    !privacyActive && santaHatBubbleEl && !santaHatBubbleEl.classList.contains('hidden'),
  );
  const toastVisible = Boolean(
    !privacyActive && updateToastEl && !updateToastEl.classList.contains('hidden'),
  );
  const dockInOverheadVisible = Boolean(
    !privacyActive &&
      skillDockEl &&
      overheadStackEl &&
      skillDockEl.parentElement === overheadStackEl &&
      !skillDockEl.classList.contains('hidden'),
  );
  const visible =
    askVisible ||
    agentVisible ||
    skillVisible ||
    companionVisible ||
    santaVisible ||
    toastVisible ||
    dockInOverheadVisible;

  // Speech-bubble tail triangle only appears when that speech bubble is the lowest visible item in the stack
  if (companionBubbleEl) {
    companionBubbleEl.dataset.stacked =
      askVisible || agentVisible || skillVisible || dockInOverheadVisible ? 'above' : 'solo';
  }
  if (santaHatBubbleEl) {
    santaHatBubbleEl.dataset.stacked =
      askVisible || agentVisible || skillVisible || companionVisible || dockInOverheadVisible
        ? 'above'
        : 'solo';
  }

  if (overheadStackEl) {
    overheadStackEl.classList.toggle('hidden', !visible);
  }

  const lowestHasTail =
    !dockInOverheadVisible &&
    !askVisible &&
    !agentVisible &&
    !skillVisible &&
    (companionVisible || santaVisible);
  const tailPx = lowestHasTail ? 6 : 0;
  const currentRenderedStackH = visible && overheadStackEl ? Math.ceil(overheadStackEl.offsetHeight) : 0;
  const currentAgentRenderedH =
    agentVisible && agentBubbleEl ? Math.ceil(agentBubbleEl.offsetHeight) : 0;
  const naturalAgentH = agentVisible ? agentCompanion.measureNaturalHeight() : 0;
  const measuredStackH =
    visible && naturalAgentH > currentAgentRenderedH
      ? currentRenderedStackH + (naturalAgentH - currentAgentRenderedH)
      : currentRenderedStackH;
  const totalStackH = measuredStackH + tailPx;
  const topMargin = 8;

  // In Piano Rhythm Mode, lift `#piano-top-bar` + `.kc-piano-rhythm-bar` COMPLETELY ABOVE `#pet-stage`
  // into KuroCat's native upward headroom apron so the two bars NEVER cover the cat's ears or head!
  // Any visible `#overhead-stack` (Antigravity thinking bubble, update toast) then stacks cleanly above `#piano-top-bar`.
  const pianoBarVisible = Boolean(
    pianoModeActive && pianoTopBarEl && !pianoTopBarEl.classList.contains('hidden'),
  );
  const pianoRhythmActive = Boolean(
    pianoBarVisible && document.documentElement.classList.contains('piano-rhythm-active'),
  );
  let pianoTopBarAtTop = false;
  let pianoRawTopInStage = 4;
  let pianoRhythmBarStackH = 0;
  if (pianoBarVisible && pianoTopBarEl) {
    const barInnerEl =
      pianoTopBarEl.querySelector<HTMLElement>('.kc-piano-topbar-inner') ?? pianoTopBarEl;
    const quickBarEl = pianoTopBarEl.querySelector<HTMLElement>('.kc-piano-rhythm-bar');
    const stageRect = petStageEl?.getBoundingClientRect();
    const barRect = barInnerEl.getBoundingClientRect();
    const hasMetrics = Boolean(stageRect && stageRect.height > 10 && barRect.height > 0);
    if (pianoRhythmActive) {
      pianoTopBarAtTop = true;
      const barH = Math.ceil(barRect.height || 34);
      const qH =
        quickBarEl && !quickBarEl.classList.contains('hidden')
          ? Math.ceil(quickBarEl.getBoundingClientRect().height || 27)
          : 0;
      pianoRhythmBarStackH = barH + (qH > 0 ? qH + 4 : 0);
      pianoRawTopInStage = 4;
    } else if (hasMetrics && stageRect) {
      const rawTop = barRect.top - stageRect.top - appliedPianoTopBarPushY + appliedPianoRhythmLiftY;
      if (rawTop + barRect.height * 0.5 < stageRect.height * 0.5) {
        pianoTopBarAtTop = true;
        pianoRawTopInStage = Math.max(0, Math.floor(rawTop));
      }
    }
  }

  const pianoTopGap = 8;
  const canLiftPianoIntoHeadroom = Boolean(pianoRhythmActive && isTauriRuntime && !isWin7Ulw);
  const pianoResultOpen = Boolean(pianoRhythmActive && pianoController?.isResultOverlayOpen());
  if (pianoRhythmActive) {
    document.documentElement.style.setProperty('--piano-rhythm-bar-h', `${pianoRhythmBarStackH}px`);
  } else {
    document.documentElement.style.removeProperty('--piano-rhythm-bar-h');
  }
  const isDuetResult = Boolean(pianoController?.isDuetResultOpen?.());
  const desiredResultViewportH = isDuetResult ? 660 : 620;
  const resultExtraLiftY = pianoResultOpen
    ? Math.max(0, desiredResultViewportH - stageH)
    : 0;
  const desiredPianoLiftY = canLiftPianoIntoHeadroom
    ? pianoRhythmBarStackH + 10 + resultExtraLiftY
    : 0;
  const actualPianoLiftY = canLiftPianoIntoHeadroom
    ? Math.min(desiredPianoLiftY, Math.max(0, Math.floor(appliedBubbleHeadroomLog)))
    : 0;
  setPianoRhythmLiftY(actualPianoLiftY);

  // Position of `#piano-top-bar`'s top edge relative to `#pet-stage` top (negative when lifted cleanly above the cat!)
  const pianoEffectiveTopInStage = pianoRawTopInStage - actualPianoLiftY;
  const pianoTargetTopInStage = pianoRawTopInStage - desiredPianoLiftY;

  let effectiveDesiredBottomPx = anchor.desiredBottomPx;
  let targetDesiredBottomPx = anchor.desiredBottomPx;
  if (pianoTopBarAtTop) {
    const curClearanceBottom = Math.max(0, stageH - pianoEffectiveTopInStage + pianoTopGap);
    const tgtClearanceBottom = Math.max(0, stageH - pianoTargetTopInStage + pianoTopGap);
    effectiveDesiredBottomPx = Math.max(effectiveDesiredBottomPx, curClearanceBottom);
    targetDesiredBottomPx = Math.max(targetDesiredBottomPx, tgtClearanceBottom);
  } else if (pianoModeActive && !(active3d && engine3d)) {
    // 2D PianoStage2D shifts cat/DaFeiYu up by `catOffsetY = -30` (~6.8% of LOGICAL_H = 440).
    const lift2d = Math.round(stageH * 0.068);
    effectiveDesiredBottomPx += lift2d;
    targetDesiredBottomPx += lift2d;
  }
  const targetBuiltInHeadroomPx = stageH - targetDesiredBottomPx - topMargin;

  const bubbleNeededHeadroomLog = visible
    ? Math.max(0, Math.ceil(totalStackH - targetBuiltInHeadroomPx))
    : 0;
  const pianoLiftHeadroomLog = canLiftPianoIntoHeadroom ? Math.ceil(desiredPianoLiftY + 4) : 0;
  const visitHeadroom = desktopVisit?.getDesiredHeadroom(stageW, stageH, pianoModeActive) ?? { top: 0, horiz: 0 };
  const neededHeadroomLog = Math.max(bubbleNeededHeadroomLog, pianoLiftHeadroomLog, visitHeadroom.top);
  const handoverActive = Boolean(document.documentElement.style.getPropertyValue('--pet-stage-w'));
  const desiredResultViewportW = isDuetResult ? 420 : 390;
  const resultNeededHoriz =
    pianoResultOpen && canLiftPianoIntoHeadroom && !handoverActive
      ? Math.max(0, Math.ceil(desiredResultViewportW - stageW))
      : 0;
  const headroomWanted =
    visible ||
    canLiftPianoIntoHeadroom ||
    visitHeadroom.top > 0 ||
    visitHeadroom.horiz > 0 ||
    resultNeededHoriz > 0;
  const minBubbleStageW = skillVisible ? Math.max(MIN_BUBBLE_STAGE_W_LOG, 316) : MIN_BUBBLE_STAGE_W_LOG;
  const baseNeededHoriz =
    (visible || canLiftPianoIntoHeadroom) && !handoverActive
      ? Math.max(0, Math.ceil(minBubbleStageW - stageW))
      : 0;
  const neededHorizLog =
    headroomWanted && !handoverActive
      ? Math.max(baseNeededHoriz, visitHeadroom.horiz, resultNeededHoriz)
      : 0;

  // Clamp bottom strictly against the ACTUAL visible viewport height (`window.innerHeight`)
  // instead of virtual `stageH + appliedBubbleHeadroomLog`, so `#overhead-stack` can NEVER be
  // pushed above `y = 0` to slice bubbles in half or leave a dark box-shadow sliver at the top
  // edge during scale transitions, OS work-area clamping, or async WebView2 resize lag (#312).
  const actualWinH = Math.max(1, Math.floor(window.innerHeight > 0 ? window.innerHeight : stageH));
  const maxSafeBottom = Math.max(0, Math.floor(actualWinH - totalStackH - topMargin));
  const desiredWithTail = effectiveDesiredBottomPx + tailPx;
  const baseBottom = visible
    ? Math.min(desiredWithTail, maxSafeBottom)
    : desiredWithTail;

  if (overheadStackEl) {
    overheadStackEl.style.setProperty('--overhead-stack-bottom', `${baseBottom}px`);
  }
  if (dockInOverheadVisible) {
    requestAnimationFrame(() => skillDock.syncHitRect());
  }

  // Hard-boundary anti-clipping fold (#291, #297):
  // If upward headroom cannot grow any further (OS top edge, 360px cap, Win7 ULW fixed window,
  // or browser preview) and the stack still overflows the window top edge, fold oldest AI pills
  // into a compact `+N` badge instead of letting OS window clipping slice a pill into a dark sliver.
  if (agentVisible) {
    const headroomSettledAndShort =
      !isTauriRuntime ||
      isWin7Ulw ||
      (!bubbleHeadroomInFlight &&
        neededHeadroomLog > Math.round(appliedBubbleHeadroomLog) + 2 &&
        lastClampedReqTop > 0);
    const availableStackH = Math.max(24, Math.floor(actualWinH - baseBottom - topMargin - tailPx));
    if (headroomSettledAndShort && measuredStackH > availableStackH + 2) {
      const nonAgentH = Math.max(0, currentRenderedStackH - currentAgentRenderedH);
      const agentBudget = Math.max(24, availableStackH - nonAgentH);
      agentCompanion.applyHeightBudget(agentBudget);
    } else if (!headroomSettledAndShort || measuredStackH <= availableStackH) {
      agentCompanion.clearHeightOverflowFold();
    }
  } else {
    agentCompanion.clearHeightOverflowFold();
  }

  // Fallback push ONLY when upward headroom is unavailable or OS-clamped (browser preview, Win7 ULW,
  // or window parked at monitor top bezel), guaranteeing ZERO overlap between `#overhead-stack` and `#piano-top-bar`.
  if (visible && pianoTopBarAtTop) {
    const headroomBlockedOrClamped =
      !isTauriRuntime ||
      isWin7Ulw ||
      (!bubbleHeadroomInFlight &&
        appliedBubbleHeadroomLog < neededHeadroomLog - 1 &&
        lastBubbleReqTop >= neededHeadroomLog - 1);
    if (headroomBlockedOrClamped) {
      const stackBottomInStage = stageH - baseBottom;
      setPianoTopBarPushY(
        Math.max(0, Math.ceil(stackBottomInStage + pianoTopGap - pianoEffectiveTopInStage)),
      );
    } else {
      setPianoTopBarPushY(0);
    }
  } else {
    setPianoTopBarPushY(0);
  }

  return { neededHeadroomLog, neededHorizLog, visible: headroomWanted };
}

function flushBubbleHeadroomRequest(req: BubbleHeadroomRequest): void {
  if (!isTauriRuntime) return;
  const targetTop = Math.max(0, Math.round(req.top));
  const targetHoriz = Math.max(0, Math.round(req.horiz));
  const curTop = Math.round(appliedBubbleHeadroomLog);
  const curHoriz = Math.round(appliedBubbleLeftLog + appliedBubbleRightLog);
  if (!bubbleHeadroomInFlight && targetTop === curTop && targetHoriz === curHoriz) {
    return;
  }
  const isShrinkToZero = targetTop === 0 && targetHoriz === 0;
  if (
    !bubbleHeadroomInFlight &&
    !isShrinkToZero &&
    targetTop > curTop &&
    lastClampedReqTop > 0 &&
    targetTop <= lastClampedReqTop &&
    (targetHoriz <= curHoriz || (lastClampedReqHoriz > 0 && targetHoriz <= lastClampedReqHoriz))
  ) {
    return;
  }
  if (bubbleHeadroomInFlight) {
    bubbleHeadroomQueuedReq = { top: targetTop, horiz: targetHoriz };
    return;
  }

  // Temporarily lock `#pet-stage` dimensions across EVERY in-flight transition (0->N, N->M, N->0)
  // while native expansion or collapse runs, then release immediately once resolved so `.pet-stage`
  // stays driven by reactive `calc(100vw - left - right)` / `calc(100vh - top)` with zero bounce (#177, #232).
  if (targetTop !== curTop) {
    const baseStageH = Math.max(1, Math.round(getPetStageHeight()));
    document.documentElement.style.setProperty('--pet-stage-h', `${baseStageH}px`);
  }
  const hasHorizApplied = appliedBubbleLeftLog > 0 || appliedBubbleRightLog > 0;
  if (targetHoriz !== curHoriz) {
    const baseStageW = Math.max(1, Math.round(getPetStageWidth()));
    document.documentElement.style.setProperty('--bubble-stage-w', `${baseStageW}px`);
    if (targetHoriz > 0 && !hasHorizApplied) {
      const estRatio = estimateInFlightLeftRatio(baseStageW, targetHoriz);
      setInFlightBubblePadLeft(baseStageW, estRatio);
    } else if (hasHorizApplied) {
      if (appliedBubbleLeftLog <= 0.5) {
        setInFlightBubblePadLeft(baseStageW, 0);
      } else if (appliedBubbleRightLog <= 0.5) {
        setInFlightBubblePadLeft(baseStageW, 1);
      } else {
        const appliedTotal = appliedBubbleLeftLog + appliedBubbleRightLog;
        setInFlightBubblePadLeft(
          baseStageW,
          appliedTotal > 0 ? appliedBubbleLeftLog / appliedTotal : 0.5,
        );
      }
    }
  }

  clearHeadroomWmSizeWait();
  const reqEpoch = bubbleHeadroomEpoch;
  lastBubbleReqTop = targetTop;
  lastBubbleReqHoriz = targetHoriz;
  bubbleHeadroomInFlight = true;
  pendingResizeAfterHeadroom = false;
  void invoke<BubbleHeadroomInsets | number>('set_agent_bubble_headroom', {
    requestedLog: targetTop,
    requestedHorizLog: targetHoriz,
    expectedEpoch: reqEpoch,
  })
    .then((raw) => {
      if (reqEpoch !== bubbleHeadroomEpoch) {
        clearHeadroomWmSizeWait();
        clearTransientStageLocks();
        if (pendingResizeAfterHeadroom) {
          pendingResizeAfterHeadroom = false;
          engine?.resize();
          engine3d?.resize();
          desktopVisit?.onStageResized();
        }
        return;
      }
      if (typeof raw !== 'number' && raw?.stale) {
        if (typeof raw.epoch === 'number' && raw.epoch > bubbleHeadroomEpoch) {
          bubbleHeadroomEpoch = raw.epoch;
        }
        updateCanonicalBaseStage(raw.baseWidth, raw.baseHeight);
        clearHeadroomWmSizeWait();
        syncBubblePadCssFromApplied();
        clearTransientStageLocks();
        if (pendingResizeAfterHeadroom) {
          pendingResizeAfterHeadroom = false;
          engine?.resize();
          engine3d?.resize();
          desktopVisit?.onStageResized();
        }
        scheduleAgentBubbleLayout();
        return;
      }
      const parsed: BubbleHeadroomInsets =
        typeof raw === 'number'
          ? { top: Number.isFinite(raw) && raw > 0 ? raw : 0, left: 0, right: 0 }
          : {
              top: Number.isFinite(raw?.top) && raw.top > 0 ? raw.top : 0,
              left: Number.isFinite(raw?.left) && raw.left > 0 ? raw.left : 0,
              right: Number.isFinite(raw?.right) && raw.right > 0 ? raw.right : 0,
              epoch: raw?.epoch,
              baseWidth: raw?.baseWidth,
              baseHeight: raw?.baseHeight,
            };
      if (typeof parsed.epoch === 'number' && parsed.epoch > bubbleHeadroomEpoch) {
        bubbleHeadroomEpoch = parsed.epoch;
      }
      updateCanonicalBaseStage(parsed.baseWidth, parsed.baseHeight);
      appliedBubbleHeadroomLog = parsed.top;
      appliedBubbleLeftLog = parsed.left;
      appliedBubbleRightLog = parsed.right;
      lastClampedReqTop = targetTop > 0 && parsed.top < targetTop - 1.5 ? targetTop : 0;
      const appliedHorizTotal = parsed.left + parsed.right;
      lastClampedReqHoriz = targetHoriz > 0 && appliedHorizTotal < targetHoriz - 1.5 ? targetHoriz : 0;

      document.documentElement.style.setProperty('--bubble-headroom', `${parsed.top}px`);
      const expectedHoriz = parsed.left + parsed.right;
      const baseW = Math.max(1, Math.round(parsed.baseWidth || canonicalBaseStageW || getPetStageWidth()));
      const baseH = Math.max(1, Math.round(parsed.baseHeight || canonicalBaseStageH || getPetStageHeight()));
      // Require the actual viewport (`window.innerWidth`/`window.innerHeight`) to reach `base + inset`
      // (within 2px DPI rounding tolerance) BEFORE releasing stage locks; otherwise `.pet-stage`
      // (`calc(100vh - var(--bubble-headroom))`) would subtract headroom from the un-expanded window
      // and visibly shrink the cat while the notification bubble is open!
      const expectedMinW = Math.round(baseW + expectedHoriz) - 2;
      const expectedMinH = Math.round(baseH + parsed.top) - 2;
      const horizPendingWmSize = expectedHoriz > 0 && window.innerWidth < expectedMinW;
      const vertPendingWmSize = parsed.top > 0 && window.innerHeight < expectedMinH;
      if (horizPendingWmSize || vertPendingWmSize) {
        // WebView2 IPC can resolve 1-2 frames BEFORE native `WM_SIZE` updates `100vw`/`100vh`.
        // Keep `.pet-stage` size locked + reactive left-pad until `window.resize` commits the
        // expanded viewport so `calc(100vw - left - right)` / `calc(100vh - top)` NEVER shrinks!
        const lockW = Math.max(1, baseW);
        const lockH = Math.max(1, baseH);
        if (horizPendingWmSize) {
          document.documentElement.style.setProperty('--bubble-stage-w', `${lockW}px`);
          setInFlightBubblePadLeft(lockW, expectedHoriz > 0 ? parsed.left / expectedHoriz : 0.5);
        } else {
          syncBubblePadCssFromApplied();
          document.documentElement.style.removeProperty('--bubble-stage-w');
        }
        if (vertPendingWmSize) {
          document.documentElement.style.setProperty('--pet-stage-h', `${lockH}px`);
        } else {
          document.documentElement.style.removeProperty('--pet-stage-h');
        }
        clearHeadroomWmSizeWait();
        awaitingHeadroomWmSize = true;
        const waitEpoch = bubbleHeadroomEpoch;
        headroomWmSizeTimer = window.setTimeout(() => {
          headroomWmSizeTimer = null;
          if (!awaitingHeadroomWmSize || waitEpoch !== bubbleHeadroomEpoch) return;
          awaitingHeadroomWmSize = false;
          syncBubbleInsetsCssClampedToViewport();
          clearTransientStageLocks();
          engine?.resize();
          engine3d?.resize();
          desktopVisit?.onStageLayoutUpdated();
          scheduleAgentBubbleLayout();
          refreshNightLampOverlayAndHitRect();
          syncCompanionGiftHitRectToBackend();
          syncAskBubbleHitRectToBackend();
          if (pianoModeActive) {
            syncPianoTopBarFit();
            pianoController?.syncLayoutMetrics();
          }
        }, 180);
      } else {
        clearHeadroomWmSizeWait();
        syncBubbleInsetsCssClampedToViewport();
        // Always release temporary px locks so `.pet-stage` tracks real viewport dimensions
        // via `calc(100vw - left - right)` / `calc(100vh - top)`.
        clearTransientStageLocks();
        pendingResizeAfterHeadroom = false;
        engine?.resize();
        engine3d?.resize();
        desktopVisit?.onStageLayoutUpdated();
        refreshNightLampOverlayAndHitRect();
        syncCompanionGiftHitRectToBackend();
        syncAskBubbleHitRectToBackend();
        if (pianoModeActive) {
          syncPianoTopBarFit();
          pianoController?.syncLayoutMetrics();
        }
      }
      const after = applyAgentBubbleStackPosition();
      if (parsed.top > 0) {
        const expectedWinH = getPetStageHeight() + parsed.top;
        if (Math.abs(window.innerHeight - expectedWinH) > 2) {
          scheduleBubbleViewportSettleCheck();
        }
      }
      const appliedTopRound = Math.round(appliedBubbleHeadroomLog);
      const appliedHorizRound = Math.round(appliedBubbleLeftLog + appliedBubbleRightLog);
      const needsFollowUpGrow =
        after.visible &&
        ((appliedTopRound > 0
          ? after.neededHeadroomLog > appliedTopRound + 1
          : after.neededHeadroomLog > 0) &&
          (lastClampedReqTop === 0 || after.neededHeadroomLog > lastClampedReqTop + 1) ||
          ((appliedHorizRound > 0
            ? after.neededHorizLog > appliedHorizRound + 1
            : after.neededHorizLog > 0) &&
            (lastClampedReqHoriz === 0 || after.neededHorizLog > lastClampedReqHoriz + 1)));
      const needsFollowUpCollapse =
        !after.visible && (appliedTopRound > 0 || appliedHorizRound > 0);
      if (needsFollowUpGrow || needsFollowUpCollapse) {
        scheduleAgentBubbleLayout();
      }
    })
    .catch(() => {
      clearHeadroomWmSizeWait();
      syncBubblePadCssFromApplied();
      clearTransientStageLocks();
      pendingResizeAfterHeadroom = false;
      engine?.resize();
      engine3d?.resize();
      desktopVisit?.onStageResized();
    })
    .finally(() => {
      bubbleHeadroomInFlight = false;
      const queued = bubbleHeadroomQueuedReq;
      bubbleHeadroomQueuedReq = null;
      if (reqEpoch !== bubbleHeadroomEpoch) {
        // Scale/layout resize bumped epoch while this IPC was in flight; re-measure fresh
        // dimensions and request headroom for the new epoch instead of dropping it (#312).
        scheduleAgentBubbleLayout();
        return;
      }
      if (
        queued !== null &&
        (queued.top !== Math.round(appliedBubbleHeadroomLog) ||
          queued.horiz !== Math.round(appliedBubbleLeftLog + appliedBubbleRightLog))
      ) {
        flushBubbleHeadroomRequest(queued);
      } else if (pianoModeActive) {
        applyAgentBubbleStackPosition();
        pianoController?.syncLayoutMetrics();
      }
    });
}

function syncAgentBubbleLayout(): void {
  const { neededHeadroomLog, neededHorizLog, visible } = applyAgentBubbleStackPosition();
  if (isWin7Ulw) {
    // Win7 ULW keeps a fixed-size presenter window (bubble_headroom is a no-op on Win7);
    // skip headroom IPC/stage-lock churn and immediately refresh the clipped overlay HRGN
    // for single-line / two-line `[data-has-meta='1']` agent bubbles & Santa bubble.
    syncWin7OverlayFn?.(false);
    return;
  }
  const currentTop = Math.round(appliedBubbleHeadroomLog);
  const currentHoriz = Math.round(appliedBubbleLeftLog + appliedBubbleRightLog);

  if (visible) {
    // Sticky high-water-mark while bubbles are visible: never shrink mid-session (the transparent
    // apron is click-through) and require a >=2px deadband when already expanded (#232).
    if (bubbleHeadroomShrinkTimer !== null) {
      window.clearTimeout(bubbleHeadroomShrinkTimer);
      bubbleHeadroomShrinkTimer = null;
    }
    if (
      bubbleHeadroomQueuedReq !== null &&
      bubbleHeadroomQueuedReq.top === 0 &&
      bubbleHeadroomQueuedReq.horiz === 0
    ) {
      bubbleHeadroomQueuedReq = null;
    }
    const baseTop = bubbleHeadroomInFlight
      ? (bubbleHeadroomQueuedReq?.top ?? lastBubbleReqTop)
      : currentTop;
    const baseHoriz = bubbleHeadroomInFlight
      ? (bubbleHeadroomQueuedReq?.horiz ?? lastBubbleReqHoriz)
      : currentHoriz;
    const topNeedsGrow =
      baseTop > 0 ? neededHeadroomLog > baseTop + 1 : neededHeadroomLog > 0;
    const horizNeedsGrow =
      baseHoriz > 0 ? neededHorizLog > baseHoriz + 1 : neededHorizLog > 0;
    if (topNeedsGrow || horizNeedsGrow) {
      flushBubbleHeadroomRequest({
        top: topNeedsGrow ? Math.max(neededHeadroomLog, baseTop) : baseTop,
        horiz: horizNeedsGrow ? Math.max(neededHorizLog, baseHoriz) : baseHoriz,
      });
    }
    return;
  }

  // No bubbles visible: collapse back to zero only after the 260ms fade-out / churn grace window.
  const hasPendingExpand =
    bubbleHeadroomInFlight && (lastBubbleReqTop > 0 || lastBubbleReqHoriz > 0);
  if (currentTop > 0 || currentHoriz > 0 || hasPendingExpand) {
    if (bubbleHeadroomShrinkTimer !== null) {
      window.clearTimeout(bubbleHeadroomShrinkTimer);
    }
    bubbleHeadroomShrinkTimer = window.setTimeout(() => {
      bubbleHeadroomShrinkTimer = null;
      const latest = applyAgentBubbleStackPosition();
      if (latest.visible) return;
      const curT = Math.round(appliedBubbleHeadroomLog);
      const curH = Math.round(appliedBubbleLeftLog + appliedBubbleRightLog);
      const pendingGrow =
        bubbleHeadroomInFlight && (lastBubbleReqTop > 0 || lastBubbleReqHoriz > 0);
      if (curT > 0 || curH > 0 || pendingGrow) {
        flushBubbleHeadroomRequest({ top: 0, horiz: 0 });
      }
    }, 260);
  } else if (bubbleHeadroomShrinkTimer !== null) {
    window.clearTimeout(bubbleHeadroomShrinkTimer);
    bubbleHeadroomShrinkTimer = null;
  }
}

function scheduleAgentBubbleLayout(immediate = false): void {
  if (immediate) {
    if (bubbleLayoutRafId !== null) {
      cancelAnimationFrame(bubbleLayoutRafId);
      bubbleLayoutRafId = null;
    }
    syncAgentBubbleLayout();
    return;
  }
  if (bubbleLayoutRafId !== null) return;
  bubbleLayoutRafId = requestAnimationFrame(() => {
    bubbleLayoutRafId = null;
    syncAgentBubbleLayout();
  });
}

// Track live multi-line reflow & wrapping inside `#overhead-stack` so 2-line / multi-session
// bubbles always expand headroom accurately without top-edge clipping (#297, #291).
if (overheadStackEl && typeof ResizeObserver !== 'undefined') {
  let lastObservedStackH = 0;
  const overheadStackResizeObserver = new ResizeObserver(() => {
    if (!overheadStackEl || overheadStackEl.classList.contains('hidden')) {
      lastObservedStackH = 0;
      return;
    }
    const h = Math.ceil(overheadStackEl.offsetHeight);
    if (Math.abs(h - lastObservedStackH) >= 2) {
      lastObservedStackH = h;
      scheduleAgentBubbleLayout();
    }
  });
  overheadStackResizeObserver.observe(overheadStackEl);
}

const agentCompanion = new AgentCompanionController({
  bubbleEl: agentBubbleEl,
  getTarget: () => (active3d && engine3d ? engine3d : engine),
  is3DTarget: () => Boolean(active3d && engine3d),
  allowSound: () =>
    settings.soundEnabled !== false &&
    !settings.soundMuted &&
    normalizeVolume(settings.soundVolume) > 0.001,
  isTypingBlocked: () => Boolean(fishingSnapshot.active || fishingController?.isActive() || treatModeActive || cafeModeActive || pianoModeActive),
  onLayoutChange: () => {
    syncStageArbiterState();
    scheduleAgentBubbleLayout();
  },
});

const askBubbleController = askBubbleEl
  ? new AskBubbleController(askBubbleEl, {
      onAnswer: async (id, index) => {
        if (!isTauriRuntime) return;
        await invoke('answer_ask', { id, index });
      },
      onVisibilityChange: () => {
        syncStageArbiterState();
        scheduleAgentBubbleLayout();
        syncTopInteractiveBannerState();
        requestAnimationFrame(() => {
          syncAskBubbleHitRectToBackend();
          syncWin7OverlayFn?.(false);
        });
      },
      onReaction: (kind) => {
        if (
          privacyActive ||
          fishingSnapshot.active ||
          cafeModeActive ||
          pianoModeActive ||
          treatModeActive ||
          Boolean(activeVisitCoopGame)
        ) {
          return;
        }
        if (kind === 'allow') {
          if (active3d && engine3d) engine3d.triggerHappyDemo(1.8);
          else engine?.triggerHappyDemo(1800);
        } else if (kind === 'show' || kind === 'deny' || kind === 'timeout') {
          if (active3d && engine3d) engine3d.triggerCuriousDemo(1.5);
          else engine?.triggerCuriousDemo(1500);
        }
      },
    })
  : null;

companionDirector = new CompanionDirector({
  bubbleEl: companionBubbleEl,
  giftEl: companionGiftChipEl,
  worryBallEl: companionWorryBallEl,
  arbiter: stageArbiter,
  isTauri: () => isTauriRuntime,
  getCatId: () => settings.catBreed || 'black',
  target: {
    triggerCurious: (durMs = 2600) => {
      if (active3d && engine3d) engine3d.triggerCuriousDemo(durMs / 1000);
      else engine?.triggerCuriousDemo(durMs);
    },
    triggerHappy: (durMs = 2600) => {
      if (active3d && engine3d) engine3d.triggerHappyDemo(durMs / 1000);
      else engine?.triggerHappyDemo(durMs);
    },
    triggerDoze: () => {
      if (active3d && engine3d) engine3d.triggerDozeDemo();
      else engine?.triggerDozeDemo();
    },
    triggerWake: () => {
      if (active3d && engine3d) engine3d.triggerWakeDemo();
      else engine?.triggerWakeDemo();
    },
    triggerYawn: () => {
      if (active3d && engine3d) engine3d.triggerYawnDemo();
      else engine?.triggerYawnDemo();
    },
    triggerStretch: () => {
      if (active3d && engine3d) engine3d.triggerStretchDemo();
      else engine?.triggerStretchDemo();
    },
    triggerGroom: () => {
      if (active3d && engine3d) engine3d.triggerGroomDemo();
      else engine?.triggerGroomDemo();
    },
    triggerKnead: () => {
      if (active3d && engine3d) engine3d.triggerKneadDemo();
      else engine?.triggerKneadDemo();
    },
    triggerWave: () => {
      if (active3d && engine3d) engine3d.triggerWaveDemo();
      else engine?.triggerWaveDemo();
    },
    triggerCheer: () => {
      if (active3d && engine3d) engine3d.triggerCheerDemo();
      else engine?.triggerCheerDemo();
    },
    triggerSlowBlink: () => {
      if (active3d && engine3d) engine3d.triggerSlowBlinkDemo();
      else engine?.triggerSlowBlinkDemo();
    },
    triggerChinScratch: (durMs = 2600) => {
      if (active3d && engine3d) engine3d.triggerChinScratchDemo(durMs / 1000);
      else engine?.triggerChinScratchDemo(durMs);
    },
    triggerTailPat: () => {
      if (active3d && engine3d) engine3d.triggerTailPatDemo();
      else engine?.triggerTailPatDemo();
    },
    playSoftPurr: (durMs = 1800) => {
      if (isPurrMutedCharacter()) return;
      if (active3d && engine3d) {
        engine3d.triggerSoftPurr(durMs / 1000);
      } else {
        engine?.triggerSoftPurr(durMs);
      }
    },
    setNightLampVisual: (active) => {
      companionNightLampActive = active;
      companionNightLampEl?.classList.add('hidden');
      if (!active) {
        hideNightLampClosePillImmediate();
      }
      engine3d?.setNightLampActive(active, active3d);
      engine?.setNightLampActive(active, !active3d);
      // Sync exact lamp+pill click-through hit box to Rust (also re-synced via `onNightLampReady` when pull finishes)
      syncNightLampHitRectToBackend(!active);
      if (active) {
        window.setTimeout(() => syncNightLampHitRectToBackend(), 420);
        window.setTimeout(() => syncNightLampHitRectToBackend(), 950);
      }
    },
    setPetHabits: (habits) => {
      latestCompanionHabits = habits;
      engine3d?.setCompanionHabits(habits);
      engine?.setCompanionHabits(habits);
    },
    onBubbleVisibilityChange: () => {
      syncTopInteractiveBannerState();
      scheduleAgentBubbleLayout();
    },
    onGiftVisibilityChange: () => {
      syncCompanionGiftHitRectToBackend();
      requestAnimationFrame(() => syncWin7OverlayFn?.(false));
    },
    onWorryBallVisibilityChange: () => {
      requestAnimationFrame(() => syncWin7OverlayFn?.(false));
    },
    isNonCatBreed: () => isPurrMutedCharacter(),
  },
});

window.addEventListener('resize', () => {
  // Gate canvas resize & bubble layout while native headroom frame change is in-flight;
  // `.then()` / `.catch()` releases stage locks and resizes engines once CSS insets match (#232).
  if (bubbleHeadroomInFlight) {
    pendingResizeAfterHeadroom = true;
    return;
  }
  if (awaitingHeadroomWmSize) {
    const expectedHoriz = appliedBubbleLeftLog + appliedBubbleRightLog;
    const expectedMinW =
      canonicalBaseStageW > 0
        ? Math.round(canonicalBaseStageW + expectedHoriz) - 2
        : Math.round(expectedHoriz) + 32;
    const expectedMinH =
      canonicalBaseStageH > 0
        ? Math.round(canonicalBaseStageH + appliedBubbleHeadroomLog) - 2
        : Math.round(appliedBubbleHeadroomLog) + 32;
    const horizReady = expectedHoriz <= 0 || window.innerWidth >= expectedMinW;
    const vertReady = appliedBubbleHeadroomLog <= 0 || window.innerHeight >= expectedMinH;
    if (horizReady && vertReady) {
      clearHeadroomWmSizeWait();
      syncBubbleInsetsCssClampedToViewport();
      clearTransientStageLocks();
      engine?.resize();
      engine3d?.resize();
      desktopVisit?.onStageLayoutUpdated();
      scheduleAgentBubbleLayout();
      syncNightLampHitRectToBackend();
      syncCompanionGiftHitRectToBackend();
      syncAskBubbleHitRectToBackend();
      if (pianoModeActive) {
        syncPianoTopBarFit();
        pianoController?.syncLayoutMetrics();
      }
    }
    return;
  }
  // Self-heal if native window shrank underneath stale bubble insets or transient px locks.
  if (
    (appliedBubbleHeadroomLog > 0 && window.innerHeight <= appliedBubbleHeadroomLog + 32) ||
    (appliedBubbleLeftLog + appliedBubbleRightLog > 0 &&
      window.innerWidth <= appliedBubbleLeftLog + appliedBubbleRightLog + 32)
  ) {
    resetBubbleHeadroomCss();
  } else if (
    appliedBubbleHeadroomLog > 0 ||
    appliedBubbleLeftLog > 0 ||
    appliedBubbleRightLog > 0
  ) {
    // Re-sync clamped headroom/pads whenever a late `WM_SIZE` finally expands or adjusts the viewport.
    syncBubbleInsetsCssClampedToViewport();
  } else if (
    appliedBubbleHeadroomLog <= 0 &&
    appliedBubbleLeftLog <= 0 &&
    appliedBubbleRightLog <= 0
  ) {
    const handoverActive = Boolean(document.documentElement.style.getPropertyValue('--pet-stage-w'));
    if (!handoverActive && window.innerWidth > 0) {
      canonicalBaseStageW = Math.max(1, Math.round(window.innerWidth));
    }
    if (window.innerHeight > 0) {
      canonicalBaseStageH = Math.max(1, Math.round(window.innerHeight));
    }
  }
  engine?.resize();
  engine3d?.resize();
  desktopVisit?.onStageResized();
  scheduleAgentBubbleLayout();
  refreshNightLampOverlayAndHitRect();
  syncCompanionGiftHitRectToBackend();
  syncAskBubbleHitRectToBackend();
  if (pianoModeActive) {
    pianoController?.syncLayoutMetrics();
  }
});
if (petStageEl && typeof ResizeObserver !== 'undefined') {
  const stageResizeObserver = new ResizeObserver(() => {
    if (bubbleHeadroomInFlight || awaitingHeadroomWmSize) {
      pendingResizeAfterHeadroom = true;
      return;
    }
    engine?.resize();
    engine3d?.resize();
    desktopVisit?.onStageResized();
    refreshNightLampOverlayAndHitRect();
    syncCompanionGiftHitRectToBackend();
    syncAskBubbleHitRectToBackend();
  });
  stageResizeObserver.observe(petStageEl);
}
if (overheadStackEl && typeof ResizeObserver !== 'undefined') {
  let lastObservedStackH = -1;
  const overheadResizeObserver = new ResizeObserver(() => {
    if (bubbleHeadroomInFlight) return;
    const h = Math.round(overheadStackEl.offsetHeight);
    if (h === lastObservedStackH) return;
    lastObservedStackH = h;
    scheduleAgentBubbleLayout();
    desktopVisit?.onOverheadChanged();
  });
  overheadResizeObserver.observe(overheadStackEl);
}
let visitOverlayPriorityObserver: MutationObserver | null = null;
if (typeof MutationObserver !== 'undefined' && document.body) {
  let lastVisitAskSuppressed = isAskBubbleSuppressedByVisitOverlay();
  visitOverlayPriorityObserver = new MutationObserver(() => {
    const nextSuppressed = isAskBubbleSuppressedByVisitOverlay();
    if (nextSuppressed === lastVisitAskSuppressed) return;
    lastVisitAskSuppressed = nextSuppressed;
    if (askBubbleController?.isPromptOpen() || lastAskBubbleHitRectKey !== 'none') {
      syncAskBubbleHitRectToBackend();
    }
  });
  visitOverlayPriorityObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });
}
window.addEventListener('pagehide', () => {
  if (lastMainKeyboardCaptureActive) {
    lastMainKeyboardCaptureActive = false;
    void invoke('set_main_keyboard_capture', { active: false }).catch(() => {});
  }
  if (isTauriRuntime) {
    void invoke('set_visit_chat_focus', { focused: false }).catch(() => {});
  }
  visitOverlayPriorityObserver?.disconnect();
  if (fishingPersistTimer !== null) {
    syncFishingSnapshotToBackend(true);
  }
  skillDock.dispose();
  overheadSkillBubbles.dispose();
  try {
    skillHudChannel?.close();
  } catch {
    // ignore
  }
  companionDirector?.dispose();
  if (activeVisitCoopGame || visitCoopLoadingGame) stopVisitCoopDesktop();
  if (cafeModeActive) stopCafeDesktop();
  if (isPianoActiveOrLoading()) stopPianoDesktop();
  desktopVisit?.dispose();
  engine3d?.cancelHandover();
});

function bindCanvas3dListeners(el: HTMLCanvasElement): void {
  if (canvas3dMouseDownListener) {
    el.addEventListener('mousedown', canvas3dMouseDownListener);
  }
  if (canvas3dMouseMoveListener) {
    el.addEventListener('mousemove', canvas3dMouseMoveListener);
  }
  if (canvas3dMouseLeaveListener) {
    el.addEventListener('mouseleave', canvas3dMouseLeaveListener);
  }
  if (canvas3dContextMenuListener) {
    el.addEventListener('contextmenu', canvas3dContextMenuListener);
  }
  if (canvas3dDblClickListener) {
    el.addEventListener('dblclick', canvas3dDblClickListener);
  }
  el.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    if (el !== canvas3d) return;
    canvas3dDirty = true;
    if (engine3d) {
      // Cleanly dispose any 3D-bound exclusive mode controllers BEFORE detaching the lost engine3d
      // so HUD overlays, window input listeners, and Rust `fishing_active` never leak onto dead WebGL.
      if (fishingControllerKind === '3d') {
        disposeFishingController();
      }
      if (cafeController) {
        disposeCafeController();
      }
      if (pianoControllerKind === '3d') {
        disposePianoController();
      }
      flushDeferredPianoDisposals(false);
      const dead = engine3d;
      engine3d = null;
      wardrobeParts3d?.dispose();
      wardrobeParts3d = null;
      wardrobeAcc3d?.dispose();
      wardrobeAcc3d = null;
      dead.stop();
      syncExclusiveSceneActiveToBackend();
      if (active3d) {
        active3d = false;
        canvas3d.classList.add('hidden');
        canvas.classList.remove('hidden');
        if (engine) {
          syncEngine2DState();
          if (!visitCoopHostEnginePaused) {
            engine.start();
          }
        } else {
          void ensureEngine2D().then((loaded) => {
            if (!loaded || active3d) return;
            canvas3d.classList.add('hidden');
            canvas.classList.remove('hidden');
            syncEngine2DState();
            if (!visitCoopHostEnginePaused) {
              loaded.start();
            }
          });
        }
      }
      if (webglContextLostRecoveryTimer !== null) {
        window.clearTimeout(webglContextLostRecoveryTimer);
        webglContextLostRecoveryTimer = null;
      }
      // During fullscreen games or display sleep (#314), DXGI/DWM can reset WebGL while the game
      // still holds exclusive GPU access. Stay in temporary 2D and defer 3D recreation until exit
      // instead of burning retries and permanently locking the user out of 3D.
      if (gameActive || gpuEcoActive || displaySleeping) {
        deferred3DRecoveryPending = true;
        webglContextLostRecoveryAttempts = 0;
      } else {
        // Transient sleep/wake or GPU driver resets can take >300ms to restore D3D11/WebGL.
        // Retry with backoff before ever persisting a fallback out of 3D / Naiwa (#292).
        deferred3DRecoveryPending = false;
        webglContextLostRecoveryAttempts = 1;
        scheduleDeferred3DRecovery(WEBGL_RECOVERY_BACKOFF_MS[0]);
      }
    }
  });
}

function replaceCanvas3d(): HTMLCanvasElement {
  const old = canvas3d;
  if (canvas3dMouseDownListener) {
    old.removeEventListener('mousedown', canvas3dMouseDownListener);
  }
  if (canvas3dContextMenuListener) {
    old.removeEventListener('contextmenu', canvas3dContextMenuListener);
  }
  if (canvas3dDblClickListener) {
    old.removeEventListener('dblclick', canvas3dDblClickListener);
  }
  const fresh = document.createElement('canvas');
  fresh.id = 'pet-canvas-3d';
  fresh.className = old.className;
  fresh.style.opacity = old.style.opacity;
  fresh.classList.remove('pet-hover', 'pet-dragging', 'webgl-probe-init');
  old.replaceWith(fresh);
  canvas3d = fresh;
  canvas3dDirty = false;
  bindCanvas3dListeners(fresh);
  return fresh;
}

function disposeEngine3D(): void {
  if (!engine3d) return;
  wardrobeParts3d?.dispose();
  wardrobeParts3d = null;
  wardrobeAcc3d?.dispose();
  wardrobeAcc3d = null;
  if (fishingControllerKind === '3d') {
    disposeFishingController();
  }
  disposeCafeController();
  if (pianoControllerKind === '3d') {
    disposePianoController();
  }
  flushDeferredPianoDisposals(false);
  const old = engine3d;
  engine3d = null;
  active3d = false;
  old.onAfterRender = null;
  old.dispose();
  // Calling forceContextLoss() permanently loses the old <canvas>'s WebGL context per spec;
  // immediately swap in a brand-new <canvas id="pet-canvas-3d"> so switching back to 3D
  // always acquires a fresh WebGL2 context while the old canvas & GPU buffers are GC'd.
  replaceCanvas3d();
  canvas3d.classList.add('hidden');
}

function cancelPending3dDispose(): void {
  if (dispose3dTimer !== null) {
    window.clearTimeout(dispose3dTimer);
    dispose3dTimer = null;
  }
}

function schedule3dDisposeIf2D(): void {
  cancelPending3dDispose();
  if (!engine3d || active3d || tailPickerOpen || wants3DNow()) return;
  dispose3dTimer = window.setTimeout(() => {
    dispose3dTimer = null;
    if (engine3d && !active3d && !tailPickerOpen && !wants3DNow()) {
      disposeEngine3D();
      void invoke('trim_idle_memory').catch(() => {});
    }
  }, IDLE_3D_DISPOSE_MS);
}

function shouldWearHeadphonesNow(): boolean {
  if (isNonCatBreedId(settings.catBreed)) return false;
  if (wardrobeState.activeAccessories?.headset) return true;
  const hm: HeadphoneMode =
    settings.headphoneMode === 'auto' || settings.headphoneMode === 'on'
      ? settings.headphoneMode
      : 'off';
  if (hm === 'on') return true;
  if (hm === 'off') return false;
  return gameActive || gamepadActive;
}

function shouldUseTabletNow(): boolean {
  if (isNonCatBreedId(settings.catBreed)) return false;
  const tm =
    settings.tabletMode === 'mouse' || settings.tabletMode === 'tablet'
      ? settings.tabletMode
      : 'auto';
  if (tm === 'tablet') return true;
  if (tm === 'mouse') return false;
  return tabletActive;
}

function shouldUseGamepadNow(): boolean {
  const gm =
    settings.gamepadMode === 'off' || settings.gamepadMode === 'on'
      ? settings.gamepadMode
      : 'auto';
  if (gm === 'on') return true;
  if (gm === 'off') return false;
  return gamepadActive;
}

function wants3DNow(): boolean {
  if (settings.catBreed === 'dafeiyu' || tailPickerOpen || webgl3dUnavailable) {
    return false;
  }
  if (
    (cafeModeActive || cafePendingStart) &&
    !isCafeUnsupportedBreedNow()
  ) {
    return true;
  }
  // Naiwa is strictly 3D-only (always uses 3D engine even when global renderMode is '2d')
  if (settings.catBreed === 'naiwa') return true;
  const activeImported = wardrobeState.importedSkins.find((s) => s.id === settings.catBreed);
  if (activeImported?.hasSprite2D || activeImported?.characterKind === 'sprite_2d') {
    return false;
  }
  if (
    activeImported?.hasProcedural3D ||
    activeImported?.hasGlb3D ||
    activeImported?.characterKind === 'procedural_3d' ||
    activeImported?.characterKind === 'glb_3d'
  ) {
    return true;
  }
  return settings.renderMode !== '2d';
}

function syncEngine3DState(): void {
  if (!engine3d) return;
  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  engine3d.setPurrAllowed(!isPurrMutedCharacter(activeCat?.id));
  const kbLayout: KeyboardLayoutId = normalizeKeyboardLayout(settings.keyboardLayout);
  const kbOrient: KeyboardOrientation = settings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat';
  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  const collar: CollarColorId =
    settings.collarColor === 'red' ||
    settings.collarColor === 'blue' ||
    settings.collarColor === 'pink' ||
    settings.collarColor === 'green'
      ? settings.collarColor
      : 'none';

  engine3d.showKeyBubbles = settings.showKeyBubbles;
  engine3d.setRenderStyle('3d');
  ensureWardrobeAssetsLoaded();
  if (activeCat && !engine3d.isHandoverActive()) {
    engine3d.setCatSkin(activeCat);
  }
  const plaza3d = isNonCatBreedId(activeCat?.id) ? null : getActivePlaza3DCharacter();
  engine3d.setPlazaCustomCharacter(plaza3d);
  const isOpenChar = Boolean(plaza3d) || isActiveOpenCharacter(activeCat?.id);
  const isNonCat = isNonCatBreedId(activeCat?.id) || isOpenChar;
  if (activeCat && wardrobeParts3d) {
    void wardrobeParts3d.apply(isNonCat ? null : getActiveCustomParts3D(), activeCat);
  }
  const effectiveAcc = isOpenChar
    ? createEmptyLoadout()
    : filterWardrobeLoadoutForBreed(activeCat?.id, getRenderWardrobeLoadout());
  const hasPlazaNeck = Boolean(
    effectiveAcc.neck ||
      effectiveAcc.customSlotAccessories?.neck?.dataUrl ||
      effectiveAcc.customSlotMeta?.neck ||
      effectiveAcc.communitySlotAccessories?.neck?.spec ||
      effectiveAcc.communitySlotMeta?.neck,
  );
  const headphonesOn = isNonCat ? false : shouldWearHeadphonesNow();

  if (wardrobeAcc3d) {
    wardrobeAcc3d.apply({
      ...effectiveAcc,
      headset: headphonesOn,
    });
  } else {
    engine3d.setHeadphones(headphonesOn);
  }
  const suppressCollar3d = isNonCat || hasPlazaNeck || isPianoNeckSuppressedNow();
  const suppressNameTag3d = isNonCat || isPianoNeckSuppressedNow();
  engine3d.setCollar(suppressCollar3d ? 'none' : collar);
  engine3d.setNameTag(
    suppressNameTag3d
      ? { enabled: false, name: '' }
      : buildNameTagConfigForCat({
          catId: activeCat?.id ?? settings.catBreed,
          customCatName: activeCat?.name,
          builtin: activeCat?.builtin !== false,
          collarColor: collar,
          catNameTags: settings.catNameTags,
          hasPlazaNeck,
        }),
  );
  engine3d.setTabletActive(shouldUseTabletNow());
  engine3d.setGamepadActive(shouldUseGamepadNow());
  engine3d.setGameActive(gameActive || gpuEcoActive);
  if (!settings.trackpadEnabled) lastPadPoints = [];
  engine3d.setTrackpad(settings.trackpadEnabled === true);
  engine3d.onTrackpad(lastPadPoints);
  engine3d.setKeyboardConfig(kbLayout, kbOrient, settings.whiteKeyboard === true);
  engine3d.setTailKeyConfig(tailMode, tailIds);
  engine3d.setPrivacyMode(privacyActive);
  engine3d.setCrownVisible(isGoldenCrownActive(), getActiveCrownVariant());
  engine3d.setCompanionHabits(latestCompanionHabits);
  engine3d.setNightLampActive(companionNightLampActive, false);
  engine3d.setEyeGazeMode(settings.eyeGazeMode === 'window' ? 'window' : 'screen');
  // Win7 ULW composites via offscreen readback (~30 FPS max); cap 3D FPS to 30 and
  // clamp software WebGL (SwiftShader) DPR to 1.0 so CPU/GPU stay lean with zero wasted frames.
  engine3d.setMaxDprCap(isWin7Ulw && engine3d.isSoftwareRenderer() ? 1.0 : 1.25);
  engine3d.setFpsCap(
    isWin7Ulw
      ? 30
      : settings.fpsCap === 30
        ? 30
        : settings.fpsCap === 60
          ? 60
          : settings.fpsCap === 999
            ? 999
            : 0,
  );
  engine3d.setPeekEdge(currentPeekEdge);
  engine3d.setPeekPreview(currentPeekPreviewEdge);
  engine3d.resize();
  scheduleAgentBubbleLayout();
  syncNightLampHitRectToBackend();
  syncCompanionGiftHitRectToBackend();
}

function syncEngine2DState(): void {
  if (!engine) return;
  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  const nextCatId = activeCat?.id || 'black';
  engine.setPurrAllowed(!isPurrMutedCharacter(nextCatId));
  const kbLayout: KeyboardLayoutId = normalizeKeyboardLayout(settings.keyboardLayout);
  const kbOrient: KeyboardOrientation = settings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat';
  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  const collarColor: CollarColorId =
    settings.collarColor === 'red' ||
    settings.collarColor === 'blue' ||
    settings.collarColor === 'pink' ||
    settings.collarColor === 'green'
      ? settings.collarColor
      : 'none';
  const eyeGazeMode: 'screen' | 'window' = settings.eyeGazeMode === 'window' ? 'window' : 'screen';
  const fpsCapNum =
    settings.fpsCap === 30 ? 30 : settings.fpsCap === 60 ? 60 : settings.fpsCap === 999 ? 999 : 0;

  engine.syncPrivacyLabel();
  engine.showKeyBubbles = settings.showKeyBubbles;
  engine.setCatAppearance(nextCatId, activeCat);
  ensureWardrobeAssetsLoaded();
  const plazaSprite2d = isNonCatBreedId(nextCatId) ? null : getActivePlazaSprite2D();
  engine.setPlazaSprite2D(plazaSprite2d);
  const isOpen2d = Boolean(plazaSprite2d) || isActiveOpenCharacter(nextCatId);
  const effectiveAcc2d = getRenderWardrobeLoadout();
  const hasParts2d = Boolean(getActiveCustomParts2D());
  const hasPlazaNeck2d = Boolean(
    effectiveAcc2d.neck ||
      effectiveAcc2d.customSlotAccessories?.neck?.dataUrl ||
      effectiveAcc2d.customSlotMeta?.neck ||
      effectiveAcc2d.communitySlotAccessories?.neck?.spec ||
      effectiveAcc2d.communitySlotMeta?.neck,
  );
  const useNative2dHeadset = isOpen2d
    ? false
    : wardrobeAccMod
      ? wardrobeAccMod.shouldUseNative2DHeadset(
          { ...effectiveAcc2d, headset: shouldWearHeadphonesNow() },
          hasParts2d,
        )
      : shouldWearHeadphonesNow() && !hasParts2d;
  engine.setHeadphones(useNative2dHeadset);
  engine.setNameTag(
    isOpen2d || isPianoNeckSuppressedNow()
      ? { enabled: false, name: '' }
      : buildNameTagConfigForCat({
          catId: activeCat?.id ?? settings.catBreed,
          customCatName: activeCat?.name,
          builtin: activeCat?.builtin !== false,
          collarColor,
          catNameTags: settings.catNameTags,
          hasPlazaNeck: hasPlazaNeck2d,
        }),
  );
  engine.setTabletActive(shouldUseTabletNow());
  engine.setGamepadActive(shouldUseGamepadNow());
  engine.setGameActive(gameActive || gpuEcoActive);
  if (!settings.trackpadEnabled) lastPadPoints = [];
  engine.setTrackpad(settings.trackpadEnabled === true);
  engine.onTrackpad(lastPadPoints);
  engine.setKeyboardConfig(kbLayout, kbOrient, settings.whiteKeyboard === true);
  engine.setTailKeyConfig(tailMode, tailIds);
  engine.setPrivacyMode(privacyActive);
  engine.setCrownVisible(isGoldenCrownActive(), getActiveCrownVariant());
  engine.setCompanionHabits(latestCompanionHabits);
  engine.setNightLampActive(companionNightLampActive, false);
  engine.setSantaHatVisible(isSantaHatActive());
  engine.setChristmasScarfVisible(isChristmasScarfActive());
  engine.setEyeGazeMode(eyeGazeMode);
  engine.setFpsCap(fpsCapNum);
  engine.setPeekEdge(currentPeekEdge);
  engine.setPeekPreview(currentPeekPreviewEdge);
  engine.setDisplaySleeping(displaySleeping);
  if (!sliderDragging) {
    engine.setRenderScale(settings.scale);
  }
  if (tailPickerOpen) {
    engine.setTailPickerActive(true, tailPickerSelection);
  }
  engine.resize();
  scheduleAgentBubbleLayout();
  syncNightLampHitRectToBackend();
  syncCompanionGiftHitRectToBackend();
}

function disposeEngine2D(): void {
  if (!engine) return;
  if (fishingControllerKind === '2d') {
    disposeFishingController();
  }
  if (pianoControllerKind === '2d') {
    disposePianoController();
  }
  flushDeferredPianoDisposals(false);
  const old = engine;
  engine = null;
  old.onDeepSleep = null;
  old.onInteractionSync = null;
  old.onTreatUpdate = null;
  old.onRenderFishingCatOverlay = null;
  old.onDrawCustomFishingArm = null;
  old.onAfterRender = null;
  old.stop();
  old.releaseCachedResources();
  canvas.width = 1;
  canvas.height = 1;
  canvas.classList.add('hidden');
}

function cancelPending2dDispose(): void {
  if (dispose2dTimer !== null) {
    window.clearTimeout(dispose2dTimer);
    dispose2dTimer = null;
  }
}

function schedule2dDisposeIf3D(): void {
  cancelPending2dDispose();
  if (!engine || !active3d || tailPickerOpen || !wants3DNow()) return;
  dispose2dTimer = window.setTimeout(() => {
    dispose2dTimer = null;
    if (engine && active3d && !tailPickerOpen && wants3DNow()) {
      disposeEngine2D();
      void invoke('trim_idle_memory').catch(() => {});
    }
  }, IDLE_2D_DISPOSE_MS);
}

function ensureEngine2D(): Promise<KuroCatEngine | null> {
  if (engine) return Promise.resolve(engine);
  if (loading2dPromise) return loading2dPromise;
  loading2dPromise = import('./catEngine')
    .then(({ KuroCatEngine }) => {
      if (engine) return engine;
      const created = new KuroCatEngine(canvas);
      created.onDeepSleep = () => {
        pruneUnusedWardrobeAssets();
        void invoke('trim_idle_memory').catch(() => {});
      };
      created.onInteractionSync = syncPetInteractionToLive;
      created.onTreatUpdate = (st) => handleTreatEngineUpdate('2d', st);
      created.onNightLampReady = () => refreshNightLampOverlayAndHitRect();
      attachEngine2DAfterRender(created);
      lastTreatFedCount2d = 0;
      engine = created;
      syncEngine2DState();
      return created;
    })
    .catch((err) => {
      console.error('Failed to lazy-load 2D engine:', err);
      return null;
    })
    .finally(() => {
      loading2dPromise = null;
    });
  return loading2dPromise;
}

function activateRenderEngine(): void {
  const want3d = wants3DNow();
  if (!want3d) {
    if (cafeModeActive) {
      stopCafeDesktop();
    } else if (cafePendingStart) {
      cafePendingStart = false;
      syncExclusiveSceneActiveToBackend();
    }
    const handoffFrom3d = fishingSnapshot.active && fishingControllerKind === '3d';
    if (handoffFrom3d) {
      stopFishingDesktop();
      fishingPendingStart = true;
    }
    const pianoHandoffFrom3d = pianoModeActive && pianoControllerKind === '3d';
    const pianoHandoffPiece3d = pianoHandoffFrom3d
      ? pianoController?.getSnapshot().pieceKey
      : undefined;
    if (pianoHandoffFrom3d) {
      stopPianoDesktop();
      pianoPendingStart = true;
      pianoPendingPieceKey = pianoHandoffPiece3d;
    }
    cancelPending2dDispose();
    if (active3d) {
      if (treatModeActive) {
        suppressTreatEndSync = true;
        engine3d?.stopTreatMode();
        suppressTreatEndSync = false;
      }
      engine3d?.setThinkingMode(false);
      engine3d?.stop();
      canvas3d.classList.remove('webgl-probe-init');
      canvas3d.classList.add('hidden');
      active3d = false;
      win7ResetFrameCacheFn?.();
    }
    canvas3d.classList.remove('webgl-probe-init');
    canvas.classList.remove('hidden');
    if (engine) {
      syncEngine2DState();
      if (!visitCoopHostEnginePaused) {
        engine.start();
      }
      agentCompanion.syncExternalActivityState();
      scheduleAgentBubbleLayout();
      scheduleHostSkillAvatarRefresh();
      if (treatModeActive) {
        suppressTreatEndSync = true;
        engine.startTreatMode(treatActiveFlavor);
        suppressTreatEndSync = false;
        renderTreatHud(engine.getTreatStatus());
      }
      if (tailPickerOpen) {
        syncTailPickerSelection();
      }
      if (fishingPendingStart) {
        const pendingCatch = fishingPendingTestCatch ?? undefined;
        fishingPendingStart = false;
        fishingPendingTestCatch = null;
        void startFishingDesktop(pendingCatch);
      }
      if (pianoPendingStart) {
        const pendingKey = pianoPendingPieceKey;
        pianoPendingStart = false;
        pianoPendingPieceKey = undefined;
        void startPianoDesktop(pendingKey);
      }
    } else {
      void ensureEngine2D().then((loaded) => {
        if (!loaded || wants3DNow()) return;
        canvas3d.classList.add('hidden');
        canvas.classList.remove('hidden');
        syncEngine2DState();
        if (!visitCoopHostEnginePaused) {
          loaded.start();
        }
        agentCompanion.syncExternalActivityState();
        scheduleAgentBubbleLayout();
        if (treatModeActive) {
          suppressTreatEndSync = true;
          loaded.startTreatMode(treatActiveFlavor);
          suppressTreatEndSync = false;
          renderTreatHud(loaded.getTreatStatus());
        }
        if (tailPickerOpen) {
          syncTailPickerSelection();
        }
        if (fishingPendingStart) {
          const pendingCatch = fishingPendingTestCatch ?? undefined;
          fishingPendingStart = false;
          fishingPendingTestCatch = null;
          void startFishingDesktop(pendingCatch);
        }
        if (pianoPendingStart) {
          const pendingKey = pianoPendingPieceKey;
          pianoPendingStart = false;
          pianoPendingPieceKey = undefined;
          void startPianoDesktop(pendingKey);
        }
      });
    }
    schedule3dDisposeIf2D();
    return;
  }

  const handoffFrom2d = fishingSnapshot.active && fishingControllerKind === '2d';
  if (handoffFrom2d) {
    stopFishingDesktop();
    fishingPendingStart = true;
  }
  const pianoHandoffFrom2d = pianoModeActive && pianoControllerKind === '2d';
  const pianoHandoffPiece2d = pianoHandoffFrom2d
    ? pianoController?.getSnapshot().pieceKey
    : undefined;
  if (pianoHandoffFrom2d) {
    stopPianoDesktop();
    pianoPendingStart = true;
    pianoPendingPieceKey = pianoHandoffPiece2d;
  }
  cancelPending3dDispose();

  if (engine3d && engine3d.isContextLost()) {
    disposeEngine3D();
  }

  if (engine3d) {
    syncEngine3DState();
    if (!active3d) {
      if (engine) {
        if (treatModeActive) {
          suppressTreatEndSync = true;
          engine.stopTreatMode();
          suppressTreatEndSync = false;
        }
        engine.setThinkingMode(false);
        engine.stop();
        engine.releaseCachedResources();
        canvas.width = 1;
        canvas.height = 1;
      }
      canvas.classList.add('hidden');
      canvas3d.classList.remove('hidden', 'webgl-probe-init');
      engine3d.resize();
      if (!displaySleeping && !visitCoopHostEnginePaused) {
        engine3d.start();
      }
      active3d = true;
      win7ResetFrameCacheFn?.();
      agentCompanion.syncExternalActivityState();
      scheduleAgentBubbleLayout();
      scheduleHostSkillAvatarRefresh();
      if (treatModeActive) {
        suppressTreatEndSync = true;
        engine3d.startTreatMode(treatActiveFlavor);
        suppressTreatEndSync = false;
        renderTreatHud(engine3d.getTreatStatus());
      }
    }
    if (fishingPendingStart) {
      const pendingCatch = fishingPendingTestCatch ?? undefined;
      fishingPendingStart = false;
      fishingPendingTestCatch = null;
      void startFishingDesktop(pendingCatch);
    }
    if (cafePendingStart) {
      cafePendingStart = false;
      void startCafeDesktop();
    }
    if (pianoPendingStart) {
      const pendingKey = pianoPendingPieceKey;
      pianoPendingStart = false;
      pianoPendingPieceKey = undefined;
      void startPianoDesktop(pendingKey);
    }
    schedule2dDisposeIf3D();
    return;
  }

  if (!loading3dPromise) {
    if (canvas3dDirty) {
      replaceCanvas3d();
    }
    loading3dPromise = Promise.all([
      import('./catEngine3d'),
      loadWardrobeAccModule(),
      import('./wardrobeParts3d'),
    ])
      .then(([{ KuroCatEngine3D }, accMod, parts3dMod]) => {
        if (canvas3dDirty) {
          replaceCanvas3d();
        }
        // WebKitGTK with ON_DEMAND hardware acceleration can fail or lose WebGL context
        // when getContext() is called on a `display: none` (0x0) canvas. Give #pet-canvas-3d
        // a real non-zero invisible layout box during context acquisition.
        const wasHidden = canvas3d.classList.contains('hidden');
        if (wasHidden) {
          canvas3d.classList.remove('hidden');
          canvas3d.classList.add('webgl-probe-init');
        }
        const stage = canvas3d.parentElement;
        const initW = Math.max(1, stage ? stage.clientWidth : canvas3d.clientWidth || window.innerWidth || 420);
        const initH = Math.max(1, stage ? stage.clientHeight : canvas3d.clientHeight || window.innerHeight || 440);
        if (canvas3d.width < 2 || canvas3d.height < 2) {
          canvas3d.width = initW;
          canvas3d.height = initH;
        }
        const created = new KuroCatEngine3D(canvas3d, { embedded: false, stageHost });
        if (created.isContextLost()) {
          created.dispose();
          replaceCanvas3d();
          throw new Error('WebGL context lost immediately after creation');
        }
        engine3d = created;
        wardrobeAcc3d = new accMod.AccessoryStage3D(created);
        wardrobeParts3d = new parts3dMod.CustomParts3DStage(created);
        engine3d.setDisplaySleeping(displaySleeping);
        lastTreatFedCount3d = 0;
        engine3d.onDeepSleep = () => {
          pruneUnusedWardrobeAssets();
          void invoke('trim_idle_memory').catch(() => {});
        };
        engine3d.onInteractionSync = syncPetInteractionToLive;
        engine3d.onTreatUpdate = (st) => handleTreatEngineUpdate('3d', st);
        engine3d.onNightLampReady = () => refreshNightLampOverlayAndHitRect();
        attachEngine3DAfterRender(engine3d);
        engine3d.setKnittingState(knittingPersisted);
        engine3d.setKnittingSuppressed(isVisitSuppressingKnitting());
        engine3d.onKnittingChange = (snap, reason) => {
          knittingPersisted = {
            enabled: snap.enabled,
            totalSeconds: snap.totalSeconds,
            santaHatUnlocked: snap.santaHatUnlocked,
            wearSantaHat: snap.wearSantaHat,
            santaHatBubbleDismissed: snap.santaHatBubbleDismissed,
            scarfSeconds: snap.scarfSeconds,
            christmasScarfUnlocked: snap.christmasScarfUnlocked,
            wearChristmasScarf: snap.wearChristmasScarf,
            christmasScarfBubbleDismissed: snap.christmasScarfBubbleDismissed,
            sessionsCount: snap.sessionsCount,
          };
          const immediate = reason !== 'progress';
          persistKnittingState(immediate);
          if (reason === 'unlocked' || reason === 'hat' || reason === 'scarf') {
            if (
              snap.wearSantaHat &&
              (fishingSnapshot.wearCrown ||
                fishingSnapshot.wearDiamondCrown ||
                fishingSnapshot.wearTwinCrown)
            ) {
              fishingSnapshot.wearCrown = false;
              fishingSnapshot.wearDiamondCrown = false;
              fishingSnapshot.wearTwinCrown = false;
              syncCrownOnRenderEngines();
              fishingController?.applySnapshotFromStore(fishingSnapshot);
              syncFishingSnapshotToBackend(true);
            }
            engine?.setSantaHatVisible(isSantaHatActive());
            engine?.setChristmasScarfVisible(isChristmasScarfActive());
            if (active3d && engine3d && wardrobeAcc3d) {
              const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
              const effectiveAcc = filterWardrobeLoadoutForBreed(activeCat?.id, getRenderWardrobeLoadout());
              wardrobeAcc3d.apply({
                ...effectiveAcc,
                headset: isNonCatBreedId(activeCat?.id) ? false : shouldWearHeadphonesNow(),
              });
            }
            syncSantaHatBubbleUI();
            scheduleAgentBubbleLayout();
            notifyHostAppearanceUpdated();
          }
        };
        webgl3dUnavailable = false;
        deferred3DRecoveryPending = false;
        webglContextLostRecoveryAttempts = 0;
        if (webglContextLostRecoveryTimer !== null) {
          window.clearTimeout(webglContextLostRecoveryTimer);
          webglContextLostRecoveryTimer = null;
        }
        activateRenderEngine();
        if (fishingPendingStart) {
          const pendingCatch = fishingPendingTestCatch ?? undefined;
          fishingPendingStart = false;
          fishingPendingTestCatch = null;
          void startFishingDesktop(pendingCatch);
        }
        if (cafePendingStart) {
          cafePendingStart = false;
          void startCafeDesktop();
        }
        if (pianoPendingStart) {
          const pendingKey = pianoPendingPieceKey;
          pianoPendingStart = false;
          pianoPendingPieceKey = undefined;
          void startPianoDesktop(pendingKey);
        }
      })
      .catch((err) => {
        console.warn('[KuroCat-3D] unavailable, falling back to 2D mode:', err);
        cafePendingStart = false;
        active3d = false;
        syncExclusiveSceneActiveToBackend();
        replaceCanvas3d();
        canvas3d.classList.remove('webgl-probe-init');
        canvas3d.classList.add('hidden');
        canvas.classList.remove('hidden');
        // While a fullscreen game or display sleep is still active (#314), never latch
        // `webgl3dUnavailable` or persist `renderMode: '2d'`: stay in temporary 2D and
        // automatically rebuild 3D once the game exits or display wakes.
        if (gameActive || gpuEcoActive || displaySleeping) {
          deferred3DRecoveryPending = true;
          webglContextLostRecoveryAttempts = 0;
          if (webglContextLostRecoveryTimer !== null) {
            window.clearTimeout(webglContextLostRecoveryTimer);
            webglContextLostRecoveryTimer = null;
          }
          pianoPendingStart = false;
          pianoPendingPieceKey = undefined;
          pianoLoadingOverlayActive = false;
          if (coopTransitionOverlay.getCurrentGame() === 'piano') {
            coopTransitionOverlay.hide(true);
          }
          syncExclusiveSceneActiveToBackend();
          if (engine) {
            syncEngine2DState();
            if (!visitCoopHostEnginePaused) {
              engine.start();
            }
          } else {
            void ensureEngine2D().then((loaded) => {
              if (!loaded || active3d) return;
              canvas3d.classList.add('hidden');
              canvas.classList.remove('hidden');
              syncEngine2DState();
              if (!visitCoopHostEnginePaused) {
                loaded.start();
              }
            });
          }
          return;
        }
        // During transient post-`webglcontextlost` recovery (#292), keep rendering 2D temporarily
        // and retry with backoff BEFORE persisting `{ renderMode: '2d', catBreed: 'black' }`.
        if (
          webglContextLostRecoveryAttempts > 0 &&
          webglContextLostRecoveryAttempts < WEBGL_RECOVERY_BACKOFF_MS.length
        ) {
          pianoPendingStart = false;
          pianoPendingPieceKey = undefined;
          pianoLoadingOverlayActive = false;
          if (coopTransitionOverlay.getCurrentGame() === 'piano') {
            coopTransitionOverlay.hide(true);
          }
          syncExclusiveSceneActiveToBackend();
          const delayMs = WEBGL_RECOVERY_BACKOFF_MS[webglContextLostRecoveryAttempts];
          webglContextLostRecoveryAttempts += 1;
          scheduleDeferred3DRecovery(delayMs);
          if (engine) {
            syncEngine2DState();
            if (!visitCoopHostEnginePaused) {
              engine.start();
            }
          } else {
            void ensureEngine2D().then((loaded) => {
              if (!loaded || active3d) return;
              canvas3d.classList.add('hidden');
              canvas.classList.remove('hidden');
              syncEngine2DState();
              if (!visitCoopHostEnginePaused) {
                loaded.start();
              }
            });
          }
          return;
        }
        webglContextLostRecoveryAttempts = 0;
        webgl3dUnavailable = true;
        if (settings.renderMode !== '2d' || settings.catBreed === 'naiwa') {
          const fallbackSettings: AppSettings = {
            ...settings,
            renderMode: '2d',
            catBreed: settings.catBreed === 'naiwa' ? 'black' : settings.catBreed,
          };
          settings = fallbackSettings;
          if (isTauriRuntime) {
            void invoke('update_settings', { patch: fallbackSettings }).catch(() => {});
          }
        }
        activateRenderEngine();
      })
      .finally(() => {
        loading3dPromise = null;
      });
  }
}

function formatBreedPillLabel(cat: CatSkinConfig): string {
  const displayName = localizeBreedName(cat.id, cat.name, cat.builtin);
  if (cat.emoji) {
    return displayName.startsWith(cat.emoji) ? displayName : `${cat.emoji} ${displayName}`;
  }
  return `🐱 ${displayName}`;
}

function formatHeaderCatName(cat: CatSkinConfig): string {
  const emoji = cat.emoji || '🐱';
  const displayName = localizeBreedName(cat.id, cat.name, cat.builtin);
  const bareName =
    cat.emoji && displayName.startsWith(cat.emoji)
      ? displayName.slice(cat.emoji.length).trimStart()
      : displayName;
  return `${emoji} KuroCat ${bareName}`;
}

function renderBreedPills(): void {
  if (!breedPillsEl) return;
  breedPillsEl.innerHTML = '';
  // Keep 3D-only companions (e.g. Naiwa) visible even in 2D mode (#292); clicking auto-switches to 3D.
  const visibleCats = catList;
  for (const cat of visibleCats) {
    const btn = document.createElement('button');
    btn.className = 'breed-pill';
    btn.dataset.breed = cat.id;
    const baseLabel = formatBreedPillLabel(cat);
    const label = cat.id === 'naiwa' && settings.renderMode === '2d' ? `${baseLabel} (3D)` : baseLabel;
    btn.textContent = label;
    btn.title = label;
    const accent = cat.accentColor || (cat.id === 'ragdoll' ? '#7ac7ff' : '#c8f538');
    btn.style.setProperty('--pill-accent', accent);
    btn.classList.toggle('active', cat.id === settings.catBreed);
    breedPillsEl.appendChild(btn);
  }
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
  if (volumeValueEl) {
    volumeValueEl.textContent = effectivelyMuted ? t('menu.muted_short') : `${pctNum}%`;
    volumeValueEl.classList.toggle('is-muted', effectivelyMuted);
  }
  if (btnVolumeMuteEl) {
    btnVolumeMuteEl.classList.toggle('is-muted', effectivelyMuted);
    btnVolumeMuteEl.setAttribute('aria-pressed', effectivelyMuted ? 'true' : 'false');
  }
}

function isPianoRhythmActiveNow(): boolean {
  return Boolean(
    pianoModeActive && document.documentElement.classList.contains('piano-rhythm-active'),
  );
}

function syncClickThroughLockedClass(): void {
  const lockedNow = Boolean(settings.clickThroughLocked && !altOverride);
  document.documentElement.classList.toggle('pet-click-through-locked', lockedNow);
}

function isHoverFadeSuppressedLocally(): boolean {
  const draggingNow =
    canvas.classList.contains('pet-dragging') || canvas3d.classList.contains('pet-dragging');
  return (
    privacyActive ||
    treatModeActive ||
    isPianoRhythmActiveNow() ||
    tailPickerOpen ||
    opacitySliderDragging ||
    draggingNow ||
    (settings.hoverFadeMode !== 'ctrl' && settings.hoverFadeMode !== 'locked')
  );
}

function clearHoverFadeRestoreTimer(): void {
  if (hoverFadeRestoreTimer !== null) {
    window.clearTimeout(hoverFadeRestoreTimer);
    hoverFadeRestoreTimer = null;
  }
}

function setOpacityDraggingClass(dragging: boolean): void {
  canvas.classList.toggle('opacity-dragging', dragging);
  canvas3d.classList.toggle('opacity-dragging', dragging);
  skillDockEl?.classList.toggle('opacity-dragging', dragging);
  overheadStackEl?.classList.toggle('opacity-dragging', dragging);
}

function applyPetOpacity(opacityVal: number | undefined): void {
  const clamped = normalizeOpacity(opacityVal);
  const faded = hoverFadeVisualActive && !isHoverFadeSuppressedLocally();
  const effective = faded ? Math.min(clamped, HOVER_FADE_TARGET_OPACITY) : clamped;
  // On Win7/8 ULW mode, transparency is composited natively via UpdateLayeredWindow
  // SourceConstantAlpha, so keep the offscreen 2D canvas opaque to preserve alpha precision.
  const cssOpacity = isWin7Ulw ? '1' : effective.toFixed(3);
  canvas.style.opacity = cssOpacity;
  canvas3d.style.opacity = cssOpacity;
  document.documentElement.style.setProperty('--pet-canvas-opacity', cssOpacity);
  if (skillDockEl) {
    const insideOverhead = Boolean(overheadStackEl && skillDockEl.parentElement === overheadStackEl);
    const dockOpacity =
      insideOverhead && faded ? '' : effective < 0.999 ? effective.toFixed(3) : '';
    skillDockEl.style.opacity = isWin7Ulw ? '' : dockOpacity;
  }
  if (overheadStackEl) {
    overheadStackEl.style.opacity = isWin7Ulw ? '' : faded ? HOVER_FADE_TARGET_OPACITY.toFixed(3) : '';
  }
  if (agentBubbleEl) {
    agentBubbleEl.style.opacity = isWin7Ulw ? '' : faded ? HOVER_FADE_TARGET_OPACITY.toFixed(3) : '';
  }
  if (fishingTopBarEl) {
    fishingTopBarEl.style.opacity = isWin7Ulw ? '' : faded ? HOVER_FADE_TARGET_OPACITY.toFixed(3) : '';
  }
  if (pianoTopBarEl) {
    pianoTopBarEl.style.opacity = isWin7Ulw ? '' : faded ? HOVER_FADE_TARGET_OPACITY.toFixed(3) : '';
  }
  if (cafeTopBarEl) {
    cafeTopBarEl.style.opacity = isWin7Ulw ? '' : faded ? HOVER_FADE_TARGET_OPACITY.toFixed(3) : '';
  }
}

// ---- Unified Desktop Floating HUD Display Mode (#299: auto | always | hidden) ----
const hudModeToastEl = document.getElementById('hud-mode-toast') as HTMLDivElement | null;
let desktopHudStageHover = false;
let desktopHudLeaveTimer: number | null = null;
let desktopHudIntroTimer: number | null = null;
let hudModeToastTimer: number | null = null;

function resolveDesktopHudMode(): 'auto' | 'always' | 'hidden' {
  return settings.desktopHudMode === 'always' || settings.desktopHudMode === 'hidden'
    ? settings.desktopHudMode
    : 'auto';
}

function syncDesktopHudModeAttribute(): void {
  const mode = resolveDesktopHudMode();
  document.documentElement.dataset.hudMode = mode;
  if (mode === 'hidden') {
    if (desktopHudLeaveTimer !== null) {
      window.clearTimeout(desktopHudLeaveTimer);
      desktopHudLeaveTimer = null;
    }
    if (desktopHudIntroTimer !== null) {
      window.clearTimeout(desktopHudIntroTimer);
      desktopHudIntroTimer = null;
    }
    desktopHudStageHover = false;
    document.documentElement.classList.remove('kc-hud-stage-hover', 'kc-hud-intro-reveal');
  }
  syncWin7OverlayFn?.(false);
}

function setDesktopHudStageHover(inside: boolean): void {
  if (resolveDesktopHudMode() === 'hidden') inside = false;
  if (inside) {
    if (desktopHudLeaveTimer !== null) {
      window.clearTimeout(desktopHudLeaveTimer);
      desktopHudLeaveTimer = null;
    }
    if (!desktopHudStageHover) {
      desktopHudStageHover = true;
      document.documentElement.classList.add('kc-hud-stage-hover');
      syncWin7OverlayFn?.(false);
    }
    return;
  }
  if (!desktopHudStageHover || desktopHudLeaveTimer !== null) return;
  desktopHudLeaveTimer = window.setTimeout(() => {
    desktopHudLeaveTimer = null;
    desktopHudStageHover = false;
    document.documentElement.classList.remove('kc-hud-stage-hover');
    syncWin7OverlayFn?.(false);
  }, 750);
}

function triggerDesktopHudIntroReveal(durationMs = 2200): void {
  if (resolveDesktopHudMode() !== 'auto') return;
  document.documentElement.classList.add('kc-hud-intro-reveal');
  if (desktopHudIntroTimer !== null) window.clearTimeout(desktopHudIntroTimer);
  desktopHudIntroTimer = window.setTimeout(() => {
    desktopHudIntroTimer = null;
    document.documentElement.classList.remove('kc-hud-intro-reveal');
    syncWin7OverlayFn?.(false);
  }, durationMs);
  syncWin7OverlayFn?.(false);
}

function showDesktopHudToggleToast(mode: string, hotkey?: string): void {
  if (!hudModeToastEl) return;
  const hk = (hotkey ?? settings.hudHotkey ?? '').trim();
  const formattedHk = hk && isMacPlatform()
    ? hk.replace(/Ctrl/g, '⌃').replace(/Alt/g, '⌥').replace(/Shift/g, '⇧')
    : hk;
  let text: string;
  if (mode === 'hidden') {
    text = formattedHk
      ? t('toast.desktop_hud_hidden_hk', { hotkey: formattedHk })
      : t('toast.desktop_hud_hidden');
  } else if (mode === 'always') {
    text = t('toast.desktop_hud_always');
  } else {
    text = t('toast.desktop_hud_auto');
  }
  hudModeToastEl.textContent = text;
  hudModeToastEl.classList.add('show');
  syncWin7OverlayFn?.(false);
  if (hudModeToastTimer !== null) window.clearTimeout(hudModeToastTimer);
  hudModeToastTimer = window.setTimeout(() => {
    hudModeToastEl.classList.remove('show');
    hudModeToastTimer = null;
    syncWin7OverlayFn?.(false);
  }, 1900);
}

if (petStageEl) {
  let hostVisitStageHovered = false;
  petStageEl.addEventListener('pointerenter', () => {
    if (fishingSnapshot.active || cafeModeActive) {
      setDesktopHudStageHover((!settings.clickThroughLocked || altOverride) && !hoverFadeVisualActive);
    }
    hostVisitStageHovered = true;
    desktopVisit?.setHostStageHovered(true);
  });
  petStageEl.addEventListener('pointermove', () => {
    if (!hostVisitStageHovered) {
      hostVisitStageHovered = true;
      desktopVisit?.setHostStageHovered(true);
    }
  });
  petStageEl.addEventListener('pointerleave', () => {
    if (fishingSnapshot.active || cafeModeActive) {
      setDesktopHudStageHover(false);
    }
    hostVisitStageHovered = false;
    desktopVisit?.setHostStageHovered(false);
  });
}
syncDesktopHudModeAttribute();

function setHoverFadeState(nextActive: boolean, immediateRestore = false): void {
  hoverFadeBackendActive = nextActive;
  const effectiveNext = nextActive && !isHoverFadeSuppressedLocally();
  if (effectiveNext) {
    clearHoverFadeRestoreTimer();
    if (!hoverFadeVisualActive) {
      hoverFadeVisualActive = true;
      applyPetOpacity(previewOpacityOverride ?? settings.opacity);
    }
    return;
  }
  if (!hoverFadeVisualActive) {
    clearHoverFadeRestoreTimer();
    return;
  }
  if (immediateRestore) {
    clearHoverFadeRestoreTimer();
    hoverFadeVisualActive = false;
    applyPetOpacity(previewOpacityOverride ?? settings.opacity);
    return;
  }
  if (hoverFadeRestoreTimer === null) {
    hoverFadeRestoreTimer = window.setTimeout(() => {
      hoverFadeRestoreTimer = null;
      if (!hoverFadeBackendActive || isHoverFadeSuppressedLocally()) {
        hoverFadeVisualActive = false;
        applyPetOpacity(previewOpacityOverride ?? settings.opacity);
      }
    }, HOVER_FADE_RESTORE_DELAY_MS);
  }
}

let adminStatus: { supported: boolean; elevated: boolean; captureExclusionSupported?: boolean } = {
  supported: false,
  elevated: false,
};

function syncMenuUI(): void {
  setActiveLocale(settings.language, resolvedBackendLocale);
  applyDomTranslations();
  lastLampClosePillW = 0;
  lastLampClosePillH = 0;
  refreshNightLampOverlayAndHitRect();
  btnSantaHatBubbleCloseEl?.setAttribute('aria-label', t('knitting.close_title'));
  syncSantaHatBubbleUI();
  engine3d?.syncPrivacyLabel();
  engine?.syncPrivacyLabel();
  fishingController?.refreshLocale?.();
  if (!settings.mcpEnabled || !settings.askBubbleEnabled) {
    askBubbleController?.clear();
  } else {
    askBubbleController?.refreshLocale();
  }
  companionDirector?.setSettings({
    mode: settings.companionMode ?? 'clingy',
    bubbleStyle: 'text',
    nightLamp: settings.companionNightLamp !== false,
  });

  syncClickThroughLockedClass();
  syncDesktopHudModeAttribute();
  if (settings.clickThroughLocked && !altOverride) {
    if (pianoModeActive) pianoController?.setStagePointerInside(false);
    setDesktopHudStageHover(false);
  }
  if (settings.hoverFadeMode !== 'ctrl' && settings.hoverFadeMode !== 'locked') {
    setHoverFadeState(false, true);
  }
  if (!opacitySliderDragging) {
    applyPetOpacity(settings.opacity);
  }

  const kbLayout: KeyboardLayoutId = normalizeKeyboardLayout(settings.keyboardLayout);
  const kbOrient: KeyboardOrientation = settings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat';
  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  const collarColor: CollarColorId =
    settings.collarColor === 'red' ||
    settings.collarColor === 'blue' ||
    settings.collarColor === 'pink' ||
    settings.collarColor === 'green'
      ? settings.collarColor
      : 'none';
  const isNonCat = isNonCatBreedId(settings.catBreed);
  const eyeGazeMode: 'screen' | 'window' = settings.eyeGazeMode === 'window' ? 'window' : 'screen';
  if (isNonCat && treatModeActive) {
    cleanupTreatModeDesktop(true);
  }
  if (cafeModeActive && isCafeUnsupportedBreedNow()) {
    stopCafeDesktop();
  }
  if (isPianoActiveOrLoading() && isPianoUnsupportedBreedNow()) {
    stopPianoDesktop();
  }

  if (menuEl) {
    const btnRestartAdmin = document.getElementById('btn-restart-admin') as HTMLButtonElement | null;
    const adminRestartLabel = document.getElementById('admin-restart-label');
    const adminText = t(adminStatus.elevated ? 'menu.admin_ready' : 'menu.admin_restart');
    if (btnRestartAdmin) {
      btnRestartAdmin.classList.toggle('hidden', !adminStatus.supported);
      btnRestartAdmin.disabled = adminStatus.elevated;
    }
    if (adminRestartLabel) {
      adminRestartLabel.textContent = adminText;
    }

    const setCheck = (id: string, on: boolean) => {
      const el = document.getElementById(id);
      if (el) el.textContent = on ? '✓' : '';
    };
    setCheck('chk-privacy', settings.privacyPasswordGuard !== false);
    setCheck('chk-hide-from-capture', Boolean(settings.hideFromCapture));
    const btnHideFromCapture = document.getElementById('btn-hide-from-capture') as HTMLButtonElement | null;
    if (btnHideFromCapture) {
      const captureHideSupported =
        adminStatus.captureExclusionSupported !== undefined
          ? adminStatus.captureExclusionSupported
          : isWindowsPlatform() || isMacPlatform();
      btnHideFromCapture.classList.toggle('hidden', !captureHideSupported);
    }
    setCheck('chk-bubbles', settings.showKeyBubbles);
    setCheck('chk-lock', settings.clickThroughLocked);
    setCheck('chk-sound', settings.soundEnabled);
    setCheck('chk-idle-purr', Boolean(settings.idlePurrEnabled));
    setCheck('chk-typing-sound', Boolean(settings.typingSoundEnabled));
    document
      .getElementById('chk-switch-animation')
      ?.setAttribute('aria-checked', String(settings.laoWuHandover !== false));
    setCheck('chk-mute', Boolean(settings.soundMuted) || normalizeVolume(settings.soundVolume) <= 0.001);
    setCheck('chk-top', settings.alwaysOnTop);
    setCheck('chk-yield-fullscreen', Boolean(settings.yieldOnFullscreen));
    setCheck('chk-autostart', settings.autostart);
    setCheck('chk-autostart-admin', Boolean(settings.autostart && settings.autostartAdmin));
    const btnAutostartAdmin = document.getElementById('btn-autostart-admin') as HTMLButtonElement | null;
    if (btnAutostartAdmin) {
      btnAutostartAdmin.classList.toggle('hidden', !adminStatus.supported);
    }
    setCheck('chk-mcp', settings.mcpEnabled);

    if (!sliderDragging) {
      updateScaleSliderVisual(settings.scale);
    }
    if (!opacitySliderDragging) {
      updateOpacitySliderVisual(settings.opacity);
    }
    if (!volumeSliderDragging) {
      updateVolumeSliderVisual(settings.soundVolume, settings.soundMuted);
    }

    syncDeskOptions(settings, isMacPlatform(), padUnavailable);
    menuEl.querySelectorAll<HTMLButtonElement>('[data-kblayout]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.kblayout === kbLayout);
    });
    menuEl.querySelectorAll<HTMLButtonElement>('[data-kborient]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.kborient === kbOrient);
    });
    menuEl.querySelectorAll<HTMLButtonElement>('[data-tailmode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tailmode === tailMode);
    });
    const fpsCapStr =
      settings.fpsCap === 30
        ? '30'
        : settings.fpsCap === 60
          ? '60'
          : settings.fpsCap === 999
            ? '999'
            : '0';
    menuEl.querySelectorAll<HTMLButtonElement>('[data-fpscap]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.fpscap === fpsCapStr);
    });
    const langSetting = normalizeLanguageSetting(settings.language);
    menuEl.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === langSetting);
    });
    if (tailModeBadgeEl) {
      tailModeBadgeEl.textContent = t(`menu.tail_badge_${tailMode}`);
    }
    if (tailKeysCountEl) {
      tailKeysCountEl.textContent = t('menu.tail_keys_count', { count: tailIds.length });
    }
    renderBreedPills();

    const renderMode: DesktopRenderMode = settings.renderMode === '2d' ? '2d' : '3d';
    menuEl.querySelectorAll<HTMLButtonElement>('[data-rendermode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rendermode === renderMode);
    });
    menuEl.querySelectorAll<HTMLButtonElement>('[data-collar]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.collar === collarColor);
    });
    const curBreedId = (settings.catBreed || 'black').trim();
    const activeTagEntry: CatNameTagEntry = resolveCatNameTagEntry(
      curBreedId,
      settings.catNameTags,
      activeCat?.name,
      activeCat?.builtin !== false,
    );
    const breedSwitched = lastSyncedTagBreed !== curBreedId;
    lastSyncedTagBreed = curBreedId;
    const legacyTreatBtnEl = document.getElementById('btn-legacy-feed-treat');
    if (legacyTreatBtnEl) {
      legacyTreatBtnEl.classList.toggle('hidden', isNonCat);
    }
    const isDafeiyu = settings.catBreed === 'dafeiyu';
    const renderModeRowEl = document.getElementById('render-mode-row');
    if (renderModeRowEl) {
      // DaFeiYu is 2D-only and Naiwa is 3D-only — hide render mode switcher for both!
      renderModeRowEl.classList.toggle('hidden', isNonCat);
    }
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
      const menuAcc = filterWardrobeLoadoutForBreed(activeCat?.id, getRenderWardrobeLoadout());
      const hasPlazaNeckMenu = Boolean(
        menuAcc.neck ||
          menuAcc.customSlotAccessories?.neck?.dataUrl ||
          menuAcc.customSlotMeta?.neck ||
          menuAcc.communitySlotAccessories?.neck?.spec ||
          menuAcc.communitySlotMeta?.neck,
      );
      nameTagMatRowEl.classList.toggle(
        'hidden',
        isNonCat ||
          !!activeTagEntry.hidden ||
          activeTagEntry.name.length === 0 ||
          (collarColor === 'none' && !hasPlazaNeckMenu),
      );
    }
    menuEl.querySelectorAll<HTMLButtonElement>('[data-tagmat]').forEach((btn) => {
      const isActive = btn.dataset.tagmat === activeTagEntry.material;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
    });

    const headphoneMode: HeadphoneMode =
      settings.headphoneMode === 'auto' || settings.headphoneMode === 'on'
        ? settings.headphoneMode
        : 'off';
    menuEl.querySelectorAll<HTMLButtonElement>('[data-headphonemode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.headphonemode === headphoneMode);
    });
    const headphoneRowEl = document.getElementById('headphone-row');
    if (headphoneRowEl) {
      headphoneRowEl.classList.toggle('hidden', isNonCat);
    }

    const tabletMode =
      settings.tabletMode === 'mouse' || settings.tabletMode === 'tablet'
        ? settings.tabletMode
        : 'auto';
    menuEl.querySelectorAll<HTMLButtonElement>('[data-tabletmode]').forEach((btn) => {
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
    menuEl.querySelectorAll<HTMLButtonElement>('[data-gamepadmode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.gamepadmode === gamepadMode);
    });

    menuEl.querySelectorAll<HTMLButtonElement>('[data-eyegazemode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.eyegazemode === eyeGazeMode);
    });
    const hoverFadeMode: 'off' | 'ctrl' | 'locked' =
      settings.hoverFadeMode === 'ctrl' || settings.hoverFadeMode === 'locked'
        ? settings.hoverFadeMode
        : 'off';
    menuEl.querySelectorAll<HTMLButtonElement>('[data-hoverfade]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.hoverfade === hoverFadeMode);
    });
    const eyeGazeRowEl = document.getElementById('eye-gaze-row');
    if (eyeGazeRowEl) {
      eyeGazeRowEl.classList.toggle('hidden', isDafeiyu);
    }
    const gamepadRowEl = document.getElementById('gamepad-row');
    if (gamepadRowEl) {
      gamepadRowEl.classList.remove('hidden');
    }

    const headerEl = document.getElementById('menu-header');
    if (headerEl && activeCat) {
      headerEl.textContent = formatHeaderCatName(activeCat);
      headerEl.style.color = activeCat.accentColor || '#c8f538';
    }

    const updateLabelEl = document.getElementById('update-btn-label');
    if (updateLabelEl) {
      updateLabelEl.textContent = t('menu.check_update', { ver: appVersion }).replace(/\s*v[\d.]+$/i, '');
    }
  }

  const fpsCapNum =
    settings.fpsCap === 30 ? 30 : settings.fpsCap === 60 ? 60 : settings.fpsCap === 999 ? 999 : 0;
  if (engine) {
    engine.showKeyBubbles = settings.showKeyBubbles;
  }
  const nextCatId = activeCat?.id || 'black';
  const prevCatId = appliedCatId;
  const prevCatSkin = appliedCatSkin;
  const breedChanged = prevCatId !== null && prevCatId !== nextCatId;
  const draggingNow =
    canvas.classList.contains('pet-dragging') || canvas3d.classList.contains('pet-dragging');
  const peekingNow =
    currentPeekEdge !== 'none' ||
    (engine?.getPeekEdge() ?? 'none') !== 'none' ||
    (engine3d?.getPeekEdge() ?? 'none') !== 'none';
  const fishingNow = Boolean(fishingController?.isActive() || fishingSnapshot.active);
  const allowHandover =
    settings.laoWuHandover !== false &&
    !privacyActive &&
    !tailPickerOpen &&
    !treatModeActive &&
    !fishingNow &&
    !activeVisitCoopGame &&
    !visitCoopLoadingGame &&
    !draggingNow &&
    !peekingNow;

  engine?.setCatAppearance(nextCatId, activeCat);
  const nextIsOpenChar = isActiveOpenCharacter(nextCatId);
  const prevIsOpenChar = isActiveOpenCharacter(prevCatId ?? undefined);
  if (!allowHandover || !wants3DNow() || isNonCatBreedId(nextCatId) || nextIsOpenChar) {
    engine3d?.cancelHandover();
  } else if (
    breedChanged &&
    active3d &&
    engine3d &&
    !engine3d.isContextLost() &&
    !isNonCatBreedId(prevCatId) &&
    !prevIsOpenChar &&
    activeCat
  ) {
    engine3d.transitionToSkin(activeCat, prevCatSkin ?? undefined);
  }
  appliedCatId = nextCatId;
  appliedCatSkin = activeCat ? { ...activeCat } : null;

  ensureWardrobeAssetsLoaded();
  const plazaSprite2d = isNonCatBreedId(nextCatId) ? null : getActivePlazaSprite2D();
  engine?.setPlazaSprite2D(plazaSprite2d);
  engine3d?.setPlazaCustomCharacter(isNonCatBreedId(nextCatId) ? null : getActivePlaza3DCharacter());
  const isOpen2d = Boolean(plazaSprite2d) || nextIsOpenChar;
  const effectiveAcc2d = getRenderWardrobeLoadout();
  const hasParts2d = Boolean(getActiveCustomParts2D());
  const hasPlazaNeck2d = Boolean(
    effectiveAcc2d.neck ||
      effectiveAcc2d.customSlotAccessories?.neck?.dataUrl ||
      effectiveAcc2d.customSlotMeta?.neck ||
      effectiveAcc2d.communitySlotAccessories?.neck?.spec ||
      effectiveAcc2d.communitySlotMeta?.neck,
  );
  const useNative2dHeadset = isOpen2d
    ? false
    : wardrobeAccMod
      ? wardrobeAccMod.shouldUseNative2DHeadset(
          { ...effectiveAcc2d, headset: shouldWearHeadphonesNow() },
          hasParts2d,
        )
      : shouldWearHeadphonesNow() && !hasParts2d;
  engine?.setHeadphones(useNative2dHeadset);
  engine?.setNameTag(
    isOpen2d || isPianoNeckSuppressedNow()
      ? { enabled: false, name: '' }
      : buildNameTagConfigForCat({
          catId: activeCat?.id ?? settings.catBreed,
          customCatName: activeCat?.name,
          builtin: activeCat?.builtin !== false,
          collarColor,
          catNameTags: settings.catNameTags,
          hasPlazaNeck: hasPlazaNeck2d,
        }),
  );
  engine?.setTabletActive(shouldUseTabletNow());
  engine3d?.setTabletActive(shouldUseTabletNow());
  engine?.setGamepadActive(shouldUseGamepadNow());
  engine3d?.setGamepadActive(shouldUseGamepadNow());
  if (!settings.trackpadEnabled) lastPadPoints = [];
  engine?.setTrackpad(settings.trackpadEnabled === true);
  engine?.onTrackpad(lastPadPoints);
  engine?.setKeyboardConfig(kbLayout, kbOrient, settings.whiteKeyboard === true);
  engine?.setTailKeyConfig(tailMode, tailIds);
  engine?.setEyeGazeMode(eyeGazeMode);
  engine3d?.setEyeGazeMode(eyeGazeMode);
  engine?.setFpsCap(fpsCapNum);
  engine3d?.setFpsCap(isWin7Ulw ? 30 : fpsCapNum);
  if (!sliderDragging) {
    engine?.setRenderScale(settings.scale);
  }
  catAudio.setMasterVolume(normalizeVolume(settings.soundVolume));
  catAudio.setMuted(Boolean(settings.soundMuted));
  cafeController?.syncAudioSettings();
  pianoController?.syncAudioSettings();
  visitCoopModule?.syncAudioSettings?.();
  catAudio.setEnabled(settings.soundEnabled);
  const purrAllowed = !isPurrMutedCharacter(nextCatId);
  engine?.setPurrAllowed(purrAllowed);
  engine3d?.setPurrAllowed(purrAllowed);
  catAudio.setIdlePurrEnabled(purrAllowed ? Boolean(settings.idlePurrEnabled) : false);
  catAudio.setTypingSoundEnabled(Boolean(settings.typingSoundEnabled));
  activateRenderEngine();
  if (pianoModeActive && !isPianoUnsupportedBreedNow()) {
    pianoController?.syncPerformerBreed(settings.catBreed || 'black');
  }
  if (tailPickerOpen) syncTailPickerSelection();
  scheduleAgentBubbleLayout();
}

function syncWindowInteractiveState(): void {
  const open = Boolean(menuEl && !menuEl.classList.contains('hidden'));
  void invoke('set_menu_open', { open });
}

function syncTailPickerBounds(): void {
  if (!tailPickerOpen) {
    void invoke('set_tail_picker_bounds', { bounds: null });
    return;
  }

  const stageRect = petStageEl?.getBoundingClientRect();
  const baseLeft = stageRect && stageRect.width >= 4 ? stageRect.left : 0;
  const baseTop = stageRect && stageRect.height >= 4 ? stageRect.top : 0;
  const baseW = stageRect && stageRect.width >= 4 ? stageRect.width : window.innerWidth;
  const baseH = stageRect && stageRect.height >= 4 ? stageRect.height : window.innerHeight;
  const normalized = (rect: DOMRect) => [
    (rect.left - baseLeft) / baseW,
    (rect.top - baseTop) / baseH,
    (rect.right - baseLeft) / baseW,
    (rect.bottom - baseTop) / baseH,
  ];
  if (!engine) return;
  void invoke('set_tail_picker_bounds', {
    bounds: {
      toolbar: normalized(tailPickerBarEl.getBoundingClientRect()),
      keyboard: normalized(engine.getKeyboardClientBounds()),
      closeButton: normalized(btnTailCancelEl.getBoundingClientRect()),
    },
  });
}

function syncTailPickerSelection(): void {
  const layout = getKeyboardLayout(settings.keyboardLayout);
  const visibleCount = layout.keys.filter(({ id }) => tailPickerSelection.has(id)).length;
  tailPickerTitleEl.textContent =
    tailPickerStatusOverride ?? t('toast.tail_picker_hint', { count: visibleCount });
  for (const button of tailPresetButtons) {
    const presetKeys = getTailPresetKeys(button.dataset.tailpreset ?? '', layout);
    button.setAttribute('aria-pressed', String(isTailPresetSelected(presetKeys)));
  }
  engine?.setTailPickerActive(true, tailPickerSelection);
  syncTailPickerBounds();
}

let contextMenuOpenSeq = 0;

function closeContextMenu(): void {
  contextMenuOpenSeq += 1;
  if (menuEl && !menuEl.classList.contains('hidden')) {
    menuEl.classList.add('hidden');
    syncWindowInteractiveState();
    syncWin7OverlayFn?.(false);
  }
  if (isTauriRuntime) {
    void invoke('close_context_menu').catch(() => {});
  }
}

function openContextMenu(clientX: number, clientY: number): void {
  if (treatModeActive) {
    cleanupTreatModeDesktop(true);
  }
  // Always pop the dedicated non-overlapping side menu window beside the cat so it NEVER blocks the pet!
  if (menuEl && !menuEl.classList.contains('hidden')) {
    menuEl.classList.add('hidden');
    syncWindowInteractiveState();
    syncWin7OverlayFn?.(false);
  }
  const visualBounds = fishingController?.isActive()
    ? (fishingController.getVisualHorizontalBounds?.() ?? null)
    : null;
  broadcastCafeState();
  broadcastPianoState();

  if (!isTauriRuntime) {
    // Browser preview mode only: mount lightweight inline menu template
    void ensureInlineContextMenuMounted().then((el) => {
      if (!el) return;
      el.classList.remove('hidden');
      const mw = el.offsetWidth || 236;
      const mh = el.offsetHeight || 360;
      const left = Math.max(8, Math.min(window.innerWidth - mw - 8, clientX));
      const top = Math.max(8, Math.min(window.innerHeight - mh - 8, clientY));
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
      syncWindowInteractiveState();
      syncWin7OverlayFn?.(true);
    });
    return;
  }

  // On Desktop Tauri, NEVER fall back to the obsolete inline menu inside the non-focusable pet
  // window (which got clipped over the cat and could not dismiss on desktop click). Instead,
  // retry cleanly across transient WebView2 teardown / idle-destroy races.
  const seq = ++contextMenuOpenSeq;
  const payload = visualBounds ? { visualBounds } : {};
  const delays = [0, 90, 200];
  void (async () => {
    let lastErr: unknown = null;
    for (let i = 0; i < delays.length; i += 1) {
      if (delays[i] > 0) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, delays[i]));
      }
      if (seq !== contextMenuOpenSeq) return;
      try {
        await invoke('open_context_menu', payload);
        return;
      } catch (err) {
        lastErr = err;
      }
    }
    console.error('[kurocat] open_context_menu failed after retries:', lastErr);
  })();
}

async function openTailPicker(): Promise<void> {
  if (tailPickerOpen || tailPickerLoading) return;
  if (treatModeActive) {
    cleanupTreatModeDesktop(true);
  }
  if (fishingSnapshot.active) {
    stopFishingDesktop();
  }
  if (cafeModeActive) {
    stopCafeDesktop();
  }
  if (isPianoActiveOrLoading()) {
    stopPianoDesktop();
  }
  if (activeVisitCoopGame || visitCoopLoadingGame) {
    stopVisitCoopDesktop();
  }
  tailPickerLoading = true;
  try {
    settings = await invoke<AppSettings>('get_settings');
    tailPickerSelection = new Set(settings.tailKeyIds ?? DEFAULT_TAIL_KEY_IDS);
    tailPickerStatusOverride = null;
    tailPickerOpen = true;
    closeContextMenu();
    syncSantaHatBubbleUI();
    tailPickerBarEl.classList.remove('hidden');
    await ensureEngine2D();
    syncMenuUI();
    requestAnimationFrame(() => syncWin7OverlayFn?.(true));
  } catch (error) {
    console.error('加载自定义尾巴按键失败', error);
  } finally {
    tailPickerLoading = false;
  }
}

function closeTailPicker(): void {
  if (!tailPickerOpen || tailPickerSaving) return;
  tailPickerOpen = false;
  tailPickerStatusOverride = null;
  tailPickerSelection.clear();
  tailPickerBarEl.classList.add('hidden');
  syncSantaHatBubbleUI();
  canvas.classList.remove('tail-key-hover');
  engine?.setTailPickerActive(false);
  syncTailPickerBounds();
  activateRenderEngine();
  syncWin7OverlayFn?.(false);
}

function toggleTailKeyId(specId: string): void {
  if (tailPickerSaving) return;
  if (!tailPickerSelection.delete(specId)) tailPickerSelection.add(specId);
  tailPickerStatusOverride = null;
  syncTailPickerSelection();
}

function getTailPresetKeys(presetKey: string, { keys, totalUnits, totalRows }: KeyboardLayoutDef): KeySpec[] {
  return keys.filter((key) => {
    switch (presetKey) {
      case 'office':
        return key.id === 'enter' || key.id === 'space';
      case 'rightFn':
        return ARROW_KEY_IDS.has(key.id) || key.id === 'numlk' || key.id.startsWith('np_');
      case 'edgeMods': {
        const top = key.rowY ?? key.row;
        const bottom = top + (key.rowSpan ?? 1);
        return key.uStart === 0 || key.uStart + key.uWidth >= totalUnits - 0.001 ||
          top === 0 || bottom >= totalRows - 0.001;
      }
      default:
        return false;
    }
  });
}

function isTailPresetSelected(keys: KeySpec[]): boolean {
  return keys.length > 0 && keys.every(({ id }) => tailPickerSelection.has(id));
}

function applyTailPreset(presetKey: string): void {
  if (tailPickerSaving) return;
  if (presetKey === 'clear') {
    tailPickerSelection.clear();
  } else {
    const presetKeys = getTailPresetKeys(presetKey, getKeyboardLayout(settings.keyboardLayout));
    if (isTailPresetSelected(presetKeys)) {
      for (const { id } of presetKeys) tailPickerSelection.delete(id);
    } else {
      for (const { id } of presetKeys) tailPickerSelection.add(id);
    }
  }
  tailPickerStatusOverride = null;
  syncTailPickerSelection();
}

async function confirmTailPicker(): Promise<void> {
  if (!tailPickerOpen || tailPickerSaving) return;
  tailPickerSaving = true;
  btnTailDoneEl.disabled = true;
  btnTailCancelEl.disabled = true;
  try {
    settings = await invoke<AppSettings>('save_tail_picker_selection', {
      keyIds: [...tailPickerSelection],
    });
  } catch (error) {
    console.error('保存自定义尾巴按键失败', error);
    tailPickerStatusOverride = '保存失败，请重试';
    syncTailPickerSelection();
    return;
  } finally {
    tailPickerSaving = false;
    btnTailDoneEl.disabled = false;
    btnTailCancelEl.disabled = false;
  }
  closeTailPicker();
  syncMenuUI();
}

async function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  if (patch.renderMode === '3d' || patch.catBreed === 'naiwa') {
    webgl3dUnavailable = false;
    deferred3DRecoveryPending = false;
    if (!engine3d) {
      canvas3dDirty = true;
      webglContextLostRecoveryAttempts = 1;
    }
  }
  const prevCatBreed = settings.catBreed;
  const appearancePatch =
    'catBreed' in patch ||
    'collarColor' in patch ||
    'catNameTags' in patch ||
    'headphoneMode' in patch;
  const seq = ++settingsPatchSeq;
  settings = { ...settings, ...patch };
  syncMenuUI();
  if (prevCatBreed !== settings.catBreed) {
    desktopVisit?.onHostBreedChanged(settings.catBreed);
    companionDirector?.onCatChanged();
    syncActiveVisitCoopAppearances();
    syncPianoDuetPartnerFromVisit();
  } else if (appearancePatch) {
    notifyHostAppearanceUpdated();
  }
  const updated = await invoke<AppSettings>('update_settings', { patch: settings });
  if (seq !== settingsPatchSeq) return;
  settings = updated;
  syncMenuUI();
  if (appearancePatch) {
    notifyHostAppearanceUpdated();
  }
}

async function copyMcpConfig(): Promise<void> {
  const hint = document.getElementById('mcp-copy-hint');
  try {
    await copyPlainTextToClipboard(invoke<string>('get_mcp_config'));
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.mcp_hint');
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
    await copyPlainTextToClipboard(invoke<string>('get_agent_hooks_config'));
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.hooks_hint');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to copy Agent hooks config:', err);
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
        hint.textContent = 'KuroCat';
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to create desktop shortcut:', err);
  }
}

function setUpdateHint(text: string, mode: 'default' | 'ready' | 'error' = 'default'): void {
  const hint = document.getElementById('update-hint');
  if (!hint) return;
  hint.textContent = text;
  hint.classList.remove('update-ready', 'update-error');
  if (mode === 'ready') hint.classList.add('update-ready');
  else if (mode === 'error') hint.classList.add('update-error');
}

function formatAvailableUpdateText(ver: string): string {
  return window.innerWidth < 250 ? `⬆ v${ver}` : `✨ ${t('toast.available', { ver })}`;
}

function formatLockedToastText(_startup = false): string {
  if (window.innerWidth < 260) {
    return '🔒';
  }
  return isMacPlatform() ? `🔒 ${t('toast.locked_macos')}` : `🔒 ${t('toast.locked_windows')}`;
}

function formatAdminGameToastText(): string {
  if (window.innerWidth < 260) {
    return '🛡️';
  }
  return `🛡️ ${t('toast.game_admin_hint')}`;
}

function isAdminHintDismissed(): boolean {
  try {
    return window.localStorage.getItem(ADMIN_HINT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveAdminHintDismissed(): void {
  try {
    window.localStorage.setItem(ADMIN_HINT_DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function isWaylandHintDismissed(): boolean {
  try {
    return window.localStorage.getItem(WAYLAND_HINT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveWaylandHintDismissed(): void {
  try {
    window.localStorage.setItem(WAYLAND_HINT_DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

/// One-click Wayland input authorization (#178): asks polkit (pkexec) to add the user to the
/// `input` group and grant an ACL on the live `/dev/input/event*` nodes. The native hook loop
/// re-probes evdev every 5s and hot-switches without restarting. Falls back to copying the
/// manual command when the user cancels the dialog or the helper is unavailable.
async function grantWaylandInputAccess(): Promise<void> {
  if (btnToastAdminEl) btnToastAdminEl.disabled = true;
  let granted = false;
  try {
    await invoke('linux_grant_input_access');
    granted = true;
  } catch {
    granted = false;
  }
  if (btnToastAdminEl) btnToastAdminEl.disabled = false;
  if (granted) {
    showUpdateToast(t('toast.wayland_grant_ok'), { autoHideMs: 6000, kind: 'transient' });
    return;
  }
  try {
    await copyTextToClipboard(WAYLAND_INPUT_FIX_CMD);
  } catch {
    // clipboard unavailable: the toast still spells out what to do
  }
  showUpdateToast(`${t('toast.wayland_grant_denied')}: ${WAYLAND_INPUT_FIX_CMD}`, {
    autoHideMs: 6500,
    kind: 'transient',
  });
}

async function copyTextToClipboard(text: string): Promise<void> {
  await copyPlainTextToClipboard(text);
}

function getUpdateNotesList(info: UpdateInfo | null): string[] {
  if (!info) return [];
  if (Array.isArray(info.releaseNotes) && info.releaseNotes.length > 0) {
    return info.releaseNotes.filter((line) => typeof line === 'string' && line.trim().length > 0).slice(0, 4);
  }
  const summary = (info.notesSummary || '').trim();
  return summary ? [summary] : [];
}

let updateToastDetailsExpanded = false;
let updateToastHasNotes = false;

let updateToastDomBound = false;

function openUpdateChangelogUrl(): void {
  const url =
    latestUpdateInfo?.changelogUrl ||
    latestUpdateInfo?.releaseUrl ||
    'https://github.com/YuanXia119/KuroCat-2K/releases/latest';
  if (isTauriRuntime) {
    void invoke('open_release_page', { url });
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

function bindUpdateToastDetailsAndCloseListeners(): void {
  if (updateToastDomBound) return;
  updateToastDomBound = true;
  btnToastDetailsEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    setUpdateToastDetailsExpanded(!updateToastDetailsExpanded);
  });
  btnToastChangelogLinkEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    openUpdateChangelogUrl();
  });
  btnToastCloseEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (currentToastKind === 'update' && latestUpdateInfo?.hasUpdate) {
      dismissedVersion = latestUpdateInfo.latestVersion;
      saveDismissedVersion(latestUpdateInfo.latestVersion);
      hideUpdateToast(false);
    } else if (currentToastKind === 'admin') {
      saveAdminHintDismissed();
      hideUpdateToast(true);
    } else if (currentToastKind === 'wayland') {
      saveWaylandHintDismissed();
      hideUpdateToast(true);
    } else {
      hideUpdateToast(true);
    }
  });
}

function setUpdateToastDetailsExpanded(expanded: boolean): void {
  const next = Boolean(expanded && updateToastHasNotes);
  updateToastDetailsExpanded = next;
  updateToastDrawerEl?.classList.toggle('hidden', !next);
  updateToastEl.classList.toggle('has-notes', next);
  if (btnToastDetailsEl) {
    btnToastDetailsEl.setAttribute('aria-expanded', next ? 'true' : 'false');
    btnToastDetailsEl.textContent = next
      ? `${t('toast.btn_details_collapse')} ▴`
      : `${t('toast.btn_details')} ▾`;
  }
  syncTopInteractiveBannerState();
  scheduleAgentBubbleLayout();
  syncWin7OverlayFn?.(false);
  requestAnimationFrame(() => syncWin7OverlayFn?.(false));
}

function showPendingUpdateToast(): boolean {
  if (
    updateBusy ||
    !latestUpdateInfo?.hasUpdate ||
    dismissedVersion === latestUpdateInfo.latestVersion
  ) {
    return false;
  }
  const hasDownload = Boolean(latestUpdateInfo.downloadUrl);
  const notes = getUpdateNotesList(latestUpdateInfo);
  showUpdateToast(formatAvailableUpdateText(latestUpdateInfo.latestVersion), {
    showInstall: hasDownload,
    showOpen: !hasDownload || notes.length === 0,
    openLabel: hasDownload ? t('toast.btn_changelog') : t('toast.btn_open'),
    notes,
    kind: 'update',
  });
  return true;
}

function hideUpdateToast(restorePendingUpdate = false): void {
  if (toastAutoHideTimer !== null) {
    window.clearTimeout(toastAutoHideTimer);
    toastAutoHideTimer = null;
  }
  const prevKind = currentToastKind;
  currentToastKind = null;
  if (
    restorePendingUpdate &&
    (prevKind === 'transient' || prevKind === 'admin' || prevKind === 'wayland') &&
    showPendingUpdateToast()
  ) {
    return;
  }
  if (!updateToastEl.classList.contains('hidden')) {
    updateToastEl.classList.add('hidden');
    updateToastHasNotes = false;
    updateToastDetailsExpanded = false;
    updateToastEl.classList.remove('has-notes');
    updateToastDrawerEl?.classList.add('hidden');
    btnToastDetailsEl?.classList.add('hidden');
    syncTopInteractiveBannerState();
    scheduleAgentBubbleLayout();
    syncWin7OverlayFn?.(false);
  }
}

function showUpdateToast(
  text: string,
  options: {
    showInstall?: boolean;
    showUnlock?: boolean;
    showAdmin?: boolean;
    adminLabel?: string;
    showOpen?: boolean;
    openLabel?: string;
    notes?: string[];
    autoHideMs?: number;
    busy?: boolean;
    kind?: 'update' | 'admin' | 'wayland' | 'transient';
  } = {},
): void {
  if (toastAutoHideTimer !== null) {
    window.clearTimeout(toastAutoHideTimer);
    toastAutoHideTimer = null;
  }
  currentToastKind = options.kind ?? 'transient';
  updateToastTextEl.textContent = text;
  btnToastInstallEl.classList.toggle('hidden', !options.showInstall);
  btnToastInstallEl.disabled = Boolean(options.busy);
  btnToastUnlockEl.classList.toggle('hidden', !options.showUnlock);
  if (btnToastAdminEl) {
    btnToastAdminEl.textContent = options.adminLabel ?? t('toast.btn_admin');
    btnToastAdminEl.classList.toggle('hidden', !options.showAdmin);
  }
  btnToastOpenEl.textContent = options.openLabel ?? t('toast.btn_open');
  btnToastOpenEl.title = options.kind === 'update' ? t('toast.changelog_title') : '';
  btnToastOpenEl.classList.toggle('hidden', !options.showOpen);

  const cleanNotes =
    options.kind === 'update' && Array.isArray(options.notes)
      ? options.notes.map((s) => s.trim()).filter(Boolean).slice(0, 4)
      : [];
  updateToastHasNotes = cleanNotes.length > 0;
  updateToastDetailsExpanded = false;
  if (updateToastNotesEl) {
    updateToastNotesEl.textContent = '';
    for (const line of cleanNotes) {
      const li = document.createElement('li');
      li.textContent = line;
      updateToastNotesEl.appendChild(li);
    }
  }
  if (btnToastDetailsEl) {
    btnToastDetailsEl.classList.toggle('hidden', !updateToastHasNotes);
    btnToastDetailsEl.setAttribute('aria-expanded', 'false');
    btnToastDetailsEl.textContent = `${t('toast.btn_details')} ▾`;
    btnToastDetailsEl.title = t('toast.changelog_title');
  }
  if (btnToastChangelogLinkEl) {
    btnToastChangelogLinkEl.textContent = `${t('toast.changelog_title')} ↗`;
  }
  updateToastDrawerEl?.classList.add('hidden');
  updateToastEl.classList.remove('has-notes');

  updateToastEl.classList.remove('hidden');
  syncTopInteractiveBannerState();
  scheduleAgentBubbleLayout();
  requestAnimationFrame(() => syncWin7OverlayFn?.(false));

  if (options.autoHideMs && options.autoHideMs > 0) {
    toastAutoHideTimer = window.setTimeout(() => {
      hideUpdateToast(true);
    }, options.autoHideMs);
  }
}

function handleUpdateProgressEvent(ev: UpdateProgressEvent, fromManual = false): void {
  if (ev.info) {
    latestUpdateInfo = ev.info;
    appVersion = ev.info.currentVersion || appVersion;
  }

  switch (ev.stage) {
    case 'checking':
      updateBusy = true;
      setUpdateHint(t('menu.checking_short'));
      showUpdateToast(t('toast.checking'), { busy: true, kind: 'transient' });
      break;
    case 'available':
      updateBusy = false;
      if (latestUpdateInfo?.hasUpdate) {
        const ver = latestUpdateInfo.latestVersion;
        setUpdateHint(`⬆ v${ver}`, 'ready');
        if (fromManual || dismissedVersion !== ver) {
          const hasDownload = Boolean(latestUpdateInfo.downloadUrl);
          const notes = getUpdateNotesList(latestUpdateInfo);
          showUpdateToast(formatAvailableUpdateText(ver), {
            showInstall: hasDownload,
            showOpen: !hasDownload || notes.length === 0,
            openLabel: hasDownload ? t('toast.btn_changelog') : t('toast.btn_open'),
            notes,
            kind: 'update',
          });
        }
      }
      break;
    case 'up_to_date':
      updateBusy = false;
      setUpdateHint(`✓ v${appVersion}`);
      showUpdateToast(`✓ ${t('toast.up_to_date', { ver: appVersion })}`, { autoHideMs: 2600, kind: 'transient' });
      break;
    case 'downloading':
    case 'verifying':
    case 'installing':
      updateBusy = true;
      setUpdateHint(t('menu.checking_short'), 'ready');
      showUpdateToast(`⏳ ${ev.message}`, { busy: true, kind: 'transient' });
      break;
    case 'error':
      updateBusy = false;
      setUpdateHint('⚠', 'error');
      showUpdateToast(`⚠ ${ev.message}`, {
        showOpen: true,
        autoHideMs: 5200,
        kind: 'transient',
      });
      break;
  }
}

async function triggerInstallUpdate(): Promise<void> {
  if (updateBusy || !latestUpdateInfo || !latestUpdateInfo.hasUpdate) return;
  updateBusy = true;
  closeContextMenu();
  showUpdateToast(`⏳ 正在下载 v${latestUpdateInfo.latestVersion}...`, { busy: true });
  setUpdateHint('下载中...', 'ready');
  try {
    await invoke('install_update', { info: latestUpdateInfo });
  } catch (err) {
    updateBusy = false;
    const msg = typeof err === 'string' ? err : String(err);
    setUpdateHint('更新失败', 'error');
    showUpdateToast(`⚠ ${msg}`, { showOpen: true, autoHideMs: 6500 });
  }
}

async function triggerManualUpdateCheck(): Promise<void> {
  if (updateBusy) return;
  // If we already know an update is ready, clicking the menu item immediately starts installing it!
  if (latestUpdateInfo?.hasUpdate && latestUpdateInfo.downloadUrl) {
    await triggerInstallUpdate();
    return;
  }
  updateBusy = true;
  setUpdateHint(t('menu.checking_short'));
  closeContextMenu();
  showUpdateToast(t('toast.checking'), { busy: true });
  try {
    const info = await invoke<UpdateInfo>('check_for_update');
    handleUpdateProgressEvent(
      {
        stage: info.hasUpdate ? 'available' : 'up_to_date',
        message: info.hasUpdate
          ? t('toast.available', { ver: info.latestVersion })
          : t('toast.up_to_date', { ver: info.currentVersion }),
        info,
      },
      true,
    );
  } catch (err) {
    const msg = typeof err === 'string' ? err : String(err);
    handleUpdateProgressEvent({ stage: 'error', message: msg, info: null }, true);
  }
}

async function bootstrap(): Promise<void> {
  try {
    let localVisitUid: string | null = null;
    try {
      const rawVisitUid = localStorage.getItem(VISIT_UID_STORAGE_KEY);
      if (rawVisitUid && isCanonicalOwnUid(rawVisitUid)) {
        localVisitUid = rawVisitUid;
      }
    } catch {
      // ignore localStorage read errors
    }
    const [
      loadedSettings,
      loadedCats,
      loadedWardrobe,
      loadedVer,
      resolvedLoc,
      loadedAdmin,
      loadedFishing,
      loadedKnitting,
      syncedVisitUid,
    ] = await Promise.all([
      invoke<AppSettings>('get_settings'),
      invoke<CatSkinConfig[]>('get_cats'),
      invoke<WardrobeState>('get_wardrobe_state').catch(() => wardrobeState),
      invoke<string>('get_app_version'),
      invoke<string>('get_resolved_locale').catch(() => ''),
      invoke<{ supported: boolean; elevated: boolean; captureExclusionSupported?: boolean }>('get_admin_status').catch(() => ({
        supported: false,
        elevated: false,
      })),
      invoke<unknown>('get_fishing_state').catch(() => null),
      invoke<unknown>('get_knitting_state').catch(() => null),
      invoke<string>('sync_client_uid', { uid: localVisitUid }).catch(() => ''),
    ]);
    if (syncedVisitUid && isCanonicalOwnUid(syncedVisitUid) && syncedVisitUid !== localVisitUid) {
      saveVisitUid(syncedVisitUid);
    }
    wardrobeState = loadedWardrobe;
    settings = loadedSettings;
    adminStatus = loadedAdmin;
    lastKnownLockState = settings.clickThroughLocked;
    // Clear any stale transient Rust hit-test / modal flags left behind if the webview
    // hot-reloaded (e.g. Vite HMR while Piano/Fishing/Café/Treat/Bubble was active).
    void invoke('set_fishing_active', { active: false }).catch(() => {});
    void invoke('set_treat_active', { active: false }).catch(() => {});
    void invoke('set_menu_open', { open: false }).catch(() => {});
    void invoke('set_dragging', { dragging: false }).catch(() => {});
    void invoke('set_tail_picker_bounds', { bounds: null }).catch(() => {});
    void invoke('set_headroom_banner_open', { open: false }).catch(() => {});
    void invoke('set_update_banner_open', { open: false, heightLog: 54 }).catch(() => {});
    void invoke('set_skill_dock_active', { active: false }).catch(() => {});
    void invoke('set_night_lamp_hit_rect', { rect: null }).catch(() => {});
    void invoke('set_companion_gift_hit_rect', { rect: null }).catch(() => {});
    void invoke('set_ask_bubble_hit_rect', { rect: null }).catch(() => {});
    void invoke('set_visit_chat_focus', { focused: false }).catch(() => {});
    if (!shouldAutoBootDesktopVisit()) {
      void invoke('close_visit_guest_window').catch(() => {});
    }
    // Preload active open-character, custom-part, custom-accessory & community-accessory assets before first render
    const bootSkin = (wardrobeState.importedSkins || []).find((s) => s.id === settings.catBreed);
    const bootAssetIds = new Set<string>();
    if (
      bootSkin &&
      (bootSkin.hasSprite2D ||
        bootSkin.hasProcedural3D ||
        bootSkin.hasGlb3D ||
        bootSkin.hasCustomParts2D ||
        bootSkin.hasCustomParts3D ||
        (bootSkin.accessories?.customSlotMeta &&
          Object.keys(bootSkin.accessories.customSlotMeta).length > 0))
    ) {
      bootAssetIds.add(bootSkin.id);
    }
    if (wardrobeState.activeAssetSkinId) {
      bootAssetIds.add(wardrobeState.activeAssetSkinId);
    }
    for (const ownerId of collectActiveCustomSlotOwnerIds()) {
      bootAssetIds.add(ownerId);
    }
    const bootCommunityIds = new Set<string>();
    const bootCommMeta = wardrobeState.activeAccessories?.communitySlotMeta;
    if (bootCommMeta) {
      for (const m of Object.values(bootCommMeta)) {
        if (m?.id) bootCommunityIds.add(m.id);
      }
    }
    const bootTasks: Promise<unknown>[] = [];
    for (const id of bootAssetIds) {
      bootTasks.push(
        invoke<WardrobeSkinAssets>('get_wardrobe_skin_assets', { id })
          .then((bootAssets) => {
            if (bootAssets) wardrobeAssetsCache.set(id, bootAssets);
          })
          .catch(() => {}),
      );
    }
    for (const cid of bootCommunityIds) {
      bootTasks.push(
        invoke<AccessoryPackageSpec | null>('get_wardrobe_accessory_spec', { id: cid })
          .then((spec) => {
            wardrobeCommunityAccCache.set(cid, spec && typeof spec === 'object' ? spec : null);
          })
          .catch(() => {}),
      );
    }
    if (hasAnyActiveWardrobeAccessory(wardrobeState.activeAccessories || createEmptyLoadout())) {
      bootTasks.push(loadWardrobeAccModule().catch(() => null));
    }
    if (bootTasks.length > 0) {
      await Promise.all(bootTasks);
    }
    if (loadedFishing && typeof loadedFishing === 'object') {
      const backendFishing = normalizeFishingSnapshot(loadedFishing);
      const localResetGen = fishingSnapshot.resetGen ?? 0;
      const backendResetGen = backendFishing.resetGen ?? 0;
      let hasLocalFishing = false;
      try {
        hasLocalFishing = Boolean(window.localStorage.getItem(FISHING_STORAGE_KEY));
      } catch {
        hasLocalFishing = false;
      }
      if (backendResetGen > localResetGen) {
        fishingSnapshot = backendFishing;
      } else {
        fishingSnapshot = hasLocalFishing
          ? mergeFishingSnapshots(backendFishing, fishingSnapshot)
          : backendFishing;
      }
    }
    if (loadedKnitting && typeof loadedKnitting === 'object') {
      let hasLocalKnitting = false;
      try {
        hasLocalKnitting = Boolean(window.localStorage.getItem(KNITTING_STORAGE_KEY));
      } catch {
        hasLocalKnitting = false;
      }
      knittingPersisted = hasLocalKnitting
        ? mergeKnittingPersisted(normalizeKnittingPersisted(loadedKnitting), knittingPersisted)
        : normalizeKnittingPersisted(loadedKnitting);
    }
    progressHydrated = true;
    saveFishingSnapshot(fishingSnapshot);
    fishingController?.applySnapshotFromStore(fishingSnapshot);
    saveKnittingPersisted(knittingPersisted);
    if (isTauriRuntime) {
      void invoke('sync_fishing_state', { snapshot: cloneFishingSnapshot(fishingSnapshot) }).catch(() => {});
      void invoke('sync_knitting_state', { snapshot: knittingPersisted }).catch(() => {});
      try {
        const loadedAq = await invoke<unknown>('aquarium_get_state');
        if (loadedAq && typeof loadedAq === 'object') {
          const backendAq = normalizeAquariumState(loadedAq);
          if ((backendAq.resetGen ?? 0) >= (aquariumState.resetGen ?? 0)) {
            aquariumState = backendAq;
            saveAquariumState(aquariumState);
          }
        }
      } catch {
        // fallback to localStorage aquariumState
      }
      aquariumState = seedAquariumFromFishingSnapshot(aquariumState, fishingSnapshot);
      aquariumHydrated = true;
      syncAquariumStateToBackend(true);
      // Only show the floating aquarium while Fishing Mode is active (hide cleanly during normal desk typing)
      void syncAquariumWindowForFishingState();
    } else {
      aquariumState = seedAquariumFromFishingSnapshot(aquariumState, fishingSnapshot);
      aquariumHydrated = true;
      saveAquariumState(aquariumState);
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
    if (loadedVer) {
      appVersion = loadedVer;
      setUpdateHint(`v${appVersion}`);
    }
    if (resolvedLoc) {
      resolvedBackendLocale = resolvedLoc;
    }
    await setActiveLocaleAsync(settings.language, resolvedBackendLocale);
    onLocaleLoaded(() => {
      syncMenuUI();
    });
    syncMenuUI();
  } catch (err) {
    progressHydrated = true;
    if (import.meta.env.DEV && !('__TAURI_INTERNALS__' in window)) {
      const q = new URLSearchParams(window.location.search);
      const qCat = q.get('cat')?.trim();
      if (qCat) settings.catBreed = qCat;
      settings.renderMode = q.get('mode') === '2d' ? '2d' : '3d';
      await setActiveLocaleAsync(settings.language, resolvedBackendLocale);
      onLocaleLoaded(() => {
        syncMenuUI();
      });
      syncMenuUI();
      const mapCodeToVk = (e: KeyboardEvent): number => {
        if (e.code === 'Space') return 0x20;
        if (e.code === 'Enter') return 0x0d;
        if (e.code === 'Backspace') return 0x08;
        const ch = e.key.toUpperCase();
        if (ch.length === 1 && ((ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9'))) {
          return ch.charCodeAt(0);
        }
        return e.keyCode || 0;
      };
      window.addEventListener('keydown', (e) => {
        if (!e.repeat && !privacyActive) {
          skillDock.notifyInputTick('key');
        }
        if (activeVisitCoopGame || visitCoopLoadingGame) {
          if (e.key === 'Escape') {
            stopVisitCoopDesktop();
          } else if (activeVisitCoopGame === 'cafe' && !e.repeat) {
            visitCoopModule?.onTypingActivity?.();
          }
          return;
        }
        if (cafeModeActive) {
          if (e.key === 'Escape') stopCafeDesktop();
          else if (!e.repeat) cafeController?.onTypingActivity();
          return;
        }
        if (pianoLoadingOverlayActive || pianoCoopOpening) {
          if (e.key === 'Escape') {
            stopPianoDesktop();
          }
          return;
        }
        if (pianoModeActive) {
          const vk = mapCodeToVk(e);
          pianoController?.onGlobalKeyDown(vk, e.repeat, e.code, e.key);
          return;
        }
        const vk = mapCodeToVk(e);
        if (vk && engine3d) engine3d.onKeyDown(vk, e.repeat, false);
      });
      window.addEventListener('keyup', (e) => {
        if (cafeModeActive) return;
        if (pianoModeActive) {
          const vk = mapCodeToVk(e);
          pianoController?.onGlobalKeyUp(vk, e.code);
          return;
        }
        const vk = mapCodeToVk(e);
        if (vk && engine3d) engine3d.onKeyUp(vk);
      });
      const isInsideOverlayUi = (target: EventTarget | null): boolean =>
        Boolean(
          target instanceof HTMLElement &&
            target.closest(
              '#overhead-stack, #update-toast, #cafe-top-bar, #piano-top-bar, #skill-dock, #companion-lamp-close, #companion-localhost-bar, #visit-coop-desktop-layer, #visit-coop-social-dock, #visit-coop-social-inline, #visit-knock-card, #visit-outgoing-invite-bar, #kc-coop-transition-overlay, .df-mode-consent-bar, .kcd-consent-bar, .kc-piano-consent-bar',
            ),
        );
      window.addEventListener('pointermove', (e) => {
        if (!engine3d || cafeModeActive || pianoModeActive || isInsideOverlayUi(e.target)) return;
        const nx = e.clientX / Math.max(1, window.innerWidth);
        const ny = e.clientY / Math.max(1, window.innerHeight);
        engine3d.onGlobalMouseMove(nx, ny);
        const overLamp = syncNightLampHoverAt(e.clientX, e.clientY, true);
        canvas3d.classList.toggle('kb-key-hover', overLamp);
      });
      window.addEventListener('mousedown', (e) => {
        if (!privacyActive && !isInsideOverlayUi(e.target)) {
          skillDock.notifyInputTick('click');
        }
        if (!engine3d || cafeModeActive || pianoModeActive || isInsideOverlayUi(e.target)) return;
        if (e.button === 0 && hitTestNightLampInteractive(e.clientX, e.clientY)) return;
        if (e.button === 0) engine3d.onMouseDown('left');
        if (e.button === 2) engine3d.onMouseDown('right');
      });
      window.addEventListener('mouseup', (e) => {
        if (!engine3d || cafeModeActive || pianoModeActive || isInsideOverlayUi(e.target)) return;
        if (e.button === 0) engine3d.onMouseUp('left');
        if (e.button === 2) engine3d.onMouseUp('right');
      });
      window.addEventListener('click', (e) => {
        if (!engine3d || fishingSnapshot.active || cafeModeActive || pianoModeActive || isInsideOverlayUi(e.target)) return;
        if (hitTestNightLampInteractive(e.clientX, e.clientY)) {
          dismissNightLampInteractive();
          return;
        }
        engine3d.onCatTapAtClientPoint(e.clientX, e.clientY);
      });
      if (q.get('cafe') === '1') {
        void startCafeDesktop();
      }
      if (q.get('piano') === '1') {
        const wantRhythm = q.get('rhythm') === '1';
        const wantTestBubble = q.get('testBubble') === '1';
        const wantTestResult = q.get('testResult') === '1';
        const wantTestPoster = q.get('testPoster') === '1';
        void startPianoDesktop().then(() => {
          const waitUntilPianoReady = (attempt = 0) => {
            if (!pianoController?.isActive()) {
              if (attempt < 40) window.setTimeout(() => waitUntilPianoReady(attempt + 1), 150);
              return;
            }
            if (wantRhythm || wantTestResult || wantTestPoster) {
              pianoTopBarEl?.querySelector<HTMLButtonElement>('.kc-piano-rhythm-btn')?.click();
            }
            if (wantTestBubble && agentBubbleEl) {
              agentBubbleEl.innerHTML =
                '<div class="agent-bubble" data-state="thinking"><span class="agent-bubble-emoji">🧠</span><span class="agent-bubble-text">Antigravity · 思考中...</span></div>';
              agentBubbleEl.classList.remove('hidden');
              window.setTimeout(() => syncAgentBubbleLayout(), 160);
            }
            if (wantTestResult || wantTestPoster) {
              window.setTimeout(() => {
                pianoController?.showRhythmResultPreview({
                  grade: 'S',
                  accuracy: 96.8,
                  score: 96800,
                  maxCombo: 48,
                  perfect: 42,
                  great: 5,
                  good: 1,
                  miss: 0,
                  fullCombo: true,
                });
                if (wantTestPoster) {
                  void pianoController?.buildCurrentResultPosterDataUrl().then((url) => {
                    if (!url) return;
                    const wrap = document.createElement('div');
                    wrap.id = 'dev-piano-poster-preview';
                    wrap.dataset.posterBytes = String(url.length);
                    wrap.style.cssText =
                      'position:fixed;top:0;right:0;bottom:0;left:0;inset:0;z-index:99999;background:#090a10;display:flex;align-items:center;justify-content:center;padding:8px;';
                    const img = document.createElement('img');
                    img.src = url;
                    img.alt = 'KuroCat Piano Result Poster 1080x1920';
                    img.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;border-radius:10px;';
                    img.addEventListener('load', () => {
                      wrap.dataset.posterDims = `${img.naturalWidth}x${img.naturalHeight}`;
                    });
                    wrap.appendChild(img);
                    document.body.appendChild(wrap);
                  });
                }
              }, 750);
            }
          };
          waitUntilPianoReady();
        });
      }
      (window as unknown as Record<string, unknown>).__kurocatPianoDev = {
        controller: () => pianoController,
        start: (key?: string) => startPianoDesktop(key),
        stop: () => stopPianoDesktop(),
        syncBubbleLayout: () => syncAgentBubbleLayout(),
        previewResult: (override?: Record<string, unknown>) => {
          pianoController?.showRhythmResultPreview(override as never);
        },
        buildPoster: () => pianoController?.buildCurrentResultPosterDataUrl(),
      };
      if (q.get('fishing') === '1') {
        void startFishingDesktop().then(() => {
          (window as unknown as Record<string, unknown>).__kurocatFishingDev = {
            triggerBite: (id?: FishingCatchId) => {
              fishingController?.handleMenuCommand({ action: 'summon-test', catchId: id });
            },
            controller: () => fishingController,
          };
        });
      }
      void ensureDesktopVisitInitialized()
        .then((visitMgr) => {
          (window as unknown as Record<string, unknown>).__kurocatVisitDev = {
            manager: () => visitMgr,
            demoKnock: (breed = 'orange-tabby', nick = '大橘猫') =>
              visitMgr.startLocalDemoKnock(breed, nick),
          };
          if (q.get('visitDemo') === '1') {
            window.setTimeout(() => visitMgr.startLocalDemoKnock('orange-tabby', '大橘猫'), 450);
          }
        })
        .catch((err) => {
          console.error('[KuroCat-Visit] dev preview lazy init failed:', err);
        });
      const qPeek = q.get('peek');
      if (qPeek === 'left' || qPeek === 'right') {
        setAllPeekEdge(qPeek);
      }
      if (q.get('privacy') === '1') {
        privacyActive = true;
        engine?.setPrivacyMode(true);
        engine3d?.setPrivacyMode(true);
      }
      if (q.get('santaBubble') === '1') {
        const next: KnittingPersistedState = {
          ...knittingPersisted,
          totalSeconds: KNITTING_TARGET_SECONDS,
          santaHatUnlocked: true,
          wearSantaHat: true,
          santaHatBubbleDismissed: false,
        };
        applyExternalKnittingState(next);
        persistKnittingState(true);
      } else if (q.get('scarfBubble') === '1') {
        const next: KnittingPersistedState = {
          ...knittingPersisted,
          totalSeconds: Math.max(knittingPersisted.totalSeconds, KNITTING_TARGET_SECONDS),
          santaHatUnlocked: true,
          santaHatBubbleDismissed: true,
          scarfSeconds: KNITTING_SCARF_TARGET_SECONDS,
          christmasScarfUnlocked: true,
          wearChristmasScarf: true,
          christmasScarfBubbleDismissed: false,
        };
        applyExternalKnittingState(next);
        persistKnittingState(true);
      } else {
        syncSantaHatBubbleUI();
      }
      void skillDock.init().then(() => {
        const devWin = window as unknown as Record<string, unknown>;
        devWin.__kuroSkillDock = skillDock;
        devWin.__kuroOverheadSkills = overheadSkillBubbles;
        devWin.__kuroAgentCompanion = agentCompanion;
        devWin.__kuroCompanion = companionDirector;
        devWin.__kuroDualTrack = createDualTrackDevTools();
        void companionDirector?.init();
        if (q.get('dualTrackDemo') === '1') {
          createDualTrackDevTools().stress();
        } else if (q.get('companionDemo') === '1') {
          mountCompanionLocalhostBar(createDualTrackDevTools());
        } else {
          if (q.get('dockDemo') === '1') {
            const clockOutAt = q.get('dockClockOut') === '1' ? '18:30' : null;
            const extraChips =
              q.get('dockTwo') === '1'
                ? [
                    {
                      id: 'salary-report',
                      accent: 'lime' as const,
                      valueText: '¥147.13',
                      tooltip: '今日工资 · 示例双槽位预览',
                    },
                  ]
                : [];
            skillDock.enableDemoPreview({
              totalKeys: 2611,
              totalClicks: 989,
              clockOutAt,
              extraChips,
            });
            syncSkillDockState();
          }
          if (q.get('dockBubble') === '1') {
            agentCompanion.handleEvent({
              kind: 'status',
              source: 'claude',
              status: 'working',
              text: '正在重构模块并运行测试...',
              autoType: false,
              ttlMs: 120_000,
            });
          }
        }
      });
      bindUpdateToastDetailsAndCloseListeners();
      return;
    }
    console.error('Failed to load settings or cats:', err);
    await setActiveLocaleAsync(settings.language, resolvedBackendLocale);
    onLocaleLoaded(() => {
      syncMenuUI();
    });
    syncMenuUI();
  }

  bindUpdateToastDetailsAndCloseListeners();

  await listen<UpdateProgressEvent>('kuro-update-status', (ev) => {
    handleUpdateProgressEvent(ev.payload, false);
  });

  void invoke<BackendPianoScoreStore>('piano_list_scores')
    .then((store) => handleBackendPianoScoreStore(store, false))
    .catch(() => {});

  await listen<BackendPianoScoreStore>('kuro-piano-scores-updated', (ev) => {
    handleBackendPianoScoreStore(ev.payload, true);
  });

  btnToastInstallEl.addEventListener('click', (e) => {
    e.stopPropagation();
    void triggerInstallUpdate();
  });

  btnToastUnlockEl.addEventListener('click', (e) => {
    e.stopPropagation();
    hideUpdateToast(false);
    void applySettingsPatch({ clickThroughLocked: false });
  });

  btnToastAdminEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (currentToastKind === 'wayland') {
      void grantWaylandInputAccess();
      return;
    }
    hideUpdateToast(false);
    void invoke('restart_as_admin');
  });

  btnToastOpenEl.addEventListener('click', (e) => {
    e.stopPropagation();
    openUpdateChangelogUrl();
  });

  // On Linux Wayland without readable `/dev/input/event*` (#178), show a one-time dismissible
  // toast with a 1-click copyable fix command (`sudo usermod -aG input "$USER"`).
  if (!isWindowsPlatform() && !isMacPlatform() && !isWaylandHintDismissed()) {
    window.setTimeout(() => {
      void invoke<{ linuxWaylandInputHint?: boolean }>('get_admin_status')
        .then((st) => {
          if (st?.linuxWaylandInputHint && !updateBusy && currentToastKind === null) {
            showUpdateToast(`🐧 ${t('toast.wayland_input_hint')}`, {
              showAdmin: true,
              adminLabel: t('toast.wayland_grant'),
              autoHideMs: 16000,
              kind: 'wayland',
            });
          }
        })
        .catch(() => {});
    }, 2200);
  }

  window.addEventListener('resize', () => {
    if (
      !updateToastEl.classList.contains('hidden') &&
      currentToastKind === 'update' &&
      latestUpdateInfo?.hasUpdate &&
      !updateBusy
    ) {
      updateToastTextEl.textContent = formatAvailableUpdateText(latestUpdateInfo.latestVersion);
    }
  });

  if (isMacPlatform()) {
    await listen<boolean>('kuro-trackpad-unavailable', (ev) => {
      padUnavailable = ev.payload;
      syncMenuUI();
    });
    padUnavailable = await invoke<boolean>('trackpad_unavailable').catch(() => false);
    syncMenuUI();
  }

  bindInlineMenuSliderListeners = () => {
  if (scaleSliderEl) {
    const slider = scaleSliderEl;
    slider.addEventListener('pointerdown', () => {
      sliderDragging = true;
    });
    slider.addEventListener('input', () => {
      sliderDragging = true;
      const nextScale = Math.max(0.2, Math.min(2.0, Number(slider.value) / 100));
      updateScaleSliderVisual(nextScale);
      engine?.setRenderScale(nextScale);
    });
    const commitSliderScale = () => {
      sliderDragging = false;
      const nextScale = Math.max(0.2, Math.min(2.0, Number(slider.value) / 100));
      void applySettingsPatch({ scale: nextScale });
    };
    slider.addEventListener('change', commitSliderScale);
    slider.addEventListener('pointerup', () => {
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
    const slider = opacitySliderEl;
    slider.addEventListener('pointerdown', () => {
      opacitySliderDragging = true;
      setOpacityDraggingClass(true);
      setHoverFadeState(false, true);
    });
    slider.addEventListener('input', () => {
      opacitySliderDragging = true;
      setOpacityDraggingClass(true);
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(slider.value) / 100));
      previewOpacityOverride = nextOpacity;
      updateOpacitySliderVisual(nextOpacity);
      applyPetOpacity(nextOpacity);
      void invoke('preview_opacity', { opacity: nextOpacity }).catch(() => {});
    });
    const commitSliderOpacity = () => {
      opacitySliderDragging = false;
      previewOpacityOverride = null;
      setOpacityDraggingClass(false);
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(slider.value) / 100));
      void applySettingsPatch({ opacity: nextOpacity });
    };
    slider.addEventListener('change', commitSliderOpacity);
    slider.addEventListener('pointerup', () => {
      opacitySliderDragging = false;
      setOpacityDraggingClass(false);
    });
  }

  if (opacityValueEl) {
    opacityValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      opacitySliderDragging = false;
      previewOpacityOverride = null;
      setOpacityDraggingClass(false);
      updateOpacitySliderVisual(1.0);
      applyPetOpacity(1.0);
      void invoke('preview_opacity', { opacity: 1.0 }).catch(() => {});
      void applySettingsPatch({ opacity: 1.0 });
    });
  }

  if (volumeSliderEl) {
    const slider = volumeSliderEl;
    slider.addEventListener('pointerdown', () => {
      volumeSliderDragging = true;
    });
    slider.addEventListener('input', () => {
      volumeSliderDragging = true;
      const nextVol = Math.max(0, Math.min(1, Number(slider.value) / 100));
      const nextMuted = nextVol <= 0.001;
      updateVolumeSliderVisual(nextVol, nextMuted);
      catAudio.setMasterVolume(nextVol);
      catAudio.setMuted(nextMuted);
    });
    const commitSliderVolume = () => {
      volumeSliderDragging = false;
      const nextVol = Math.max(0, Math.min(1, Number(slider.value) / 100));
      const nextMuted = nextVol <= 0.001;
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: nextMuted });
    };
    slider.addEventListener('change', commitSliderVolume);
    slider.addEventListener('pointerup', () => {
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
      catAudio.setMasterVolume(nextVol);
      catAudio.setMuted(false);
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: false });
    });
  }
  };

  await listen<AppSettings>('kuro-settings', (ev) => {
    const prevLock = lastKnownLockState;
    const prevRenderMode = settings.renderMode;
    const prevCatBreed = settings.catBreed;
    previewOpacityOverride = null;
    settings = ev.payload;
    if (
      (settings.renderMode !== '2d' && (prevRenderMode === '2d' || webgl3dUnavailable || !active3d)) ||
      (settings.catBreed === 'naiwa' && (prevCatBreed !== 'naiwa' || webgl3dUnavailable || !active3d))
    ) {
      if (webgl3dUnavailable || prevRenderMode === '2d' || (settings.catBreed === 'naiwa' && prevCatBreed !== 'naiwa')) {
        webgl3dUnavailable = false;
        deferred3DRecoveryPending = false;
        if (!engine3d) {
          canvas3dDirty = true;
          webglContextLostRecoveryAttempts = 1;
        }
      }
    }
    lastKnownLockState = settings.clickThroughLocked;
    syncMenuUI();
    if (prevCatBreed !== settings.catBreed) {
      desktopVisit?.onHostBreedChanged(settings.catBreed);
      companionDirector?.onCatChanged();
      syncActiveVisitCoopAppearances();
      syncPianoDuetPartnerFromVisit();
    } else {
      notifyHostAppearanceUpdated();
    }
    if (prevLock !== null && prevLock !== settings.clickThroughLocked) {
      if (settings.clickThroughLocked) {
        showUpdateToast(formatLockedToastText(false), {
          showUnlock: true,
          autoHideMs: 4200,
          kind: 'transient',
        });
      } else {
        showUpdateToast(
          window.innerWidth < 260 ? '🔓' : `🔓 ${t('toast.unlocked')}`,
          { autoHideMs: 2200, kind: 'transient' },
        );
      }
    }
  });

  await listen<unknown>(VISIT_EVENT_CMD, (ev) => {
    const payload = ev.payload;
    if (desktopVisit) {
      desktopVisit.handleExternalCommand(payload);
      return;
    }
    const action =
      payload && typeof payload === 'object'
        ? (payload as { action?: unknown }).action
        : undefined;
    if (action === 'visit-drawer-close') {
      if (!desktopVisitInitPromise && pendingEarlyVisitCommands.length === 0) {
        return;
      }
      if (pendingEarlyVisitCommands.length < 32) {
        pendingEarlyVisitCommands.push({ action: 'visit-drawer-close' });
      }
      return;
    }
    if (
      action === 'request-state' &&
      !desktopVisitInitPromise &&
      pendingEarlyVisitCommands.length === 0
    ) {
      return;
    }
    if (pendingEarlyVisitCommands.length < 32) {
      pendingEarlyVisitCommands.push(payload);
    }
    void ensureDesktopVisitInitialized().catch((err) => {
      console.error('[KuroCat-Visit] lazy init failed:', err);
    });
  });

  if (shouldAutoBootDesktopVisit()) {
    window.setTimeout(() => {
      void ensureDesktopVisitInitialized().catch((err) => {
        console.error('[KuroCat-Visit] deferred auto-boot failed:', err);
      });
    }, 900);
  }

  await listen<CatSkinConfig[]>('kuro-cats', (ev) => {
    if (Array.isArray(ev.payload) && ev.payload.length > 0) {
      catList = ev.payload.filter(
        (c) =>
          c.builtin === false ||
          (c.id !== 'silver-shaded' && c.id !== 'maodie' && c.id !== 'banana-cat' && c.id !== 'doge'),
      );
      syncMenuUI();
      notifyHostAppearanceUpdated();
    }
  });

  await listen<WardrobeState>('kuro-wardrobe', (ev) => {
    if (ev.payload) {
      const prevHeadSig = getPlazaHeadTopSignature(wardrobeState);
      wardrobeState = ev.payload;
      const nextHeadSig = getPlazaHeadTopSignature(wardrobeState);
      const nextHasHead = Boolean(
        wardrobeState.activeAccessories?.headTop ||
          wardrobeState.activeAccessories?.customSlotMeta?.headTop ||
          wardrobeState.activeAccessories?.communitySlotMeta?.headTop,
      );
      // If user actively equips/changes a Plaza headTop hat while wearing the Fishing Golden Crown,
      // yield wearCrown cleanly (keeping crownUnlocked in bag) so the newly chosen hat displays with zero overlap!
      if (
        nextHasHead &&
        nextHeadSig !== prevHeadSig &&
        ((fishingSnapshot.crownUnlocked && fishingSnapshot.wearCrown) ||
          (fishingSnapshot.diamondCrownUnlocked && fishingSnapshot.wearDiamondCrown) ||
          (fishingSnapshot.twinCrownUnlocked && fishingSnapshot.wearTwinCrown))
      ) {
        fishingSnapshot.wearCrown = false;
        fishingSnapshot.wearDiamondCrown = false;
        fishingSnapshot.wearTwinCrown = false;
        syncCrownOnRenderEngines();
        fishingController?.applySnapshotFromStore(fishingSnapshot);
        syncFishingSnapshotToBackend(true);
      }
      if (
        nextHasHead &&
        nextHeadSig !== prevHeadSig &&
        knittingPersisted.santaHatUnlocked &&
        knittingPersisted.wearSantaHat
      ) {
        knittingPersisted = { ...knittingPersisted, wearSantaHat: false };
        persistKnittingState(true);
        engine3d?.setSantaHatVisible(false, false);
        engine?.setSantaHatVisible(false);
      }
      // Only invalidate cached binary assets when a skin's importedAt changed or newly gained open-character assets
      for (const s of wardrobeState.importedSkins || []) {
        const prevTs = wardrobeSkinTimestamps.get(s.id);
        const cached = wardrobeAssetsCache.get(s.id);
        const skinHasCustomSlots = Boolean(
          s.accessories?.customSlotMeta && Object.keys(s.accessories.customSlotMeta).length > 0,
        );
        const cachedHasCustomSlots = Boolean(
          cached?.customSlotAccessories &&
            Object.values(cached.customSlotAccessories).some((x) => Boolean(x?.dataUrl)),
        );
        const missingNewAssets = Boolean(
          cached &&
            ((s.hasSprite2D && !cached.sprite2d) ||
              (s.hasProcedural3D && !cached.procedural3d) ||
              (s.hasGlb3D && !cached.glb3d) ||
              (s.hasCustomParts2D && !cached.customParts2D) ||
              (s.hasCustomParts3D && !cached.customParts3D) ||
              (skinHasCustomSlots && !cachedHasCustomSlots)),
        );
        if ((prevTs !== undefined && prevTs !== s.importedAt) || missingNewAssets) {
          wardrobeAssetsCache.delete(s.id);
        }
        wardrobeSkinTimestamps.set(s.id, s.importedAt);
      }
      for (const a of wardrobeState.importedAccessories || []) {
        if (!a.hasCommunitySpec) continue;
        const prevTs = wardrobeCommunityAccTimestamps.get(a.accessoryId);
        if (prevTs !== undefined && prevTs !== a.importedAt) {
          wardrobeCommunityAccCache.delete(a.accessoryId);
        }
        wardrobeCommunityAccTimestamps.set(a.accessoryId, a.importedAt);
      }
      ensureWardrobeAssetsLoaded();
      syncMenuUI();
      activateRenderEngine();
      if (active3d && engine3d) syncEngine3DState();
      else if (engine) syncEngine2DState();
      if (pianoModeActive && !isPianoUnsupportedBreedNow()) {
        pianoController?.syncPerformerBreed(settings.catBreed || 'black');
      }
      engine?.resize();
      notifyHostAppearanceUpdated();
    }
  });

  await listen('kuro-open-tail-picker', () => {
    setHoverFadeState(false, true);
    void openTailPicker();
  });

  await listen('kuro-companion-worry-toss', () => {
    setHoverFadeState(false, true);
    companionDirector?.triggerWorryToss();
  });

  await listen<{ action?: string; flavor?: string }>('kuro-treat-feed', (ev) => {
    if (ev.payload?.action === 'stop') {
      cleanupTreatModeDesktop(true);
    } else {
      if (isMultiplayerVisitBlockingSolo()) {
        desktopVisit?.notifySoloBlockedInVisit?.('喂猫条');
        void invoke('set_treat_active', { active: false }).catch(() => {});
        syncExclusiveSceneActiveToBackend();
        return;
      }
      setHoverFadeState(false, true);
      startTreatModeDesktop(ev.payload?.flavor);
    }
  });

  await listen<FishingMenuCommand>('kuro-fishing-cmd', (ev) => {
    handleFishingMenuCommand(ev.payload);
  });
  await listen<unknown>('kuro-aquarium-state', (ev) => {
    const incomingAq = normalizeAquariumState(ev.payload);
    if ((incomingAq.resetGen ?? 0) < (aquariumState.resetGen ?? 0)) return;
    aquariumState = incomingAq;
    saveAquariumState(aquariumState);
    fishingController?.refreshAquariumBadge?.();
    visitCoopModule?.syncAquariumState?.(Boolean(aquariumState.enabled));
  });
  await listen<{ docked?: boolean; dockSide?: AquariumDockSide }>('kuro-aquarium-dock', (ev) => {
    if (!ev.payload) return;
    if (typeof ev.payload.docked === 'boolean') aquariumState.docked = ev.payload.docked;
    if (ev.payload.dockSide === 'left' || ev.payload.dockSide === 'right') {
      aquariumState.dockSide = ev.payload.dockSide;
    }
    saveAquariumState(aquariumState);
  });
  await listen<string>('kuro-aquarium-feed-treat', (ev) => {
    const flv = normalizeFishingTreatFlavor(ev.payload);
    if (!hasFishingTreatStock(fishingSnapshot, flv)) return;
    if (isMultiplayerVisitBlockingSolo()) {
      desktopVisit?.notifySoloBlockedInVisit?.('喂猫条');
      syncExclusiveSceneActiveToBackend();
      return;
    }
    stopFishingDesktop();
    if (!isNonCatBreedId(settings.catBreed)) {
      setHoverFadeState(false, true);
      startTreatModeDesktop(flv);
    }
  });
  await listen<Partial<Record<FishingTreatFlavor, number>>>('kuro-aquarium-treat-delta', (ev) => {
    if (!ev.payload || typeof ev.payload !== 'object') return;
    let changed = false;
    for (const flv of ['chicken', 'salmon', 'lobster'] as const) {
      const n = Math.floor(Number(ev.payload[flv] ?? 0) || 0);
      if (n > 0) {
        fishingSnapshot.treatBag[flv] = (fishingSnapshot.treatBag[flv] ?? 0) + n;
        changed = true;
      }
    }
    if (changed) {
      fishingController?.applySnapshotFromStore(fishingSnapshot);
      syncFishingSnapshotToBackend(true);
    }
  });
  syncFishingSnapshotToBackend(true);

  await listen<TeaserWandMenuCommand>('kuro-teaser-wand-cmd', (ev) => {
    handleTeaserWandMenuCommand(ev.payload);
  });
  syncTeaserWandSnapshotToBackend();
  window.addEventListener('beforeunload', () => {
    if (teaserWandController?.isActive()) {
      teaserWandController.dispose();
    }
  });
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      if (teaserWandController?.isActive()) {
        teaserWandController.dispose();
      }
    });
  }

  window.addEventListener('mousemove', (e) => {
    if (!treatModeActive) return;
    lastTreatDomMoveAt = performance.now();
    lastTreatClientX = e.clientX;
    lastTreatClientY = e.clientY;
    getActiveTreatEngine()?.setTreatPointer(e.clientX, e.clientY, treatPointerDown);
  });

  window.addEventListener('mouseup', (e) => {
    if (!treatModeActive || e.button !== 0 || !treatPointerDown) return;
    treatPointerDown = false;
    getActiveTreatEngine()?.setTreatPointer(e.clientX, e.clientY, false);
  });

  await listen<number>('kuro-scale-preview', (ev) => {
    if (typeof ev.payload === 'number' && Number.isFinite(ev.payload)) {
      engine?.setRenderScale(Math.max(0.2, Math.min(2.0, ev.payload)));
    }
  });

  await listen<number>('kuro-opacity-preview', (ev) => {
    if (typeof ev.payload === 'number' && Number.isFinite(ev.payload)) {
      previewOpacityOverride = ev.payload;
      setHoverFadeState(false, true);
      setOpacityDraggingClass(true);
      if (opacityPreviewDragTimer !== null) {
        window.clearTimeout(opacityPreviewDragTimer);
      }
      opacityPreviewDragTimer = window.setTimeout(() => {
        opacityPreviewDragTimer = null;
        if (!opacitySliderDragging) {
          setOpacityDraggingClass(false);
        }
      }, 220);
      applyPetOpacity(ev.payload);
    }
  });

  await listen<{ volume?: number; muted?: boolean }>('kuro-volume-preview', (ev) => {
    if (!ev.payload) return;
    if (typeof ev.payload.volume === 'number' && Number.isFinite(ev.payload.volume)) {
      catAudio.setMasterVolume(normalizeVolume(ev.payload.volume));
    }
    if (typeof ev.payload.muted === 'boolean') {
      catAudio.setMuted(ev.payload.muted);
    }
    cafeController?.syncAudioSettings();
    pianoController?.syncAudioSettings();
  });

  btnTailDoneEl.addEventListener('click', (e) => {
    e.stopPropagation();
    void confirmTailPicker();
  });

  btnTailCancelEl.addEventListener('click', (e) => {
    e.stopPropagation();
    closeTailPicker();
  });

  window.addEventListener('resize', () => {
    if (tailPickerOpen) syncTailPickerBounds();
  });
  tailPickerBarEl.addEventListener('animationend', () => {
    if (!tailPickerOpen) return;
    syncTailPickerBounds();
    syncWin7OverlayFn?.(false);
  });

  tailPickerBarEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-tailpreset]');
    if (!btn) return;
    e.stopPropagation();
    const preset = btn.dataset.tailpreset;
    if (preset) applyTailPreset(preset);
  });

  let lastDragGlobalX: number | null = null;
  let lastDragGlobalY: number | null = null;
  let dragInFlight = false;
  let nativeDragActive = false;
  let cancelPendingTapVsDrag: (() => void) | null = null;
  let completePendingTapOnGlobalMouseUp: (() => void) | null = null;
  let resolveLinuxMouseUp: (() => void) | null = null;
  let lastCatTapAt = 0;
  let lastAgentMouseInputAt = 0;
  let lastGlobalMouseMoveAt = 0;
  let lastPointerClientX = -1;
  let lastPointerClientY = -1;
  let lastKbKeyHover = false;
  let activeVirtualKeyVk: number | null = null;
  let virtualKeyAutoReleaseTimer: number | null = null;
  let lastVirtualKeyDownAt = 0;
  let suppressGlobalLeftMouseUp = false;

  const syncKeyboardHoverCursor = (overKey: boolean) => {
    if (overKey === lastKbKeyHover) return;
    lastKbKeyHover = overKey;
    canvas.classList.toggle('kb-key-hover', overKey);
    canvas3d.classList.toggle('kb-key-hover', overKey);
  };

  const hitTestClickableKey = (
    clientX: number,
    clientY: number,
    altKey = false,
  ): KeySpec | null => {
    if (
      privacyActive ||
      treatModeActive ||
      fishingSnapshot.active ||
      tailPickerOpen ||
      nativeDragActive ||
      dragInFlight ||
      shouldUseGamepadNow()
    ) {
      return null;
    }
    if (settings.clickThroughLocked && !altOverride && !altKey) return null;
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY) || clientX < 0 || clientY < 0) {
      return null;
    }
    const hit =
      active3d && engine3d
        ? engine3d.hitTestKeyAtClientPoint(clientX, clientY)
        : engine?.hitTestKeyAtClientPoint(clientX, clientY) ?? null;
    return hit && hit.vkCodes.length > 0 ? hit : null;
  };

  const computeKeySoundPan = (vk: number): number => {
    const kbLayout: KeyboardLayoutId = normalizeKeyboardLayout(settings.keyboardLayout);
    const spec = resolveKeyByVk(vk, kbLayout);
    if (!spec) return 0;
    const layout = getKeyboardLayout(kbLayout);
    const centerU = spec.uStart + spec.uWidth * 0.5;
    const normX = Math.max(0, Math.min(1, centerU / layout.totalUnits));
    return (normX * 2 - 1) * 0.35;
  };

  const releaseVirtualKey = (silent = false) => {
    if (virtualKeyAutoReleaseTimer !== null) {
      window.clearTimeout(virtualKeyAutoReleaseTimer);
      virtualKeyAutoReleaseTimer = null;
    }
    const vk = activeVirtualKeyVk;
    if (vk === null) return;
    activeVirtualKeyVk = null;
    if (!silent && settings.typingSoundEnabled) {
      catAudio.playKeyUp(vk, computeKeySoundPan(vk));
    }
    if (active3d && engine3d) {
      engine3d.onKeyUp(vk);
      desktopVisit?.handleSharedGuestKeyUp(vk);
    }
    engine?.onKeyUp(vk);
  };

  const pressVirtualKey = (spec: KeySpec, autoReleaseMs?: number) => {
    const vk = spec.vkCodes[0];
    if (typeof vk !== 'number') return;
    releaseVirtualKey(true);
    activeVirtualKeyVk = vk;
    lastVirtualKeyDownAt = performance.now();
    agentCompanion.notifyRealUserInput();
    if (settings.typingSoundEnabled) {
      catAudio.playKeyDown(vk, computeKeySoundPan(vk));
    }
    if (active3d && engine3d) {
      const kbLayout = normalizeKeyboardLayout(settings.keyboardLayout);
      if (desktopVisit?.isSharedDeskActive() && desktopVisit.getSharedDeskKeyOwner(vk, kbLayout) === 'guest') {
        engine3d.pressDeskKeyOnly(vk, false);
        desktopVisit.handleSharedGuestKeyDown(vk, false, kbLayout);
      } else {
        engine3d.onKeyDown(vk, false, true);
      }
    } else engine?.onKeyDown(vk, false, true);
    if (typeof autoReleaseMs === 'number' && autoReleaseMs > 0) {
      virtualKeyAutoReleaseTimer = window.setTimeout(() => {
        virtualKeyAutoReleaseTimer = null;
        releaseVirtualKey(false);
      }, autoReleaseMs);
    }
  };

  const fireCatTap = (clientX: number, clientY: number) => {
    const now = performance.now();
    if (now - lastCatTapAt < 140) return;
    lastCatTapAt = now;
    if (hitTestNightLampInteractive(clientX, clientY)) {
      dismissNightLampInteractive();
      return;
    }
    const hitTag =
      active3d && engine3d
        ? engine3d.hitTestNameTagAtClientPoint(clientX, clientY)
        : engine?.hitTestNameTagAtClientPoint(clientX, clientY) ?? false;
    if (hitTag) {
      if (active3d && engine3d) engine3d.callCatByName();
      else engine?.callCatByName();
      if (!privacyActive) {
        syncPetInteractionToLive({ kind: 'callName' });
      }
      return;
    }
    const zone =
      active3d && engine3d
        ? engine3d.onCatTapAtClientPoint(clientX, clientY)
        : engine?.onCatTapAtClientPoint(clientX, clientY) ?? null;
    if (zone && !privacyActive) {
      syncPetInteractionToLive({ kind: 'tap', zone });
    }
  };

  const recordFocusFishingInput = (opts: {
    kind: 'key' | 'mouse';
    vk?: number;
    repeat?: boolean;
  }): void => {
    if (
      fishingSnapshot.ruleMode !== 'focus' ||
      !fishingSnapshot.typingCountEnabled ||
      privacyActive
    ) {
      return;
    }
    const prevTotal = fishingSnapshot.typingTotalKeys;
    const gainedCasts = recordTypingKeyOnSnapshot(fishingSnapshot, {
      ...opts,
      privacyActive,
    });
    if (fishingSnapshot.typingTotalKeys === prevTotal && gainedCasts === 0) return;
    if (fishingController) {
      fishingController.applySnapshotFromStore(fishingSnapshot);
      if (gainedCasts > 0) {
        fishingController.notifyEarnedCast(gainedCasts);
      }
    }
    syncFishingSnapshotToBackend(gainedCasts > 0);
  };

  // Zero-clone macOS WKWebView eval dispatch bridge (#161): Rust hot paths call
  // `window.__kuroDispatchInput(<json>)` directly to avoid `tao`'s `Proxy::clone` leak,
  // while `listen('kuro-input')` remains active for Windows, Linux, and fallback paths.
  const handleKuroInput = (p: InputEvent): void => {
    if (!p) return;
    switch (p.kind) {
      case 'keyDown': {
        if (!p.repeat && !privacyActive) {
          skillDock.notifyInputTick('key');
          companionDirector?.notifyUserInput('key');
        }
        if (pianoLoadingOverlayActive || pianoCoopOpening) {
          if (p.vk === 27 && document.hasFocus()) {
            stopPianoDesktop();
          }
          break;
        }
        if (pianoModeActive) {
          if (desktopVisit?.isChatInputFocused()) {
            if (p.vk === 27) desktopVisit.closeCoopChatPopover();
            break;
          }
          if (p.vk === 27) {
            if (document.hasFocus()) {
              dispatchPianoKeyDown('hook', p.vk, p.repeat, 'Escape', 'Escape');
            }
          } else if (!p.repeat && !isModifierVk(p.vk) && !privacyActive) {
            dispatchPianoKeyDown('hook', p.vk, p.repeat);
          }
          break;
        }
        const isFocusedFishingControl =
          fishingSnapshot.active &&
          document.hasFocus() &&
          (p.vk === 27 || p.vk === 32 || p.vk === 38 || p.vk === 87);
        if (!p.repeat && !isModifierVk(p.vk) && !isFocusedFishingControl) {
          recordFocusFishingInput({ kind: 'key', vk: p.vk, repeat: p.repeat });
        }
        if (fishingSnapshot.active) {
          break;
        }
        if (activeVisitCoopGame || visitCoopLoadingGame) {
          if (desktopVisit?.isChatInputFocused()) {
            if (p.vk === 27) desktopVisit.closeCoopChatPopover();
            break;
          }
          if (p.vk === 27 && document.hasFocus()) {
            stopVisitCoopDesktop();
          } else if (activeVisitCoopGame && visitCoopModule && !privacyActive) {
            if (visitCoopModule.onGlobalKeyDown) {
              visitCoopModule.onGlobalKeyDown(p.vk, Boolean(p.repeat));
            } else if (activeVisitCoopGame === 'fishing' && p.vk === 32 && !p.repeat) {
              visitCoopModule.onTypingActivity?.();
            } else if (activeVisitCoopGame === 'cafe' && !p.repeat && !isModifierVk(p.vk)) {
              visitCoopModule.onTypingActivity?.();
            }
          }
          break;
        }
        if (cafeModeActive) {
          if (p.vk === 27 && document.hasFocus()) {
            stopCafeDesktop();
          } else if (!p.repeat && !isModifierVk(p.vk) && !privacyActive) {
            cafeController?.onTypingActivity();
          }
          break;
        }
        agentCompanion.notifyRealUserInput();
        if (treatModeActive && p.vk === 27) {
          cleanupTreatModeDesktop(true);
          break;
        }
        if (p.vk === 27 && !p.repeat) {
          if (skillStageBridge.isStageActive() || skillStageBridge.hasAnyActiveSkillRuntime()) {
            skillStageBridge.forceRelease('escape');
            break;
          }
          broadcastSkillHudFromMain({
            type: 'stage-force-released',
            skillId: '',
            payload: { reason: 'escape' },
          });
        }
        if (tailPickerOpen) {
          if (!p.repeat) {
            const spec = resolveKeyByVk(p.vk, settings.keyboardLayout);
            if (spec) {
              toggleTailKeyId(spec.id);
            }
          }
          break;
        }
        if (!p.repeat && settings.typingSoundEnabled) {
          catAudio.playKeyDown(p.vk, computeKeySoundPan(p.vk));
        }
        if (active3d && engine3d) {
          const kbLayout = normalizeKeyboardLayout(settings.keyboardLayout);
          if (
            desktopVisit?.isSharedDeskActive() &&
            desktopVisit.getSharedDeskKeyOwner(p.vk, kbLayout) === 'guest'
          ) {
            engine3d.pressDeskKeyOnly(p.vk, p.repeat);
            desktopVisit.handleSharedGuestKeyDown(p.vk, p.repeat, kbLayout);
          } else {
            engine3d.onKeyDown(p.vk, p.repeat);
          }
        } else {
          engine?.onKeyDown(p.vk, p.repeat);
        }
        if (!p.repeat && !privacyActive) {
          desktopVisit?.onLocalKeyPulse(p.vk);
          skillStageBridge.emitKeyPulse(p.vk);
          skillStageBridge.emitRhythmKey(p.vk, true);
        }
        break;
      }
      case 'keyUp':
        if (!privacyActive) {
          skillStageBridge.emitRhythmKey(p.vk, false);
        }
        if (activeVisitCoopGame || visitCoopLoadingGame) {
          if (activeVisitCoopGame && visitCoopModule && !desktopVisit?.isChatInputFocused()) {
            visitCoopModule.onGlobalKeyUp?.(p.vk);
          }
          break;
        }
        if (fishingSnapshot.active || cafeModeActive) {
          break;
        }
        if (pianoModeActive) {
          if (!desktopVisit?.isChatInputFocused()) {
            pianoController?.onGlobalKeyUp(p.vk);
          }
          break;
        }
        if (!tailPickerOpen && settings.typingSoundEnabled) {
          catAudio.playKeyUp(p.vk, computeKeySoundPan(p.vk));
        }
        if (active3d || tailPickerOpen) {
          engine3d?.onKeyUp(p.vk);
          engine3d?.releaseDeskKeyOnly(p.vk);
          desktopVisit?.handleSharedGuestKeyUp(p.vk);
        }
        if (!active3d) {
          engine?.onKeyUp(p.vk);
        }
        break;
      case 'trackpad':
        if (fishingSnapshot.active || cafeModeActive || pianoModeActive) {
          break;
        }
        lastPadPoints = p.points;
        if (active3d && engine3d) engine3d.onTrackpad(p.points);
        else engine?.onTrackpad(p.points);
        break;
      case 'mouseMove': {
        if (fishingSnapshot.active || cafeModeActive || pianoModeActive) {
          break;
        }
        const moveNow = performance.now();
        lastGlobalMouseMoveAt = moveNow;
        if (moveNow - lastAgentMouseInputAt >= 180) {
          lastAgentMouseInputAt = moveNow;
          agentCompanion.notifyRealUserInput();
        }
        if (canvas.classList.contains('pet-dragging') || canvas3d.classList.contains('pet-dragging')) {
          const hasPx = Number.isFinite(p.x) && Number.isFinite(p.y);
          const curX = hasPx ? p.x : p.nx;
          const curY = hasPx ? p.y : p.ny;
          const prevX = lastDragGlobalX;
          const prevY = lastDragGlobalY;
          lastDragGlobalX = curX;
          lastDragGlobalY = curY;
          if (prevX !== null && prevY !== null) {
            const vx = hasPx ? (curX - prevX) / 28 : (curX - prevX) * 68;
            const vy = hasPx ? (curY - prevY) / 28 : (curY - prevY) * 40;
            if (active3d && engine3d) engine3d.updateDragVelocity(vx, vy);
            else engine?.updateDragVelocity(vx, vy);
            if (!privacyActive) {
              syncPetInteractionToLive({ kind: 'drag', active: true, vx, vy });
            }
          }
        }
        if (active3d && engine3d) {
          if (desktopVisit?.isSharedDeskActive() && desktopVisit.getSharedDeskMouseOwner() === 'guest') {
            engine3d.setDeskMouseMoveOnly(p.nx, p.ny);
            desktopVisit.handleSharedGuestMouseMove(p.nx, p.ny);
          } else {
            engine3d.onGlobalMouseMove(p.nx, p.ny);
          }
        } else {
          engine?.onGlobalMouseMove(p.nx, p.ny);
        }
        break;
      }
      case 'mouseDown': {
        if (!privacyActive) {
          skillDock.notifyInputTick('click');
          companionDirector?.notifyUserInput('click');
        }
        const isFishingSelfClick =
          fishingSnapshot.active && (document.hasFocus() || lastPointerClientX !== -1);
        if (!isFishingSelfClick) {
          recordFocusFishingInput({ kind: 'mouse' });
        }
        if (fishingSnapshot.active || cafeModeActive || pianoModeActive || activeVisitCoopGame !== null) {
          if (cafeModeActive && !privacyActive && !document.hasFocus()) {
            cafeController?.onTypingActivity();
          } else if (activeVisitCoopGame === 'cafe' && !privacyActive && !document.hasFocus()) {
            visitCoopModule?.onTypingActivity?.();
          }
          break;
        }
        agentCompanion.notifyRealUserInput();
        if (
          p.button === 'left' &&
          (!settings.clickThroughLocked || altOverride) &&
          (hitTestNightLampInteractive(lastPointerClientX, lastPointerClientY) ||
            hitTestClickableKey(lastPointerClientX, lastPointerClientY, altOverride) !== null)
        ) {
          // Clicking KuroCat's night lamp or desktop keyboard triggers direct pet interaction
          // without hijacking the cat's left paw onto the desk mouse or double-playing mouse click SFX.
          suppressGlobalLeftMouseUp = true;
          break;
        }
        if (settings.typingSoundEnabled) {
          catAudio.playMouseDown(p.button);
        }
        if (active3d && engine3d) {
          if (desktopVisit?.isSharedDeskActive() && desktopVisit.getSharedDeskMouseOwner() === 'guest') {
            engine3d.setDeskMouseButtonOnly(p.button, true);
            desktopVisit.handleSharedGuestMouseDown(p.button);
          } else {
            engine3d.onMouseDown(p.button, p.point);
          }
        } else {
          engine?.onMouseDown(p.button, p.point);
        }
        break;
      }
      case 'mouseUp':
        if (p.button === 'left') {
          if (treatModeActive && treatPointerDown) {
            treatPointerDown = false;
            getActiveTreatEngine()?.setTreatPointer(lastTreatClientX, lastTreatClientY, false);
          }
          resolveLinuxMouseUp?.();
          // IMPORTANT: Do NOT cancel pending tap here! The global OS hook delivers `mouseUp`
          // BEFORE WebView2/WKWebView dispatches DOM `mouseup`, so cancelling killed every tap.
          // Instead, disarm the drag hold timer and complete the tap if DOM `mouseup` is dropped.
          completePendingTapOnGlobalMouseUp?.();
          if (activeVirtualKeyVk !== null && virtualKeyAutoReleaseTimer === null) {
            releaseVirtualKey(false);
          }
          if (suppressGlobalLeftMouseUp) {
            suppressGlobalLeftMouseUp = false;
            break;
          }
        }
        if (fishingSnapshot.active) {
          break;
        }
        if (settings.typingSoundEnabled) {
          catAudio.playMouseUp(p.button);
        }
        if (active3d && engine3d) {
          engine3d.setDeskMouseButtonOnly(p.button, false);
          engine3d.onMouseUp(p.button);
          desktopVisit?.handleSharedGuestMouseUp(p.button);
        } else {
          engine?.onMouseUp(p.button);
        }
        break;
      case 'mouseWheel':
        if (fishingSnapshot.active) {
          break;
        }
        agentCompanion.notifyRealUserInput();
        if (active3d && engine3d) {
          if (desktopVisit?.isSharedDeskActive() && desktopVisit.getSharedDeskMouseOwner() === 'guest') {
            engine3d.pulseDeskMouseWheelOnly(p.delta);
            desktopVisit.handleSharedGuestMouseWheel(p.delta);
          } else {
            engine3d.onMouseWheel(p.delta);
          }
        } else {
          engine?.onMouseWheel(p.delta);
        }
        break;
      case 'privacyTyping':
        if (active3d && engine3d) engine3d.onPrivacyTyping();
        else engine?.onPrivacyTyping();
        break;
    }
  };
  (window as KuroWindowDispatchBridge).__kuroDispatchInput = handleKuroInput;
  // Scope to "main" so Tauri v2's default EventTarget::Any never lets
  // `app.emit_to("live", "kuro-input", ...)` double-deliver into the desktop pet window.
  await listen<InputEvent>(
    'kuro-input',
    (ev) => {
      handleKuroInput(ev.payload);
    },
    { target: 'main' },
  );

  await listen<{ stageId: number }>('kuro-handover-stage-cancelled', (ev) => {
    document.documentElement.style.removeProperty('--pet-stage-w');
    engine3d?.onDesktopStageCancelled(ev.payload.stageId);
  });

  await listen<number | null>('kuro-bubble-headroom-reset', (ev) => {
    const nextEpoch = typeof ev.payload === 'number' && Number.isFinite(ev.payload) ? ev.payload : undefined;
    resetBubbleHeadroomCss(nextEpoch);
    engine?.resize();
    engine3d?.resize();
    desktopVisit?.onStageResized();
    refreshNightLampOverlayAndHitRect();
    syncCompanionGiftHitRectToBackend();
    syncAskBubbleHitRectToBackend();
    scheduleAgentBubbleLayout();
  });

  await listen<BubbleHeadroomInsets | null>('kuro-bubble-headroom-sync', (ev) => {
    applyBubbleHeadroomSync(ev.payload ?? null);
  });

  await listen<boolean>('kuro-privacy', (ev) => {
    privacyActive = Boolean(ev.payload);
    if (privacyActive) {
      exclusiveModeLaunchSeq += 1;
      setHoverFadeState(false, true);
      releaseVirtualKey(true);
      syncKeyboardHoverCursor(false);
      pianoKeyDownByCode.clear();
      if (treatModeActive) {
        cleanupTreatModeDesktop(true);
      }
      if (cafeModeActive) {
        stopCafeDesktop();
      }
      if (!pianoModeActive && isPianoActiveOrLoading()) {
        stopPianoDesktop();
      }
      if (activeVisitCoopGame || visitCoopLoadingGame) {
        stopVisitCoopDesktop();
      }
      syncExclusiveSceneActiveToBackend();
    }
    engine?.setPrivacyMode(privacyActive);
    engine3d?.setPrivacyMode(privacyActive);
    agentCompanion.setPrivacyMode(privacyActive);
    askBubbleController?.setPrivacyMode(privacyActive);
    // Keep Piano Mode active across password fields (#302): politely close eyes, pause
    // playback/rhythm, release keyboard capture, and resume cleanly after password entry.
    pianoController?.setPrivacyMode(privacyActive);
    skillStageBridge.emitPrivacyChanged(privacyActive);
    syncPianoRhythmKeyboardCapture();
    syncSkillDockState();
    syncSantaHatBubbleUI();
    syncTopInteractiveBannerState();
  });

  const cleanupTransientPetOverlays = () => {
    setHoverFadeState(false, true);
    releaseVirtualKey(true);
    syncKeyboardHoverCursor(false);
    if (treatModeActive) {
      cleanupTreatModeDesktop(true);
    }
    skillStageBridge.forceRelease('hidden');
    if (fishingSnapshot.active) {
      stopFishingDesktop();
    }
    if (cafeModeActive) {
      stopCafeDesktop();
    }
    if (isPianoActiveOrLoading()) {
      stopPianoDesktop();
    }
    if (activeVisitCoopGame || visitCoopLoadingGame) {
      stopVisitCoopDesktop();
    }
    if (tailPickerOpen) {
      closeTailPicker();
    }
    if (menuEl && !menuEl.classList.contains('hidden')) {
      closeContextMenu();
    }
  };

  await listen<boolean>('kuro-pet-visibility', (ev) => {
    if (!Boolean(ev.payload)) {
      cleanupTransientPetOverlays();
    }
  });

  await listen<string>('kuro-skill-host-closed', (ev) => {
    skillStageBridge.handleHostWindowClosed(typeof ev.payload === 'string' ? ev.payload : undefined);
  });

  window.addEventListener('keydown', (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      if (skillStageBridge.isStageActive() || skillStageBridge.hasAnyActiveSkillRuntime()) {
        skillStageBridge.forceRelease('escape');
      } else {
        broadcastSkillHudFromMain({
          type: 'stage-force-released',
          skillId: '',
          payload: { reason: 'escape' },
        });
      }
    }
  });

  await listen<boolean>('kuro-pause-guard', (ev) => {
    pausedGuardActive = Boolean(ev.payload);
    if (pausedGuardActive) {
      cleanupTransientPetOverlays();
    }
    syncPianoRhythmKeyboardCapture();
    syncSkillDockState();
  });

  await listen<{ mode?: string; hotkey?: string }>('kuro-desktop-hud-toggled', (ev) => {
    const mode = ev.payload?.mode ?? resolveDesktopHudMode();
    if (mode === 'auto' || mode === 'always' || mode === 'hidden') {
      settings.desktopHudMode = mode;
      syncDesktopHudModeAttribute();
    }
    showDesktopHudToggleToast(mode, ev.payload?.hotkey);
  });

  await listen<boolean>('kuro-display-sleep', (ev) => {
    const sleeping = Boolean(ev.payload);
    if (displaySleeping === sleeping) return;
    displaySleeping = sleeping;
    fishingController?.onDisplaySleep?.(sleeping);
    engine?.setDisplaySleeping(sleeping);
    engine3d?.setDisplaySleeping(sleeping);
    if (active3d && engine3d) {
      if (sleeping) {
        engine3d.stop();
      } else if (wants3DNow() && !visitCoopHostEnginePaused) {
        engine3d.start();
      }
    } else if (
      !sleeping &&
      !gameActive &&
      !gpuEcoActive &&
      (deferred3DRecoveryPending || (webgl3dUnavailable && settings.renderMode !== '2d'))
    ) {
      deferred3DRecoveryPending = false;
      webgl3dUnavailable = false;
      canvas3dDirty = true;
      webglContextLostRecoveryAttempts = 1;
      scheduleDeferred3DRecovery(700);
    }
    catAudio.setDisplaySleeping(sleeping);
  });

  await listen<AgentCompanionEvent>('kuro-agent-event', (ev) => {
    companionDirector?.notifyAgentActivity(true);
    agentCompanion.handleEvent(ev.payload);
  });

  await listen<AskPromptEvent>('kuro-ask', (ev) => {
    if (!ev.payload || !settings.mcpEnabled || !settings.askBubbleEnabled) return;
    companionDirector?.notifyAgentActivity(true);
    askBubbleController?.show(ev.payload);
  });

  await listen<AskCancelEvent>('kuro-ask-cancel', (ev) => {
    if (!ev.payload) return;
    askBubbleController?.cancel(ev.payload);
  });

  await listen<PetInteractionEvent>('kuro-pet-interaction', (ev) => {
    if (!ev.payload || privacyActive) return;
    const target = active3d && engine3d ? engine3d : engine;
    if (target) {
      applyPetInteraction(target, Boolean(active3d && engine3d), ev.payload);
    }
  });

  await listen<{ reqId: number; pose?: string; width?: number; height?: number }>(
    'kuro-capture-cat-snapshot',
    (ev) => {
      const req = ev.payload;
      if (!req || typeof req.reqId !== 'number') return;
      const poseRaw = req.pose || 'exhausted';
      const pose: 'exhausted' | 'sleep' | 'happy' | 'current' =
        poseRaw === 'sleep' || poseRaw === 'happy' || poseRaw === 'current'
          ? poseRaw
          : 'exhausted';
      let dataUrl = '';
      let mode = '2d';
      try {
        if (active3d && engine3d) {
          mode = '3d';
          dataUrl = engine3d.capturePoseDataUrl(pose, req.width || 960, req.height || 640);
        } else if (engine) {
          mode = '2d';
          dataUrl = engine.capturePoseDataUrl(pose);
        }
      } catch {
        dataUrl = '';
      }
      void invoke('skill_deliver_cat_snapshot', {
        reqId: req.reqId,
        dataUrl,
        mode,
        breed: settings.catBreed || 'black',
      }).catch(() => {});
    },
  );

  await listen<{
    skillId?: string;
    clockOutTime?: string;
    autoOpen?: boolean;
    totalKeys?: number;
    totalClicks?: number;
  }>('kuro-skill-workday-reminder', (ev) => {
    const p = ev.payload;
    if (!p || !p.skillId) return;
    if (p.skillId === 'daily-typing-report') {
      skillDock.notifyDailyFromReminder(
        p.totalKeys,
        p.totalClicks,
        p.autoOpen ? p.clockOutTime || null : undefined,
      );
    }
    const keys = Number(p.totalKeys || 0).toLocaleString();
    const msg =
      p.autoOpen
        ? t('skills.workday_auto_opened', { time: p.clockOutTime || '', keys })
        : t('skills.workday_reminder_toast', { time: p.clockOutTime || '', keys });
    const targetSkillId = p.skillId;
    const zh = getActiveLocale().toLowerCase().startsWith('zh');
    overheadSkillBubbles.push({
      id: `workday:${targetSkillId}`,
      skillId: targetSkillId,
      icon: '🌆',
      title: msg,
      sub: zh ? '点击打开今日战绩卡' : 'Click to open report',
      accent: p.autoOpen ? 'lime' : 'violet',
      actionLabel: zh ? '查看' : 'Open',
      ttlMs: 14_000,
      onAction: () => {
        void invoke('skills_open_window', { id: targetSkillId }).catch(() => {});
      },
    });
  });

  await listen<{
    skillId?: string;
    id?: string;
    title?: string;
    sub?: string;
    icon?: string;
    accent?: string;
    actionLabel?: string;
    ttlMs?: number;
    reaction?: string;
    sfx?: string;
  }>('kuro-skill-custom-reminder', (ev) => {
    const p = ev.payload;
    if (!p || !p.skillId || !p.title || privacyActive) return;
    const targetSkillId = p.skillId;
    overheadSkillBubbles.push({
      id: `reminder:${targetSkillId}:${p.id || 'default'}`,
      skillId: targetSkillId,
      icon: p.icon || '✨',
      title: p.title,
      sub: p.sub || '',
      accent: normalizeSkillBubbleAccent(p.accent),
      actionLabel: p.actionLabel || '',
      ttlMs: typeof p.ttlMs === 'number' ? p.ttlMs : 14_000,
      onAction: () => {
        void invoke('skills_open_window', { id: targetSkillId }).catch(() => {});
      },
    });
    if (typeof p.reaction === 'string' && p.reaction) {
      triggerSkillPetReaction(p.reaction, 2400);
    }
    if (typeof p.sfx === 'string' && p.sfx) {
      playSkillPetSfx(p.sfx);
    }
  });

  void skillDock.init().then(() => {
    syncSkillDockState();
  });
  companionDirector?.setSettings({
    mode: settings.companionMode ?? 'clingy',
    bubbleStyle: 'text',
    nightLamp: settings.companionNightLamp !== false,
  });
  void companionDirector?.init();
  {
    const devWin = window as unknown as Record<string, unknown>;
    devWin.__kuroSkillDock = skillDock;
    devWin.__kuroOverheadSkills = overheadSkillBubbles;
    devWin.__kuroCompanion = companionDirector;
    devWin.__kuroStageArbiter = stageArbiter;
    devWin.__kuroActivityRegistry = activityRegistry;
    devWin.__kuroSceneHost = interactiveSceneHost;
    if (import.meta.env.DEV) {
      devWin.__kuroDualTrack = createDualTrackDevTools();
    }
  }
  if (import.meta.env.DEV) {
    // Dev-only quick preview hotkeys:
    // - Ctrl+Alt+1..9: Companion v1 scenes
    // - Ctrl+Alt+Shift+D: Toggle Dual-Track stress preview (AI + Skill reminders + Bottom Dock)
    // - Ctrl+Alt+Shift+S: Cycle a sample Skill reminder into Lane 2 (tests real native Headroom!)
    const dualTrackDev = createDualTrackDevTools();
    let sampleSkillIdx = 0;
    window.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey && ev.altKey && ev.shiftKey) {
        if (ev.code === 'KeyD') {
          ev.preventDefault();
          dualTrackDev.toggleStress();
          return;
        }
        if (ev.code === 'KeyS') {
          ev.preventDefault();
          const presets: Array<'workday' | 'hydrate' | 'pomodoro'> = ['workday', 'hydrate', 'pomodoro'];
          dualTrackDev.pushSampleSkill(presets[sampleSkillIdx % presets.length]);
          sampleSkillIdx += 1;
          return;
        }
      }
      if (!ev.ctrlKey || !ev.altKey || ev.shiftKey) return;
      const map: Record<string, Parameters<CompanionDirector['previewScene']>[0]> = {
        Digit1: 'load_surge',
        Digit2: 'late_night',
        Digit3: 'morning_after_late',
        Digit4: 'focus_break',
        Digit5: 'reunion',
        Digit6: 'anniversary',
        Digit7: 'worry_toss',
        Digit8: 'gift_drop',
        Digit9: 'night_lamp',
      };
      const scene = map[ev.code];
      if (scene) {
        ev.preventDefault();
        companionDirector?.previewScene(scene);
      }
    });
  }

  await listen<string>('kuro-peek-edge', (ev) => {
    const raw = ev.payload;
    const edge: PeekEdge = raw === 'left' || raw === 'right' ? raw : 'none';
    setAllPeekEdge(edge);
    scheduleAgentBubbleLayout();
  });

  await listen<string>('kuro-peek-preview', (ev) => {
    const raw = ev.payload;
    const edge: PeekEdge = raw === 'left' || raw === 'right' ? raw : 'none';
    setAllPeekPreview(edge);
  });

  await listen<{ clientX?: number; clientY?: number }>('kuro-native-tap', (ev) => {
    if (treatModeActive || fishingSnapshot.active || cafeModeActive || pianoModeActive || tailPickerOpen || nativeDragActive || dragInFlight) return;
    if (settings.clickThroughLocked && !altOverride) return;
    const cx = Number(ev.payload?.clientX);
    const cy = Number(ev.payload?.clientY);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
    // Snapshot lamp/pill hit immediately before the 32ms DOM-dedupe wait so even if the hover pill
    // hides during the mouseup transition, the unfocused native tap still turns off the lamp reliably.
    const hitLampAtTap = hitTestNightLampInteractive(cx, cy);
    // Wait briefly so any normal DOM mousedown/mouseup runs first; deduplicated cleanly.
    window.setTimeout(() => {
      if (treatModeActive || fishingSnapshot.active || cafeModeActive || pianoModeActive || tailPickerOpen || nativeDragActive || dragInFlight) return;
      if (settings.clickThroughLocked && !altOverride) return;
      if (overheadSkillBubbles.handleNativeTap(cx, cy)) {
        return;
      }
      if (companionDirector?.handleNativeTap(cx, cy)) {
        return;
      }
      if (hitLampAtTap || hitTestNightLampInteractive(cx, cy)) {
        dismissNightLampInteractive();
        return;
      }
      if (skillDock.handleNativeTap(cx, cy)) {
        return;
      }
      if (performance.now() - lastVirtualKeyDownAt < 380) return;
      const keyHit = hitTestClickableKey(cx, cy, altOverride);
      if (keyHit) {
        pressVirtualKey(keyHit, 110);
        return;
      }
      fireCatTap(cx, cy);
    }, 32);
  });

  await listen<boolean>('kuro-native-drag', (ev) => {
    const active = Boolean(ev.payload);
    nativeDragActive = active;
    if (active) {
      setHoverFadeState(false, true);
      // macOS unfocused first-click fallback claimed this drag directly in Rust:
      // cancel any armed JS tap detector and enter scruff-lift + velocity sway seamlessly!
      cancelPendingTapVsDrag?.();
      lastDragGlobalX = null;
      lastDragGlobalY = null;
      canvas.classList.add('pet-dragging');
      canvas3d.classList.add('pet-dragging');
      setAllPeekPreview('none');
      if (currentPeekEdge !== 'none' || (engine?.getPeekEdge() ?? 'none') !== 'none' || (engine3d?.getPeekEdge() ?? 'none') !== 'none') {
        setAllPeekEdge('none');
        scheduleAgentBubbleLayout();
      }
      if (active3d && engine3d) engine3d.setDragging(true);
      else engine?.setDragging(true);
      if (!privacyActive) syncPetInteractionToLive({ kind: 'drag', active: true });
    } else if (!dragInFlight) {
      lastDragGlobalX = null;
      lastDragGlobalY = null;
      canvas.classList.remove('pet-dragging');
      canvas3d.classList.remove('pet-dragging');
      engine?.setDragging(false);
      engine3d?.setDragging(false);
      engine?.onMouseUp('left');
      engine3d?.onMouseUp('left');
      syncPetInteractionToLive({ kind: 'drag', active: false });
      scheduleAgentBubbleLayout();
    }
  });

  // Subscribe to ALL live activity listeners BEFORE pulling initial snapshots so a startup
  // transition (e.g. CAD / game / GPU-eco / tablet / gamepad firing mid-boot) can never slip
  // into the pull-before-subscribe gap, and live events can never be clobbered by stale snapshots.
  let sawGameActiveEvent = false;
  let sawTabletActiveEvent = false;
  let sawGamepadEvent = false;

  const handleKuroGamepad = (p: GamepadPayload | null | undefined): void => {
    if (!p) return;
    sawGamepadEvent = true;
    const prevActive = gamepadActive;
    gamepadActive = Boolean(p.active);
    if (gamepadActive !== prevActive) {
      const useGp = shouldUseGamepadNow();
      engine?.setGamepadActive(useGp);
      engine3d?.setGamepadActive(useGp);
      const wearNow = shouldWearHeadphonesNow();
      engine?.setHeadphones(wearNow);
      engine3d?.setHeadphones(wearNow);
      scheduleAgentBubbleLayout();
    }
    if (shouldUseGamepadNow()) {
      agentCompanion.notifyRealUserInput();
      if (active3d && engine3d) engine3d.onGamepadState(p);
      else engine?.onGamepadState(p);
    }
  };
  (window as KuroWindowDispatchBridge).__kuroDispatchGamepad = handleKuroGamepad;

  await Promise.all([
    listen<{ active?: boolean; gameName?: string | null; needsAdmin?: boolean; gpuEco?: boolean }>('kuro-game-active', (ev) => {
      sawGameActiveEvent = true;
      const wasHeavy = gameActive || gpuEcoActive;
      gameActive = Boolean(ev.payload?.active);
      gpuEcoActive = Boolean(ev.payload?.gpuEco) || gameActive;
      const nowHeavy = gameActive || gpuEcoActive;
      syncStageArbiterState();
      const wearNow = shouldWearHeadphonesNow();
      engine?.setGameActive(nowHeavy);
      engine3d?.setGameActive(nowHeavy);
      engine?.setHeadphones(wearNow);
      engine3d?.setHeadphones(wearNow);
      scheduleAgentBubbleLayout();

      // Auto-recover 3D smoothly after exiting a fullscreen game whose DXGI reset lost WebGL (#314)
      if (
        wasHeavy &&
        !nowHeavy &&
        !displaySleeping &&
        !active3d &&
        (deferred3DRecoveryPending || (webgl3dUnavailable && settings.renderMode !== '2d'))
      ) {
        deferred3DRecoveryPending = false;
        webgl3dUnavailable = false;
        canvas3dDirty = true;
        webglContextLostRecoveryAttempts = 1;
        scheduleDeferred3DRecovery(700);
      }

      if (
        isWindowsPlatform() &&
        gameActive &&
        ev.payload?.needsAdmin &&
        !updateBusy &&
        !adminHintShownThisSession &&
        !isAdminHintDismissed()
      ) {
        adminHintShownThisSession = true;
        showUpdateToast(formatAdminGameToastText(), {
          showAdmin: true,
          autoHideMs: 14000,
          kind: 'admin',
        });
      }
    }),
    listen<{ active?: boolean; source?: string | null }>('kuro-tablet-active', (ev) => {
      sawTabletActiveEvent = true;
      tabletActive = Boolean(ev.payload?.active);
      const useTablet = shouldUseTabletNow();
      engine?.setTabletActive(useTablet);
      engine3d?.setTabletActive(useTablet);
    }),
    listen<GamepadPayload>(
      'kuro-gamepad',
      (ev) => {
        handleKuroGamepad(ev.payload);
      },
      { target: 'main' },
    ),
  ]);

  try {
    const [activeGame, activeGpuEco, activeTablet, activeGamepad] = await Promise.all([
      invoke<boolean>('get_game_active').catch(() => false),
      invoke<boolean>('get_gpu_eco_active').catch(() => false),
      invoke<boolean>('get_tablet_active').catch(() => false),
      invoke<boolean>('get_gamepad_active').catch(() => false),
    ]);
    let headphonesOrLayoutDirty = false;
    if (!sawGameActiveEvent) {
      gameActive = Boolean(activeGame);
      gpuEcoActive = Boolean(activeGpuEco) || gameActive;
      engine?.setGameActive(gameActive || gpuEcoActive);
      engine3d?.setGameActive(gameActive || gpuEcoActive);
      syncStageArbiterState();
      headphonesOrLayoutDirty = true;
    }
    if (!sawTabletActiveEvent) {
      tabletActive = Boolean(activeTablet);
      const useTablet = shouldUseTabletNow();
      engine?.setTabletActive(useTablet);
      engine3d?.setTabletActive(useTablet);
    }
    if (!sawGamepadEvent) {
      gamepadActive = Boolean(activeGamepad);
      const useGp = shouldUseGamepadNow();
      engine?.setGamepadActive(useGp);
      engine3d?.setGamepadActive(useGp);
      headphonesOrLayoutDirty = true;
    }
    if (headphonesOrLayoutDirty) {
      const wearNow = shouldWearHeadphonesNow();
      engine?.setHeadphones(wearNow);
      engine3d?.setHeadphones(wearNow);
      scheduleAgentBubbleLayout();
    }
  } catch {
    // non-Tauri or older backend
  }

  let lastPetHover = false;
  let lastBackendCursorAt = 0;
  let prevInsideWindow = false;
  let prevOverCat = false;
  let prevAltOverride = false;
  let prevNearLocalGaze = false;
  const handleKuroCursor = (c: WindowCursorInfo): void => {
    if (!c) return;
    lastBackendCursorAt = performance.now();
    const nextAltOverride = Boolean(c.altOverride);
    const nextHoverFade = Boolean(c.hoverFade);
    const altChanged = nextAltOverride !== prevAltOverride;
    altOverride = nextAltOverride;
    syncClickThroughLockedClass();
    setHoverFadeState(nextHoverFade, nextAltOverride);

    let handledInside = false;
    if (c.insideWindow && !nextHoverFade) {
      const target = active3d && engine3d ? canvas3d : canvas;
      const rect = target.getBoundingClientRect();
      if (rect.width >= 4 && rect.height >= 4) {
        handledInside = true;
        const cx = rect.left + c.relX * rect.width;
        const cy = rect.top + c.relY * rect.height;
        lastPointerClientX = cx;
        lastPointerClientY = cy;
        if (treatModeActive && performance.now() - lastTreatDomMoveAt > 60) {
          lastTreatClientX = cx;
          lastTreatClientY = cy;
          getActiveTreatEngine()?.setTreatPointer(cx, cy, treatPointerDown);
        }
        const interactiveNow = (!settings.clickThroughLocked || altOverride) && !nextHoverFade;
        const overLamp = syncNightLampHoverAt(cx, cy, interactiveNow && !nativeDragActive && !dragInFlight);
        syncKeyboardHoverCursor(overLamp || hitTestClickableKey(cx, cy, altOverride) !== null);
        if (
          active3d &&
          engine3d &&
          !privacyActive &&
          !treatModeActive &&
          !fishingSnapshot.active &&
          !tailPickerOpen &&
          !nativeDragActive &&
          !dragInFlight
        ) {
          engine3d.onNameTagPointerMove(cx, cy);
        }
      }
    }
    if (!handledInside && (prevInsideWindow || lastPointerClientX !== -1 || lastPointerClientY !== -1)) {
      lastPointerClientX = -1;
      lastPointerClientY = -1;
      syncNightLampHoverAt(-9999, -9999, false);
      syncKeyboardHoverCursor(false);
      engine3d?.onNameTagPointerMove(-9999, -9999);
    }

    // In default 'screen' eye-gaze mode, `kuro-input` mouseMove already drives global eye gaze
    // once the cursor is outside the pet's local-gaze blend halo (dist > 0.82). Skip redundant
    // `onWindowCursor` calls & wakeRendering() while drafting/working far away from the pet (#152),
    // unless global `mouseMove` is silent (> 1.5s, e.g. missing XRecord) so eye tracking stays live.
    const nearLocalGaze = Math.hypot(c.relX - 0.5, c.relY - 0.42) <= 0.9;
    const globalMouseSilent = performance.now() - lastGlobalMouseMoveAt > 1500;
    const needsWindowCursor =
      settings.eyeGazeMode === 'window' ||
      globalMouseSilent ||
      c.insideWindow ||
      prevInsideWindow ||
      c.overCat ||
      prevOverCat ||
      nextAltOverride ||
      altChanged ||
      nearLocalGaze ||
      prevNearLocalGaze;
    if (needsWindowCursor && !fishingSnapshot.active && !cafeModeActive && !pianoModeActive) {
      if (active3d && engine3d) engine3d.onWindowCursor(c.relX, c.relY, c.overCat);
      else engine?.onWindowCursor(c.relX, c.relY, c.overCat);
    }

    prevInsideWindow = handledInside;
    prevOverCat = Boolean(c.overCat);
    prevAltOverride = nextAltOverride;
    prevNearLocalGaze = nearLocalGaze;

    const interactive = (!settings.clickThroughLocked || altOverride) && !nextHoverFade;
    if (pianoModeActive) {
      pianoController?.setStagePointerInside(
        Boolean(c.insideWindow) && (interactive || isPianoRhythmActiveNow()),
      );
    }
    if (fishingSnapshot.active || cafeModeActive) {
      setDesktopHudStageHover(Boolean(c.insideWindow) && interactive);
    } else if (desktopHudStageHover) {
      setDesktopHudStageHover(false);
    }

    const petHover = c.overCat && interactive;
    if (petHover !== lastPetHover) {
      lastPetHover = petHover;
      canvas.classList.toggle('pet-hover', petHover);
      canvas3d.classList.toggle('pet-hover', petHover);
    }
  };
  (window as KuroWindowDispatchBridge).__kuroDispatchCursor = handleKuroCursor;
  await listen<WindowCursorInfo>('kuro-cursor', (ev) => {
    handleKuroCursor(ev.payload);
  });

  // Pure-Wayland / XWayland local pointer fallback: when backend global cursor polling
  // (`kuro-cursor`) is silent for >500ms, keep eye tracking and hover petting responsive via DOM events.
  if (!isWindowsPlatform() && !isMacPlatform()) {
    window.addEventListener('mousemove', (e) => {
      if (tailPickerOpen || fishingSnapshot.active || cafeModeActive || pianoModeActive || performance.now() - lastBackendCursorAt < 500) return;
      const target = active3d && engine3d ? canvas3d : canvas;
      const rect = target.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return;
      const relX = (e.clientX - rect.left) / rect.width;
      const relY = (e.clientY - rect.top) / rect.height;
      const zone =
        active3d && engine3d
          ? engine3d.hitTestCatZoneAtClientPoint(e.clientX, e.clientY)
          : engine?.hitTestCatZoneAtClientPoint(e.clientX, e.clientY) ?? null;
      const mode = settings.hoverFadeMode;
      const wantFade =
        !e.altKey &&
        !altOverride &&
        !fishingSnapshot.active &&
        (mode === 'ctrl'
          ? e.ctrlKey
          : mode === 'locked'
            ? e.ctrlKey || settings.clickThroughLocked
            : false);
      setHoverFadeState(wantFade, e.altKey || altOverride);
      const interactive = (!settings.clickThroughLocked || altOverride || e.altKey) && !wantFade;
      syncNightLampHoverAt(e.clientX, e.clientY, interactive);
      const overCat = interactive && zone !== null;
      if (active3d && engine3d) engine3d.onWindowCursor(relX, relY, overCat);
      else engine?.onWindowCursor(relX, relY, overCat);
      if (overCat !== lastPetHover) {
        lastPetHover = overCat;
        canvas.classList.toggle('pet-hover', overCat);
        canvas3d.classList.toggle('pet-hover', overCat);
      }
    });
    window.addEventListener('mouseleave', () => {
      if (performance.now() - lastBackendCursorAt < 500) return;
      setHoverFadeState(false);
      if (active3d && engine3d) engine3d.onWindowCursor(-1, -1, false);
      else engine?.onWindowCursor(-1, -1, false);
      if (lastPetHover) {
        lastPetHover = false;
        canvas.classList.remove('pet-hover');
        canvas3d.classList.remove('pet-hover');
      }
    });
  }

  const handleCanvasMouseMove = (e: MouseEvent) => {
    lastPointerClientX = e.clientX;
    lastPointerClientY = e.clientY;
    if (tailPickerOpen) {
      const hit = engine?.hitTestKeyAtClientPoint(e.clientX, e.clientY) ?? null;
      engine?.setTailPickerHover(hit ? hit.id : null);
      canvas.classList.toggle('tail-key-hover', Boolean(hit));
      syncKeyboardHoverCursor(false);
      return;
    }
    const overLamp = syncNightLampHoverAt(
      e.clientX,
      e.clientY,
      (!settings.clickThroughLocked || altOverride || e.altKey) && !nativeDragActive && !dragInFlight,
    );
    syncKeyboardHoverCursor(overLamp || hitTestClickableKey(e.clientX, e.clientY, e.altKey) !== null);
    if (
      active3d &&
      engine3d &&
      !privacyActive &&
      !treatModeActive &&
      !fishingSnapshot.active &&
      !nativeDragActive &&
      !dragInFlight
    ) {
      engine3d.onNameTagPointerMove(e.clientX, e.clientY);
    }
  };

  const handleCanvasMouseLeave = (e?: MouseEvent) => {
    // Moving from canvas onto the sibling × 关灯 pill fires canvas.mouseleave — NEVER hide the pill!
    if (e?.relatedTarget instanceof Node && companionLampCloseEl?.contains(e.relatedTarget)) {
      return;
    }
    lastPointerClientX = -1;
    lastPointerClientY = -1;
    if (!companionLampCloseHovering) {
      syncNightLampHoverAt(-9999, -9999, true);
    }
    syncKeyboardHoverCursor(false);
    engine3d?.onNameTagPointerMove(-9999, -9999);
    if (tailPickerOpen) {
      engine?.setTailPickerHover(null);
      canvas.classList.remove('tail-key-hover');
    }
  };

  canvas3dMouseMoveListener = handleCanvasMouseMove;
  canvas3dMouseLeaveListener = handleCanvasMouseLeave;
  canvas.addEventListener('mousemove', handleCanvasMouseMove);
  canvas.addEventListener('mouseleave', handleCanvasMouseLeave);

  // Left-click: quick tap (< 6px / < 320ms) pokes nose/tail/chin/head; drag >= 6px enters scruffed drag mode!
  // Windows, macOS, and Linux X11 all use native 120Hz `start_pet_drag` (bypassing Aero Snap & KWin/DDE Quick-Tiling
  // / Multitasking View / 150px minimum-size move blocks), with automatic fallback to `startDragging()` on pure Wayland.
  const usesNativeDrag = isTauriRuntime;
  const waitForFallbackMouseUp = (): Promise<void> =>
    new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolveLinuxMouseUp = null;
        window.removeEventListener('mouseup', finish);
        window.removeEventListener('blur', finish);
        window.clearTimeout(timer);
        resolve();
      };
      resolveLinuxMouseUp = finish;
      window.addEventListener('mouseup', finish, { once: true });
      window.addEventListener('blur', finish, { once: true });
      const timer = window.setTimeout(finish, 15000);
    });

  const runPetWindowDrag = async () => {
    if (dragInFlight || teaserWandSnapshot.active || teaserWandController?.isActive()) return;
    releaseVirtualKey(true);
    syncKeyboardHoverCursor(false);
    engine3d?.cancelHandover();
    dragInFlight = true;
    lastDragGlobalX = null;
    lastDragGlobalY = null;
    canvas.classList.add('pet-dragging');
    canvas3d.classList.add('pet-dragging');
    // Pulling from edge immediately pops out of peek mode into scruffed drag for BOTH cats and dafeiyu!
    // Let backend `start_pet_drag` (Win/macOS) or `wait_linux_drag_end` (Linux X11) atomically read & clear
    // `state.peek_edge` so `pulled_from_edge` suppression has zero IPC race conditions.
    const wasPeeking =
      currentPeekEdge !== 'none' ||
      (engine?.getPeekEdge() ?? 'none') !== 'none' ||
      (engine3d?.getPeekEdge() ?? 'none') !== 'none';
    setAllPeekPreview('none');
    if (wasPeeking) {
      setAllPeekEdge('none');
      scheduleAgentBubbleLayout();
    }
    const isFishingDrag =
      fishingSnapshot.active || cafeModeActive || pianoModeActive || activeVisitCoopGame !== null;
    if (!isFishingDrag) {
      if (active3d && engine3d) engine3d.setDragging(true);
      else engine?.setDragging(true);
      if (!privacyActive) syncPetInteractionToLive({ kind: 'drag', active: true });
    }
    let usedFallbackDrag = false;
    try {
      if (usesNativeDrag) {
        // Windows, macOS, and Linux X11 use native 120Hz `start_pet_drag`, which coordinates
        // `state.dragging` internally. Do NOT pre-call `set_dragging(true)` beforehand; only call
        // `set_dragging` when falling back to `getCurrentWindow().startDragging()` (e.g. pure Wayland).
        const nativeHandled = await invoke<boolean>('start_pet_drag').catch(() => false);
        if (!nativeHandled) {
          usedFallbackDrag = true;
          if (wasPeeking) {
            void invoke('set_peek_edge', { edge: 'none' }).catch(() => {});
          }
          void invoke('set_dragging', { dragging: true });
          await getCurrentWindow().startDragging();
          if (!isWindowsPlatform() && !isMacPlatform()) {
            await waitForFallbackMouseUp();
          }
        }
      } else {
        usedFallbackDrag = true;
        void invoke('set_dragging', { dragging: true });
        await getCurrentWindow().startDragging();
        // On Linux, GTK `begin_move_drag` resolves immediately (~1ms) before mouse release:
        // wait until the user actually releases Button 1 (with live 200ms edge-peek preview on X11,
        // or falling back to `mouseUp` event on pure Wayland without X11).
        const linuxWaited = await invoke<boolean>('wait_linux_drag_end').catch(() => false);
        if (!linuxWaited) {
          if (wasPeeking) {
            void invoke('set_peek_edge', { edge: 'none' }).catch(() => {});
          }
          await waitForFallbackMouseUp();
        }
      }
    } finally {
      dragInFlight = false;
      lastDragGlobalX = null;
      lastDragGlobalY = null;
      canvas.classList.remove('pet-dragging');
      canvas3d.classList.remove('pet-dragging');
      if (!isFishingDrag) {
        engine?.setDragging(false);
        engine3d?.setDragging(false);
        engine?.onMouseUp('left');
        engine3d?.onMouseUp('left');
        syncPetInteractionToLive({ kind: 'drag', active: false });
      }
      if (usedFallbackDrag) {
        void invoke('set_dragging', { dragging: false });
      }
      if (
        isFishingDrag ||
        fishingSnapshot.active ||
        cafeModeActive ||
        pianoModeActive ||
        activeVisitCoopGame !== null
      ) {
        setAllPeekEdge('none');
        scheduleAgentBubbleLayout();
        if (pianoModeActive) {
          pianoController?.refreshBottomEdgeClearance();
        }
        void invoke('save_window_pos').catch(() => {});
      } else {
        void invoke<string>('sync_peek_edge_after_drag')
          .then((raw) => {
            const edge: PeekEdge = raw === 'left' || raw === 'right' ? raw : 'none';
            setAllPeekEdge(edge);
            scheduleAgentBubbleLayout();
            return invoke('save_window_pos');
          })
          .catch(() => {
            scheduleAgentBubbleLayout();
            void invoke('save_window_pos').catch(() => {});
          });
      }
    }
  };
  requestFishingWindowDrag = () => {
    void runPetWindowDrag();
  };

  const handleCanvasMouseDown = async (e: MouseEvent) => {
    if (e.button !== 0) return;
    closeContextMenu();
    if (fishingSnapshot.active || cafeModeActive || pianoModeActive || activeVisitCoopGame !== null) return;
    if (treatModeActive) {
      e.preventDefault();
      e.stopPropagation();
      treatPointerDown = true;
      lastTreatDomMoveAt = performance.now();
      lastTreatClientX = e.clientX;
      lastTreatClientY = e.clientY;
      getActiveTreatEngine()?.setTreatPointer(e.clientX, e.clientY, true);
      return;
    }
    if (tailPickerOpen) {
      const hit = engine?.hitTestKeyAtClientPoint(e.clientX, e.clientY) ?? null;
      if (hit) {
        e.preventDefault();
        e.stopPropagation();
        toggleTailKeyId(hit.id);
        return;
      }
    }
    if (settings.clickThroughLocked && !altOverride && !e.altKey && !fishingSnapshot.active) return;
    if (nativeDragActive || dragInFlight) return;

    const downX = e.clientX;
    const downY = e.clientY;
    const downAt = performance.now();

    // Direct click on the glowing vintage desk lamp: cat reaches over, pulls chain OFF, and lamp fades away!
    if (hitTestNightLampInteractive(downX, downY)) {
      e.preventDefault();
      e.stopPropagation();
      dismissNightLampInteractive();
      return;
    }

    // Direct desktop keyboard click: animates keycap depression, paw/tail strike, bubble & typing SFX
    // without injecting any real OS keystroke! Moving >= 6px seamlessly transitions into pet drag.
    const clickedKey = hitTestClickableKey(downX, downY, e.altKey);
    if (clickedKey) {
      e.preventDefault();
      pressVirtualKey(clickedKey);
      const DRAG_THRESHOLD_PX = 6;
      let settled = false;
      const cleanupKeyClick = () => {
        window.removeEventListener('mousemove', onKeyMove);
        window.removeEventListener('mouseup', onKeyUp);
        if (cancelPendingTapVsDrag === onKeyCancel) cancelPendingTapVsDrag = null;
        if (completePendingTapOnGlobalMouseUp === onKeyGlobalUp) {
          completePendingTapOnGlobalMouseUp = null;
        }
      };
      const onKeyMove = (ev: MouseEvent) => {
        if (settled) return;
        if (Math.hypot(ev.clientX - downX, ev.clientY - downY) >= DRAG_THRESHOLD_PX) {
          settled = true;
          cleanupKeyClick();
          releaseVirtualKey(true);
          if (!nativeDragActive) void runPetWindowDrag();
        }
      };
      const onKeyUp = () => {
        if (settled) return;
        settled = true;
        cleanupKeyClick();
        releaseVirtualKey(false);
      };
      const onKeyGlobalUp = () => {
        if (settled) return;
        settled = true;
        cleanupKeyClick();
        releaseVirtualKey(false);
      };
      const onKeyCancel = () => {
        if (settled) return;
        settled = true;
        cleanupKeyClick();
        releaseVirtualKey(true);
      };
      cancelPendingTapVsDrag?.();
      cancelPendingTapVsDrag = onKeyCancel;
      completePendingTapOnGlobalMouseUp = onKeyGlobalUp;
      window.addEventListener('mousemove', onKeyMove);
      window.addEventListener('mouseup', onKeyUp);
      return;
    }

    // On Linux, startDragging() fires immediately on mousedown outside the crisp nose/tail hotspots;
    // on nose/tail we still detect >= 6px movement so dragging from the face works while a quick tap boops/pokes!
    if (!usesNativeDrag) {
      const hitTag =
        active3d && engine3d
          ? engine3d.hitTestNameTagAtClientPoint(downX, downY)
          : engine?.hitTestNameTagAtClientPoint(downX, downY) ?? false;
      const zone =
        active3d && engine3d
          ? engine3d.hitTestCatZoneAtClientPoint(downX, downY)
          : engine?.hitTestCatZoneAtClientPoint(downX, downY) ?? null;
      if (!hitTag && !(settings.catBreed === 'naiwa' && zone !== null) && zone !== 'nose' && zone !== 'tail') {
        await runPetWindowDrag();
        return;
      }
      const DRAG_THRESHOLD_PX = 6;
      const TAP_MAX_MS = 320;
      let settled = false;
      let globalUpFallbackTimer: number | null = null;
      const cleanupLinux = () => {
        window.removeEventListener('mousemove', onLinuxMove);
        window.removeEventListener('mouseup', onLinuxUp);
        if (globalUpFallbackTimer !== null) {
          window.clearTimeout(globalUpFallbackTimer);
          globalUpFallbackTimer = null;
        }
        if (cancelPendingTapVsDrag === onLinuxCancel) cancelPendingTapVsDrag = null;
        if (completePendingTapOnGlobalMouseUp === onLinuxGlobalUp) {
          completePendingTapOnGlobalMouseUp = null;
        }
      };
      const onLinuxMove = (ev: MouseEvent) => {
        if (settled) return;
        if (Math.hypot(ev.clientX - downX, ev.clientY - downY) >= DRAG_THRESHOLD_PX) {
          settled = true;
          cleanupLinux();
          void runPetWindowDrag();
        }
      };
      const onLinuxUp = (ev: MouseEvent) => {
        if (settled) return;
        settled = true;
        cleanupLinux();
        const dt = performance.now() - downAt;
        const dist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
        if (dist < DRAG_THRESHOLD_PX && dt <= TAP_MAX_MS) {
          fireCatTap(downX, downY);
        }
      };
      const onLinuxGlobalUp = () => {
        if (settled || globalUpFallbackTimer !== null) return;
        const dt = performance.now() - downAt;
        globalUpFallbackTimer = window.setTimeout(() => {
          globalUpFallbackTimer = null;
          if (settled) return;
          settled = true;
          cleanupLinux();
          if (!nativeDragActive && !dragInFlight && dt <= TAP_MAX_MS) {
            fireCatTap(downX, downY);
          }
        }, 28);
      };
      const onLinuxCancel = () => {
        if (settled) return;
        settled = true;
        cleanupLinux();
      };
      cancelPendingTapVsDrag?.();
      cancelPendingTapVsDrag = onLinuxCancel;
      completePendingTapOnGlobalMouseUp = onLinuxGlobalUp;
      window.addEventListener('mousemove', onLinuxMove);
      window.addEventListener('mouseup', onLinuxUp);
      return;
    }

    // On Windows & macOS (native 120Hz start_pet_drag), wait up to 6px movement or 320ms hold
    // to cleanly separate Tap (boop nose/head or poke tail) vs Scruff Drag!
    const DRAG_THRESHOLD_PX = 6;
    const TAP_MAX_MS = 320;
    let settled = false;
    let holdTimer: number | null = null;
    let globalUpFallbackTimer: number | null = null;

    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (holdTimer !== null) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
      if (globalUpFallbackTimer !== null) {
        window.clearTimeout(globalUpFallbackTimer);
        globalUpFallbackTimer = null;
      }
      if (cancelPendingTapVsDrag === onCancel) {
        cancelPendingTapVsDrag = null;
      }
      if (completePendingTapOnGlobalMouseUp === onGlobalUp) {
        completePendingTapOnGlobalMouseUp = null;
      }
    };

    const beginDrag = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (nativeDragActive) return;
      void runPetWindowDrag();
    };

    const onMove = (ev: MouseEvent) => {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) >= DRAG_THRESHOLD_PX) {
        beginDrag();
      }
    };

    const onUp = (ev: MouseEvent) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (nativeDragActive) return;
      const dt = performance.now() - downAt;
      const dist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (dist < DRAG_THRESHOLD_PX && dt <= TAP_MAX_MS) {
        fireCatTap(downX, downY);
      }
    };

    const onGlobalUp = () => {
      if (settled) return;
      // Left button is already released at OS level: disarm drag hold immediately!
      if (holdTimer !== null) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
      if (globalUpFallbackTimer !== null) return;
      const dt = performance.now() - downAt;
      globalUpFallbackTimer = window.setTimeout(() => {
        globalUpFallbackTimer = null;
        if (settled) return;
        settled = true;
        cleanup();
        if (!nativeDragActive && !dragInFlight && dt <= TAP_MAX_MS) {
          fireCatTap(downX, downY);
        }
      }, 28);
    };

    const onCancel = () => {
      if (settled) return;
      settled = true;
      cleanup();
    };

    cancelPendingTapVsDrag?.();
    cancelPendingTapVsDrag = onCancel;
    completePendingTapOnGlobalMouseUp = onGlobalUp;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    holdTimer = window.setTimeout(beginDrag, TAP_MAX_MS);
  };
  canvas3dMouseDownListener = handleCanvasMouseDown;
  canvas.addEventListener('mousedown', handleCanvasMouseDown);

  // Right-click opens sleek dark glass settings menu (both 2D & 3D canvases!)
  const handleCanvasContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    if (treatModeActive) {
      cleanupTreatModeDesktop(true);
      return;
    }
    if (tailPickerSaving) return;
    if (tailPickerOpen) {
      closeTailPicker();
    }
    if (settings.clickThroughLocked && !altOverride && !e.altKey && !fishingSnapshot.active && !cafeModeActive && !pianoModeActive) return;
    openContextMenu(e.clientX, e.clientY);
  };
  canvas3dContextMenuListener = handleCanvasContextMenu;
  canvas.addEventListener('contextmenu', handleCanvasContextMenu);
  fishingHudCanvasEl?.addEventListener('contextmenu', handleCanvasContextMenu);
  cafeHudCanvasEl?.addEventListener('contextmenu', handleCanvasContextMenu);
  pianoRhythmCanvasEl?.addEventListener('contextmenu', handleCanvasContextMenu);
  if (isTauriRuntime) {
    // Safety net: no transparent overlay in the Tauri pet window should ever leak WebView2's native browser menu.
    document.addEventListener('contextmenu', (e) => {
      if (e.defaultPrevented) return;
      if (isContextMenuEditableTarget(e.target)) return;
      e.preventDefault();
    });
  }
  const handleCanvasDblClick = () => {
    if (currentPeekEdge !== 'none' || (engine?.getPeekEdge() ?? 'none') !== 'none' || (engine3d?.getPeekEdge() ?? 'none') !== 'none') {
      setAllPeekEdge('none');
      scheduleAgentBubbleLayout();
      void invoke('set_peek_edge', { edge: 'none' }).catch(() => {});
    }
  };
  canvas3dDblClickListener = handleCanvasDblClick;
  canvas.addEventListener('dblclick', handleCanvasDblClick);
  bindCanvas3dListeners(canvas3d);

  // Cross-platform browser accelerator blocker (macOS WKWebView & Linux WebKitGTK lack Windows SetAreBrowserAcceleratorKeysEnabled)
  window.addEventListener(
    'keydown',
    (e) => {
      if (tailPickerOpen) return;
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

  const isEditableDomTarget = (target: EventTarget | null): boolean => {
    const el =
      target instanceof HTMLElement
        ? target
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    return Boolean(
      el &&
        (el instanceof HTMLInputElement ||
          el instanceof HTMLTextAreaElement ||
          el instanceof HTMLSelectElement ||
          el.isContentEditable),
    );
  };

  // Side menu window auto-closes on its own focus loss; do NOT close on main blur (clicking the menu blurs main!)
  window.addEventListener('keydown', (e) => {
    if (tailPickerOpen) {
      // Enter and Space can be selected without activating the focused toolbar button.
      e.preventDefault();
    } else if (
      e.key === 'Escape' &&
      !e.isComposing &&
      !nameTagComposing &&
      document.activeElement !== nameTagInputEl
    ) {
      if (desktopVisit?.isChatInputFocused()) {
        desktopVisit.closeCoopChatPopover();
      } else if (treatModeActive) {
        cleanupTreatModeDesktop(true);
      } else if (activeVisitCoopGame || visitCoopLoadingGame) {
        stopVisitCoopDesktop();
      } else if (cafeModeActive) {
        stopCafeDesktop();
      } else if (pianoLoadingOverlayActive || pianoCoopOpening) {
        stopPianoDesktop();
      } else if (pianoModeActive) {
        dispatchPianoKeyDown('dom', 27, false, 'Escape', 'Escape');
      } else {
        closeContextMenu();
      }
    } else if (
      pianoModeActive &&
      !e.repeat &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !privacyActive &&
      !isEditableDomTarget(e.target)
    ) {
      // Focused WebView DOM fallback for Piano / Rhythm mode (#298): guarantees DFJK/QWER/WASD/SDFJKL
      // & Space work via physical `e.code` (even under Chinese IME or when WH_KEYBOARD_LL is blocked).
      const vk = mapDomEventToPianoVk(e);
      if (vk && !isModifierVk(vk)) {
        if (e.code === 'Space' || e.code.startsWith('Arrow')) {
          e.preventDefault();
        }
        dispatchPianoKeyDown('dom', vk, false, e.code || undefined, e.key);
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (!pianoModeActive || isEditableDomTarget(e.target)) return;
    const vk = mapDomEventToPianoVk(e);
    if (vk && !isModifierVk(vk)) {
      pianoController?.onGlobalKeyUp(vk, e.code || undefined);
    }
  });

  const commitFallbackNameTagInput = (immediate: boolean) => {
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
      if (!nameTagInputEl) return;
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
      const patch: Partial<AppSettings> = {
        catNameTags: {
          ...(settings.catNameTags ?? {}),
          [curId]: { ...curEntry, name: clean },
        },
      };
      const curAcc = filterWardrobeLoadoutForBreed(activeCat?.id, getRenderWardrobeLoadout());
      const hasPlazaNeckNow = Boolean(
        curAcc.neck ||
          curAcc.customSlotAccessories?.neck?.dataUrl ||
          curAcc.customSlotMeta?.neck ||
          curAcc.communitySlotAccessories?.neck?.spec ||
          curAcc.communitySlotMeta?.neck,
      );
      if (clean.length > 0 && curCollar === 'none' && !hasPlazaNeckNow) {
        patch.collarColor = 'red';
      }
      void applySettingsPatch(patch);
    };
    if (immediate) {
      flush();
    } else {
      nameTagDebounceTimer = window.setTimeout(flush, 90);
    }
  };

  bindInlineMenuActionListeners = () => {
  nameTagSwitch?.addEventListener('change', () => {
    const id = settings.catBreed || 'black';
    const cat = catList.find((c) => c.id === id);
    const entry = resolveCatNameTagEntry(id, settings.catNameTags, cat?.name, cat?.builtin !== false);
    void applySettingsPatch({
      catNameTags: { ...settings.catNameTags, [id]: { ...entry, hidden: !nameTagSwitch?.checked } },
    });
  });

  if (nameTagInputEl) {
    const input = nameTagInputEl;
    input.addEventListener('compositionstart', () => {
      nameTagComposing = true;
    });
    input.addEventListener('compositionend', () => {
      nameTagComposing = false;
      commitFallbackNameTagInput(true);
    });
    input.addEventListener('input', () => {
      if (nameTagComposing) {
        if (nameTagClearBtnEl) {
          nameTagClearBtnEl.classList.toggle('hidden', input.value.trim().length === 0);
        }
        return;
      }
      commitFallbackNameTagInput(false);
    });
    input.addEventListener('blur', () => {
      if (nameTagComposing) return;
      const clean = sanitizeTagName(input.value);
      input.value = clean;
      commitFallbackNameTagInput(true);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && !nameTagComposing) {
        e.preventDefault();
        const clean = sanitizeTagName(input.value);
        input.value = clean;
        commitFallbackNameTagInput(true);
        input.blur();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        if (!e.isComposing && !nameTagComposing) {
          input.blur();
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
      void applySettingsPatch({
        catNameTags: {
          ...(settings.catNameTags ?? {}),
          [curId]: { ...curEntry, name: '' },
        },
      });
    });
  }

  menuEl?.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-action], [data-scale], [data-breed], [data-rendermode], [data-collar], [data-tagmat], [data-headphonemode], [data-tabletmode], [data-gamepadmode], [data-eyegazemode], [data-hoverfade], [data-kblayout], [data-kborient], [data-pointer], [data-finish], [data-tailmode], [data-fpscap], [data-lang]',
    );
    if (!target) return;

    const fpsAttr = target.dataset.fpscap;
    if (fpsAttr === '0' || fpsAttr === '30' || fpsAttr === '60' || fpsAttr === '999') {
      void applySettingsPatch({
        fpsCap: fpsAttr === '30' ? 30 : fpsAttr === '60' ? 60 : fpsAttr === '999' ? 999 : 0,
      });
      return;
    }

    const langAttr = target.dataset.lang;
    if (langAttr) {
      void applySettingsPatch({ language: normalizeLanguageSetting(langAttr) });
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
      closeContextMenu();
      return;
    }

    const kbOrientAttr = target.dataset.kborient;
    if (kbOrientAttr === 'cat' || kbOrientAttr === 'viewer') {
      void applySettingsPatch({ keyboardOrientation: kbOrientAttr });
      closeContextMenu();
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
      closeContextMenu();
      return;
    }

    const scaleAttr = target.dataset.scale;
    if (scaleAttr) {
      void applySettingsPatch({ scale: Number(scaleAttr) });
      closeContextMenu();
      return;
    }

    switch (target.dataset.action) {
      case 'feed-treat':
        closeContextMenu();
        startTreatModeDesktop(settings.treatFlavor);
        break;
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
        closeContextMenu();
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
      case 'toggle-switch-animation':
        void applySettingsPatch({ laoWuHandover: settings.laoWuHandover === false });
        break;
      case 'toggle-mute': {
        const curVol = normalizeVolume(settings.soundVolume);
        const currentlyMuted = Boolean(settings.soundMuted) || curVol <= 0.001;
        if (currentlyMuted) {
          const nextVol = curVol <= 0.001 ? 0.5 : curVol;
          void applySettingsPatch({ soundMuted: false, soundVolume: nextVol });
        } else {
          void applySettingsPatch({ soundMuted: true });
        }
        break;
      }
      case 'toggle-top':
        void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
        break;
      case 'toggle-yield-fullscreen':
        void applySettingsPatch({ yieldOnFullscreen: !settings.yieldOnFullscreen });
        break;
      case 'toggle-autostart':
        void invoke<AppSettings>('set_autostart_mode', {
          autostart: !settings.autostart,
          autostartAdmin: false,
        })
          .then((saved) => {
            settings = { ...settings, ...saved };
            syncMenuUI();
          })
          .catch(() => {
            syncMenuUI();
          });
        break;
      case 'toggle-autostart-admin':
        if (adminStatus.supported) {
          void invoke<AppSettings>('set_autostart_mode', {
            autostart: true,
            autostartAdmin: !(settings.autostart && settings.autostartAdmin),
          })
            .then((saved) => {
              settings = { ...settings, ...saved };
              syncMenuUI();
            })
            .catch(() => {
              syncMenuUI();
            });
        }
        break;
      case 'toggle-mcp':
        void applySettingsPatch({ mcpEnabled: !settings.mcpEnabled });
        break;
      case 'copy-mcp':
        void copyMcpConfig();
        break;
      case 'copy-hooks':
        void copyAgentHooksConfig();
        break;
      case 'restart-admin':
        if (adminStatus.supported && !adminStatus.elevated) {
          closeContextMenu();
          void invoke('restart_as_admin').catch(() => {});
        }
        break;
      case 'desktop-shortcut':
        void createDesktopShortcut();
        break;
      case 'check-update':
        void triggerManualUpdateCheck();
        break;
      case 'open-tail-picker':
        void openTailPicker();
        break;
      case 'reset-pos':
        void invoke('reset_position');
        closeContextMenu();
        break;
      case 'quit':
        void invoke('quit_app');
        break;
    }
  });
  };

  // On Windows 7/8 (where Microsoft WebView2 does not support DirectComposition alpha),
  // stream the live 2D Canvas RGBA pixels via zero-copy binary IPC to a native Win32
  // UpdateLayeredWindow(ULW_ALPHA) presenter window for true 256-level per-pixel anti-aliased
  // transparency (zero white box, zero jagged edges) on both Aero and Win7 Basic desktops.
  try {
    const useWin7Ulw = await invoke<boolean>('is_win7_ulw_mode');
    if (useWin7Ulw) {
      isWin7Ulw = true;
      applyPetOpacity(settings.opacity);
      activateRenderEngine();
      document.documentElement.classList.add('win7-ulw-mode');
      const petCtx = canvas.getContext('2d');
      let win7Visible = true;
      let frameBusy = false;
      let lastPresentMs = 0;
      let lastFrameKey = '';
      let lastOverlayKey = '';

      const syncWin7Overlay = (focusMenu = false) => {
        const dpr = Math.max(window.devicePixelRatio || 1, 1);
        const physW = Math.max(1, Math.round(window.innerWidth * dpr));
        const physH = Math.max(1, Math.round(window.innerHeight * dpr));
        const rects: number[] = [];

        const pushElementOverlayRect = (el: HTMLElement, fallbackLogicalRadius: number) => {
          const r = el.getBoundingClientRect();
          if (r.width <= 2 || r.height <= 2) return;
          const left = Math.max(0, Math.floor(r.left * dpr));
          const top = Math.max(0, Math.floor(r.top * dpr));
          const right = Math.min(physW, Math.ceil(r.right * dpr));
          const bot = Math.min(physH, Math.ceil(r.bottom * dpr));
          if (right <= left || bot <= top) return;
          const cssRad = parseFloat(window.getComputedStyle(el).borderTopLeftRadius);
          const logicalRad = Number.isFinite(cssRad) && cssRad > 0 ? cssRad : fallbackLogicalRadius;
          const halfMin = Math.max(1, Math.round(Math.min(right - left, bot - top) / 2));
          const radPx =
            logicalRad >= 200
              ? Math.max(8, halfMin)
              : Math.min(halfMin, Math.round(logicalRad * dpr));
          rects.push(left, top, right, bot, radPx);
        };

        if (menuEl && !menuEl.classList.contains('hidden')) {
          pushElementOverlayRect(menuEl, 12);
        }
        if (tailPickerBarEl && !tailPickerBarEl.classList.contains('hidden')) {
          const toolbar = tailPickerBarEl.getBoundingClientRect();
          const closeButton = btnTailCancelEl.getBoundingClientRect();
          const pickerRegions = [
            { rect: toolbar, radius: 13 },
            { rect: closeButton, radius: closeButton.width / 2 },
          ];
          for (const { rect, radius } of pickerRegions) {
            if (rect.width <= 2 || rect.height <= 2) continue;
            rects.push(
              Math.max(0, Math.floor(rect.left * dpr)),
              Math.max(0, Math.floor(rect.top * dpr)),
              Math.min(physW, Math.ceil(rect.right * dpr)),
              Math.min(physH, Math.ceil(rect.bottom * dpr)),
              Math.round(radius * dpr),
            );
          }
        }
        if (updateToastEl && !updateToastEl.classList.contains('hidden')) {
          const isCard = updateToastEl.classList.contains('has-notes');
          pushElementOverlayRect(updateToastEl, isCard ? 14 : 999);
        }
        if (agentBubbleEl && !agentBubbleEl.classList.contains('hidden')) {
          const pills = agentBubbleEl.querySelectorAll<HTMLElement>('.agent-bubble');
          for (const pill of Array.from(pills)) {
            if (pill.classList.contains('hidden') || pill.classList.contains('leaving')) continue;
            pushElementOverlayRect(pill, pill.dataset.hasMeta === '1' ? 14 : 999);
          }
        }
        if (skillBubbleLaneEl && !skillBubbleLaneEl.classList.contains('hidden')) {
          const sPills = skillBubbleLaneEl.querySelectorAll<HTMLElement>(
            '.skill-bubble, .skill-queue-pill',
          );
          for (const pill of Array.from(sPills)) {
            pushElementOverlayRect(pill, pill.classList.contains('skill-queue-pill') ? 999 : 13);
          }
        }
        if (companionBubbleEl && !companionBubbleEl.classList.contains('hidden')) {
          pushElementOverlayRect(companionBubbleEl, 14);
        }
        if (companionLampCloseEl && !companionLampCloseEl.classList.contains('hidden')) {
          pushElementOverlayRect(companionLampCloseEl, 999);
        }
        if (companionGiftChipEl && !companionGiftChipEl.classList.contains('hidden')) {
          pushElementOverlayRect(companionGiftChipEl, 999);
        }
        if (companionWorryBallEl && !companionWorryBallEl.classList.contains('hidden')) {
          pushElementOverlayRect(companionWorryBallEl, 999);
        }
        if (askBubbleEl && !askBubbleEl.classList.contains('hidden')) {
          pushElementOverlayRect(askBubbleEl, 14);
        }
        if (santaHatBubbleEl && !santaHatBubbleEl.classList.contains('hidden')) {
          pushElementOverlayRect(santaHatBubbleEl, 14);
        }
        if (skillDockEl && !skillDockEl.classList.contains('hidden')) {
          const tray = skillDockEl.querySelector<HTMLElement>('.skill-dock-tray');
          pushElementOverlayRect(tray || skillDockEl, 999);
        }
        if (treatHudPillEl && !treatHudPillEl.classList.contains('hidden')) {
          pushElementOverlayRect(treatHudPillEl, 999);
        }
        const hudMode = resolveDesktopHudMode();
        const hudBarActive =
          hudMode === 'always' ||
          (hudMode === 'auto' &&
            (desktopHudStageHover || document.documentElement.classList.contains('kc-hud-intro-reveal')));
        const hudAllowedInteractive = (!settings.clickThroughLocked || altOverride) && hudMode !== 'hidden';
        if (fishingTopBarEl && !fishingTopBarEl.classList.contains('hidden') && hudAllowedInteractive) {
          const testMenu = fishingTopBarEl.querySelector<HTMLElement>('.kc-fish-test-menu');
          const testMenuOpen = Boolean(testMenu && !testMenu.classList.contains('hidden'));
          if (hudBarActive || testMenuOpen) {
            const inner = fishingTopBarEl.querySelector<HTMLElement>('.kc-fish-topbar-inner');
            pushElementOverlayRect(inner || fishingTopBarEl, 999);
            if (testMenuOpen && testMenu) {
              pushElementOverlayRect(testMenu, 12);
            }
          }
        }
        if (fishingCrownChoiceEl && !fishingCrownChoiceEl.classList.contains('hidden')) {
          const inner = fishingCrownChoiceEl.querySelector<HTMLElement>('.kc-crown-choice-inner');
          pushElementOverlayRect(inner || fishingCrownChoiceEl, 12);
        }
        if (fishingCatchFusionEl && !fishingCatchFusionEl.classList.contains('hidden')) {
          pushElementOverlayRect(fishingCatchFusionEl, 13);
        }
        if (cafeTopBarEl && !cafeTopBarEl.classList.contains('hidden') && hudAllowedInteractive) {
          const cafePopover = cafeTopBarEl.querySelector<HTMLElement>('.kc-cafe-popover');
          const cafePopoverOpen = Boolean(cafePopover && !cafePopover.classList.contains('hidden'));
          if (hudBarActive || cafePopoverOpen) {
            const inner = cafeTopBarEl.querySelector<HTMLElement>('.kc-cafe-topbar-inner');
            pushElementOverlayRect(inner || cafeTopBarEl, 999);
          }
        }
        if (pianoRhythmCanvasEl && !pianoRhythmCanvasEl.classList.contains('hidden')) {
          pushElementOverlayRect(pianoRhythmCanvasEl, 0);
        }
        const pianoHudVisible =
          pianoTopBarEl &&
          !pianoTopBarEl.classList.contains('hidden') &&
          (isPianoRhythmActiveNow() ||
            (hudAllowedInteractive &&
              (hudMode === 'always' || !pianoTopBarEl.classList.contains('kc-piano-bar-autohide'))));
        if (pianoHudVisible && pianoTopBarEl) {
          const inner = pianoTopBarEl.querySelector<HTMLElement>('.kc-piano-topbar-inner');
          pushElementOverlayRect(inner || pianoTopBarEl, 999);
          const qbar = pianoTopBarEl.querySelector<HTMLElement>('.kc-piano-rhythm-bar');
          if (qbar && !qbar.classList.contains('hidden')) {
            pushElementOverlayRect(qbar, 999);
          }
          const popover = pianoTopBarEl.querySelector<HTMLElement>('.kc-piano-popover');
          if (popover && !popover.classList.contains('hidden')) {
            pushElementOverlayRect(popover, 14);
          }
        }
        const pianoResultEl = petStageEl?.querySelector<HTMLElement>('.kc-piano-result-overlay');
        if (pianoResultEl && !pianoResultEl.classList.contains('hidden')) {
          pushElementOverlayRect(pianoResultEl, 16);
        }
        const pianoConsentEl = document.querySelector<HTMLElement>('.kc-piano-consent-bar');
        if (pianoConsentEl && !pianoConsentEl.classList.contains('hidden')) {
          pushElementOverlayRect(pianoConsentEl, 999);
        }
        const coopOverlayEl = document.getElementById('kc-coop-transition-overlay');
        if (
          coopOverlayEl &&
          !coopOverlayEl.classList.contains('is-hidden') &&
          coopOverlayEl.classList.contains('phase-loading')
        ) {
          const cardEl = coopOverlayEl.querySelector<HTMLElement>('.kc-cto-card');
          if (cardEl) pushElementOverlayRect(cardEl, 22);
        }
        if (hudModeToastEl && hudModeToastEl.classList.contains('show')) {
          pushElementOverlayRect(hudModeToastEl, 999);
        }
        const visitKnockCardEl = document.getElementById('visit-knock-card');
        if (visitKnockCardEl && !visitKnockCardEl.classList.contains('hidden')) {
          pushElementOverlayRect(visitKnockCardEl, 14);
        }
        const visitOutgoingBarEl = document.getElementById('visit-outgoing-invite-bar');
        if (visitOutgoingBarEl && !visitOutgoingBarEl.classList.contains('hidden')) {
          pushElementOverlayRect(visitOutgoingBarEl, 999);
        }
        const visitHoverPillEl = document.getElementById('visit-hover-pill');
        if (
          visitHoverPillEl &&
          !visitHoverPillEl.classList.contains('hidden') &&
          !visitHoverPillEl.classList.contains('is-faded')
        ) {
          pushElementOverlayRect(visitHoverPillEl, 999);
        }
        const visitPopovers = document.querySelectorAll<HTMLElement>(
          '.visit-pose-popover, .visit-prop-popover, .visit-toy-popover, .visit-note-popover, .visit-chat-popover, #visit-piano-invite-popover',
        );
        for (const pop of Array.from(visitPopovers)) {
          if (!pop.classList.contains('hidden')) {
            pushElementOverlayRect(pop, 14);
          }
        }
        const visitStickyNoteEl = document.getElementById('visit-sticky-note');
        if (visitStickyNoteEl && !visitStickyNoteEl.classList.contains('hidden')) {
          pushElementOverlayRect(visitStickyNoteEl, 12);
        }
        const visitFocusPillEl = document.getElementById('visit-focus-pill');
        if (visitFocusPillEl && !visitFocusPillEl.classList.contains('hidden')) {
          pushElementOverlayRect(visitFocusPillEl, 999);
        }
        const visitPolaroidToastEl = document.getElementById('visit-polaroid-toast');
        if (visitPolaroidToastEl && !visitPolaroidToastEl.classList.contains('hidden')) {
          pushElementOverlayRect(visitPolaroidToastEl, 14);
        }
        if (visitCoopDesktopLayerEl && !visitCoopDesktopLayerEl.classList.contains('hidden')) {
          pushElementOverlayRect(visitCoopDesktopLayerEl, 0);
        }
        const cafeLatteStudioEl = document.getElementById('cafe-latte-studio');
        if (cafeLatteStudioEl && !cafeLatteStudioEl.classList.contains('hidden')) {
          const studioCardEl = cafeLatteStudioEl.querySelector<HTMLElement>('.kc-latte-studio-card');
          pushElementOverlayRect(studioCardEl || cafeLatteStudioEl, 16);
        }
        const teaserWandHudEl = document.getElementById('teaser-wand-hud');
        if (teaserWandHudEl && !teaserWandHudEl.classList.contains('hidden')) {
          pushElementOverlayRect(teaserWandHudEl, 999);
        }

        const key = rects.join(',');
        if (!focusMenu && key === lastOverlayKey) return;
        lastOverlayKey = key;
        void invoke('win7_sync_overlay', { rects, focusMenu });
      };
      syncWin7OverlayFn = syncWin7Overlay;
      updateToastEl?.addEventListener('animationend', () => syncWin7Overlay(false));
      agentBubbleEl?.addEventListener('animationend', () => syncWin7Overlay(false));
      skillBubbleLaneEl?.addEventListener('animationend', () => syncWin7Overlay(false));
      companionBubbleEl?.addEventListener('animationend', () => syncWin7Overlay(false));
      santaHatBubbleEl?.addEventListener('animationend', () => syncWin7Overlay(false));
      window.addEventListener('resize', () => {
        requestAnimationFrame(() => syncWin7Overlay(false));
      });

      await listen<{ x: number; y: number }>('kuro-win7-contextmenu', (ev) => {
        if (treatModeActive) {
          cleanupTreatModeDesktop(true);
          return;
        }
        openContextMenu(ev.payload.x, ev.payload.y);
      });
      await listen('kuro-win7-close-menu', () => {
        closeContextMenu();
      });
      await listen<boolean>('kuro-win7-visibility', (ev) => {
        win7Visible = Boolean(ev.payload);
        if (win7Visible) {
          lastFrameKey = '';
        }
      });
      await listen<{
        kind: 'down' | 'move' | 'up' | 'cancel' | 'wheel';
        x: number;
        y: number;
        delta?: number | null;
        altKey?: boolean;
      }>('kuro-win7-fishing-pointer', (ev) => {
        if (!fishingSnapshot.active || !fishingHudCanvasEl || fishingHudCanvasEl.classList.contains('hidden')) {
          return;
        }
        const { kind, x, y, delta, altKey } = ev.payload;
        if (kind === 'wheel') {
          const wheelEv = new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            deltaY: -(typeof delta === 'number' ? delta : 0),
          });
          fishingHudCanvasEl.dispatchEvent(wheelEv);
          return;
        }
        const typeMap = {
          down: 'pointerdown',
          move: 'pointermove',
          up: 'pointerup',
          cancel: 'pointercancel',
        } as const;
        const ptrEv = new PointerEvent(typeMap[kind], {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: 'mouse',
          isPrimary: true,
          button: 0,
          buttons: kind === 'down' || kind === 'move' ? 1 : 0,
          clientX: x,
          clientY: y,
          altKey: Boolean(altKey),
        });
        if (kind === 'down') {
          fishingHudCanvasEl.dispatchEvent(ptrEv);
        } else {
          window.dispatchEvent(ptrEv);
        }
      });
      await listen<{
        kind: 'down' | 'move' | 'up' | 'cancel';
        x: number;
        y: number;
      }>('kuro-win7-treat-pointer', (ev) => {
        if (!treatModeActive) return;
        const { kind, x, y } = ev.payload;
        if (kind === 'down') {
          closeContextMenu();
          treatPointerDown = true;
          lastTreatDomMoveAt = performance.now();
          lastTreatClientX = x;
          lastTreatClientY = y;
          getActiveTreatEngine()?.setTreatPointer(x, y, true);
        } else if (kind === 'move') {
          lastTreatDomMoveAt = performance.now();
          lastTreatClientX = x;
          lastTreatClientY = y;
          getActiveTreatEngine()?.setTreatPointer(x, y, treatPointerDown);
        } else if (kind === 'up' || kind === 'cancel') {
          if (!treatPointerDown) return;
          treatPointerDown = false;
          const cx = kind === 'up' ? x : lastTreatClientX;
          const cy = kind === 'up' ? y : lastTreatClientY;
          lastTreatDomMoveAt = performance.now();
          lastTreatClientX = cx;
          lastTreatClientY = cy;
          getActiveTreatEngine()?.setTreatPointer(cx, cy, false);
        }
      });

      let win7CompositeCanvas: HTMLCanvasElement | null = null;
      let win7CompositeCtx: CanvasRenderingContext2D | null = null;

      const presentWin7Frame = (fromAfterRender = false) => {
        if (!win7Visible || frameBusy) return;
        const now = performance.now();
        if (now - lastPresentMs < 28) return;

        const is3dFrame = Boolean(active3d && engine3d && !engine3d.isContextLost());
        let w = 0;
        let h = 0;
        let sourceCtx: CanvasRenderingContext2D | null = null;

        if (is3dFrame && engine3d) {
          if (!fromAfterRender) {
            engine3d.renderSnapshot();
          }
          if (canvas3d.width < 8 || canvas3d.height < 8) return;
          const dpr = Math.min(2, Math.max(window.devicePixelRatio || 1, 1));
          const rect = canvas3d.getBoundingClientRect();
          w = Math.max(1, Math.round((rect.width || window.innerWidth || canvas3d.width) * dpr));
          h = Math.max(1, Math.round((rect.height || window.innerHeight || canvas3d.height) * dpr));
          if (w < 8 || h < 8) return;
          if (!win7CompositeCanvas) {
            win7CompositeCanvas = document.createElement('canvas');
            win7CompositeCtx = win7CompositeCanvas.getContext('2d', {
              willReadFrequently: true,
            });
          }
          if (!win7CompositeCanvas || !win7CompositeCtx) return;
          if (win7CompositeCanvas.width !== w || win7CompositeCanvas.height !== h) {
            win7CompositeCanvas.width = w;
            win7CompositeCanvas.height = h;
          }
          win7CompositeCtx.clearRect(0, 0, w, h);
          if (treatModeActive) {
            win7CompositeCtx.fillStyle = 'rgba(0, 0, 0, 0.008)';
            win7CompositeCtx.fillRect(0, 0, w, h);
          }
          win7CompositeCtx.drawImage(canvas3d, 0, 0, w, h);
          const fishHudVisible = Boolean(
            fishingSnapshot.active &&
              fishingHudCanvasEl &&
              !fishingHudCanvasEl.classList.contains('hidden') &&
              fishingHudCanvasEl.width > 0 &&
              fishingHudCanvasEl.height > 0,
          );
          if (fishHudVisible && fishingHudCanvasEl) {
            win7CompositeCtx.drawImage(fishingHudCanvasEl, 0, 0, w, h);
          }
          const cafeHudVisible = Boolean(
            cafeModeActive &&
              cafeHudCanvasEl &&
              !cafeHudCanvasEl.classList.contains('hidden') &&
              cafeHudCanvasEl.width > 0 &&
              cafeHudCanvasEl.height > 0,
          );
          if (cafeHudVisible && cafeHudCanvasEl) {
            win7CompositeCtx.drawImage(cafeHudCanvasEl, 0, 0, w, h);
          }
          sourceCtx = win7CompositeCtx;
        } else {
          if (!petCtx) return;
          w = canvas.width;
          h = canvas.height;
          if (w < 8 || h < 8) return;

          const hudVisible = Boolean(
            fishingSnapshot.active &&
              fishingHudCanvasEl &&
              !fishingHudCanvasEl.classList.contains('hidden') &&
              fishingHudCanvasEl.width > 0 &&
              fishingHudCanvasEl.height > 0,
          );
          const cafeHudVisible = Boolean(
            cafeModeActive &&
              cafeHudCanvasEl &&
              !cafeHudCanvasEl.classList.contains('hidden') &&
              cafeHudCanvasEl.width > 0 &&
              cafeHudCanvasEl.height > 0,
          );
          const needTreatHitBackdrop = treatModeActive;
          sourceCtx = petCtx;
          if ((hudVisible && fishingHudCanvasEl) || (cafeHudVisible && cafeHudCanvasEl) || needTreatHitBackdrop) {
            if (!win7CompositeCanvas) {
              win7CompositeCanvas = document.createElement('canvas');
              win7CompositeCtx = win7CompositeCanvas.getContext('2d', {
                willReadFrequently: true,
              });
            }
            if (win7CompositeCanvas && win7CompositeCtx) {
              if (win7CompositeCanvas.width !== w || win7CompositeCanvas.height !== h) {
                win7CompositeCanvas.width = w;
                win7CompositeCanvas.height = h;
              }
              win7CompositeCtx.clearRect(0, 0, w, h);
              if (needTreatHitBackdrop) {
                // Win32 UpdateLayeredWindow passes clicks through alpha == 0 pixels.
                // Keep a visually invisible alpha (~2/255) hit-catch layer during treat feeding
                // so squeezing next to the cat's mouth always hits ulw_hwnd on Win7.
                win7CompositeCtx.fillStyle = 'rgba(0, 0, 0, 0.008)';
                win7CompositeCtx.fillRect(0, 0, w, h);
              }
              win7CompositeCtx.drawImage(canvas, 0, 0, w, h);
              if (hudVisible && fishingHudCanvasEl) {
                win7CompositeCtx.drawImage(fishingHudCanvasEl, 0, 0, w, h);
              }
              if (cafeHudVisible && cafeHudCanvasEl) {
                win7CompositeCtx.drawImage(cafeHudCanvasEl, 0, 0, w, h);
              }
              sourceCtx = win7CompositeCtx;
            }
          } else if (win7CompositeCanvas && (win7CompositeCanvas.width > 1 || win7CompositeCanvas.height > 1)) {
            win7CompositeCanvas.width = 1;
            win7CompositeCanvas.height = 1;
          }
        }

        const imgData = sourceCtx.getImageData(0, 0, w, h);
        const u32 = new Uint32Array(
          imgData.data.buffer,
          imgData.data.byteOffset,
          imgData.data.byteLength >>> 2,
        );
        let hash = 2166136261 >>> 0;
        hash = Math.imul(hash ^ w, 16777619) >>> 0;
        hash = Math.imul(hash ^ h, 16777619) >>> 0;
        for (let i = 0; i < u32.length; i++) {
          hash = Math.imul(hash ^ u32[i], 16777619) >>> 0;
        }
        const key = `${w}x${h}:${hash}`;
        if (key === lastFrameKey) return;

        lastFrameKey = key;
        lastPresentMs = now;
        frameBusy = true;
        const payload = new Uint8Array(
          imgData.data.buffer,
          imgData.data.byteOffset,
          imgData.data.byteLength,
        );
        void invoke('win7_present_frame', payload, {
          headers: { 'x-w': String(w), 'x-h': String(h) },
        }).finally(() => {
          frameBusy = false;
        });
      };

      win7AfterRenderHook = presentWin7Frame;
      win7ResetFrameCacheFn = () => {
        lastFrameKey = '';
        lastPresentMs = 0;
      };
      if (engine) {
        attachEngine2DAfterRender(engine);
      }
      if (engine3d) {
        attachEngine3DAfterRender(engine3d);
        syncEngine3DState();
      }
      // Kick initial presentation immediately & keep overlay bounds in sync if toast/menu resizes
      setTimeout(() => presentWin7Frame(false), 30);
      setInterval(() => syncWin7Overlay(false), 200);
    }
  } catch {
    // Non-Win7 or unsupported: keep native transparency untouched
  }

  // Issue #41 safety reminder: when click-through lock was persisted across restarts,
  // briefly show a one-click [解锁] toast so users can never feel trapped (even at 20%-36% scale).
  if (
    settings.clickThroughLocked &&
    !(settings.obsEnabled && settings.obsHidePet) &&
    !(settings.liveCaptureEnabled && settings.liveHidePet)
  ) {
    showUpdateToast(formatLockedToastText(true), {
      showUnlock: true,
      autoHideMs: 5200,
      kind: 'transient',
    });
  }

  // If the background updater already discovered a release before the webview finished loading, show it.
  try {
    const cachedUpd = await invoke<UpdateInfo | null>('get_cached_update_info');
    if (cachedUpd?.hasUpdate) {
      latestUpdateInfo = cachedUpd;
      setUpdateHint(`⬆ v${cachedUpd.latestVersion}`, 'ready');
      if (updateToastEl.classList.contains('hidden')) {
        showPendingUpdateToast();
      }
    }
  } catch {
    // Ignore if command unavailable
  }
}

void bootstrap();
