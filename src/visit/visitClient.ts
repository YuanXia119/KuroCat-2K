import {
  DEFAULT_VISIT_WS_URL,
  UID_PATTERN,
  normalizeUidInput,
  type VisitActiveRouteInfo,
  type VisitCatAppearance,
  type VisitConnectionStatus,
  type VisitDoorPolicy,
  type VisitHubTab,
  type VisitIncomingFriendRequest,
  type VisitIncomingKnock,
  type VisitMatchLobbyStats,
  type VisitMatchVibe,
  type VisitPeerProfile,
  type VisitRoomState,
  type VisitRouteEntry,
  type VisitRoutePool,
  type VisitRouteProbeResult,
} from './visitTypes';
import {
  OFFICIAL_IDENTITY_SCOPE,
  OFFICIAL_POOL_ID,
  OFFICIAL_VISIT_WS_URL,
  getPoolIdentityScope,
  probePoolRoutes,
  validateVisitRedirectUrl,
  validateVisitWsUrl,
} from './visitRoutes';

export { validateVisitRedirectUrl, validateVisitWsUrl };

function parseVisitMatchVibe(raw: unknown): VisitMatchVibe {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'chill' || s === 'study') return 'chill';
  if (s === 'piano' || s === 'fishing' || s === 'cafe') return s;
  if (s.startsWith('plugin:') && /^[a-z0-9][a-z0-9_-]{1,47}$/.test(s.slice(7))) {
    return s as VisitMatchVibe;
  }
  return 'any';
}

function parseNumMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) out[k] = Math.floor(n);
    }
  }
  return out;
}

export interface VisitClientTimeouts {
  probeMs?: number;
  handshakeMs?: number;
  registerMs?: number;
  pongMs?: number;
  failoverDelayMs?: number;
  cooldownMs?: number;
}

export interface VisitClientCallbacks {
  onStatusChange?: (status: VisitConnectionStatus, info: { rttMs: number; onlineCount: number; clockOffsetMs: number }) => void;
  onRouteChange?: (info: VisitActiveRouteInfo) => void;
  onUidAssigned?: (uid: string, reassigned: boolean, scope: string) => void;
  onTokenAssigned?: (token: string, scope: string) => void;
  onIncomingKnock?: (knock: VisitIncomingKnock) => void;
  onKnockSent?: (targetUid: string, targetNick: string) => void;
  onKnockDeclined?: (targetUid: string, targetNick: string) => void;
  onKnockCancelled?: (fromUid: string, fromNick: string) => void;
  onMatchWaiting?: (vibe: VisitMatchVibe, queueSize: number) => void;
  onMatchCancelled?: (reason?: string) => void;
  onMatchStats?: (stats: VisitMatchLobbyStats) => void;
  onFriendReqSent?: () => void;
  onFriendReqReceived?: (fromNick: string, fromBreed: string) => void;
  onFriendReqDeclined?: () => void;
  onFriendReqClosed?: () => void;
  onFriendExchanged?: (info: { peerUid: string; peerNick: string; peerBreed: string; freeChatUnlocked: boolean }) => void;
  onUidFriendPending?: (requests: VisitIncomingFriendRequest[]) => void;
  onUidFriendIncoming?: (request: VisitIncomingFriendRequest) => void;
  onUidFriendSent?: (info: { targetUid: string; targetOnline: boolean; targetNick: string }) => void;
  onUidFriendAccepted?: (info: { peerUid: string; peerNick: string; peerBreed: string }) => void;
  onUidFriendDeclined?: (info: { targetUid: string; targetNick: string }) => void;
  onUidFriendReqRemoved?: (info: { reqId: string; fromUid: string }) => void;
  onUidFriendRemoved?: (peerUid: string) => void;
  onRoomJoined?: (room: VisitRoomState, peerAppearance?: VisitCatAppearance | null) => void;
  onPeerLeft?: (uid: string, nick: string, reason: string) => void;
  onPeerProfile?: (peer: VisitPeerProfile) => void;
  onProfileModerated?: (info: { nick: string; level: string }) => void;
  onFriendsStatus?: (statusMap: Record<string, { online: boolean; nick?: string }>) => void;
  onRelayMessage?: (msg: Record<string, unknown>, rawBytes: number) => void;
  onError?: (code: string, msg: string) => void;
  onTxBytes?: (bytes: number) => void;
}

export const VISIT_WS_OVERRIDE_STORAGE_KEY = 'kurocat_visit_ws_override';

const RECONNECT_BASE_MS = 1200;
const RECONNECT_MAX_MS = 24_000;
const RECONNECT_AUTH_FAIL_MS = 30_000;
const RECONNECT_GROWTH = 1.75;
const PROBE_FRESH_MS = 30_000;
const NTP_PING_BASE_MS = 15_000;
const NTP_PING_JITTER_MS = 5_000;
const REDIRECT_MAX_COUNT = 3;
const REDIRECT_WINDOW_MS = 30_000;
const REDIRECT_DELAY_MS = 50;

const DEFAULT_TIMEOUTS: Required<VisitClientTimeouts> = {
  probeMs: 1800,
  handshakeMs: 4000,
  registerMs: 3000,
  pongMs: 8000,
  failoverDelayMs: 350,
  cooldownMs: 45_000,
};

type TimerHandle = ReturnType<typeof globalThis.setTimeout>;

function setTimer(fn: () => void, ms: number): TimerHandle {
  return globalThis.setTimeout(fn, ms);
}

function clearTimer(id: TimerHandle | null): void {
  if (id !== null) globalThis.clearTimeout(id);
}

function makeFallbackPool(wsUrl?: string): VisitRoutePool {
  const valid = validateVisitWsUrl(wsUrl) ?? DEFAULT_VISIT_WS_URL;
  let isOfficial = false;
  try {
    const h = new URL(valid).hostname.toLowerCase();
    isOfficial = h === 'kurocat.org' || h.endsWith('.kurocat.org');
  } catch {
    isOfficial = false;
  }
  return {
    id: isOfficial ? OFFICIAL_POOL_ID : 'custom',
    name: isOfficial ? '官方线路' : '自定义线路',
    kind: isOfficial ? 'official' : 'self-hosted',
    builtin: isOfficial,
    identityScope: isOfficial ? OFFICIAL_IDENTITY_SCOPE : undefined,
    pinnedEntryId: null,
    entries: [
      {
        id: isOfficial ? 'official-main' : 'custom-main',
        label: isOfficial ? 'kurocat.org 主线' : '自定义主线',
        wsUrl: valid,
        enabled: true,
      },
    ],
  };
}

export class KuroVisitClient {
  private ws: WebSocket | null = null;
  private routePool: VisitRoutePool;
  private identityScope: string;
  private activeEntry: VisitRouteEntry;
  private wsUrl: string;
  private redirected = false;
  private failoverCount = 0;
  private probing = false;
  private lastProbeAt = 0;
  private probeResults: VisitRouteProbeResult[] = [];
  private entryCooldownUntil = new Map<string, number>();
  private connectGen = 0;
  private authFailed = false;
  private readonly timeouts: Required<VisitClientTimeouts>;

  private uid: string;
  private token: string;
  private nick: string;
  private breed: string;
  private doorPolicy: VisitDoorPolicy;
  private friendUids: string[];
  private cb: VisitClientCallbacks;

  private disposed = false;
  private intentionallyOffline = false;
  private status: VisitConnectionStatus = 'offline';
  private registerSent = false;
  private policyDirtyWhileConnecting = false;
  private profileDirtyWhileConnecting = false;
  private reconnectDelayMs = RECONNECT_BASE_MS;
  private consecutiveFailures = 0;
  private reconnectTimer: TimerHandle | null = null;
  private redirectTimer: TimerHandle | null = null;
  private handshakeTimer: TimerHandle | null = null;
  private registerTimer: TimerHandle | null = null;
  private redirectTimestamps: number[] = [];
  private pingTimer: TimerHandle | null = null;
  private pongWatchdogTimer: TimerHandle | null = null;
  private lastPongAtMs = 0;
  private ntpBurstTimers: TimerHandle[] = [];

  private rttMs = 40;
  private bestNtpRttMs = Infinity;
  private bestNtpAtMs = 0;
  private hasNtpLock = false;
  private clockOffsetMs = 0; // serverMs - localMs
  private onlineCount = 1;
  private room: VisitRoomState | null = null;

  private readonly handleNetworkOnline = (): void => {
    if (this.disposed || this.intentionallyOffline) return;
    this.entryCooldownUntil.clear();
    if (this.status === 'reconnecting' && !this.isConnectedOrConnecting()) {
      this.reconnectDelayMs = RECONNECT_BASE_MS;
      this.authFailed = false;
      this.connect();
    }
  };

  constructor(opts: {
    wsUrl?: string;
    routePool?: VisitRoutePool;
    timeouts?: VisitClientTimeouts;
    uid: string;
    token?: string;
    nick: string;
    breed: string;
    doorPolicy?: VisitDoorPolicy;
    friendUids?: string[];
    callbacks: VisitClientCallbacks;
  }) {
    this.timeouts = {
      probeMs: opts.timeouts?.probeMs ?? DEFAULT_TIMEOUTS.probeMs,
      handshakeMs: opts.timeouts?.handshakeMs ?? DEFAULT_TIMEOUTS.handshakeMs,
      registerMs: opts.timeouts?.registerMs ?? DEFAULT_TIMEOUTS.registerMs,
      pongMs: opts.timeouts?.pongMs ?? DEFAULT_TIMEOUTS.pongMs,
      failoverDelayMs: opts.timeouts?.failoverDelayMs ?? DEFAULT_TIMEOUTS.failoverDelayMs,
      cooldownMs: opts.timeouts?.cooldownMs ?? DEFAULT_TIMEOUTS.cooldownMs,
    };
    this.routePool = opts.routePool ? this.clonePool(opts.routePool) : makeFallbackPool(opts.wsUrl);
    this.identityScope = getPoolIdentityScope(this.routePool);
    this.routePool.identityScope = this.identityScope;
    this.activeEntry = this.pickInitialEntry();
    this.wsUrl = validateVisitWsUrl(this.activeEntry.wsUrl) ?? OFFICIAL_VISIT_WS_URL;
    this.uid = opts.uid;
    this.token = opts.token || '';
    this.nick = opts.nick;
    this.breed = opts.breed;
    this.doorPolicy = opts.doorPolicy ?? 'friends';
    this.friendUids = (opts.friendUids ?? []).slice(0, 200);
    this.cb = opts.callbacks;

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', this.handleNetworkOnline);
    }
  }

  private clonePool(pool: VisitRoutePool): VisitRoutePool {
    return {
      ...pool,
      allowedRedirectHosts: pool.allowedRedirectHosts ? [...pool.allowedRedirectHosts] : undefined,
      entries: pool.entries.map((e) => ({ ...e })),
    };
  }

  private getEnabledEntries(): VisitRouteEntry[] {
    return this.routePool.entries.filter((e) => e.enabled && validateVisitWsUrl(e.wsUrl));
  }

  private isEntryCoolingDown(entryId: string, now = Date.now()): boolean {
    const until = this.entryCooldownUntil.get(entryId);
    if (!until) return false;
    if (now >= until) {
      this.entryCooldownUntil.delete(entryId);
      return false;
    }
    return true;
  }

  private markEntryFailed(entryId: string): void {
    this.entryCooldownUntil.set(entryId, Date.now() + this.timeouts.cooldownMs);
  }

  private pickBestAvailableEntry(excludeId?: string): VisitRouteEntry | null {
    const enabled = this.getEnabledEntries();
    if (enabled.length === 0) return null;
    const now = Date.now();
    const candidates = enabled.filter(
      (e) => e.id !== excludeId && !this.isEntryCoolingDown(e.id, now),
    );
    if (candidates.length === 0) return null;
    if (this.probeResults.length > 0 && now - this.lastProbeAt < PROBE_FRESH_MS) {
      const okProbes = this.probeResults.filter((p) => p.ok);
      for (const probe of okProbes) {
        const hit = candidates.find((c) => c.id === probe.entryId);
        if (hit) return hit;
      }
    }
    return candidates[0];
  }

  private pickInitialEntry(): VisitRouteEntry {
    const enabled = this.getEnabledEntries();
    if (enabled.length === 0) {
      return {
        id: 'official-main',
        label: 'kurocat.org 主线',
        wsUrl: OFFICIAL_VISIT_WS_URL,
        enabled: true,
      };
    }
    if (this.routePool.pinnedEntryId) {
      const pinned = enabled.find((e) => e.id === this.routePool.pinnedEntryId);
      if (pinned) return pinned;
    }
    const available = this.pickBestAvailableEntry();
    if (available) return available;
    return enabled[0];
  }

  public getIdentityScope(): string {
    return this.identityScope;
  }

  public getRouteInfo(): VisitActiveRouteInfo {
    return {
      poolId: this.routePool.id,
      poolName: this.routePool.name,
      poolKind: this.routePool.kind,
      identityScope: this.identityScope,
      entryId: this.activeEntry.id,
      entryLabel: this.activeEntry.label,
      wsUrl: this.wsUrl,
      pinned: Boolean(
        this.routePool.pinnedEntryId &&
          this.routePool.pinnedEntryId === this.activeEntry.id,
      ),
      hasAccessKey: Boolean(this.routePool.accessKey && this.routePool.accessKey.trim()),
      failoverCount: this.failoverCount,
      redirected: this.redirected,
      probing: this.probing,
      lastProbeAt: this.lastProbeAt,
      probes: this.probeResults.map((p) => ({ ...p })),
    };
  }

  private emitRouteInfo(): void {
    this.cb.onRouteChange?.(this.getRouteInfo());
  }

  public setRoutePool(
    pool: VisitRoutePool,
    opts?: {
      reconnectNow?: boolean;
      identity?: { uid: string; token: string; friendUids: string[] };
    },
  ): void {
    const nextScope = getPoolIdentityScope(pool);
    const poolChanged = pool.id !== this.routePool.id || nextScope !== this.identityScope;
    this.routePool = this.clonePool(pool);
    this.identityScope = nextScope;
    this.routePool.identityScope = nextScope;
    if (opts?.identity) {
      this.uid = opts.identity.uid;
      this.token = opts.identity.token;
      this.friendUids = opts.identity.friendUids.slice(0, 200);
    }
    this.entryCooldownUntil.clear();
    this.redirected = false;
    this.authFailed = false;
    this.consecutiveFailures = 0;
    this.reconnectDelayMs = RECONNECT_BASE_MS;
    if (poolChanged) {
      this.probeResults = [];
      this.lastProbeAt = 0;
      this.failoverCount = 0;
    }
    this.activeEntry = this.pickInitialEntry();
    this.wsUrl = validateVisitWsUrl(this.activeEntry.wsUrl) ?? OFFICIAL_VISIT_WS_URL;
    this.emitRouteInfo();

    if (opts?.reconnectNow && !this.disposed) {
      this.reconnectWithFreshSocket();
    } else if (poolChanged && this.isConnectedOrConnecting()) {
      // Never keep an old socket open under a new identity scope.
      this.disconnect();
    }
  }

  public setPinnedEntry(entryId: string | null, opts?: { reconnectNow?: boolean }): void {
    this.routePool.pinnedEntryId = entryId;
    this.entryCooldownUntil.clear();
    this.redirected = false;
    this.authFailed = false;
    this.consecutiveFailures = 0;
    this.reconnectDelayMs = RECONNECT_BASE_MS;
    this.activeEntry = this.pickInitialEntry();
    this.wsUrl = validateVisitWsUrl(this.activeEntry.wsUrl) ?? OFFICIAL_VISIT_WS_URL;
    this.emitRouteInfo();

    if (opts?.reconnectNow && !this.disposed && !this.intentionallyOffline) {
      this.reconnectWithFreshSocket();
    }
  }

  public async probeCurrentPool(timeoutMs = this.timeouts.probeMs): Promise<VisitRouteProbeResult[]> {
    this.probing = true;
    this.emitRouteInfo();
    try {
      const results = await probePoolRoutes(this.routePool, timeoutMs);
      this.probeResults = results;
      this.lastProbeAt = Date.now();
      return results;
    } finally {
      this.probing = false;
      this.emitRouteInfo();
    }
  }

  private reconnectWithFreshSocket(): void {
    this.connectGen += 1;
    this.intentionallyOffline = false;
    this.clearTimers();
    this.registerSent = false;
    this.policyDirtyWhileConnecting = false;
    this.profileDirtyWhileConnecting = false;
    const oldWs = this.ws;
    this.ws = null;
    if (oldWs) {
      try {
        oldWs.close(1000, 'route_switch');
      } catch {
        // ignore
      }
    }
    if (this.room) {
      const oldPeer = this.room.peer;
      this.room = null;
      this.cb.onPeerLeft?.(oldPeer.uid, oldPeer.nick, 'route_switch');
    }
    this.setStatus('reconnecting');
    this.connect();
  }

  public isConnectedOrConnecting(): boolean {
    return Boolean(
      this.ws &&
        (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING),
    );
  }

  public connect(): void {
    if (this.disposed) return;
    this.intentionallyOffline = false;
    if (this.isConnectedOrConnecting()) return;

    this.clearTimers();
    this.registerSent = false;
    this.policyDirtyWhileConnecting = false;
    this.profileDirtyWhileConnecting = false;
    this.setStatus(this.status === 'offline' ? 'connecting' : 'reconnecting');

    const enabled = this.getEnabledEntries();
    const shouldPreProbe =
      enabled.length > 1 &&
      !this.routePool.pinnedEntryId &&
      !this.redirected &&
      Date.now() - this.lastProbeAt >= PROBE_FRESH_MS;

    const myGen = ++this.connectGen;
    const myScope = this.identityScope;
    if (shouldPreProbe) {
      void this.probeCurrentPool(this.timeouts.probeMs).then((results) => {
        if (this.disposed || this.intentionallyOffline || myGen !== this.connectGen || myScope !== this.identityScope) {
          return;
        }
        const best = results.find((r) => r.ok && !this.isEntryCoolingDown(r.entryId));
        if (best) {
          const matched = enabled.find((e) => e.id === best.entryId);
          if (matched) {
            this.activeEntry = matched;
            this.wsUrl = validateVisitWsUrl(matched.wsUrl) ?? this.wsUrl;
            this.emitRouteInfo();
          }
        }
        this.openSocketNow(myGen, myScope);
      });
      return;
    }

    this.openSocketNow(myGen, myScope);
  }

  private abortCurrentSocketAndFail(
    ws: WebSocket,
    socketGen: number,
    socketScope: string,
    reason: string,
  ): void {
    if (this.ws !== ws || socketGen !== this.connectGen || socketScope !== this.identityScope) {
      return;
    }
    const failedEntryId = this.activeEntry.id;
    const wasRedirected = this.redirected;
    this.ws = null;
    this.registerSent = false;
    this.policyDirtyWhileConnecting = false;
    this.profileDirtyWhileConnecting = false;
    this.clearConnectionTimers();
    this.clearPingTimers();
    try {
      ws.close(4000, reason);
    } catch {
      // ignore
    }
    if (this.room) {
      const oldPeer = this.room.peer;
      this.room = null;
      this.cb.onPeerLeft?.(oldPeer.uid, oldPeer.nick, 'network_lost');
    }
    this.handleSocketFailure(failedEntryId, wasRedirected);
  }

  private handleSocketFailure(failedEntryId: string, wasRedirected: boolean): void {
    if (this.disposed || this.intentionallyOffline) return;
    this.consecutiveFailures += 1;
    let quickFailover = false;

    if (wasRedirected) {
      this.redirected = false;
      this.activeEntry = this.pickInitialEntry();
      this.wsUrl = validateVisitWsUrl(this.activeEntry.wsUrl) ?? this.wsUrl;
      this.consecutiveFailures = 0;
      quickFailover = true;
      this.emitRouteInfo();
    } else if (!this.authFailed && !this.routePool.pinnedEntryId) {
      this.markEntryFailed(failedEntryId);
      const next = this.pickBestAvailableEntry(failedEntryId);
      if (next) {
        this.activeEntry = next;
        this.wsUrl = validateVisitWsUrl(next.wsUrl) ?? this.wsUrl;
        this.redirected = false;
        this.failoverCount += 1;
        this.consecutiveFailures = 0;
        this.reconnectDelayMs = RECONNECT_BASE_MS;
        quickFailover = true;
        this.emitRouteInfo();
      }
    }

    this.setStatus('reconnecting');
    this.scheduleReconnect(quickFailover ? this.timeouts.failoverDelayMs : undefined);
  }

  private openSocketNow(myGen: number, myScope: string): void {
    if (this.disposed || this.intentionallyOffline || myGen !== this.connectGen || myScope !== this.identityScope) {
      return;
    }
    if (this.isConnectedOrConnecting()) return;

    const safeUrl = validateVisitWsUrl(this.wsUrl);
    if (!safeUrl) {
      this.handleSocketFailure(this.activeEntry.id, this.redirected);
      return;
    }
    this.wsUrl = safeUrl;

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.wsUrl);
    } catch {
      this.handleSocketFailure(this.activeEntry.id, this.redirected);
      return;
    }
    this.ws = ws;

    this.clearConnectionTimers();
    this.handshakeTimer = setTimer(() => {
      this.handshakeTimer = null;
      if (ws.readyState !== WebSocket.OPEN) {
        this.abortCurrentSocketAndFail(ws, myGen, myScope, 'handshake_timeout');
      }
    }, this.timeouts.handshakeMs);

    ws.addEventListener('open', () => {
      if (this.ws !== ws || this.disposed || this.intentionallyOffline || myGen !== this.connectGen || myScope !== this.identityScope) {
        return;
      }
      clearTimer(this.handshakeTimer);
      this.handshakeTimer = null;

      const accessKey = this.routePool.accessKey?.trim();
      this.sendRaw({
        t: 'register',
        ...(accessKey ? { accessKey } : {}),
        uid: this.uid,
        ...(this.token ? { token: this.token } : {}),
        nick: this.nick,
        breed: this.breed,
        doorPolicy: this.doorPolicy,
        friendUids: this.friendUids.slice(0, 200),
      });
      this.registerSent = true;

      clearTimer(this.registerTimer);
      this.registerTimer = setTimer(() => {
        this.registerTimer = null;
        this.abortCurrentSocketAndFail(ws, myGen, myScope, 'register_timeout');
      }, this.timeouts.registerMs);
    });

    ws.addEventListener('message', (ev) => {
      if (this.ws !== ws || this.disposed || this.intentionallyOffline || myGen !== this.connectGen || myScope !== this.identityScope) {
        return;
      }
      const rawStr = typeof ev.data === 'string' ? ev.data : '';
      if (!rawStr) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawStr) as Record<string, unknown>;
      } catch {
        return;
      }
      this.handleMessage(msg, rawStr.length, myScope);
    });

    ws.addEventListener('close', () => {
      if (this.ws !== ws || myGen !== this.connectGen || myScope !== this.identityScope) return;
      const failedEntryId = this.activeEntry.id;
      const wasRedirected = this.redirected;
      this.ws = null;
      this.registerSent = false;
      this.policyDirtyWhileConnecting = false;
      this.profileDirtyWhileConnecting = false;
      this.clearConnectionTimers();
      this.clearPingTimers();
      if (this.room) {
        const oldPeer = this.room.peer;
        this.room = null;
        this.cb.onPeerLeft?.(oldPeer.uid, oldPeer.nick, 'network_lost');
      }
      this.handleSocketFailure(failedEntryId, wasRedirected);
    });

    ws.addEventListener('error', () => {
      // close event handles reconnect cleanly
    });
  }

  /** Gracefully disconnect and stay offline (0 server sockets) until `connect()` is called again. */
  public disconnect(): void {
    this.connectGen += 1;
    this.intentionallyOffline = true;
    this.registerSent = false;
    this.policyDirtyWhileConnecting = false;
    this.profileDirtyWhileConnecting = false;
    this.clearTimers();
    this.reconnectDelayMs = RECONNECT_BASE_MS;
    this.consecutiveFailures = 0;
    this.authFailed = false;
    const oldWs = this.ws;
    this.ws = null;
    if (oldWs) {
      try {
        oldWs.close(1000, 'idle');
      } catch {
        // ignore
      }
    }
    this.room = null;
    if (this.status !== 'offline') {
      this.setStatus('offline');
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.connectGen += 1;
    this.intentionallyOffline = true;
    this.registerSent = false;
    this.policyDirtyWhileConnecting = false;
    this.profileDirtyWhileConnecting = false;
    this.clearTimers();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('online', this.handleNetworkOnline);
    }
    const oldWs = this.ws;
    this.ws = null;
    if (oldWs) {
      try {
        oldWs.close(1000, 'bye');
      } catch {
        // ignore
      }
    }
    this.room = null;
  }

  public getRoom(): VisitRoomState | null {
    return this.room;
  }

  public getRttMs(): number {
    return this.rttMs;
  }

  public getClockOffsetMs(): number {
    return this.clockOffsetMs;
  }

  /** Synchronized server timestamp (aligned across both friends' PCs via NTP ping/pong) */
  public getServerNowMs(): number {
    return Math.round(Date.now() + this.clockOffsetMs);
  }

  /** Trigger an immediate NTP ping pair (e.g. right before synchronized 4K piano start). */
  public refreshClockSync(): void {
    this.sendNtpPing();
    const tid = setTimer(() => {
      this.ntpBurstTimers = this.ntpBurstTimers.filter((id) => id !== tid);
      this.sendNtpPing();
    }, 180);
    this.ntpBurstTimers.push(tid);
  }

  public getStatus(): VisitConnectionStatus {
    return this.status;
  }

  public updateProfile(nick: string, breed: string): void {
    this.nick = nick;
    this.breed = breed;
    if (this.status === 'online') {
      this.profileDirtyWhileConnecting = false;
      this.sendRaw({ t: 'profile', nick, breed });
    } else if (this.registerSent && (this.status === 'connecting' || this.status === 'reconnecting')) {
      this.profileDirtyWhileConnecting = true;
    }
  }

  public updateDoorPolicy(policy: VisitDoorPolicy, friendUids: string[]): void {
    this.doorPolicy = policy;
    this.friendUids = friendUids.slice(0, 200);
    if (this.status === 'online') {
      this.policyDirtyWhileConnecting = false;
      this.sendRaw({
        t: 'door_policy',
        policy: this.doorPolicy,
        friendUids: this.friendUids,
      });
    } else if (this.registerSent && (this.status === 'connecting' || this.status === 'reconnecting')) {
      this.policyDirtyWhileConnecting = true;
    }
  }

  public checkFriends(uids: string[]): void {
    if (this.status !== 'online' || uids.length === 0) return;
    this.sendRaw({ t: 'check_friends', uids: uids.slice(0, 200) });
  }

  public knock(targetUid: string, mode: VisitHubTab, appearance?: unknown): void {
    const payload: Record<string, unknown> = { t: 'knock', targetUid, mode };
    if (appearance) payload.appearance = appearance;
    this.sendRaw(payload);
  }

  public replyKnock(fromUid: string, accept: boolean, mode: VisitHubTab): void {
    this.sendRaw({ t: 'knock_reply', fromUid, accept, mode });
  }

  public cancelKnock(targetUid: string): void {
    const clean = normalizeUidInput(targetUid);
    if (!clean) return;
    this.sendRaw({ t: 'knock_cancel', targetUid: clean });
  }

  public joinRandomMatch(
    vibe: VisitMatchVibe = 'any',
    appearance?: unknown,
    hints?: { dim?: '3d' | '2d'; locale?: string },
  ): void {
    const payload: Record<string, unknown> = { t: 'match_join', vibe };
    if (hints?.dim === '3d' || hints?.dim === '2d') payload.dim = hints.dim;
    if (hints?.locale) payload.locale = hints.locale;
    if (appearance) payload.appearance = appearance;
    this.sendRaw(payload);
  }

  public cancelRandomMatch(): void {
    this.sendRaw({ t: 'match_cancel' });
  }

  public requestMatchStats(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendRaw({ t: 'match_stats' });
    }
  }

  public sendFriendRequest(): void {
    this.sendRaw({ t: 'friend_req' });
  }

  public replyFriendRequest(accept: boolean): void {
    this.sendRaw({ t: 'friend_reply', accept });
  }

  public leaveRoom(): void {
    this.room = null;
    this.sendRaw({ t: 'leave' });
  }

  public sendUidFriendRequest(targetUid: string, note = ''): void {
    this.sendRaw({ t: 'uid_friend_req', targetUid: normalizeUidInput(targetUid), note: note.trim().slice(0, 24) });
  }

  public replyUidFriendRequest(reqId: string, fromUid: string, accept: boolean): void {
    this.sendRaw({ t: 'uid_friend_reply', reqId, fromUid: normalizeUidInput(fromUid), accept });
  }

  public removeUidFriend(targetUid: string): void {
    const clean = normalizeUidInput(targetUid);
    if (!clean) return;
    this.friendUids = this.friendUids.filter((u) => u !== clean);
    this.sendRaw({ t: 'uid_friend_remove', targetUid: clean });
  }

  public sendRelay(payload: Record<string, unknown>): number {
    return this.sendRaw(payload);
  }

  private sendRaw(obj: Record<string, unknown>): number {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return 0;
    const str = JSON.stringify(obj);
    try {
      this.ws.send(str);
      this.cb.onTxBytes?.(str.length);
      return str.length;
    } catch {
      return 0;
    }
  }

  private handleMessage(msg: Record<string, unknown>, rawBytes: number, scope: string): void {
    const t = String(msg.t || '');

    if (t === 'redirect') {
      this.clearConnectionTimers();
      this.handleRedirect(msg.url);
      return;
    }

    if (t === 'uid_renamed') {
      const nextUid = typeof msg.uid === 'string' ? normalizeUidInput(msg.uid) : '';
      const nextTok = typeof msg.token === 'string' ? msg.token.trim() : '';
      if (nextTok && /^[0-9a-f]{32,64}$/i.test(nextTok)) {
        this.token = nextTok;
        this.cb.onTokenAssigned?.(nextTok, scope);
      }
      if (nextUid && UID_PATTERN.test(nextUid)) {
        const changed = nextUid !== this.uid;
        this.uid = nextUid;
        this.cb.onUidAssigned?.(nextUid, changed || true, scope);
      }
      return;
    }

    if (t === 'registered') {
      this.clearConnectionTimers();
      this.entryCooldownUntil.delete(this.activeEntry.id);
      this.reconnectDelayMs = RECONNECT_BASE_MS;
      this.consecutiveFailures = 0;
      this.authFailed = false;
      this.lastPongAtMs = Date.now();
      const returnedTok = typeof msg.token === 'string' ? msg.token.trim() : '';
      if (returnedTok && /^[0-9a-f]{32,64}$/i.test(returnedTok) && returnedTok !== this.token) {
        this.token = returnedTok;
        this.cb.onTokenAssigned?.(returnedTok, scope);
      }
      const assignedUid = typeof msg.uid === 'string' ? normalizeUidInput(msg.uid) : '';
      if (assignedUid && UID_PATTERN.test(assignedUid)) {
        const changed = assignedUid !== this.uid;
        this.uid = assignedUid;
        if (changed || Boolean(msg.assigned)) {
          this.cb.onUidAssigned?.(assignedUid, changed, scope);
        }
      }
      const assignedNick = typeof msg.nick === 'string' ? msg.nick.trim() : '';
      if (assignedNick) {
        this.nick = assignedNick;
      }
      this.onlineCount = Number(msg.onlineCount ?? 1);
      const srvMs = Number(msg.serverMs ?? Date.now());
      this.clockOffsetMs = srvMs - Date.now();
      this.bestNtpRttMs = Infinity;
      this.bestNtpAtMs = 0;
      this.hasNtpLock = false;
      this.emitRouteInfo();
      this.setStatus('online');
      if (this.policyDirtyWhileConnecting) {
        this.policyDirtyWhileConnecting = false;
        this.sendRaw({
          t: 'door_policy',
          policy: this.doorPolicy,
          friendUids: this.friendUids,
        });
      }
      if (this.profileDirtyWhileConnecting) {
        this.profileDirtyWhileConnecting = false;
        this.sendRaw({
          t: 'profile',
          nick: this.nick,
          breed: this.breed,
        });
      }
      // 4 quick NTP pings to lock minimum-RTT clock offset accurately (Christian's algorithm)
      this.clearPingTimers();
      this.sendNtpPing();
      for (const delayMs of [220, 480, 820]) {
        const tid = setTimer(() => {
          this.ntpBurstTimers = this.ntpBurstTimers.filter((id) => id !== tid);
          this.sendNtpPing();
        }, delayMs);
        this.ntpBurstTimers.push(tid);
      }
      this.scheduleNextNtpPing();
      return;
    }

    if (t === 'pong') {
      this.lastPongAtMs = Date.now();
      if (this.pongWatchdogTimer !== null) {
        clearTimer(this.pongWatchdogTimer);
        this.pongWatchdogTimer = null;
      }
      const c0 = Number(msg.c0 ?? 0);
      const srvMs = Number(msg.s ?? 0);
      if (c0 > 0 && srvMs > 0) {
        const now = Date.now();
        const rtt = Math.max(4, Math.min(2000, now - c0));
        const sampleOffset = srvMs - (c0 + rtt / 2);
        this.rttMs = this.rttMs <= 0 ? Math.round(rtt) : Math.round(this.rttMs * 0.45 + rtt * 0.55);
        if (now - this.bestNtpAtMs > 75_000) {
          this.bestNtpRttMs = Math.min(this.bestNtpRttMs * 1.25, rtt + 40);
        }
        if (!this.hasNtpLock || rtt <= this.bestNtpRttMs + 14) {
          this.bestNtpRttMs = Math.min(this.bestNtpRttMs, rtt);
          this.bestNtpAtMs = now;
          this.clockOffsetMs = !this.hasNtpLock
            ? sampleOffset
            : this.clockOffsetMs * 0.35 + sampleOffset * 0.65;
          this.hasNtpLock = true;
        } else if (rtt <= this.bestNtpRttMs * 1.45) {
          this.clockOffsetMs = this.clockOffsetMs * 0.88 + sampleOffset * 0.12;
        }
        this.emitStatus();
      }
      return;
    }

    if (t === 'incoming_knock') {
      this.cb.onIncomingKnock?.({
        fromUid: String(msg.fromUid || ''),
        fromNick: String(msg.fromNick || '好友'),
        fromBreed: String(msg.fromBreed || 'orange-tabby'),
        mode: msg.mode === 'piano' ? 'piano' : 'desk',
        fromAppearance: (msg.fromAppearance as VisitIncomingKnock['fromAppearance']) ?? null,
      });
      return;
    }

    if (t === 'knock_sent') {
      this.cb.onKnockSent?.(String(msg.targetUid || ''), String(msg.targetNick || '好友'));
      return;
    }

    if (t === 'knock_declined') {
      this.cb.onKnockDeclined?.(String(msg.targetUid || ''), String(msg.targetNick || '好友'));
      return;
    }

    if (t === 'knock_cancelled') {
      this.cb.onKnockCancelled?.(
        normalizeUidInput(String(msg.fromUid || '')),
        String(msg.fromNick || ''),
      );
      return;
    }

    if (t === 'match_waiting') {
      const vibe = parseVisitMatchVibe(msg.vibe);
      this.cb.onMatchWaiting?.(vibe, Number(msg.queueSize ?? 1));
      return;
    }

    if (t === 'match_stats') {
      const p = (msg.playing && typeof msg.playing === 'object' ? msg.playing : {}) as Record<string, unknown>;
      const w = (msg.waiting && typeof msg.waiting === 'object' ? msg.waiting : {}) as Record<string, unknown>;
      const stats: VisitMatchLobbyStats = {
        online: Math.max(0, Math.floor(Number(msg.online ?? this.onlineCount) || 0)),
        playing: {
          any: Math.max(0, Math.floor(Number(p.any ?? 0) || 0)),
          fishing: Math.max(0, Math.floor(Number(p.fishing ?? 0) || 0)),
          cafe: Math.max(0, Math.floor(Number(p.cafe ?? 0) || 0)),
          piano: Math.max(0, Math.floor(Number(p.piano ?? 0) || 0)),
          plugins: parseNumMap(p.plugins),
        },
        waiting: {
          any: Math.max(0, Math.floor(Number(w.any ?? 0) || 0)),
          fishing: Math.max(0, Math.floor(Number(w.fishing ?? 0) || 0)),
          cafe: Math.max(0, Math.floor(Number(w.cafe ?? 0) || 0)),
          piano: Math.max(0, Math.floor(Number(w.piano ?? 0) || 0)),
          plugins: parseNumMap(w.plugins),
        },
        pluginRooms: parseNumMap(msg.pluginRooms),
        updatedAt: Date.now(),
      };
      if (stats.online > 0) this.onlineCount = stats.online;
      this.cb.onMatchStats?.(stats);
      return;
    }

    if (t === 'match_cancelled') {
      this.cb.onMatchCancelled?.(typeof msg.reason === 'string' ? msg.reason : undefined);
      return;
    }

    if (t === 'friend_req_sent') {
      this.cb.onFriendReqSent?.();
      return;
    }

    if (t === 'friend_req_received') {
      this.cb.onFriendReqReceived?.(
        String(msg.fromNick || '陌生搭子'),
        String(msg.fromBreed || 'orange-tabby'),
      );
      return;
    }

    if (t === 'friend_req_declined') {
      this.cb.onFriendReqDeclined?.();
      return;
    }

    if (t === 'friend_req_closed') {
      this.cb.onFriendReqClosed?.();
      return;
    }

    if (t === 'friend_exchanged') {
      const peerUid = normalizeUidInput(String(msg.peerUid || ''));
      const peerNick = String(msg.peerNick || '好友');
      const peerBreed = String(msg.peerBreed || 'orange-tabby');
      const freeChatUnlocked = msg.freeChatUnlocked !== false;
      if (this.room) {
        this.room = {
          ...this.room,
          anonymous: false,
          freeChatUnlocked,
          friendState: 'friends',
          incomingFriendReqNick: undefined,
          peer: {
            uid: peerUid || this.room.peer.uid,
            nick: peerNick,
            breed: peerBreed,
          },
        };
      }
      this.cb.onFriendExchanged?.({ peerUid, peerNick, peerBreed, freeChatUnlocked });
      return;
    }

    if (t === 'room_joined') {
      const peerRaw = (msg.peer || {}) as Record<string, unknown>;
      const anonymous = Boolean(msg.anonymous);
      const freeChatUnlocked = msg.freeChatUnlocked === undefined ? !anonymous : Boolean(msg.freeChatUnlocked);
      const matchVibe = parseVisitMatchVibe(msg.matchVibe);
      const autoStartVibe =
        typeof msg.autoStartVibe === 'string' && msg.autoStartVibe
          ? parseVisitMatchVibe(msg.autoStartVibe)
          : undefined;
      const suggestedVibe =
        typeof msg.suggestedVibe === 'string' && msg.suggestedVibe
          ? parseVisitMatchVibe(msg.suggestedVibe)
          : undefined;
      const suggestedBy =
        msg.suggestedBy === 'host' || msg.suggestedBy === 'guest'
          ? msg.suggestedBy
          : undefined;
      const room: VisitRoomState = {
        roomId: String(msg.roomId || ''),
        role: msg.role === 'guest' ? 'guest' : 'host',
        mode: msg.mode === 'piano' ? 'piano' : 'desk',
        matched: Boolean(msg.matched),
        anonymous,
        freeChatUnlocked,
        matchVibe,
        ...(autoStartVibe && autoStartVibe !== 'any' ? { autoStartVibe } : {}),
        ...(suggestedVibe && suggestedVibe !== 'any' ? { suggestedVibe, suggestedBy } : {}),
        friendState: anonymous ? 'none' : 'friends',
        friendReqUsed: false,
        peer: {
          uid: String(peerRaw.uid || ''),
          nick: String(peerRaw.nick || '好友'),
          breed: String(peerRaw.breed || 'orange-tabby'),
        },
      };
      this.room = room;
      const peerApp = (msg.peerAppearance as VisitCatAppearance | undefined) ?? null;
      this.cb.onRoomJoined?.(room, peerApp);
      return;
    }

    if (t === 'peer_profile') {
      const peerRaw = (msg.peer || {}) as Record<string, unknown>;
      const peer: VisitPeerProfile = {
        uid: String(peerRaw.uid || ''),
        nick: String(peerRaw.nick || '好友'),
        breed: String(peerRaw.breed || 'orange-tabby'),
      };
      if (this.room) {
        this.room = { ...this.room, peer };
      }
      this.cb.onPeerProfile?.(peer);
      return;
    }

    if (t === 'peer_left') {
      this.room = null;
      this.cb.onPeerLeft?.(
        String(msg.uid || ''),
        String(msg.nick || '好友'),
        String(msg.reason || 'left'),
      );
      return;
    }

    if (t === 'friends_status') {
      const raw = msg.friends;
      if (raw && typeof raw === 'object') {
        const out: Record<string, { online: boolean; nick?: string }> = {};
        for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
          if (v && typeof v === 'object') {
            const o = v as Record<string, unknown>;
            out[k] = {
              online: Boolean(o.online),
              nick: typeof o.nick === 'string' ? o.nick : undefined,
            };
          }
        }
        this.cb.onFriendsStatus?.(out);
      }
      return;
    }

    if (t === 'uid_friend_pending') {
      const rawList = Array.isArray(msg.requests) ? msg.requests : [];
      const parsed: VisitIncomingFriendRequest[] = [];
      for (const item of rawList) {
        if (!item || typeof item !== 'object') continue;
        const o = item as Record<string, unknown>;
        const fromUid = normalizeUidInput(String(o.fromUid || ''));
        if (!fromUid) continue;
        parsed.push({
          reqId: String(o.reqId || ''),
          fromUid,
          fromNick: String(o.fromNick || '猫友'),
          fromBreed: String(o.fromBreed || 'black'),
          note: String(o.note || ''),
          createdAt: Number(o.createdAt || Date.now()),
        });
      }
      this.cb.onUidFriendPending?.(parsed);
      return;
    }

    if (t === 'uid_friend_incoming') {
      const o = (msg.request && typeof msg.request === 'object' ? msg.request : {}) as Record<string, unknown>;
      const fromUid = normalizeUidInput(String(o.fromUid || ''));
      if (fromUid) {
        this.cb.onUidFriendIncoming?.({
          reqId: String(o.reqId || ''),
          fromUid,
          fromNick: String(o.fromNick || '猫友'),
          fromBreed: String(o.fromBreed || 'black'),
          note: String(o.note || ''),
          createdAt: Number(o.createdAt || Date.now()),
        });
      }
      return;
    }

    if (t === 'uid_friend_sent') {
      this.cb.onUidFriendSent?.({
        targetUid: normalizeUidInput(String(msg.targetUid || '')),
        targetOnline: Boolean(msg.targetOnline),
        targetNick: String(msg.targetNick || ''),
      });
      return;
    }

    if (t === 'uid_friend_accepted') {
      this.cb.onUidFriendAccepted?.({
        peerUid: normalizeUidInput(String(msg.peerUid || '')),
        peerNick: String(msg.peerNick || '猫友'),
        peerBreed: String(msg.peerBreed || 'black'),
      });
      return;
    }

    if (t === 'uid_friend_declined') {
      this.cb.onUidFriendDeclined?.({
        targetUid: normalizeUidInput(String(msg.targetUid || '')),
        targetNick: String(msg.targetNick || ''),
      });
      return;
    }

    if (t === 'uid_friend_req_removed') {
      this.cb.onUidFriendReqRemoved?.({
        reqId: String(msg.reqId || ''),
        fromUid: normalizeUidInput(String(msg.fromUid || '')),
      });
      return;
    }

    if (t === 'uid_friend_removed') {
      const peerUid = normalizeUidInput(String(msg.peerUid || ''));
      if (peerUid) {
        this.friendUids = this.friendUids.filter((u) => u !== peerUid);
        this.cb.onUidFriendRemoved?.(peerUid);
      }
      return;
    }

    if (t === 'profile_moderated') {
      const cleanNick = typeof msg.nick === 'string' ? msg.nick.trim() : '';
      if (cleanNick) {
        this.nick = cleanNick;
        this.cb.onProfileModerated?.({
          nick: cleanNick,
          level: String(msg.level || 'l2'),
        });
      }
      return;
    }

    if (t === 'error') {
      const code = String(msg.code || 'ERR');
      if (code === 'UNAUTHORIZED') {
        this.clearConnectionTimers();
        this.authFailed = true;
        this.reconnectDelayMs = RECONNECT_AUTH_FAIL_MS;
      }
      this.cb.onError?.(code, String(msg.msg || '连接异常'));
      return;
    }

    if (t.startsWith('v_') || t.startsWith('p_')) {
      this.cb.onRelayMessage?.(msg, rawBytes);
    }
  }

  private handleRedirect(rawUrl: unknown): void {
    if (this.disposed || this.intentionallyOffline) return;
    const nextUrl = validateVisitRedirectUrl(rawUrl, this.routePool, this.wsUrl);
    if (!nextUrl) return;

    const now = Date.now();
    this.redirectTimestamps = this.redirectTimestamps.filter((ts) => now - ts < REDIRECT_WINDOW_MS);
    if (this.redirectTimestamps.length >= REDIRECT_MAX_COUNT) {
      return;
    }
    this.redirectTimestamps.push(now);

    this.connectGen += 1;
    this.wsUrl = nextUrl;
    this.redirected = true;
    this.consecutiveFailures = 0;
    this.registerSent = false;
    this.policyDirtyWhileConnecting = false;
    this.profileDirtyWhileConnecting = false;
    this.clearTimers();
    this.emitRouteInfo();

    const oldWs = this.ws;
    this.ws = null;
    if (oldWs) {
      try {
        oldWs.close(1000, 'redirect');
      } catch {
        // ignore
      }
    }

    if (this.room) {
      const oldPeer = this.room.peer;
      this.room = null;
      this.cb.onPeerLeft?.(oldPeer.uid, oldPeer.nick, 'redirect');
    }

    this.setStatus('reconnecting');
    this.redirectTimer = setTimer(() => {
      this.redirectTimer = null;
      if (this.disposed || this.intentionallyOffline) return;
      this.connect();
    }, REDIRECT_DELAY_MS);
  }

  private scheduleNextNtpPing(): void {
    if (this.disposed || this.intentionallyOffline) return;
    if (this.pingTimer !== null) {
      clearTimer(this.pingTimer);
      this.pingTimer = null;
    }
    const intervalMs = NTP_PING_BASE_MS + Math.floor(Math.random() * NTP_PING_JITTER_MS);
    this.pingTimer = setTimer(() => {
      this.pingTimer = null;
      if (this.disposed || this.intentionallyOffline || this.status !== 'online') return;
      this.sendNtpPing();
      this.scheduleNextNtpPing();
    }, intervalMs);
  }

  private sendNtpPing(): void {
    const ws = this.ws;
    if (ws?.readyState !== WebSocket.OPEN) return;
    const sentAt = Date.now();
    const myGen = this.connectGen;
    const myScope = this.identityScope;
    this.sendRaw({ t: 'ping', c0: sentAt });
    if (this.pongWatchdogTimer === null) {
      this.pongWatchdogTimer = setTimer(() => {
        this.pongWatchdogTimer = null;
        if (this.disposed || this.intentionallyOffline) return;
        if (this.ws === ws && ws.readyState === WebSocket.OPEN && this.lastPongAtMs < sentAt) {
          this.abortCurrentSocketAndFail(ws, myGen, myScope, 'pong_timeout');
        }
      }, this.timeouts.pongMs);
    }
  }

  private setStatus(next: VisitConnectionStatus): void {
    this.status = next;
    this.emitStatus();
  }

  private emitStatus(): void {
    this.cb.onStatusChange?.(this.status, {
      rttMs: this.rttMs,
      onlineCount: this.onlineCount,
      clockOffsetMs: Math.round(this.clockOffsetMs),
    });
  }

  private clearConnectionTimers(): void {
    clearTimer(this.handshakeTimer);
    this.handshakeTimer = null;
    clearTimer(this.registerTimer);
    this.registerTimer = null;
  }

  private clearPingTimers(): void {
    clearTimer(this.pingTimer);
    this.pingTimer = null;
    clearTimer(this.pongWatchdogTimer);
    this.pongWatchdogTimer = null;
    for (const id of this.ntpBurstTimers) {
      clearTimer(id);
    }
    this.ntpBurstTimers = [];
  }

  private clearTimers(): void {
    clearTimer(this.reconnectTimer);
    this.reconnectTimer = null;
    clearTimer(this.redirectTimer);
    this.redirectTimer = null;
    this.clearConnectionTimers();
    this.clearPingTimers();
  }

  private scheduleReconnect(overrideDelayMs?: number): void {
    if (this.disposed || this.intentionallyOffline) return;
    clearTimer(this.reconnectTimer);
    let delay: number;
    if (overrideDelayMs !== undefined) {
      delay = overrideDelayMs;
    } else if (this.authFailed) {
      delay = RECONNECT_AUTH_FAIL_MS;
    } else {
      const baseDelay = this.reconnectDelayMs;
      const jitter = 0.65 + Math.random() * 0.7;
      delay = Math.max(400, Math.round(baseDelay * jitter));
      this.reconnectDelayMs = Math.min(RECONNECT_MAX_MS, Math.round(baseDelay * RECONNECT_GROWTH));
    }
    this.reconnectTimer = setTimer(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }
}
