import type { CollarColorId } from '../catEngine3d';
import type { CatNameTagConfig } from '../catNameTag';
import type { CatSkinConfig } from '../catSkins';
import type { AccessorySlot, AccessoryTabSlot, AccessoryTransform, CustomCatParts2D } from '../wardrobeTypes';
import type {
  VisitActiveRouteInfo,
  VisitRouteConfig,
  VisitRouteEntry,
  VisitRoutePool,
  VisitRouteProbeResult,
} from './visitRoutes';

export type {
  VisitActiveRouteInfo,
  VisitRouteConfig,
  VisitRouteEntry,
  VisitRoutePool,
  VisitRouteProbeResult,
};

export type VisitHubTab = 'desk' | 'piano';
export type VisitCoopGameId = 'fishing' | 'cafe';
export type VisitRoomRole = 'host' | 'guest';
export type VisitGuestDockMode = 'co-type' | 'beside' | 'stack' | 'stack-host-top' | 'free' | 'edge-left' | 'edge-right';
export type VisitDoorPolicy = 'all' | 'friends' | 'dnd';
export type VisitGuestProp = 'pure' | 'cushion' | 'scratcher' | 'cafe' | 'book';
export type VisitMatchVibe = 'any' | 'chill' | 'piano' | 'fishing' | 'cafe' | `plugin:${string}`;
export type VisitFriendExchangeState = 'none' | 'sent' | 'received' | 'friends' | 'declined';

export interface VisitMatchLobbyStats {
  online: number;
  playing: {
    any: number;
    fishing: number;
    cafe: number;
    piano: number;
    plugins: Record<string, number>;
  };
  waiting: {
    any: number;
    fishing: number;
    cafe: number;
    piano: number;
    plugins: Record<string, number>;
  };
  /** Live active room count per community co-op plugin ID (from visit-relay-rs). */
  pluginRooms?: Record<string, number>;
  updatedAt: number;
}

export interface VisitStrangerPreset {
  id: string;
  emoji: string;
  shortLabel: string;
  text: string;
}

export const VISIT_STRANGER_PRESETS: readonly VisitStrangerPreset[] = [
  { id: 'hi', emoji: '👋', shortLabel: '打招呼', text: '👋 哈喽！来一起陪坐摸鱼~' },
  { id: 'focus', emoji: '📚', shortLabel: '一起冲', text: '📚 一起认真工作学习冲呀！' },
  { id: 'cute', emoji: '✨', shortLabel: '夸可爱', text: '✨ 你的小宠物太可爱啦！' },
  { id: 'coffee', emoji: '☕', shortLabel: '喝口水', text: '☕ 休息一下喝口水吧~' },
  { id: 'piano', emoji: '🎹', shortLabel: '约弹琴', text: '🎹 要不要一起弹首 4K 钢琴？' },
  { id: 'bye', emoji: '👋', shortLabel: '先撤啦', text: '👋 今天很开心，先撤啦~' },
];

export const VISIT_MATCH_VIBE_META: Record<string, { emoji: string; label: string }> = {
  any: { emoji: '🎲', label: '随便偶遇' },
  chill: { emoji: '🐾', label: '摸鱼陪坐' },
  fishing: { emoji: '🎣', label: '双猫钓鱼' },
  cafe: { emoji: '☕', label: '双猫咖啡厅' },
  piano: { emoji: '🎹', label: '4K 音游' },
};

export function getVisitMatchVibeMeta(vibe: VisitMatchVibe, customLabel?: string): { emoji: string; label: string } {
  if (vibe in VISIT_MATCH_VIBE_META) {
    return VISIT_MATCH_VIBE_META[vibe];
  }
  if (vibe.startsWith('plugin:')) {
    return { emoji: '🎮', label: customLabel || vibe.slice('plugin:'.length) };
  }
  return VISIT_MATCH_VIBE_META.any;
}

export interface VisitGuestPropMeta {
  id: VisitGuestProp;
  emoji: string;
  label: string;
  shortLabel: string;
  selfSwitchBubble: string;
  peerSwitchBubble: (nick: string) => string;
}

export const VISIT_GUEST_PROP_ORDER: readonly VisitGuestProp[] = [
  'cushion',
  'book',
  'cafe',
  'scratcher',
  'pure',
];

export const VISIT_GUEST_PROP_META: Record<VisitGuestProp, VisitGuestPropMeta> = {
  cushion: {
    id: 'cushion',
    emoji: '🛋️',
    label: '猫窝圆垫',
    shortLabel: '猫窝',
    selfSwitchBubble: '🛋️ 铺好毛绒猫窝圆垫，软乎乎陪你~',
    peerSwitchBubble: (nick) => `🛋️ ${nick} 抱来毛绒猫窝窝好啦~`,
  },
  book: {
    id: 'book',
    emoji: '📖',
    label: '翻页小书',
    shortLabel: '小书',
    selfSwitchBubble: '📖 摊开小书来云自习，一起卷~',
    peerSwitchBubble: (nick) => `📖 ${nick} 抱出小书开始认真自习啦~`,
  },
  cafe: {
    id: 'cafe',
    emoji: '☕',
    label: '热拿铁',
    shortLabel: '拿铁',
    selfSwitchBubble: '☕ 端杯猫咖热拿铁来摸会儿鱼~',
    peerSwitchBubble: (nick) => `☕ ${nick} 端了杯热拿铁来摸鱼~`,
  },
  scratcher: {
    id: 'scratcher',
    emoji: '📦',
    label: '猫抓板',
    shortLabel: '抓板',
    selfSwitchBubble: '📦 搬出瓦楞猫抓板，忙起来咔嚓挠！',
    peerSwitchBubble: (nick) => `📦 ${nick} 搬出猫抓板准备爆肝啦！`,
  },
  pure: {
    id: 'pure',
    emoji: '🐾',
    label: '纯猫无道具',
    shortLabel: '无道具',
    selfSwitchBubble: '🐾 收起小道具，乖乖揣手陪你~',
    peerSwitchBubble: (nick) => `🐾 ${nick} 收起小道具乖乖揣手陪坐~`,
  },
};

export interface SavedFriendEntry {
  uid: string;
  remark: string;
  lastNick?: string;
  lastBreed?: string;
  savedAt: number;
  lastVisitAt?: number;
  online?: boolean;
}

/** Compact serializable wardrobe accessories payload (IDs + colors + transforms + shortCodes; ZERO binary blobs over WS). */
export interface VisitAccessoryPayload {
  headTop: string | null;
  headTopColor?: string;
  headTopAccent?: string;
  face: string | null;
  neck: string | null;
  neckColor?: string;
  neckAccent?: string;
  headset?: boolean;
  transforms?: Partial<Record<AccessoryTabSlot, AccessoryTransform>>;
  communityCodes?: Partial<Record<AccessorySlot, string>>;
  customSlotShortCodes?: Partial<Record<AccessoryTabSlot, string>>;
}

/** Full serializable custom cat skin + collar + fish name-tag + wardrobe/plaza references synced between visiting friends. */
export interface VisitCatAppearance {
  skin: CatSkinConfig;
  collar: CollarColorId;
  nameTag: Partial<CatNameTagConfig>;
  santaHat?: boolean;
  christmasScarf?: boolean;
  crown?: { visible: boolean; variant: 'gold' | 'diamond' | 'twin' };
  /** Render dimension (`'2d'` or `'3d'`) so 2D cats render in flat-toon 2D style inside 3D co-op scenes. */
  renderMode?: '2d' | '3d';
  /** Skin Plaza adopt shortCode (e.g. `KC3D-NTSHCX`) so peer hydrates customParts3D / procedural3d / glb3d / sprite2d directly via CDN cache. */
  plazaShortCode?: string;
  /** True when this cat uses 3D custom painted/cropped parts so peers can request P2P fallback chunks if plazaShortCode is absent/local or CDN fetch fails. */
  hasCustomParts3D?: boolean;
  /** True when this character is a Skin Plaza `glb_3d` / `procedural_3d` open 3D character. */
  hasOpen3D?: boolean;
  /** True when this character is a Skin Plaza `sprite_2d` character. */
  hasSprite2D?: boolean;
  accessories?: VisitAccessoryPayload;
}

export interface VisitPianoInvite {
  fromUid: string;
  fromNick: string;
  pieceKey: string;
  pieceTitle: string;
  lanes: 2 | 4 | 6;
  difficulty: 'easy' | 'halfbeat' | 'normal' | 'master';
  section?: 'highlight' | 'full';
}

export interface VisitGameInvite {
  fromUid: string;
  fromNick: string;
  game: VisitCoopGameId;
}

export interface VisitPeerProfile {
  uid: string;
  nick: string;
  breed: string;
}

export interface VisitIncomingKnock {
  fromUid: string;
  fromNick: string;
  fromBreed: string;
  mode: VisitHubTab;
  fromAppearance?: VisitCatAppearance | null;
}

export interface VisitRoomState {
  roomId: string;
  role: VisitRoomRole;
  mode: VisitHubTab;
  peer: VisitPeerProfile;
  matched?: boolean;
  anonymous?: boolean;
  freeChatUnlocked?: boolean;
  matchVibe?: VisitMatchVibe;
  autoStartVibe?: VisitMatchVibe;
  suggestedVibe?: VisitMatchVibe;
  suggestedBy?: VisitRoomRole;
  friendState?: VisitFriendExchangeState;
  friendReqUsed?: boolean;
  incomingFriendReqNick?: string;
}

export interface RecentFriendEntry {
  uid: string;
  nick: string;
  lastSeenAt: number;
}

export type VisitConnectionStatus = 'connecting' | 'online' | 'reconnecting' | 'offline';
export type VisitPhase = 'idle' | 'peeking' | 'visiting';

/** Privacy-redacted keystroke pulse forwarded from desktop global hook (ZERO real characters!) */
export interface LocalKeyPulsePayload {
  hand: 'L' | 'R';
  zone: 0 | 1 | 2 | 3;
}

export type VisitNoticeKind = 'info' | 'waiting' | 'ok' | 'warn' | 'error';

export interface VisitOutgoingKnock {
  targetUid: string;
  targetNick?: string;
  sentAt: number;
}

export interface VisitIncomingFriendRequest {
  reqId: string;
  fromUid: string;
  fromNick: string;
  fromBreed: string;
  note: string;
  createdAt: number;
}

export type VisitMenuCommand =
  | { action: 'request-state' }
  | { action: 'visit-drawer-open' }
  | { action: 'visit-drawer-close' }
  | { action: 'refresh-friends' }
  | { action: 'knock'; targetUid: string; mode?: VisitHubTab }
  | { action: 'cancel-knock' }
  | { action: 'match-join'; vibe?: VisitMatchVibe }
  | { action: 'match-cancel' }
  | { action: 'request-match-stats' }
  | { action: 'friend-request' }
  | { action: 'friend-reply'; accept: boolean }
  | { action: 'send-preset-bubble'; presetId: string }
  | { action: 'accept' }
  | { action: 'decline' }
  | { action: 'accept-piano-invite' }
  | { action: 'decline-piano-invite' }
  | { action: 'leave' }
  | { action: 'toggle-aside' }
  | { action: 'set-dock-mode'; mode: VisitGuestDockMode }
  | { action: 'set-guest-prop'; prop: VisitGuestProp }
  | { action: 'set-door-policy'; policy: VisitDoorPolicy }
  | { action: 'save-friend'; uid: string; remark?: string; nick?: string }
  | { action: 'send-uid-friend-req'; targetUid: string; note?: string }
  | { action: 'reply-uid-friend-req'; reqId: string; fromUid: string; accept: boolean }
  | { action: 'update-friend-remark'; uid: string; remark: string }
  | { action: 'delete-friend'; uid: string }
  | { action: 'clear-notice' }
  | { action: 'send-bubble'; text: string }
  | { action: 'pet-guest'; kind?: 'head' | 'chin' }
  | { action: 'open-piano-coop' }
  | { action: 'invite-coop-skill'; pluginId: string; skillCode: string; skillName: string; version: string }
  | { action: 'demo-knock'; breed?: string; nick?: string }
  | { action: 'update-nick'; nick: string }
  | { action: 'route-select-pool'; poolId: string }
  | { action: 'route-pin-entry'; entryId: string | null }
  | { action: 'route-probe' }
  | { action: 'route-save-pool'; pool: VisitRoutePool; activate?: boolean; keyMode?: 'keep' | 'set' | 'clear' }
  | { action: 'route-delete-pool'; poolId: string }
  | { action: 'route-copy-share'; poolId?: string; includeKey?: boolean }
  | { action: 'route-import-share'; code: string }
  | { action: 'route-reset-defaults' };

export interface VisitPublicSnapshot {
  myUid: string;
  myNick: string;
  identityScope?: string;
  status: VisitConnectionStatus;
  rttMs: number;
  onlineCount: number;
  phase: VisitPhase;
  demoMode: boolean;
  guestAside: boolean;
  guestDockMode?: VisitGuestDockMode;
  myGuestProp?: VisitGuestProp;
  peerGuestProp?: VisitGuestProp;
  doorPolicy?: VisitDoorPolicy;
  matching?: boolean;
  matchVibe?: VisitMatchVibe;
  matchQueueSize?: number;
  matchLobbyStats?: VisitMatchLobbyStats | null;
  pendingKnock: VisitIncomingKnock | null;
  outgoingKnock?: VisitOutgoingKnock | null;
  room: VisitRoomState | null;
  recentFriends: RecentFriendEntry[];
  savedFriends?: SavedFriendEntry[];
  incomingFriendRequests?: VisitIncomingFriendRequest[];
  notice?: string;
  noticeKind?: VisitNoticeKind;
  route?: VisitActiveRouteInfo;
  routeConfig?: VisitRouteConfig;
}

export interface VisitGuestSyncPayload {
  active: boolean;
  demoMode: boolean;
  dockMode: VisitGuestDockMode;
  peerUid: string;
  peerNick: string;
  peerDisplayName: string;
  peerBreed: string;
  appearance: VisitCatAppearance | null;
  /** Pre-resolved or P2P-fallback 3D custom parts forwarded over local Tauri IPC (main -> visit-guest, zero WS overhead). */
  peerCustomParts3D?: CustomCatParts2D | null;
  headphones: boolean;
  keyboardOrientation?: 'cat' | 'viewer';
  guestProp?: VisitGuestProp;
  anonymous?: boolean;
  freeChatUnlocked?: boolean;
  friendState?: VisitFriendExchangeState;
  friendReqUsed?: boolean;
  incomingFriendReqNick?: string;
}

export type VisitGuestFxPayload =
  | { kind: 'key'; zone: number }
  | { kind: 'co-key-down'; vk: number }
  | { kind: 'co-key-up'; vk: number }
  | { kind: 'co-key-release-all' }
  | { kind: 'prop'; prop: VisitGuestProp; announce?: string }
  | { kind: 'bubble'; text: string; ms?: number }
  | { kind: 'hearts'; count?: number }
  | { kind: 'treat'; flavor: 'salmon' | 'chicken' | 'lobster' }
  | { kind: 'stack-bounce' }
  | { kind: 'tail'; escalated?: boolean }
  | { kind: 'boop' }
  | { kind: 'pet'; zone: 'head' | 'chin'; petX?: number }
  | { kind: 'pat' }
  | { kind: 'skill-pose'; channels: Record<string, number | boolean> | null }
  | {
      kind: 'skill-motion';
      preset: string;
      facing?: number;
      gazeX?: number;
      gazeYUp?: number;
      progress?: number;
      velX?: number;
      velY?: number;
    }
  | { kind: 'capture-request'; reqId: string; purpose?: 'polaroid' | 'skill-avatars' };

export type VisitGuestActionPayload =
  | { action: 'ready' }
  | { action: 'pet-move'; zone: 'head' | 'chin'; petX: number }
  | { action: 'pet'; kind: 'head' | 'chin' }
  | { action: 'pat' }
  | { action: 'tail'; escalated: boolean }
  | { action: 'boop' }
  | { action: 'cursor'; x: number; y: number; act: string }
  | { action: 'cursor-off' }
  | { action: 'set-dock-mode'; mode: VisitGuestDockMode }
  | { action: 'set-guest-prop'; prop: VisitGuestProp }
  | { action: 'send-bubble'; text: string }
  | { action: 'send-preset-bubble'; presetId: string }
  | { action: 'friend-request' }
  | { action: 'friend-reply'; accept: boolean }
  | { action: 'open-piano' }
  | { action: 'invite-game'; game: VisitCoopGameId }
  | { action: 'toy-treat' }
  | { action: 'toy-yarn' }
  | { action: 'toy-focus' }
  | { action: 'toy-snap' }
  | { action: 'toy-note'; text: string; gift: string }
  | { action: 'leave' }
  | {
      action: 'capture-response';
      reqId: string;
      dataUrl: string | null;
      headDataUrl?: string | null;
      pawDataUrl?: string | null;
      alreadyProcessed?: boolean;
    }
  | { action: 'guest-skin-ready' }
  | { action: 'request-skin-parts'; skinId: string; shortCode?: string };

export const VISIT_UID_STORAGE_KEY = 'kurocat_visit_uid_v1';
export const VISIT_TOKEN_STORAGE_KEY = 'kurocat_visit_token_v1';
export const VISIT_NICK_STORAGE_KEY = 'kurocat_visit_nick_v1';
export const VISIT_NICK_CUSTOM_STORAGE_KEY = 'kurocat_visit_nick_custom_v1';
export const VISIT_BREED_STORAGE_KEY = 'kurocat_visit_breed_v1';
export const VISIT_RECENT_STORAGE_KEY = 'kurocat_visit_recent_v1';
export const VISIT_FRIENDS_STORAGE_KEY = 'kurocat_visit_friends_v1';
export const VISIT_GUEST_PROP_STORAGE_KEY = 'kurocat_visit_guest_prop_v1';
export const VISIT_DOOR_POLICY_STORAGE_KEY = 'kurocat_visit_door_policy_v1';

export const VISIT_EVENT_LOCAL_KEY = 'kuro-visit-local-key';
export const VISIT_EVENT_HUB_STATE = 'kuro-visit-hub-state';
export const VISIT_EVENT_CMD = 'kuro-visit-cmd';
export const VISIT_EVENT_STATE = 'kuro-visit-state';
export const VISIT_GUEST_EVENT_SYNC = 'kuro-visit-guest-sync';
export const VISIT_GUEST_EVENT_FX = 'kuro-visit-guest-fx';
export const VISIT_GUEST_EVENT_ACTION = 'kuro-visit-guest-action';
export const VISIT_GUEST_EVENT_DOCK = 'kuro-visit-guest-dock';
export const VISIT_GUEST_EVENT_DRAG = 'kuro-visit-guest-drag';
export const VISIT_GUEST_EVENT_RIDE = 'kuro-visit-guest-ride';

export interface VisitGuestRidePayload {
  active: boolean;
  dx: number;
  dy: number;
  roll: number;
  tiltZ: number;
}

export const DEFAULT_VISIT_WS_URL = 'wss://kurocat.org/ws/visit';

/** Unambiguous 31-char alphanumeric alphabet (excludes 0/O/1/I/L -> 31^7 = 27.5 billion IDs!) */
export const UID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const UID_DIGITS = '23456789';
const UID_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

/** Primary 7-char alphanumeric UID (`KC-7K9M3P2`) */
export const UID_NEW_PATTERN = /^KC-[2-9A-HJ-KM-NP-Z]{7}$/;
/** Legacy 6-digit UID (`KC-123456`), still accepted for backward-compatible knocking/friends */
export const UID_LEGACY_PATTERN = /^KC-\d{6}$/;
/** Admin-assigned custom vanity UID (`kuroboss`, `kurocat`), canonical lowercase 3-20 ASCII chars */
export const UID_VANITY_PATTERN = /^(?!kc-|anon-)[a-z][a-z0-9_-]{2,19}$/;
/** Unified UID validator accepting standard 7-char, legacy 6-digit, and canonical vanity formats */
export const UID_PATTERN = /^(?:KC-(?:[2-9A-HJ-KM-NP-Z]{7}|\d{6})|(?!kc-|anon-)[a-z][a-z0-9_-]{2,19})$/;

export function isCanonicalOwnUid(uid: string): boolean {
  return UID_NEW_PATTERN.test(uid) || UID_VANITY_PATTERN.test(uid);
}

export function normalizeUidInput(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (UID_NEW_PATTERN.test(upper) || UID_LEGACY_PATTERN.test(upper)) return upper;
  if (/^KC-?/i.test(trimmed)) {
    const body = upper.replace(/^KC-?/, '').replace(/-/g, '');
    if (/^[2-9A-HJ-KM-NP-Z]{7}$/.test(body)) return `KC-${body}`;
    if (/^\d{6}$/.test(body)) return `KC-${body}`;
    return upper;
  }
  // Shorthand numeric 6-digit legacy UID (`132118`) or 7-char alphanumeric UID containing >=1 digit (`7k9m3p2` / `7k9m-3p2`)
  const bodyNoDash = upper.replace(/-/g, '');
  if (/^\d{6}$/.test(bodyNoDash)) {
    return `KC-${bodyNoDash}`;
  }
  if (/^[2-9A-HJ-KM-NP-Z]{7}$/.test(bodyNoDash) && /[2-9]/.test(bodyNoDash) && !/[_-]/.test(trimmed.replace(/-/g, ''))) {
    // Only auto-prefix `KC-` when it contains a digit (all generated KC-7 UIDs have >=1 digit); pure-letter 7-char IDs like `kurocat`/`catboss` stay vanity!
    if (!trimmed.includes('_')) {
      return `KC-${bodyNoDash}`;
    }
  }
  const lower = trimmed.toLowerCase();
  if (UID_VANITY_PATTERN.test(lower)) {
    return lower;
  }
  return upper;
}

export function generateAlphanumericVisitUid(): string {
  const buf = new Uint32Array(12);
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(buf);
    } else {
      for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 0xffffffff);
    }
  } catch {
    for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 0xffffffff);
  }
  const chars: string[] = [];
  for (let i = 0; i < 7; i++) {
    chars.push(UID_ALPHABET[buf[i] % UID_ALPHABET.length]);
  }
  // Guarantee at least 1 digit AND 1 letter so every UID is unmistakably alphanumeric
  if (!chars.some((c) => UID_DIGITS.includes(c))) {
    chars[buf[7] % 7] = UID_DIGITS[buf[8] % UID_DIGITS.length];
  }
  if (!chars.some((c) => UID_LETTERS.includes(c))) {
    const pos = (buf[9] % 7);
    const altPos = chars[pos] && UID_DIGITS.includes(chars[pos]) && chars.filter((c) => UID_DIGITS.includes(c)).length === 1
      ? (pos + 1) % 7
      : pos;
    chars[altPos] = UID_LETTERS[buf[10] % UID_LETTERS.length];
  }
  return `KC-${chars.join('')}`;
}

function getVisitStorage(): Storage | null {
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

function scopedVisitKey(baseKey: string, scope?: string): string {
  const s = scope?.trim();
  if (!s || s === 'official') return baseKey;
  return `${baseKey}__${s}`;
}

export function saveVisitUid(uid: string, scope?: string): string {
  const clean = normalizeUidInput(uid);
  const storage = getVisitStorage();
  if (UID_PATTERN.test(clean)) {
    try {
      storage?.setItem(scopedVisitKey(VISIT_UID_STORAGE_KEY, scope), clean);
    } catch {
      // ignore
    }
    return clean;
  }
  return getOrCreateVisitUid(scope);
}

export function getOrCreateVisitUid(scope?: string): string {
  const storage = getVisitStorage();
  const key = scopedVisitKey(VISIT_UID_STORAGE_KEY, scope);
  try {
    const existing = storage?.getItem(key);
    // Keep any already-upgraded 7-char alphanumeric UID or admin-assigned vanity UID; auto-upgrade legacy 6-digit UIDs cleanly!
    if (existing && isCanonicalOwnUid(existing)) return existing;
  } catch {
    // ignore storage errors
  }
  const uid = generateAlphanumericVisitUid();
  try {
    storage?.setItem(key, uid);
  } catch {
    // ignore
  }
  return uid;
}

export function saveVisitToken(token: string, scope?: string): string {
  const clean = token.trim();
  if (/^[0-9a-f]{32,64}$/i.test(clean)) {
    const storage = getVisitStorage();
    try {
      storage?.setItem(scopedVisitKey(VISIT_TOKEN_STORAGE_KEY, scope), clean);
    } catch {
      // ignore
    }
    return clean;
  }
  return getOrCreateVisitToken(scope);
}

export function getOrCreateVisitToken(scope?: string): string {
  const storage = getVisitStorage();
  const key = scopedVisitKey(VISIT_TOKEN_STORAGE_KEY, scope);
  try {
    const existing = storage?.getItem(key)?.trim();
    if (existing && /^[0-9a-f]{32,64}$/i.test(existing)) return existing;
  } catch {
    // ignore
  }
  const bytes = new Uint8Array(16);
  try {
    if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
  } catch {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    storage?.setItem(key, token);
  } catch {
    // ignore
  }
  return token;
}

export function normalizeVisitDoorPolicy(raw: unknown): VisitDoorPolicy {
  if (raw === 'all' || raw === 'friends' || raw === 'dnd') return raw;
  return 'friends';
}

export function getSavedVisitDoorPolicy(): VisitDoorPolicy {
  try {
    return normalizeVisitDoorPolicy(localStorage.getItem(VISIT_DOOR_POLICY_STORAGE_KEY));
  } catch {
    return 'friends';
  }
}

export function saveVisitDoorPolicy(policy: VisitDoorPolicy): VisitDoorPolicy {
  const clean = normalizeVisitDoorPolicy(policy);
  try {
    localStorage.setItem(VISIT_DOOR_POLICY_STORAGE_KEY, clean);
  } catch {
    // ignore
  }
  return clean;
}

export function hasCustomVisitNick(): boolean {
  try {
    const customFlag = localStorage.getItem(VISIT_NICK_CUSTOM_STORAGE_KEY);
    const saved = localStorage.getItem(VISIT_NICK_STORAGE_KEY)?.trim();
    if (!saved) return false;
    if (customFlag === '1') return true;
    // Legacy migration: treat old default '小黑猫' as unset so the cat's collar name tag takes over!
    return saved !== '小黑猫';
  } catch {
    return false;
  }
}

export function getSavedVisitNick(fallbackTagName?: string): string {
  const tagFallback = fallbackTagName?.trim().slice(0, 16) || '';
  try {
    if (hasCustomVisitNick()) {
      const v = localStorage.getItem(VISIT_NICK_STORAGE_KEY)?.trim();
      if (v) return v.slice(0, 16);
    }
  } catch {
    // ignore
  }
  return tagFallback || '小黑猫';
}

export function saveVisitNick(nick: string, fallbackTagName?: string): string {
  const trimmed = nick.trim().slice(0, 16);
  const tagFallback = fallbackTagName?.trim().slice(0, 16) || '小黑猫';
  try {
    if (!trimmed) {
      localStorage.removeItem(VISIT_NICK_STORAGE_KEY);
      localStorage.removeItem(VISIT_NICK_CUSTOM_STORAGE_KEY);
      return tagFallback;
    }
    localStorage.setItem(VISIT_NICK_STORAGE_KEY, trimmed);
    localStorage.setItem(VISIT_NICK_CUSTOM_STORAGE_KEY, '1');
  } catch {
    // ignore
  }
  return trimmed || tagFallback;
}

export function getSavedVisitBreed(): string {
  try {
    const v = localStorage.getItem(VISIT_BREED_STORAGE_KEY)?.trim();
    if (v) return v;
  } catch {
    // ignore
  }
  return 'black';
}

export function saveVisitBreed(breed: string): void {
  try {
    localStorage.setItem(VISIT_BREED_STORAGE_KEY, breed);
  } catch {
    // ignore
  }
}

export function normalizeVisitGuestProp(raw: unknown): VisitGuestProp {
  if (raw === 'pure' || raw === 'cushion' || raw === 'scratcher' || raw === 'cafe' || raw === 'book') {
    return raw;
  }
  return 'cushion';
}

export function getSavedVisitGuestProp(): VisitGuestProp {
  try {
    const raw = localStorage.getItem(VISIT_GUEST_PROP_STORAGE_KEY);
    if (raw) return normalizeVisitGuestProp(raw);
  } catch {
    // ignore
  }
  return 'cushion';
}

export function saveVisitGuestProp(prop: VisitGuestProp): VisitGuestProp {
  const clean = normalizeVisitGuestProp(prop);
  try {
    localStorage.setItem(VISIT_GUEST_PROP_STORAGE_KEY, clean);
  } catch {
    // ignore
  }
  return clean;
}

export function getRecentFriends(scope?: string): RecentFriendEntry[] {
  const storage = getVisitStorage();
  try {
    const raw = storage?.getItem(scopedVisitKey(VISIT_RECENT_STORAGE_KEY, scope));
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (x): x is RecentFriendEntry =>
          x &&
          typeof x.uid === 'string' &&
          UID_PATTERN.test(x.uid) &&
          typeof x.nick === 'string',
      )
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function rememberRecentFriend(uid: string, nick: string, scope?: string): RecentFriendEntry[] {
  const cur = getRecentFriends(scope).filter((x) => x.uid !== uid);
  const next: RecentFriendEntry[] = [
    { uid, nick: nick.trim().slice(0, 16) || uid, lastSeenAt: Date.now() },
    ...cur,
  ].slice(0, 6);
  const storage = getVisitStorage();
  try {
    storage?.setItem(scopedVisitKey(VISIT_RECENT_STORAGE_KEY, scope), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getSavedFriends(scope?: string): SavedFriendEntry[] {
  const storage = getVisitStorage();
  try {
    const raw = storage?.getItem(scopedVisitKey(VISIT_FRIENDS_STORAGE_KEY, scope));
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (x): x is SavedFriendEntry =>
          x &&
          typeof x.uid === 'string' &&
          UID_PATTERN.test(x.uid) &&
          typeof x.remark === 'string',
      )
      .slice(0, 200);
  } catch {
    return [];
  }
}

function persistSavedFriends(list: SavedFriendEntry[], scope?: string): SavedFriendEntry[] {
  const trimmed = list.slice(0, 200);
  const storage = getVisitStorage();
  try {
    storage?.setItem(scopedVisitKey(VISIT_FRIENDS_STORAGE_KEY, scope), JSON.stringify(trimmed));
  } catch {
    // ignore
  }
  return trimmed;
}

export function upsertSavedFriend(
  uidRaw: string,
  remarkRaw?: string,
  lastNick?: string,
  lastBreed?: string,
  scope?: string,
): SavedFriendEntry[] {
  const uid = normalizeUidInput(uidRaw);
  if (!UID_PATTERN.test(uid)) return getSavedFriends(scope);
  const list = getSavedFriends(scope);
  const idx = list.findIndex((f) => f.uid === uid);
  const cleanRemark = (remarkRaw ?? '').trim().slice(0, 16);
  const cleanNick = (lastNick ?? '').trim().slice(0, 16) || undefined;
  const now = Date.now();
  if (idx >= 0) {
    const prev = list[idx];
    const updated: SavedFriendEntry = {
      ...prev,
      remark: cleanRemark || prev.remark,
      lastNick: cleanNick || prev.lastNick,
      lastBreed: lastBreed || prev.lastBreed,
      lastVisitAt: now,
    };
    list.splice(idx, 1);
    return persistSavedFriends([updated, ...list], scope);
  }
  const entry: SavedFriendEntry = {
    uid,
    remark: cleanRemark || cleanNick || uid,
    lastNick: cleanNick,
    lastBreed,
    savedAt: now,
    lastVisitAt: now,
  };
  return persistSavedFriends([entry, ...list], scope);
}

export function updateFriendRemark(uidRaw: string, remarkRaw: string, scope?: string): SavedFriendEntry[] {
  const uid = normalizeUidInput(uidRaw);
  if (!UID_PATTERN.test(uid)) return getSavedFriends(scope);
  const cleanRemark = remarkRaw.trim().slice(0, 16);
  const list = getSavedFriends(scope);
  const idx = list.findIndex((f) => f.uid === uid);
  if (idx < 0) {
    return upsertSavedFriend(uid, cleanRemark || uid, undefined, undefined, scope);
  }
  const prev = list[idx];
  list[idx] = {
    ...prev,
    remark: cleanRemark || prev.lastNick || prev.uid,
  };
  return persistSavedFriends(list, scope);
}

export function removeSavedFriend(uidRaw: string, scope?: string): SavedFriendEntry[] {
  const uid = normalizeUidInput(uidRaw);
  const list = getSavedFriends(scope).filter((f) => f.uid !== uid);
  return persistSavedFriends(list, scope);
}

export function resolveFriendDisplayName(
  uid: string,
  fallbackNick: string,
  friends?: SavedFriendEntry[],
  scope?: string,
): string {
  const list = friends ?? getSavedFriends(scope);
  const found = list.find((f) => f.uid === uid);
  if (found && found.remark.trim() && found.remark.trim() !== uid) {
    return found.remark.trim();
  }
  return fallbackNick.trim() || uid;
}
