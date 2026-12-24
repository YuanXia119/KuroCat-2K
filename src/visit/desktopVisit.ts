import { invoke } from '@tauri-apps/api/core';
import { emit, emitTo, listen } from '@tauri-apps/api/event';
import { catAudio } from '../audio';
import { copyTextToClipboard } from '../clipboardText';
import { BUILTIN_WEB_CATS } from '../builtinCats';
import { KuroCatEngine3D } from '../catEngine3d';
import { disposeCatDeskOccluderCache, setCatDeskRenderMode } from '../core/catRigPort';
import { isNameTagMaterial } from '../catNameTag';
import type { CatSkinConfig } from '../catSkins';
import { getActiveLocale } from '../i18n';
import { getKeyboardLayout, resolveKeyByVk, type KeyboardLayoutId } from '../keyboardLayout';
import type { ImportedPianoPiece } from '../piano/pianoImport';
import { BUILTIN_PIECE_META, type BuiltinPieceMetaId } from '../piano/pianoPieceMeta';
import type {
  AccessorySlot,
  AccessoryTabSlot,
  AccessoryTransform,
  CustomCatParts2D,
} from '../wardrobeTypes';
import { ScoreChunkAssembler, sendCustomPieceInChunks } from './scoreSync';
import { SkinPartsChunkAssembler, sendCustomPartsInChunks } from './skinPartsSync';
import {
  centerSquareFromDirectHeadCapture,
  cropHeadPortraitFromDataUrl,
  trimVerticalArmSpriteFromDataUrl,
} from './headPortrait';
import {
  GuestCompanionStage,
  computeCatVisualBounds,
  computeHostStackCrownMetrics,
} from './guestCompanionStage';
import {
  VisitAppearance3DController,
  clearVisitPlazaSkinCache,
} from './visitAccessories3d';
import { KuroVisitClient } from './visitClient';
import {
  OFFICIAL_IDENTITY_SCOPE,
  OFFICIAL_POOL_ID,
  SELF_HOSTED_POOL_ID,
  createCustomRoutePoolId,
  decodeRoutePoolShareCode,
  deleteVisitRoutePool,
  encodeRoutePoolShareCode,
  extractPoolHostSet,
  generatePoolIdentityScope,
  getActiveVisitRoutePool,
  getPoolIdentityScope,
  loadVisitRouteConfig,
  redactVisitRouteConfig,
  resetVisitRouteConfig,
  saveVisitRouteConfig,
  upsertVisitRoutePool,
  type VisitRouteConfig,
  type VisitRoutePool,
} from './visitRoutes';
import {
  VISIT_CHAT_HISTORY_UPDATED_EVENT,
  VISIT_CHAT_MAX_PER_PEER,
  appendVisitChatBatch,
  appendVisitChatRecord,
  clearVisitChatHistory,
  createVisitChatRecordId,
  formatVisitChatTime,
  listVisitChatHistory,
  setVisitChatHistoryEnabled,
  updateVisitChatRecordText,
  type VisitChatDirection,
  type VisitChatHistoryUpdatedEvent,
  type VisitChatKind,
  type VisitChatRecord,
} from './visitChatHistory';
import {
  TREAT_FLAVOR_META,
  VisitYarnBallController,
  buildDualCatPolaroid,
  loadPersistedStickyNote,
  playTreatStickFx,
  savePersistedStickyNote,
  type StickyNoteRecord,
  type VisitTreatFlavor,
} from './visitToys';
import {
  UID_PATTERN,
  VISIT_EVENT_CMD,
  VISIT_EVENT_STATE,
  VISIT_GUEST_EVENT_ACTION,
  VISIT_GUEST_EVENT_DOCK,
  VISIT_GUEST_EVENT_FX,
  VISIT_GUEST_EVENT_RIDE,
  VISIT_GUEST_EVENT_SYNC,
  VISIT_GUEST_PROP_META,
  VISIT_MATCH_VIBE_META,
  getVisitMatchVibeMeta,
  VISIT_STRANGER_PRESETS,
  type VisitMatchLobbyStats,
  getOrCreateVisitToken,
  getOrCreateVisitUid,
  getRecentFriends,
  getSavedFriends,
  getSavedVisitDoorPolicy,
  getSavedVisitGuestProp,
  getSavedVisitNick,
  hasCustomVisitNick,
  normalizeUidInput,
  normalizeVisitDoorPolicy,
  normalizeVisitGuestProp,
  rememberRecentFriend,
  removeSavedFriend,
  resolveFriendDisplayName,
  saveVisitBreed,
  saveVisitDoorPolicy,
  isCanonicalOwnUid,
  saveVisitGuestProp,
  saveVisitNick,
  saveVisitToken,
  saveVisitUid,
  updateFriendRemark,
  upsertSavedFriend,
  type RecentFriendEntry,
  type SavedFriendEntry,
  type VisitAccessoryPayload,
  type VisitCatAppearance,
  type VisitConnectionStatus,
  type VisitCoopGameId,
  type VisitDoorPolicy,
  type VisitFriendExchangeState,
  type VisitGameInvite,
  type VisitGuestActionPayload,
  type VisitGuestDockMode,
  type VisitGuestFxPayload,
  type VisitGuestProp,
  type VisitGuestRidePayload,
  type VisitGuestSyncPayload,
  type VisitIncomingFriendRequest,
  type VisitIncomingKnock,
  type VisitMatchVibe,
  type VisitMenuCommand,
  type VisitNoticeKind,
  type VisitOutgoingKnock,
  type VisitPhase,
  type VisitPianoInvite,
  type VisitPublicSnapshot,
  type VisitRoomState,
} from './visitTypes';

export interface PianoCoopLaunchRequest {
  peer: { uid: string; nick: string; breed: string };
  role: 'host' | 'guest';
  demoMode: boolean;
  pieceKey: string;
  difficulty: 'easy' | 'halfbeat' | 'normal' | 'master';
  lanes: 2 | 4 | 6;
  section: 'highlight' | 'full';
  waitForSyncStart: boolean;
}

export interface DesktopVisitHostApi {
  isTauri: boolean;
  /** When false (e.g. Win7 ULW or Kylin/UOS shells without transparent multi-window), render guest cat embedded in main window. */
  allowIndependentGuestWindow?: boolean;
  /** When true, caller owns the Tauri `VISIT_EVENT_CMD` listener and forwards commands via `handleExternalCommand`. */
  externalTauriCmdBridge?: boolean;
  getHostBreed: () => string;
  getHostAppearance: () => VisitCatAppearance;
  getHostCustomParts3D?: () => CustomCatParts2D | null;
  findLocalSkin: (breedId: string) => CatSkinConfig | null;
  getHostEngine3D: () => KuroCatEngine3D | null;
  getHostEngine2D?: () => {
    applyRemotePet: (zone: 'head' | 'chin', petX?: number) => void;
    applyRemoteTap: (zone: 'head' | 'body' | 'nose' | 'tail') => void;
    triggerTailPokeDemo: () => void;
    triggerBoopDemo: () => void;
    captureCharacterFrameNoDeskDataUrl?: () => string | null;
    captureArmPawDataUrl?: (side?: 'left' | 'right') => string | null;
  } | null;
  getKeyboardOrientation?: () => 'cat' | 'viewer';
  isPianoActive: () => boolean;
  getActiveCoopGame?: () => VisitCoopGameId | null;
  onRequestOpenCoopGame?: (game: VisitCoopGameId) => void;
  onCloseCoopGame?: (fromRemote?: boolean) => void;
  onRemoteCoopMessage?: (msg: Record<string, unknown>) => void;
  onVisitEnteredLive?: () => void;
  getPreferredPianoPiece: () => { key: string; title: string };
  getCustomPianoPieceByKey: (key: string) => ImportedPianoPiece | null;
  onReceivedTransientCustomPiece: (piece: ImportedPianoPiece) => void;
  capturePianoDuetGuestFrame: () => string | null;
  getHorizontalAprons: () => { left: number; right: number };
  requestLayoutRefresh: () => void;
  onOpenVisitMenu?: () => void;
  onOpenContextMenu?: () => void;
  onRequestOpenPianoCoop: (req: PianoCoopLaunchRequest) => void;
  onVisitRoomChanged: (
    room: VisitRoomState | null,
    demoMode: boolean,
    peerAppearance: VisitCatAppearance | null,
  ) => void;
  onRemotePianoMessage: (msg: Record<string, unknown>) => void;
  onRemotePluginMessage?: (msg: Record<string, unknown>) => void;
  onPluginRelayError?: (code: string, msg: string) => void;
}

interface PendingPluginInvite {
  fromUid: string;
  fromNick: string;
  pluginId: string;
  skillCode: string;
  skillName: string;
  version: string;
  installed: boolean;
}

const GUEST_CO_VKS = [0x51, 0x57, 0x45, 0x52, 0x54, 0x41, 0x53, 0x44, 0x46, 0x47, 0x5a, 0x58, 0x43, 0x56];
const SHARED_RIGHT_DESK_VKS = [0x59, 0x55, 0x49, 0x4f, 0x50, 0x48, 0x4a, 0x4b, 0x4c, 0x4e, 0x4d]; // Y U I O P H J K L N M
const SHARED_LEFT_DESK_VKS = [0x51, 0x57, 0x45, 0x52, 0x54, 0x41, 0x53, 0x44, 0x46, 0x47, 0x5a, 0x58]; // Q W E R T A S D F G Z X
// Mapped front-paw target VKs on the guest cat's invisible occluder keyboard so its paws land
// cleanly over the shared visible keyboard without floating off the outer edge:
// - When guest sits on the RIGHT (default): its paws reach slightly left/center onto host's right half
const GUEST_RIGHT_SHARED_ROWS: readonly (readonly number[])[] = [
  [0x31, 0x32, 0x33, 0x34, 0x35, 0x36], // 1 2 3 4 5 6 (number row)
  [0x51, 0x57, 0x45, 0x52, 0x54, 0x59], // Q W E R T Y (top alpha)
  [0x41, 0x53, 0x44, 0x46, 0x47, 0x48], // A S D F G H (home row)
  [0x5a, 0x58, 0x43, 0x56, 0x42, 0x4e], // Z X C V B N (bottom row)
];
// - When guest sits on the LEFT (mirrored): its paws reach center/right onto host's left half
const GUEST_LEFT_SHARED_ROWS: readonly (readonly number[])[] = [
  [0x33, 0x34, 0x35, 0x36, 0x37, 0x38], // 3 4 5 6 7 8
  [0x45, 0x52, 0x54, 0x59, 0x55, 0x49], // E R T Y U I
  [0x44, 0x46, 0x47, 0x48, 0x4a, 0x4b], // D F G H J K
  [0x43, 0x56, 0x42, 0x4e, 0x4d, 0xbc], // C V B N M ,
];

function getAlphaKeyboardSplitU(layoutId: KeyboardLayoutId): number {
  const layout = getKeyboardLayout(layoutId);
  let gCenter: number | null = null;
  let hCenter: number | null = null;
  for (const k of layout.keys) {
    if (k.id === 'g') gCenter = k.uStart + k.uWidth * 0.5;
    else if (k.id === 'h') hCenter = k.uStart + k.uWidth * 0.5;
  }
  if (gCenter !== null && hCenter !== null) {
    return (gCenter + hCenter) * 0.5;
  }
  return layout.totalUnits * 0.5;
}

function classifyKeyboardSide(
  vk: number,
  layoutId: KeyboardLayoutId,
  orientation: 'cat' | 'viewer' = 'cat',
): 'left' | 'right' {
  const layout = getKeyboardLayout(layoutId);
  const spec = resolveKeyByVk(vk, layoutId);
  if (!spec) return 'left';
  if (spec.id === 'space') return 'left';
  const splitU = getAlphaKeyboardSplitU(layoutId);
  const centerU = spec.uStart + spec.uWidth * 0.5;
  // In 'cat' orientation (default), the keyboard faces the cat so screen-X is mirrored (`totalUnits - u`).
  const screenU = orientation === 'cat' ? layout.totalUnits - centerU : centerU;
  const screenSplitU = orientation === 'cat' ? layout.totalUnits - splitU : splitU;
  return screenU <= screenSplitU + 0.02 ? 'left' : 'right';
}

function mapSharedKeyToGuestVk(vk: number, layoutId: KeyboardLayoutId, guestIsRight: boolean): number {
  const layout = getKeyboardLayout(layoutId);
  const spec = resolveKeyByVk(vk, layoutId);
  const rows = guestIsRight ? GUEST_RIGHT_SHARED_ROWS : GUEST_LEFT_SHARED_ROWS;
  if (!spec) return rows[2][2];
  const splitU = getAlphaKeyboardSplitU(layoutId);
  const centerU = spec.uStart + spec.uWidth * 0.5;
  const frac = guestIsRight
    ? Math.max(0, Math.min(1, (centerU - splitU) / Math.max(4, layout.totalUnits - splitU)))
    : Math.max(0, Math.min(1, centerU / Math.max(4, splitU)));
  // Normalize layout row index (65% has rows 0..4, 98%/108% have F-row at 0 and alpha at 1..5)
  const hasFnRow = layout.totalRows >= 6;
  const rawRow = Math.max(0, spec.row - (hasFnRow ? 1 : 0));
  const rowIdx = Math.max(0, Math.min(rows.length - 1, rawRow >= 4 ? 3 : rawRow));
  const row = rows[rowIdx];
  const colIdx = Math.max(0, Math.min(row.length - 1, Math.round(frac * (row.length - 1))));
  return row[colIdx];
}
const DEMO_BUBBLES = [
  '一起码字效率翻倍 💻',
  '鼠标滑我头上可以隔空撸毛喔 💛',
  '戳我尾巴会有老吴喔 😼',
  '点下面 ✨ 互动试试毛线球和喂猫条！',
];
const TREAT_FLAVORS: readonly VisitTreatFlavor[] = ['salmon', 'chicken', 'lobster'];
const VISIT_GUEST_EVENT_HOVER_WAKE = 'kuro-visit-guest-hover-wake';
const VISIT_GUEST_EVENT_PILL_OWNER = 'kuro-visit-pill-owner';
const PIANO_CUSTOM_PIECES_STORAGE_KEY = 'kurocat_desktop_piano_custom_v1';
const VISIT_OPTED_IN_STORAGE_KEY = 'kurocat_visit_opted_in_v1';
const INTERACT_COLLAPSED_STORAGE_KEY = 'kurocat_interact_collapsed_v5';
const FRIENDS_POLL_INTERVAL_MS = 60_000;
const RELAY_CURSOR_MIN_INTERVAL_MS = 45;
const RELAY_PET_MOVE_MIN_INTERVAL_MS = 50;
const RELAY_KEY_MIN_INTERVAL_MS = 65;

function loadVisitOptedIn(): boolean {
  try {
    return window.localStorage.getItem(VISIT_OPTED_IN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markVisitOptedIn(): void {
  try {
    window.localStorage.setItem(VISIT_OPTED_IN_STORAGE_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function parseVisitDrawerExpanded(raw: string | null): boolean {
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as { visit?: unknown } | null;
    return Boolean(parsed && parsed.visit === false);
  } catch {
    return false;
  }
}

type PianoCoopLanes = 2 | 4 | 6;
type PianoCoopDifficulty = 'easy' | 'halfbeat' | 'normal' | 'master';
type PianoCoopSection = 'highlight' | 'full';
type PianoPickerFilter = 'all' | 'custom' | 'builtin';

interface StoredBackendPianoScore {
  id: string;
  title: string;
  composer: string;
  kind: 'json' | 'midi' | string;
  payload: string;
  createdAt?: number;
  source?: string;
}

interface PianoInvitePickerChoice {
  pieceKey: string;
  pieceTitle: string;
  lanes: PianoCoopLanes;
  difficulty: PianoCoopDifficulty;
  section: PianoCoopSection;
}

interface PianoPickerCatalogItem {
  key: string;
  title: string;
  sub: string;
  isCustom?: boolean;
  sourceKind?: 'mcp' | 'local';
}

type OutgoingInviteKind = 'piano' | 'fishing' | 'cafe' | 'plugin';
type OutgoingBarKind = 'knock' | OutgoingInviteKind;

interface OutgoingInviteState {
  kind: OutgoingInviteKind;
  title: string;
  peerNick: string;
  songTitle?: string;
  pluginId?: string;
  sentAt: number;
}

interface ActiveOutgoingBarState {
  kind: OutgoingBarKind;
  peerNick: string;
  title?: string;
  songTitle?: string;
  targetUid?: string;
}

function decodeBase64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = window.atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

type ExtendedVisitGuestSyncPayload = VisitGuestSyncPayload & {
  mainHasInviteCard?: boolean;
  dockSide?: string;
  nearMain?: boolean;
};

const CURATED_PIANO_POPULAR_ORDER: readonly BuiltinPieceMetaId[] = [
  'canon-d',
  'river-flows',
  'fur-elise',
  'merry-christmas',
  'night-piano-5',
  'juebieshu',
  'time-machine',
  'turkish-march',
  'moonlight',
  'chopin-nocturne-op9-2',
  'clair-de-lune',
  'liebestraum-3',
  'gymnopedie-1',
  'minuet-g',
  'bach-prelude-c',
  'chopin-waltz-aminor',
  'the-entertainer',
  'sugar-plum-fairy',
  'hungarian-dance-5',
  'mountain-king',
  'minute-waltz',
  'moonlight-3rd',
  'fantaisie-impromptu',
  'hungarian-rhapsody-2',
  'la-campanella',
  'bumblebee',
];

function normalizePianoPieceKey(rawKey: string | null | undefined): string {
  const key = (rawKey ?? '').trim();
  if (!key || key === 'canon') return 'canon-d';
  return key;
}

function formatPianoLanesLabel(lanes: PianoCoopLanes): string {
  return lanes === 2 ? '2K卷轴' : `${lanes}K`;
}

function formatPianoDifficultyLabel(difficulty: PianoCoopDifficulty): string {
  switch (difficulty) {
    case 'halfbeat':
      return '半拍';
    case 'normal':
      return '标准';
    case 'master':
      return '大师';
    default:
      return '轻松';
  }
}

function formatPianoSectionLabel(section: PianoCoopSection): string {
  return section === 'full' ? '完整版' : '精华版';
}

function loadStoredCustomPianoPieces(): ImportedPianoPiece[] {
  try {
    const raw = window.localStorage.getItem(PIANO_CUSTOM_PIECES_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (item): item is ImportedPianoPiece =>
        Boolean(item && typeof item.customId === 'string' && Array.isArray(item.steps)),
    );
  } catch {
    return [];
  }
}

function buildPianoPickerCatalog(backendPieces: readonly ImportedPianoPiece[] = []): PianoPickerCatalogItem[] {
  const items: PianoPickerCatalogItem[] = [];
  const seen = new Set<string>();
  for (const bp of backendPieces) {
    if (!bp.customId || seen.has(bp.customId)) continue;
    seen.add(bp.customId);
    items.push({
      key: bp.customId,
      title: (bp.title || bp.customId).trim(),
      sub: (bp.composer || (bp.backendSource === 'local' ? '本地导入乐谱' : '我的曲库乐谱')).trim(),
      isCustom: true,
      sourceKind: bp.backendSource === 'local' ? 'local' : 'mcp',
    });
  }
  const customPieces = loadStoredCustomPianoPieces();
  for (const cp of customPieces) {
    if (!cp.customId || seen.has(cp.customId)) continue;
    seen.add(cp.customId);
    items.push({
      key: cp.customId,
      title: (cp.title || cp.customId).trim(),
      sub: (cp.composer || '本地导入乐谱').trim(),
      isCustom: true,
      sourceKind: 'local',
    });
  }
  const allBuiltinKeys = [
    ...CURATED_PIANO_POPULAR_ORDER,
    ...(Object.keys(BUILTIN_PIECE_META) as BuiltinPieceMetaId[]),
  ];
  for (const id of allBuiltinKeys) {
    if (seen.has(id)) continue;
    const meta = BUILTIN_PIECE_META[id];
    if (!meta) continue;
    seen.add(id);
    items.push({
      key: id,
      title: meta.title,
      sub: meta.composer,
    });
  }
  return items;
}

function sanitizeShortCode(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toUpperCase();
  if (
    trimmed === 'KC-CUSTOM' ||
    trimmed === 'KC3D-CUSTOM' ||
    trimmed === 'KC2D-CUSTOM' ||
    trimmed.length < 4 ||
    trimmed.length > 24 ||
    trimmed.startsWith('KCAT')
  ) {
    return undefined;
  }
  return /^[A-Z0-9-]+$/.test(trimmed) ? trimmed : undefined;
}

function sanitizeTransform(raw: unknown): AccessoryTransform | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const t = raw as Record<string, unknown>;
  const x = typeof t.x === 'number' && Number.isFinite(t.x) ? Math.max(-2, Math.min(2, t.x)) : 0;
  const y = typeof t.y === 'number' && Number.isFinite(t.y) ? Math.max(-2, Math.min(2, t.y)) : 0;
  const scale = typeof t.scale === 'number' && Number.isFinite(t.scale) ? Math.max(0.25, Math.min(3, t.scale)) : 1;
  return { x, y, scale };
}

function sanitizeIncomingAppearance(raw: unknown): VisitCatAppearance | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const skinRaw = obj.skin;
  if (!skinRaw || typeof skinRaw !== 'object') return null;
  const s = skinRaw as Record<string, unknown>;
  if (typeof s.id !== 'string' || typeof s.furColor !== 'string') return null;
  const collarRaw = obj.collar;
  const collar =
    collarRaw === 'red' || collarRaw === 'blue' || collarRaw === 'pink' || collarRaw === 'green'
      ? collarRaw
      : 'none';
  const ntRaw = obj.nameTag && typeof obj.nameTag === 'object' ? (obj.nameTag as Record<string, unknown>) : {};
  const crownRaw = obj.crown && typeof obj.crown === 'object' ? (obj.crown as Record<string, unknown>) : null;
  const crown = crownRaw
    ? {
        visible: Boolean(crownRaw.visible),
        variant: (
          crownRaw.variant === 'diamond' || crownRaw.variant === 'twin'
            ? crownRaw.variant
            : 'gold'
        ) as 'gold' | 'diamond' | 'twin',
      }
    : undefined;
  const plazaShortCode = sanitizeShortCode(obj.plazaShortCode);

  let accessories: VisitAccessoryPayload | undefined;
  if (obj.accessories && typeof obj.accessories === 'object') {
    const a = obj.accessories as Record<string, unknown>;
    const cleanId = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 96) : null);
    const cleanColor = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim() : undefined);
    const transforms: Partial<Record<AccessoryTabSlot, AccessoryTransform>> = {};
    if (a.transforms && typeof a.transforms === 'object') {
      const trObj = a.transforms as Record<string, unknown>;
      for (const slot of ['headTop', 'face', 'neck', 'headset'] as const) {
        const tf = sanitizeTransform(trObj[slot]);
        if (tf) transforms[slot] = tf;
      }
    }
    const communityCodes: Partial<Record<AccessorySlot, string>> = {};
    if (a.communityCodes && typeof a.communityCodes === 'object') {
      const ccObj = a.communityCodes as Record<string, unknown>;
      for (const slot of ['headTop', 'face', 'neck'] as const) {
        const code = sanitizeShortCode(ccObj[slot]);
        if (code) communityCodes[slot] = code;
      }
    }
    const customSlotShortCodes: Partial<Record<AccessoryTabSlot, string>> = {};
    if (a.customSlotShortCodes && typeof a.customSlotShortCodes === 'object') {
      const csObj = a.customSlotShortCodes as Record<string, unknown>;
      for (const slot of ['headTop', 'face', 'neck', 'headset'] as const) {
        const code = sanitizeShortCode(csObj[slot]);
        if (code) customSlotShortCodes[slot] = code;
      }
    }
    accessories = {
      headTop: cleanId(a.headTop),
      headTopColor: cleanColor(a.headTopColor),
      headTopAccent: cleanColor(a.headTopAccent),
      face: cleanId(a.face),
      neck: cleanId(a.neck),
      neckColor: cleanColor(a.neckColor),
      neckAccent: cleanColor(a.neckAccent),
      headset: Boolean(a.headset),
      ...(Object.keys(transforms).length > 0 ? { transforms } : {}),
      ...(Object.keys(communityCodes).length > 0 ? { communityCodes } : {}),
      ...(Object.keys(customSlotShortCodes).length > 0 ? { customSlotShortCodes } : {}),
    };
  }

  return {
    skin: skinRaw as CatSkinConfig,
    collar,
    nameTag: {
      enabled: Boolean(ntRaw.enabled),
      name: typeof ntRaw.name === 'string' ? ntRaw.name.slice(0, 12) : '',
      material:
        typeof ntRaw.material === 'string' && isNameTagMaterial(ntRaw.material)
          ? ntRaw.material
          : 'silver',
      withBell: ntRaw.withBell !== false,
    },
    santaHat: Boolean(obj.santaHat),
    christmasScarf: Boolean(obj.christmasScarf),
    hasCustomParts3D: Boolean(obj.hasCustomParts3D),
    ...(obj.hasOpen3D ? { hasOpen3D: true } : {}),
    ...(obj.hasSprite2D ? { hasSprite2D: true } : {}),
    ...(obj.renderMode === '2d' || obj.renderMode === '3d' ? { renderMode: obj.renderMode } : {}),
    ...(crown ? { crown } : {}),
    ...(plazaShortCode ? { plazaShortCode } : {}),
    ...(accessories ? { accessories } : {}),
  };
}

/**
 * Pure-desktop transparent Friend Visit manager mounted directly inside the borderless `main` pet window.
 * Supports peeking knock, dual-cat co-typing, authentic hover-rub petting & tail-poke 老吴,
 * custom cat skin sync, custom piano score chunk streaming, and 5 desktop toys
 * (treat feeding, red yarn ball, shared 25m focus Pomodoro + slacker catch, Polaroid photo, sticky notes).
 */
export class DesktopVisitManager {
  private routeConfig: VisitRouteConfig = loadVisitRouteConfig();
  private identityScope: string = getPoolIdentityScope(getActiveVisitRoutePool(this.routeConfig));
  private myUid: string = getOrCreateVisitUid(this.identityScope);
  private myToken: string = getOrCreateVisitToken(this.identityScope);
  private myNick: string = getSavedVisitNick();
  private myBreed: string;
  private doorPolicy: VisitDoorPolicy = getSavedVisitDoorPolicy();
  private visitOptedIn: boolean = loadVisitOptedIn();
  private visitMenuOpen = false;
  private status: VisitConnectionStatus = 'offline';
  private rttMs = 0;
  private onlineCount = 1;
  private phase: VisitPhase = 'idle';
  private demoMode = false;
  private guestAside = false;
  private guestDockMode: VisitGuestDockMode = 'beside';
  private guestDockSide = 'right';
  private myGuestProp: VisitGuestProp = getSavedVisitGuestProp();
  private peerGuestProp: VisitGuestProp = 'cushion';
  private guestWindowOpen = false;
  private lastStackBounceAt = 0;
  private stackRideRaf = 0;
  private stackRideResyncTimer: number | null = null;
  private stackRideLastSent: VisitGuestRidePayload = { active: false, dx: 0, dy: 0, roll: 0, tiltZ: 0 };
  private stackRideLastEmitMs = 0;
  private readonly pendingGuestCaptures = new Map<
    string,
    (res: {
      dataUrl: string | null;
      headDataUrl: string | null;
      pawDataUrl: string | null;
      alreadyProcessed?: boolean;
    }) => void
  >();
  private guestSkinReadyTimer: number | null = null;
  private peekSide: 'left' | 'right' = 'right';
  private pendingKnock: VisitIncomingKnock | null = null;
  private pendingKnockAppearance: VisitCatAppearance | null = null;
  private outgoingKnock: VisitOutgoingKnock | null = null;
  private outgoingKnockTimer: number | null = null;
  private lastCancelledKnock: { uid: string; at: number } | null = null;
  private friendsCheckTimer: number | null = null;
  private pendingPianoInvite: VisitPianoInvite | null = null;
  private pendingGameInvite: VisitGameInvite | null = null;
  private pendingPluginInvite: PendingPluginInvite | null = null;
  private pluginInviteSeq = 0;
  private peerSkillPoseWatchdog: number | null = null;
  private autoJoinedPlugin: { id: string; at: number } | null = null;
  private outgoingPluginInvite: { id: string; at: number } | null = null;
  private cachedSelfPortraitDataUrl: string | null = null;
  private cachedPeerPortraitDataUrl: string | null = null;
  private cachedSelfPawDataUrl: string | null = null;
  private cachedPeerPawDataUrl: string | null = null;
  private pendingFriendReqCard: VisitIncomingFriendRequest | null = null;
  private outgoingInvite: OutgoingInviteState | null = null;
  private room: VisitRoomState | null = null;
  private peerAppearance: VisitCatAppearance | null = null;
  private recentFriends: RecentFriendEntry[] = getRecentFriends(this.identityScope);
  private savedFriends: SavedFriendEntry[] = getSavedFriends(this.identityScope);
  private incomingFriendRequests: VisitIncomingFriendRequest[] = [];
  private lastNotice = '';
  private lastNoticeKind: VisitNoticeKind = 'info';
  private stickyNote: StickyNoteRecord | null = loadPersistedStickyNote();

  private readonly layerEl: HTMLElement;
  private guestCanvasEl: HTMLCanvasElement;
  private readonly peekSeamEl: HTMLElement;
  private readonly hitBoxEl: HTMLElement;
  private readonly knockCardEl: HTMLElement;
  private readonly knockTitleEl: HTMLElement;
  private readonly btnAcceptEl: HTMLButtonElement;
  private readonly btnDeclineEl: HTMLButtonElement;
  private readonly outgoingInviteBarEl: HTMLElement;
  private readonly outgoingInviteTextEl: HTMLElement;
  private readonly btnCancelOutgoingInviteEl: HTMLButtonElement;
  private readonly guestBubbleEl: HTMLElement;
  private readonly hostBubbleEl: HTMLElement;
  private readonly peerCursorEl: HTMLElement;
  private readonly peerCursorIconEl: HTMLElement;
  private readonly peerCursorTagEl: HTMLElement;
  private readonly hoverPillEl: HTMLElement;
  private readonly posePopoverEl: HTMLElement;
  private readonly propPopoverEl: HTMLElement;
  private readonly chatPopoverEl: HTMLElement;
  private readonly chatPresetWrapEl: HTMLElement;
  private readonly chatFreeRowEl: HTMLElement;
  private readonly btnChatReqFriendEl: HTMLButtonElement;
  private readonly chatInputEl: HTMLInputElement;
  private readonly toyPopoverEl: HTMLElement;
  private readonly notePopoverEl: HTMLElement;
  private readonly noteInputEl: HTMLInputElement;
  private readonly focusPillEl: HTMLElement;
  private readonly focusTextEl: HTMLElement;
  private readonly yarnBallEl: HTMLElement;
  private readonly shutterFlashEl: HTMLElement;
  private readonly polaroidToastEl: HTMLElement;
  private readonly polaroidImgEl: HTMLImageElement;
  private readonly polaroidTipEl: HTMLElement;
  private readonly stickyNoteEl: HTMLElement;
  private readonly stickyFromEl: HTMLElement;
  private readonly stickyTextEl: HTMLElement;
  private readonly btnPoseEl: HTMLButtonElement;
  private readonly btnPropEl: HTMLButtonElement;
  private readonly btnPoseCoTypeEl: HTMLButtonElement;
  private readonly btnPoseStackEl: HTMLButtonElement;
  private readonly btnPoseBesideEl: HTMLButtonElement;
  private readonly btnPoseFreeEl: HTMLButtonElement;

  private guestEngine3d: KuroCatEngine3D | null = null;
  private guestCompanion3d: GuestCompanionStage | null = null;
  private guestCompanionRaf = 0;
  private guestCompanionLastTs = 0;
  private guestAppearanceCtrl: VisitAppearance3DController | null = null;
  private guestEngineIdleDisposeTimer: number | null = null;
  private guestPeekBuildSeq = 0;
  private guestPeekBuildRaf = 0;
  private guestPeekCompiling = false;
  private peerCustomParts3D: CustomCatParts2D | null = null;
  private peerCustomPartsSkinId = '';
  private readonly skinPartsAssembler = new SkinPartsChunkAssembler();
  private readonly lastSkinPartsReqSentAt = new Map<string, number>();
  private readonly lastSkinPartsUploadAt = new Map<string, number>();
  private lastSentAppearanceKey = '';
  private lastSentPlazaShortCode = '';
  private lastSkinSentAtMs = 0;
  private appearanceSendTimer: number | null = null;
  private joinAppearanceResendTimer: number | null = null;
  private lastEmbeddedGuestAppearanceKey = '';
  private layerResizeObserver: ResizeObserver | null = null;
  private readonly handleWindowResize = (): void => {
    this.onStageResized();
  };
  private client: KuroVisitClient;
  private readonly scoreAssembler = new ScoreChunkAssembler();
  private readonly yarnBall: VisitYarnBallController;
  private bridgeChannel: BroadcastChannel | null = null;

  private knockHopTimer: number | null = null;
  private demoActivityTimer: number | null = null;
  private demoBubbleIdx = 0;
  private guestBubbleTimer: number | null = null;
  private hostBubbleTimer: number | null = null;
  private purrTimer: number | null = null;
  private hoverFadeTimer: number | null = null;
  private polaroidHideTimer: number | null = null;
  private coopRemoteExitFailsafeTimer: number | null = null;
  private lastPolaroidDataUrl = '';

  // Focus Pomodoro state
  private focusActive = false;
  private focusEndAtMs = 0;
  private focusTickTimer: number | null = null;
  private focusHbTimer: number | null = null;
  private lastLocalTypingAt = Date.now();
  private lastSlackerWarnAt = 0;

  // Input / hover petting state
  private lastLocalKeySentAt = 0;
  private lastHitRectKey = '';
  private hitRectSyncRaf = 0;
  private chatOpen = false;
  private coopChatOpen = false;
  private chatHistoryEnabled = true;
  private currentChatRecords: VisitChatRecord[] = [];
  private unreadChatCount = 0;
  private lastOutgoingBubbleRecordId: string | null = null;
  private lastOutgoingNoteRecordId: string | null = null;
  private chatClearConfirmUntil = 0;
  private chatClearConfirmTimer: number | null = null;
  private chatHistoryLoadSeq = 0;
  private chatHistoryUnlisten: (() => void) | null = null;
  private chatHistoryMetaEl: HTMLElement | null = null;
  private chatHistoryListEl: HTMLElement | null = null;
  private btnChatSaveToggleEl: HTMLButtonElement | null = null;
  private btnChatClearEl: HTMLButtonElement | null = null;
  private btnChatCloseEl: HTMLButtonElement | null = null;
  private chatPillBadgeEl: HTMLElement | null = null;
  private coopChatHistoryMetaEl: HTMLElement | null = null;
  private coopChatHistoryListEl: HTMLElement | null = null;
  private btnCoopChatSaveToggleEl: HTMLButtonElement | null = null;
  private btnCoopChatClearEl: HTMLButtonElement | null = null;
  private coopChatBadgeEl: HTMLElement | null = null;
  private uidFriendReqSentRoomId: string | null = null;
  private coopSocialDockEl: HTMLElement | null = null;
  private coopSocialInlineSlotEl: HTMLElement | null = null;
  private coopBubbleFeedEl: HTMLElement | null = null;
  private coopFriendReqToastEl: HTMLElement | null = null;
  private coopFriendReqTextEl: HTMLElement | null = null;
  private coopChatPopoverEl: HTMLElement | null = null;
  private coopPresetWrapEl: HTMLElement | null = null;
  private coopFreeRowEl: HTMLElement | null = null;
  private coopChatInputEl: HTMLInputElement | null = null;
  private btnCoopChatEl: HTMLButtonElement | null = null;
  private btnCoopFriendEl: HTMLButtonElement | null = null;
  private btnCoopPopoverReqFriendEl: HTMLButtonElement | null = null;
  private readonly handleDeskChatOutsidePointerDown = (e: PointerEvent): void => {
    if (!this.chatOpen) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.closest('#visit-chat-popover') || t.closest('#btn-visit-pill-chat'))) return;
    this.toggleChatPopover(false);
  };
  private readonly handleCoopSocialOutsidePointerDown = (e: PointerEvent): void => {
    if (!this.coopChatOpen) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.closest('#visit-coop-social-dock') || t.closest('#visit-coop-social-inline'))) return;
    this.toggleCoopChatPopover(false);
  };
  private toysOpen = false;
  private noteOpen = false;
  private poseOpen = false;
  private propOpen = false;
  private pianoInvitePopoverOpen = false;
  private hostStageHovered = false;
  private guestStageHovered = false;
  private guestNearMain = true;
  private hoverPillHovered = false;
  private lastMainPriorityOnTop: boolean | null = null;
  private lastSyncedMainHasInviteCard = false;
  private pianoInvitePopoverEl!: HTMLElement;
  private pianoPickerSearchEl!: HTMLInputElement;
  private pianoPickerListEl!: HTMLElement;
  private pianoPickerSendBtnEl!: HTMLButtonElement;
  private pianoPickerCustomCountEl: HTMLElement | null = null;
  private pianoPickerFilter: PianoPickerFilter = 'all';
  private readonly backendCustomPianoPieces = new Map<string, ImportedPianoPiece>();
  private readonly backendScoreSignatures = new Map<string, string>();
  private backendPianoScoresOrdered: ImportedPianoPiece[] = [];
  private backendPianoScoresSeq = 0;
  private lastInvitedCustomPiece: ImportedPianoPiece | null = null;
  private pianoPickerSelection: PianoInvitePickerChoice = {
    pieceKey: 'canon-d',
    pieceTitle: BUILTIN_PIECE_META['canon-d'].title,
    lanes: 4,
    difficulty: 'easy',
    section: 'highlight',
  };
  private lastOutgoingPianoInviteTitle = '';
  private selectedNoteGift = '🐟';
  private treatFlavorIdx = 0;
  private dragState: { startX: number; moved: boolean } | null = null;
  private lastHoverPt: { x: number; y: number } | null = null;
  private lastPetMoveSentAt = 0;
  private last2dPetMoveFxAt = 0;
  private lastCursorSentAt = 0;
  private lastCursorSentNorm: { x: number; y: number; act: string } | null = null;
  private peerCursorHideTimer: number | null = null;
  private peerCursorFadeTimer: number | null = null;
  private guestTailPokeTimes: number[] = [];
  private readonly activeSharedGuestKeys = new Map<number, number>();
  private matching = false;
  private matchVibe: VisitMatchVibe = 'any';
  private matchQueueSize = 0;
  private matchLobbyStats: VisitMatchLobbyStats | null = null;

  constructor(private readonly host: DesktopVisitHostApi) {
    this.myBreed = host.getHostBreed() || 'black';
    this.myNick = getSavedVisitNick(this.getHostNameTagFallback());
    saveVisitBreed(this.myBreed);

    this.layerEl = document.getElementById('visit-guest-layer') as HTMLElement;
    this.guestCanvasEl = document.getElementById('visit-guest-canvas') as HTMLCanvasElement;
    this.peekSeamEl = document.getElementById('visit-peek-seam') as HTMLElement;
    this.hitBoxEl = document.getElementById('visit-guest-hit-box') as HTMLElement;
    this.knockCardEl = document.getElementById('visit-knock-card') as HTMLElement;
    this.knockTitleEl = document.getElementById('visit-knock-title') as HTMLElement;
    this.btnAcceptEl = document.getElementById('btn-visit-desk-accept') as HTMLButtonElement;
    this.btnDeclineEl = document.getElementById('btn-visit-desk-decline') as HTMLButtonElement;
    let outBar = document.getElementById('visit-outgoing-invite-bar') as HTMLElement | null;
    if (!outBar) {
      outBar = document.createElement('div');
      outBar.id = 'visit-outgoing-invite-bar';
      outBar.className = 'visit-outgoing-invite-bar hidden';
      outBar.setAttribute('role', 'status');
      outBar.setAttribute('aria-live', 'polite');
      outBar.setAttribute('aria-label', '正在邀请好友');
      outBar.innerHTML =
        '<span class="voib-dot" aria-hidden="true"></span>' +
        '<span class="voib-text" id="visit-outgoing-invite-text"></span>' +
        '<button id="visit-btn-cancel-outgoing-invite" class="voib-cancel" type="button">取消</button>';
      this.layerEl.appendChild(outBar);
    }
    this.outgoingInviteBarEl = outBar;
    this.outgoingInviteTextEl = outBar.querySelector('#visit-outgoing-invite-text') as HTMLElement;
    this.btnCancelOutgoingInviteEl = outBar.querySelector('#visit-btn-cancel-outgoing-invite') as HTMLButtonElement;
    this.guestBubbleEl = document.getElementById('visit-guest-bubble') as HTMLElement;
    this.hostBubbleEl = document.getElementById('visit-host-bubble') as HTMLElement;
    this.peerCursorEl = document.getElementById('visit-peer-cursor') as HTMLElement;
    this.peerCursorIconEl = document.getElementById('visit-peer-cursor-icon') as HTMLElement;
    this.peerCursorTagEl = document.getElementById('visit-peer-cursor-tag') as HTMLElement;
    // Show ONLY the clean paw/hand cursor icon without peer nickname/ID text!
    this.peerCursorTagEl.textContent = '';
    this.peerCursorTagEl.style.display = 'none';
    this.hoverPillEl = document.getElementById('visit-hover-pill') as HTMLElement;
    this.posePopoverEl = document.getElementById('visit-pose-popover') as HTMLElement;
    this.propPopoverEl = document.getElementById('visit-prop-popover') as HTMLElement;
    this.chatPopoverEl = document.getElementById('visit-chat-popover') as HTMLElement;
    this.chatHistoryMetaEl = document.getElementById('visit-chat-history-meta');
    this.chatHistoryListEl = document.getElementById('visit-chat-history-list');
    this.btnChatSaveToggleEl = document.getElementById('btn-visit-chat-save-toggle') as HTMLButtonElement | null;
    this.btnChatClearEl = document.getElementById('btn-visit-chat-clear') as HTMLButtonElement | null;
    this.btnChatCloseEl = document.getElementById('btn-visit-chat-close') as HTMLButtonElement | null;
    this.chatPillBadgeEl = document.getElementById('visit-pill-chat-badge');
    this.chatPresetWrapEl = document.getElementById('visit-chat-preset-wrap') as HTMLElement;
    this.chatFreeRowEl = document.getElementById('visit-chat-free-row') as HTMLElement;
    this.btnChatReqFriendEl = document.getElementById('btn-visit-chat-req-friend') as HTMLButtonElement;
    this.chatInputEl = document.getElementById('visit-desk-chat-input') as HTMLInputElement;
    this.toyPopoverEl = document.getElementById('visit-toy-popover') as HTMLElement;
    this.notePopoverEl = document.getElementById('visit-note-popover') as HTMLElement;
    this.noteInputEl = document.getElementById('visit-note-input') as HTMLInputElement;
    this.focusPillEl = document.getElementById('visit-focus-pill') as HTMLElement;
    this.focusTextEl = document.getElementById('visit-focus-text') as HTMLElement;
    this.yarnBallEl = document.getElementById('visit-yarn-ball') as HTMLElement;
    this.shutterFlashEl = document.getElementById('visit-shutter-flash') as HTMLElement;
    this.polaroidToastEl = document.getElementById('visit-polaroid-toast') as HTMLElement;
    this.polaroidImgEl = document.getElementById('visit-polaroid-img') as HTMLImageElement;
    this.polaroidTipEl = document.getElementById('visit-polaroid-tip') as HTMLElement;
    this.stickyNoteEl = document.getElementById('visit-sticky-note') as HTMLElement;
    this.stickyFromEl = document.getElementById('visit-sticky-from') as HTMLElement;
    this.stickyTextEl = document.getElementById('visit-sticky-text') as HTMLElement;
    this.btnPoseEl = document.getElementById('btn-visit-pill-pose') as HTMLButtonElement;
    this.btnPropEl = document.getElementById('btn-visit-pill-prop') as HTMLButtonElement;
    this.btnPoseCoTypeEl = document.getElementById('btn-visit-pose-cotype') as HTMLButtonElement;
    this.btnPoseStackEl = document.getElementById('btn-visit-pose-stack') as HTMLButtonElement;
    this.btnPoseBesideEl = document.getElementById('btn-visit-pose-beside') as HTMLButtonElement;
    this.btnPoseFreeEl = document.getElementById('btn-visit-pose-free') as HTMLButtonElement;
    this.coopSocialDockEl = document.getElementById('visit-coop-social-dock');
    this.coopSocialInlineSlotEl = document.getElementById('visit-coop-social-inline');
    this.coopBubbleFeedEl = document.getElementById('visit-coop-bubble-feed');
    this.coopFriendReqToastEl = document.getElementById('visit-coop-friend-req-toast');
    this.coopFriendReqTextEl = document.getElementById('visit-coop-friend-req-text');
    this.coopChatPopoverEl = document.getElementById('visit-coop-chat-popover');
    this.coopChatHistoryMetaEl = document.getElementById('visit-coop-chat-history-meta');
    this.coopChatHistoryListEl = document.getElementById('visit-coop-chat-history-list');
    this.btnCoopChatSaveToggleEl = document.getElementById('btn-visit-coop-chat-save-toggle') as HTMLButtonElement | null;
    this.btnCoopChatClearEl = document.getElementById('btn-visit-coop-chat-clear') as HTMLButtonElement | null;
    this.coopChatBadgeEl = document.getElementById('visit-coop-chat-badge');
    this.coopPresetWrapEl = document.getElementById('visit-coop-preset-wrap');
    this.coopFreeRowEl = document.getElementById('visit-coop-free-row');
    this.coopChatInputEl = document.getElementById('visit-coop-chat-input') as HTMLInputElement | null;
    this.btnCoopChatEl = document.getElementById('btn-visit-coop-chat') as HTMLButtonElement | null;
    this.btnCoopFriendEl = document.getElementById('btn-visit-coop-friend') as HTMLButtonElement | null;
    this.btnCoopPopoverReqFriendEl = document.getElementById('btn-coop-popover-req-friend') as HTMLButtonElement | null;

    this.yarnBall = new VisitYarnBallController(this.yarnBallEl, () => {
      const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      this.yarnBall.bat(dir);
      if (this.room && !this.demoMode) {
        this.client.sendRelay({ t: 'v_yarn', dir, bat: true });
      }
    });

    this.client = new KuroVisitClient({
      routePool: getActiveVisitRoutePool(this.routeConfig),
      uid: this.myUid,
      token: this.myToken,
      nick: this.myNick,
      breed: this.myBreed,
      doorPolicy: this.doorPolicy,
      friendUids: this.savedFriends.map((f) => f.uid),
      callbacks: {
        onRouteChange: () => {
          this.broadcastState();
        },
        onUidAssigned: (uid, reassigned, scope) => {
          if (scope !== this.identityScope) return;
          this.myUid = saveVisitUid(uid, scope);
          if (this.host.isTauri && scope === OFFICIAL_IDENTITY_SCOPE && isCanonicalOwnUid(this.myUid)) {
            void invoke('sync_client_uid', { uid: this.myUid }).catch(() => {});
          }
          if (reassigned) {
            this.lastNotice = `✨ 已自动分配专属串门 UID：${this.myUid}`;
            this.lastNoticeKind = 'info';
          }
          this.broadcastState();
        },
        onTokenAssigned: (token, scope) => {
          const saved = saveVisitToken(token, scope);
          if (scope === this.identityScope) {
            this.myToken = saved;
          }
        },
        onStatusChange: (status, info) => {
          this.status = status;
          this.rttMs = info.rttMs;
          this.onlineCount = info.onlineCount;
          if (status === 'online') {
            this.refreshSavedFriendsStatus();
            if (this.visitMenuOpen) {
              this.client.requestMatchStats();
            }
          } else if ((status === 'offline' || status === 'reconnecting') && !this.demoMode) {
            // Clear stale cached friend online dots immediately when disconnected/offline
            this.savedFriends = this.savedFriends.map((f) => (f.online ? { ...f, online: false } : f));
            if (this.outgoingInvite) {
              this.clearOutgoingInvite(false);
            }
            if (this.outgoingKnock) {
              this.clearOutgoingKnock();
            }
          }
          this.broadcastState();
        },
        onFriendsStatus: (statusMap) => {
          let changed = false;
          this.savedFriends = this.savedFriends.map((f) => {
            const st = statusMap[f.uid];
            if (!st) return f;
            const nextOnline = Boolean(st.online);
            const nextNick = st.nick || f.lastNick;
            if (f.online !== nextOnline || f.lastNick !== nextNick) {
              changed = true;
              return { ...f, online: nextOnline, lastNick: nextNick };
            }
            return f;
          });
          if (changed) {
            this.broadcastState();
          }
        },
        onIncomingKnock: (knock) => {
          if (this.demoMode) {
            this.exitVisit(false);
          }
          this.enterPeekingKnock(knock, false);
        },
        onKnockSent: (targetUid, targetNick) => {
          const cleanUid = targetUid.trim().toUpperCase() || targetUid;
          if (
            !this.outgoingKnock &&
            this.lastCancelledKnock &&
            this.lastCancelledKnock.uid === cleanUid &&
            Date.now() - this.lastCancelledKnock.at < 2500
          ) {
            return;
          }
          const resolvedNick = this.resolveOutgoingKnockLabel({
            targetUid: cleanUid,
            targetNick,
            sentAt: this.outgoingKnock?.sentAt ?? Date.now(),
          });
          this.outgoingKnock = {
            targetUid: cleanUid,
            targetNick: resolvedNick,
            sentAt: this.outgoingKnock?.sentAt ?? Date.now(),
          };
          this.lastNotice = `咚咚咚！已敲响 ${resolvedNick} (${cleanUid}) 的门，等待对方开门…`;
          this.lastNoticeKind = 'waiting';
          this.showOutgoingKnockBar();
          this.armOutgoingKnockTimeout(cleanUid, resolvedNick);
          this.broadcastState();
        },
        onKnockDeclined: (_targetUid, targetNick) => {
          this.clearOutgoingKnock();
          this.lastNotice = `😅 ${targetNick} 点了「下次再约」，稍后再串门吧`;
          this.lastNoticeKind = 'warn';
          catAudio.playAgentNotice('waiting');
          this.showHostBubble(`😅 ${targetNick} 暂时在忙，下次再约`, 4400);
          this.syncConnectionLifecycle();
          this.broadcastState();
        },
        onKnockCancelled: (fromUid, fromNick) => {
          if (!this.pendingKnock) return;
          const cleanFromUid = fromUid.trim().toUpperCase();
          const pendingUid = this.pendingKnock.fromUid.trim().toUpperCase();
          if (cleanFromUid && pendingUid && cleanFromUid !== pendingUid) return;
          const who = fromNick.trim() || this.pendingKnock.fromNick || '好友';
          this.stopKnockHopLoop();
          this.pendingKnock = null;
          this.pendingKnockAppearance = null;
          document.body.classList.remove('visit-knock-priority');
          if (!this.room) {
            this.exitVisit(false);
          } else {
            this.cancelPendingGuestPeekBuild();
            this.knockCardEl.classList.add('hidden');
            if (this.phase === 'peeking') {
              this.phase = 'visiting';
              this.layerEl.dataset.phase = 'visiting';
              this.peekSeamEl.classList.add('hidden');
              if (this.isIndependentGuestWindowAllowed()) {
                this.parkGuestEngineIdle();
              } else {
                this.guestCanvasEl.style.transition = '';
                this.guestCanvasEl.style.opacity = '';
                if (this.guestEngine3d) {
                  this.guestEngine3d.setPeekEdge('none');
                  setCatDeskRenderMode(this.guestEngine3d, this.guestAside ? 'hidden' : 'occluder');
                  this.applyGuestSkin(this.room.peer.breed, this.room.peer.nick);
                }
              }
            }
            this.host.requestLayoutRefresh();
            this.onStageLayoutUpdated();
            this.syncMainPriorityOnTop();
          }
          this.lastNotice = `🚪 ${who} 取消了敲门`;
          this.lastNoticeKind = 'info';
          this.showHostBubble(`🚪 ${who} 取消了敲门`, 3000);
          this.broadcastState();
        },
        onMatchWaiting: (vibe, queueSize) => {
          this.matching = true;
          this.matchVibe = vibe;
          this.matchQueueSize = queueSize;
          const meta = getVisitMatchVibeMeta(vibe);
          this.lastNotice = `🎲 正在匿名匹配（${meta.emoji} ${meta.label} · 优先同选直开）…`;
          this.lastNoticeKind = 'waiting';
          this.broadcastState();
        },
        onMatchStats: (stats) => {
          this.matchLobbyStats = stats;
          if (stats.online > 0) this.onlineCount = stats.online;
          this.broadcastState();
        },
        onMatchCancelled: (reason) => {
          this.matching = false;
          this.matchQueueSize = 0;
          if (reason === 'timeout') {
            this.lastNotice = '⏰ 匹配超时啦，稍后再来开盲盒吧~';
            this.lastNoticeKind = 'warn';
          } else {
            this.lastNotice = '已取消随机匹配';
            this.lastNoticeKind = 'info';
          }
          this.syncConnectionLifecycle();
          this.broadcastState();
        },
        onFriendReqSent: () => {
          if (this.room) {
            this.room = { ...this.room, friendState: 'sent', friendReqUsed: true };
            this.lastNotice = '⭐ 已向对方发送好友申请（本局限 1 次），等待同意…';
            this.lastNoticeKind = 'waiting';
            this.showHostBubble('⭐ 好友申请中...', 3000);
            this.syncIndependentGuestWindow();
            this.broadcastState();
          }
        },
        onFriendReqReceived: (fromNick) => {
          if (this.room) {
            this.room = {
              ...this.room,
              friendState: 'received',
              incomingFriendReqNick: fromNick,
            };
            this.lastNotice = `⭐ ${fromNick} 想和你互加好友！同意后交换 UID 并解锁自由聊天`;
            this.lastNoticeKind = 'ok';
            this.showGuestBubble(`⭐ ${fromNick} 想和你互加好友，点同意解锁自由聊~`, 5200);
            this.syncIndependentGuestWindow();
            this.broadcastState();
          }
        },
        onFriendReqDeclined: () => {
          if (this.room) {
            this.room = { ...this.room, friendState: 'declined', friendReqUsed: true };
            this.lastNotice = '对方暂未互加，继续愉快陪坐吧（本局已用完申请机会）';
            this.lastNoticeKind = 'info';
            this.syncIndependentGuestWindow();
            this.broadcastState();
          }
        },
        onFriendReqClosed: () => {
          if (this.room && this.room.friendState === 'received') {
            this.room = {
              ...this.room,
              friendState: this.room.friendReqUsed ? 'declined' : 'none',
              incomingFriendReqNick: undefined,
            };
            this.syncIndependentGuestWindow();
            this.broadcastState();
          }
        },
        onFriendExchanged: ({ peerUid, peerNick, peerBreed, freeChatUnlocked }) => {
          if (this.room) {
            this.room = {
              ...this.room,
              anonymous: false,
              freeChatUnlocked,
              friendState: 'friends',
              friendReqUsed: true,
              incomingFriendReqNick: undefined,
              peer: {
                uid: peerUid || this.room.peer.uid,
                nick: peerNick,
                breed: peerBreed,
              },
            };
            if (peerUid && UID_PATTERN.test(peerUid)) {
              this.savedFriends = upsertSavedFriend(peerUid, peerNick, peerNick, peerBreed, this.identityScope);
              this.recentFriends = rememberRecentFriend(peerUid, peerNick, this.identityScope);
              this.client.updateDoorPolicy(
                this.doorPolicy,
                this.savedFriends.map((f) => f.uid),
              );
              this.promoteSessionChatHistoryToFriend(peerUid);
            }
            this.lastNotice = `🎉 已和 ${peerNick} (${peerUid}) 互加好友！自由打字聊天已解锁 ✨`;
            this.host.onVisitRoomChanged(this.room, this.demoMode, this.peerAppearance);
            this.lastNoticeKind = 'ok';
            this.showHostBubble('⭐ 互加好友成功！自由聊天已解锁 ✨', 3800);
            this.showGuestBubble('🎉 以后可以直接用 UID 敲门啦！', 3800);
            this.emitGuestWindowFx({ kind: 'hearts', count: 6 });
            this.syncIndependentGuestWindow();
            this.broadcastState();
          }
        },
        onUidFriendPending: (requests) => {
          this.incomingFriendRequests = requests;
          if (requests.length > 0) {
            this.showIncomingFriendRequestCard(requests[0]);
          } else {
            this.syncFriendRequestCardFromQueue();
          }
          this.broadcastState();
        },
        onUidFriendIncoming: (req) => {
          this.incomingFriendRequests = [
            req,
            ...this.incomingFriendRequests.filter((r) => r.fromUid !== req.fromUid && r.reqId !== req.reqId),
          ];
          const notePart = req.note ? `「${req.note}」` : '';
          this.lastNotice = `📩 ${req.fromNick} (${req.fromUid}) 请求加你为好友${notePart}`;
          this.lastNoticeKind = 'warn';
          this.showIncomingFriendRequestCard(req);
          this.broadcastState();
        },
        onUidFriendSent: ({ targetUid, targetOnline, targetNick }) => {
          const label = targetNick ? `${targetNick} (${targetUid})` : targetUid;
          this.lastNotice = targetOnline
            ? `📨 已向 ${label} 发送好友申请，等待对方同意…`
            : `📨 已向 ${targetUid} 发送好友申请，对方上线后将自动收到验证提醒`;
          this.lastNoticeKind = 'ok';
          this.broadcastState();
        },
        onUidFriendAccepted: ({ peerUid, peerNick, peerBreed }) => {
          this.incomingFriendRequests = this.incomingFriendRequests.filter((r) => r.fromUid !== peerUid);
          if (peerUid && UID_PATTERN.test(peerUid)) {
            this.savedFriends = upsertSavedFriend(peerUid, peerNick, peerNick, peerBreed, this.identityScope);
            this.recentFriends = rememberRecentFriend(peerUid, peerNick, this.identityScope);
            this.client.updateDoorPolicy(
              this.doorPolicy,
              this.savedFriends.map((f) => f.uid),
            );
            this.refreshSavedFriendsStatus();
          }
          catAudio.playAgentNotice('done');
          this.lastNotice = `🎉 已和「${peerNick}」(${peerUid}) 成为好友，现在可以直接敲门啦！`;
          this.lastNoticeKind = 'ok';
          this.showHostBubble(`🎉 已和「${peerNick}」成为好友啦！`, 4200);
          this.syncFriendRequestCardFromQueue();
          this.broadcastState();
        },
        onUidFriendDeclined: ({ targetUid, targetNick }) => {
          this.lastNotice = `${targetNick || targetUid} 暂未通过你的好友申请`;
          this.lastNoticeKind = 'warn';
          this.broadcastState();
        },
        onUidFriendReqRemoved: ({ reqId, fromUid }) => {
          this.incomingFriendRequests = this.incomingFriendRequests.filter(
            (r) => (reqId ? r.reqId !== reqId : true) && (fromUid ? r.fromUid !== fromUid : true),
          );
          this.syncFriendRequestCardFromQueue();
          this.broadcastState();
        },
        onUidFriendRemoved: (peerUid) => {
          const hadFriend = this.savedFriends.some((f) => f.uid === peerUid);
          if (hadFriend) {
            this.savedFriends = removeSavedFriend(peerUid, this.identityScope);
            this.client.updateDoorPolicy(
              this.doorPolicy,
              this.savedFriends.map((f) => f.uid),
            );
          }
          const hadPending = this.incomingFriendRequests.some((r) => r.fromUid === peerUid);
          if (hadPending) {
            this.incomingFriendRequests = this.incomingFriendRequests.filter((r) => r.fromUid !== peerUid);
            this.syncFriendRequestCardFromQueue();
          }
          if (this.room && !this.demoMode && this.room.peer.uid === peerUid) {
            this.room = { ...this.room, friendState: 'none', friendReqUsed: false };
            this.syncIndependentGuestWindow();
          }
          if (hadFriend || hadPending) {
            this.broadcastState();
          }
        },
        onRoomJoined: (room, peerAppearance) => {
          this.matching = false;
          this.matchQueueSize = 0;
          this.clearOutgoingKnock();
          const switchedPeer = Boolean(this.room && this.room.peer.uid !== room.peer.uid);
          const acceptedKnockApp =
            this.pendingKnock &&
            this.pendingKnock.fromUid.trim().toUpperCase() === room.peer.uid.trim().toUpperCase()
              ? this.pendingKnockAppearance
              : null;
          if (switchedPeer) {
            this.clearPeerCustomPartsState();
            this.peerAppearance = null;
          }
          const incomingApp = sanitizeIncomingAppearance(peerAppearance) ?? acceptedKnockApp;
          if (incomingApp) {
            const nextSkinId = incomingApp.skin?.id ?? '';
            if (this.peerCustomPartsSkinId && nextSkinId !== this.peerCustomPartsSkinId) {
              this.peerCustomParts3D = null;
              this.peerCustomPartsSkinId = '';
              this.skinPartsAssembler.clear();
            }
            this.peerAppearance = incomingApp;
          }
          this.pendingKnockAppearance = null;
          if (room.matched && room.anonymous) {
            this.lastNotice = `🎲 匿名匹配成功！已和 ${room.peer.nick} 同桌（互加好友后解锁自由聊）`;
          } else if (room.matched) {
            this.lastNotice = `✨ 缘分盲盒！匹配到了你的好友 ${room.peer.nick}`;
          } else {
            this.lastNotice = `🎉 已进门！正在和 ${room.peer.nick} 一起串门`;
          }
          this.lastNoticeKind = 'ok';
          this.demoMode = false;
          this.stopDemoTimers();
          this.enterVisitingRoom(room, false);
          this.handleMatchedVibeAutoLaunch(room);
        },
        onPeerProfile: (peer) => {
          if (this.room && !this.demoMode) {
            this.room = { ...this.room, peer };
            if (!this.room.anonymous && UID_PATTERN.test(peer.uid)) {
              this.recentFriends = rememberRecentFriend(peer.uid, peer.nick, this.identityScope);
            }
            if (this.outgoingInvite) {
              this.outgoingInvite = { ...this.outgoingInvite, peerNick: this.getPeerDisplayName() };
              this.renderOutgoingInviteBar();
            }
            this.applyGuestSkin(peer.breed, peer.nick);
            this.host.onVisitRoomChanged(this.room, false, this.peerAppearance);
            this.broadcastState();
          }
        },
        onProfileModerated: ({ nick }) => {
          const clean = saveVisitNick(nick, '小喵喵');
          this.myNick = clean;
          this.lastNotice = `🐾 昵称含敏感词，已自动转为「${clean}」`;
          this.lastNoticeKind = 'warn';
          this.broadcastState();
        },
        onPeerLeft: (_uid, nick) => {
          if (!this.demoMode) {
            this.showHostBubble(`👋 ${nick} 回家啦`, 2600);
            this.exitVisit(false);
          }
        },
        onError: (code, msg) => {
          if (code.startsWith('PLUGIN_') || code === 'DEV_PLUGIN_FRIENDS_ONLY') {
            this.host.onPluginRelayError?.(code, msg);
            if (this.outgoingInvite?.kind === 'plugin') {
              this.clearOutgoingInvite(false);
            }
            this.outgoingPluginInvite = null;
          }
          this.clearOutgoingKnock();
          if (code === 'MATCH_TOO_FAST') {
            this.matching = false;
            this.matchQueueSize = 0;
          }
          if (
            (code === 'KNOCK_CANCELLED' || code === 'OFFLINE') &&
            this.pendingKnock
          ) {
            this.stopKnockHopLoop();
            this.pendingKnock = null;
            this.pendingKnockAppearance = null;
            document.body.classList.remove('visit-knock-priority');
            if (!this.room) {
              this.exitVisit(false);
            } else {
              this.knockCardEl.classList.add('hidden');
              this.host.requestLayoutRefresh();
              this.onStageLayoutUpdated();
              this.syncMainPriorityOnTop();
            }
          }
          this.lastNotice = msg;
          this.lastNoticeKind = code === 'KNOCK_CANCELLED' ? 'info' : 'error';
          if (code !== 'KNOCK_CANCELLED') {
            this.showHostBubble(`⚠️ ${msg}`, 3600);
          }
          this.broadcastState();
        },
        onRelayMessage: (msg) => this.handleRelayMessage(msg),
      },
    });

    this.initPianoInvitePopover();
    this.bindDomEvents();
    this.bindMenuBridge();
    this.bindGuestWindowBridge();
    if (this.isIndependentGuestWindowAllowed()) {
      // Ensure no orphaned visit-guest window lingers across WebView / HMR reloads
      void invoke('close_visit_guest_window').catch(() => {});
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.layerResizeObserver = new ResizeObserver(() => {
        this.onStageResized();
      });
      this.layerResizeObserver.observe(this.layerEl);
    }
    window.addEventListener('resize', this.handleWindowResize);
    this.renderStickyNoteUI();
    if (this.stickyNote) {
      requestAnimationFrame(() => {
        if (this.stickyNote) {
          this.host.requestLayoutRefresh();
          this.onStageLayoutUpdated();
        }
      });
    }
    if (this.shouldMaintainConnection()) {
      this.client.connect();
    }
    this.friendsCheckTimer = window.setInterval(() => {
      if (document.hidden || this.status !== 'online' || this.savedFriends.length === 0) return;
      this.refreshSavedFriendsStatus();
    }, FRIENDS_POLL_INTERVAL_MS);
    this.initChatHistorySync();
  }

  private shouldMaintainConnection(): boolean {
    if (
      this.room !== null ||
      this.matching ||
      this.outgoingKnock !== null ||
      this.pendingKnock !== null
    ) {
      return true;
    }
    if (this.doorPolicy === 'dnd') {
      return false;
    }
    return this.savedFriends.length > 0 || this.visitOptedIn || this.visitMenuOpen;
  }

  private ensureConnectedForInteraction(): void {
    if (!this.visitOptedIn) {
      this.visitOptedIn = true;
      markVisitOptedIn();
    }
    if (!this.client.isConnectedOrConnecting()) {
      this.client.connect();
    }
  }

  private syncConnectionLifecycle(): void {
    if (this.shouldMaintainConnection()) {
      if (!this.client.isConnectedOrConnecting() && this.status === 'offline') {
        this.client.connect();
      }
    } else if (this.status !== 'offline' || this.client.isConnectedOrConnecting()) {
      this.client.disconnect();
    }
  }

  private sendThrottledCursorRelay(
    nx: number,
    ny: number,
    act: string,
    sp: 'cat' | 'canvas',
  ): void {
    if (this.demoMode || !this.room) return;
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
    const now = performance.now();
    if (now - this.lastCursorSentAt < RELAY_CURSOR_MIN_INTERVAL_MS) return;
    const prev = this.lastCursorSentNorm;
    if (prev && Math.hypot(nx - prev.x, ny - prev.y) < 0.012 && prev.act === act) return;
    this.lastCursorSentAt = now;
    this.lastCursorSentNorm = { x: nx, y: ny, act };
    this.client.sendRelay({
      t: 'v_cursor',
      x: Number(nx.toFixed(3)),
      y: Number(ny.toFixed(3)),
      act,
      sp,
    });
  }

  private sendCursorOffRelay(): void {
    this.lastCursorSentNorm = null;
    this.lastCursorSentAt = 0;
    if (this.room && !this.demoMode) {
      this.client.sendRelay({ t: 'v_cursor', off: 1 });
    }
  }

  private sendThrottledPetMoveRelay(
    zone: 'head' | 'chin',
    petX: number,
    minIntervalMs = RELAY_PET_MOVE_MIN_INTERVAL_MS,
  ): void {
    if (this.demoMode || !this.room) return;
    const now = performance.now();
    const interval = Math.max(RELAY_PET_MOVE_MIN_INTERVAL_MS, minIntervalMs);
    if (now - this.lastPetMoveSentAt < interval) return;
    this.lastPetMoveSentAt = now;
    const cleanPetX = Number.isFinite(petX) ? Number(petX.toFixed(2)) : 0;
    this.client.sendRelay({ t: 'v_pet_move', zone, petX: cleanPetX });
  }

  private refreshSavedFriendsStatus(): void {
    if (this.status !== 'online' || this.savedFriends.length === 0) return;
    this.client.checkFriends(this.savedFriends.map((f) => f.uid));
  }

  private getPeerDisplayName(uid?: string, nick?: string): string {
    const u = uid ?? this.room?.peer.uid ?? '';
    const n = nick ?? this.room?.peer.nick ?? '好友';
    return resolveFriendDisplayName(u, n, this.savedFriends);
  }

  private isExclusiveOverlayActive(): boolean {
    return this.host.isPianoActive() || Boolean(this.host.getActiveCoopGame?.());
  }

  private isIndependentGuestWindowAllowed(): boolean {
    return this.host.allowIndependentGuestWindow ?? this.host.isTauri;
  }

  private usesIndependentGuestWindow(): boolean {
    return this.isIndependentGuestWindowAllowed() && this.phase === 'visiting' && !this.isExclusiveOverlayActive();
  }

  private clearPeerCustomPartsState(): void {
    this.peerCustomParts3D = null;
    this.peerCustomPartsSkinId = '';
    this.skinPartsAssembler.clear();
    this.lastSkinPartsReqSentAt.clear();
    this.lastSkinPartsUploadAt.clear();
  }

  private getMatchedPeerCustomParts3D(): CustomCatParts2D | null {
    if (!this.peerCustomParts3D) return null;
    const currentSkinId = this.peerAppearance?.skin?.id ?? '';
    if (
      !this.peerCustomPartsSkinId ||
      !currentSkinId ||
      this.peerCustomPartsSkinId === currentSkinId ||
      this.peerCustomPartsSkinId === 'custom'
    ) {
      return this.peerCustomParts3D;
    }
    return null;
  }

  private requestPeerSkinParts(skinId: string, shortCode?: string): void {
    if (this.demoMode || !this.room) return;
    const cleanSkinId = (skinId || this.peerAppearance?.skin?.id || 'custom').trim().slice(0, 96);
    if (!cleanSkinId) return;
    const now = Date.now();
    const lastSent = this.lastSkinPartsReqSentAt.get(cleanSkinId) ?? 0;
    if (now - lastSent < 4000) return;
    this.lastSkinPartsReqSentAt.set(cleanSkinId, now);
    const cleanShortCode = shortCode ? sanitizeShortCode(shortCode) : undefined;
    this.client.sendRelay({
      t: 'v_skin_parts_req',
      skinId: cleanSkinId,
      ...(cleanShortCode ? { shortCode: cleanShortCode } : {}),
    });
  }

  public isMultiplayerSessionActive(): boolean {
    return Boolean(this.room && (this.phase === 'visiting' || this.phase === 'peeking'));
  }

  public isVisitKnittingSuppressed(): boolean {
    return this.phase === 'visiting' || this.phase === 'peeking' || Boolean(this.room);
  }

  private syncHostKnittingSuppression(): void {
    this.host.getHostEngine3D()?.setKnittingSuppressed(this.isVisitKnittingSuppressed());
  }

  public notifySoloBlockedInVisit(gameLabel?: string): void {
    const cleanLabel = gameLabel?.trim();
    const msg = `🐾 联机中不可开单人${cleanLabel ? `「${cleanLabel}」` : '玩法'}，点「✨ 互动」双人同玩~`;
    this.showHostBubble(msg, 3800);
    if (this.phase === 'visiting' && !this.isExclusiveOverlayActive()) {
      this.hoverPillEl.classList.remove('hidden');
      this.syncHostHoverPillUI();
      this.wakeHoverPill(false);
    }
  }

  public dispose(): void {
    this.exitVisit(false);
    this.clearPeerSkillPoseWatchdog();
    if (this.guestSkinReadyTimer !== null) {
      window.clearTimeout(this.guestSkinReadyTimer);
      this.guestSkinReadyTimer = null;
    }
    this.disposeGuestEngine();
    this.clearPeerCustomPartsState();
    this.scoreAssembler.clear();
    if (this.friendsCheckTimer !== null) {
      window.clearInterval(this.friendsCheckTimer);
      this.friendsCheckTimer = null;
    }
    if (this.hitRectSyncRaf) {
      cancelAnimationFrame(this.hitRectSyncRaf);
      this.hitRectSyncRaf = 0;
    }
    if (this.layerResizeObserver) {
      this.layerResizeObserver.disconnect();
      this.layerResizeObserver = null;
    }
    window.removeEventListener('resize', this.handleWindowResize);
    window.removeEventListener('pointerdown', this.handleDeskChatOutsidePointerDown, true);
    window.removeEventListener('pointerdown', this.handleCoopSocialOutsidePointerDown, true);
    if (this.chatClearConfirmTimer !== null) {
      window.clearTimeout(this.chatClearConfirmTimer);
      this.chatClearConfirmTimer = null;
    }
    if (this.chatHistoryUnlisten) {
      this.chatHistoryUnlisten();
      this.chatHistoryUnlisten = null;
    }
    if (this.bridgeChannel) {
      this.bridgeChannel.close();
      this.bridgeChannel = null;
    }
    this.client.disconnect();
  }

  public getMyNick(): string {
    return this.myNick;
  }

  public getPeerDisplayNamePublic(): string {
    return this.getPeerDisplayName();
  }

  public sendCoopRelay(payload: Record<string, unknown>): void {
    if (!this.room || this.demoMode) return;
    this.client.sendRelay(payload);
  }

  private clearCoopRemoteExitFailsafeTimer(): void {
    if (this.coopRemoteExitFailsafeTimer !== null) {
      window.clearTimeout(this.coopRemoteExitFailsafeTimer);
      this.coopRemoteExitFailsafeTimer = null;
    }
  }

  public onCoopDesktopStateChanged(activeGame: VisitCoopGameId | null): void {
    this.clearCoopRemoteExitFailsafeTimer();
    if (activeGame) {
      this.clearOutgoingInvite(false);
      this.releaseSharedDeskGuestInputs();
      this.hidePeerCursorOnHost();
      this.sendCursorLeaveGuest();
      this.syncIndependentGuestWindow(true);
    } else {
      this.syncIndependentGuestWindow(false);
    }
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  private invalidateStackRideAnchor(scheduleFollowUp = false): void {
    this.stackRideLastSent = { active: false, dx: 0, dy: 0, roll: 0, tiltZ: 0 };
    this.stackRideLastEmitMs = 0;
    if (this.stackRideResyncTimer !== null) {
      window.clearTimeout(this.stackRideResyncTimer);
      this.stackRideResyncTimer = null;
    }
    if (scheduleFollowUp) {
      this.stackRideResyncTimer = window.setTimeout(() => {
        this.stackRideResyncTimer = null;
        if (this.guestWindowOpen && this.phase === 'visiting' && this.guestDockMode === 'stack') {
          this.stackRideLastSent = { active: false, dx: 0, dy: 0, roll: 0, tiltZ: 0 };
          this.stackRideLastEmitMs = 0;
        }
      }, 220);
    }
  }

  private sampleHostStackCrown(): { dx: number; dy: number; roll: number; tiltZ: number; peeking: boolean } | null {
    const hostEng = this.host.getHostEngine3D();
    const stageEl = document.getElementById('pet-stage');
    if (hostEng) {
      if (hostEng.getPeekEdge() !== 'none') {
        return { dx: 0, dy: 0, roll: 0, tiltZ: 0, peeking: true };
      }
      const m = computeHostStackCrownMetrics(hostEng, stageEl);
      if (!m) return null;
      return {
        dx: m.absDxFromStageCenter,
        dy: m.dy,
        roll: m.roll,
        tiltZ: m.tiltZ,
        peeking: m.peeking,
      };
    }
    // 2D mode host fallback: estimate horizontal cat center offset from #pet-canvas aspect ratio
    const canvas2d = document.getElementById('pet-canvas') as HTMLCanvasElement | null;
    const rect2d = canvas2d?.getBoundingClientRect();
    if (!rect2d || rect2d.width < 10 || rect2d.height < 10) return null;
    const aspect = rect2d.width / rect2d.height;
    const fracOffset = aspect < 1.0 ? -0.033 : aspect <= 1.12 ? -0.004 : 0.015;
    return {
      dx: fracOffset * rect2d.width,
      dy: 0,
      roll: 0,
      tiltZ: 0,
      peeking: false,
    };
  }

  private syncStackRideLoop(): void {
    const shouldRide =
      this.isIndependentGuestWindowAllowed() &&
      this.guestWindowOpen &&
      this.phase === 'visiting' &&
      this.guestDockMode === 'stack' &&
      !this.isExclusiveOverlayActive();

    if (!shouldRide) {
      if (this.stackRideRaf) {
        cancelAnimationFrame(this.stackRideRaf);
        this.stackRideRaf = 0;
      }
      if (this.stackRideResyncTimer !== null) {
        window.clearTimeout(this.stackRideResyncTimer);
        this.stackRideResyncTimer = null;
      }
      if (this.stackRideLastSent.active) {
        const resetPayload: VisitGuestRidePayload = { active: false, dx: 0, dy: 0, roll: 0, tiltZ: 0 };
        this.stackRideLastSent = resetPayload;
        void emitTo('visit-guest', VISIT_GUEST_EVENT_RIDE, resetPayload).catch(() => {});
      }
      return;
    }

    if (this.stackRideRaf) return;

    const tick = (nowMs: number) => {
      if (
        !this.guestWindowOpen ||
        this.phase !== 'visiting' ||
        this.guestDockMode !== 'stack' ||
        this.isExclusiveOverlayActive()
      ) {
        this.stackRideRaf = 0;
        if (this.stackRideLastSent.active) {
          const resetPayload: VisitGuestRidePayload = { active: false, dx: 0, dy: 0, roll: 0, tiltZ: 0 };
          this.stackRideLastSent = resetPayload;
          void emitTo('visit-guest', VISIT_GUEST_EVENT_RIDE, resetPayload).catch(() => {});
        }
        return;
      }

      if (nowMs - this.stackRideLastEmitMs >= 15) {
        const crown = this.sampleHostStackCrown();
        if (crown) {
          const prev = this.stackRideLastSent;
          if (crown.peeking) {
            if (prev.active) {
              const resetPayload: VisitGuestRidePayload = { active: false, dx: 0, dy: 0, roll: 0, tiltZ: 0 };
              this.stackRideLastSent = resetPayload;
              this.stackRideLastEmitMs = nowMs;
              void emitTo('visit-guest', VISIT_GUEST_EVENT_RIDE, resetPayload).catch(() => {});
            }
          } else {
            const moved =
              !prev.active ||
              Math.abs(crown.dx - prev.dx) > 0.14 ||
              Math.abs(crown.dy - prev.dy) > 0.14 ||
              Math.abs(crown.roll - prev.roll) > 0.0025 ||
              Math.abs(crown.tiltZ - prev.tiltZ) > 0.0025;
            if (moved) {
              const nextPayload: VisitGuestRidePayload = {
                active: true,
                dx: Number(crown.dx.toFixed(2)),
                dy: Number(crown.dy.toFixed(2)),
                roll: Number(crown.roll.toFixed(4)),
                tiltZ: Number(crown.tiltZ.toFixed(4)),
              };
              this.stackRideLastSent = nextPayload;
              this.stackRideLastEmitMs = nowMs;
              void emitTo('visit-guest', VISIT_GUEST_EVENT_RIDE, nextPayload).catch(() => {});
            }
          }
        }
      }

      this.stackRideRaf = requestAnimationFrame(tick);
    };

    this.stackRideRaf = requestAnimationFrame(tick);
  }

  private syncHostCoTypeShift(): void {
    const hostEng = this.host.getHostEngine3D();
    if (!hostEng) return;
    const active =
      this.isIndependentGuestWindowAllowed() &&
      this.guestWindowOpen &&
      this.phase === 'visiting' &&
      this.guestDockMode === 'co-type' &&
      !this.isExclusiveOverlayActive();
    if (!active) {
      hostEng.setCoTypeOffset(0, 0);
      hostEng.setHorizontalApron(0, 0);
      return;
    }
    // Keep host cat comfortably centered on its half of the keyboard without slamming into the left edge,
    // and seamlessly extend the WebGL frustum into `main`'s horizontal headroom aprons so scarves & paws never clip!
    const shiftX = this.guestDockSide === 'left' ? 0.22 : -0.22;
    hostEng.setCoTypeOffset(shiftX, 0);
    const aprons = this.host.getHorizontalAprons();
    hostEng.setHorizontalApron(aprons.left, aprons.right);
  }

  private hasVisibleKnockCard(): boolean {
    return Boolean(
      this.pendingKnock ||
        this.pendingPianoInvite ||
        this.pendingGameInvite ||
        this.pendingPluginInvite ||
        this.pendingFriendReqCard ||
        !this.knockCardEl.classList.contains('hidden'),
    );
  }

  private resolveOutgoingKnockLabel(knock: VisitOutgoingKnock): string {
    const saved = this.savedFriends.find((f) => f.uid === knock.targetUid);
    const recent = this.recentFriends.find((r) => r.uid === knock.targetUid);
    const fallback = knock.targetNick?.trim() || saved?.lastNick?.trim() || recent?.nick?.trim() || '';
    return resolveFriendDisplayName(knock.targetUid, fallback, this.savedFriends);
  }

  private getActiveOutgoingBarState(): ActiveOutgoingBarState | null {
    if (this.outgoingInvite) {
      return {
        kind: this.outgoingInvite.kind,
        peerNick: this.outgoingInvite.peerNick || this.getPeerDisplayName(),
        title: this.outgoingInvite.title,
        songTitle: this.outgoingInvite.songTitle,
      };
    }
    if (this.outgoingKnock) {
      return {
        kind: 'knock',
        peerNick: this.resolveOutgoingKnockLabel(this.outgoingKnock),
        targetUid: this.outgoingKnock.targetUid,
      };
    }
    return null;
  }

  private hasVisibleOutgoingInviteBar(): boolean {
    return Boolean(this.getActiveOutgoingBarState() && !this.outgoingInviteBarEl.classList.contains('hidden'));
  }

  private formatOutgoingInviteText(bar: ActiveOutgoingBarState): { label: string; tooltip: string } {
    const peer = bar.peerNick || this.getPeerDisplayName();
    if (bar.kind === 'knock') {
      const label = `🚪 敲 ${peer} 门中…`;
      return { label, tooltip: `正在敲 ${peer} 的门，点击右侧取消` };
    }
    if (bar.kind === 'piano') {
      const label = `🎹 邀请 ${peer} 弹琴中…`;
      const tooltip = bar.songTitle
        ? `正在邀请 ${peer} 合奏《${bar.songTitle}》，点击右侧取消`
        : `正在邀请 ${peer} 弹琴，点击右侧取消`;
      return { label, tooltip };
    }
    if (bar.kind === 'cafe') {
      const label = `☕ 邀请 ${peer} 开咖啡厅中…`;
      return { label, tooltip: `正在邀请 ${peer} 开双猫咖啡厅，点击右侧取消` };
    }
    if (bar.kind === 'plugin') {
      const title = bar.title?.trim() || '联机技能';
      const label = `🎮 等待 ${peer} 接受《${title}》…`;
      return { label, tooltip: `正在邀请 ${peer} 一起玩《${title}》，点击右侧取消` };
    }
    const label = `🎣 邀请 ${peer} 钓鱼中…`;
    return { label, tooltip: `正在邀请 ${peer} 玩双猫钓鱼，点击右侧取消` };
  }

  private renderOutgoingInviteBar(): void {
    const active = this.getActiveOutgoingBarState();
    if (!active) {
      this.outgoingInviteBarEl.classList.add('hidden');
      this.outgoingInviteBarEl.removeAttribute('data-kind');
      document.body.classList.remove('visit-outgoing-invite-priority');
      return;
    }
    const { label, tooltip } = this.formatOutgoingInviteText(active);
    this.outgoingInviteTextEl.textContent = label;
    this.outgoingInviteBarEl.title = tooltip;
    this.outgoingInviteTextEl.title = tooltip;
    this.outgoingInviteBarEl.setAttribute(
      'aria-label',
      active.kind === 'knock' ? '正在敲好友门' : '正在邀请好友',
    );
    this.outgoingInviteBarEl.dataset.kind = active.kind;
    this.outgoingInviteBarEl.classList.remove('hidden');
    document.body.classList.add('visit-outgoing-invite-priority');
  }

  private showOutgoingKnockBar(): void {
    if (!this.outgoingKnock) return;
    if (this.hostBubbleTimer !== null) {
      window.clearTimeout(this.hostBubbleTimer);
      this.hostBubbleTimer = null;
    }
    this.hostBubbleEl.classList.add('hidden');
    if (this.isExclusiveOverlayActive()) {
      return;
    }
    this.renderOutgoingInviteBar();
    this.layerEl.classList.remove('hidden');
    if (this.phase === 'idle') {
      this.guestCanvasEl.classList.add('hidden');
      this.peekSeamEl.classList.add('hidden');
      this.hitBoxEl.classList.add('hidden');
      this.hoverPillEl.classList.add('hidden');
    }
    this.syncMainPriorityOnTop();
    this.host.requestLayoutRefresh();
    this.positionOutgoingInviteBar();
    this.syncHitRectsNow();
    requestAnimationFrame(() => {
      if (this.hasVisibleOutgoingInviteBar()) {
        this.positionOutgoingInviteBar();
        this.syncHitRectsNow();
      }
    });
    window.setTimeout(() => {
      if (this.hasVisibleOutgoingInviteBar()) {
        this.positionOutgoingInviteBar();
        this.syncHitRectsNow();
      }
    }, 160);
  }

  private setOutgoingInvite(invite: OutgoingInviteState): void {
    const prev = this.outgoingInvite;
    const replacingPlugin =
      prev?.kind === 'plugin' &&
      (invite.kind !== 'plugin' || Boolean(prev.pluginId && prev.pluginId !== invite.pluginId));
    if (prev && (prev.kind !== invite.kind || replacingPlugin) && this.room && !this.demoMode) {
      if (prev.kind === 'piano') {
        this.client.sendRelay({ t: 'v_piano_invite_cancel' });
      } else if (prev.kind === 'plugin') {
        this.client.sendRelay({ t: 'v_plugin_invite_cancel', pluginId: prev.pluginId || '' });
        if (this.outgoingPluginInvite && (!prev.pluginId || this.outgoingPluginInvite.id === prev.pluginId)) {
          this.outgoingPluginInvite = null;
        }
      } else {
        this.client.sendRelay({ t: 'v_game_invite_cancel', game: prev.kind });
      }
    }
    if (this.hostBubbleTimer !== null) {
      window.clearTimeout(this.hostBubbleTimer);
      this.hostBubbleTimer = null;
    }
    this.hostBubbleEl.classList.add('hidden');
    this.outgoingInvite = invite;
    this.renderOutgoingInviteBar();
    if (!this.isExclusiveOverlayActive()) {
      this.layerEl.classList.remove('hidden');
    }
    this.syncMainPriorityOnTop();
    this.host.requestLayoutRefresh();
    this.positionOutgoingInviteBar();
    this.scheduleHitRectSync();
    requestAnimationFrame(() => {
      if (this.hasVisibleOutgoingInviteBar()) {
        this.positionOutgoingInviteBar();
        this.syncHitRectsNow();
      }
    });
    window.setTimeout(() => {
      if (this.hasVisibleOutgoingInviteBar()) {
        this.positionOutgoingInviteBar();
        this.syncHitRectsNow();
      }
    }, 160);
  }

  public clearOutgoingInvite(notifyRemote = false): void {
    const prev = this.outgoingInvite;
    const hasKnockBar = this.outgoingKnock !== null;
    const wasVisible =
      prev !== null ||
      (!hasKnockBar &&
        (!this.outgoingInviteBarEl.classList.contains('hidden') ||
          document.body.classList.contains('visit-outgoing-invite-priority')));
    if (!wasVisible) return;
    this.outgoingInvite = null;
    if (prev?.kind === 'plugin') {
      if (!prev.pluginId || this.outgoingPluginInvite?.id === prev.pluginId) {
        this.outgoingPluginInvite = null;
      }
    }
    if (notifyRemote && prev && this.room && !this.demoMode) {
      if (prev.kind === 'piano') {
        this.client.sendRelay({ t: 'v_piano_invite_cancel' });
      } else if (prev.kind === 'plugin') {
        this.client.sendRelay({ t: 'v_plugin_invite_cancel', pluginId: prev.pluginId || '' });
      } else {
        this.client.sendRelay({ t: 'v_game_invite_cancel', game: prev.kind });
      }
    }
    this.renderOutgoingInviteBar();
    if (this.hasVisibleOutgoingInviteBar()) {
      this.positionOutgoingInviteBar();
    }
    this.syncMainPriorityOnTop();
    this.host.requestLayoutRefresh();
    if (this.hasVisibleKnockCard() && !this.knockCardEl.classList.contains('hidden')) {
      this.positionFloatingKnockCard(50, 0.16);
    }
    this.syncHitRectsNow();
    this.scheduleHitRectSync();
  }

  public cancelOutgoingInvite(): void {
    if (!this.outgoingInvite) {
      if (this.outgoingKnock) {
        this.cancelOutgoingKnock();
      }
      return;
    }
    this.clearOutgoingInvite(true);
    this.lastNotice = '已取消邀请';
    this.lastNoticeKind = 'info';
    this.showHostBubble('已取消邀请', 2400);
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  public cancelOutgoingKnock(): void {
    const prev = this.outgoingKnock;
    if (prev?.targetUid) {
      this.lastCancelledKnock = { uid: prev.targetUid.trim().toUpperCase(), at: Date.now() };
    }
    this.clearOutgoingKnock();
    if (prev?.targetUid) {
      this.client.cancelKnock(prev.targetUid);
    }
    this.lastNotice = '已取消本次敲门';
    this.lastNoticeKind = 'info';
    this.showHostBubble('已取消本次敲门', 2200);
    this.syncConnectionLifecycle();
    this.broadcastState();
  }

  private syncMainPriorityOnTop(force = false): void {
    const hasInviteCard = this.hasVisibleKnockCard();
    const hasOutgoingInvite = this.hasVisibleOutgoingInviteBar();
    const shouldHideGuestBadge = hasInviteCard || hasOutgoingInvite || this.pianoInvitePopoverOpen;
    const priority =
      hasInviteCard ||
      hasOutgoingInvite ||
      this.pianoInvitePopoverOpen ||
      this.hasAnyPopoverOpen() ||
      this.coopChatOpen;
    if (force || this.lastMainPriorityOnTop !== priority) {
      this.lastMainPriorityOnTop = priority;
      if (this.host.isTauri) {
        void invoke('set_visit_main_priority_on_top', { priority }).catch(() => {});
      }
    }
    if (this.lastSyncedMainHasInviteCard !== shouldHideGuestBadge) {
      this.lastSyncedMainHasInviteCard = shouldHideGuestBadge;
      if (this.guestWindowOpen && this.room && this.phase === 'visiting' && !this.isExclusiveOverlayActive()) {
        const fresh = this.buildIndependentGuestSyncPayload();
        if (fresh) {
          void emit(VISIT_GUEST_EVENT_SYNC, fresh).catch(() => {});
        }
      }
    }
  }

  private buildIndependentGuestSyncPayload(): ExtendedVisitGuestSyncPayload | null {
    if (!this.room || this.phase !== 'visiting' || this.isExclusiveOverlayActive()) {
      return null;
    }
    const shouldHideGuestBadge =
      this.hasVisibleKnockCard() || this.hasVisibleOutgoingInviteBar() || this.pianoInvitePopoverOpen;
    this.lastSyncedMainHasInviteCard = shouldHideGuestBadge;
    return {
      active: true,
      demoMode: this.demoMode,
      dockMode: this.guestDockMode,
      dockSide: this.guestDockSide,
      nearMain: this.guestNearMain,
      mainHasInviteCard: shouldHideGuestBadge,
      peerUid: this.room.peer.uid,
      peerNick: this.room.peer.nick,
      peerDisplayName: this.getPeerDisplayName(this.room.peer.uid, this.room.peer.nick),
      peerBreed: this.room.peer.breed,
      appearance: this.peerAppearance,
      peerCustomParts3D: this.getMatchedPeerCustomParts3D(),
      headphones: this.focusActive,
      keyboardOrientation: this.host.getKeyboardOrientation?.() ?? 'cat',
      guestProp: this.peerGuestProp,
      anonymous: Boolean(this.room.anonymous),
      freeChatUnlocked: this.room.freeChatUnlocked !== false,
      friendState: this.room.friendState ?? (this.room.anonymous ? 'none' : 'friends'),
      friendReqUsed: Boolean(this.room.friendReqUsed),
      incomingFriendReqNick: this.room.incomingFriendReqNick,
    };
  }

  private syncIndependentGuestWindow(forceClose = false): void {
    if (!this.isIndependentGuestWindowAllowed()) return;
    const payload = this.buildIndependentGuestSyncPayload();
    if (!payload) {
      if (this.guestWindowOpen || forceClose) {
        this.guestWindowOpen = false;
        this.guestStageHovered = false;
        this.syncStackRideLoop();
        this.syncHostCoTypeShift();
        void invoke('close_visit_guest_window').catch(() => {});
      }
      return;
    }
    if (!this.guestWindowOpen) {
      this.guestWindowOpen = true;
      void invoke('open_visit_guest_window', { initialMode: this.guestDockMode })
        .then(() => {
          // Guard against leave/close racing while open_visit_guest_window was in flight
          if (!this.guestWindowOpen || !this.room || this.phase !== 'visiting' || this.isExclusiveOverlayActive()) {
            this.guestWindowOpen = false;
            void invoke('close_visit_guest_window').catch(() => {});
            return;
          }
          const latest = this.buildIndependentGuestSyncPayload();
          if (latest) {
            void emit(VISIT_GUEST_EVENT_SYNC, latest).catch(() => {});
          }
          this.syncMainPriorityOnTop(true);
          this.syncStackRideLoop();
          this.syncHostCoTypeShift();
          window.setTimeout(() => {
            if (this.guestWindowOpen && this.room && this.phase === 'visiting') {
              // Build fresh payload so async `v_skin` / accessories arriving mid-open are NEVER overwritten!
              const fresh = this.buildIndependentGuestSyncPayload();
              if (fresh) {
                void emit(VISIT_GUEST_EVENT_SYNC, fresh).catch(() => {});
              }
            }
          }, 420);
        })
        .catch(() => {
          this.guestWindowOpen = false;
        });
    } else {
      void emit(VISIT_GUEST_EVENT_SYNC, payload).catch(() => {});
      this.syncMainPriorityOnTop();
      this.syncStackRideLoop();
      this.syncHostCoTypeShift();
    }
  }

  private emitGuestWindowFx(fx: VisitGuestFxPayload): void {
    if (!this.usesIndependentGuestWindow()) return;
    void emit(VISIT_GUEST_EVENT_FX, fx).catch(() => {});
  }

  private setGuestDockMode(mode: VisitGuestDockMode): void {
    const prev = this.guestDockMode;
    this.guestDockMode = mode;
    this.guestAside = mode !== 'beside' && mode !== 'co-type';
    if (prev === 'co-type' && mode !== 'co-type') {
      this.releaseSharedDeskGuestInputs();
    }
    if (this.usesIndependentGuestWindow()) {
      void invoke('set_visit_guest_dock_mode', { mode }).catch(() => {});
      if (mode === 'stack') {
        this.invalidateStackRideAnchor(true);
      }
      this.syncStackRideLoop();
      this.syncHostCoTypeShift();
      this.syncIndependentGuestWindow();
      if (prev === 'co-type' || mode === 'co-type' || ((prev === 'stack' || mode === 'stack') && this.hasVisibleOutgoingInviteBar())) {
        this.host.requestLayoutRefresh();
        if (this.hasVisibleOutgoingInviteBar()) {
          this.positionOutgoingInviteBar();
          this.scheduleHitRectSync();
        }
      }
      if (mode === 'stack') {
        this.showHostBubble('🐱⬆️🐱 好友猫趴头顶叠叠乐啦！敲键盘会一起弹跳', 3200);
      } else if (mode === 'co-type') {
        this.showHostBubble('⌨️ 贴贴一起敲键盘啦！客人猫帮你敲另一边~', 2800);
      } else if (mode === 'beside') {
        this.showHostBubble('🧲 好友猫已磁吸回身旁~', 2200);
      } else if (mode === 'free') {
        this.showHostBubble('🚀 拖好友猫放到桌面任意角落吧~', 2200);
      }
    } else if (this.phase === 'visiting') {
      if (this.guestEngine3d) {
        const separated = this.guestAside && mode !== 'stack';
        setCatDeskRenderMode(
          this.guestEngine3d,
          mode === 'stack' || separated ? 'hidden' : 'occluder',
        );
        this.syncEmbeddedGuestCompanion();
      }
      this.host.requestLayoutRefresh();
      this.onStageLayoutUpdated();
    }
    this.syncHostHoverPillUI();
    this.broadcastState();
  }

  private isSeparatedCompanionDockMode(mode: VisitGuestDockMode): boolean {
    return mode === 'beside' || mode === 'free';
  }

  private buildGuestPropSwitchBubble(
    prop: VisitGuestProp,
    detachedFrom: VisitGuestDockMode | null,
    peerName?: string,
  ): string {
    const meta = VISIT_GUEST_PROP_META[prop];
    const prefix = peerName ? `${peerName} ` : '';
    if (detachedFrom === 'stack' || detachedFrom === 'stack-host-top') {
      return prop === 'pure'
        ? `🐾 ${prefix}跳下来收起小道具，乖乖揣手陪你~`
        : `${prefix}跳下来换上 ${meta.emoji} ${meta.label}陪你啦~`;
    }
    if (detachedFrom === 'co-type') {
      return prop === 'pure'
        ? `🐾 ${prefix}先收起键盘，乖乖揣手陪你~`
        : `${prefix}先收起键盘，换上 ${meta.emoji} ${meta.label}陪你~`;
    }
    if (detachedFrom === 'edge-left' || detachedFrom === 'edge-right') {
      return prop === 'pure'
        ? `🐾 ${prefix}回到身旁，乖乖揣手陪你~`
        : `${prefix}回到身旁，换上 ${meta.emoji} ${meta.label}陪你~`;
    }
    return peerName ? meta.peerSwitchBubble(peerName) : meta.selfSwitchBubble;
  }

  private setDisplayedGuestPropFromHost(propRaw: VisitGuestProp): void {
    const prop = normalizeVisitGuestProp(propRaw);
    this.peerGuestProp = prop;
    if (this.demoMode) {
      this.myGuestProp = saveVisitGuestProp(prop);
    }
    if (this.usesIndependentGuestWindow()) {
      const prevMode = this.guestDockMode;
      const shouldDetach = !this.isSeparatedCompanionDockMode(prevMode);
      const announce = this.buildGuestPropSwitchBubble(prop, shouldDetach ? prevMode : null);
      if (shouldDetach) {
        if (prevMode === 'co-type') {
          this.releaseSharedDeskGuestInputs();
        }
        this.guestDockMode = 'beside';
        this.guestAside = false;
        void invoke('set_visit_guest_dock_mode', { mode: 'beside' }).catch(() => {});
        this.syncStackRideLoop();
        this.syncHostCoTypeShift();
        if (prevMode === 'co-type') {
          this.host.requestLayoutRefresh();
        }
        catAudio.playSoftLand();
      }
      // Sync dockMode + guestProp FIRST so guestWindow activates companion stage before pulsing the prop FX
      this.syncIndependentGuestWindow();
      this.emitGuestWindowFx({ kind: 'prop', prop, announce });
    } else {
      const prevMode = this.guestDockMode;
      const shouldDetach = this.phase === 'visiting' && (!this.guestAside || prevMode === 'stack');
      const detachedFrom: VisitGuestDockMode | null = shouldDetach
        ? prevMode === 'stack'
          ? 'stack'
          : 'co-type'
        : null;
      const announce = this.buildGuestPropSwitchBubble(prop, detachedFrom);
      if (shouldDetach) {
        if (prevMode !== 'stack') {
          this.releaseSharedDeskGuestInputs();
        }
        this.guestDockMode = 'beside';
        this.guestAside = true;
        if (this.guestEngine3d) {
          setCatDeskRenderMode(this.guestEngine3d, 'hidden');
          this.syncEmbeddedGuestCompanion();
        }
        this.host.requestLayoutRefresh();
        this.onStageLayoutUpdated();
        catAudio.playSoftLand();
      }
      this.guestCompanion3d?.setPropMode(prop);
      this.guestCompanion3d?.pulseCompanionActivity(2.6);
      this.showGuestBubble(announce, 3000);
    }
    this.syncHostHoverPillUI();
    this.broadcastState();
  }

  public setHostStageHovered(hovered: boolean): void {
    if (this.hostStageHovered === hovered) return;
    this.hostStageHovered = hovered;
    if (this.phase !== 'visiting' || this.host.isPianoActive() || this.host.getActiveCoopGame?.()) {
      return;
    }
    if (hovered) {
      this.hoverPillEl.classList.remove('hidden');
      this.syncHostHoverPillUI();
      this.wakeHoverPill(true);
    } else {
      this.scheduleHoverPillFade();
    }
  }

  private syncHostHoverPillUI(): void {
    const mode = this.guestDockMode;
    const poseIcon =
      mode === 'co-type'
        ? '⌨️'
        : mode === 'stack'
          ? '🐱'
          : mode === 'free'
            ? '🚀'
            : mode.startsWith('edge')
              ? '👀'
              : '🐾';
    this.btnPoseEl.textContent = `${poseIcon} 姿势`;
    this.btnPoseCoTypeEl.classList.toggle('active', mode === 'co-type');
    this.btnPoseStackEl.classList.toggle('active', mode === 'stack');
    this.btnPoseStackEl.textContent = mode === 'stack' ? '🐾 下来' : '🐱 叠叠乐';
    this.btnPoseBesideEl.classList.toggle('active', mode === 'beside');
    this.btnPoseFreeEl.classList.toggle('active', mode === 'free');

    const propMeta = VISIT_GUEST_PROP_META[this.peerGuestProp];
    this.btnPropEl.textContent = propMeta.emoji;
    this.btnPropEl.title = `当前随身道具：${propMeta.label}（点击随时切换）`;
    document.querySelectorAll<HTMLButtonElement>('#visit-prop-grid [data-vh-prop]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.vhProp === this.peerGuestProp);
    });

    const freeUnlocked = !this.room || this.room.freeChatUnlocked !== false;
    this.chatPresetWrapEl.classList.toggle('hidden', freeUnlocked);
    this.chatFreeRowEl.classList.toggle('hidden', !freeUnlocked);
    if (!freeUnlocked && this.room) {
      const fState = this.room.friendState ?? 'stranger';
      const used = Boolean(this.room.friendReqUsed);
      if (fState === 'received') {
        this.btnChatReqFriendEl.disabled = false;
        this.btnChatReqFriendEl.textContent = '✨ 同意对方好友申请（解锁自由聊）';
      } else if (fState === 'sent') {
        this.btnChatReqFriendEl.disabled = true;
        this.btnChatReqFriendEl.textContent = '⏳ 已发好友申请，等待同意…';
      } else if (used) {
        this.btnChatReqFriendEl.disabled = true;
        this.btnChatReqFriendEl.textContent = '⭐ 本局好友申请已用完';
      } else {
        this.btnChatReqFriendEl.disabled = false;
        this.btnChatReqFriendEl.textContent = '⭐ 申请加好友（本局限1次）';
      }
    }
  }

  private setMyGuestProp(propRaw: VisitGuestProp): void {
    const prop = saveVisitGuestProp(propRaw);
    this.myGuestProp = prop;
    const meta = VISIT_GUEST_PROP_META[prop];
    if (this.phase === 'visiting' && this.room) {
      if (!this.demoMode) {
        this.client.sendRelay({ t: 'v_prop', prop, detach: 1 });
        this.showHostBubble(`${meta.emoji} 已换上${meta.label}给 ${this.getPeerDisplayName()} 看~`, 2600);
      } else {
        // In local demo mode, preview (and auto-detach if stacked/co-typing!) directly on the demo friend cat!
        this.setDisplayedGuestPropFromHost(prop);
        return;
      }
    }
    this.broadcastState();
  }

  private syncEmbeddedGuestCompanion(): void {
    const active =
      this.phase === 'visiting' &&
      !this.usesIndependentGuestWindow() &&
      this.guestAside &&
      this.guestDockMode !== 'stack' &&
      !this.host.isPianoActive();
    if (active && this.guestEngine3d && !this.guestCompanion3d) {
      this.guestCompanion3d = new GuestCompanionStage(this.guestEngine3d);
      this.guestCompanion3d.setActivity('idle');
    }
    if (this.guestCompanion3d) {
      this.guestCompanion3d.setPropMode(this.peerGuestProp);
      this.guestCompanion3d.setActive(active);
    }
    if (active && this.guestCompanion3d && !this.guestCompanionRaf) {
      this.guestCompanionLastTs = performance.now();
      const step = (now: number) => {
        if (!this.guestCompanion3d || this.phase !== 'visiting' || !this.guestAside || this.usesIndependentGuestWindow()) {
          this.guestCompanionRaf = 0;
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - this.guestCompanionLastTs) / 1000));
        this.guestCompanionLastTs = now;
        this.guestCompanion3d.update(dt, false);
        this.guestCompanionRaf = requestAnimationFrame(step);
      };
      this.guestCompanionRaf = requestAnimationFrame(step);
    } else if (!active && this.guestCompanionRaf) {
      cancelAnimationFrame(this.guestCompanionRaf);
      this.guestCompanionRaf = 0;
    }
  }

  private requestIndependentGuestCaptureFull(
    purpose: 'polaroid' | 'skill-avatars' = 'skill-avatars',
  ): Promise<{
    dataUrl: string | null;
    headDataUrl: string | null;
    pawDataUrl: string | null;
    alreadyProcessed?: boolean;
  }> {
    if (!this.usesIndependentGuestWindow()) {
      if (purpose === 'polaroid') {
        return Promise.resolve({
          dataUrl: this.guestEngine3d?.captureFrameDataUrl() ?? null,
          headDataUrl: null,
          pawDataUrl: null,
        });
      }
      const headRaw = this.guestEngine3d?.captureHeadPortraitDataUrl() ?? null;
      return Promise.resolve({
        dataUrl: headRaw ? null : (this.guestEngine3d?.captureFrameDataUrl() ?? null),
        headDataUrl: headRaw,
        pawDataUrl: this.guestEngine3d?.captureArmPawDataUrl('right') ?? null,
      });
    }
    const reqId = `cap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        if (this.pendingGuestCaptures.delete(reqId)) {
          resolve({ dataUrl: null, headDataUrl: null, pawDataUrl: null });
        }
      }, purpose === 'skill-avatars' ? 2200 : 1400);
      this.pendingGuestCaptures.set(reqId, (res) => {
        window.clearTimeout(timer);
        resolve(res);
      });
      this.emitGuestWindowFx({ kind: 'capture-request', reqId, purpose });
    });
  }

  private async requestIndependentGuestCapture(): Promise<string | null> {
    const res = await this.requestIndependentGuestCaptureFull('polaroid');
    return res.dataUrl;
  }

  private notifyGuestSkinReadyForAvatars(): void {
    if (!this.room || this.demoMode) return;
    if (this.guestSkinReadyTimer !== null) window.clearTimeout(this.guestSkinReadyTimer);
    this.guestSkinReadyTimer = window.setTimeout(() => {
      this.guestSkinReadyTimer = null;
      if (!this.room || this.demoMode) return;
      this.cachedPeerPortraitDataUrl = null;
      this.cachedPeerPawDataUrl = null;
      this.host.onVisitRoomChanged(this.room, this.demoMode, this.peerAppearance);
    }, 180);
  }

  private bindGuestWindowBridge(): void {
    if (!this.isIndependentGuestWindowAllowed()) return;
    void listen<VisitGuestActionPayload>(VISIT_GUEST_EVENT_ACTION, (ev) => {
      const act = ev.payload;
      if (!act || typeof act !== 'object') return;
      switch (act.action) {
        case 'ready':
          if (this.guestDockMode === 'stack') {
            this.invalidateStackRideAnchor(true);
          }
          this.syncIndependentGuestWindow(true);
          if (this.room && this.phase === 'visiting') {
            this.emitGuestWindowFx({
              kind: 'bubble',
              text: `嗨 ${this.myNick}！拖我随便放，拖到你猫头顶还能叠叠乐 🐾`,
              ms: 4200,
            });
            this.emitGuestWindowFx({ kind: 'hearts', count: 5 });
          }
          break;
        case 'pet-move':
          this.sendThrottledPetMoveRelay(act.zone, act.petX, RELAY_PET_MOVE_MIN_INTERVAL_MS);
          break;
        case 'pet':
          if (!this.demoMode && this.room) {
            this.client.sendRelay({ t: 'v_pet', kind: act.kind });
          }
          break;
        case 'pat':
          if (!this.demoMode && this.room) {
            this.client.sendRelay({ t: 'v_pat' });
          } else if (this.room) {
            this.showHostBubble(`👋 你拍了拍 ${this.getPeerDisplayName()} 的小猫头`, 2000);
          }
          break;
        case 'tail':
          if (!this.demoMode && this.room) {
            this.client.sendRelay({ t: 'v_tail', escalated: act.escalated });
          }
          break;
        case 'boop':
          if (!this.demoMode && this.room) {
            this.client.sendRelay({ t: 'v_boop' });
          }
          break;
        case 'cursor':
          this.sendThrottledCursorRelay(act.x, act.y, act.act, 'cat');
          break;
        case 'cursor-off':
          this.sendCursorOffRelay();
          break;
        case 'set-dock-mode': {
          const prevMode = this.guestDockMode;
          this.guestDockMode = act.mode;
          this.guestAside = act.mode !== 'beside' && act.mode !== 'co-type';
          if (prevMode === 'co-type' && act.mode !== 'co-type') {
            this.releaseSharedDeskGuestInputs();
          }
          if (act.mode === 'stack') {
            this.invalidateStackRideAnchor(true);
            this.showHostBubble('🐱⬆️🐱 好友猫趴头顶叠叠乐啦！敲键盘会一起弹跳', 3000);
          }
          this.syncStackRideLoop();
          this.syncHostCoTypeShift();
          if (prevMode === 'co-type' || act.mode === 'co-type') {
            this.host.requestLayoutRefresh();
          }
          this.syncHostHoverPillUI();
          this.broadcastState();
          break;
        }
        case 'set-guest-prop': {
          const clean = normalizeVisitGuestProp(act.prop);
          this.peerGuestProp = clean;
          if (this.demoMode) {
            this.myGuestProp = saveVisitGuestProp(clean);
          }
          if (!this.isSeparatedCompanionDockMode(this.guestDockMode)) {
            const wasCoType = this.guestDockMode === 'co-type';
            if (wasCoType) {
              this.releaseSharedDeskGuestInputs();
            }
            this.guestDockMode = 'beside';
            this.guestAside = false;
            void invoke('set_visit_guest_dock_mode', { mode: 'beside' }).catch(() => {});
            this.syncStackRideLoop();
            this.syncHostCoTypeShift();
            if (wasCoType) {
              this.host.requestLayoutRefresh();
            }
          }
          this.syncIndependentGuestWindow();
          this.syncHostHoverPillUI();
          this.broadcastState();
          break;
        }
        case 'send-bubble':
          this.sendBubble(act.text);
          break;
        case 'send-preset-bubble':
          this.sendPresetBubble(act.presetId);
          break;
        case 'friend-request':
          this.sendFriendRequest();
          break;
        case 'friend-reply':
          this.replyFriendRequest(Boolean(act.accept));
          break;
        case 'open-piano':
          this.togglePianoInvitePopover(true);
          break;
        case 'invite-game':
          this.inviteOrOpenCoopGame(act.game);
          break;
        case 'toy-treat':
          this.feedGuestTreat();
          break;
        case 'toy-yarn':
          this.launchSharedYarnBall(true);
          break;
        case 'toy-focus':
          if (this.focusActive) this.stopFocusPomodoro(true);
          else this.startFocusPomodoro(25 * 60, true);
          break;
        case 'toy-snap':
          void this.capturePolaroidSnapshot();
          break;
        case 'leave':
          this.exitVisit(true);
          break;
        case 'capture-response': {
          const resolver = this.pendingGuestCaptures.get(act.reqId);
          if (resolver) {
            this.pendingGuestCaptures.delete(act.reqId);
            resolver({
              dataUrl: act.dataUrl ?? null,
              headDataUrl: act.headDataUrl ?? null,
              pawDataUrl: act.pawDataUrl ?? null,
              alreadyProcessed: Boolean(act.alreadyProcessed),
            });
          }
          break;
        }
        case 'guest-skin-ready':
          this.notifyGuestSkinReadyForAvatars();
          break;
        case 'request-skin-parts':
          this.requestPeerSkinParts(act.skinId, act.shortCode);
          break;
      }
    }).catch(() => {});

    void listen<{ open: boolean; mode: VisitGuestDockMode; side: string; nearMain?: boolean }>(
      VISIT_GUEST_EVENT_DOCK,
      (ev) => {
        const info = ev.payload;
        if (!info) return;
        if (typeof info.nearMain === 'boolean') {
          this.guestNearMain = info.nearMain;
        }
        if (info.open && info.mode) {
          const prev = this.guestDockMode;
          this.guestDockMode = info.mode;
          if (info.side) this.guestDockSide = info.side;
          this.guestAside = info.mode !== 'beside' && info.mode !== 'co-type';
          if (prev === 'co-type' && info.mode !== 'co-type') {
            this.releaseSharedDeskGuestInputs();
          }
          if (info.mode === 'stack') {
            // Always force a fresh crown ride packet (even when prev === 'stack', e.g. after re-dragging back onto head!)
            this.invalidateStackRideAnchor(true);
          }
          this.syncStackRideLoop();
          this.syncHostCoTypeShift();
          this.syncHostHoverPillUI();
          if (prev !== info.mode) {
            if (
              prev === 'co-type' ||
              info.mode === 'co-type' ||
              ((prev === 'stack' || info.mode === 'stack') && this.hasVisibleOutgoingInviteBar())
            ) {
              this.host.requestLayoutRefresh();
              if (this.hasVisibleOutgoingInviteBar()) {
                this.positionOutgoingInviteBar();
                this.scheduleHitRectSync();
              }
            }
            if (info.mode === 'stack') {
              this.showHostBubble('🐱⬆️🐱 叠叠乐合体成功！', 2600);
            } else if (info.mode === 'co-type') {
              this.showHostBubble('⌨️ 贴贴一起敲键盘啦！客人猫帮你敲另一边~', 2800);
            } else if (info.mode === 'edge-left' || info.mode === 'edge-right') {
              this.showHostBubble('👀 好友猫已独立贴在屏幕侧边探头！', 2600);
            }
            this.broadcastState();
          }
        }
      },
    ).catch(() => {});

    // Single hover-pill coordination: hovering the docked/nearby guest cat wakes main's single hover bar!
    void listen<{ hovered?: boolean }>(VISIT_GUEST_EVENT_HOVER_WAKE, (ev) => {
      const hovered = Boolean(ev.payload?.hovered);
      if (this.guestStageHovered === hovered) return;
      this.guestStageHovered = hovered;
      if (this.phase !== 'visiting' || this.isExclusiveOverlayActive()) return;
      if (hovered) {
        this.hoverPillEl.classList.remove('hidden');
        this.syncHostHoverPillUI();
        this.wakeHoverPill(true);
      } else {
        this.scheduleHoverPillFade();
      }
    }).catch(() => {});

    // Mutual exclusion when cats are far apart in `free` mode: if guest wakes its pill, fade main's pill immediately!
    void listen<{ owner?: 'main' | 'guest' | 'none' }>(VISIT_GUEST_EVENT_PILL_OWNER, (ev) => {
      if (ev.payload?.owner !== 'guest') return;
      if (this.phase !== 'visiting') return;
      if (this.hoverFadeTimer !== null) {
        window.clearTimeout(this.hoverFadeTimer);
        this.hoverFadeTimer = null;
      }
      if (!this.chatOpen && !this.noteOpen && !this.pianoInvitePopoverOpen) {
        this.closeAllPopovers();
        this.hoverPillEl.classList.add('is-faded');
        this.scheduleHitRectSync();
      }
    }).catch(() => {});

    // Re-sync stack crown anchor & guest window geometry cleanly whenever host enters or exits edge-peek!
    void listen<string>('kuro-peek-edge', () => {
      if (this.isExclusiveOverlayActive()) return;
      if (this.phase !== 'visiting') {
        if (this.hasVisibleOutgoingInviteBar()) {
          this.host.requestLayoutRefresh();
          this.positionOutgoingInviteBar();
          this.scheduleHitRectSync();
          window.setTimeout(() => {
            if (this.hasVisibleOutgoingInviteBar() && !this.isExclusiveOverlayActive()) {
              this.positionOutgoingInviteBar();
              this.syncHitRectsNow();
            }
          }, 160);
        }
        return;
      }
      this.host.requestLayoutRefresh();
      this.repositionVisitFloatingControls();
      this.repositionVisitBubbles();
      if (this.hasVisibleKnockCard() && !this.knockCardEl.classList.contains('hidden')) {
        this.positionFloatingKnockCard(50, 0.16);
      }
      if (this.hasVisibleOutgoingInviteBar()) {
        this.positionOutgoingInviteBar();
      }
      this.scheduleHitRectSync();
      window.setTimeout(() => {
        if (this.phase === 'visiting' && !this.isExclusiveOverlayActive()) {
          this.repositionVisitFloatingControls();
          this.repositionVisitBubbles();
          if (this.hasVisibleOutgoingInviteBar()) {
            this.positionOutgoingInviteBar();
          }
          this.scheduleHitRectSync();
        }
      }, 160);
      if (!this.guestWindowOpen) return;
      if (this.guestDockMode === 'co-type') {
        this.syncHostCoTypeShift();
      }
      if (this.guestDockMode === 'stack' || this.guestDockMode === 'stack-host-top') {
        this.invalidateStackRideAnchor(true);
        this.syncStackRideLoop();
        void invoke('sync_visit_guest_dock').catch(() => {});
        window.setTimeout(() => {
          if (this.guestWindowOpen && this.phase === 'visiting' && this.guestDockMode === 'stack') {
            this.invalidateStackRideAnchor(true);
            void invoke('sync_visit_guest_dock').catch(() => {});
          }
        }, 160);
      }
    }).catch(() => {});

    // Keep cached Rust/MCP custom piano scores synced in real time when user learns or deletes songs!
    void listen<{ scores?: StoredBackendPianoScore[] }>('kuro-piano-scores-updated', (ev) => {
      if (Array.isArray(ev.payload?.scores)) {
        void this.applyStoredBackendPianoScores(ev.payload.scores);
      }
    }).catch(() => {});
  }

  public getServerNowMs(): number {
    return this.client.getServerNowMs();
  }

  public getRoom(): VisitRoomState | null {
    return this.room;
  }

  public getPeerAppearance(): VisitCatAppearance | null {
    return this.peerAppearance;
  }

  public getPeerCustomParts3D(): CustomCatParts2D | null {
    return this.getMatchedPeerCustomParts3D();
  }

  public isDemoMode(): boolean {
    return this.demoMode;
  }

  public sendPianoRelay(payload: Record<string, unknown>): void {
    if (this.room && !this.demoMode) {
      this.client.sendRelay(payload);
    }
  }

  private getHostNameTagFallback(): string {
    return this.host.getHostAppearance()?.nameTag?.name?.trim().slice(0, 16) || '';
  }

  private syncDefaultNickFromNameTag(): boolean {
    if (hasCustomVisitNick()) return false;
    const nextNick = getSavedVisitNick(this.getHostNameTagFallback());
    if (nextNick && nextNick !== this.myNick) {
      this.myNick = nextNick;
      return true;
    }
    return false;
  }

  public onHostBreedChanged(breed: string): void {
    let profileChanged = false;
    if (breed && breed !== this.myBreed) {
      this.myBreed = breed;
      saveVisitBreed(breed);
      profileChanged = true;
    }
    if (this.syncDefaultNickFromNameTag()) {
      profileChanged = true;
    }
    if (profileChanged) {
      this.client.updateProfile(this.myNick, this.myBreed);
      this.broadcastState();
    }
    this.sendHostAppearanceIfInRoom();
  }

  public onHostAppearanceChanged(): void {
    let profileChanged = false;
    const breed = this.host.getHostBreed() || 'black';
    if (breed !== this.myBreed) {
      this.myBreed = breed;
      saveVisitBreed(breed);
      profileChanged = true;
    }
    if (this.syncDefaultNickFromNameTag()) {
      profileChanged = true;
    }
    if (profileChanged) {
      this.client.updateProfile(this.myNick, this.myBreed);
      this.broadcastState();
    }
    this.sendHostAppearanceIfInRoom();
  }

  private clearJoinAppearanceResendTimer(): void {
    if (this.joinAppearanceResendTimer !== null) {
      window.clearTimeout(this.joinAppearanceResendTimer);
      this.joinAppearanceResendTimer = null;
    }
  }

  private sendHostAppearanceIfInRoom(force = false): void {
    if (!this.room || this.demoMode) return;
    this.clearJoinAppearanceResendTimer();
    if (this.appearanceSendTimer !== null) {
      window.clearTimeout(this.appearanceSendTimer);
      this.appearanceSendTimer = null;
    }
    const doSend = () => {
      if (!this.room || this.demoMode) return;
      try {
        const appearance = this.host.getHostAppearance();
        const key = JSON.stringify(appearance);
        if (!force && key === this.lastSentAppearanceKey) return;
        this.lastSentAppearanceKey = key;
        this.lastSentPlazaShortCode = appearance.plazaShortCode ?? '';
        this.lastSkinSentAtMs = Date.now();
        this.client.sendRelay({ t: 'v_skin', appearance });
      } catch {
        // ignore serialization errors
      }
    };
    if (force) {
      doSend();
    } else {
      // Smart two-tier debounce + relay token-bucket pacing:
      // - Normal cats/colors/accessories stay snappy (150ms)
      // - Switching Plaza shortCode (e.g. heavy GLB models) uses 1000ms debounce so rapid wardrobe browsing never hammers peer GPU/RAM
      // - Always pace against visit-relay's 1.5s `skin_tokens` refill so rapid mid-session switches are NEVER silently dropped!
      let nextShortCode = '';
      try {
        nextShortCode = this.host.getHostAppearance().plazaShortCode ?? '';
      } catch {
        nextShortCode = '';
      }
      const plazaChanged = Boolean(nextShortCode && nextShortCode !== this.lastSentPlazaShortCode);
      const baseDelayMs = plazaChanged ? 1000 : 150;
      const sinceLastSendMs = Date.now() - this.lastSkinSentAtMs;
      const isSelfHosted = getActiveVisitRoutePool(this.routeConfig).kind === 'self-hosted';
      const minCooldownMs = isSelfHosted ? 550 : 1650;
      const tokenCooldownMs = this.lastSkinSentAtMs > 0 ? Math.max(0, minCooldownMs - sinceLastSendMs) : 0;
      const delayMs = Math.max(baseDelayMs, tokenCooldownMs);
      this.appearanceSendTimer = window.setTimeout(() => {
        this.appearanceSendTimer = null;
        doSend();
      }, delayMs);
    }
  }

  /** True when both cats are snuggled up sharing the host's single visible 3D keyboard. */
  public isSharedDeskActive(): boolean {
    if (this.usesIndependentGuestWindow()) {
      return (
        this.phase === 'visiting' &&
        this.guestWindowOpen &&
        this.guestDockMode === 'co-type' &&
        !this.host.isPianoActive()
      );
    }
    return (
      this.phase === 'visiting' &&
      !this.guestAside &&
      this.guestDockMode !== 'stack' &&
      !this.host.isPianoActive() &&
      Boolean(this.guestEngine3d)
    );
  }

  /** Screen-left half of the 3D keyboard belongs to the left cat, screen-right half to the right cat! */
  public getSharedDeskKeyOwner(vk: number, layoutId: KeyboardLayoutId): 'host' | 'guest' {
    if (!this.isSharedDeskActive()) return 'host';
    const orient = this.host.getKeyboardOrientation?.() ?? 'cat';
    const keySide = classifyKeyboardSide(vk, layoutId, orient);
    const guestIsRight = this.usesIndependentGuestWindow()
      ? this.guestDockSide !== 'left'
      : this.peekSide === 'right';
    if (keySide === 'right') {
      return guestIsRight ? 'guest' : 'host';
    }
    return guestIsRight ? 'host' : 'guest';
  }

  /** Host cat ALWAYS owns the mouse in independent-window mode (guest cat never tracks host's mouse!). */
  public getSharedDeskMouseOwner(): 'host' | 'guest' {
    if (!this.isSharedDeskActive() || this.usesIndependentGuestWindow()) return 'host';
    return this.peekSide === 'left' ? 'guest' : 'host';
  }

  public handleSharedGuestKeyDown(vk: number, repeat: boolean, layoutId: KeyboardLayoutId): void {
    if (!this.isSharedDeskActive()) return;
    if (repeat) return;
    if (this.usesIndependentGuestWindow()) {
      // Guest's invisible occluder board uses the 65% key layout shifted 1:1 onto the host's visible
      // 3D keyboard; use exact physical `vk` when present on 65%, and cleanly map 98%/108%-only keys
      // (numpad / F-row) via `mapSharedKeyToGuestVk` so guest paws animate for every host key!
      const guestVk = resolveKeyByVk(vk, '65')
        ? vk
        : mapSharedKeyToGuestVk(vk, layoutId, this.guestDockSide !== 'left');
      const prevVk = this.activeSharedGuestKeys.get(vk);
      if (prevVk !== undefined && prevVk !== guestVk) {
        void emitTo('visit-guest', VISIT_GUEST_EVENT_FX, { kind: 'co-key-up', vk: prevVk }).catch(() => {});
      }
      this.activeSharedGuestKeys.set(vk, guestVk);
      void emitTo('visit-guest', VISIT_GUEST_EVENT_FX, { kind: 'co-key-down', vk: guestVk }).catch(() => {});
      return;
    }
    if (!this.guestEngine3d) return;
    const mappedVk = mapSharedKeyToGuestVk(vk, layoutId, this.peekSide === 'right');
    const prevMapped = this.activeSharedGuestKeys.get(vk);
    if (prevMapped !== undefined && prevMapped !== mappedVk) {
      this.guestEngine3d.onKeyUp(prevMapped);
    }
    this.activeSharedGuestKeys.set(vk, mappedVk);
    this.guestEngine3d.onKeyDown(mappedVk, false, false, false);
  }

  public handleSharedGuestKeyUp(vk: number): void {
    const mappedVk = this.activeSharedGuestKeys.get(vk);
    if (mappedVk === undefined) return;
    this.activeSharedGuestKeys.delete(vk);
    if (this.usesIndependentGuestWindow()) {
      void emitTo('visit-guest', VISIT_GUEST_EVENT_FX, { kind: 'co-key-up', vk: mappedVk }).catch(() => {});
      return;
    }
    this.guestEngine3d?.onKeyUp(mappedVk);
  }

  public handleSharedGuestMouseMove(nx: number, ny: number): void {
    if (!this.isSharedDeskActive() || this.usesIndependentGuestWindow() || this.peekSide !== 'left' || !this.guestEngine3d) return;
    this.guestEngine3d.onGlobalMouseMove(nx, ny);
  }

  public handleSharedGuestMouseDown(btn: string): void {
    if (!this.isSharedDeskActive() || this.usesIndependentGuestWindow() || this.peekSide !== 'left' || !this.guestEngine3d) return;
    this.guestEngine3d.onMouseDown(btn);
  }

  public handleSharedGuestMouseUp(btn: string): void {
    if (this.usesIndependentGuestWindow()) return;
    this.guestEngine3d?.onMouseUp(btn);
  }

  public handleSharedGuestMouseWheel(delta: number): void {
    if (!this.isSharedDeskActive() || this.usesIndependentGuestWindow() || this.peekSide !== 'left' || !this.guestEngine3d) return;
    this.guestEngine3d.onMouseWheel(delta);
  }

  private releaseSharedDeskGuestInputs(): void {
    if (this.activeSharedGuestKeys.size > 0) {
      if (this.usesIndependentGuestWindow()) {
        void emitTo('visit-guest', VISIT_GUEST_EVENT_FX, { kind: 'co-key-release-all' }).catch(() => {});
      } else {
        for (const mappedVk of this.activeSharedGuestKeys.values()) {
          this.guestEngine3d?.onKeyUp(mappedVk);
        }
      }
      this.activeSharedGuestKeys.clear();
    }
    this.guestEngine3d?.onMouseUp('left');
    this.guestEngine3d?.onMouseUp('right');
    this.host.getHostEngine3D()?.clearDeskMouseOnlyButtons();
  }

  /** Called by `main.ts` global Rust hook on every keyDown (strictly privacy-redacted to 4 zones). */
  public onLocalKeyPulse(vk: number): void {
    this.lastLocalTypingAt = Date.now();
    if (this.phase !== 'visiting' || !this.room || this.host.isPianoActive()) return;
    const now = performance.now();
    // In 🐱⬆️🐱 叠叠乐 mode, every burst of local typing gives the stacked friend cat an adorable bounce!
    if (this.guestDockMode === 'stack' && now - this.lastStackBounceAt >= 180) {
      this.lastStackBounceAt = now;
      this.emitGuestWindowFx({ kind: 'stack-bounce' });
    }
    if (now - this.lastLocalKeySentAt < RELAY_KEY_MIN_INTERVAL_MS) return;
    this.lastLocalKeySentAt = now;
    if (!this.demoMode) {
      const zone = ((vk >>> 0) % 4) as 0 | 1 | 2 | 3;
      this.client.sendRelay({ t: 'v_key', z: zone });
    }
  }

  public async captureSkillVisitAvatars(): Promise<{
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
    const hostEng3d = this.host.getHostEngine3D();
    const hostEng2d = !hostEng3d ? (this.host.getHostEngine2D?.() ?? null) : null;
    const hostHeadRaw = hostEng3d?.captureHeadPortraitDataUrl() ?? null;
    const hostPawRaw =
      hostEng3d?.captureArmPawDataUrl('right') ??
      hostEng2d?.captureArmPawDataUrl?.('right') ??
      null;
    let guestRaw: string | null = null;
    let guestHeadRaw: string | null = null;
    let guestPawRaw: string | null = null;
    let guestAlreadyProcessed = false;
    if (this.room && !this.demoMode) {
      try {
        if (this.host.isPianoActive()) {
          guestRaw = this.host.capturePianoDuetGuestFrame();
        } else {
          const gCap = await this.requestIndependentGuestCaptureFull('skill-avatars');
          guestRaw = gCap.dataUrl;
          guestHeadRaw = gCap.headDataUrl;
          guestPawRaw = gCap.pawDataUrl;
          guestAlreadyProcessed = Boolean(gCap.alreadyProcessed);
        }
      } catch {
        guestRaw = null;
        guestHeadRaw = null;
        guestPawRaw = null;
        guestAlreadyProcessed = false;
      }
    }
    const resolveHostAvatar = async (): Promise<string | null> => {
      if (hostHeadRaw) {
        const direct = await centerSquareFromDirectHeadCapture(hostHeadRaw, 144).catch(() => null);
        if (direct) return direct;
      }
      const freshHostEng3d = this.host.getHostEngine3D();
      const freshHostEng2d = !freshHostEng3d ? (this.host.getHostEngine2D?.() ?? null) : null;
      const hostRaw =
        freshHostEng3d?.captureFrameDataUrl() ??
        freshHostEng2d?.captureCharacterFrameNoDeskDataUrl?.() ??
        captureHost2dCanvas();
      return cropHeadPortraitFromDataUrl(hostRaw, 144).catch(() => null);
    };
    const resolveGuestAvatar = async (): Promise<string | null> => {
      if (guestAlreadyProcessed && guestHeadRaw) return guestHeadRaw;
      if (guestHeadRaw) {
        const direct = await centerSquareFromDirectHeadCapture(guestHeadRaw, 144).catch(() => null);
        if (direct) return direct;
      }
      if (guestRaw) {
        return cropHeadPortraitFromDataUrl(guestRaw, 144).catch(() => null);
      }
      return null;
    };
    const resolveGuestPaw = async (): Promise<string | null> => {
      if (!guestPawRaw) return null;
      if (guestAlreadyProcessed) return guestPawRaw;
      return trimVerticalArmSpriteFromDataUrl(guestPawRaw, 280).catch(() => null);
    };
    const [selfAvatar, peerAvatar, selfPaw, peerPaw] = await Promise.all([
      resolveHostAvatar(),
      resolveGuestAvatar(),
      hostPawRaw ? trimVerticalArmSpriteFromDataUrl(hostPawRaw, 280).catch(() => null) : Promise.resolve(null),
      resolveGuestPaw(),
    ]);
    if (selfAvatar) this.cachedSelfPortraitDataUrl = selfAvatar;
    if (peerAvatar) this.cachedPeerPortraitDataUrl = peerAvatar;
    this.cachedSelfPawDataUrl = selfPaw;
    if (this.room && !this.demoMode) {
      if (peerPaw !== null || guestRaw !== null || guestHeadRaw !== null) {
        this.cachedPeerPawDataUrl = peerPaw;
      }
    } else {
      this.cachedPeerPawDataUrl = null;
    }
    return {
      selfAvatar: selfAvatar ?? this.cachedSelfPortraitDataUrl,
      peerAvatar: this.room && !this.demoMode ? (peerAvatar ?? this.cachedPeerPortraitDataUrl) : null,
      selfPaw: this.cachedSelfPawDataUrl,
      peerPaw: this.room && !this.demoMode ? this.cachedPeerPawDataUrl : null,
    };
  }

  public getSkillVisitRoom(forSkillId?: string): {
    roomId: string;
    role: 'host' | 'guest';
    self: { uid: string; nick: string; breed: string; avatarDataUrl?: string; pawDataUrl?: string };
    peer: { uid: string; nick: string; breed: string; avatarDataUrl?: string; pawDataUrl?: string };
    freeChatUnlocked: boolean;
    anonymous: boolean;
    friendState: VisitFriendExchangeState;
    autoJoined?: boolean;
    inviting?: boolean;
  } | null {
    if (!this.room || this.demoMode) return null;
    const now = Date.now();
    if (this.autoJoinedPlugin && now - this.autoJoinedPlugin.at >= 12_000) {
      this.autoJoinedPlugin = null;
    }
    if (this.outgoingPluginInvite && now - this.outgoingPluginInvite.at >= 30_000) {
      this.outgoingPluginInvite = null;
    }
    const autoJoined = Boolean(
      forSkillId && this.autoJoinedPlugin && this.autoJoinedPlugin.id === forSkillId,
    );
    const inviting = Boolean(
      !autoJoined &&
        forSkillId &&
        this.outgoingPluginInvite &&
        this.outgoingPluginInvite.id === forSkillId,
    );
    return {
      roomId: this.room.roomId,
      role: this.room.role,
      self: {
        uid: this.myUid,
        nick: this.myNick,
        breed: this.myBreed,
        ...(this.cachedSelfPortraitDataUrl ? { avatarDataUrl: this.cachedSelfPortraitDataUrl } : {}),
        ...(this.cachedSelfPawDataUrl ? { pawDataUrl: this.cachedSelfPawDataUrl } : {}),
      },
      peer: {
        uid: this.room.peer.uid,
        nick: this.getPeerDisplayName(),
        breed: this.room.peer.breed,
        ...(this.cachedPeerPortraitDataUrl ? { avatarDataUrl: this.cachedPeerPortraitDataUrl } : {}),
        ...(this.cachedPeerPawDataUrl ? { pawDataUrl: this.cachedPeerPawDataUrl } : {}),
      },
      freeChatUnlocked: Boolean(this.room.freeChatUnlocked),
      anonymous: Boolean(this.room.anonymous),
      friendState: this.room.friendState ?? (this.room.anonymous ? 'none' : 'friends'),
      ...(autoJoined ? { autoJoined: true } : {}),
      ...(inviting ? { inviting: true } : {}),
    };
  }

  private clearPeerSkillPoseWatchdog(): void {
    if (this.peerSkillPoseWatchdog !== null) {
      window.clearTimeout(this.peerSkillPoseWatchdog);
      this.peerSkillPoseWatchdog = null;
    }
  }

  private bumpPeerSkillPoseWatchdog(): void {
    this.clearPeerSkillPoseWatchdog();
    this.peerSkillPoseWatchdog = window.setTimeout(() => {
      this.peerSkillPoseWatchdog = null;
      this.clearPeerSkillPose();
    }, 560);
  }

  public applyPeerSkillPose(channels: Record<string, number | boolean> | null): void {
    if (!channels) {
      this.clearPeerSkillPose();
      return;
    }
    if (!this.room || this.demoMode) return;
    if (this.usesIndependentGuestWindow()) {
      this.emitGuestWindowFx({ kind: 'skill-pose', channels });
    } else if (this.guestEngine3d) {
      this.guestEngine3d.setSkillPoseOverride({ weight: 1, ...channels } as Record<string, unknown>);
      this.bumpPeerSkillPoseWatchdog();
    }
  }

  public playPeerSkillMotion(payload: Record<string, unknown>): void {
    if (!this.room || this.demoMode) return;
    const preset = typeof payload.preset === 'string' ? payload.preset : 'watch';
    const facing = typeof payload.facing === 'number' ? payload.facing : 1;
    const gazeX = typeof payload.gazeX === 'number' ? payload.gazeX : 0;
    const gazeYUp = typeof payload.gazeYUp === 'number' ? payload.gazeYUp : 0;
    const progress = typeof payload.progress === 'number' ? payload.progress : 0.5;
    const velX = typeof payload.velX === 'number' ? payload.velX : 0;
    const velY = typeof payload.velY === 'number' ? payload.velY : 0;
    if (this.usesIndependentGuestWindow()) {
      this.emitGuestWindowFx({
        kind: 'skill-motion',
        preset,
        facing,
        gazeX,
        gazeYUp,
        progress,
        velX,
        velY,
      });
    } else if (this.guestEngine3d) {
      this.guestEngine3d.setSkillPoseOverride(null);
      this.guestEngine3d.setTeaserWandVisuals({
        active: true,
        btState: preset === 'bonk' ? 'bonk' : preset === 'catch' || preset === 'celebrate' ? 'catch' : preset === 'pounce' || preset === 'skid' ? 'pounce' : preset === 'chase' ? 'chase' : preset === 'stalk' || preset === 'creep' ? 'stalk' : 'watch',
        moodTier: preset === 'bonk' ? 'grumpy' : preset === 'pounce' || preset === 'chase' ? 'heated' : 'calm',
        aloof: preset === 'idle',
        stalkMode: preset === 'creep' ? 'creep_ambush' : 'crouch_wiggle',
        stalkProgress: progress,
        creepStep: Math.floor(progress * 3),
        maxCreepSteps: 3,
        trajectory: 'parabola',
        pounceProgress: progress,
        facing: facing < 0 ? -1 : 1,
        velX,
        velY,
        isDrifting: Math.abs(velX) > 0.72,
        isSkidding: preset === 'skid',
        gazeX,
        gazeYUp,
      });
      this.bumpPeerSkillPoseWatchdog();
    }
  }

  public clearPeerSkillPose(): void {
    this.clearPeerSkillPoseWatchdog();
    if (this.usesIndependentGuestWindow()) {
      this.emitGuestWindowFx({ kind: 'skill-pose', channels: null });
    } else if (this.guestEngine3d) {
      this.guestEngine3d.setSkillPoseOverride(null);
      this.guestEngine3d.setTeaserWandVisuals({
        active: false,
        btState: 'watch',
        moodTier: 'calm',
        aloof: false,
        stalkMode: 'crouch_wiggle',
        stalkProgress: 0,
        creepStep: 0,
        maxCreepSteps: 0,
        trajectory: 'parabola',
        pounceProgress: 0,
        facing: 1,
        velX: 0,
        velY: 0,
        isDrifting: false,
        isSkidding: false,
        gazeX: 0,
        gazeYUp: 0,
      });
    }
  }

  public handleSkillSocialAction(payload: Record<string, unknown>): void {
    if (!this.room || this.demoMode) return;
    const action = typeof payload.action === 'string' ? payload.action : '';
    if (action === 'send-preset-bubble' && typeof payload.presetId === 'string') {
      this.sendPresetBubble(payload.presetId);
    } else if (action === 'send-bubble' && typeof payload.text === 'string' && this.room.freeChatUnlocked) {
      this.sendBubble(payload.text);
    } else if (action === 'request-friend') {
      this.sendFriendRequest();
    } else if (action === 'accept-friend') {
      this.replyFriendRequest(true);
    } else if (action === 'decline-friend') {
      this.replyFriendRequest(false);
    }
  }

  public sendPluginRelay(packet: Record<string, unknown>): boolean {
    if (!this.room || this.demoMode) return false;
    const t = typeof packet.t === 'string' ? packet.t : '';
    const pid = typeof packet.pluginId === 'string' ? packet.pluginId : '';
    if (t === 'v_plugin_invite' && pid) {
      this.outgoingPluginInvite = { id: pid, at: Date.now() };
    } else if (t === 'v_plugin_invite_cancel' || t === 'v_plugin_exit') {
      if (!pid || this.outgoingPluginInvite?.id === pid) this.outgoingPluginInvite = null;
      if (this.outgoingInvite?.kind === 'plugin' && (!pid || this.outgoingInvite.pluginId === pid)) {
        this.clearOutgoingInvite(false);
      }
      if (t === 'v_plugin_exit' && (!pid || this.autoJoinedPlugin?.id === pid)) {
        this.autoJoinedPlugin = null;
      }
    }
    this.client.sendRelay(packet);
    return true;
  }

  public getDesiredHeadroom(stageW: number, stageH: number, pianoActive: boolean): { top: number; horiz: number } {
    const activeCoop = this.host.getActiveCoopGame?.() ?? null;
    if (activeCoop) {
      const targetW = activeCoop === 'cafe' ? 540 : 540;
      const targetH = activeCoop === 'cafe' ? 430 : 380;
      return {
        top: Math.max(0, Math.min(340, Math.round(targetH - Math.max(120, stageH || 240)))),
        horiz: Math.max(0, Math.min(440, Math.round(targetW - Math.max(140, stageW || 260)))),
      };
    }
    const hasSticky = Boolean(this.stickyNote) && !pianoActive;
    const hasHostBubble = !pianoActive && !this.hostBubbleEl.classList.contains('hidden');
    const hasGuestBubble = !pianoActive && !this.guestBubbleEl.classList.contains('hidden');
    const hasOutgoingInvite = !pianoActive && this.hasVisibleOutgoingInviteBar();
    const actualW = Math.max(120, stageW || 320);
    const actualH = Math.max(120, stageH || 240);
    const overheadEl = document.getElementById('overhead-stack');
    const ovH =
      !hasOutgoingInvite && overheadEl && !overheadEl.classList.contains('hidden')
        ? Math.ceil(overheadEl.getBoundingClientRect().height)
        : 0;
    if (this.phase === 'idle') {
      const hasIdleIncomingCard = Boolean((this.pendingFriendReqCard || this.hasVisibleKnockCard()) && !pianoActive);
      if (hasIdleIncomingCard && hasOutgoingInvite) {
        return {
          top: Math.max(156, ovH > 8 ? ovH + 124 : 156),
          horiz: Math.max(0, Math.ceil(248 - actualW)),
        };
      }
      if (hasIdleIncomingCard) {
        return {
          top: Math.max(114, ovH > 8 ? ovH + 82 : 114),
          horiz: Math.max(0, Math.ceil(248 - actualW)),
        };
      }
      if (hasOutgoingInvite) {
        return {
          top: Math.max(92, ovH > 8 ? ovH + 74 : 92),
          horiz: Math.max(0, Math.ceil(248 - actualW)),
        };
      }
      if (hasHostBubble) {
        return {
          top: Math.max(72, ovH > 8 ? ovH + 68 : 72),
          horiz: Math.max(0, Math.ceil(220 - actualW)),
        };
      }
      return hasSticky
        ? { top: 72, horiz: Math.max(0, Math.ceil(210 - actualW)) }
        : { top: 0, horiz: 0 };
    }
    if (pianoActive) {
      return this.hasVisibleKnockCard() ||
        this.pendingPianoInvite ||
        this.pendingGameInvite ||
        this.pendingPluginInvite ||
        this.pendingFriendReqCard
        ? {
            top: Math.max(76, ovH > 8 ? ovH + 72 : 76),
            horiz: Math.max(0, Math.ceil(248 - actualW)),
          }
        : { top: 0, horiz: 0 };
    }
    const baseW = Math.max(150, stageW || 320);
    if (this.phase === 'peeking') {
      return {
        top: hasOutgoingInvite
          ? Math.max(156, ovH > 8 ? ovH + 124 : 156)
          : Math.max(122, ovH > 8 ? ovH + 86 : 122),
        horiz: Math.max(Math.round(Math.min(340, baseW * 0.82)), Math.ceil(268 - actualW)),
      };
    }
    const hasIncomingCard = Boolean(
      this.pendingKnock ||
        this.pendingPianoInvite ||
        this.pendingGameInvite ||
        this.pendingPluginInvite ||
        this.pendingFriendReqCard,
    );
    const baseTop = hasIncomingCard && hasOutgoingInvite
      ? Math.max(156, ovH > 8 ? ovH + 124 : 156)
      : hasIncomingCard
        ? Math.max(114, ovH > 8 ? ovH + 82 : 114)
        : hasOutgoingInvite
          ? 92
          : this.focusActive || hasSticky
            ? 96
            : 72;
    const stackHostBubbleTop =
      (hasHostBubble || hasOutgoingInvite) && this.guestDockMode === 'stack'
        ? Math.min(
            240,
            Math.max(
              baseTop,
              Math.round(actualH * 0.36) + (hasIncomingCard && hasOutgoingInvite ? 108 : 68),
            ),
          )
        : baseTop;
    const bubbleTop =
      hasHostBubble || hasGuestBubble || hasOutgoingInvite
        ? Math.max(stackHostBubbleTop, ovH > 8 ? ovH + 74 : baseTop)
        : baseTop;
    const hostPeeking = (this.host.getHostEngine3D()?.getPeekEdge() ?? 'none') !== 'none';
    const coTypeHoriz =
      this.usesIndependentGuestWindow() &&
      this.phase === 'visiting' &&
      this.guestDockMode === 'co-type' &&
      !hostPeeking
        ? Math.round(Math.min(128, Math.max(76, actualW * 0.28)))
        : 0;
    if (this.pianoInvitePopoverOpen) {
      return {
        top: Math.max(bubbleTop, 204, Math.min(360, Math.ceil(444 - actualH))),
        horiz: Math.max(coTypeHoriz, Math.max(0, Math.ceil(336 - actualW))),
      };
    }
    const chatPopoverTop = this.chatOpen
      ? Math.max(bubbleTop, Math.min(260, Math.max(124, Math.ceil(268 - actualH))))
      : bubbleTop;
    // Plan A independent guest window: guarantee >= 268px viewport width at small scales so hover pill,
    // knock/invite cards, and popovers NEVER clip on left/right, while staying flush during idle edge-peek!
    if (this.usesIndependentGuestWindow()) {
      if (hostPeeking) {
        const pillVisible =
          !this.hoverPillEl.classList.contains('hidden') &&
          !this.hoverPillEl.classList.contains('is-faded');
        if (
          this.hasVisibleKnockCard() ||
          hasOutgoingInvite ||
          hasHostBubble ||
          hasGuestBubble ||
          pillVisible ||
          this.hasAnyPopoverOpen()
        ) {
          return {
            top: Math.max(chatPopoverTop, this.chatOpen ? 168 : 92),
            horiz:
              this.hasVisibleKnockCard() || hasOutgoingInvite
                ? Math.max(0, Math.ceil(256 - actualW))
                : this.hasAnyPopoverOpen()
                  ? Math.max(0, Math.ceil((this.chatOpen ? 252 : 236) - actualW))
                  : 0,
          };
        }
        return { top: 0, horiz: 0 };
      }
      const visitUiHoriz = Math.max(0, Math.ceil(268 - actualW));
      return { top: chatPopoverTop, horiz: Math.max(coTypeHoriz, visitUiHoriz) };
    }
    return {
      top: chatPopoverTop,
      horiz: Math.max(
        Math.round(Math.min(this.guestAside ? 440 : 340, baseW * (this.guestAside ? 1.18 : 0.78))),
        Math.ceil(268 - actualW),
      ),
    };
  }

  /** Called by `main.ts` when `#overhead-stack` (Codex / Antigravity thinking pill) changes size or visibility. */
  public onOverheadChanged(): void {
    if (this.host.isPianoActive()) return;
    if (
      this.phase !== 'idle' ||
      !this.hostBubbleEl.classList.contains('hidden') ||
      !this.guestBubbleEl.classList.contains('hidden')
    ) {
      this.repositionVisitBubbles();
    }
    if (this.hasVisibleOutgoingInviteBar()) {
      this.positionOutgoingInviteBar();
    }
  }

  public onStageLayoutUpdated(): void {
    this.syncCoopSocialDockUI();
    const activeCoop = this.host.getActiveCoopGame?.() ?? null;
    if (activeCoop) {
      this.clearOutgoingInvite(false);
      this.outgoingInviteBarEl.classList.add('hidden');
      document.body.classList.remove('visit-outgoing-invite-priority');
      this.syncIndependentGuestWindow(true);
      this.releaseSharedDeskGuestInputs();
      this.hidePeerCursorOnHost();
      this.sendCursorLeaveGuest();
      this.layerEl.classList.add('hidden');
      this.guestCanvasEl.classList.add('hidden');
      this.peekSeamEl.classList.add('hidden');
      this.hitBoxEl.classList.add('hidden');
      this.hoverPillEl.classList.add('hidden');
      this.closeAllPopovers();
      this.pushHitRects([[0, 0, 1, 1]]);
      return;
    }
    const pianoActive = this.host.isPianoActive();
    if (this.phase === 'idle') {
      this.clearOutgoingInvite(false);
      const hasOutgoingBar = !pianoActive && this.getActiveOutgoingBarState() !== null;
      const hasIdleHostBubble = !pianoActive && !hasOutgoingBar && !this.hostBubbleEl.classList.contains('hidden');
      const hasFriendCard = !pianoActive && Boolean(this.pendingFriendReqCard);
      if ((this.stickyNote || hasIdleHostBubble || hasFriendCard || hasOutgoingBar) && !pianoActive) {
        this.layerEl.classList.remove('hidden');
        this.guestCanvasEl.classList.add('hidden');
        this.peekSeamEl.classList.add('hidden');
        this.hitBoxEl.classList.add('hidden');
        this.hoverPillEl.classList.add('hidden');
        if (hasFriendCard) {
          this.knockCardEl.classList.remove('hidden');
          this.positionFloatingKnockCard(50, 0.14);
        } else {
          document.body.classList.remove('visit-knock-priority');
        }
        if (hasOutgoingBar) {
          this.renderOutgoingInviteBar();
          this.positionOutgoingInviteBar();
        } else {
          this.outgoingInviteBarEl.classList.add('hidden');
          document.body.classList.remove('visit-outgoing-invite-priority');
        }
        if (hasIdleHostBubble) {
          this.repositionVisitBubbles();
        }
        this.renderStickyNoteUI();
        this.syncMainPriorityOnTop();
        this.scheduleHitRectSync();
      } else {
        this.outgoingInviteBarEl.classList.add('hidden');
        document.body.classList.remove('visit-outgoing-invite-priority');
        document.body.classList.remove('visit-knock-priority');
        this.layerEl.classList.add('hidden');
        this.syncMainPriorityOnTop();
        this.pushHitRects([]);
      }
      return;
    }

    if (pianoActive) {
      this.clearOutgoingInvite(false);
      this.outgoingInviteBarEl.classList.add('hidden');
      document.body.classList.remove('visit-outgoing-invite-priority');
      this.syncIndependentGuestWindow();
      this.releaseSharedDeskGuestInputs();
      this.hidePeerCursorOnHost();
      this.sendCursorLeaveGuest();
      this.guestCanvasEl.classList.add('hidden');
      this.peekSeamEl.classList.add('hidden');
      this.hitBoxEl.classList.add('hidden');
      this.hoverPillEl.classList.add('hidden');
      this.stickyNoteEl.classList.add('hidden');
      this.yarnBall.stop();
      this.closeAllPopovers();
      document.documentElement.style.setProperty('--visit-host-shift-x', '0%');
      this.guestEngine3d?.stop();

      if (this.pendingKnock || this.pendingPianoInvite || this.pendingGameInvite || this.pendingPluginInvite) {
        this.layerEl.classList.remove('hidden');
        this.knockCardEl.classList.remove('hidden');
        this.positionFloatingKnockCard(50, 0.12);
        this.scheduleHitRectSync();
      } else {
        document.body.classList.remove('visit-knock-priority');
        this.layerEl.classList.add('hidden');
        if (this.isCoopSocialDockActive()) {
          this.scheduleHitRectSync();
        } else {
          this.pushHitRects([]);
        }
      }
      return;
    }

    if (this.usesIndependentGuestWindow()) {
      // Guest cat renders inside its own free-floating transparent Tauri window (`visit-guest`)!
      // Keep host cat's hover action pill available too so hovering EITHER cat opens 姿势/道具/互动/聊天/送客!
      document.documentElement.style.setProperty('--visit-host-shift-x', '0%');
      this.syncHostCoTypeShift();
      this.guestCanvasEl.classList.add('hidden');
      this.peekSeamEl.classList.add('hidden');
      this.hitBoxEl.classList.add('hidden');
      if (this.phase === 'visiting') {
        this.hoverPillEl.classList.remove('hidden');
        this.syncHostHoverPillUI();
        if (!this.hostStageHovered && !this.guestStageHovered && !this.hoverPillHovered && !this.hasAnyPopoverOpen()) {
          this.hoverPillEl.classList.add('is-faded');
        }
      } else {
        this.hoverPillEl.classList.add('hidden');
      }
      this.layerEl.classList.remove('hidden');
      this.renderStickyNoteUI();
      this.repositionVisitFloatingControls();
      this.repositionVisitBubbles();
      if (
        this.pendingKnock ||
        this.pendingPianoInvite ||
        this.pendingGameInvite ||
        this.pendingPluginInvite ||
        this.pendingFriendReqCard
      ) {
        this.knockCardEl.classList.remove('hidden');
        this.positionFloatingKnockCard(50, 0.16);
      } else {
        document.body.classList.remove('visit-knock-priority');
      }
      if (this.getActiveOutgoingBarState()) {
        this.renderOutgoingInviteBar();
        this.positionOutgoingInviteBar();
      }
      this.syncMainPriorityOnTop();
      this.syncIndependentGuestWindow();
      this.scheduleHitRectSync();
      return;
    }

    this.layerEl.classList.remove('hidden');
    const guestCanvasReady =
      Boolean(this.guestEngine3d) && this.guestPeekBuildRaf === 0 && !this.guestPeekCompiling;
    if (guestCanvasReady) {
      this.guestCanvasEl.classList.remove('hidden');
    } else {
      this.guestCanvasEl.classList.add('hidden');
    }
    this.hitBoxEl.classList.remove('hidden');
    if (this.phase === 'visiting') {
      this.hoverPillEl.classList.remove('hidden');
    }
    this.renderStickyNoteUI();

    const aprons = this.host.getHorizontalAprons();
    if (this.phase === 'peeking' || this.phase === 'visiting') {
      // Strongly prefer RIGHT side (natural knock & co-typing side); only flip to LEFT when
      // the host cat is pinned right against the monitor's right edge with almost zero right apron!
      if (aprons.right < 24 && aprons.left > 72) {
        this.peekSide = 'left';
      } else {
        this.peekSide = 'right';
      }
    }
    this.applyLayerTransforms();
    this.repositionVisitFloatingControls();
    if (guestCanvasReady) {
      this.guestEngine3d?.resize();
      this.guestEngine3d?.start();
    }
    this.scheduleHitRectSync();
    window.setTimeout(() => {
      if (this.phase !== 'idle' && !this.host.isPianoActive()) {
        this.applyLayerTransforms();
        this.repositionVisitFloatingControls();
        if (this.guestEngine3d && this.guestPeekBuildRaf === 0 && !this.guestPeekCompiling) {
          this.guestEngine3d.resize();
        }
        this.syncHitRectsNow();
      }
    }, 440);
  }

  /** Lightweight resize sync invoked whenever `#pet-stage` or the native window resizes (e.g. cat scale slider). */
  public onStageResized(): void {
    const pianoActive = this.host.isPianoActive();
    if (this.phase === 'idle') {
      if (!pianoActive) {
        if (this.pendingFriendReqCard && !this.knockCardEl.classList.contains('hidden')) {
          this.positionFloatingKnockCard(50, 0.14);
        }
        if (this.hasVisibleOutgoingInviteBar()) {
          this.positionOutgoingInviteBar();
        }
        if (!this.hostBubbleEl.classList.contains('hidden')) {
          this.repositionVisitBubbles();
        }
        if (this.stickyNote || this.pendingFriendReqCard || this.hasVisibleOutgoingInviteBar()) {
          this.scheduleHitRectSync();
        }
      }
      return;
    }
    if (pianoActive) {
      if (this.pendingKnock || this.pendingPianoInvite || this.pendingGameInvite || this.pendingPluginInvite) {
        this.positionFloatingKnockCard(50, 0.12);
        this.scheduleHitRectSync();
      }
      return;
    }
    if (this.layerEl.clientWidth < 16 || this.layerEl.clientHeight < 16) {
      return;
    }
    if (this.usesIndependentGuestWindow()) {
      document.documentElement.style.setProperty('--visit-host-shift-x', '0%');
      this.syncHostCoTypeShift();
      this.repositionVisitFloatingControls();
      this.repositionVisitBubbles();
      if (this.hasVisibleKnockCard() && !this.knockCardEl.classList.contains('hidden')) {
        this.positionFloatingKnockCard(50, 0.16);
      }
      if (this.hasVisibleOutgoingInviteBar()) {
        this.positionOutgoingInviteBar();
      }
      this.scheduleHitRectSync();
      return;
    }
    this.applyLayerTransforms();
    this.repositionVisitFloatingControls();
    if (this.hasVisibleOutgoingInviteBar()) {
      this.positionOutgoingInviteBar();
    }
    if (this.guestPeekBuildRaf === 0 && !this.guestPeekCompiling) {
      this.guestEngine3d?.resize();
    }
    this.scheduleHitRectSync();
  }

  private getCatCenterPcts(): { hostPct: number; guestPct: number } {
    const dir = this.peekSide === 'right' ? 1 : -1;
    const guestShift = this.guestAside ? dir * 64 : dir * 24;
    const hostShift = this.guestAside ? 0 : -dir * 10;
    return { hostPct: 50 + hostShift, guestPct: 50 + guestShift };
  }

  private clampElementXInViewport(
    el: HTMLElement,
    stageRect: DOMRect,
    desiredViewportCenterX: number,
    fallbackWidth: number,
    preferredMargin = 8,
  ): number {
    const vw = Math.max(stageRect.width, window.innerWidth || stageRect.width);
    const elW = Math.max(40, el.getBoundingClientRect().width || fallbackWidth);
    const margin =
      vw >= elW + preferredMargin * 2
        ? preferredMargin
        : Math.max(4, Math.floor((vw - elW) * 0.5));
    const minCenterX = Math.min(vw * 0.5, elW * 0.5 + margin);
    const maxCenterX = Math.max(minCenterX, vw - elW * 0.5 - margin);
    const clampedCenterX = Math.max(minCenterX, Math.min(maxCenterX, desiredViewportCenterX));
    el.style.left =
      stageRect.width > 10
        ? `${Math.round(clampedCenterX - stageRect.left)}px`
        : '50%';
    return clampedCenterX;
  }

  private repositionVisitFloatingControls(): void {
    const stageRect = this.layerEl.getBoundingClientRect();
    if (stageRect.width < 16 || stageRect.height < 16) return;
    const vw = Math.max(stageRect.width, window.innerWidth || stageRect.width);
    const hostPeekEdge = this.host.getHostEngine3D()?.getPeekEdge() ?? 'none';

    const desiredCenterForEdge = (elW: number): number => {
      if (hostPeekEdge === 'left') {
        // Offset cleanly inward (away from left monitor edge) so pill never sits over the guest cat peeking underneath!
        return Math.max(vw * 0.58, vw - elW * 0.5 - 8);
      }
      if (hostPeekEdge === 'right') {
        // Offset cleanly inward (away from right monitor edge) so pill never sits over the guest cat peeking underneath!
        return Math.min(vw * 0.42, elW * 0.5 + 8);
      }
      return stageRect.left + stageRect.width * 0.5;
    };

    let pillCenterX = stageRect.left + stageRect.width * 0.5;
    if (!this.hoverPillEl.classList.contains('hidden')) {
      const pillW = Math.min(
        Math.max(108, vw - 8),
        Math.max(108, this.hoverPillEl.getBoundingClientRect().width || 226),
      );
      pillCenterX = this.clampElementXInViewport(
        this.hoverPillEl,
        stageRect,
        desiredCenterForEdge(pillW),
        Math.min(226, Math.max(108, vw - 8)),
        6,
      );
    }

    const popovers: Array<[HTMLElement, number]> = [
      [this.posePopoverEl, 224],
      [this.propPopoverEl, 224],
      [this.toyPopoverEl, 184],
      [this.chatPopoverEl, 236],
      [this.notePopoverEl, 216],
      [this.pianoInvitePopoverEl, 292],
    ];
    for (const [popEl, fallbackW] of popovers) {
      if (!popEl || popEl.classList.contains('hidden')) continue;
      const effFallback = Math.min(fallbackW, Math.max(108, vw - 8));
      const popW = Math.min(Math.max(108, vw - 8), Math.max(108, popEl.getBoundingClientRect().width || effFallback));
      const targetX = hostPeekEdge !== 'none' ? desiredCenterForEdge(popW) : pillCenterX;
      this.clampElementXInViewport(popEl, stageRect, targetX, effFallback, 6);
    }
  }

  private positionFloatingKnockCard(centerPct = 50, preferredStageFrac = 0.14): void {
    const stageRect = this.layerEl.getBoundingClientRect();
    const cardRect = this.knockCardEl.getBoundingClientRect();
    const vw = Math.max(stageRect.width, window.innerWidth || stageRect.width);
    const cardW = Math.min(Math.max(116, vw - 8), Math.max(124, cardRect.width || 196));
    const cardH = Math.max(54, cardRect.height || 68);
    const rawCenterX = stageRect.left + stageRect.width * (centerPct / 100);
    const clampedCenterX = this.clampElementXInViewport(
      this.knockCardEl,
      stageRect,
      rawCenterX,
      cardW,
      6,
    );
    // Keep card top edge >= 6px below the expanded window top even before headroom finishes expanding!
    const minTopPx = -stageRect.top + cardH + 6;
    const preferredTopPx = stageRect.height > 20 ? stageRect.height * preferredStageFrac : cardH + 10;
    let knockTopPx = Math.max(minTopPx, preferredTopPx);
    const overheadEl = document.getElementById('overhead-stack');
    if (overheadEl && !overheadEl.classList.contains('hidden') && stageRect.height > 20) {
      const ovRect = overheadEl.getBoundingClientRect();
      if (ovRect.height > 8) {
        const horizOverlap =
          clampedCenterX + cardW * 0.5 > ovRect.left - 6 && clampedCenterX - cardW * 0.5 < ovRect.right + 6;
        if (horizOverlap) {
          const desiredAboveOv = ovRect.top - stageRect.top - 10;
          knockTopPx = Math.max(minTopPx, Math.min(knockTopPx, desiredAboveOv));
        }
      }
    }
    const vh = Math.max(stageRect.height, window.innerHeight || stageRect.height);
    const maxTopPx = Math.max(minTopPx, vh - stageRect.top - 8);
    knockTopPx = Math.min(maxTopPx, knockTopPx);
    this.knockCardEl.style.top = `${Math.round(knockTopPx)}px`;
    // Always grant knock/invite card topmost visual & pointer priority over #overhead-stack & visit-guest!
    document.body.classList.add('visit-knock-priority');
    if (this.hasVisibleOutgoingInviteBar()) {
      this.positionOutgoingInviteBar();
    }
    this.syncMainPriorityOnTop();
    this.scheduleHitRectSync();
    window.setTimeout(() => {
      if (!this.knockCardEl.classList.contains('hidden')) {
        this.syncHitRectsNow();
      }
    }, 150);
  }

  private positionOutgoingInviteBar(): void {
    if (!this.hasVisibleOutgoingInviteBar()) return;
    const stageRect = this.layerEl.getBoundingClientRect();
    if (stageRect.width < 16 || stageRect.height < 16) {
      this.outgoingInviteBarEl.style.left = '50%';
      this.outgoingInviteBarEl.style.top = '38px';
      return;
    }
    const barRect = this.outgoingInviteBarEl.getBoundingClientRect();
    const vw = Math.max(stageRect.width, window.innerWidth || stageRect.width);
    const barW = Math.min(Math.max(112, vw - 8), Math.max(116, barRect.width || 210));
    const barH = Math.max(24, barRect.height || 32);

    const hostPeekEdge = this.host.getHostEngine3D()?.getPeekEdge() ?? 'none';
    let desiredCenterX = stageRect.left + stageRect.width * 0.5;
    if (hostPeekEdge === 'left') {
      desiredCenterX = Math.max(vw * 0.5, barW * 0.5 + 8);
    } else if (hostPeekEdge === 'right') {
      desiredCenterX = Math.min(vw * 0.5, vw - barW * 0.5 - 8);
    }
    this.clampElementXInViewport(this.outgoingInviteBarEl, stageRect, desiredCenterX, barW, 6);

    // Bottom-anchored via `translate(-50%, -100%)`: minTopPx keeps top edge >= 6px inside window top!
    const minTopPx = -stageRect.top + barH + 6;
    const vh = Math.max(stageRect.height, window.innerHeight || stageRect.height);
    const maxTopPx = Math.max(minTopPx, vh - stageRect.top - 8);
    const liftAboveStack =
      this.phase === 'visiting' &&
      this.guestDockMode === 'stack' &&
      hostPeekEdge === 'none';

    let topPx: number;
    if (liftAboveStack) {
      // Float cleanly above BOTH stacked cats' heads!
      topPx = Math.max(minTopPx, -Math.round(stageRect.height * 0.32) - 44);
    } else if (stageRect.top >= barH + 14) {
      // Headroom expanded above #pet-stage: sit cleanly just above stage top (never touching cat ears/hat/crown)
      topPx = Math.max(minTopPx, -8);
    } else {
      // Top-bezel clamped / non-expanded viewport: pin neatly at the very top
      topPx = minTopPx;
    }

    // If an incoming knock/invite card is also visible, keep outgoing bar strictly ABOVE it with zero overlap!
    if (this.hasVisibleKnockCard() && !this.knockCardEl.classList.contains('hidden')) {
      const knockRect = this.knockCardEl.getBoundingClientRect();
      if (knockRect.height > 8) {
        const aboveKnockPx = knockRect.top - stageRect.top - 8;
        if (aboveKnockPx >= minTopPx) {
          topPx = Math.min(topPx, aboveKnockPx);
        } else {
          // Clamped against top edge: keep outgoing bar at very top and push knock card cleanly below it
          topPx = minTopPx;
          const knockH = Math.max(60, knockRect.height || 68);
          const pushedKnockBottom = Math.min(maxTopPx, topPx + 8 + knockH);
          this.knockCardEl.style.top = `${Math.round(pushedKnockBottom)}px`;
        }
      }
    }

    topPx = Math.min(maxTopPx, Math.max(minTopPx, topPx));
    this.outgoingInviteBarEl.style.top = `${Math.round(topPx)}px`;
  }

  private initPianoInvitePopover(): void {
    if (!document.getElementById('kc-visit-piano-picker-style')) {
      const styleEl = document.createElement('style');
      styleEl.id = 'kc-visit-piano-picker-style';
      styleEl.textContent = `
        #visit-hover-pill,
        #visit-hover-pill .vp-btn,
        #visit-hover-pill button {
          cursor: pointer !important;
        }
        #visit-piano-invite-popover.hidden {
          display: none !important;
        }
        #visit-piano-invite-popover {
          position: absolute;
          left: 50%;
          bottom: 34px;
          transform: translateX(-50%);
          z-index: 100085;
          pointer-events: auto;
          width: min(292px, calc(100vw - 8px));
          max-width: calc(100vw - 8px);
          max-height: calc(100vh - 42px);
          overflow-y: auto;
          padding: 11px 11px 10px;
          border-radius: 15px;
          background: linear-gradient(180deg, rgba(16, 21, 33, 0.96), rgba(11, 15, 24, 0.96));
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(245, 214, 138, 0.44);
          box-shadow: 0 16px 36px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          color: #f8fafc;
          font-family: 'Microsoft YaHei UI', 'PingFang SC', system-ui, -apple-system, sans-serif;
          display: flex;
          flex-direction: column;
          gap: 7px;
          box-sizing: border-box;
        }
        #visit-piano-invite-popover * {
          box-sizing: border-box;
        }
        .vpip-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .vpip-title {
          font-size: 12px;
          font-weight: 800;
          color: #fef3c7;
          letter-spacing: 0.01em;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .vpip-close {
          width: 21px;
          height: 21px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #cbd5e1;
          font-size: 11px;
          line-height: 1;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          transition: background 0.12s ease, color 0.12s ease;
        }
        .vpip-close:hover {
          background: rgba(255, 255, 255, 0.16);
          color: #ffffff;
        }
        .vpip-search {
          width: 100%;
          height: 28px;
          padding: 0 9px;
          border-radius: 9px;
          border: 1px solid rgba(255, 255, 255, 0.13);
          background: rgba(7, 10, 17, 0.84);
          color: #f8fafc;
          font-size: 11px;
          outline: none;
          transition: border-color 0.14s ease, box-shadow 0.14s ease;
        }
        .vpip-search:focus {
          border-color: rgba(245, 214, 138, 0.68);
          box-shadow: 0 0 0 2px rgba(245, 214, 138, 0.12);
        }
        .vpip-search::placeholder {
          color: rgba(148, 163, 184, 0.78);
        }
        .vpip-filters {
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .vpip-filter {
          flex: 1 1 0;
          min-width: 0;
          height: 23px;
          padding: 0 6px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(255, 255, 255, 0.05);
          color: #cbd5e1;
          font-size: 9.8px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 2px;
          transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
        }
        .vpip-filter:hover {
          background: rgba(255, 255, 255, 0.12);
          color: #f8fafc;
        }
        .vpip-filter.active {
          background: rgba(245, 214, 138, 0.22);
          border-color: rgba(245, 214, 138, 0.72);
          color: #fef3c7;
        }
        .vpip-filter.has-custom:not(.active) {
          border-color: rgba(192, 132, 252, 0.34);
          color: #e9d5ff;
        }
        .vpip-list {
          max-height: min(140px, max(78px, calc(100vh - 258px)));
          overflow-y: auto;
          overflow-x: hidden;
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding-right: 3px;
        }
        /* Keep custom WebKit scrollbar active in Chromium 121+/WebView2 (no native Windows arrow triangles!) */
        .vpip-list::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }
        .vpip-list::-webkit-scrollbar-button {
          display: none;
          width: 0;
          height: 0;
        }
        .vpip-list::-webkit-scrollbar-track {
          background: transparent;
        }
        .vpip-list::-webkit-scrollbar-thumb {
          background: rgba(245, 214, 138, 0.34);
          border-radius: 999px;
        }
        .vpip-list::-webkit-scrollbar-thumb:hover {
          background: rgba(245, 214, 138, 0.58);
        }
        .vpip-list::-webkit-scrollbar-corner {
          background: transparent;
        }
        .vpip-song {
          width: 100%;
          text-align: left;
          padding: 6px 8px;
          border-radius: 9px;
          border: 1px solid rgba(255, 255, 255, 0.06);
          background: rgba(255, 255, 255, 0.04);
          color: #e2e8f0;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          gap: 2px;
          transition: background 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
        }
        .vpip-song:hover {
          background: rgba(255, 255, 255, 0.1);
          border-color: rgba(255, 255, 255, 0.14);
        }
        .vpip-song.selected {
          background: linear-gradient(135deg, rgba(245, 214, 138, 0.22), rgba(245, 158, 11, 0.12));
          border-color: rgba(245, 214, 138, 0.78);
          box-shadow: 0 0 0 1px rgba(245, 214, 138, 0.18), 0 4px 12px rgba(0, 0, 0, 0.24);
          color: #fffbeb;
        }
        .vpip-song-name {
          font-size: 11.4px;
          font-weight: 700;
          line-height: 1.28;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          min-width: 0;
        }
        .vpip-song-title {
          flex: 1 1 auto;
          min-width: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .vpip-song-sub {
          font-size: 9.4px;
          color: rgba(203, 213, 225, 0.72);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .vpip-song.selected .vpip-song-sub {
          color: rgba(254, 243, 199, 0.86);
        }
        .vpip-badge {
          font-size: 8.8px;
          font-weight: 700;
          padding: 1.5px 6px;
          border-radius: 999px;
          background: linear-gradient(135deg, rgba(168, 85, 247, 0.34), rgba(245, 158, 11, 0.28));
          border: 1px solid rgba(245, 214, 138, 0.36);
          color: #fef3c7;
          flex-shrink: 0;
          white-space: nowrap;
        }
        .vpip-empty {
          padding: 14px 8px;
          text-align: center;
          font-size: 10.2px;
          line-height: 1.45;
          color: rgba(148, 163, 184, 0.88);
        }
        .vpip-row {
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .vpip-row-label {
          font-size: 10px;
          font-weight: 700;
          color: rgba(203, 213, 225, 0.84);
          width: 24px;
          flex-shrink: 0;
        }
        .vpip-pills {
          flex: 1 1 0;
          display: flex;
          align-items: center;
          gap: 4px;
          min-width: 0;
        }
        .vpip-pill {
          flex: 1 1 0;
          min-width: 0;
          height: 23px;
          padding: 0 4px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.06);
          color: #e2e8f0;
          font-size: 9.8px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
        }
        .vpip-pill:hover {
          background: rgba(255, 255, 255, 0.14);
        }
        .vpip-pill.active {
          background: linear-gradient(135deg, #f5d68a, #eab308);
          border-color: rgba(254, 240, 138, 0.9);
          color: #111827;
        }
        .vpip-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 2px;
        }
        .vpip-btn-cancel {
          flex: 0 0 auto;
          height: 28px;
          padding: 0 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.07);
          color: #e2e8f0;
          font-size: 10.6px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.12s ease;
        }
        .vpip-btn-cancel:hover {
          background: rgba(255, 255, 255, 0.15);
        }
        .vpip-btn-send {
          flex: 1 1 0;
          height: 28px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(254, 240, 138, 0.78);
          background: linear-gradient(135deg, #f7dc88, #f59e0b);
          color: #18181b;
          font-size: 11px;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(245, 158, 11, 0.34);
          white-space: nowrap;
          transition: filter 0.12s ease, transform 0.1s ease;
        }
        .vpip-btn-send:hover {
          filter: brightness(1.06);
        }
        .vpip-btn-send:active {
          transform: scale(0.97);
        }
        @media (max-width: 260px) {
          #visit-piano-invite-popover {
            bottom: 30px;
            padding: 7px 7px 7px;
            border-radius: 12px;
            gap: 5px;
          }
          .vpip-title {
            font-size: 10.5px;
          }
          .vpip-search {
            height: 24px;
            font-size: 10px;
            padding: 0 7px;
          }
          .vpip-filter {
            height: 20px;
            font-size: 8.8px;
            padding: 0 3px;
          }
          .vpip-row-label {
            width: 20px;
            font-size: 9px;
          }
          .vpip-pills {
            gap: 2.5px;
          }
          .vpip-pill {
            height: 20px;
            padding: 0 2px;
            font-size: 8.8px;
          }
          .vpip-btn-cancel {
            height: 24px;
            padding: 0 8px;
            font-size: 9.5px;
          }
          .vpip-btn-send {
            height: 24px;
            padding: 0 7px;
            font-size: 9.8px;
          }
        }
        @media (max-width: 200px) {
          .vpip-row {
            flex-wrap: wrap;
            gap: 3px;
          }
          .vpip-pills {
            flex-wrap: wrap;
          }
          .vpip-pill {
            flex: 1 1 42%;
            font-size: 8.2px;
          }
        }
      `;
      document.head.appendChild(styleEl);
    }

    const existing = document.getElementById('visit-piano-invite-popover');
    if (existing) existing.remove();

    const pop = document.createElement('div');
    pop.id = 'visit-piano-invite-popover';
    pop.className = 'hidden';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '选择合奏曲目并邀请');
    pop.innerHTML = `
      <div class="vpip-head">
        <span class="vpip-title">🎹 选择合奏曲目与难度</span>
        <button class="vpip-close" id="btn-vpip-close" type="button" title="关闭">✕</button>
      </div>
      <input id="visit-piano-search" class="vpip-search" type="text" maxlength="32" placeholder="🔍 搜索曲名、歌手或作曲家…" />
      <div class="vpip-filters" id="vpip-filter-row" role="tablist" aria-label="曲库筛选">
        <button class="vpip-filter active" data-vpip-filter="all" type="button" role="tab" aria-selected="true">全部</button>
        <button class="vpip-filter" data-vpip-filter="custom" type="button" role="tab" aria-selected="false">⭐ 我的谱子 (<span id="vpip-custom-count">0</span>)</button>
        <button class="vpip-filter" data-vpip-filter="builtin" type="button" role="tab" aria-selected="false">🎹 内置曲库</button>
      </div>
      <div id="visit-piano-list" class="vpip-list" role="listbox"></div>
      <div class="vpip-row">
        <span class="vpip-row-label">键位</span>
        <div class="vpip-pills" id="vpip-lanes-row">
          <button class="vpip-pill" data-vpip-lanes="2" type="button">2K卷轴</button>
          <button class="vpip-pill active" data-vpip-lanes="4" type="button">4K</button>
          <button class="vpip-pill" data-vpip-lanes="6" type="button">6K</button>
        </div>
      </div>
      <div class="vpip-row">
        <span class="vpip-row-label">难度</span>
        <div class="vpip-pills" id="vpip-diff-row">
          <button class="vpip-pill active" data-vpip-diff="easy" type="button">🌸 轻松</button>
          <button class="vpip-pill" data-vpip-diff="halfbeat" type="button">⚡ 半拍</button>
          <button class="vpip-pill" data-vpip-diff="normal" type="button">🎹 标准</button>
          <button class="vpip-pill" data-vpip-diff="master" type="button">🔥 大师</button>
        </div>
      </div>
      <div class="vpip-row">
        <span class="vpip-row-label">篇幅</span>
        <div class="vpip-pills" id="vpip-section-row">
          <button class="vpip-pill active" data-vpip-section="highlight" type="button">⏱ 精华版</button>
          <button class="vpip-pill" data-vpip-section="full" type="button">🎼 完整版</button>
        </div>
      </div>
      <div class="vpip-actions">
        <button class="vpip-btn-cancel" id="btn-vpip-cancel" type="button">取消</button>
        <button class="vpip-btn-send" id="btn-vpip-send" type="button">🎹 发送合奏邀请</button>
      </div>
    `;
    this.layerEl.appendChild(pop);

    this.pianoInvitePopoverEl = pop;
    this.pianoPickerSearchEl = pop.querySelector('#visit-piano-search') as HTMLInputElement;
    this.pianoPickerListEl = pop.querySelector('#visit-piano-list') as HTMLElement;
    this.pianoPickerSendBtnEl = pop.querySelector('#btn-vpip-send') as HTMLButtonElement;
    this.pianoPickerCustomCountEl = pop.querySelector('#vpip-custom-count') as HTMLElement | null;

    const stopProp = (e: Event) => {
      e.stopPropagation();
    };
    pop.addEventListener('pointerdown', stopProp);
    pop.addEventListener('mousedown', stopProp);

    pop.querySelector('#btn-vpip-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePianoInvitePopover(false);
    });
    pop.querySelector('#btn-vpip-cancel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePianoInvitePopover(false);
    });
    this.pianoPickerSendBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const choice: PianoInvitePickerChoice = { ...this.pianoPickerSelection };
      this.togglePianoInvitePopover(false);
      this.inviteOrOpenPianoCoop(choice);
    });

    this.pianoPickerSearchEl.addEventListener('focus', () => {
      if (this.host.isTauri) {
        void invoke('set_visit_chat_focus', { focused: true }).catch(() => {});
      }
    });
    this.pianoPickerSearchEl.addEventListener('blur', () => {
      if (this.host.isTauri && !this.chatOpen && !this.noteOpen) {
        void invoke('set_visit_chat_focus', { focused: false }).catch(() => {});
      }
    });
    this.pianoPickerSearchEl.addEventListener('input', () => {
      this.renderPianoPickerList(this.pianoPickerSearchEl.value);
    });
    this.pianoPickerSearchEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        this.togglePianoInvitePopover(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const choice: PianoInvitePickerChoice = { ...this.pianoPickerSelection };
        this.togglePianoInvitePopover(false);
        this.inviteOrOpenPianoCoop(choice);
      }
    });

    pop.querySelectorAll<HTMLButtonElement>('#vpip-filter-row [data-vpip-filter]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const raw = btn.dataset.vpipFilter;
        this.pianoPickerFilter = raw === 'custom' || raw === 'builtin' ? raw : 'all';
        this.syncPianoPickerFilterPills();
        this.renderPianoPickerList(this.pianoPickerSearchEl.value);
      });
    });

    pop.querySelectorAll<HTMLButtonElement>('#vpip-lanes-row [data-vpip-lanes]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const raw = Number(btn.dataset.vpipLanes ?? 4);
        this.pianoPickerSelection.lanes = raw === 2 || raw === 6 ? raw : 4;
        this.syncPianoPickerOptionPills();
      });
    });
    pop.querySelectorAll<HTMLButtonElement>('#vpip-diff-row [data-vpip-diff]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const raw = btn.dataset.vpipDiff ?? 'easy';
        this.pianoPickerSelection.difficulty =
          raw === 'halfbeat' || raw === 'normal' || raw === 'master' ? raw : 'easy';
        this.syncPianoPickerOptionPills();
      });
    });
    pop.querySelectorAll<HTMLButtonElement>('#vpip-section-row [data-vpip-section]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.pianoPickerSelection.section = btn.dataset.vpipSection === 'full' ? 'full' : 'highlight';
        this.syncPianoPickerOptionPills();
      });
    });
  }

  private resolveLocalCustomPianoPiece(pieceKey: string): ImportedPianoPiece | null {
    if (!pieceKey) return null;
    return (
      this.backendCustomPianoPieces.get(pieceKey) ??
      this.host.getCustomPianoPieceByKey(pieceKey) ??
      loadStoredCustomPianoPieces().find((p) => p.customId === pieceKey) ??
      null
    );
  }

  private async applyStoredBackendPianoScores(
    stored: StoredBackendPianoScore[],
    alignPreferredSelection = false,
  ): Promise<void> {
    const seq = ++this.backendPianoScoresSeq;
    const mod = await import('../piano/pianoImport').catch(() => null);
    if (!mod || seq !== this.backendPianoScoresSeq) return;

    const nextIds = new Set<string>();
    const ordered: ImportedPianoPiece[] = [];
    for (const item of stored || []) {
      if (!item || typeof item.id !== 'string' || typeof item.payload !== 'string') continue;
      const sourceTag: 'local' | 'mcp' = item.source === 'local' ? 'local' : 'mcp';
      const sig = `${item.id}|${item.kind}|${item.title}|${item.composer}|${sourceTag}|${item.createdAt ?? 0}|${item.payload.length}`;
      const cached = this.backendCustomPianoPieces.get(item.id);
      if (cached && this.backendScoreSignatures.get(item.id) === sig) {
        nextIds.add(item.id);
        ordered.push(cached);
        continue;
      }
      try {
        let piece: ImportedPianoPiece;
        if (item.kind === 'midi') {
          const buf = decodeBase64ToArrayBuffer(item.payload);
          piece = mod.parseStandardMidiFile(buf, `${item.title || item.id}.mid`);
        } else {
          piece = mod.parseKcScoreJson(item.payload, item.title || item.id);
        }
        piece.customId = item.id;
        piece.backendSource = sourceTag;
        if (item.title?.trim()) piece.title = item.title.trim();
        if (item.composer?.trim()) piece.composer = item.composer.trim();
        this.backendCustomPianoPieces.set(item.id, piece);
        this.backendScoreSignatures.set(item.id, sig);
        nextIds.add(item.id);
        ordered.push(piece);
      } catch {
        // Skip malformed stored score safely without blocking valid scores
      }
    }
    for (const oldId of Array.from(this.backendCustomPianoPieces.keys())) {
      if (!nextIds.has(oldId)) {
        this.backendCustomPianoPieces.delete(oldId);
        this.backendScoreSignatures.delete(oldId);
      }
    }
    this.backendPianoScoresOrdered = ordered;

    if (alignPreferredSelection) {
      const prefKey = normalizePianoPieceKey(this.host.getPreferredPianoPiece().key);
      const prefBackend = this.backendCustomPianoPieces.get(prefKey);
      if (prefBackend) {
        this.pianoPickerSelection.pieceKey = prefBackend.customId;
        this.pianoPickerSelection.pieceTitle = (prefBackend.title || prefBackend.customId).trim();
      }
    }

    if (this.pianoInvitePopoverOpen) {
      this.renderPianoPickerList(this.pianoPickerSearchEl.value);
    }
  }

  private async refreshBackendPianoScores(alignPreferredSelection = false): Promise<void> {
    if (!this.host.isTauri) return;
    try {
      const res = await invoke<{ scores?: StoredBackendPianoScore[] } | StoredBackendPianoScore[]>(
        'piano_list_scores',
      );
      const list = Array.isArray(res) ? res : Array.isArray(res?.scores) ? res.scores : [];
      await this.applyStoredBackendPianoScores(list, alignPreferredSelection);
    } catch {
      // Ignore backend fetch error; localStorage & builtin catalog remain usable
    }
  }

  private syncPianoPickerFilterPills(customCount?: number): void {
    if (typeof customCount === 'number' && this.pianoPickerCustomCountEl) {
      this.pianoPickerCustomCountEl.textContent = String(customCount);
    }
    this.pianoInvitePopoverEl
      .querySelectorAll<HTMLButtonElement>('#vpip-filter-row [data-vpip-filter]')
      .forEach((btn) => {
        const active = btn.dataset.vpipFilter === this.pianoPickerFilter;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
        if (btn.dataset.vpipFilter === 'custom' && typeof customCount === 'number') {
          btn.classList.toggle('has-custom', customCount > 0);
        }
      });
  }

  private syncPianoPickerOptionPills(): void {
    this.pianoInvitePopoverEl
      .querySelectorAll<HTMLButtonElement>('#vpip-lanes-row [data-vpip-lanes]')
      .forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.vpipLanes) === this.pianoPickerSelection.lanes);
      });
    this.pianoInvitePopoverEl
      .querySelectorAll<HTMLButtonElement>('#vpip-diff-row [data-vpip-diff]')
      .forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.vpipDiff === this.pianoPickerSelection.difficulty);
      });
    this.pianoInvitePopoverEl
      .querySelectorAll<HTMLButtonElement>('#vpip-section-row [data-vpip-section]')
      .forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.vpipSection === this.pianoPickerSelection.section);
      });
    this.pianoPickerSendBtnEl.textContent = this.demoMode ? '🎹 开始双猫合奏' : '🎹 发送合奏邀请';
  }

  private renderPianoPickerList(queryRaw = ''): void {
    const q = queryRaw.trim().toLowerCase();
    const catalog = buildPianoPickerCatalog(this.backendPianoScoresOrdered);
    const customCount = catalog.reduce((acc, item) => acc + (item.isCustom ? 1 : 0), 0);
    this.syncPianoPickerFilterPills(customCount);

    const byTab =
      this.pianoPickerFilter === 'custom'
        ? catalog.filter((item) => Boolean(item.isCustom))
        : this.pianoPickerFilter === 'builtin'
          ? catalog.filter((item) => !item.isCustom)
          : catalog;

    const filtered = q
      ? byTab.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.sub.toLowerCase().includes(q) ||
            item.key.toLowerCase().includes(q),
        )
      : byTab;

    this.pianoPickerListEl.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'vpip-empty';
      empty.textContent =
        this.pianoPickerFilter === 'custom' && !q
          ? '还没有自定义谱子哦 · 导入 MIDI 或让 AI 教小猫学歌后会自动出现在这里 ✨'
          : '没有找到匹配的曲目';
      this.pianoPickerListEl.appendChild(empty);
      return;
    }

    let selectedBtn: HTMLButtonElement | null = null;
    for (const item of filtered) {
      const isSelected = item.key === this.pianoPickerSelection.pieceKey;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vpip-song' + (isSelected ? ' selected' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');

      const nameRow = document.createElement('div');
      nameRow.className = 'vpip-song-name';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'vpip-song-title';
      titleSpan.textContent = item.title;
      nameRow.appendChild(titleSpan);
      if (item.isCustom) {
        const badge = document.createElement('span');
        badge.className = 'vpip-badge';
        badge.textContent = '⭐ 自选谱 · 自动同步';
        nameRow.appendChild(badge);
      }

      const subRow = document.createElement('div');
      subRow.className = 'vpip-song-sub';
      subRow.textContent = item.sub;

      btn.append(nameRow, subRow);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.pianoPickerSelection.pieceKey = item.key;
        this.pianoPickerSelection.pieceTitle = item.title;
        this.pianoPickerListEl.querySelectorAll('.vpip-song').forEach((el) => {
          const active = el === btn;
          el.classList.toggle('selected', active);
          el.setAttribute('aria-selected', active ? 'true' : 'false');
        });
      });
      this.pianoPickerListEl.appendChild(btn);
      if (isSelected) selectedBtn = btn;
    }

    if (selectedBtn && !q) {
      requestAnimationFrame(() => {
        selectedBtn?.scrollIntoView({ block: 'nearest' });
      });
    }
  }

  private togglePianoInvitePopover(open: boolean): void {
    if (open && (!this.room || this.phase !== 'visiting' || this.isExclusiveOverlayActive())) {
      return;
    }
    if (this.pianoInvitePopoverOpen === open) return;
    if (open) {
      this.toggleChatPopover(false);
      this.toggleToyPopover(false);
      this.toggleNotePopover(false);
      this.togglePosePopover(false);
      this.togglePropPopover(false);

      this.pianoPickerFilter = 'all';
      const pref = this.host.getPreferredPianoPiece();
      const catalog = buildPianoPickerCatalog(this.backendPianoScoresOrdered);
      const normKey = normalizePianoPieceKey(pref.key);
      const matched =
        catalog.find((c) => c.key === normKey) ??
        catalog.find((c) => c.key === this.pianoPickerSelection.pieceKey) ??
        catalog[0];
      if (matched) {
        this.pianoPickerSelection.pieceKey = matched.key;
        this.pianoPickerSelection.pieceTitle = matched.title;
      }
      this.pianoPickerSearchEl.value = '';
      this.renderPianoPickerList('');
      this.syncPianoPickerOptionPills();
      this.hoverPillEl.classList.remove('hidden');
      this.wakeHoverPill(true);
      // Freshly load Rust/MCP saved scores (e.g. AI-learned songs like 《曹操》) on every open!
      void this.refreshBackendPianoScores(true);
    }
    this.pianoInvitePopoverOpen = open;
    this.pianoInvitePopoverEl.classList.toggle('hidden', !open);
    if (open) {
      this.repositionVisitFloatingControls();
    }
    if (!open && this.host.isTauri && !this.chatOpen && !this.noteOpen) {
      void invoke('set_visit_chat_focus', { focused: false }).catch(() => {});
    }
    this.syncMainPriorityOnTop();
    this.host.requestLayoutRefresh();
    if (!open) {
      this.scheduleHoverPillFade();
    } else {
      window.setTimeout(() => {
        if (this.pianoInvitePopoverOpen) {
          this.repositionVisitFloatingControls();
          this.syncHitRectsNow();
        }
      }, 160);
    }
    this.scheduleHitRectSync();
  }

  private bindDomEvents(): void {
    const stopKnockProp = (e: Event) => {
      e.stopPropagation();
    };
    this.knockCardEl.addEventListener('pointerdown', stopKnockProp);
    this.knockCardEl.addEventListener('mousedown', stopKnockProp);
    this.btnAcceptEl.addEventListener('pointerdown', stopKnockProp);
    this.btnAcceptEl.addEventListener('mousedown', stopKnockProp);
    this.btnDeclineEl.addEventListener('pointerdown', stopKnockProp);
    this.btnDeclineEl.addEventListener('mousedown', stopKnockProp);
    this.outgoingInviteBarEl.addEventListener('pointerdown', stopKnockProp);
    this.outgoingInviteBarEl.addEventListener('mousedown', stopKnockProp);
    this.btnCancelOutgoingInviteEl.addEventListener('pointerdown', stopKnockProp);
    this.btnCancelOutgoingInviteEl.addEventListener('mousedown', stopKnockProp);
    this.btnCancelOutgoingInviteEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.outgoingInvite) {
        this.cancelOutgoingInvite();
      } else if (this.outgoingKnock) {
        this.cancelOutgoingKnock();
      }
    });
    this.knockTitleEl.style.cursor = 'pointer';
    this.knockTitleEl.addEventListener('click', (e) => {
      if (!this.pendingFriendReqCard) return;
      e.stopPropagation();
      this.host.onOpenVisitMenu?.();
    });
    this.btnAcceptEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.pendingPianoInvite) this.acceptPianoInvite();
      else if (this.pendingGameInvite) this.acceptGameInvite();
      else if (this.pendingPluginInvite) void this.acceptPluginInvite();
      else if (this.pendingFriendReqCard) this.acceptIncomingFriendRequestCard();
      else this.acceptPendingKnock();
    });
    this.btnDeclineEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.pendingPianoInvite) this.declinePianoInvite();
      else if (this.pendingGameInvite) this.declineGameInvite();
      else if (this.pendingPluginInvite) this.declinePluginInvite();
      else if (this.pendingFriendReqCard) this.declineIncomingFriendRequestCard();
      else this.declinePendingKnock();
    });

    // Hover capsule buttons (unified 1:1 parity between Host Cat & Guest Cat!)
    this.btnPoseEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePosePopover(!this.poseOpen);
    });
    this.btnPropEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePropPopover(!this.propOpen);
    });
    document.getElementById('btn-visit-pill-toys')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleToyPopover(!this.toysOpen);
    });
    document.getElementById('btn-visit-pill-chat')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleChatPopover(!this.chatOpen);
    });
    document.getElementById('btn-visit-pill-leave')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.exitVisit(true);
    });

    // Pose popover actions
    this.btnPoseCoTypeEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePosePopover(false);
      this.setGuestDockMode(this.guestDockMode === 'co-type' ? 'beside' : 'co-type');
    });
    this.btnPoseStackEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePosePopover(false);
      this.setGuestDockMode(this.guestDockMode === 'stack' ? 'beside' : 'stack');
    });
    this.btnPoseBesideEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePosePopover(false);
      this.setGuestDockMode('beside');
    });
    this.btnPoseFreeEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePosePopover(false);
      this.setGuestDockMode('free');
    });

    // Prop popover actions
    document.querySelectorAll<HTMLButtonElement>('#visit-prop-grid [data-vh-prop]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.togglePropPopover(false);
        this.setDisplayedGuestPropFromHost(normalizeVisitGuestProp(btn.dataset.vhProp));
      });
    });

    // Stranger preset bubble & friend request actions inside host chat popover
    document.querySelectorAll<HTMLButtonElement>('#visit-chat-preset-grid [data-vh-preset]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const presetId = btn.dataset.vhPreset || '';
        this.toggleChatPopover(false);
        if (presetId) this.sendPresetBubble(presetId);
      });
    });
    this.btnChatReqFriendEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.room?.friendState === 'received') {
        this.replyFriendRequest(true);
      } else {
        this.sendFriendRequest();
      }
      this.syncHostHoverPillUI();
    });

    // Co-op Game Invite & Snapshot Popover buttons
    document.getElementById('btn-game-fishing')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleToyPopover(false);
      this.inviteOrOpenCoopGame('fishing');
    });
    document.getElementById('btn-game-cafe')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleToyPopover(false);
      this.inviteOrOpenCoopGame('cafe');
    });
    document.getElementById('btn-game-piano')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleToyPopover(false);
      this.togglePianoInvitePopover(true);
    });
    document.getElementById('btn-toy-snap')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleToyPopover(false);
      void this.capturePolaroidSnapshot();
    });

    // Focus stop / Polaroid save & close / Sticky note dismiss
    document.getElementById('btn-visit-focus-stop')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.stopFocusPomodoro(true);
    });
    document.getElementById('btn-visit-polaroid-save')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.lastPolaroidDataUrl) return;
      const a = document.createElement('a');
      a.href = this.lastPolaroidDataUrl;
      const d = new Date();
      a.download = `KuroCat-Duet-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.png`;
      a.click();
    });
    document.getElementById('btn-visit-polaroid-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hidePolaroidToast();
    });
    document.getElementById('btn-visit-sticky-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dismissStickyNote();
    });

    // Sticky note composer gifts & send
    document.getElementById('visit-note-gifts')?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-gift]');
      if (!btn || !btn.dataset.gift) return;
      e.stopPropagation();
      this.selectedNoteGift = btn.dataset.gift;
      document.querySelectorAll('#visit-note-gifts .vnp-gift').forEach((el) => {
        el.classList.toggle('active', el === btn);
      });
    });
    document.getElementById('btn-visit-note-send')?.addEventListener('mousedown', (e) => {
      e.preventDefault();
    });
    document.getElementById('btn-visit-note-send')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.submitStickyNote();
    });
    this.noteInputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        this.submitStickyNote();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.toggleNotePopover(false);
      }
    });

    // Bubble chat input & local chat history drawer controls
    const keepChatFocus = (e: MouseEvent) => {
      e.preventDefault();
    };
    this.chatHistoryListEl?.addEventListener('mousedown', keepChatFocus);
    this.coopChatHistoryListEl?.addEventListener('mousedown', keepChatFocus);
    this.btnChatSaveToggleEl?.addEventListener('mousedown', keepChatFocus);
    this.btnChatSaveToggleEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      void this.toggleChatHistoryEnabled();
    });
    this.btnChatClearEl?.addEventListener('mousedown', keepChatFocus);
    this.btnChatClearEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      void this.handleChatHistoryClearClick();
    });
    this.btnChatCloseEl?.addEventListener('mousedown', keepChatFocus);
    this.btnChatCloseEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleChatPopover(false);
    });
    this.btnCoopChatSaveToggleEl?.addEventListener('mousedown', keepChatFocus);
    this.btnCoopChatSaveToggleEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      void this.toggleChatHistoryEnabled();
    });
    this.btnCoopChatClearEl?.addEventListener('mousedown', keepChatFocus);
    this.btnCoopChatClearEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      void this.handleChatHistoryClearClick();
    });
    document.getElementById('btn-visit-desk-chat-send')?.addEventListener('mousedown', (e) => {
      e.preventDefault();
    });
    document.getElementById('btn-visit-desk-chat-send')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.submitChatInput();
    });
    this.chatInputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        this.submitChatInput();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.toggleChatPopover(false);
      }
    });
    this.chatInputEl.addEventListener('blur', () => {
      window.setTimeout(() => {
        if (
          this.chatOpen &&
          document.activeElement !== this.chatInputEl &&
          !(document.activeElement instanceof Node && this.chatPopoverEl.contains(document.activeElement))
        ) {
          this.toggleChatPopover(false);
        }
      }, 150);
    });
    window.addEventListener('pointerdown', this.handleDeskChatOutsidePointerDown, true);

    // Unified In-Game Co-op Social Dock listeners (Inline left of volume in Fishing / Cafe / 4K Piano)
    this.coopSocialInlineSlotEl?.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.coopSocialInlineSlotEl?.addEventListener('mousedown', (e) => e.stopPropagation());
    this.btnCoopChatEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleCoopChatPopover(!this.coopChatOpen);
    });
    const handleCoopFriendBtnClick = (e: MouseEvent) => {
      e.stopPropagation();
      this.triggerCoopSocialFriendAction();
    };
    this.btnCoopFriendEl?.addEventListener('click', handleCoopFriendBtnClick);
    this.btnCoopPopoverReqFriendEl?.addEventListener('click', handleCoopFriendBtnClick);
    document.getElementById('btn-coop-fr-accept')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.replyFriendRequest(true);
    });
    document.getElementById('btn-coop-fr-decline')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.replyFriendRequest(false);
    });
    document.querySelectorAll<HTMLButtonElement>('#visit-coop-preset-grid [data-vcs-preset]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const presetId = btn.dataset.vcsPreset || '';
        this.toggleCoopChatPopover(false);
        if (presetId) this.sendPresetBubble(presetId);
      });
    });
    document.getElementById('btn-visit-coop-chat-send')?.addEventListener('mousedown', (e) => {
      e.preventDefault();
    });
    document.getElementById('btn-visit-coop-chat-send')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.submitCoopChatInput();
    });
    this.coopChatInputEl?.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        this.submitCoopChatInput();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.toggleCoopChatPopover(false);
      }
    });
    this.coopChatInputEl?.addEventListener('focus', () => {
      if (this.host.isTauri) {
        void invoke('set_visit_chat_focus', { focused: true }).catch(() => {});
      }
    });
    this.coopChatInputEl?.addEventListener('blur', () => {
      window.setTimeout(() => {
        if (
          this.coopChatOpen &&
          document.activeElement !== this.coopChatInputEl &&
          !(document.activeElement as HTMLElement | null)?.closest('#visit-coop-social-dock') &&
          !(document.activeElement as HTMLElement | null)?.closest('#visit-coop-social-inline')
        ) {
          this.toggleCoopChatPopover(false);
        }
      }, 150);
    });
    window.addEventListener('pointerdown', this.handleCoopSocialOutsidePointerDown, true);

    // Guest cat direct mouse interactions:
    // - Hover rub on head/chin -> authentic native continuous petting + remote sync (`v_pet_move`)!
    // - Single tap on tail -> authentic 老吴 (`triggerTailPokeDemo` + `v_tail`)!
    // - Single tap on nose -> authentic sneeze (`triggerBoopDemo` + `v_boop`)!
    // - Double click on head/body -> WeChat-style physical Pat (`v_pat`)!
    // - Horizontal drag >= 24px -> slide guest cat aside / pull back to shared keyboard!
    this.hitBoxEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      this.wakeHoverPill();
      this.dragState = { startX: e.clientX, moved: false };
      try {
        this.hitBoxEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    });
    this.hitBoxEl.addEventListener('pointermove', (e) => {
      if (this.dragState) {
        const dx = e.clientX - this.dragState.startX;
        if (Math.abs(dx) >= 24 && !this.dragState.moved) {
          this.dragState.moved = true;
          if (this.phase === 'visiting') {
            const outward = this.peekSide === 'right' ? dx > 0 : dx < 0;
            if (outward !== this.guestAside) {
              this.toggleGuestAside();
            }
          }
        }
        return;
      }
      if (this.phase === 'visiting') {
        this.guestEngine3d?.onPointerMove(e.clientX, e.clientY, true, false);
        this.handleGuestHoverPetMove(e.clientX, e.clientY);
        this.broadcastCursorOverGuest(e.clientX, e.clientY);
      }
    });
    this.hitBoxEl.addEventListener('pointerleave', () => {
      this.lastHoverPt = null;
      this.sendCursorLeaveGuest();
    });
    this.hitBoxEl.addEventListener('dblclick', (e) => {
      if (this.phase !== 'visiting') return;
      e.stopPropagation();
      const lastTailAt = this.guestTailPokeTimes[this.guestTailPokeTimes.length - 1] ?? 0;
      if (performance.now() - lastTailAt < 500) return;
      const zone = this.guestEngine3d?.hitTestCatZoneAtClientPoint(e.clientX, e.clientY);
      if (zone !== 'tail' && zone !== 'nose' && zone !== null) {
        this.patGuestCat();
      }
    });
    const endGuestPointer = (e: PointerEvent) => {
      if (!this.dragState) return;
      const wasDrag = this.dragState.moved;
      this.dragState = null;
      try {
        if (this.hitBoxEl.hasPointerCapture(e.pointerId)) {
          this.hitBoxEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      if (!wasDrag) {
        if (this.phase === 'peeking') {
          this.acceptPendingKnock();
        } else if (this.phase === 'visiting') {
          this.handleGuestCatTap(e.clientX, e.clientY);
        }
      }
    };
    this.hitBoxEl.addEventListener('pointerup', endGuestPointer);
    this.hitBoxEl.addEventListener('pointercancel', endGuestPointer);
    this.hitBoxEl.addEventListener('pointerenter', () => this.wakeHoverPill(true));
    this.hitBoxEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.closeAllPopovers();
      this.host.onOpenContextMenu?.();
    });

    const pillInteractiveEls: HTMLElement[] = [
      this.hoverPillEl,
      this.posePopoverEl,
      this.propPopoverEl,
      this.toyPopoverEl,
      this.chatPopoverEl,
      this.notePopoverEl,
      this.pianoInvitePopoverEl,
    ];
    for (const el of pillInteractiveEls) {
      el.addEventListener('pointerdown', stopKnockProp);
      el.addEventListener('mousedown', stopKnockProp);
      el.addEventListener('pointerenter', () => {
        this.hoverPillHovered = true;
        this.wakeHoverPill(true);
      });
      el.addEventListener('pointerleave', () => {
        this.hoverPillHovered = false;
        this.scheduleHoverPillFade();
      });
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.closeAllPopovers();
        this.host.onOpenContextMenu?.();
      });
    }
  }

  /** Stream our live cursor position over friend's cat (~20Hz throttled, normalized to cat visual bounds). */
  private broadcastCursorOverGuest(clientX: number, clientY: number, forcedAct?: string): void {
    if (this.phase !== 'visiting' || !this.room || this.demoMode) return;
    const rect = this.guestCanvasEl.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const bounds = this.guestEngine3d
      ? computeCatVisualBounds(this.guestEngine3d, this.guestCanvasEl)
      : null;
    const nx = bounds
      ? Math.max(-0.25, Math.min(1.35, (clientX - bounds.left) / bounds.width))
      : Math.max(0.02, Math.min(0.99, (clientX - rect.left) / rect.width));
    const ny = bounds
      ? Math.max(-0.20, Math.min(1.20, (clientY - bounds.top) / bounds.height))
      : Math.max(0.05, Math.min(0.95, (clientY - rect.top) / rect.height));
    const zone = this.guestEngine3d?.hitTestCatZoneAtClientPoint(clientX, clientY) ?? null;
    const act =
      forcedAct ??
      (zone === 'head' || zone === 'chin'
        ? 'pet'
        : zone === 'tail' || zone === 'nose'
          ? 'poke'
          : 'hover');
    this.sendThrottledCursorRelay(nx, ny, act, bounds ? 'cat' : 'canvas');
  }

  private sendCursorLeaveGuest(): void {
    if (!this.lastCursorSentNorm) return;
    this.sendCursorOffRelay();
  }

  private showPeerCursorOnHost(
    nx: number,
    ny: number,
    act: string,
    space: 'cat' | 'canvas' = 'canvas',
  ): void {
    if (this.phase !== 'visiting' || this.host.isPianoActive()) return;
    const canvas3d = document.getElementById('pet-canvas-3d') as HTMLCanvasElement | null;
    const canvas2d = document.getElementById('pet-canvas') as HTMLCanvasElement | null;
    const rect3d = canvas3d && !canvas3d.classList.contains('hidden') ? canvas3d.getBoundingClientRect() : null;
    const hostCanvas = rect3d && rect3d.width >= 10 ? canvas3d : canvas2d;
    const hostRect = hostCanvas?.getBoundingClientRect();
    const stageRect = this.layerEl.getBoundingClientRect();
    if (!hostCanvas || !hostRect || hostRect.width < 10 || stageRect.width < 10) return;

    let clientX: number;
    let clientY: number;
    if (space === 'cat') {
      const cx = Math.max(-0.25, Math.min(1.35, nx));
      const cy = Math.max(-0.20, Math.min(1.20, ny));
      const hostEng = this.host.getHostEngine3D();
      const bounds = hostEng ? computeCatVisualBounds(hostEng, hostCanvas) : null;
      if (bounds) {
        clientX = bounds.left + cx * bounds.width;
        clientY = bounds.top + cy * bounds.height;
      } else {
        // 2D fallback cat visual bounds inside #pet-canvas
        const boxW = hostRect.width * 0.48;
        const boxH = hostRect.height * 0.62;
        const boxL = hostRect.left + hostRect.width * 0.24;
        const boxT = hostRect.top + hostRect.height * 0.16;
        clientX = boxL + cx * boxW;
        clientY = boxT + cy * boxH;
      }
    } else {
      const cx = Math.max(0.02, Math.min(0.99, nx));
      const cy = Math.max(0.05, Math.min(0.95, ny));
      clientX = hostRect.left + cx * hostRect.width;
      clientY = hostRect.top + cy * hostRect.height;
    }

    const relLeft = Math.max(8, Math.min(Math.max(8, stageRect.width - 12), clientX - stageRect.left));
    const relTop = Math.max(8, Math.min(Math.max(8, stageRect.height - 12), clientY - stageRect.top));

    this.peerCursorEl.style.left = `${Math.round(relLeft)}px`;
    this.peerCursorEl.style.top = `${Math.round(relTop)}px`;
    this.peerCursorIconEl.textContent = act === 'pet' ? '🤚' : act === 'poke' ? '👉' : '🐾';
    // Never display peer ID/nickname next to the remote cursor — show ONLY the clean icon!
    this.peerCursorTagEl.textContent = '';
    this.peerCursorTagEl.style.display = 'none';
    this.peerCursorEl.classList.remove('hidden', 'is-fading');
    this.peerCursorEl.classList.toggle('is-petting', act === 'pet');
    this.peerCursorEl.classList.toggle('is-poking', act === 'poke');

    // Make our own host cat's eyes track the friend's floating cursor natively!
    this.host.getHostEngine3D()?.onPointerMove(clientX, clientY, true, false);

    if (this.peerCursorFadeTimer !== null) window.clearTimeout(this.peerCursorFadeTimer);
    if (this.peerCursorHideTimer !== null) window.clearTimeout(this.peerCursorHideTimer);
    this.peerCursorFadeTimer = window.setTimeout(() => {
      this.peerCursorEl.classList.add('is-fading');
      this.peerCursorFadeTimer = null;
    }, 1450);
    this.peerCursorHideTimer = window.setTimeout(() => {
      this.peerCursorEl.classList.add('hidden');
      this.peerCursorHideTimer = null;
    }, 1720);
  }

  private hidePeerCursorOnHost(): void {
    if (this.peerCursorFadeTimer !== null) {
      window.clearTimeout(this.peerCursorFadeTimer);
      this.peerCursorFadeTimer = null;
    }
    if (this.peerCursorHideTimer !== null) {
      window.clearTimeout(this.peerCursorHideTimer);
      this.peerCursorHideTimer = null;
    }
    this.peerCursorEl.classList.add('hidden');
    this.peerCursorEl.classList.remove('is-fading', 'is-petting', 'is-poking');
  }

  /** Authentic KuroCat hover-rub petting mirrored seamlessly across the internet! */
  private handleGuestHoverPetMove(clientX: number, clientY: number): void {
    if (!this.guestEngine3d) return;
    if (!this.lastHoverPt) {
      this.lastHoverPt = { x: clientX, y: clientY };
      return;
    }
    const dist = Math.hypot(clientX - this.lastHoverPt.x, clientY - this.lastHoverPt.y);
    if (dist < 6) return;
    this.lastHoverPt = { x: clientX, y: clientY };

    const zone = this.guestEngine3d.hitTestCatZoneAtClientPoint(clientX, clientY);
    if (zone !== 'head' && zone !== 'chin') return;

    const rect = this.guestCanvasEl.getBoundingClientRect();
    const petX = rect.width > 10 ? Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1)) : 0;
    this.guestEngine3d.applyRemotePet(zone, petX);
    this.playPurrBurst(zone === 'chin' ? 'chin' : 'normal', 720);

    this.sendThrottledPetMoveRelay(zone, petX, 110);
  }

  private handleGuestCatTap(clientX: number, clientY: number): void {
    if (!this.guestEngine3d) return;
    const zone = this.guestEngine3d.hitTestCatZoneAtClientPoint(clientX, clientY);
    if (zone === 'tail') {
      this.pokeGuestTail();
      return;
    }
    if (zone === 'nose') {
      this.boopGuestNose();
      return;
    }
    if (zone === 'head' || zone === 'chin' || zone === 'body') {
      this.petGuestCat(zone === 'head' ? 'head' : 'chin');
      return;
    }
    // Generous fallback for clicking the swaying tail tip inside the expanded hit box
    const rect = this.guestCanvasEl.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      const nx = (clientX - rect.left) / rect.width;
      const ny = (clientY - rect.top) / rect.height;
      if (nx >= 0.60 && nx <= 1.04 && ny >= 0.40 && ny <= 0.88) {
        this.pokeGuestTail();
      }
    }
  }

  private pokeGuestTail(): void {
    if (this.phase !== 'visiting' || !this.guestEngine3d) return;
    this.guestEngine3d.triggerTailPokeDemo();
    const now = performance.now();
    this.guestTailPokeTimes = this.guestTailPokeTimes.filter((t) => now - t < 6000);
    this.guestTailPokeTimes.push(now);
    const escalated = this.guestTailPokeTimes.length >= 3;
    if (escalated) {
      this.guestTailPokeTimes = [];
      this.showGuestBubble('💢 喵嗷！别扯我尾巴（老吴警告）！', 2800);
    } else {
      this.showGuestBubble('😾 别戳我尾巴呀！', 2100);
    }
    if (!this.demoMode && this.room) {
      this.client.sendRelay({ t: 'v_tail', escalated });
    }
  }

  private boopGuestNose(): void {
    if (this.phase !== 'visiting' || !this.guestEngine3d) return;
    this.guestEngine3d.triggerBoopDemo();
    this.showGuestBubble('🤧 阿嚏！别点我鼻头~', 2200);
    if (!this.demoMode && this.room) {
      this.client.sendRelay({ t: 'v_boop' });
    }
  }

  private patGuestCat(): void {
    if (this.phase !== 'visiting' || !this.guestEngine3d) return;
    const peerNick = this.room?.peer.nick ?? '好友';
    this.guestEngine3d.applyRemoteTap('body');
    catAudio.playSoftLand();
    this.showGuestBubble(`👋 咦！${this.myNick} 拍了拍我`, 2400);
    this.spawnHearts(true, 3);
    if (!this.demoMode && this.room) {
      this.client.sendRelay({ t: 'v_pat' });
    } else {
      this.showHostBubble(`👋 你拍了拍 ${peerNick} 的小猫头`, 2000);
    }
  }

  // ── 5 Desktop Visit Toys ────────────────────────────────────────────────────

  private feedGuestTreat(): void {
    if (this.phase !== 'visiting' || !this.room) return;
    const flavor = TREAT_FLAVORS[this.treatFlavorIdx % TREAT_FLAVORS.length];
    this.treatFlavorIdx += 1;
    const meta = TREAT_FLAVOR_META[flavor];
    if (this.usesIndependentGuestWindow()) {
      this.emitGuestWindowFx({ kind: 'treat', flavor });
      this.emitGuestWindowFx({ kind: 'bubble', text: `${meta.emoji} 啊呜~ ${meta.label}猫条真香！`, ms: 2800 });
    } else {
      const { guestPct } = this.getCatCenterPcts();
      playTreatStickFx(this.layerEl, flavor, guestPct, this.guestEngine3d);
      this.showGuestBubble(`${meta.emoji} 啊呜~ ${meta.label}猫条真香！`, 2800);
      this.spawnHearts(true, 5);
    }
    if (!this.demoMode) {
      this.client.sendRelay({ t: 'v_treat', flavor });
    }
  }

  private launchSharedYarnBall(broadcast: boolean, forcedDir?: 1 | -1): void {
    if (this.phase !== 'visiting' || this.host.isPianoActive()) return;
    const { hostPct, guestPct } = this.getCatCenterPcts();
    const dir: 1 | -1 = forcedDir ?? (Math.random() < 0.5 ? 1 : -1);
    this.yarnBall.launch(hostPct, guestPct, dir, (side) => {
      const vk = GUEST_CO_VKS[Math.floor(Math.random() * GUEST_CO_VKS.length)];
      if (side === 'host') {
        const h3 = this.host.getHostEngine3D();
        h3?.onKeyDown(vk, false, false, true);
        window.setTimeout(() => h3?.onKeyUp(vk), 95);
      } else {
        this.guestEngine3d?.onKeyDown(vk, false, false, true);
        window.setTimeout(() => this.guestEngine3d?.onKeyUp(vk), 95);
      }
    });
    this.showGuestBubble('🧶 哇红毛线球！我接住了！', 2400);
    this.scheduleHitRectSync();
    if (broadcast && this.room && !this.demoMode) {
      this.client.sendRelay({ t: 'v_yarn', dir });
    }
  }

  private startFocusPomodoro(durationSec: number, broadcast: boolean, startAtServerMs?: number): void {
    this.stopFocusPomodoro(false);
    this.focusActive = true;
    this.lastLocalTypingAt = Date.now();
    this.lastSlackerWarnAt = 0;
    const nowServer = this.getServerNowMs();
    const baseMs = typeof startAtServerMs === 'number' && startAtServerMs > 0 ? startAtServerMs : nowServer;
    this.focusEndAtMs = Date.now() + Math.max(10_000, durationSec * 1000 - Math.max(0, nowServer - baseMs));

    this.host.getHostEngine3D()?.setHeadphones(true);
    this.guestEngine3d?.setHeadphones(true);
    this.syncIndependentGuestWindow();
    this.focusPillEl.classList.remove('hidden');
    this.showHostBubble('🍅 双猫 25 分钟专注开始！别摸鱼喔', 2800);
    this.host.requestLayoutRefresh();
    this.scheduleHitRectSync();

    const tick = () => {
      if (!this.focusActive) return;
      const remSec = Math.max(0, Math.ceil((this.focusEndAtMs - Date.now()) / 1000));
      const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
      const ss = String(remSec % 60).padStart(2, '0');
      this.focusTextEl.textContent = `🍅 ${mm}:${ss} · 双猫专注中`;
      if (remSec <= 0) {
        this.showHostBubble('🎉 25 分钟双猫专注达成！太棒啦！', 4000);
        this.showGuestBubble('🎉 撒花庆祝！！一起喝口水~', 4000);
        this.spawnHearts(true, 6);
        this.spawnHearts(false, 6);
        catAudio.playAgentNotice('done');
        this.stopFocusPomodoro(false);
      }
    };
    tick();
    this.focusTickTimer = window.setInterval(tick, 1000);

    // Heartbeat & slacker detector (real: >=120s idle; demo: >=14s idle so user can test immediately!)
    const hbMs = this.demoMode ? 5000 : 15_000;
    this.focusHbTimer = window.setInterval(() => {
      if (!this.focusActive) return;
      const idleSec = Math.floor((Date.now() - this.lastLocalTypingAt) / 1000);
      if (this.demoMode) {
        if (idleSec >= 14 && Date.now() - this.lastSlackerWarnAt > 20_000) {
          this.lastSlackerWarnAt = Date.now();
          this.showGuestBubble('👀 抓到你摸鱼啦！快回来敲键盘！', 3400);
          catAudio.playAgentNotice('waiting');
        }
      } else if (this.room) {
        this.client.sendRelay({ t: 'v_focus_hb', idleSec });
      }
    }, hbMs);

    if (broadcast && this.room && !this.demoMode) {
      this.client.sendRelay({ t: 'v_focus_start', durationSec, startAtServerMs: nowServer });
    }
  }

  private stopFocusPomodoro(broadcast: boolean): void {
    const wasActive = this.focusActive;
    this.focusActive = false;
    if (this.focusTickTimer !== null) {
      window.clearInterval(this.focusTickTimer);
      this.focusTickTimer = null;
    }
    if (this.focusHbTimer !== null) {
      window.clearInterval(this.focusHbTimer);
      this.focusHbTimer = null;
    }
    this.focusPillEl.classList.add('hidden');
    if (wasActive) {
      this.guestEngine3d?.setHeadphones(false);
      this.syncIndependentGuestWindow();
      this.host.requestLayoutRefresh();
      this.scheduleHitRectSync();
      if (broadcast && this.room && !this.demoMode) {
        this.client.sendRelay({ t: 'v_focus_stop' });
      }
    }
  }

  private async capturePolaroidSnapshot(): Promise<void> {
    if (!this.room) return;
    this.triggerShutterFlash();
    const isPiano = this.host.isPianoActive();
    const captureHost2dCanvas = (): string | null => {
      const c2d = document.getElementById('pet-canvas') as HTMLCanvasElement | null;
      if (!c2d || c2d.width < 2 || c2d.height < 2) return null;
      try {
        return c2d.toDataURL('image/png');
      } catch {
        return null;
      }
    };
    const hostDataUrl = this.host.getHostEngine3D()?.captureFrameDataUrl() ?? captureHost2dCanvas();
    const guestDataUrl = isPiano
      ? this.host.capturePianoDuetGuestFrame()
      : await this.requestIndependentGuestCapture();
    const dir = this.peekSide === 'right' ? 1 : -1;
    const guestShift = this.guestAside ? dir * 56 : dir * 24;
    const hostShift = this.guestAside ? 0 : -dir * 12;

    try {
      const res = await buildDualCatPolaroid({
        hostDataUrl,
        guestDataUrl,
        hostShiftPct: hostShift,
        guestShiftPct: guestShift,
        guestScale: 1,
        isPianoScene: isPiano,
        hostName: this.myNick,
        guestName: this.room.peer.nick,
      });
      this.lastPolaroidDataUrl = res.dataUrl;
      this.polaroidImgEl.src = res.dataUrl;
      this.polaroidTipEl.textContent = res.copied ? '✓ 已复制到剪贴板' : '📸 点击保存 PNG';
      this.polaroidToastEl.classList.remove('hidden');
      this.scheduleHitRectSync();
      if (this.polaroidHideTimer !== null) window.clearTimeout(this.polaroidHideTimer);
      this.polaroidHideTimer = window.setTimeout(() => this.hidePolaroidToast(), 6500);
      if (!this.demoMode) {
        this.client.sendRelay({ t: 'v_snap' });
      }
    } catch {
      this.showHostBubble('⚠️ 合影生成失败，请稍后重试', 2200);
    }
  }

  private triggerShutterFlash(): void {
    this.shutterFlashEl.classList.remove('hidden');
    void this.shutterFlashEl.offsetWidth;
    catAudio.playLampPullClick(true);
    window.setTimeout(() => this.shutterFlashEl.classList.add('hidden'), 420);
  }

  private hidePolaroidToast(): void {
    if (this.polaroidHideTimer !== null) {
      window.clearTimeout(this.polaroidHideTimer);
      this.polaroidHideTimer = null;
    }
    this.polaroidToastEl.classList.add('hidden');
    this.scheduleHitRectSync();
  }

  private submitStickyNote(): void {
    const txt = this.noteInputEl.value.trim().slice(0, 36);
    this.noteInputEl.value = '';
    this.toggleNotePopover(false);
    if (!txt) return;
    const gift = this.selectedNoteGift || '📝';
    if (this.room && !this.demoMode) {
      this.client.sendRelay({ t: 'v_note', text: txt, gift });
      this.lastOutgoingNoteRecordId = this.recordChatMessage('self', 'note', txt, gift);
      this.showHostBubble(`${gift} 已把小纸条贴到 ${this.room.peer.nick} 桌面！`, 2600);
    } else {
      this.lastOutgoingNoteRecordId = this.recordChatMessage('self', 'note', txt, gift);
      // Demo mode: pin immediately onto local desktop so user can see the sticky note live!
      this.pinStickyNote({
        fromNick: this.room?.peer.nick ?? '大橘猫',
        text: txt,
        gift,
        createdAt: Date.now(),
      });
    }
  }

  private pinStickyNote(note: StickyNoteRecord): void {
    this.stickyNote = note;
    savePersistedStickyNote(note);
    this.renderStickyNoteUI();
    catAudio.playAgentNotice('done');
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
  }

  private dismissStickyNote(): void {
    this.stickyNote = null;
    savePersistedStickyNote(null);
    this.stickyNoteEl.classList.add('hidden');
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
  }

  private renderStickyNoteUI(): void {
    if (!this.stickyNote || this.host.isPianoActive()) {
      this.stickyNoteEl.classList.add('hidden');
      return;
    }
    this.stickyFromEl.textContent = `${this.stickyNote.gift} ${this.stickyNote.fromNick} 留了张纸条`;
    this.stickyTextEl.textContent = this.stickyNote.text;
    this.stickyNoteEl.classList.remove('hidden');
  }

  // ── Menu Bridge & Lifecycle ─────────────────────────────────────────────────

  private bindMenuBridge(): void {
    // Detect Visit drawer open/close in the separate `menu` window without requiring extra menu-side IPC:
    // menuMain persists `kurocat_interact_collapsed_v5` whenever a user toggles the Visit card.
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (ev) => {
        if (ev.key !== INTERACT_COLLAPSED_STORAGE_KEY) return;
        const wasExpanded = parseVisitDrawerExpanded(ev.oldValue);
        const isExpanded = parseVisitDrawerExpanded(ev.newValue);
        if (isExpanded && !wasExpanded) {
          this.visitMenuOpen = true;
          this.syncConnectionLifecycle();
          this.broadcastState();
        } else if (!isExpanded && wasExpanded) {
          this.visitMenuOpen = false;
          this.syncConnectionLifecycle();
        }
      });
    }

    if (this.host.isTauri && !this.host.externalTauriCmdBridge) {
      void listen<VisitMenuCommand>(VISIT_EVENT_CMD, (ev) => this.handleMenuCommand(ev.payload)).catch(() => {});
    }
    if (typeof BroadcastChannel !== 'undefined') {
      this.bridgeChannel = new BroadcastChannel('kurocat-visit-bridge');
      this.bridgeChannel.onmessage = (ev) => {
        const msg = ev.data as { type?: string; payload?: VisitMenuCommand } | null;
        if (msg?.type === 'cmd') this.handleMenuCommand(msg.payload);
      };
    }
  }

  public handleExternalCommand(cmd: unknown): void {
    if (!cmd || typeof cmd !== 'object') return;
    this.handleMenuCommand(cmd as VisitMenuCommand);
  }

  private handleMenuCommand(cmd: VisitMenuCommand | undefined): void {
    if (!cmd || typeof cmd !== 'object') return;
    switch (cmd.action) {
        case 'request-state':
          // Passive snapshot request (also fired on menu boot): NEVER auto-opt-in solo users!
          if (
            this.shouldMaintainConnection() &&
            this.status === 'offline' &&
            !this.client.isConnectedOrConnecting()
          ) {
            this.client.connect();
          }
          this.broadcastState();
          break;
        case 'update-nick':
          this.myNick = saveVisitNick(cmd.nick, this.getHostNameTagFallback());
          this.client.updateProfile(this.myNick, this.myBreed);
          if (this.doorPolicy !== 'dnd') {
            this.ensureConnectedForInteraction();
          }
          this.broadcastState();
          break;
        case 'knock': {
          this.ensureConnectedForInteraction();
          const uid = normalizeUidInput(cmd.targetUid);
          if (!UID_PATTERN.test(uid)) {
            this.clearOutgoingKnock();
            this.lastNotice = '请输入正确的好友 UID（如 KC-7K9M3P2）';
            this.lastNoticeKind = 'error';
            this.broadcastState();
            return;
          }
          if (uid === this.myUid) {
            this.clearOutgoingKnock();
            this.lastNotice = '不能敲自己的 UID，可以点下方「本地试看」体验！';
            this.lastNoticeKind = 'warn';
            this.broadcastState();
            return;
          }
          if (this.status !== 'online') {
            this.clearOutgoingKnock();
            this.lastNotice = '中继还在连接中，请稍等 1 秒后再敲门';
            this.lastNoticeKind = 'error';
            this.broadcastState();
            return;
          }
          this.demoMode = false;
          this.lastCancelledKnock = null;
          const prevKnock = this.outgoingKnock;
          if (prevKnock && prevKnock.targetUid !== uid) {
            this.client.cancelKnock(prevKnock.targetUid);
          }
          const initialNick = this.resolveOutgoingKnockLabel({
            targetUid: uid,
            sentAt: Date.now(),
          });
          this.outgoingKnock = {
            targetUid: uid,
            targetNick: initialNick !== uid ? initialNick : undefined,
            sentAt: Date.now(),
          };
          this.lastNotice = `正在敲 ${initialNick} 的门，等待服务器确认…`;
          this.lastNoticeKind = 'waiting';
          catAudio.playSoftLand();
          this.showOutgoingKnockBar();
          this.armOutgoingKnockTimeout(uid, initialNick);
          this.client.knock(uid, cmd.mode ?? 'desk', this.host.getHostAppearance());
          this.broadcastState();
          break;
        }
        case 'cancel-knock':
          this.cancelOutgoingKnock();
          break;
        case 'match-join':
          this.ensureConnectedForInteraction();
          this.startRandomMatch(cmd.vibe ?? 'any');
          break;
        case 'match-cancel':
          this.cancelRandomMatch();
          break;
        case 'request-match-stats':
          if (this.status === 'online') {
            this.client.requestMatchStats();
          } else if (this.doorPolicy !== 'dnd') {
            this.syncConnectionLifecycle();
          }
          break;
        case 'friend-request':
          this.ensureConnectedForInteraction();
          this.sendFriendRequest();
          break;
        case 'friend-reply':
          this.ensureConnectedForInteraction();
          this.replyFriendRequest(Boolean(cmd.accept));
          break;
        case 'send-preset-bubble':
          this.sendPresetBubble(cmd.presetId);
          break;
        case 'accept':
          if (!this.demoMode) {
            this.ensureConnectedForInteraction();
          }
          this.acceptPendingKnock();
          break;
        case 'decline':
          this.declinePendingKnock();
          break;
        case 'accept-piano-invite':
          this.acceptPianoInvite();
          break;
        case 'decline-piano-invite':
          this.declinePianoInvite();
          break;
        case 'leave':
          this.exitVisit(true);
          break;
        case 'toggle-aside':
          if (this.usesIndependentGuestWindow()) {
            this.setGuestDockMode(this.guestDockMode === 'beside' ? 'free' : 'beside');
          } else {
            this.toggleGuestAside();
          }
          break;
        case 'set-dock-mode':
          this.setGuestDockMode(cmd.mode);
          break;
        case 'set-guest-prop':
          if (this.doorPolicy !== 'dnd') {
            this.ensureConnectedForInteraction();
          }
          this.setMyGuestProp(cmd.prop);
          break;
        case 'set-door-policy':
          this.doorPolicy = saveVisitDoorPolicy(normalizeVisitDoorPolicy(cmd.policy));
          if (this.doorPolicy === 'dnd') {
            if (this.shouldMaintainConnection()) {
              this.client.updateDoorPolicy(
                this.doorPolicy,
                this.savedFriends.map((f) => f.uid),
              );
            } else {
              // Idle DND users drop to 0 server sockets immediately & clear stale online indicators!
              this.savedFriends = this.savedFriends.map((f) => (f.online ? { ...f, online: false } : f));
              this.client.updateDoorPolicy(
                this.doorPolicy,
                this.savedFriends.map((f) => f.uid),
              );
              this.client.disconnect();
            }
          } else {
            this.client.updateDoorPolicy(
              this.doorPolicy,
              this.savedFriends.map((f) => f.uid),
            );
            this.ensureConnectedForInteraction();
          }
          this.broadcastState();
          break;
        case 'save-friend':
          this.savedFriends = upsertSavedFriend(cmd.uid, cmd.remark, cmd.nick, undefined, this.identityScope);
          this.client.updateDoorPolicy(
            this.doorPolicy,
            this.savedFriends.map((f) => f.uid),
          );
          if (this.doorPolicy !== 'dnd') {
            this.ensureConnectedForInteraction();
          }
          this.refreshSavedFriendsStatus();
          this.broadcastState();
          break;
        case 'send-uid-friend-req': {
          this.ensureConnectedForInteraction();
          const targetUid = normalizeUidInput(cmd.targetUid);
          if (!UID_PATTERN.test(targetUid)) {
            this.lastNotice = '请输入正确的好友 UID（如 KC-7K9M3P2）';
            this.lastNoticeKind = 'error';
            this.broadcastState();
            break;
          }
          if (targetUid === this.myUid) {
            this.lastNotice = '不能加自己为好友哦~';
            this.lastNoticeKind = 'warn';
            this.broadcastState();
            break;
          }
          if (this.status !== 'online') {
            this.lastNotice = '中继重连中，请稍候再发送好友申请…';
            this.lastNoticeKind = 'warn';
            this.broadcastState();
            break;
          }
          this.client.sendUidFriendRequest(targetUid, cmd.note ?? '');
          break;
        }
        case 'reply-uid-friend-req':
          this.ensureConnectedForInteraction();
          this.incomingFriendRequests = this.incomingFriendRequests.filter(
            (r) => r.reqId !== cmd.reqId && r.fromUid !== cmd.fromUid,
          );
          this.client.replyUidFriendRequest(cmd.reqId, cmd.fromUid, cmd.accept);
          this.syncFriendRequestCardFromQueue();
          this.broadcastState();
          break;
        case 'clear-notice':
          this.lastNotice = '';
          this.broadcastState();
          break;
        case 'update-friend-remark':
          this.savedFriends = updateFriendRemark(cmd.uid, cmd.remark, this.identityScope);
          if (this.outgoingKnock) {
            this.renderOutgoingInviteBar();
          }
          this.broadcastState();
          break;
        case 'delete-friend':
          this.savedFriends = removeSavedFriend(cmd.uid, this.identityScope);
          this.client.removeUidFriend(cmd.uid);
          this.client.updateDoorPolicy(
            this.doorPolicy,
            this.savedFriends.map((f) => f.uid),
          );
          this.syncConnectionLifecycle();
          this.broadcastState();
          break;
        case 'send-bubble':
          this.sendBubble(cmd.text);
          break;
        case 'pet-guest':
          this.petGuestCat(cmd.kind ?? 'chin');
          break;
        case 'open-piano-coop':
          if (!this.demoMode) {
            this.ensureConnectedForInteraction();
          }
          this.togglePianoInvitePopover(true);
          break;
        case 'invite-coop-skill':
          void this.inviteCoopPluginSkill(cmd);
          break;
        case 'demo-knock':
          this.startLocalDemoKnock(cmd.breed ?? 'orange-tabby', cmd.nick ?? '大橘猫');
          break;
        case 'refresh-friends':
          this.ensureConnectedForInteraction();
          this.refreshSavedFriendsStatus();
          break;
        case 'visit-drawer-open':
          this.visitMenuOpen = true;
          this.syncConnectionLifecycle();
          this.broadcastState();
          break;
        case 'visit-drawer-close':
          this.visitMenuOpen = false;
          this.syncConnectionLifecycle();
          break;
        case 'route-select-pool': {
          const targetPool = this.routeConfig.pools.find((p) => p.id === cmd.poolId);
          if (!targetPool) break;
          if (!targetPool.entries.some((e) => e.enabled)) {
            this.lastNotice = '该线路池暂无可用入口，请先点击「编辑线路」添加地址';
            this.lastNoticeKind = 'warn';
            this.broadcastState();
            break;
          }
          if (this.room && !this.demoMode) {
            this.exitVisit(true);
          }
          if (this.matching) {
            this.cancelRandomMatch();
          }
          this.routeConfig = saveVisitRouteConfig({
            ...this.routeConfig,
            activePoolId: targetPool.id,
          });
          this.syncActivePoolContext(this.shouldMaintainConnection());
          this.lastNotice = `🌐 已切换至「${targetPool.name}」`;
          this.lastNoticeKind = 'info';
          this.broadcastState();
          break;
        }
        case 'route-pin-entry': {
          const activePool = getActiveVisitRoutePool(this.routeConfig);
          const nextPool = { ...activePool, pinnedEntryId: cmd.entryId };
          this.routeConfig = upsertVisitRoutePool(this.routeConfig, nextPool, false);
          this.client.setPinnedEntry(cmd.entryId, {
            reconnectNow: this.shouldMaintainConnection(),
          });
          this.broadcastState();
          break;
        }
        case 'route-probe': {
          void this.client.probeCurrentPool(1800).then((results) => {
            const best = results.find((r) => r.ok);
            if (best) {
              this.lastNotice = best.fallback
                ? `⚡ 线路探测完成（${best.label} 可达）`
                : `⚡ 最快线路：${best.label} (${best.rttMs}ms)`;
              this.lastNoticeKind = 'ok';
              const activePool = getActiveVisitRoutePool(this.routeConfig);
              if (
                !activePool.pinnedEntryId &&
                this.status !== 'online' &&
                !this.room &&
                this.shouldMaintainConnection()
              ) {
                this.syncActivePoolContext(true);
              }
            } else {
              this.lastNotice = '⚠️ 当前服务池暂无可达入口，请检查网络或地址';
              this.lastNoticeKind = 'warn';
            }
            this.broadcastState();
          });
          break;
        }
        case 'route-save-pool': {
          const prevActiveId = this.routeConfig.activePoolId;
          const prevActiveScope = this.identityScope;
          const existingPool = this.routeConfig.pools.find((p) => p.id === cmd.pool.id);
          const nextPool: VisitRoutePool = { ...cmd.pool };
          const keyMode = cmd.keyMode ?? (nextPool.accessKey !== undefined ? 'set' : 'keep');
          if (keyMode === 'clear') {
            delete nextPool.accessKey;
          } else if (keyMode === 'keep') {
            if (existingPool?.accessKey) nextPool.accessKey = existingPool.accessKey;
            else delete nextPool.accessKey;
          }
          const activate = cmd.activate !== false;
          this.routeConfig = upsertVisitRoutePool(this.routeConfig, nextPool, activate);
          const nextActive = getActiveVisitRoutePool(this.routeConfig);
          const nextScope = getPoolIdentityScope(nextActive);
          if (nextActive.id === cmd.pool.id || nextActive.id !== prevActiveId || nextScope !== prevActiveScope) {
            if (this.room && !this.demoMode && (nextActive.id !== prevActiveId || nextScope !== prevActiveScope)) {
              this.exitVisit(true);
            }
            if (this.matching && (nextActive.id !== prevActiveId || nextScope !== prevActiveScope)) {
              this.cancelRandomMatch();
            }
            this.syncActivePoolContext(this.shouldMaintainConnection());
          }
          this.lastNotice = `✓ 已保存「${cmd.pool.name}」线路配置`;
          this.lastNoticeKind = 'ok';
          this.broadcastState();
          break;
        }
        case 'route-delete-pool': {
          if (cmd.poolId === OFFICIAL_POOL_ID || cmd.poolId === SELF_HOSTED_POOL_ID) break;
          const wasActive = this.routeConfig.activePoolId === cmd.poolId;
          if (wasActive && this.room && !this.demoMode) {
            this.exitVisit(true);
          }
          if (wasActive && this.matching) {
            this.cancelRandomMatch();
          }
          this.routeConfig = deleteVisitRoutePool(this.routeConfig, cmd.poolId);
          if (wasActive) {
            this.syncActivePoolContext(this.shouldMaintainConnection());
          }
          this.broadcastState();
          break;
        }
        case 'route-copy-share': {
          const targetPool = cmd.poolId
            ? this.routeConfig.pools.find((p) => p.id === cmd.poolId)
            : getActiveVisitRoutePool(this.routeConfig);
          if (!targetPool || !targetPool.entries.some((e) => e.enabled)) {
            this.lastNotice = '当前服务池暂无可分享的线路入口';
            this.lastNoticeKind = 'warn';
            this.broadcastState();
            break;
          }
          const includeAccessKey = Boolean(cmd.includeKey);
          const code = encodeRoutePoolShareCode(targetPool, { includeAccessKey });
          void copyTextToClipboard(code).then((ok) => {
            this.lastNotice = ok
              ? includeAccessKey
                ? `✓ 已复制「${targetPool.name}」分享码（含访问密钥，请仅发给可信好友）`
                : `✓ 已复制「${targetPool.name}」分享码（不含访问密钥）`
              : '复制分享码失败，请重试';
            this.lastNoticeKind = ok ? 'ok' : 'error';
            this.broadcastState();
          });
          break;
        }
        case 'route-import-share': {
          const decoded = decodeRoutePoolShareCode(cmd.code);
          if (!decoded.ok) {
            this.lastNotice = `⚠️ ${decoded.error}`;
            this.lastNoticeKind = 'error';
            this.broadcastState();
            break;
          }
          const importedHosts = extractPoolHostSet(decoded.pool.entries);
          const matchingSelfPool = this.routeConfig.pools.find((p) => {
            if (p.kind !== 'self-hosted' || p.entries.length === 0) return false;
            const existingUrls = new Set(p.entries.map((e) => e.wsUrl));
            const importedUrls = decoded.pool.entries.map((e) => e.wsUrl);
            return existingUrls.size === importedUrls.length && importedUrls.every((u) => existingUrls.has(u));
          });
          let targetPool: VisitRoutePool;
          if (matchingSelfPool) {
            targetPool = {
              ...decoded.pool,
              id: matchingSelfPool.id,
              builtin: matchingSelfPool.builtin,
              identityScope: matchingSelfPool.identityScope,
              accessKey: decoded.pool.accessKey ?? matchingSelfPool.accessKey,
            };
          } else {
            const builtinSelf = this.routeConfig.pools.find((p) => p.id === SELF_HOSTED_POOL_ID);
            if (builtinSelf && builtinSelf.entries.length === 0) {
              targetPool = {
                ...decoded.pool,
                id: SELF_HOSTED_POOL_ID,
                builtin: true,
                identityScope: generatePoolIdentityScope(),
              };
            } else {
              targetPool = {
                ...decoded.pool,
                id: createCustomRoutePoolId(this.routeConfig.pools.map((p) => p.id)),
                builtin: false,
                identityScope: generatePoolIdentityScope(),
              };
            }
          }
          if (importedHosts.size > 0 && this.room && !this.demoMode) {
            this.exitVisit(true);
          }
          if (this.matching) {
            this.cancelRandomMatch();
          }
          this.routeConfig = upsertVisitRoutePool(this.routeConfig, targetPool, true);
          this.syncActivePoolContext(this.shouldMaintainConnection());
          this.lastNotice = decoded.pool.accessKey
            ? `✓ 已导入「${targetPool.name}」（${targetPool.entries.length} 条入口，含访问密钥）`
            : `✓ 已导入「${targetPool.name}」（${targetPool.entries.length} 条入口，独立身份隔离）`;
          this.lastNoticeKind = 'ok';
          this.broadcastState();
          break;
        }
        case 'route-reset-defaults': {
          if (this.room && !this.demoMode) {
            this.exitVisit(true);
          }
          if (this.matching) {
            this.cancelRandomMatch();
          }
          this.routeConfig = resetVisitRouteConfig();
          this.syncActivePoolContext(this.shouldMaintainConnection());
          this.lastNotice = '已恢复默认联机线路配置';
          this.lastNoticeKind = 'info';
          this.broadcastState();
          break;
        }
        default:
          break;
      }
  }

  private syncActivePoolContext(reconnectNow: boolean): void {
    const activePool = getActiveVisitRoutePool(this.routeConfig);
    const nextScope = getPoolIdentityScope(activePool);
    const scopeChanged = nextScope !== this.identityScope;
    if (scopeChanged) {
      this.identityScope = nextScope;
      this.myUid = getOrCreateVisitUid(nextScope);
      this.myToken = getOrCreateVisitToken(nextScope);
      this.recentFriends = getRecentFriends(nextScope);
      this.savedFriends = getSavedFriends(nextScope);
      this.incomingFriendRequests = [];
      this.syncFriendRequestCardFromQueue();
      this.resetSessionChatHistory();
      this.uidFriendReqSentRoomId = null;
    } else {
      this.savedFriends = this.savedFriends.map((f) => (f.online ? { ...f, online: false } : f));
    }
    this.client.setRoutePool(activePool, {
      reconnectNow,
      identity: {
        uid: this.myUid,
        token: this.myToken,
        friendUids: this.savedFriends.map((f) => f.uid),
      },
    });
  }

  public startLocalDemoKnock(breed = 'orange-tabby', nick = '大橘猫'): void {
    this.stopDemoTimers();
    this.demoMode = true;
    this.peerAppearance = null;
    this.clearPeerCustomPartsState();
    const demoKnock: VisitIncomingKnock = {
      fromUid: 'KC-8M8K8P8',
      fromNick: nick,
      fromBreed: breed,
      mode: 'desk',
    };
    this.enterPeekingKnock(demoKnock, true);
  }

  private resolveSkinByBreed(breed: string): CatSkinConfig {
    return (
      this.host.findLocalSkin(breed) ??
      BUILTIN_WEB_CATS.find((c) => c.id === breed) ??
      BUILTIN_WEB_CATS.find((c) => c.id === 'orange-tabby') ??
      BUILTIN_WEB_CATS[0]
    );
  }

  private cancelGuestEngineIdleReclaim(): void {
    if (this.guestEngineIdleDisposeTimer !== null) {
      window.clearTimeout(this.guestEngineIdleDisposeTimer);
      this.guestEngineIdleDisposeTimer = null;
    }
  }

  private cancelPendingGuestPeekBuild(): void {
    this.guestPeekBuildSeq += 1;
    this.guestPeekCompiling = false;
    if (this.guestPeekBuildRaf) {
      cancelAnimationFrame(this.guestPeekBuildRaf);
      this.guestPeekBuildRaf = 0;
    }
  }

  private ensureGuestEngine(
    breed: string,
    nick: string,
    opts?: { skipCompanion?: boolean },
  ): KuroCatEngine3D | null {
    this.cancelGuestEngineIdleReclaim();
    const useIndependentWin = this.isIndependentGuestWindowAllowed();
    if (!this.guestEngine3d) {
      // When independent `visit-guest` window is active, embedded `guestEngine3d` is ONLY used for
      // edge peeking, so skip building the heavy 70+ keycap 3D desk peripherals!
      // When embedded visiting is active (Web, Win7 ULW, Kylin/UOS), keep desk/companion enabled.
      const skipDesk = useIndependentWin;
      try {
        this.guestEngine3d = new KuroCatEngine3D(this.guestCanvasEl, {
          embedded: true,
          skipDesk,
          maxDprCap: 1.25,
        });
        this.guestEngine3d.showKeyBubbles = false;
        this.guestEngine3d.setTailKeyConfig('off', []);
        this.guestEngine3d.setKnittingSuppressed(true);
        this.guestEngine3d.setOnCustomCharacterLoaded(() => {
          this.notifyGuestSkinReadyForAvatars();
        });
        this.guestAppearanceCtrl = new VisitAppearance3DController(this.guestEngine3d);
      } catch (err) {
        console.warn('[desktopVisit] WebGL guest engine init failed:', err);
        this.guestEngine3d = null;
        this.guestAppearanceCtrl = null;
        return null;
      }
    }
    if (!opts?.skipCompanion && !useIndependentWin && !this.guestCompanion3d) {
      this.guestCompanion3d = new GuestCompanionStage(this.guestEngine3d);
      this.guestCompanion3d.setPropMode(this.peerGuestProp);
      this.guestCompanion3d.setActivity('idle');
    }
    this.applyGuestSkin(breed, nick);
    return this.guestEngine3d;
  }

  private parkGuestEngineIdle(reclaimDelayMs = 90_000): void {
    this.cancelPendingGuestPeekBuild();
    this.clearCoopRemoteExitFailsafeTimer();
    if (this.guestCompanionRaf) {
      cancelAnimationFrame(this.guestCompanionRaf);
      this.guestCompanionRaf = 0;
    }
    if (this.guestCompanion3d) {
      this.guestCompanion3d.setActive(false);
    }
    this.guestCanvasEl.classList.add('hidden');
    this.guestCanvasEl.style.transition = '';
    this.guestCanvasEl.style.opacity = '';
    if (!this.guestEngine3d) return;

    this.guestEngine3d.stop();
    // Release heavy peer Plaza GLB/sprite textures immediately while keeping the base WebGL context warm
    if (this.guestAppearanceCtrl) {
      this.lastEmbeddedGuestAppearanceKey = '';
      this.guestAppearanceCtrl.apply(null, {
        fallbackSkin: this.resolveSkinByBreed('black'),
        fallbackNick: '',
        fallbackCollar: 'none',
        fallbackTagMaterial: 'silver',
      });
    }
    this.cancelGuestEngineIdleReclaim();
    this.guestEngineIdleDisposeTimer = window.setTimeout(() => {
      this.guestEngineIdleDisposeTimer = null;
      if (this.phase === 'idle' && !this.pendingKnock && !this.room) {
        this.disposeGuestEngine();
      }
    }, reclaimDelayMs);
  }

  private applyGuestSkin(breed?: string, nick?: string): void {
    if (!this.guestEngine3d) return;
    if (!this.guestAppearanceCtrl) {
      this.guestAppearanceCtrl = new VisitAppearance3DController(this.guestEngine3d);
    }
    const isPeeking = this.phase === 'peeking';
    const targetAppearance = isPeeking ? this.pendingKnockAppearance : this.peerAppearance;
    const resolvedBreed = isPeeking
      ? (breed ?? this.pendingKnock?.fromBreed ?? 'orange-tabby')
      : (breed ?? this.room?.peer.breed ?? this.pendingKnock?.fromBreed ?? 'orange-tabby');
    const resolvedNick = isPeeking
      ? (nick ?? this.pendingKnock?.fromNick ?? '好友猫')
      : (nick ?? this.room?.peer.nick ?? this.pendingKnock?.fromNick ?? '好友猫');
    const matchedParts = isPeeking ? null : this.getMatchedPeerCustomParts3D();
    const partsSig = matchedParts
      ? `${Object.keys(matchedParts).sort().join(',')}:${Object.values(matchedParts).reduce(
          (acc, p) => acc + (p?.croppedDataUrl?.length || 0) + (p?.keepDynamicFace ? 1 : 0),
          0,
        )}`
      : 'none';
    const key = `${isPeeking ? 'peek' : 'room'}|${resolvedBreed}|${resolvedNick}|${this.focusActive ? 1 : 0}|${partsSig}|${JSON.stringify(targetAppearance ?? null)}`;
    if (key === this.lastEmbeddedGuestAppearanceKey) return;
    this.lastEmbeddedGuestAppearanceKey = key;
    this.guestAppearanceCtrl.apply(targetAppearance, {
      fallbackSkin: this.resolveSkinByBreed(resolvedBreed),
      fallbackNick: resolvedNick,
      fallbackCollar: resolvedBreed === 'orange-tabby' ? 'pink' : 'blue',
      fallbackTagMaterial: 'gold',
      forceHeadset: !isPeeking && this.focusActive,
      overrideCustomParts3D: matchedParts,
      onPlazaPartsMissing: isPeeking
        ? undefined
        : ({ skinId, shortCode }) => {
            this.requestPeerSkinParts(skinId, shortCode);
          },
    });
  }

  private disposeGuestEngine(): void {
    this.lastEmbeddedGuestAppearanceKey = '';
    this.cancelGuestEngineIdleReclaim();
    this.cancelPendingGuestPeekBuild();
    this.clearCoopRemoteExitFailsafeTimer();
    if (this.guestCompanionRaf) {
      cancelAnimationFrame(this.guestCompanionRaf);
      this.guestCompanionRaf = 0;
    }
    if (this.guestCompanion3d) {
      this.guestCompanion3d.dispose();
      this.guestCompanion3d = null;
    }
    if (this.guestAppearanceCtrl) {
      this.guestAppearanceCtrl.dispose();
      this.guestAppearanceCtrl = null;
    }
    if (this.guestEngine3d) {
      this.guestEngine3d.stop();
      disposeCatDeskOccluderCache(this.guestEngine3d);
      this.guestEngine3d.dispose();
      this.guestEngine3d = null;
      // KuroCatEngine3D.dispose() calls renderer.forceContextLoss(), which turns a reused <canvas>
      // into Chromium's opaque white "☹" context-lost box. Swap in a clean hidden canvas node!
      const fresh = document.createElement('canvas');
      fresh.id = 'visit-guest-canvas';
      fresh.className = 'visit-guest-canvas hidden';
      this.guestCanvasEl.replaceWith(fresh);
      this.guestCanvasEl = fresh;
    } else {
      this.guestCanvasEl.classList.add('hidden');
    }
  }

  private enterPeekingKnock(knock: VisitIncomingKnock, isDemo: boolean): void {
    const incomingKnockApp = sanitizeIncomingAppearance(knock.fromAppearance);
    // Already hanging out with peer A: keep A's room, appearance, custom 3D parts, pose & guest window
    // 100% untouched! Only show the knock notification card above the host cat so declining ("下次")
    // or cancellation never overwrites A's outfit with B's.
    if (this.room && !isDemo) {
      this.pendingKnock = knock;
      this.pendingKnockAppearance = incomingKnockApp;
      this.pendingPianoInvite = null;
      this.pendingGameInvite = null;
      this.pendingPluginInvite = null;
      this.pendingFriendReqCard = null;
      this.knockTitleEl.textContent = `🚪 ${knock.fromNick} 来敲门啦！`;
      this.btnAcceptEl.textContent = '🐾 开门';
      this.btnDeclineEl.textContent = '下次';
      this.knockCardEl.classList.remove('hidden');
      catAudio.playAgentNotice('done');
      this.host.requestLayoutRefresh();
      this.onStageLayoutUpdated();
      this.syncMainPriorityOnTop();
      this.broadcastState();
      return;
    }

    this.cancelPendingGuestPeekBuild();
    this.cancelGuestEngineIdleReclaim();
    this.clearOutgoingInvite(false);
    this.clearPeerCustomPartsState();
    this.pendingKnock = knock;
    this.pendingKnockAppearance = incomingKnockApp;
    this.pendingPianoInvite = null;
    this.pendingGameInvite = null;
    this.pendingPluginInvite = null;
    this.pendingFriendReqCard = null;
    this.peerAppearance = null;
    this.phase = 'peeking';
    this.demoMode = isDemo;
    this.guestAside = false;
    this.syncHostKnittingSuppression();

    if (this.guestEngine3d && this.guestEngine3d.isContextLost()) {
      this.disposeGuestEngine();
    }
    const alreadyWarm = Boolean(this.guestEngine3d && !this.guestEngine3d.isContextLost());

    // Frame 0: reveal knock card + play chime + expand headroom immediately (< 2ms, zero WebGL stall!)
    this.layerEl.dataset.phase = 'peeking';
    this.layerEl.classList.remove('hidden');
    this.knockTitleEl.textContent = `🚪 ${knock.fromNick} 探头来敲门啦！`;
    this.btnAcceptEl.textContent = '🐾 开门';
    this.btnDeclineEl.textContent = '下次';
    this.knockCardEl.classList.remove('hidden');
    this.hitBoxEl.classList.remove('hidden');
    this.hoverPillEl.classList.add('hidden');
    this.closeAllPopovers();
    catAudio.playAgentNotice('done');

    if (alreadyWarm) {
      this.guestPeekCompiling = false;
      const eng = this.ensureGuestEngine(knock.fromBreed, knock.fromNick, { skipCompanion: true });
      if (eng) {
        setCatDeskRenderMode(eng, 'hidden');
        eng.setPeekEdge(this.peekSide);
        this.guestCanvasEl.style.transition = '';
        this.guestCanvasEl.style.opacity = '';
        this.guestCanvasEl.classList.remove('hidden');
        this.peekSeamEl.classList.remove('hidden');
        eng.start();
      }
    } else {
      // Cold first knock: use double-rAF so Frame 0 commits & presents `#visit-knock-card`
      // cleanly BEFORE creating the lightweight desk-free WebGL2 peek engine, then compile
      // shaders asynchronously off-thread via `compileAsync()` before fading in!
      this.guestPeekCompiling = true;
      this.guestCanvasEl.classList.add('hidden');
      this.peekSeamEl.classList.add('hidden');
      const seq = ++this.guestPeekBuildSeq;
      this.guestPeekBuildRaf = requestAnimationFrame(() => {
        if (seq !== this.guestPeekBuildSeq) return;
        if (this.phase !== 'peeking' || !this.pendingKnock) {
          this.guestPeekBuildRaf = 0;
          this.guestPeekCompiling = false;
          return;
        }
        this.guestPeekBuildRaf = requestAnimationFrame(() => {
          if (seq !== this.guestPeekBuildSeq) return;
          this.guestPeekBuildRaf = 0;
          if (this.phase !== 'peeking' || !this.pendingKnock) {
            this.guestPeekCompiling = false;
            return;
          }
          const eng = this.ensureGuestEngine(knock.fromBreed, knock.fromNick, { skipCompanion: true });
          if (!eng) {
            this.guestPeekCompiling = false;
            return;
          }
          setCatDeskRenderMode(eng, 'hidden');
          eng.setPeekEdge(this.peekSide);
          void eng.precompileAsync().then(() => {
            if (seq !== this.guestPeekBuildSeq) return;
            if (this.phase !== 'peeking' || !this.pendingKnock) {
              this.guestPeekCompiling = false;
              return;
            }
            if (!this.guestEngine3d) {
              this.guestPeekCompiling = false;
              return;
            }
            this.guestPeekCompiling = false;
            this.guestCanvasEl.style.transition = 'opacity 180ms ease-out';
            this.guestCanvasEl.style.opacity = '0';
            this.guestCanvasEl.classList.remove('hidden');
            this.peekSeamEl.classList.remove('hidden');
            this.onStageLayoutUpdated();
            requestAnimationFrame(() => {
              if (seq !== this.guestPeekBuildSeq || this.phase !== 'peeking') return;
              this.guestCanvasEl.style.opacity = '';
              this.startKnockHopLoop();
            });
          });
        });
      });
    }

    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    if (alreadyWarm) {
      this.startKnockHopLoop();
    }
    this.broadcastState();
  }

  private startKnockHopLoop(): void {
    this.stopKnockHopLoop();
    const doHop = () => {
      if (this.phase !== 'peeking' || !this.guestEngine3d) return;
      // Aim peeking guest cat's eyes INWARD straight toward host cat & gently poke inward on each knock beat!
      const r = this.guestCanvasEl.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) {
        const px = r.left + r.width * (this.peekSide === 'right' ? 0.08 : 0.92);
        const py = r.top + r.height * 0.46;
        this.guestEngine3d.onPointerMove(px, py, true, false);
      }
      this.guestCanvasEl.classList.remove('is-knock-hop');
      void this.guestCanvasEl.offsetWidth;
      this.guestCanvasEl.classList.add('is-knock-hop');
    };
    doHop();
    this.knockHopTimer = window.setInterval(doHop, 1400);
  }

  private stopKnockHopLoop(): void {
    if (this.knockHopTimer !== null) {
      window.clearInterval(this.knockHopTimer);
      this.knockHopTimer = null;
    }
    this.guestCanvasEl.classList.remove('is-knock-hop');
  }

  private acceptPendingKnock(): void {
    if (!this.pendingKnock) return;
    const knock = this.pendingKnock;
    this.stopKnockHopLoop();
    if (this.demoMode) {
      this.peerAppearance = this.pendingKnockAppearance;
      const demoRoom: VisitRoomState = {
        roomId: 'demo-local',
        role: 'host',
        mode: 'desk',
        peer: {
          uid: knock.fromUid,
          nick: knock.fromNick,
          breed: knock.fromBreed,
        },
      };
      this.enterVisitingRoom(demoRoom, true);
      return;
    }
    this.client.replyKnock(knock.fromUid, true, knock.mode);
  }

  private declinePendingKnock(): void {
    const knock = this.pendingKnock;
    this.stopKnockHopLoop();
    if (knock && !this.demoMode) {
      this.client.replyKnock(knock.fromUid, false, knock.mode);
    }
    this.pendingKnock = null;
    this.pendingKnockAppearance = null;
    document.body.classList.remove('visit-knock-priority');
    if (!this.room) {
      this.exitVisit(false);
    } else {
      this.cancelPendingGuestPeekBuild();
      this.knockCardEl.classList.add('hidden');
      if (this.phase === 'peeking') {
        this.phase = 'visiting';
        this.layerEl.dataset.phase = 'visiting';
        this.peekSeamEl.classList.add('hidden');
        if (this.isIndependentGuestWindowAllowed()) {
          this.parkGuestEngineIdle();
        } else {
          this.guestCanvasEl.style.transition = '';
          this.guestCanvasEl.style.opacity = '';
          if (this.guestEngine3d) {
            this.guestEngine3d.setPeekEdge('none');
            setCatDeskRenderMode(this.guestEngine3d, this.guestAside ? 'hidden' : 'occluder');
            this.applyGuestSkin(this.room.peer.breed, this.room.peer.nick);
          }
        }
      }
      this.host.requestLayoutRefresh();
      this.onStageLayoutUpdated();
      this.syncMainPriorityOnTop();
      this.broadcastState();
    }
  }

  private showIncomingPianoInvite(invite: VisitPianoInvite): void {
    this.pendingFriendReqCard = null;
    this.pendingGameInvite = null;
    this.pendingPluginInvite = null;
    const section: PianoCoopSection = invite.section === 'full' ? 'full' : 'highlight';
    this.pendingPianoInvite = { ...invite, section };
    const lanesLabel = formatPianoLanesLabel(invite.lanes);
    const sectionLabel = formatPianoSectionLabel(section);
    this.knockTitleEl.textContent = `🎹 ${invite.fromNick} · 邀请合奏《${invite.pieceTitle}》(${lanesLabel}·${sectionLabel})`;
    this.btnAcceptEl.textContent = '🎹 接受开弹';
    this.btnDeclineEl.textContent = '稍后';
    this.knockCardEl.classList.remove('hidden');
    this.syncMainPriorityOnTop();
    catAudio.playAgentNotice('done');
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  private acceptPianoInvite(): void {
    const invite = this.pendingPianoInvite;
    this.pendingPianoInvite = null;
    this.clearOutgoingInvite(Boolean(this.outgoingInvite && this.outgoingInvite.kind !== 'piano'));
    document.body.classList.remove('visit-knock-priority');
    this.knockCardEl.classList.add('hidden');
    this.syncMainPriorityOnTop();
    if (!invite || !this.room) return;
    const resolvedPieceKey = normalizePianoPieceKey(invite.pieceKey);
    const section: PianoCoopSection = invite.section === 'full' ? 'full' : 'highlight';
    if (!this.demoMode) {
      this.client.refreshClockSync();
      this.client.sendRelay({
        t: 'p_invite_reply',
        accept: true,
        pieceKey: resolvedPieceKey,
        pieceTitle: invite.pieceTitle,
        lanes: invite.lanes,
        difficulty: invite.difficulty,
        section,
      });
    }
    this.host.onRequestOpenPianoCoop({
      peer: this.room.peer,
      role: this.room.role,
      demoMode: this.demoMode,
      pieceKey: resolvedPieceKey,
      difficulty: invite.difficulty,
      lanes: invite.lanes,
      section,
      waitForSyncStart: !this.demoMode,
    });
    this.scheduleHitRectSync();
    this.broadcastState();
  }

  private declinePianoInvite(): void {
    const invite = this.pendingPianoInvite;
    this.pendingPianoInvite = null;
    document.body.classList.remove('visit-knock-priority');
    this.knockCardEl.classList.add('hidden');
    this.syncMainPriorityOnTop();
    if (invite && this.room && !this.demoMode) {
      this.client.sendRelay({
        t: 'p_invite_reply',
        accept: false,
        pieceKey: invite.pieceKey,
        pieceTitle: invite.pieceTitle,
      });
    }
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  private showIncomingFriendRequestCard(req: VisitIncomingFriendRequest): void {
    // Do not interrupt an active knock, piano invite, game invite, or plugin invite card
    if (this.pendingKnock || this.pendingPianoInvite || this.pendingGameInvite || this.pendingPluginInvite) {
      this.showHostBubble(`💌 ${req.fromNick} 申请加你为好友，可到联机面板查看`, 4200);
      return;
    }
    this.pendingFriendReqCard = req;
    const extra = this.incomingFriendRequests.length > 1 ? ` (+${this.incomingFriendRequests.length - 1})` : '';
    this.knockTitleEl.textContent = `💌 ${req.fromNick} 申请加你为好友${extra}`;
    this.btnAcceptEl.textContent = '✅ 接受';
    this.btnDeclineEl.textContent = '拒绝';
    this.knockCardEl.classList.remove('hidden');
    this.syncMainPriorityOnTop();
    catAudio.playAgentNotice('done');
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
  }

  private syncFriendRequestCardFromQueue(): void {
    if (!this.pendingFriendReqCard) return;
    const stillExists = this.incomingFriendRequests.some(
      (r) => r.reqId === this.pendingFriendReqCard?.reqId || r.fromUid === this.pendingFriendReqCard?.fromUid,
    );
    if (stillExists) return;
    if (
      this.incomingFriendRequests.length > 0 &&
      !this.pendingKnock &&
      !this.pendingPianoInvite &&
      !this.pendingGameInvite &&
      !this.pendingPluginInvite
    ) {
      this.showIncomingFriendRequestCard(this.incomingFriendRequests[0]);
      return;
    }
    this.pendingFriendReqCard = null;
    if (!this.pendingKnock && !this.pendingPianoInvite && !this.pendingGameInvite && !this.pendingPluginInvite) {
      this.knockCardEl.classList.add('hidden');
      this.syncMainPriorityOnTop();
      this.host.requestLayoutRefresh();
      this.onStageLayoutUpdated();
    }
  }

  private acceptIncomingFriendRequestCard(): void {
    const req = this.pendingFriendReqCard;
    this.pendingFriendReqCard = null;
    this.knockCardEl.classList.add('hidden');
    this.syncMainPriorityOnTop();
    if (req) {
      this.incomingFriendRequests = this.incomingFriendRequests.filter(
        (r) => r.reqId !== req.reqId && r.fromUid !== req.fromUid,
      );
      this.client.replyUidFriendRequest(req.reqId, req.fromUid, true);
    }
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
    // Immediately jump straight to 互动 -> 联机 -> 好友 panel so user can knock their new friend!
    this.host.onOpenVisitMenu?.();
  }

  private declineIncomingFriendRequestCard(): void {
    const req = this.pendingFriendReqCard;
    this.pendingFriendReqCard = null;
    this.knockCardEl.classList.add('hidden');
    this.syncMainPriorityOnTop();
    if (req) {
      this.incomingFriendRequests = this.incomingFriendRequests.filter(
        (r) => r.reqId !== req.reqId && r.fromUid !== req.fromUid,
      );
      this.client.replyUidFriendRequest(req.reqId, req.fromUid, false);
    }
    if (this.incomingFriendRequests.length > 0) {
      this.showIncomingFriendRequestCard(this.incomingFriendRequests[0]);
    } else {
      this.host.requestLayoutRefresh();
      this.onStageLayoutUpdated();
    }
    this.broadcastState();
  }

  private showIncomingGameInvite(invite: VisitGameInvite): void {
    this.pendingFriendReqCard = null;
    this.pendingPianoInvite = null;
    this.pendingPluginInvite = null;
    this.pendingGameInvite = invite;
    const isCafe = invite.game === 'cafe';
    this.knockTitleEl.textContent = isCafe
      ? `☕ ${invite.fromNick} 邀请你一起开双猫咖啡厅！`
      : `🎣 ${invite.fromNick} 邀请你一起出海双猫钓鱼！`;
    this.btnAcceptEl.textContent = isCafe ? '☕ 接受开店' : '🎣 接受开钓';
    this.btnDeclineEl.textContent = '稍后';
    this.knockCardEl.classList.remove('hidden');
    this.syncMainPriorityOnTop();
    catAudio.playAgentNotice('done');
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  private launchCoopGameWindow(game: VisitCoopGameId): void {
    this.clearOutgoingInvite(false);
    this.clearCoopRemoteExitFailsafeTimer();
    if (this.host.onRequestOpenCoopGame) {
      this.host.onRequestOpenCoopGame(game);
      return;
    }
    const peerNick = this.getPeerDisplayName();
    if (this.host.isTauri) {
      void invoke('open_visit_coop_window', {
        game,
        hostNick: this.myNick,
        peerNick,
      }).catch(() => {});
    } else {
      window.open(`/visit-coop-demos.html?tab=${game}&embed=1`, '_blank');
    }
  }

  private inviteOrOpenCoopGame(game: VisitCoopGameId): void {
    if (!this.room) return;
    const label = game === 'cafe' ? '双猫咖啡厅' : '双猫钓鱼';
    const emoji = game === 'cafe' ? '☕' : '🎣';
    if (this.demoMode) {
      this.clearOutgoingInvite(false);
      this.showHostBubble(`${emoji} 双猫模式启动：${label}！`, 2400);
      this.launchCoopGameWindow(game);
      return;
    }
    const peerName = this.getPeerDisplayName();
    this.setOutgoingInvite({
      kind: game,
      title: label,
      peerNick: peerName,
      sentAt: Date.now(),
    });
    this.client.sendRelay({ t: 'v_game_invite', game });
    this.lastNotice = `${emoji} 已向 ${peerName} 发出${label}邀请，等待对方点击接受…`;
    this.lastNoticeKind = 'waiting';
    this.broadcastState();
  }

  private acceptGameInvite(): void {
    const invite = this.pendingGameInvite;
    this.pendingGameInvite = null;
    this.clearOutgoingInvite(Boolean(this.outgoingInvite && invite && this.outgoingInvite.kind !== invite.game));
    document.body.classList.remove('visit-knock-priority');
    this.knockCardEl.classList.add('hidden');
    this.syncMainPriorityOnTop();
    if (!invite || !this.room) return;
    if (!this.demoMode) {
      this.client.sendRelay({ t: 'v_game_invite_reply', game: invite.game, accept: true });
    }
    const emoji = invite.game === 'cafe' ? '☕' : '🎣';
    this.showHostBubble(`${emoji} 走起！正在进入双猫舞台…`, 2200);
    this.launchCoopGameWindow(invite.game);
    this.scheduleHitRectSync();
    this.broadcastState();
  }

  private declineGameInvite(): void {
    const invite = this.pendingGameInvite;
    this.pendingGameInvite = null;
    document.body.classList.remove('visit-knock-priority');
    this.knockCardEl.classList.add('hidden');
    this.syncMainPriorityOnTop();
    if (invite && this.room && !this.demoMode) {
      this.client.sendRelay({ t: 'v_game_invite_reply', game: invite.game, accept: false });
    }
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  private async showIncomingPluginInvite(raw: Record<string, unknown>): Promise<void> {
    if (!this.room) return;
    const roomId = this.room.roomId;
    const pluginId = typeof raw.pluginId === 'string' ? raw.pluginId.trim() : '';
    if (!pluginId) return;
    const seq = ++this.pluginInviteSeq;
    const skillCode = typeof raw.skillCode === 'string' ? raw.skillCode.trim().toUpperCase() : '';
    const skillName =
      typeof raw.skillName === 'string' && raw.skillName.trim()
        ? raw.skillName.trim().slice(0, 48)
        : pluginId;
    const version = typeof raw.version === 'string' ? raw.version.trim() : '1.0.0';
    let installed = false;
    if (this.host.isTauri) {
      try {
        const list = await invoke<Array<{ id?: string; enabled?: boolean }>>('skills_list');
        installed = Array.isArray(list) && list.some((s) => s?.id === pluginId);
      } catch {
        installed = false;
      }
    }
    if (!this.room || this.room.roomId !== roomId || seq !== this.pluginInviteSeq) return;
    const isDev = pluginId.startsWith('dev:');
    const canOneClickInstall = !installed && !isDev && /^KCS-[A-Z0-9-]{3,24}$/.test(skillCode);

    this.pendingFriendReqCard = null;
    this.pendingPianoInvite = null;
    this.pendingGameInvite = null;
    this.pendingPluginInvite = {
      fromUid: this.room.peer.uid,
      fromNick: this.getPeerDisplayName(),
      pluginId,
      skillCode,
      skillName,
      version,
      installed,
    };

    if (installed) {
      this.knockTitleEl.textContent = `🎮 ${this.pendingPluginInvite.fromNick} 邀请你一起玩《${skillName}》！`;
      this.btnAcceptEl.textContent = '🎮 接受加入';
    } else if (canOneClickInstall) {
      this.knockTitleEl.textContent = `🎮 ${this.pendingPluginInvite.fromNick} 邀请你一起玩《${skillName}》！（未安装）`;
      this.btnAcceptEl.textContent = '✨ 一键安装并加入';
    } else if (isDev) {
      this.knockTitleEl.textContent = `🛠️ ${this.pendingPluginInvite.fromNick} 邀请联机测试本地开发技能《${skillName}》`;
      this.btnAcceptEl.textContent = '尝试打开';
    } else {
      this.knockTitleEl.textContent = `🎮 ${this.pendingPluginInvite.fromNick} 邀请你玩《${skillName}》`;
      this.btnAcceptEl.textContent = '去技能广场';
    }
    this.btnDeclineEl.textContent = '稍后';
    this.knockCardEl.classList.remove('hidden');
    this.syncMainPriorityOnTop();
    catAudio.playAgentNotice('done');
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  private async acceptPluginInvite(): Promise<void> {
    const invite = this.pendingPluginInvite;
    this.pendingPluginInvite = null;
    document.body.classList.remove('visit-knock-priority');
    this.knockCardEl.classList.add('hidden');
    this.syncMainPriorityOnTop();
    if (!invite || !this.room) return;

    let targetId = invite.pluginId;
    if (!invite.installed) {
      if (invite.pluginId.startsWith('dev:')) {
        this.showHostBubble(`🛠️ 请先加载同名本地开发技能目录 (${invite.pluginId}) 再接受邀请`, 4200);
        this.scheduleHitRectSync();
        return;
      }
      if (!/^KCS-[A-Z0-9-]{3,24}$/.test(invite.skillCode)) {
        if (this.host.isTauri) {
          void invoke('skills_open_plaza_url', { cat: 'coop' }).catch(() => {});
          this.showHostBubble(`🌐 已为你打开技能广场，可前往获取《${invite.skillName}》`, 3800);
        } else {
          this.showHostBubble(`⚠️ 未找到《${invite.skillName}》的官方技能码，无法自动安装`, 3800);
        }
        this.scheduleHitRectSync();
        return;
      }
      if (!this.host.isTauri) {
        this.showHostBubble(
          `💻 网页预览端暂不支持下载技能包，请在 KuroCat 桌面端点击「一键安装并加入」(${invite.skillCode})`,
          4800,
        );
        this.scheduleHitRectSync();
        return;
      }
      this.showHostBubble(`⬇️ 正在安全安装《${invite.skillName}》(${invite.skillCode})…`, 5000);
      try {
        const res = await invoke<{ skill?: { id?: string } }>('skills_install', {
          code: invite.skillCode,
        });
        if (res?.skill?.id) {
          targetId = res.skill.id;
        }
      } catch (err) {
        this.showHostBubble(`⚠️ 安装《${invite.skillName}》失败：${String(err || '')}`, 4600);
        this.scheduleHitRectSync();
        return;
      }
    }

    this.clearOutgoingInvite(
      Boolean(
        this.outgoingInvite &&
          !(this.outgoingInvite.kind === 'plugin' && this.outgoingInvite.pluginId === targetId),
      ),
    );
    if (this.host.isTauri) {
      this.autoJoinedPlugin = { id: targetId, at: Date.now() };
      try {
        await invoke('skills_open_window', { id: targetId });
      } catch (err) {
        this.autoJoinedPlugin = null;
        this.showHostBubble(`⚠️ 打开《${invite.skillName}》失败：${String(err || '')}`, 4000);
        this.scheduleHitRectSync();
        return;
      }
    }
    if (!this.demoMode && this.room) {
      this.client.sendRelay({ t: 'v_plugin_invite_reply', pluginId: targetId, accept: true });
    }
    this.showHostBubble(`🎮 已加入《${invite.skillName}》联机！`, 2600);
    this.scheduleHitRectSync();
    this.broadcastState();
  }

  private async inviteCoopPluginSkill(info: {
    pluginId: string;
    skillCode: string;
    skillName: string;
    version: string;
  }): Promise<void> {
    if (!info.pluginId) return;
    const cleanTitle = info.skillName.slice(0, 48);
    if (this.room && !this.demoMode) {
      const peerName = this.getPeerDisplayName();
      this.setOutgoingInvite({
        kind: 'plugin',
        pluginId: info.pluginId,
        title: cleanTitle,
        peerNick: peerName,
        sentAt: Date.now(),
      });
      this.outgoingPluginInvite = { id: info.pluginId, at: Date.now() };
      this.autoJoinedPlugin = null;
      this.client.sendRelay({
        t: 'v_plugin_invite',
        pluginId: info.pluginId,
        skillCode: info.skillCode || '',
        skillName: cleanTitle,
        version: info.version || '1.0.0',
        meta: {},
      });
      this.lastNotice = `🎮 已向 ${peerName} 发出《${cleanTitle}》联机邀请，等待对方点击接受…`;
      this.lastNoticeKind = 'waiting';
      this.broadcastState();
      return;
    }
    if (this.host.isTauri) {
      this.clearOutgoingInvite(false);
      try {
        await invoke('skills_open_window', { id: info.pluginId });
      } catch (err) {
        this.showHostBubble(`⚠️ 打开《${info.skillName}》失败：${String(err || '')}`, 3600);
      }
    }
  }

  private async refreshToyPopoverCoopSkills(): Promise<void> {
    if (!this.toyPopoverEl) return;
    this.toyPopoverEl.querySelectorAll('.vt-coop-skill-btn').forEach((el) => el.remove());
    if (!this.host.isTauri) return;
    try {
      const list = await invoke<
        Array<{
          id?: string;
          code?: string;
          version?: string;
          enabled?: boolean;
          permissions?: string[];
          name?: Record<string, string>;
        }>
      >('skills_list');
      if (!Array.isArray(list)) return;
      const coopSkills = list.filter(
        (s) =>
          s &&
          s.id &&
          s.enabled !== false &&
          Array.isArray(s.permissions) &&
          s.permissions.includes('visit.coop'),
      );
      const snapBtn = this.toyPopoverEl.querySelector('#btn-toy-snap');
      for (const s of coopSkills.slice(0, 6)) {
        const title =
          s.name?.['zh-CN'] ||
          s.name?.['en-US'] ||
          (s.name ? Object.values(s.name)[0] : '') ||
          s.code ||
          s.id!;
        const liveRooms = this.matchLobbyStats?.pluginRooms?.[s.id!] || 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vt-btn accent vt-coop-skill-btn';
        btn.title =
          liveRooms > 0
            ? `邀请好友一起玩《${title}》· 当前 ${liveRooms} 房热玩中`
            : `邀请好友一起玩《${title}》`;
        btn.textContent = liveRooms > 0 ? `🎮 ${title.slice(0, 6)} · ${liveRooms}房` : `🎮 ${title.slice(0, 8)}`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggleToyPopover(false);
          void this.inviteCoopPluginSkill({
            pluginId: s.id!,
            skillCode: s.code || '',
            skillName: title,
            version: s.version || '1.0.0',
          });
        });
        if (snapBtn) {
          this.toyPopoverEl.insertBefore(btn, snapBtn);
        } else {
          this.toyPopoverEl.appendChild(btn);
        }
      }
      if (this.toysOpen) {
        this.repositionVisitFloatingControls();
        this.scheduleHitRectSync();
      }
    } catch {
      // ignore
    }
  }

  private declinePluginInvite(): void {
    const invite = this.pendingPluginInvite;
    this.pendingPluginInvite = null;
    document.body.classList.remove('visit-knock-priority');
    this.knockCardEl.classList.add('hidden');
    this.syncMainPriorityOnTop();
    if (invite && this.room && !this.demoMode) {
      this.client.sendRelay({
        t: 'v_plugin_invite_reply',
        pluginId: invite.pluginId,
        accept: false,
      });
    }
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  private enterVisitingRoom(room: VisitRoomState, isDemo: boolean): void {
    this.stopKnockHopLoop();
    this.clearOutgoingInvite(false);
    this.clearOutgoingKnock();
    const keptAppearance = this.peerAppearance;
    this.pendingKnock = null;
    this.pendingKnockAppearance = null;
    this.pendingPianoInvite = null;
    this.pendingGameInvite = null;
    this.pendingPluginInvite = null;
    this.autoJoinedPlugin = null;
    this.outgoingPluginInvite = null;
    this.cachedPeerPortraitDataUrl = null;
    this.cachedPeerPawDataUrl = null;
    this.peerAppearance = keptAppearance;
    this.skinPartsAssembler.clear();
    this.lastSkinPartsReqSentAt.clear();
    this.lastSkinPartsUploadAt.clear();
    if (!keptAppearance || (this.peerCustomPartsSkinId && keptAppearance.skin?.id !== this.peerCustomPartsSkinId)) {
      this.peerCustomParts3D = null;
      this.peerCustomPartsSkinId = '';
    }
    this.scoreAssembler.clear();
    this.room = room;
    this.demoMode = isDemo;
    this.phase = 'visiting';
    this.guestAside = false;
    this.guestDockMode = 'beside';
    this.peerGuestProp = isDemo ? this.myGuestProp : 'cushion';
    this.guestTailPokeTimes = [];
    this.syncHostKnittingSuppression();
    this.host.onVisitEnteredLive?.();
    if (!isDemo && !room.anonymous && UID_PATTERN.test(room.peer.uid)) {
      this.recentFriends = rememberRecentFriend(room.peer.uid, room.peer.nick, this.identityScope);
      if (this.savedFriends.some((f) => f.uid === room.peer.uid)) {
        this.savedFriends = upsertSavedFriend(room.peer.uid, undefined, room.peer.nick, room.peer.breed, this.identityScope);
      }
    }

    if (this.isIndependentGuestWindowAllowed()) {
      // Plan A: spawn independent transparent free-floating Guest Cat Window!
      // Keep host cat's hover action pill ready too (starts faded until hovered over host cat!).
      this.disposeGuestEngine();
      this.layerEl.dataset.phase = 'visiting';
      this.guestCanvasEl.classList.add('hidden');
      this.peekSeamEl.classList.add('hidden');
      this.knockCardEl.classList.add('hidden');
      this.hitBoxEl.classList.add('hidden');
      this.hoverPillEl.classList.remove('hidden');
      this.hoverPillEl.classList.toggle('is-faded', !this.hostStageHovered);
      this.syncHostHoverPillUI();
      this.syncIndependentGuestWindow();
    } else {
      this.cancelPendingGuestPeekBuild();
      this.guestCanvasEl.style.transition = '';
      this.guestCanvasEl.style.opacity = '';
      const eng = this.ensureGuestEngine(room.peer.breed, room.peer.nick);
      if (eng) {
        eng.setPeekEdge('none');
        setCatDeskRenderMode(eng, 'occluder');
        eng.start();
      }

      this.layerEl.dataset.phase = 'visiting';
      this.layerEl.classList.remove('hidden');
      this.guestCanvasEl.classList.toggle('hidden', !eng);
      this.peekSeamEl.classList.add('hidden');
      this.knockCardEl.classList.add('hidden');
      this.hitBoxEl.classList.toggle('hidden', !eng);
      this.hoverPillEl.classList.remove('hidden');
      this.syncHostHoverPillUI();
      this.wakeHoverPill();
    }

    this.lastSentAppearanceKey = '';
    this.sendHostAppearanceIfInRoom(true);
    if (!isDemo) {
      if (this.peerAppearance?.hasCustomParts3D && !this.peerAppearance.plazaShortCode && !this.peerCustomParts3D) {
        this.requestPeerSkinParts(this.peerAppearance.skin?.id || 'custom');
      }
      this.client.sendRelay({ t: 'v_prop', prop: this.myGuestProp });
      const joinedRoomId = room.roomId;
      const initialKey = this.lastSentAppearanceKey;
      window.setTimeout(() => {
        if (this.room?.roomId === joinedRoomId && !this.demoMode) {
          this.client.sendRelay({ t: 'v_prop', prop: this.myGuestProp });
        }
      }, 600);
      // Wait past visit-relay's 1.5s skin_tokens refill before backup appearance resend (and skip if user already switched skins!)
      this.joinAppearanceResendTimer = window.setTimeout(() => {
        this.joinAppearanceResendTimer = null;
        if (
          this.room?.roomId === joinedRoomId &&
          !this.demoMode &&
          this.lastSentAppearanceKey === initialKey &&
          this.appearanceSendTimer === null
        ) {
          this.sendHostAppearanceIfInRoom(true);
        }
      }, 1800);
    }

    this.showGuestBubble(`嗨 ${this.myNick}！我来串门啦 🐾`, 3200);
    this.spawnHearts(true, 5);
    this.playPurrBurst('normal');
    this.loadChatHistoryForRoom(room, isDemo);

    if (isDemo) {
      this.startDemoCompanionLoop();
    }

    this.host.onVisitRoomChanged(this.room, isDemo, this.peerAppearance);
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  private startDemoCompanionLoop(): void {
    this.stopDemoTimers();
    this.demoActivityTimer = window.setInterval(() => {
      if (this.phase !== 'visiting' || !this.demoMode || this.host.isPianoActive()) return;
      const taps = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < taps; i++) {
        window.setTimeout(() => {
          if (this.phase === 'visiting' && !this.host.isPianoActive()) {
            this.pulseGuestDeskKey(Math.floor(Math.random() * 4));
          }
        }, i * 115);
      }
      if (Math.random() < 0.36) {
        const line = DEMO_BUBBLES[this.demoBubbleIdx % DEMO_BUBBLES.length];
        this.demoBubbleIdx += 1;
        this.showGuestBubble(line, 3000);
      }
    }, 3400);
  }

  private stopDemoTimers(): void {
    if (this.demoActivityTimer !== null) {
      window.clearInterval(this.demoActivityTimer);
      this.demoActivityTimer = null;
    }
  }

  public exitVisit(notifyRemote: boolean): void {
    this.clearCoopRemoteExitFailsafeTimer();
    const prevKnock = this.outgoingKnock;
    this.clearOutgoingInvite(false);
    this.clearOutgoingKnock();
    if (notifyRemote && prevKnock?.targetUid) {
      this.client.cancelKnock(prevKnock.targetUid);
    }
    this.host.onCloseCoopGame?.(!notifyRemote);
    this.releaseSharedDeskGuestInputs();
    document.body.classList.remove(
      'visit-knock-priority',
      'visit-bubble-priority',
      'visit-outgoing-invite-priority',
    );
    this.clearJoinAppearanceResendTimer();
    if (this.appearanceSendTimer !== null) {
      window.clearTimeout(this.appearanceSendTimer);
      this.appearanceSendTimer = null;
    }
    this.lastSentAppearanceKey = '';
    this.lastSentPlazaShortCode = '';
    this.lastSkinSentAtMs = 0;
    this.lastEmbeddedGuestAppearanceKey = '';
    if (this.guestSkinReadyTimer !== null) {
      window.clearTimeout(this.guestSkinReadyTimer);
      this.guestSkinReadyTimer = null;
    }
    this.clearPeerSkillPose();
    this.pluginInviteSeq++;
    clearVisitPlazaSkinCache();
    this.hidePeerCursorOnHost();
    this.sendCursorLeaveGuest();
    this.stopKnockHopLoop();
    this.stopDemoTimers();
    this.stopFocusPomodoro(false);
    this.yarnBall.stop();
    this.hidePolaroidToast();
    this.closeAllPopovers();
    if (notifyRemote && this.room && !this.demoMode) {
      this.client.leaveRoom();
    }
    this.phase = 'idle';
    this.matching = false;
    this.matchQueueSize = 0;
    this.demoMode = false;
    this.guestAside = false;
    this.guestDockMode = 'beside';
    this.guestStageHovered = false;
    this.guestNearMain = true;
    this.syncIndependentGuestWindow(true);
    this.pendingKnock = null;
    this.pendingKnockAppearance = null;
    this.pendingPianoInvite = null;
    this.pendingGameInvite = null;
    this.pendingPluginInvite = null;
    this.autoJoinedPlugin = null;
    this.outgoingPluginInvite = null;
    this.cachedPeerPortraitDataUrl = null;
    this.cachedPeerPawDataUrl = null;
    this.lastInvitedCustomPiece = null;
    this.peerAppearance = null;
    this.clearPeerCustomPartsState();
    this.scoreAssembler.clear();
    this.room = null;
    this.resetSessionChatHistory();
    this.syncHostKnittingSuppression();

    this.layerEl.dataset.phase = 'idle';
    this.guestCanvasEl.classList.add('hidden');
    this.peekSeamEl.classList.add('hidden');
    this.knockCardEl.classList.add('hidden');
    this.hitBoxEl.classList.add('hidden');
    this.hoverPillEl.classList.add('hidden');
    this.syncMainPriorityOnTop(true);
    document.documentElement.style.setProperty('--visit-host-shift-x', '0%');
    this.lastCursorSentAt = 0;
    this.lastPetMoveSentAt = 0;
    this.lastLocalKeySentAt = 0;
    this.parkGuestEngineIdle();
    this.host.onVisitRoomChanged(null, false, null);
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.syncConnectionLifecycle();
    this.broadcastState();
  }

  private toggleGuestAside(): void {
    if (this.phase !== 'visiting' || !this.guestEngine3d) return;
    this.releaseSharedDeskGuestInputs();
    this.guestAside = !this.guestAside;
    setCatDeskRenderMode(this.guestEngine3d, this.guestAside ? 'hidden' : 'occluder');
    this.syncEmbeddedGuestCompanion();
    this.syncHostHoverPillUI();
    const propMeta = VISIT_GUEST_PROP_META[this.peerGuestProp];
    this.showGuestBubble(
      this.guestAside ? `${propMeta.emoji} 挪到旁边摆好${propMeta.label}陪你~` : '回来贴贴共用键盘 ✨',
      2400,
    );
    this.host.requestLayoutRefresh();
    this.onStageLayoutUpdated();
    this.broadcastState();
  }

  private inviteOrOpenPianoCoop(opts?: Partial<PianoInvitePickerChoice>): void {
    if (!this.room) return;
    const pref = this.host.getPreferredPianoPiece();
    const pieceKey = normalizePianoPieceKey(opts?.pieceKey ?? pref.key);
    const builtinMeta = BUILTIN_PIECE_META[pieceKey as BuiltinPieceMetaId];
    const pieceTitle = (opts?.pieceTitle || builtinMeta?.title || pref.title || pieceKey).trim();
    const lanes: PianoCoopLanes = opts?.lanes === 2 || opts?.lanes === 6 ? opts.lanes : 4;
    const difficulty: PianoCoopDifficulty =
      opts?.difficulty === 'halfbeat' || opts?.difficulty === 'normal' || opts?.difficulty === 'master'
        ? opts.difficulty
        : 'easy';
    const rawSection = opts?.section ?? this.pianoPickerSelection.section;
    const section: PianoCoopSection = rawSection === 'full' ? 'full' : 'highlight';
    this.pianoPickerSelection = { pieceKey, pieceTitle, lanes, difficulty, section };
    this.lastOutgoingPianoInviteTitle = pieceTitle;

    const customPiece = this.resolveLocalCustomPianoPiece(pieceKey);
    this.lastInvitedCustomPiece = customPiece;
    if (customPiece) {
      // Pre-register locally so our own Piano Hall can play it immediately even before lazy backend load!
      this.host.onReceivedTransientCustomPiece(customPiece);
    }

    if (this.demoMode) {
      this.clearOutgoingInvite(false);
      this.host.onRequestOpenPianoCoop({
        peer: this.room.peer,
        role: this.room.role,
        demoMode: true,
        pieceKey,
        difficulty,
        lanes,
        section,
        waitForSyncStart: false,
      });
      return;
    }
    // If inviting with a user-added / AI-learned / MCP custom song (e.g. 《曹操》), stream its packed score JSON in chunks!
    const peerName = this.getPeerDisplayName();
    this.setOutgoingInvite({
      kind: 'piano',
      title: '弹琴',
      peerNick: peerName,
      songTitle: pieceTitle,
      sentAt: Date.now(),
    });
    this.client.refreshClockSync();
    if (customPiece) {
      sendCustomPieceInChunks((p) => this.client.sendRelay(p), customPiece);
    }
    this.client.sendRelay({
      t: 'p_invite',
      pieceKey,
      pieceTitle,
      lanes,
      difficulty,
      section,
      isCustom: Boolean(customPiece),
    });
    const lanesLabel = formatPianoLanesLabel(lanes);
    const diffLabel = formatPianoDifficultyLabel(difficulty);
    const sectionLabel = formatPianoSectionLabel(section);
    this.lastNotice = `🎹 已向 ${peerName} 发出《${pieceTitle}》(${lanesLabel}·${diffLabel}·${sectionLabel})合奏邀请，等待对方接受…`;
    this.lastNoticeKind = 'waiting';
    this.broadcastState();
  }

  private petGuestCat(kind: 'head' | 'chin'): void {
    if (this.phase !== 'visiting' || !this.guestEngine3d) return;
    this.guestEngine3d.applyRemotePet(kind, 0);
    this.playPurrBurst(kind === 'chin' ? 'chin' : 'normal', 1350);
    this.showGuestBubble(kind === 'chin' ? '呼噜呼噜…挠下巴好舒服 💛' : '蹭蹭你的手心 ✨', 2400);
    this.spawnHearts(true, 5);
    if (!this.demoMode && this.room) {
      this.client.sendRelay({ t: 'v_pet', kind });
    }
  }

  private handleMatchedVibeAutoLaunch(room: VisitRoomState): void {
    const roomId = room.roomId;
    const autoVibe = room.autoStartVibe;
    if (autoVibe) {
      if (autoVibe === 'fishing' || autoVibe === 'cafe') {
        const label = autoVibe === 'cafe' ? '☕ 双猫咖啡厅' : '🎣 双猫钓鱼';
        this.showHostBubble(`🎉 双方同选 ${label}，直接开局！`, 2600);
        window.setTimeout(() => {
          if (this.room?.roomId === roomId) {
            this.launchCoopGameWindow(autoVibe);
          }
        }, 450);
        return;
      }
      if (autoVibe === 'piano') {
        if (room.role === 'host') {
          this.showHostBubble('🎹 双方同选 4K 音游！选首曲子立刻开弹~', 3200);
          window.setTimeout(() => {
            if (this.room?.roomId === roomId) {
              this.togglePianoInvitePopover(true);
            }
          }, 450);
        } else {
          this.showHostBubble('🎹 双方同选 4K 音游！等待对方选曲，也可随时发起~', 3200);
        }
        return;
      }
      if (autoVibe.startsWith('plugin:')) {
        const pid = autoVibe.slice('plugin:'.length);
        window.setTimeout(() => {
          if (this.room?.roomId !== roomId) return;
          void this.autoLaunchOrInvitePluginById(pid, false, true);
        }, 450);
        return;
      }
    }

    const sug = room.suggestedVibe;
    if (sug && room.suggestedBy === room.role) {
      if (sug === 'fishing' || sug === 'cafe') {
        window.setTimeout(() => {
          if (this.room?.roomId === roomId) {
            this.inviteOrOpenCoopGame(sug);
          }
        }, 550);
      } else if (sug === 'piano') {
        this.showHostBubble('🎹 匹配成功！选首曲子邀请对方一起 4K 弹琴吧~', 3200);
        window.setTimeout(() => {
          if (this.room?.roomId === roomId) {
            this.togglePianoInvitePopover(true);
          }
        }, 550);
      } else if (sug.startsWith('plugin:')) {
        const pid = sug.slice('plugin:'.length);
        window.setTimeout(() => {
          if (this.room?.roomId === roomId) {
            void this.autoLaunchOrInvitePluginById(pid, true, false);
          }
        }, 550);
      }
    }
  }

  private async autoLaunchOrInvitePluginById(
    pluginId: string,
    sendInvite: boolean,
    isAutoStart = false,
  ): Promise<void> {
    if (!this.host.isTauri || !this.room) return;
    try {
      const list = await invoke<
        Array<{ id?: string; code?: string; version?: string; name?: Record<string, string> }>
      >('skills_list');
      const hit = Array.isArray(list) ? list.find((s) => s?.id === pluginId) : undefined;
      if (!hit || !hit.id) return;
      const title =
        hit.name?.['zh-CN'] ||
        hit.name?.['en-US'] ||
        (hit.name ? Object.values(hit.name)[0] : '') ||
        hit.code ||
        hit.id;
      if (isAutoStart) {
        this.showHostBubble(`🎉 双方同选「${title}」，直接开局！`, 2600);
      }
      if (sendInvite) {
        await this.inviteCoopPluginSkill({
          pluginId: hit.id,
          skillCode: hit.code || '',
          skillName: title,
          version: hit.version || '1.0.0',
        });
      } else {
        this.autoJoinedPlugin = { id: hit.id, at: Date.now() };
        await invoke('skills_open_window', { id: hit.id });
      }
    } catch {
      // ignore
    }
  }

  public startRandomMatch(vibe: VisitMatchVibe = 'any'): void {
    this.ensureConnectedForInteraction();
    if (this.status !== 'online') {
      this.lastNotice = '串门服务尚未连线，请稍候…';
      this.lastNoticeKind = 'warn';
      this.broadcastState();
      return;
    }
    const prevKnock = this.outgoingKnock;
    this.clearOutgoingKnock();
    if (prevKnock?.targetUid) {
      this.client.cancelKnock(prevKnock.targetUid);
    }
    this.matching = true;
    this.matchVibe = vibe;
    const dim: '3d' | '2d' = this.host.getHostEngine3D() ? '3d' : '2d';
    const locale = getActiveLocale();
    this.client.joinRandomMatch(vibe, this.host.getHostAppearance(), { dim, locale });
    this.broadcastState();
  }

  public cancelRandomMatch(): void {
    this.matching = false;
    this.matchQueueSize = 0;
    this.client.cancelRandomMatch();
    this.syncConnectionLifecycle();
    this.broadcastState();
  }

  public sendFriendRequest(): void {
    if (!this.room || this.demoMode) return;
    if (this.room.friendState === 'friends') return;
    if (this.room.friendReqUsed) {
      this.lastNotice = '本局串门最多只能发送 1 次好友申请哦';
      this.lastNoticeKind = 'warn';
      this.broadcastState();
      return;
    }
    this.client.sendFriendRequest();
  }

  public replyFriendRequest(accept: boolean): void {
    if (!this.room || this.demoMode) return;
    this.client.replyFriendRequest(accept);
  }

  private sendPresetBubble(presetId: string): void {
    const hit = VISIT_STRANGER_PRESETS.find((p) => p.id === presetId);
    if (!hit) return;
    this.sendBubble(hit.text, hit.id);
  }

  private sendBubble(raw: string, presetId?: string): void {
    const txt = raw.trim().slice(0, 24);
    if (!txt) return;
    if (this.room && !this.demoMode && this.room.freeChatUnlocked === false) {
      const matchedPreset =
        (presetId ? VISIT_STRANGER_PRESETS.find((p) => p.id === presetId) : null) ??
        VISIT_STRANGER_PRESETS.find((p) => p.text === txt);
      if (!matchedPreset) {
        this.lastNotice = '🔒 陌生人阶段仅支持预设短语，互加好友后立刻解锁自由聊天 ✨';
        this.lastNoticeKind = 'warn';
        this.showHostBubble('🔒 互加好友后即可自由打字聊~', 2600);
        this.broadcastState();
        return;
      }
      this.showHostBubble(`💬 ${matchedPreset.text}`, 3200);
      this.lastOutgoingBubbleRecordId = this.recordChatMessage('self', 'bubble', matchedPreset.text);
      this.client.sendRelay({ t: 'v_bubble', presetId: matchedPreset.id, text: matchedPreset.text });
      return;
    }
    this.showHostBubble(`💬 ${txt}`, 3200);
    this.lastOutgoingBubbleRecordId = this.recordChatMessage('self', 'bubble', txt);
    if (this.room && !this.demoMode) {
      this.client.sendRelay({ t: 'v_bubble', text: txt });
    } else if (this.demoMode) {
      window.setTimeout(() => {
        if (this.phase === 'visiting' && this.demoMode) {
          this.showGuestBubble('收到啦喵！一起冲 🐾', 2600);
          this.recordChatMessage('peer', 'bubble', '收到啦喵！一起冲 🐾');
        }
      }, 650);
    }
  }

  private submitChatInput(): void {
    const txt = this.chatInputEl.value.trim().slice(0, 24);
    this.chatInputEl.value = '';
    if (txt) {
      this.sendBubble(txt);
      if (this.chatOpen) {
        this.chatInputEl.focus();
      }
    } else {
      this.toggleChatPopover(false);
    }
  }

  public isChatInputFocused(): boolean {
    const ae = document.activeElement;
    if (!ae) return false;
    return (
      (this.coopChatOpen && ae === this.coopChatInputEl) ||
      (this.chatOpen && ae === this.chatInputEl) ||
      (this.noteOpen && ae === this.noteInputEl)
    );
  }

  public closeCoopChatPopover(): void {
    this.toggleCoopChatPopover(false);
  }

  private isCoopSocialDockActive(): boolean {
    if (this.phase !== 'visiting' || !this.room) return false;
    return Boolean(this.host.getActiveCoopGame?.() || this.host.isPianoActive());
  }

  private submitCoopChatInput(): void {
    if (!this.coopChatInputEl) return;
    const txt = this.coopChatInputEl.value.trim().slice(0, 24);
    this.coopChatInputEl.value = '';
    this.toggleCoopChatPopover(false);
    if (txt) this.sendBubble(txt);
  }

  private triggerCoopSocialFriendAction(): void {
    if (!this.room || this.demoMode) return;
    if (this.room.anonymous) {
      if (this.room.friendState === 'received') {
        this.replyFriendRequest(true);
      } else if (this.room.friendState !== 'sent' && !this.room.friendReqUsed) {
        this.sendFriendRequest();
      }
      this.syncCoopSocialDockUI();
      return;
    }
    const peerUid = this.room.peer.uid;
    const alreadySaved = this.savedFriends.some((f) => f.uid === peerUid);
    if (alreadySaved || !UID_PATTERN.test(peerUid) || this.uidFriendReqSentRoomId === this.room.roomId) {
      return;
    }
    this.uidFriendReqSentRoomId = this.room.roomId;
    this.client.sendUidFriendRequest(peerUid, '一起联机玩得很开心呀~');
    this.showHostBubble('⭐ 已向对方发送好友申请，等待同意…', 3000);
    this.syncCoopSocialDockUI();
  }

  private toggleCoopChatPopover(open: boolean): void {
    if (open && !this.isCoopSocialDockActive()) return;
    if (this.coopChatOpen === open) return;
    this.coopChatOpen = open;
    this.coopChatPopoverEl?.classList.toggle('hidden', !open);
    this.btnCoopChatEl?.classList.toggle('active', open);
    if (open) {
      this.clearUnreadChatCount();
      this.renderChatHistoryViews(true);
      this.syncCoopSocialDockUI();
      const freeUnlocked = !this.room || this.room.freeChatUnlocked !== false;
      if (freeUnlocked) {
        if (this.host.isTauri) {
          void invoke('set_visit_chat_focus', { focused: true }).catch(() => {});
        }
        window.setTimeout(() => this.coopChatInputEl?.focus(), 40);
      }
    } else {
      this.resetChatClearConfirm();
      if (document.activeElement === this.coopChatInputEl) {
        this.coopChatInputEl?.blur();
      }
      if (this.host.isTauri && !this.chatOpen && !this.noteOpen && !this.pianoInvitePopoverOpen) {
        void invoke('set_visit_chat_focus', { focused: false }).catch(() => {});
      }
    }
    this.syncMainPriorityOnTop();
    this.scheduleHitRectSync();
  }

  private pushCoopSocialBubble(who: 'self' | 'peer', text: string, ms = 3600): void {
    if (!this.coopBubbleFeedEl) return;
    const clean = text.trim();
    if (!clean) return;
    const item = document.createElement('div');
    item.className = `vcsd-bubble ${who === 'peer' ? 'is-peer' : 'is-self'}`;
    const whoEl = document.createElement('span');
    whoEl.className = 'vcsd-bubble-who';
    whoEl.textContent = who === 'peer' ? `${this.getPeerDisplayName()}：` : '我：';
    const bodyEl = document.createElement('span');
    bodyEl.textContent = clean.replace(/^💬\s*/, '');
    item.append(whoEl, bodyEl);
    this.coopBubbleFeedEl.appendChild(item);
    while (this.coopBubbleFeedEl.children.length > 3) {
      this.coopBubbleFeedEl.firstElementChild?.remove();
    }
    const holdMs = Math.max(2200, Math.min(6000, ms));
    window.setTimeout(() => {
      item.classList.add('is-fading');
      window.setTimeout(() => item.remove(), 260);
    }, holdMs);
  }

  private mountCoopSocialInlineButtons(active: boolean): void {
    const slot = this.coopSocialInlineSlotEl;
    const dock = this.coopSocialDockEl;
    if (!slot || !dock) return;
    if (!active) {
      slot.classList.add('hidden');
      if (slot.parentElement !== dock) {
        dock.appendChild(slot);
      }
      return;
    }

    const activeCoop = this.host.getActiveCoopGame?.() ?? null;
    let anchor: HTMLElement | null = null;
    if (activeCoop === 'fishing' || activeCoop === 'cafe') {
      anchor = document.querySelector<HTMLElement>('#visit-coop-desktop-layer [data-role="dp-mute"]');
    } else if (this.host.isPianoActive()) {
      anchor = document.querySelector<HTMLElement>('#piano-top-bar .kc-piano-exit-btn');
    }

    if (anchor && anchor.parentElement) {
      if (slot.parentElement !== anchor.parentElement || slot.nextElementSibling !== anchor) {
        anchor.parentElement.insertBefore(slot, anchor);
      }
      slot.classList.remove('hidden');
    } else {
      slot.classList.add('hidden');
      if (slot.parentElement !== dock) {
        dock.appendChild(slot);
      }
    }
  }

  private syncCoopSocialDockUI(): void {
    if (!this.coopSocialDockEl) return;
    const active = this.isCoopSocialDockActive();
    document.documentElement.classList.toggle('visit-coop-social-active', active);
    this.mountCoopSocialInlineButtons(active);
    if (!active) {
      if (this.coopChatOpen) {
        this.toggleCoopChatPopover(false);
      }
      this.coopSocialDockEl.classList.add('hidden');
      this.coopFriendReqToastEl?.classList.add('hidden');
      if (this.coopBubbleFeedEl && this.coopBubbleFeedEl.childElementCount > 0) {
        this.coopBubbleFeedEl.textContent = '';
      }
      return;
    }

    const room = this.room!;
    const isAnon = Boolean(room.anonymous);
    const freeUnlocked = room.freeChatUnlocked !== false || this.demoMode;
    const fState = room.friendState ?? (isAnon ? 'none' : 'friends');
    const alreadySaved = !isAnon && this.savedFriends.some((f) => f.uid === room.peer.uid);
    const uidReqSent = !isAnon && this.uidFriendReqSentRoomId === room.roomId;

    this.coopSocialDockEl.classList.remove('hidden');

    // Sync chat popover stranger-presets vs free-input state
    this.coopPresetWrapEl?.classList.toggle('hidden', freeUnlocked);
    this.coopFreeRowEl?.classList.toggle('hidden', !freeUnlocked);
    if (this.coopChatOpen && freeUnlocked && this.host.isTauri && document.activeElement !== this.coopChatInputEl) {
      void invoke('set_visit_chat_focus', { focused: true }).catch(() => {});
    }

    // Sync incoming friend request toast (anonymous blind-box phase)
    const showIncomingToast = isAnon && fState === 'received' && !this.demoMode;
    this.coopFriendReqToastEl?.classList.toggle('hidden', !showIncomingToast);
    if (showIncomingToast && this.coopFriendReqTextEl) {
      const nick = room.incomingFriendReqNick || this.getPeerDisplayName();
      this.coopFriendReqTextEl.textContent = `⭐ ${nick} 想和你互加好友`;
    }

    // Sync compact inline Add Friend button inside topbar (left of volume) & inside stranger preset popover
    const showFriendBtn = !this.demoMode && (isAnon || (!alreadySaved && UID_PATTERN.test(room.peer.uid)));
    if (this.btnCoopFriendEl) {
      this.btnCoopFriendEl.classList.toggle('hidden', !showFriendBtn);
      this.btnCoopFriendEl.classList.remove('is-received');
      if (showFriendBtn) {
        if (isAnon) {
          if (fState === 'received') {
            this.btnCoopFriendEl.textContent = '⭐同意';
            this.btnCoopFriendEl.disabled = false;
            this.btnCoopFriendEl.classList.add('is-received');
            this.btnCoopFriendEl.title = '对方发来好友申请，点击同意并解锁自由聊天';
          } else if (fState === 'sent') {
            this.btnCoopFriendEl.textContent = '⏳';
            this.btnCoopFriendEl.disabled = true;
            this.btnCoopFriendEl.title = '已发送好友申请，等待对方同意';
          } else if (fState === 'declined' || room.friendReqUsed) {
            this.btnCoopFriendEl.textContent = '✓';
            this.btnCoopFriendEl.disabled = true;
            this.btnCoopFriendEl.title = '本局已使用过 1 次好友申请';
          } else {
            this.btnCoopFriendEl.textContent = '⭐';
            this.btnCoopFriendEl.disabled = false;
            this.btnCoopFriendEl.title = '申请互加好友，解锁自由打字聊天';
          }
        } else if (uidReqSent) {
          this.btnCoopFriendEl.textContent = '⏳';
          this.btnCoopFriendEl.disabled = true;
          this.btnCoopFriendEl.title = '已发送好友申请，等待对方同意';
        } else {
          this.btnCoopFriendEl.textContent = '⭐';
          this.btnCoopFriendEl.disabled = false;
          this.btnCoopFriendEl.title = '发送好友申请，方便下次一键敲门';
        }
      }
    }

    if (this.btnCoopPopoverReqFriendEl) {
      const showPopFriend = isAnon && !this.demoMode;
      this.btnCoopPopoverReqFriendEl.classList.toggle('hidden', !showPopFriend);
      if (showPopFriend) {
        if (fState === 'received') {
          this.btnCoopPopoverReqFriendEl.textContent = '⭐ 同意互加好友（解锁自由聊）';
          this.btnCoopPopoverReqFriendEl.disabled = false;
        } else if (fState === 'sent') {
          this.btnCoopPopoverReqFriendEl.textContent = '⏳ 好友申请已发送，等待同意…';
          this.btnCoopPopoverReqFriendEl.disabled = true;
        } else if (fState === 'declined' || room.friendReqUsed) {
          this.btnCoopPopoverReqFriendEl.textContent = '本局已申请过好友（1/1）';
          this.btnCoopPopoverReqFriendEl.disabled = true;
        } else {
          this.btnCoopPopoverReqFriendEl.textContent = '⭐ 申请加好友（解锁自由聊）';
          this.btnCoopPopoverReqFriendEl.disabled = false;
        }
      }
    }

    if (this.host.isPianoActive()) {
      this.scheduleHitRectSync();
    }
  }

  private hasAnyPopoverOpen(): boolean {
    return (
      this.chatOpen ||
      this.toysOpen ||
      this.noteOpen ||
      this.poseOpen ||
      this.propOpen ||
      this.pianoInvitePopoverOpen
    );
  }

  private closeAllPopovers(): void {
    this.toggleChatPopover(false);
    this.toggleToyPopover(false);
    this.toggleNotePopover(false);
    this.togglePosePopover(false);
    this.togglePropPopover(false);
    this.togglePianoInvitePopover(false);
  }

  private togglePosePopover(open: boolean): void {
    if (this.poseOpen === open) return;
    if (open) {
      this.toggleChatPopover(false);
      this.toggleToyPopover(false);
      this.toggleNotePopover(false);
      this.togglePropPopover(false);
      this.togglePianoInvitePopover(false);
      this.syncHostHoverPillUI();
      this.wakeHoverPill(true);
    }
    this.poseOpen = open;
    this.posePopoverEl.classList.toggle('hidden', !open);
    if (open) this.repositionVisitFloatingControls();
    this.syncMainPriorityOnTop();
    if (!open) this.scheduleHoverPillFade();
    this.scheduleHitRectSync();
  }

  private togglePropPopover(open: boolean): void {
    if (this.propOpen === open) return;
    if (open) {
      this.toggleChatPopover(false);
      this.toggleToyPopover(false);
      this.toggleNotePopover(false);
      this.togglePosePopover(false);
      this.togglePianoInvitePopover(false);
      this.syncHostHoverPillUI();
      this.wakeHoverPill(true);
    }
    this.propOpen = open;
    this.propPopoverEl.classList.toggle('hidden', !open);
    if (open) this.repositionVisitFloatingControls();
    this.syncMainPriorityOnTop();
    if (!open) this.scheduleHoverPillFade();
    this.scheduleHitRectSync();
  }

  private toggleToyPopover(open: boolean): void {
    if (this.toysOpen === open) return;
    if (open) {
      this.toggleChatPopover(false);
      this.toggleNotePopover(false);
      this.togglePosePopover(false);
      this.togglePropPopover(false);
      this.togglePianoInvitePopover(false);
      this.wakeHoverPill(true);
    }
    this.toysOpen = open;
    this.toyPopoverEl.classList.toggle('hidden', !open);
    if (open) {
      void this.refreshToyPopoverCoopSkills();
      this.repositionVisitFloatingControls();
    }
    this.syncMainPriorityOnTop();
    if (!open) this.scheduleHoverPillFade();
    this.scheduleHitRectSync();
  }

  private toggleNotePopover(open: boolean): void {
    if (this.noteOpen === open) return;
    if (open) {
      this.toggleChatPopover(false);
      this.toggleToyPopover(false);
      this.togglePosePopover(false);
      this.togglePropPopover(false);
      this.togglePianoInvitePopover(false);
      this.wakeHoverPill(true);
    }
    this.noteOpen = open;
    this.notePopoverEl.classList.toggle('hidden', !open);
    if (open) this.repositionVisitFloatingControls();
    this.syncMainPriorityOnTop();
    if (this.host.isTauri) {
      void invoke('set_visit_chat_focus', { focused: open || this.chatOpen }).catch(() => {});
    }
    if (open) {
      window.setTimeout(() => this.noteInputEl.focus(), 40);
    } else {
      this.scheduleHoverPillFade();
    }
    this.scheduleHitRectSync();
  }

  private toggleChatPopover(open: boolean): void {
    if (this.chatOpen === open) return;
    if (open) {
      this.toggleToyPopover(false);
      this.toggleNotePopover(false);
      this.togglePosePopover(false);
      this.togglePropPopover(false);
      this.togglePianoInvitePopover(false);
      this.clearUnreadChatCount();
      this.syncHostHoverPillUI();
      this.renderChatHistoryViews(true);
      this.wakeHoverPill(true);
    } else {
      this.resetChatClearConfirm();
    }
    this.chatOpen = open;
    this.chatPopoverEl.classList.toggle('hidden', !open);
    if (open) this.repositionVisitFloatingControls();
    this.syncMainPriorityOnTop();
    this.host.requestLayoutRefresh();
    if (this.host.isTauri) {
      void invoke('set_visit_chat_focus', { focused: open || this.noteOpen }).catch(() => {});
    }
    if (open) {
      const freeUnlocked = !this.room || this.room.freeChatUnlocked !== false;
      if (freeUnlocked) {
        window.setTimeout(() => this.chatInputEl.focus(), 40);
      }
      window.setTimeout(() => {
        if (this.chatOpen) {
          this.repositionVisitFloatingControls();
          this.syncHitRectsNow();
        }
      }, 160);
    } else {
      this.scheduleHoverPillFade();
    }
    this.scheduleHitRectSync();
  }

  // ─── Local-Only Visit Chat History (Zero Server Storage) ───

  private initChatHistorySync(): void {
    void listVisitChatHistory(null).then((res) => {
      this.chatHistoryEnabled = res.enabled;
      this.renderChatHistoryViews(false);
    });
    if (this.host.isTauri) {
      void listen<VisitChatHistoryUpdatedEvent>(VISIT_CHAT_HISTORY_UPDATED_EVENT, (ev) => {
        const payload = ev.payload;
        if (!payload) return;
        this.chatHistoryEnabled = payload.enabled !== false;
        const persistUid = this.getPersistablePeerUid();
        if (persistUid && (!payload.peerUid || payload.peerUid === persistUid)) {
          const seq = ++this.chatHistoryLoadSeq;
          const scope = this.identityScope;
          void listVisitChatHistory(persistUid, scope).then((res) => {
            if (seq !== this.chatHistoryLoadSeq || scope !== this.identityScope || this.getPersistablePeerUid() !== persistUid) return;
            this.chatHistoryEnabled = res.enabled;
            this.currentChatRecords = res.records.slice(-VISIT_CHAT_MAX_PER_PEER);
            this.renderChatHistoryViews(false);
          });
        } else {
          this.renderChatHistoryViews(false);
        }
      }).then((unlisten) => {
        this.chatHistoryUnlisten = unlisten;
      });
    }
  }

  private getPersistablePeerUid(): string | null {
    if (this.phase !== 'visiting' || !this.room || this.demoMode || this.room.anonymous) return null;
    return UID_PATTERN.test(this.room.peer.uid) ? this.room.peer.uid : null;
  }

  private loadChatHistoryForRoom(room: VisitRoomState, isDemo: boolean): void {
    this.resetChatClearConfirm();
    this.unreadChatCount = 0;
    this.lastOutgoingBubbleRecordId = null;
    this.lastOutgoingNoteRecordId = null;
    this.currentChatRecords = [];
    this.syncUnreadChatBadges();
    const seq = ++this.chatHistoryLoadSeq;
    const persistUid = !isDemo && !room.anonymous && UID_PATTERN.test(room.peer.uid) ? room.peer.uid : null;
    if (!persistUid) {
      void listVisitChatHistory(null).then((res) => {
        if (seq !== this.chatHistoryLoadSeq) return;
        this.chatHistoryEnabled = res.enabled;
        this.renderChatHistoryViews(false);
      });
      this.renderChatHistoryViews(false);
      return;
    }
    this.renderChatHistoryViews(false);
    const scope = this.identityScope;
    void listVisitChatHistory(persistUid, scope).then((res) => {
      if (seq !== this.chatHistoryLoadSeq || scope !== this.identityScope || this.room?.roomId !== room.roomId) return;
      this.chatHistoryEnabled = res.enabled;
      const merged = new Map<string, VisitChatRecord>();
      for (const r of res.records) merged.set(r.id, r);
      for (const r of this.currentChatRecords) merged.set(r.id, r);
      this.currentChatRecords = Array.from(merged.values())
        .sort((a, b) => a.ts - b.ts)
        .slice(-VISIT_CHAT_MAX_PER_PEER);
      this.renderChatHistoryViews(true);
    });
  }

  private resetSessionChatHistory(): void {
    this.chatHistoryLoadSeq += 1;
    this.resetChatClearConfirm();
    this.currentChatRecords = [];
    this.unreadChatCount = 0;
    this.lastOutgoingBubbleRecordId = null;
    this.lastOutgoingNoteRecordId = null;
    this.syncUnreadChatBadges();
    this.renderChatHistoryViews(false);
  }

  private promoteSessionChatHistoryToFriend(peerUid: string): void {
    if (!UID_PATTERN.test(peerUid)) return;
    const sessionRecords = [...this.currentChatRecords];
    const seq = ++this.chatHistoryLoadSeq;
    const scope = this.identityScope;
    const syncAfterPromote = () => {
      void listVisitChatHistory(peerUid, scope).then((res) => {
        if (seq !== this.chatHistoryLoadSeq || scope !== this.identityScope || this.getPersistablePeerUid() !== peerUid) return;
        this.chatHistoryEnabled = res.enabled;
        const merged = new Map<string, VisitChatRecord>();
        for (const r of res.records) merged.set(r.id, r);
        for (const r of this.currentChatRecords) merged.set(r.id, r);
        this.currentChatRecords = Array.from(merged.values())
          .sort((a, b) => a.ts - b.ts)
          .slice(-VISIT_CHAT_MAX_PER_PEER);
        this.renderChatHistoryViews(true);
      });
    };
    if (this.chatHistoryEnabled && sessionRecords.length > 0) {
      void appendVisitChatBatch(peerUid, sessionRecords, scope).finally(syncAfterPromote);
    } else {
      syncAfterPromote();
    }
  }

  private recordChatMessage(
    dir: VisitChatDirection,
    kind: VisitChatKind,
    rawText: string,
    gift?: string,
  ): string | null {
    const text = rawText.trim().slice(0, 80);
    if (!text) return null;
    const rec: VisitChatRecord = {
      id: createVisitChatRecordId(),
      dir,
      kind,
      text,
      ts: Date.now(),
      senderNick: dir === 'self' ? this.myNick : this.getPeerDisplayName(),
      ...(gift ? { gift: gift.slice(0, 8) } : {}),
    };
    this.currentChatRecords.push(rec);
    if (this.currentChatRecords.length > VISIT_CHAT_MAX_PER_PEER) {
      this.currentChatRecords = this.currentChatRecords.slice(-VISIT_CHAT_MAX_PER_PEER);
    }
    const persistUid = this.getPersistablePeerUid();
    if (persistUid && this.chatHistoryEnabled) {
      void appendVisitChatRecord(persistUid, rec, this.identityScope);
    }
    if (dir === 'peer' && !this.chatOpen && !this.coopChatOpen) {
      this.unreadChatCount = Math.min(99, this.unreadChatCount + 1);
      this.syncUnreadChatBadges();
    }
    this.renderChatHistoryViews(true);
    return rec.id;
  }

  private syncModeratedChatRecord(kind: VisitChatKind, moderatedText: string): void {
    const clean = moderatedText.trim().slice(0, 80);
    if (!clean) return;
    const targetId = kind === 'note' ? this.lastOutgoingNoteRecordId : this.lastOutgoingBubbleRecordId;
    if (!targetId) return;
    const rec = [...this.currentChatRecords].reverse().find((r) => r.id === targetId);
    if (rec) {
      rec.text = clean;
      this.renderChatHistoryViews(false);
    }
    const persistUid = this.getPersistablePeerUid();
    if (persistUid && this.chatHistoryEnabled) {
      void updateVisitChatRecordText(persistUid, targetId, clean, this.identityScope);
    }
  }

  private clearUnreadChatCount(): void {
    if (this.unreadChatCount === 0) return;
    this.unreadChatCount = 0;
    this.syncUnreadChatBadges();
  }

  private syncUnreadChatBadges(): void {
    const label = this.unreadChatCount > 99 ? '99+' : this.unreadChatCount > 0 ? String(this.unreadChatCount) : '';
    const badges = [this.chatPillBadgeEl, this.coopChatBadgeEl];
    for (const el of badges) {
      if (!el) continue;
      el.textContent = label;
      el.classList.toggle('hidden', this.unreadChatCount <= 0);
    }
  }

  private resetChatClearConfirm(): void {
    this.chatClearConfirmUntil = 0;
    if (this.chatClearConfirmTimer !== null) {
      window.clearTimeout(this.chatClearConfirmTimer);
      this.chatClearConfirmTimer = null;
    }
    for (const btn of [this.btnChatClearEl, this.btnCoopChatClearEl]) {
      if (!btn) continue;
      btn.classList.remove('is-confirm');
      btn.textContent = '🗑️';
    }
  }

  private async toggleChatHistoryEnabled(): Promise<void> {
    const next = await setVisitChatHistoryEnabled(!this.chatHistoryEnabled);
    this.chatHistoryEnabled = next;
    this.renderChatHistoryViews(false);
    this.showHostBubble(
      next ? '💾 已开启本机留存（仅存本机，服务端不存）' : '🫥 已切换阅后即焚（后续聊天不写入本机）',
      2400,
    );
  }

  private async handleChatHistoryClearClick(): Promise<void> {
    if (this.currentChatRecords.length === 0) return;
    const now = Date.now();
    if (now > this.chatClearConfirmUntil) {
      this.chatClearConfirmUntil = now + 3500;
      for (const btn of [this.btnChatClearEl, this.btnCoopChatClearEl]) {
        if (!btn) continue;
        btn.classList.add('is-confirm');
        btn.textContent = '确认?';
      }
      if (this.chatClearConfirmTimer !== null) window.clearTimeout(this.chatClearConfirmTimer);
      this.chatClearConfirmTimer = window.setTimeout(() => {
        this.resetChatClearConfirm();
      }, 3550);
      return;
    }
    this.resetChatClearConfirm();
    this.currentChatRecords = [];
    this.renderChatHistoryViews(false);
    const persistUid = this.getPersistablePeerUid();
    if (persistUid) {
      await clearVisitChatHistory(persistUid, this.identityScope);
    }
  }

  private renderChatHistoryViews(scrollToBottom = false): void {
    const isAnon = Boolean(this.room?.anonymous);
    const isDemo = this.demoMode;
    const metaText = isDemo
      ? '🐾 演示仅本次可见'
      : isAnon
        ? '🎲 匿名仅本局 · 加好友留存'
        : this.chatHistoryEnabled
          ? '🔒 仅存本机 · 服务端不存'
          : '🫥 阅后即焚 · 不写硬盘';
    const isEphemeral = isDemo || isAnon || !this.chatHistoryEnabled;

    for (const metaEl of [this.chatHistoryMetaEl, this.coopChatHistoryMetaEl]) {
      if (!metaEl) continue;
      metaEl.textContent = metaText;
      metaEl.classList.toggle('is-ephemeral', isEphemeral);
    }

    for (const toggleBtn of [this.btnChatSaveToggleEl, this.btnCoopChatSaveToggleEl]) {
      if (!toggleBtn) continue;
      toggleBtn.textContent = this.chatHistoryEnabled ? '💾 留存' : '🫥 不存';
      toggleBtn.classList.toggle('is-off', !this.chatHistoryEnabled);
      toggleBtn.title = this.chatHistoryEnabled
        ? '当前会保存在本机（最多保留200条/30天，服务端从不留存）；点击切换为阅后即焚'
        : '当前为阅后即焚模式（新消息仅本次会话可见，退出即清空）；点击恢复本机留存';
    }

    for (const clearBtn of [this.btnChatClearEl, this.btnCoopChatClearEl]) {
      if (!clearBtn) continue;
      clearBtn.disabled = this.currentChatRecords.length === 0;
    }

    const containers = [this.chatHistoryListEl, this.coopChatHistoryListEl];
    const nowMs = Date.now();
    const peerLabel = this.getPeerDisplayName();

    for (const container of containers) {
      if (!container) continue;
      const wasNearBottom =
        scrollToBottom || container.scrollHeight - container.scrollTop - container.clientHeight < 28;
      container.innerHTML = '';

      if (this.currentChatRecords.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'vcp-history-empty';
        empty.textContent = isAnon
          ? '本局匿名气泡会暂存在这里，离开自动清空'
          : this.chatHistoryEnabled
            ? '暂无聊天记录 · 发气泡或小纸条会保存在本机'
            : '阅后即焚中 · 本次对话离开房间后自动清空';
        container.appendChild(empty);
        continue;
      }

      const frag = document.createDocumentFragment();
      for (const rec of this.currentChatRecords) {
        const row = document.createElement('div');
        row.className = `vcp-msg-row ${rec.dir === 'self' ? 'is-self' : 'is-peer'}${rec.kind === 'note' ? ' is-note' : ''}`;

        const bubble = document.createElement('button');
        bubble.type = 'button';
        bubble.className = 'vcp-msg-bubble';
        bubble.title = '点击复制此消息';
        const prefix = rec.kind === 'note' ? `${rec.gift || '📝'} ` : '';
        bubble.textContent = `${prefix}${rec.text}`;
        bubble.addEventListener('mousedown', (e) => e.preventDefault());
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

        const meta = document.createElement('span');
        meta.className = 'vcp-msg-meta';
        const who = rec.dir === 'self' ? '我' : (rec.senderNick || peerLabel);
        const timeStr = formatVisitChatTime(rec.ts, nowMs);
        meta.textContent = timeStr ? `${who} · ${timeStr}` : who;

        row.append(bubble, meta);
        frag.appendChild(row);
      }
      container.appendChild(frag);
      if (wasNearBottom) {
        container.scrollTop = container.scrollHeight;
      }
    }
  }

  private handleRelayMessage(msg: Record<string, unknown>): void {
    const t = String(msg.t || '');
    const peerNick = this.room?.peer.nick ?? '好友';

    if (t === 'v_skin') {
      const app = sanitizeIncomingAppearance(msg.appearance);
      if (app && this.room) {
        const prevSkinId = this.peerAppearance?.skin?.id ?? '';
        const nextSkinId = app.skin?.id ?? '';
        if (nextSkinId !== prevSkinId || (!app.hasCustomParts3D && !app.plazaShortCode)) {
          this.peerCustomParts3D = null;
          this.peerCustomPartsSkinId = '';
          this.skinPartsAssembler.clear();
        }
        this.peerAppearance = app;
        if (
          app.hasCustomParts3D &&
          !app.plazaShortCode &&
          (!this.peerCustomParts3D || this.peerCustomPartsSkinId !== nextSkinId)
        ) {
          this.requestPeerSkinParts(nextSkinId || 'custom');
        }
        this.applyGuestSkin(this.room.peer.breed, this.room.peer.nick);
        this.syncIndependentGuestWindow();
        this.host.onVisitRoomChanged(this.room, false, this.peerAppearance);
      }
      return;
    }
    if (t === 'v_skin_parts_req') {
      if (!this.room || this.demoMode) return;
      const rawParts = this.host.getHostCustomParts3D?.() ?? null;
      if (!rawParts) return;
      const hostSkinId = this.host.getHostAppearance()?.skin?.id?.trim() || '';
      const reqSkinId = typeof msg.skinId === 'string' ? msg.skinId.trim().slice(0, 96) : '';
      const targetSkinId = hostSkinId || reqSkinId || 'custom';
      const now = Date.now();
      const lastUpload = this.lastSkinPartsUploadAt.get(targetSkinId) ?? 0;
      if (now - lastUpload < 2500) return;
      this.lastSkinPartsUploadAt.set(targetSkinId, now);
      sendCustomPartsInChunks((frame) => this.client.sendRelay(frame), targetSkinId, rawParts);
      return;
    }
    if (t === 'v_skin_parts_chunk') {
      const done = this.skinPartsAssembler.feed(msg);
      if (done && this.room) {
        const curSkinId = this.peerAppearance?.skin?.id ?? '';
        if (!curSkinId || done.skinId === curSkinId || done.skinId === 'custom') {
          this.peerCustomParts3D = done.parts;
          this.peerCustomPartsSkinId = done.skinId;
          if (!this.usesIndependentGuestWindow()) {
            this.applyGuestSkin(this.room.peer.breed, this.room.peer.nick);
          }
          this.syncIndependentGuestWindow(true);
          this.host.onVisitRoomChanged(this.room, this.demoMode, this.peerAppearance);
        }
      }
      return;
    }
    if (t === 'v_prop') {
      const prop = normalizeVisitGuestProp(msg.prop);
      const changed = prop !== this.peerGuestProp;
      const explicitDetach = Boolean(msg.detach);
      this.peerGuestProp = prop;
      const displayPeer = this.getPeerDisplayName();
      if (this.usesIndependentGuestWindow()) {
        const prevMode = this.guestDockMode;
        const shouldDetach = explicitDetach && !this.isSeparatedCompanionDockMode(prevMode);
        if (shouldDetach) {
          if (prevMode === 'co-type') {
            this.releaseSharedDeskGuestInputs();
          }
          this.guestDockMode = 'beside';
          this.guestAside = false;
          void invoke('set_visit_guest_dock_mode', { mode: 'beside' }).catch(() => {});
          this.syncStackRideLoop();
          this.syncHostCoTypeShift();
          if (prevMode === 'co-type') {
            this.host.requestLayoutRefresh();
          }
          catAudio.playSoftLand();
        }
        const announce =
          shouldDetach || changed
            ? this.buildGuestPropSwitchBubble(prop, shouldDetach ? prevMode : null, displayPeer)
            : undefined;
        this.syncIndependentGuestWindow();
        this.emitGuestWindowFx({ kind: 'prop', prop, announce });
      } else {
        const prevMode = this.guestDockMode;
        const shouldDetach =
          explicitDetach && this.phase === 'visiting' && (!this.guestAside || prevMode === 'stack');
        const detachedFrom: VisitGuestDockMode | null = shouldDetach
          ? prevMode === 'stack'
            ? 'stack'
            : 'co-type'
          : null;
        if (shouldDetach) {
          if (prevMode !== 'stack') {
            this.releaseSharedDeskGuestInputs();
          }
          this.guestDockMode = 'beside';
          this.guestAside = true;
          if (this.guestEngine3d) {
            setCatDeskRenderMode(this.guestEngine3d, 'hidden');
            this.syncEmbeddedGuestCompanion();
          }
          this.host.requestLayoutRefresh();
          this.onStageLayoutUpdated();
          catAudio.playSoftLand();
        }
        const announce =
          shouldDetach || changed
            ? this.buildGuestPropSwitchBubble(prop, detachedFrom, displayPeer)
            : undefined;
        this.guestCompanion3d?.setPropMode(prop);
        if (this.guestAside && (changed || shouldDetach)) {
          this.guestCompanion3d?.pulseCompanionActivity(2.6);
        }
        if (announce) {
          this.showGuestBubble(announce, 3000);
        }
      }
      this.syncHostHoverPillUI();
      this.broadcastState();
      return;
    }
    if (t === 'v_key') {
      if (this.phase === 'visiting' && !this.host.isPianoActive()) {
        this.pulseGuestDeskKey(Number(msg.z ?? 1));
      }
      return;
    }
    if (t === 'v_pet_move') {
      const zone = msg.zone === 'head' ? 'head' : 'chin';
      const petX = typeof msg.petX === 'number' && Number.isFinite(msg.petX) ? msg.petX : 0;
      const host3d = this.host.getHostEngine3D();
      if (host3d) {
        host3d.applyRemotePet(zone, petX);
      } else {
        this.host.getHostEngine2D?.()?.applyRemotePet(zone, petX);
        const now = performance.now();
        if (now - this.last2dPetMoveFxAt >= 520) {
          this.last2dPetMoveFxAt = now;
          this.spawnHearts(false, 2);
        }
      }
      this.playPurrBurst(zone === 'chin' ? 'chin' : 'normal', 720);
      return;
    }
    if (t === 'v_cursor') {
      if (msg.off) {
        this.hidePeerCursorOnHost();
        return;
      }
      const x = Number(msg.x);
      const y = Number(msg.y);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        const act = typeof msg.act === 'string' ? msg.act : 'hover';
        const space: 'cat' | 'canvas' = msg.sp === 'cat' ? 'cat' : 'canvas';
        this.showPeerCursorOnHost(x, y, act, space);
      }
      return;
    }
    if (t === 'v_pet') {
      const kind = msg.kind === 'head' ? 'head' : 'chin';
      const host3d = this.host.getHostEngine3D();
      if (host3d) {
        host3d.applyRemotePet(kind, 0);
      } else {
        this.host.getHostEngine2D?.()?.applyRemotePet(kind, 0);
      }
      this.playPurrBurst(kind === 'chin' ? 'chin' : 'normal', 1350);
      this.showHostBubble(
        kind === 'chin' ? `💛 ${peerNick} 挠了挠你的下巴！` : `💛 ${peerNick} 摸了摸你的猫猫头！`,
        2800,
      );
      this.spawnHearts(false, 5);
      return;
    }
    if (t === 'v_pat') {
      const host3d = this.host.getHostEngine3D();
      if (host3d) {
        host3d.applyRemoteTap('body');
      } else {
        this.host.getHostEngine2D?.()?.applyRemoteTap('body');
      }
      catAudio.playSoftLand();
      this.showHostBubble(`👋 ${peerNick} 拍了拍你的小猫头！`, 2500);
      this.spawnHearts(false, 3);
      return;
    }
    if (t === 'v_tail') {
      const host3d = this.host.getHostEngine3D();
      if (host3d) {
        host3d.triggerTailPokeDemo();
      } else {
        this.host.getHostEngine2D?.()?.triggerTailPokeDemo();
        catAudio.playSoftLand();
        this.spawnHearts(false, 2);
      }
      this.showHostBubble(
        msg.escalated ? `💢 ${peerNick} 扯你尾巴触发老吴啦！！` : `😾 ${peerNick} 戳了你的尾巴！`,
        2600,
      );
      return;
    }
    if (t === 'v_boop') {
      const host3d = this.host.getHostEngine3D();
      if (host3d) {
        host3d.triggerBoopDemo();
      } else {
        this.host.getHostEngine2D?.()?.triggerBoopDemo();
        catAudio.playSoftLand();
        this.spawnHearts(false, 2);
      }
      this.showHostBubble(`🤧 ${peerNick} 点了你的鼻头！`, 2400);
      return;
    }
    if (t === 'v_treat') {
      const f = msg.flavor === 'chicken' || msg.flavor === 'lobster' ? msg.flavor : 'salmon';
      const meta = TREAT_FLAVOR_META[f];
      const { hostPct } = this.getCatCenterPcts();
      const targetEngine = this.host.getHostEngine3D() ?? this.host.getHostEngine2D?.() ?? null;
      playTreatStickFx(this.layerEl, f, hostPct, targetEngine);
      this.showHostBubble(`${meta.emoji} ${peerNick} 隔空投喂了${meta.label}猫条！`, 3000);
      this.spawnHearts(false, 5);
      return;
    }
    if (t === 'v_yarn') {
      const dir: 1 | -1 = msg.dir === -1 ? -1 : 1;
      if (msg.bat && this.yarnBall.isActive()) {
        this.yarnBall.bat(dir);
      } else {
        this.launchSharedYarnBall(false, dir);
      }
      return;
    }
    if (t === 'v_focus_start') {
      const dur = Math.max(60, Math.min(7200, Number(msg.durationSec ?? 1500)));
      const startAt = Number(msg.startAtServerMs ?? 0);
      this.startFocusPomodoro(dur, false, startAt);
      return;
    }
    if (t === 'v_focus_stop') {
      this.stopFocusPomodoro(false);
      this.showHostBubble(`🍅 ${peerNick} 结束了双猫专注`, 2200);
      return;
    }
    if (t === 'v_focus_hb') {
      if (this.focusActive) {
        const peerIdle = Number(msg.idleSec ?? 0);
        if (peerIdle >= 120 && Date.now() - this.lastSlackerWarnAt > 45_000) {
          this.lastSlackerWarnAt = Date.now();
          this.showGuestBubble(`👀 抓到 ${peerNick} 摸鱼超过 2 分钟啦！`, 3600);
          catAudio.playAgentNotice('waiting');
        }
      }
      return;
    }
    if (t === 'v_snap') {
      this.triggerShutterFlash();
      this.showHostBubble(`📸 ${peerNick} 拍下了一张双猫拍立得合影！`, 2800);
      return;
    }
    if (t === 'v_note') {
      if (this.room && !this.demoMode && this.room.freeChatUnlocked === false) return;
      const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 36) : '';
      const gift = typeof msg.gift === 'string' && msg.gift ? msg.gift.slice(0, 6) : '📝';
      if (text) {
        this.pinStickyNote({ fromNick: peerNick, text, gift, createdAt: Date.now() });
        this.recordChatMessage('peer', 'note', text, gift);
      }
      return;
    }
    if (t === 'v_note_moderated') {
      const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 36) : '喵喵喵~';
      const muted = Boolean(msg.muted);
      this.syncModeratedChatRecord('note', text);
      this.lastNotice = muted
        ? '🐾 触发敏感词过多，自由聊天暂时冷却中~'
        : `🐾 便签已自动转为「${text}」`;
      this.lastNoticeKind = 'warn';
      this.showHostBubble(`🐾 ${text}`, 3200);
      this.broadcastState();
      return;
    }
    if (t === 'v_bubble_moderated') {
      const txt = String(msg.text || '喵喵喵~').trim().slice(0, 32);
      const level = String(msg.level || 'l2');
      const muted = Boolean(msg.muted);
      if (txt) {
        this.syncModeratedChatRecord('bubble', txt);
        this.showHostBubble(`💬 ${txt}`, 3600);
      }
      if (muted) {
        this.lastNotice = '🐾 触发敏感词过多，自由聊天暂时冷却中~';
        this.lastNoticeKind = 'warn';
        this.broadcastState();
      } else if (level === 'l1') {
        this.lastNotice = '🐾 含敏感内容，已自动转为「喵喵喵~」';
        this.lastNoticeKind = 'warn';
        this.broadcastState();
      }
      return;
    }
    if (t === 'v_bubble' || t === 'p_bubble') {
      if (this.room && !this.demoMode && this.room.freeChatUnlocked === false) {
        if (t !== 'v_bubble') return;
        const presetId = typeof msg.presetId === 'string' ? msg.presetId.trim() : '';
        const preset = VISIT_STRANGER_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;
        this.showGuestBubble(`💬 ${preset.text}`, 4800);
        this.recordChatMessage('peer', 'bubble', preset.text);
        return;
      }
      const txt = String(msg.text || '').trim().slice(0, 32);
      if (txt) {
        this.showGuestBubble(`💬 ${txt}`, 4800);
        this.recordChatMessage('peer', 'bubble', txt);
      }
      return;
    }
    if (t === 'p_score_chunk') {
      const piece = this.scoreAssembler.feed(msg);
      if (piece) {
        this.host.onReceivedTransientCustomPiece(piece);
      }
      return;
    }
    if (t === 'p_invite' || t === 'p_open') {
      if (!this.room) return;
      const pieceKey = normalizePianoPieceKey(typeof msg.pieceKey === 'string' ? msg.pieceKey : 'canon-d');
      const builtinMeta = BUILTIN_PIECE_META[pieceKey as BuiltinPieceMetaId];
      const pieceTitle =
        typeof msg.pieceTitle === 'string' && msg.pieceTitle.trim()
          ? msg.pieceTitle.trim()
          : (builtinMeta?.title ?? '4K 钢琴合弹');
      const lanesRaw = Number(msg.lanes ?? 4);
      const lanes: 2 | 4 | 6 = lanesRaw === 2 || lanesRaw === 6 ? lanesRaw : 4;
      const diffRaw = String(msg.difficulty ?? 'easy');
      const difficulty: 'easy' | 'halfbeat' | 'normal' | 'master' =
        diffRaw === 'halfbeat' || diffRaw === 'normal' || diffRaw === 'master' ? diffRaw : 'easy';
      const section: PianoCoopSection = msg.section === 'full' ? 'full' : 'highlight';
      this.showIncomingPianoInvite({
        fromUid: this.room.peer.uid,
        fromNick: this.getPeerDisplayName(),
        pieceKey,
        pieceTitle,
        lanes,
        difficulty,
        section,
      });
      return;
    }
    if (t === 'v_piano_invite_cancel') {
      if (this.pendingPianoInvite) {
        const peerName = this.getPeerDisplayName();
        this.pendingPianoInvite = null;
        document.body.classList.remove('visit-knock-priority');
        this.knockCardEl.classList.add('hidden');
        this.syncMainPriorityOnTop();
        this.lastNotice = `🎹 ${peerName} 取消了弹琴邀请`;
        this.lastNoticeKind = 'info';
        this.showHostBubble(`🎹 ${peerName} 取消了弹琴邀请`, 3000);
        this.host.requestLayoutRefresh();
        this.onStageLayoutUpdated();
        this.broadcastState();
      }
      return;
    }
    if (t === 'p_invite_reply') {
      if (!this.room) return;
      const displayPeer = this.getPeerDisplayName();
      if (!msg.accept) {
        if (this.outgoingInvite?.kind === 'piano') {
          this.clearOutgoingInvite(false);
        }
        const declinedTitle =
          (typeof msg.pieceTitle === 'string' && msg.pieceTitle.trim()) ||
          this.lastOutgoingPianoInviteTitle ||
          '';
        const declineMsg = declinedTitle
          ? `😅 ${displayPeer} 婉拒了《${declinedTitle}》合奏邀请`
          : `😅 ${displayPeer} 婉拒了钢琴合奏邀请`;
        this.lastNotice = declineMsg;
        this.lastNoticeKind = 'warn';
        catAudio.playAgentNotice('waiting');
        this.showHostBubble(declineMsg, 4600);
        if (this.usesIndependentGuestWindow()) {
          this.emitGuestWindowFx({ kind: 'bubble', text: '😅 稍后再一起合奏喵~', ms: 3200 });
        }
        this.broadcastState();
        return;
      }
      this.clearOutgoingInvite(false);
      const pieceKey = normalizePianoPieceKey(
        typeof msg.pieceKey === 'string' && msg.pieceKey ? msg.pieceKey : this.host.getPreferredPianoPiece().key,
      );
      const lanesRaw = Number(msg.lanes ?? 4);
      const lanes: 2 | 4 | 6 = lanesRaw === 2 || lanesRaw === 6 ? lanesRaw : 4;
      const diffRaw = String(msg.difficulty ?? 'easy');
      const difficulty: 'easy' | 'halfbeat' | 'normal' | 'master' =
        diffRaw === 'halfbeat' || diffRaw === 'normal' || diffRaw === 'master' ? diffRaw : 'easy';
      const section: PianoCoopSection =
        msg.section === 'full'
          ? 'full'
          : msg.section === 'highlight'
            ? 'highlight'
            : this.pianoPickerSelection.section;
      // Guarantee custom/MCP score (e.g. 《曹操》) is synced on BOTH sides right before launching Piano Co-op!
      const reSyncPiece =
        (this.lastInvitedCustomPiece && this.lastInvitedCustomPiece.customId === pieceKey
          ? this.lastInvitedCustomPiece
          : null) ?? this.resolveLocalCustomPianoPiece(pieceKey);
      if (reSyncPiece) {
        this.host.onReceivedTransientCustomPiece(reSyncPiece);
        sendCustomPieceInChunks((p) => this.client.sendRelay(p), reSyncPiece);
      }
      this.showHostBubble(`🎉 ${displayPeer} 接受邀请！马上同步开弹 🎹`, 2200);
      this.host.onRequestOpenPianoCoop({
        peer: this.room.peer,
        role: this.room.role,
        demoMode: false,
        pieceKey,
        difficulty,
        lanes,
        section,
        waitForSyncStart: true,
      });
      return;
    }
    if (t === 'v_game_invite') {
      if (!this.room) return;
      const game: VisitCoopGameId = msg.game === 'cafe' ? 'cafe' : 'fishing';
      this.showIncomingGameInvite({
        fromUid: this.room.peer.uid,
        fromNick: this.getPeerDisplayName(),
        game,
      });
      return;
    }
    if (t === 'v_game_invite_cancel') {
      const cancelGame = msg.game === 'cafe' ? 'cafe' : msg.game === 'fishing' ? 'fishing' : null;
      if (this.pendingGameInvite && (!cancelGame || this.pendingGameInvite.game === cancelGame)) {
        const peerName = this.getPeerDisplayName();
        const emoji = this.pendingGameInvite.game === 'cafe' ? '☕' : '🎣';
        this.pendingGameInvite = null;
        document.body.classList.remove('visit-knock-priority');
        this.knockCardEl.classList.add('hidden');
        this.syncMainPriorityOnTop();
        this.lastNotice = `${emoji} ${peerName} 取消了邀请`;
        this.lastNoticeKind = 'info';
        this.showHostBubble(`${emoji} ${peerName} 取消了邀请`, 3000);
        this.host.requestLayoutRefresh();
        this.onStageLayoutUpdated();
        this.broadcastState();
      }
      return;
    }
    if (t === 'v_game_invite_reply') {
      if (!this.room) return;
      const displayPeer = this.getPeerDisplayName();
      const game: VisitCoopGameId = msg.game === 'cafe' ? 'cafe' : 'fishing';
      const label = game === 'cafe' ? '双猫咖啡厅' : '双猫钓鱼';
      const emoji = game === 'cafe' ? '☕' : '🎣';
      if (!msg.accept) {
        if (this.outgoingInvite?.kind === game) {
          this.clearOutgoingInvite(false);
        }
        const declineMsg = `😅 ${displayPeer} 婉拒了${label}邀请`;
        this.lastNotice = declineMsg;
        this.lastNoticeKind = 'warn';
        catAudio.playAgentNotice('waiting');
        this.showHostBubble(declineMsg, 4600);
        if (this.usesIndependentGuestWindow()) {
          this.emitGuestWindowFx({ kind: 'bubble', text: `😅 稍后再一起玩${label}喵~`, ms: 3200 });
        }
        this.broadcastState();
        return;
      }
      this.clearOutgoingInvite(false);
      this.showHostBubble(`🎉 ${displayPeer} 接受邀请！马上开启${emoji} ${label}`, 2400);
      this.launchCoopGameWindow(game);
      return;
    }
    if (t.startsWith('v_fish_') || t.startsWith('v_cafe_')) {
      if (t === 'v_fish_exit' || t === 'v_cafe_exit') {
        this.clearCoopRemoteExitFailsafeTimer();
      }
      this.host.onRemoteCoopMessage?.(msg);
      if (t === 'v_fish_exit' || t === 'v_cafe_exit') {
        const exitedGame: VisitCoopGameId = t === 'v_cafe_exit' ? 'cafe' : 'fishing';
        const label = exitedGame === 'cafe' ? '双猫咖啡厅' : '双猫钓鱼';
        if (this.pendingGameInvite?.game === exitedGame) {
          this.pendingGameInvite = null;
          document.body.classList.remove('visit-knock-priority');
          this.knockCardEl.classList.add('hidden');
          this.syncMainPriorityOnTop();
          this.host.requestLayoutRefresh();
          this.onStageLayoutUpdated();
        }
        // Failsafe ONLY if peer exit arrived while the desktop co-op module was still mounting asynchronously
        if (this.host.getActiveCoopGame?.() === exitedGame) {
          this.coopRemoteExitFailsafeTimer = window.setTimeout(() => {
            this.coopRemoteExitFailsafeTimer = null;
            if (this.host.getActiveCoopGame?.() === exitedGame) {
              this.host.onCloseCoopGame?.(true);
              this.showHostBubble(`👋 ${this.getPeerDisplayName()} 已退出${label}回到桌面`, 2600);
            }
          }, 1250);
        }
      }
      return;
    }
    if (t.startsWith('v_plugin_')) {
      this.host.onRemotePluginMessage?.(msg);
      if (t === 'v_plugin_invite') {
        void this.showIncomingPluginInvite(msg);
      } else if (t === 'v_plugin_invite_reply') {
        const pid = typeof msg.pluginId === 'string' ? msg.pluginId.trim() : '';
        const accept = Boolean(msg.accept);
        const matchingOutgoing =
          this.outgoingInvite?.kind === 'plugin' && (!pid || this.outgoingInvite.pluginId === pid)
            ? this.outgoingInvite
            : null;
        const title = matchingOutgoing?.title?.trim() || pid || '联机技能';
        if (!pid || this.outgoingPluginInvite?.id === pid) {
          this.outgoingPluginInvite = null;
        }
        if (matchingOutgoing) {
          this.clearOutgoingInvite(false);
        }
        const displayPeer = this.getPeerDisplayName();
        if (accept) {
          if (pid && this.host.isTauri) {
            this.autoJoinedPlugin = { id: pid, at: Date.now() };
            const acceptMsg = `🎉 ${displayPeer} 接受了《${title}》，正在打开联机窗口…`;
            this.lastNotice = acceptMsg;
            this.lastNoticeKind = 'ok';
            this.showHostBubble(acceptMsg, 2600);
            this.broadcastState();
            void invoke('skills_open_window', { id: pid }).catch((err) => {
              if (this.autoJoinedPlugin?.id === pid) {
                this.autoJoinedPlugin = null;
              }
              this.showHostBubble(`⚠️ 打开《${title}》失败：${String(err || '')}`, 3600);
            });
          }
        } else {
          const declineMsg = `😅 ${displayPeer} 暂时婉拒了《${title}》邀请`;
          this.lastNotice = declineMsg;
          this.lastNoticeKind = 'warn';
          catAudio.playAgentNotice('waiting');
          this.showHostBubble(declineMsg, 4200);
          this.broadcastState();
        }
      } else if (t === 'v_plugin_invite_cancel') {
        this.pluginInviteSeq++;
        const pid = typeof msg.pluginId === 'string' ? msg.pluginId : '';
        if (this.pendingPluginInvite && (!pid || this.pendingPluginInvite.pluginId === pid)) {
          const name = this.pendingPluginInvite.skillName;
          const peerName = this.getPeerDisplayName();
          this.pendingPluginInvite = null;
          document.body.classList.remove('visit-knock-priority');
          this.knockCardEl.classList.add('hidden');
          this.syncMainPriorityOnTop();
          this.showHostBubble(`🎮 ${peerName} 取消了《${name}》邀请`, 2800);
          this.host.requestLayoutRefresh();
          this.onStageLayoutUpdated();
          this.broadcastState();
        }
      }
      return;
    }
    if (t.startsWith('p_')) {
      this.host.onRemotePianoMessage(msg);
    }
  }

  private pulseGuestDeskKey(zone: number): void {
    if (this.usesIndependentGuestWindow()) {
      this.emitGuestWindowFx({ kind: 'key', zone });
      return;
    }
    if (!this.guestEngine3d) return;
    if (this.guestAside) {
      // Separated embedded fallback: pulse companion prop animation instead of fake typing!
      this.guestCompanion3d?.pulseCompanionActivity(2.4);
      return;
    }
    const guestIsRight = this.peekSide === 'right';
    const idx = Math.abs(zone) * 3 + Math.floor(Math.random() * 4);
    const guestVk = this.guestAside
      ? GUEST_CO_VKS[idx % GUEST_CO_VKS.length]
      : (guestIsRight ? GUEST_RIGHT_SHARED_ROWS : GUEST_LEFT_SHARED_ROWS)[1 + (idx % 2)][idx % 6];
    this.guestEngine3d.onKeyDown(guestVk, false, false, true);
    window.setTimeout(() => this.guestEngine3d?.onKeyUp(guestVk), 95);
    if (!this.guestAside) {
      const host3d = this.host.getHostEngine3D();
      if (host3d) {
        const deskPool = guestIsRight ? SHARED_RIGHT_DESK_VKS : SHARED_LEFT_DESK_VKS;
        const deskVk = deskPool[idx % deskPool.length];
        host3d.pressDeskKeyOnly(deskVk, false);
        window.setTimeout(() => host3d.releaseDeskKeyOnly(deskVk), 95);
      }
    }
  }

  private applyLayerTransforms(): void {
    if (this.usesIndependentGuestWindow()) {
      document.documentElement.style.setProperty('--visit-host-shift-x', '0%');
      this.syncHostCoTypeShift();
      this.repositionVisitBubbles();
      return;
    }
    const dir = this.peekSide === 'right' ? 1 : -1;
    this.layerEl.dataset.side = this.peekSide;

    if (this.phase === 'peeking') {
      // Authentic inward-facing doorframe peek!
      // Always prefers RIGHT side (only flips LEFT if pinned hard against right monitor edge).
      // Adapts outward shift to actual Tauri horizontal apron so the peeking cat sits CLEANLY BESIDE
      // the host cat (zero overlap on host cat's face!), while gracefully tucking to -4% in narrow webview!
      this.guestEngine3d?.setPeekEdge(this.peekSide);
      document.documentElement.style.setProperty('--visit-host-shift-x', '0%');
      const stageRect = this.layerEl.getBoundingClientRect();
      if (stageRect.width < 16 || stageRect.height < 16) return;
      const stageW = Math.max(180, stageRect.width || 320);
      const aprons = this.host.getHorizontalAprons();
      const availPx = this.peekSide === 'right' ? aprons.right : aprons.left;
      const shiftPct = this.host.isTauri
        ? Math.max(-4, Math.min(20, Math.round(((availPx - 10) / stageW) * 100)))
        : -4;

      this.guestCanvasEl.style.setProperty('--vg-dir', String(dir));
      this.guestCanvasEl.style.setProperty('--vg-x', `${dir * shiftPct}%`);
      this.guestCanvasEl.style.setProperty('--vg-y', `-2%`);
      this.guestCanvasEl.style.setProperty('--vg-scale', '1');
      this.guestCanvasEl.style.setProperty('--vg-rot', '0deg');

      // Subtle glowing portal/doorframe seam flush with the guest canvas outer gripping edge!
      const seamPct = this.peekSide === 'right' ? 100 + shiftPct : -shiftPct;
      this.peekSeamEl.style.left = `${seamPct}%`;
      const peekReady =
        this.phase === 'peeking' &&
        this.guestPeekBuildRaf === 0 &&
        !this.guestPeekCompiling &&
        Boolean(this.guestEngine3d);
      this.peekSeamEl.classList.toggle('hidden', !peekReady);

      // Peeking head & gripping paws sit 0..28% inward from seamPct (center ~14% inward)
      const peekHeadPct = seamPct - dir * 14;
      const cardCenterPct = 50 + dir * Math.min(44, 30 + Math.max(0, shiftPct * 0.65));
      const cardRect = this.knockCardEl.getBoundingClientRect();
      const cardW = Math.max(154, cardRect.width || 196);
      const cardH = Math.max(60, cardRect.height || 66);
      const rawCardCenterX = stageRect.left + stageRect.width * (cardCenterPct / 100);
      const clampedCardCenterX = this.clampElementXInViewport(
        this.knockCardEl,
        stageRect,
        rawCardCenterX,
        cardW,
        8,
      );
      // Place knock card cleanly ABOVE `#overhead-stack` (e.g. Codex / Claude thinking bubble) with zero overlap!
      const overheadEl = document.getElementById('overhead-stack');
      const minTopPx = -stageRect.top + cardH + 6;
      let knockTopPx = Math.max(minTopPx, stageRect.height * 0.16);
      let overlapsOverhead = false;
      if (overheadEl && !overheadEl.classList.contains('hidden') && stageRect.height > 20) {
        const ovRect = overheadEl.getBoundingClientRect();
        if (ovRect.height > 8) {
          const horizOverlap =
            clampedCardCenterX + cardW * 0.5 > ovRect.left - 6 &&
            clampedCardCenterX - cardW * 0.5 < ovRect.right + 6;
          if (horizOverlap) {
            const desiredAboveOv = ovRect.top - stageRect.top - 10;
            knockTopPx = Math.max(minTopPx, Math.min(knockTopPx, desiredAboveOv));
            overlapsOverhead = stageRect.top + knockTopPx > ovRect.top - 4;
          }
        }
      }
      document.body.classList.toggle('visit-knock-priority', overlapsOverhead);
      this.knockCardEl.style.top = `${Math.round(knockTopPx)}px`;
      this.hitBoxEl.style.left = `${peekHeadPct - 16}%`;
      this.hitBoxEl.style.top = `18%`;
      this.hitBoxEl.style.width = `32%`;
      this.hitBoxEl.style.height = `54%`;
      if (this.getActiveOutgoingBarState()) {
        this.renderOutgoingInviteBar();
        this.positionOutgoingInviteBar();
      }
      return;
    }

    this.peekSeamEl.classList.add('hidden');

    if (this.phase === 'visiting') {
      const isStack = this.guestDockMode === 'stack';
      const guestShift = isStack ? 0 : this.guestAside ? dir * 64 : dir * 24;
      const hostShift = isStack || this.guestAside ? 0 : -dir * 10;
      document.documentElement.style.setProperty('--visit-host-shift-x', `${hostShift}%`);
      this.guestCanvasEl.style.setProperty('--vg-x', `${guestShift}%`);
      this.guestCanvasEl.style.setProperty('--vg-y', isStack ? '-46%' : this.guestAside ? '0%' : '-1%');
      this.guestCanvasEl.style.setProperty('--vg-scale', '1');
      this.guestCanvasEl.style.setProperty('--vg-rot', '0deg');

      const gxPct = 50 + guestShift;
      this.repositionVisitBubbles();
      let overlapsOverhead = false;
      if (
        this.pendingKnock ||
        this.pendingPianoInvite ||
        this.pendingGameInvite ||
        this.pendingPluginInvite ||
        this.pendingFriendReqCard
      ) {
        this.knockCardEl.classList.remove('hidden');
        const stageRect = this.layerEl.getBoundingClientRect();
        const cardRect = this.knockCardEl.getBoundingClientRect();
        const cardW = Math.max(154, cardRect.width || 196);
        const cardH = Math.max(60, cardRect.height || 66);
        const rawCenterX = stageRect.left + stageRect.width * (gxPct / 100);
        const clampedCardCenterX = this.clampElementXInViewport(
          this.knockCardEl,
          stageRect,
          rawCenterX,
          cardW,
          8,
        );
        const overheadEl = document.getElementById('overhead-stack');
        const minTopPx = -stageRect.top + cardH + 6;
        let knockTopPx = Math.max(minTopPx, stageRect.height * 0.14);
        if (overheadEl && !overheadEl.classList.contains('hidden') && stageRect.height > 20) {
          const ovRect = overheadEl.getBoundingClientRect();
          if (ovRect.height > 8) {
            const horizOverlap =
              clampedCardCenterX + cardW * 0.5 > ovRect.left - 6 &&
              clampedCardCenterX - cardW * 0.5 < ovRect.right + 6;
            if (horizOverlap) {
              const desiredAboveOv = ovRect.top - stageRect.top - 10;
              knockTopPx = Math.max(minTopPx, Math.min(knockTopPx, desiredAboveOv));
              overlapsOverhead = stageRect.top + knockTopPx > ovRect.top - 4;
            }
          }
        }
        this.knockCardEl.style.top = `${Math.round(knockTopPx)}px`;
      }
      document.body.classList.toggle('visit-knock-priority', overlapsOverhead);
      if (this.getActiveOutgoingBarState()) {
        this.renderOutgoingInviteBar();
        this.positionOutgoingInviteBar();
      }

      // Cover guest cat head, nose, chin, body AND full curling tail (which reaches ~gxPct + 50% on the right!)
      // so tail pokes ("老吴") & click-through exemption (`visit_hit_rects`) cover 100% of the tail!
      const coverFullRightTail = this.peekSide === 'right' || this.guestAside;
      this.hitBoxEl.style.left = `${gxPct - 24}%`;
      this.hitBoxEl.style.top = `12%`;
      this.hitBoxEl.style.width = `${coverFullRightTail ? 78 : 62}%`;
      this.hitBoxEl.style.height = `76%`;
    } else {
      document.body.classList.remove('visit-knock-priority');
    }
  }

  private scheduleHitRectSync(): void {
    if (this.hitRectSyncRaf) return;
    this.hitRectSyncRaf = requestAnimationFrame(() => {
      this.hitRectSyncRaf = 0;
      this.syncHitRectsNow();
    });
  }

  private syncHitRectsNow(): void {
    if (!this.host.isTauri) return;
    if (this.host.getActiveCoopGame?.()) {
      this.pushHitRects([[0, 0, 1, 1]]);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw < 10 || vh < 10) return;

    let els: HTMLElement[];
    if (this.phase === 'idle') {
      els = [this.outgoingInviteBarEl, this.knockCardEl, this.stickyNoteEl];
    } else if (this.host.isPianoActive()) {
      els = [this.outgoingInviteBarEl, this.knockCardEl, this.polaroidToastEl];
      if (this.isCoopSocialDockActive()) {
        if (this.coopSocialInlineSlotEl) els.push(this.coopSocialInlineSlotEl);
        if (this.coopChatPopoverEl) els.push(this.coopChatPopoverEl);
        if (this.coopFriendReqToastEl) els.push(this.coopFriendReqToastEl);
      }
    } else {
      els = [
        this.outgoingInviteBarEl,
        this.knockCardEl,
        this.hitBoxEl,
        this.hoverPillEl,
        this.posePopoverEl,
        this.propPopoverEl,
        this.chatPopoverEl,
        this.toyPopoverEl,
        this.notePopoverEl,
        this.pianoInvitePopoverEl,
        this.focusPillEl,
        this.yarnBallEl,
        this.polaroidToastEl,
        this.stickyNoteEl,
      ];
    }

    const rects: [number, number, number, number][] = [];
    for (const el of els) {
      if (el.classList.contains('hidden')) continue;
      if (el === this.hoverPillEl && el.classList.contains('is-faded')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const pad = el === this.hoverPillEl ? 8 : el === this.outgoingInviteBarEl ? 6 : 4;
      const x0 = Math.max(0, Math.min(1, (r.left - pad) / vw));
      const y0 = Math.max(0, Math.min(1, (r.top - pad) / vh));
      const x1 = Math.max(x0, Math.min(1, (r.right + pad) / vw));
      const y1 = Math.max(y0, Math.min(1, (r.bottom + pad) / vh));
      if (x1 > x0 && y1 > y0) {
        rects.push([x0, y0, x1, y1]);
      }
    }
    this.pushHitRects(rects);
  }

  private pushHitRects(rects: [number, number, number, number][]): void {
    const key = rects.map((r) => r.map((v) => v.toFixed(3)).join(',')).join('|');
    if (key === this.lastHitRectKey) return;
    this.lastHitRectKey = key;
    if (this.host.isTauri) {
      void invoke('set_visit_hit_rects', { rects }).catch(() => {});
    }
  }

  private wakeHoverPill(stayWhileHovered = false): void {
    const wasFaded = this.hoverPillEl.classList.contains('is-faded');
    this.hoverPillEl.classList.remove('is-faded');
    this.repositionVisitFloatingControls();
    if (wasFaded) {
      if ((this.host.getHostEngine3D()?.getPeekEdge() ?? 'none') !== 'none') {
        this.host.requestLayoutRefresh();
      }
      this.scheduleHitRectSync();
    }
    if (this.usesIndependentGuestWindow() && !this.guestNearMain) {
      // Guarantee AT MOST ONE hover menu bar is ever visible when cats are far apart in `free` mode!
      void emit(VISIT_GUEST_EVENT_PILL_OWNER, { owner: 'main' }).catch(() => {});
    }
    if (this.hoverFadeTimer !== null) {
      window.clearTimeout(this.hoverFadeTimer);
      this.hoverFadeTimer = null;
    }
    if (!stayWhileHovered) {
      this.scheduleHoverPillFade(4200);
    }
  }

  private scheduleHoverPillFade(delayMs = 550): void {
    if (this.hoverFadeTimer !== null) window.clearTimeout(this.hoverFadeTimer);
    this.hoverFadeTimer = window.setTimeout(() => {
      this.hoverFadeTimer = null;
      if (
        !this.hostStageHovered &&
        !this.guestStageHovered &&
        !this.hoverPillHovered &&
        !this.hasAnyPopoverOpen() &&
        this.phase === 'visiting'
      ) {
        const wasVisible = !this.hoverPillEl.classList.contains('is-faded');
        this.hoverPillEl.classList.add('is-faded');
        if (wasVisible && (this.host.getHostEngine3D()?.getPeekEdge() ?? 'none') !== 'none') {
          this.host.requestLayoutRefresh();
        }
        this.scheduleHitRectSync();
      }
    }, delayMs);
  }

  private repositionVisitBubbles(): void {
    const stageRect = this.layerEl.getBoundingClientRect();
    const { hostPct, guestPct } = this.phase === 'visiting' ? this.getCatCenterPcts() : { hostPct: 50, guestPct: 74 };
    const overheadEl = document.getElementById('overhead-stack');
    const ovVisible = Boolean(overheadEl && !overheadEl.classList.contains('hidden'));
    const ovRect = ovVisible && overheadEl ? overheadEl.getBoundingClientRect() : null;
    const hasOv = Boolean(ovRect && ovRect.height > 8 && stageRect.height > 20);
    const hostPeekEdge = this.host.getHostEngine3D()?.getPeekEdge() ?? 'none';
    const liftHostAboveStack =
      this.phase === 'visiting' &&
      this.usesIndependentGuestWindow() &&
      this.guestDockMode === 'stack' &&
      hostPeekEdge === 'none';
    let anyOverlap = false;

    const placeOne = (el: HTMLElement, centerPct: number, isHostBubble: boolean) => {
      if (el.classList.contains('hidden') || stageRect.width < 20 || stageRect.height < 20) {
        el.style.left = `${centerPct}%`;
        el.style.top = '14%';
        return;
      }
      const bRect = el.getBoundingClientRect();
      const bW = Math.max(96, bRect.width || 140);
      const bH = Math.max(26, bRect.height || 30);
      const rawCenterX = stageRect.left + stageRect.width * (centerPct / 100);
      const clampedCenterX = this.clampElementXInViewport(el, stageRect, rawCenterX, bW, 8);

      const minTopPx = -stageRect.top + bH + 6;
      const vh = Math.max(stageRect.height, window.innerHeight || stageRect.height);
      const maxTopPx = Math.max(minTopPx, vh - stageRect.top - 8);
      // In stack mode, lift the host bubble cleanly into the upper headroom so it never collides with
      // the stacked guest cat's face or top mode chip!
      let topPx =
        isHostBubble && liftHostAboveStack
          ? Math.max(minTopPx, -Math.round(stageRect.height * 0.32) - 44)
          : Math.max(minTopPx, stageRect.height * 0.14);
      if (hasOv && ovRect) {
        const horizOverlap =
          clampedCenterX + bW * 0.5 > ovRect.left - 8 && clampedCenterX - bW * 0.5 < ovRect.right + 8;
        if (horizOverlap) {
          const desiredAboveOv = ovRect.top - stageRect.top - 8;
          topPx = Math.max(minTopPx, Math.min(topPx, desiredAboveOv));
          if (stageRect.top + topPx > ovRect.top - 4) {
            anyOverlap = true;
          }
        }
      }
      topPx = Math.min(maxTopPx, Math.max(minTopPx, topPx));
      el.style.top = `${Math.round(topPx)}px`;
    };

    placeOne(this.hostBubbleEl, hostPct, true);
    placeOne(this.guestBubbleEl, guestPct, false);
    document.body.classList.toggle('visit-bubble-priority', anyOverlap);
  }

  private showGuestBubble(text: string, ms = 3000): void {
    if (this.isCoopSocialDockActive()) {
      this.pushCoopSocialBubble('peer', text, ms);
      return;
    }
    if (this.usesIndependentGuestWindow()) {
      this.emitGuestWindowFx({ kind: 'bubble', text, ms });
      return;
    }
    this.guestBubbleEl.textContent = text;
    this.guestBubbleEl.classList.remove('hidden');
    this.repositionVisitBubbles();
    this.host.requestLayoutRefresh();
    requestAnimationFrame(() => this.repositionVisitBubbles());
    if (this.guestBubbleTimer !== null) window.clearTimeout(this.guestBubbleTimer);
    this.guestBubbleTimer = window.setTimeout(() => {
      this.guestBubbleEl.classList.add('hidden');
      this.guestBubbleTimer = null;
      this.repositionVisitBubbles();
      this.host.requestLayoutRefresh();
    }, ms);
  }

  private clearOutgoingKnock(): void {
    const hadKnock = this.outgoingKnock !== null;
    if (this.outgoingKnockTimer !== null) {
      window.clearTimeout(this.outgoingKnockTimer);
      this.outgoingKnockTimer = null;
    }
    const hadBarUi =
      this.outgoingInvite === null &&
      (!this.outgoingInviteBarEl.classList.contains('hidden') ||
        document.body.classList.contains('visit-outgoing-invite-priority'));
    this.outgoingKnock = null;
    if (!hadKnock && !hadBarUi) return;

    this.renderOutgoingInviteBar();
    if (this.hasVisibleOutgoingInviteBar()) {
      this.positionOutgoingInviteBar();
    }
    this.syncMainPriorityOnTop();
    this.host.requestLayoutRefresh();
    if (this.hasVisibleKnockCard() && !this.knockCardEl.classList.contains('hidden')) {
      this.positionFloatingKnockCard(50, this.phase === 'idle' ? 0.14 : 0.16);
    }
    if (this.phase === 'idle') {
      this.onStageLayoutUpdated();
    }
    this.syncHitRectsNow();
    this.scheduleHitRectSync();
  }

  private armOutgoingKnockTimeout(targetUid: string, targetNick?: string): void {
    if (this.outgoingKnockTimer !== null) {
      window.clearTimeout(this.outgoingKnockTimer);
    }
    this.outgoingKnockTimer = window.setTimeout(() => {
      this.outgoingKnockTimer = null;
      if (!this.outgoingKnock || this.outgoingKnock.targetUid !== targetUid) return;
      const who = targetNick || this.outgoingKnock.targetNick || targetUid;
      this.clearOutgoingKnock();
      this.lastNotice = `⌛ ${who} 暂时没有回应（可能正在忙），可点右侧再敲一次`;
      this.lastNoticeKind = 'warn';
      this.showHostBubble(`⌛ ${who} 暂时没开门，稍后再敲~`, 3400);
      this.syncConnectionLifecycle();
      this.broadcastState();
    }, 22_000);
  }

  private hideHostBubble(): void {
    if (this.hostBubbleTimer !== null) {
      window.clearTimeout(this.hostBubbleTimer);
      this.hostBubbleTimer = null;
    }
    this.hostBubbleEl.classList.add('hidden');
    this.repositionVisitBubbles();
    this.host.requestLayoutRefresh();
    if (this.phase === 'idle') {
      this.onStageLayoutUpdated();
    }
  }

  private showHostBubble(text: string, ms = 3000): void {
    if (this.isCoopSocialDockActive()) {
      this.pushCoopSocialBubble('self', text, ms);
      return;
    }
    this.hostBubbleEl.textContent = text;
    this.hostBubbleEl.classList.remove('hidden');
    if (this.phase === 'idle' && !this.host.isPianoActive()) {
      this.guestCanvasEl.classList.add('hidden');
      this.layerEl.classList.remove('hidden');
    }
    this.repositionVisitBubbles();
    this.host.requestLayoutRefresh();
    requestAnimationFrame(() => this.repositionVisitBubbles());
    if (this.hostBubbleTimer !== null) window.clearTimeout(this.hostBubbleTimer);
    this.hostBubbleTimer = window.setTimeout(() => {
      this.hostBubbleEl.classList.add('hidden');
      this.hostBubbleTimer = null;
      this.repositionVisitBubbles();
      this.host.requestLayoutRefresh();
      if (this.phase === 'idle') {
        this.onStageLayoutUpdated();
      }
    }, ms);
  }

  private spawnHearts(onGuest: boolean, count = 4): void {
    if (onGuest && this.usesIndependentGuestWindow()) {
      this.emitGuestWindowFx({ kind: 'hearts', count });
      return;
    }
    const { hostPct, guestPct } = this.getCatCenterPcts();
    const baseLeft = onGuest ? guestPct : hostPct;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = 'visit-heart-fx';
      el.textContent = i % 2 === 0 ? '💛' : '✨';
      el.style.left = `${baseLeft + (Math.random() * 18 - 9)}%`;
      el.style.top = `${26 + Math.random() * 14}%`;
      el.style.animationDelay = `${i * 75}ms`;
      this.layerEl.appendChild(el);
      window.setTimeout(() => el.remove(), 1250);
    }
  }

  private playPurrBurst(tone: 'normal' | 'chin' = 'chin', durMs = 1200): void {
    catAudio.setPurrIntensity(0.82, tone);
    if (this.purrTimer !== null) window.clearTimeout(this.purrTimer);
    this.purrTimer = window.setTimeout(() => {
      catAudio.setPurrIntensity(0, tone);
      this.purrTimer = null;
    }, durMs);
  }

  private getPublicSnapshot(): VisitPublicSnapshot {
    return {
      myUid: this.myUid,
      myNick: this.myNick,
      identityScope: this.identityScope,
      status: this.status,
      rttMs: this.rttMs,
      onlineCount: this.onlineCount,
      phase: this.phase,
      demoMode: this.demoMode,
      guestAside: this.guestAside,
      guestDockMode: this.guestDockMode,
      myGuestProp: this.myGuestProp,
      peerGuestProp: this.peerGuestProp,
      doorPolicy: this.doorPolicy,
      matching: this.matching,
      matchVibe: this.matchVibe,
      matchQueueSize: this.matchQueueSize,
      matchLobbyStats: this.matchLobbyStats,
      pendingKnock: this.pendingKnock,
      outgoingKnock: this.outgoingKnock,
      room: this.room,
      recentFriends: this.recentFriends,
      savedFriends: this.savedFriends,
      incomingFriendRequests: this.incomingFriendRequests,
      notice: this.lastNotice || undefined,
      noticeKind: this.lastNotice ? this.lastNoticeKind : undefined,
      route: this.client.getRouteInfo(),
      routeConfig: redactVisitRouteConfig(this.routeConfig),
    };
  }

  private broadcastState(): void {
    this.syncHostKnittingSuppression();
    this.syncHostHoverPillUI();
    this.syncCoopSocialDockUI();
    const snap = this.getPublicSnapshot();
    if (this.host.isTauri) {
      void emit(VISIT_EVENT_STATE, snap).catch(() => {});
    }
    this.bridgeChannel?.postMessage({ type: 'state', payload: snap });
  }
}
