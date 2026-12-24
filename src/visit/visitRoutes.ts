export const VISIT_ROUTE_CONFIG_STORAGE_KEY = 'kurocat_visit_route_config_v1';
export const LEGACY_VISIT_WS_OVERRIDE_KEY = 'kurocat_visit_ws_override';
export const OFFICIAL_VISIT_WS_URL = 'wss://kurocat.org/ws/visit';
export const OFFICIAL_POOL_ID = 'official';
export const SELF_HOSTED_POOL_ID = 'self-hosted';
export const OFFICIAL_IDENTITY_SCOPE = 'official';

const SELF_HOSTED_SCOPE_PATTERN = /^sh_[0-9a-f]{8}$/;

export interface VisitRouteEntry {
  id: string;
  label: string;
  wsUrl: string;
  enabled: boolean;
  healthUrl?: string;
}

export interface VisitRoutePool {
  id: string;
  name: string;
  kind: 'official' | 'self-hosted';
  builtin?: boolean;
  /** Isolated local identity namespace (`'official'` or `'sh_<8hex>'`). */
  identityScope?: string;
  accessKey?: string;
  /** Populated in redacted snapshots broadcast over IPC / BroadcastChannel (never exposes `accessKey`). */
  hasAccessKey?: boolean;
  pinnedEntryId?: string | null;
  allowedRedirectHosts?: string[];
  entries: VisitRouteEntry[];
}

export interface VisitRouteConfig {
  version: 1;
  activePoolId: string;
  pools: VisitRoutePool[];
}

export interface VisitRouteProbeResult {
  entryId: string;
  label: string;
  wsUrl: string;
  ok: boolean;
  rttMs: number;
  online?: number;
  nodeId?: string;
  region?: string;
  authRequired?: boolean;
  error?: string;
  fallback?: boolean;
  checkedAt: number;
}

export interface VisitActiveRouteInfo {
  poolId: string;
  poolName: string;
  poolKind: 'official' | 'self-hosted';
  identityScope: string;
  entryId: string;
  entryLabel: string;
  wsUrl: string;
  pinned: boolean;
  hasAccessKey: boolean;
  failoverCount: number;
  redirected: boolean;
  probing: boolean;
  lastProbeAt: number;
  probes: VisitRouteProbeResult[];
}

function getStorage(): Storage | null {
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

function randomHexBytes(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  try {
    if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
  } catch {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generatePoolIdentityScope(): string {
  return `sh_${randomHexBytes(4)}`;
}

export function isValidIdentityScope(raw: unknown): raw is string {
  return typeof raw === 'string' && (raw === OFFICIAL_IDENTITY_SCOPE || SELF_HOSTED_SCOPE_PATTERN.test(raw));
}

export function getPoolIdentityScope(pool: VisitRoutePool): string {
  if (pool.kind === 'official' || pool.id === OFFICIAL_POOL_ID) {
    return OFFICIAL_IDENTITY_SCOPE;
  }
  if (isValidIdentityScope(pool.identityScope) && pool.identityScope !== OFFICIAL_IDENTITY_SCOPE) {
    return pool.identityScope;
  }
  return generatePoolIdentityScope();
}

export function extractPoolHostSet(entries: VisitRouteEntry[]): Set<string> {
  const hosts = new Set<string>();
  for (const entry of entries) {
    const valid = validateVisitWsUrl(entry.wsUrl);
    if (!valid) continue;
    try {
      hosts.add(stripIpv6Brackets(new URL(valid).hostname.toLowerCase()));
    } catch {
      // ignore invalid
    }
  }
  return hosts;
}

function stripIpv6Brackets(host: string): string {
  if (host.startsWith('[') && host.endsWith(']')) {
    return host.slice(1, -1);
  }
  return host;
}

function normalizeWsPathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '') || '/';
}

function isOfficialHostname(hostname: string): boolean {
  const host = stripIpv6Brackets(hostname.trim().toLowerCase());
  return host === 'kurocat.org' || host.endsWith('.kurocat.org');
}

/**
 * True for localhost, RFC1918 LAN IPs, Tailscale/CGNAT (`100.64.0.0/10`),
 * mDNS `*.local`, and IPv6 loopback / link-local / ULA addresses.
 */
export function isPrivateOrLocalHost(rawHostname: string): boolean {
  const host = stripIpv6Brackets(rawHostname.trim().toLowerCase());
  if (!host) return false;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) {
    return true;
  }

  // IPv4 private / loopback / CGNAT (Tailscale)
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    const c = Number(ipv4Match[3]);
    const d = Number(ipv4Match[4]);
    if (a > 255 || b > 255 || c > 255 || d > 255) return false;
    if (a === 127) return true; // loopback
    if (a === 10) return true; // RFC1918
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // Tailscale / CGNAT
    if (a === 169 && b === 254) return true; // link-local
    return false;
  }

  // IPv6 link-local / ULA
  if (host.includes(':')) {
    if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
      return true;
    }
  }

  return false;
}

/**
 * Validates a Visit relay WebSocket URL under our self-hosted security policy:
 * - Allows ANY valid `wss://` URL (no embedded credentials, <=512 chars)
 * - Allows `ws://` ONLY for localhost / LAN / Tailscale private hosts
 */
export function validateVisitWsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.toLowerCase();
  if (!host || host.startsWith('.') || host.includes('..')) return null;

  if (parsed.protocol === 'wss:') {
    return parsed.toString();
  }
  if (parsed.protocol === 'ws:') {
    return isPrivateOrLocalHost(host) ? parsed.toString() : null;
  }
  return null;
}

function endpointKey(parsed: URL): string {
  return `${parsed.protocol}//${parsed.host.toLowerCase()}${normalizeWsPathname(parsed.pathname)}`;
}

/**
 * Strictly validates a server-driven `{ t: "redirect", url }` target against the active pool:
 * - Blocks protocol downgrades (`wss://` -> `ws://`).
 * - Official pool: allows only `wss://` on `kurocat.org` or `*.kurocat.org`.
 * - Self-hosted pool: allows ONLY exact registered pool entry endpoints or explicitly
 *   configured `allowedRedirectHosts` (NO root-domain suffix guessing).
 */
export function validateVisitRedirectUrl(
  raw: unknown,
  pool: VisitRoutePool,
  currentWsUrl?: string,
): string | null {
  const cleanUrl = validateVisitWsUrl(raw);
  if (!cleanUrl) return null;
  let target: URL;
  try {
    target = new URL(cleanUrl);
  } catch {
    return null;
  }

  const enabledEntries = pool.entries
    .filter((e) => e.enabled)
    .map((e) => validateVisitWsUrl(e.wsUrl))
    .filter((u): u is string => Boolean(u));

  // Block protocol downgrade from wss:// -> ws://
  let requireWss = false;
  if (currentWsUrl) {
    try {
      if (new URL(currentWsUrl).protocol === 'wss:') requireWss = true;
    } catch {
      // ignore invalid currentWsUrl
    }
  } else if (enabledEntries.some((u) => u.startsWith('wss://'))) {
    requireWss = true;
  }
  if (requireWss && target.protocol !== 'wss:') {
    return null;
  }

  // Official pool keeps strict kurocat.org allowlist
  if (pool.kind === 'official') {
    if (target.protocol !== 'wss:') return null;
    return isOfficialHostname(target.hostname) ? cleanUrl : null;
  }

  const targetKey = endpointKey(target);
  const targetHost = target.host.toLowerCase();
  const targetPath = normalizeWsPathname(target.pathname);
  const entryPaths = new Set<string>();

  for (const valid of enabledEntries) {
    try {
      const parsedEntry = new URL(valid);
      if (endpointKey(parsedEntry) === targetKey) {
        return cleanUrl;
      }
      entryPaths.add(normalizeWsPathname(parsedEntry.pathname));
    } catch {
      // ignore
    }
  }

  for (const rawAllowed of pool.allowedRedirectHosts ?? []) {
    const trimmed = rawAllowed.trim();
    if (!trimmed) continue;
    if (/^wss?:\/\//i.test(trimmed)) {
      const validAllowed = validateVisitWsUrl(trimmed);
      if (!validAllowed) continue;
      try {
        if (endpointKey(new URL(validAllowed)) === targetKey) {
          return cleanUrl;
        }
      } catch {
        // ignore
      }
      continue;
    }
    const cleanAllowed = trimmed.toLowerCase();
    if (targetHost === cleanAllowed && (entryPaths.has(targetPath) || (entryPaths.size === 0 && targetPath === '/ws/visit'))) {
      return cleanUrl;
    }
  }

  return null;
}

export function extractHostLabel(wsUrl: string): string {
  try {
    const u = new URL(wsUrl);
    return u.host || wsUrl;
  } catch {
    return wsUrl;
  }
}

export function deriveHealthUrl(wsUrl: string, explicitHealthUrl?: string): string | null {
  if (explicitHealthUrl && /^https?:\/\//i.test(explicitHealthUrl.trim())) {
    return explicitHealthUrl.trim();
  }
  try {
    const u = new URL(wsUrl);
    if (u.protocol === 'wss:') u.protocol = 'https:';
    else if (u.protocol === 'ws:') u.protocol = 'http:';
    else return null;

    if (u.pathname.endsWith('/ws/visit')) {
      u.pathname = u.pathname.slice(0, -'/ws/visit'.length) + '/health';
    } else if (u.pathname.endsWith('/ws/visit/')) {
      u.pathname = u.pathname.slice(0, -'/ws/visit/'.length) + '/health';
    } else {
      u.pathname = '/health';
    }
    u.search = '';
    u.hash = '';
    return u.toString();
  } catch {
    return null;
  }
}

export function redactVisitRouteConfig(cfg: VisitRouteConfig): VisitRouteConfig {
  return {
    version: 1,
    activePoolId: cfg.activePoolId,
    pools: cfg.pools.map((pool) => {
      const { accessKey, ...rest } = pool;
      return {
        ...rest,
        identityScope: getPoolIdentityScope(pool),
        hasAccessKey: Boolean(accessKey && accessKey.trim()),
        allowedRedirectHosts: pool.allowedRedirectHosts ? [...pool.allowedRedirectHosts] : undefined,
        entries: pool.entries.map((e) => ({ ...e })),
      };
    }),
  };
}

function makeOfficialPool(): VisitRoutePool {
  return {
    id: OFFICIAL_POOL_ID,
    name: '官方线路',
    kind: 'official',
    builtin: true,
    identityScope: OFFICIAL_IDENTITY_SCOPE,
    pinnedEntryId: null,
    allowedRedirectHosts: ['kurocat.org'],
    entries: [
      {
        id: 'official-main',
        label: 'kurocat.org 主线',
        wsUrl: OFFICIAL_VISIT_WS_URL,
        enabled: true,
      },
    ],
  };
}

function parseEnvSelfHostedPool(): { pool: VisitRoutePool; hasEntries: boolean } {
  let envName = '';
  let envUrls = '';
  let envKey = '';
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    envName = env?.VITE_VISIT_SELF_HOSTED_NAME?.trim() || '';
    envUrls = env?.VITE_VISIT_SELF_HOSTED_URLS?.trim() || '';
    envKey = env?.VITE_VISIT_SELF_HOSTED_KEY?.trim() || '';
  } catch {
    // non-Vite Node test runtime
  }

  const entries: VisitRouteEntry[] = [];
  if (envUrls) {
    const parts = envUrls.split(',').map((s) => s.trim()).filter(Boolean);
    parts.forEach((part, idx) => {
      const sep = part.indexOf('|');
      const rawLabel = sep > 0 ? part.slice(0, sep).trim() : '';
      const rawUrl = sep > 0 ? part.slice(sep + 1).trim() : part;
      const valid = validateVisitWsUrl(rawUrl);
      if (!valid) return;
      entries.push({
        id: `sh-env-${idx + 1}`,
        label: rawLabel || (idx === 0 ? '主线' : `备线 ${idx}`),
        wsUrl: valid,
        enabled: true,
      });
    });
  }

  // Migrate legacy `kurocat_visit_ws_override` if present and non-official
  if (entries.length === 0) {
    const storage = getStorage();
    if (storage) {
      try {
        const legacy = validateVisitWsUrl(storage.getItem(LEGACY_VISIT_WS_OVERRIDE_KEY));
        if (legacy) {
          let host = '';
          try {
            host = new URL(legacy).hostname;
          } catch {
            // ignore
          }
          if (host && !isOfficialHostname(host)) {
            entries.push({
              id: 'sh-legacy-1',
              label: '自建主线',
              wsUrl: legacy,
              enabled: true,
            });
          }
        }
      } catch {
        // ignore
      }
    }
  }

  return {
    pool: {
      id: SELF_HOSTED_POOL_ID,
      name: envName || '自建中继',
      kind: 'self-hosted',
      builtin: true,
      identityScope: generatePoolIdentityScope(),
      accessKey: envKey || undefined,
      pinnedEntryId: null,
      entries,
    },
    hasEntries: entries.length > 0,
  };
}

export function createDefaultVisitRouteConfig(): VisitRouteConfig {
  const { pool: selfPool, hasEntries } = parseEnvSelfHostedPool();
  const officialPool = makeOfficialPool();
  return {
    version: 1,
    activePoolId: hasEntries ? SELF_HOSTED_POOL_ID : OFFICIAL_POOL_ID,
    pools: [selfPool, officialPool],
  };
}

export function sanitizeVisitRoutePool(raw: unknown): VisitRoutePool | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim().slice(0, 48) : '';
  if (!id) return null;
  const kind: 'official' | 'self-hosted' = o.kind === 'official' ? 'official' : 'self-hosted';
  const name = (typeof o.name === 'string' ? o.name.trim() : '').slice(0, 24) || (kind === 'official' ? '官方线路' : '自建中继');
  const accessKey = typeof o.accessKey === 'string' && o.accessKey.trim() ? o.accessKey.trim().slice(0, 128) : undefined;
  const rawEntries = Array.isArray(o.entries) ? o.entries : [];
  const entries: VisitRouteEntry[] = [];
  const seenUrls = new Set<string>();
  rawEntries.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const e = item as Record<string, unknown>;
    const wsUrl = validateVisitWsUrl(e.wsUrl);
    if (!wsUrl || seenUrls.has(wsUrl)) return;
    seenUrls.add(wsUrl);
    const entryId = (typeof e.id === 'string' ? e.id.trim().slice(0, 48) : '') || `${id}-e${idx + 1}`;
    const label = (typeof e.label === 'string' ? e.label.trim().slice(0, 24) : '') || extractHostLabel(wsUrl);
    const healthUrl = typeof e.healthUrl === 'string' && /^https?:\/\//i.test(e.healthUrl.trim())
      ? e.healthUrl.trim().slice(0, 512)
      : undefined;
    entries.push({
      id: entryId,
      label,
      wsUrl,
      enabled: e.enabled !== false,
      ...(healthUrl ? { healthUrl } : {}),
    });
  });

  if (kind === 'official' && entries.length === 0) {
    return makeOfficialPool();
  }

  const pinned = typeof o.pinnedEntryId === 'string' && entries.some((e) => e.id === o.pinnedEntryId && e.enabled)
    ? o.pinnedEntryId
    : null;
  const allowedRedirectHosts = Array.isArray(o.allowedRedirectHosts)
    ? o.allowedRedirectHosts
        .filter((h): h is string => typeof h === 'string' && Boolean(h.trim()))
        .map((h) => h.trim().toLowerCase())
        .slice(0, 16)
    : undefined;

  const identityScope =
    kind === 'official' || id === OFFICIAL_POOL_ID
      ? OFFICIAL_IDENTITY_SCOPE
      : isValidIdentityScope(o.identityScope) && o.identityScope !== OFFICIAL_IDENTITY_SCOPE
        ? o.identityScope
        : generatePoolIdentityScope();

  return {
    id,
    name,
    kind,
    builtin: Boolean(o.builtin) || id === OFFICIAL_POOL_ID || id === SELF_HOSTED_POOL_ID,
    identityScope,
    ...(accessKey ? { accessKey } : {}),
    pinnedEntryId: pinned,
    ...(allowedRedirectHosts?.length ? { allowedRedirectHosts } : {}),
    entries,
  };
}

export function normalizeVisitRouteConfig(raw: unknown): VisitRouteConfig {
  const fallback = createDefaultVisitRouteConfig();
  if (!raw || typeof raw !== 'object') return fallback;
  const o = raw as Record<string, unknown>;
  const rawPools = Array.isArray(o.pools) ? o.pools : [];
  const pools: VisitRoutePool[] = [];
  const seenIds = new Set<string>();
  const seenSelfScopes = new Set<string>();
  for (const item of rawPools) {
    const clean = sanitizeVisitRoutePool(item);
    if (!clean || seenIds.has(clean.id)) continue;
    if (clean.kind === 'self-hosted') {
      if (!clean.identityScope || clean.identityScope === OFFICIAL_IDENTITY_SCOPE || seenSelfScopes.has(clean.identityScope)) {
        clean.identityScope = generatePoolIdentityScope();
      }
      seenSelfScopes.add(clean.identityScope);
    } else {
      clean.identityScope = OFFICIAL_IDENTITY_SCOPE;
    }
    seenIds.add(clean.id);
    pools.push(clean);
  }
  if (!seenIds.has(SELF_HOSTED_POOL_ID)) {
    pools.unshift(parseEnvSelfHostedPool().pool);
  }
  if (!seenIds.has(OFFICIAL_POOL_ID)) {
    pools.push(makeOfficialPool());
  }
  let activePoolId = typeof o.activePoolId === 'string' ? o.activePoolId : fallback.activePoolId;
  const activeCandidate = pools.find((p) => p.id === activePoolId);
  if (!activeCandidate || !activeCandidate.entries.some((e) => e.enabled)) {
    activePoolId = OFFICIAL_POOL_ID;
  }
  return { version: 1, activePoolId, pools };
}

export function loadVisitRouteConfig(): VisitRouteConfig {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(VISIT_ROUTE_CONFIG_STORAGE_KEY);
      if (raw) {
        return normalizeVisitRouteConfig(JSON.parse(raw));
      }
    } catch {
      // ignore corrupt storage
    }
  }
  return createDefaultVisitRouteConfig();
}

export function saveVisitRouteConfig(cfg: VisitRouteConfig): VisitRouteConfig {
  const clean = normalizeVisitRouteConfig(cfg);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(VISIT_ROUTE_CONFIG_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage errors
    }
  }
  return clean;
}

export function resetVisitRouteConfig(): VisitRouteConfig {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(VISIT_ROUTE_CONFIG_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return createDefaultVisitRouteConfig();
}

export function getActiveVisitRoutePool(cfg: VisitRouteConfig): VisitRoutePool {
  const found = cfg.pools.find((p) => p.id === cfg.activePoolId && p.entries.some((e) => e.enabled));
  if (found) return found;
  return cfg.pools.find((p) => p.id === OFFICIAL_POOL_ID) ?? makeOfficialPool();
}

export function createCustomRoutePoolId(existingIds: Iterable<string>): string {
  const used = new Set(existingIds);
  for (let i = 0; i < 8; i++) {
    const candidate = `pool-${randomHexBytes(3)}`;
    if (!used.has(candidate)) return candidate;
  }
  return `pool-${Date.now().toString(36)}`;
}

export function upsertVisitRoutePool(
  cfg: VisitRouteConfig,
  pool: VisitRoutePool,
  activate = false,
): VisitRouteConfig {
  const existing = cfg.pools.find((p) => p.id === pool.id);
  const clean = sanitizeVisitRoutePool({
    ...pool,
    identityScope: pool.identityScope ?? existing?.identityScope,
  });
  if (!clean) return cfg;

  if (clean.kind === 'self-hosted' && existing) {
    const oldHosts = extractPoolHostSet(existing.entries);
    const newHosts = extractPoolHostSet(clean.entries);
    if (oldHosts.size > 0 && newHosts.size > 0) {
      const sharesHost = Array.from(newHosts).some((h) => oldHosts.has(h));
      if (!sharesHost) {
        // Completely switched to a different self-hosted relay: rotate identity scope.
        clean.identityScope = generatePoolIdentityScope();
      } else if (isValidIdentityScope(existing.identityScope) && existing.identityScope !== OFFICIAL_IDENTITY_SCOPE) {
        clean.identityScope = existing.identityScope;
      }
    }
  } else if (clean.kind === 'official') {
    clean.identityScope = OFFICIAL_IDENTITY_SCOPE;
  }

  const pools = existing
    ? cfg.pools.map((p) => (p.id === clean.id ? clean : p))
    : [...cfg.pools, clean];
  const shouldActivate = activate && clean.entries.some((e) => e.enabled);
  return saveVisitRouteConfig({
    version: 1,
    activePoolId: shouldActivate ? clean.id : cfg.activePoolId,
    pools,
  });
}

export function deleteVisitRoutePool(cfg: VisitRouteConfig, poolId: string): VisitRouteConfig {
  if (poolId === OFFICIAL_POOL_ID || poolId === SELF_HOSTED_POOL_ID) {
    return cfg;
  }
  const pools = cfg.pools.filter((p) => p.id !== poolId);
  const activePoolId = cfg.activePoolId === poolId ? OFFICIAL_POOL_ID : cfg.activePoolId;
  return saveVisitRouteConfig({ version: 1, activePoolId, pools });
}

export async function probeRouteEntry(
  entry: VisitRouteEntry,
  timeoutMs = 1800,
): Promise<VisitRouteProbeResult> {
  const checkedAt = Date.now();
  const healthUrl = deriveHealthUrl(entry.wsUrl, entry.healthUrl);
  let isOfficial = false;
  try {
    isOfficial = isOfficialHostname(new URL(entry.wsUrl).hostname);
  } catch {
    isOfficial = false;
  }
  if (!healthUrl) {
    return {
      entryId: entry.id,
      label: entry.label,
      wsUrl: entry.wsUrl,
      ok: false,
      rttMs: timeoutMs,
      error: 'invalid_url',
      checkedAt,
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      entryId: entry.id,
      label: entry.label,
      wsUrl: entry.wsUrl,
      ok: false,
      rttMs: 0,
      error: 'offline',
      checkedAt,
    };
  }

  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? globalThis.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(healthUrl, {
      method: 'GET',
      cache: 'no-store',
      signal: controller?.signal,
    });
    const elapsed = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start));
    if (resp.ok) {
      let data: Record<string, unknown> | null = null;
      try {
        data = (await resp.json()) as Record<string, unknown>;
      } catch {
        data = null;
      }
      if (
        data &&
        data.ok === true &&
        (data.service === 'kurocat-visit-relay' ||
          typeof data.online === 'number' ||
          typeof data.serverMs === 'number')
      ) {
        return {
          entryId: entry.id,
          label: entry.label,
          wsUrl: entry.wsUrl,
          ok: true,
          rttMs: elapsed,
          online: typeof data.online === 'number' ? data.online : undefined,
          nodeId: typeof data.nodeId === 'string' ? data.nodeId : undefined,
          region: typeof data.region === 'string' ? data.region : undefined,
          authRequired: Boolean(data.authRequired),
          checkedAt,
        };
      }
      if (isOfficial) {
        return {
          entryId: entry.id,
          label: entry.label,
          wsUrl: entry.wsUrl,
          ok: true,
          rttMs: elapsed,
          fallback: true,
          checkedAt,
        };
      }
      return {
        entryId: entry.id,
        label: entry.label,
        wsUrl: entry.wsUrl,
        ok: false,
        rttMs: elapsed,
        error: 'invalid_health_payload',
        checkedAt,
      };
    }
    if (isOfficial && resp.status < 500) {
      return {
        entryId: entry.id,
        label: entry.label,
        wsUrl: entry.wsUrl,
        ok: true,
        rttMs: elapsed,
        fallback: true,
        checkedAt,
      };
    }
    return {
      entryId: entry.id,
      label: entry.label,
      wsUrl: entry.wsUrl,
      ok: false,
      rttMs: elapsed,
      error: `http_${resp.status}`,
      checkedAt,
    };
  } catch (err) {
    const elapsed = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start));
    const aborted = err instanceof Error && err.name === 'AbortError';
    if (aborted) {
      return {
        entryId: entry.id,
        label: entry.label,
        wsUrl: entry.wsUrl,
        ok: false,
        rttMs: timeoutMs,
        error: 'timeout',
        checkedAt,
      };
    }
    if (isOfficial) {
      // Official kurocat.org may omit CORS headers; probe reachability with no-cors under the same deadline.
      try {
        await fetch(healthUrl, {
          method: 'GET',
          mode: 'no-cors',
          cache: 'no-store',
          signal: controller?.signal,
        });
        const elapsed2 = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start));
        return {
          entryId: entry.id,
          label: entry.label,
          wsUrl: entry.wsUrl,
          ok: true,
          rttMs: elapsed2,
          fallback: true,
          error: 'cors_opaque',
          checkedAt,
        };
      } catch (err2) {
        const elapsed2 = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start));
        const aborted2 = err2 instanceof Error && err2.name === 'AbortError';
        return {
          entryId: entry.id,
          label: entry.label,
          wsUrl: entry.wsUrl,
          ok: false,
          rttMs: aborted2 ? timeoutMs : elapsed2,
          error: aborted2 ? 'timeout' : 'unreachable',
          checkedAt,
        };
      }
    }
    return {
      entryId: entry.id,
      label: entry.label,
      wsUrl: entry.wsUrl,
      ok: false,
      rttMs: elapsed,
      error: 'unreachable',
      checkedAt,
    };
  } finally {
    if (timer !== null) globalThis.clearTimeout(timer);
  }
}

export async function probePoolRoutes(
  pool: VisitRoutePool,
  timeoutMs = 1800,
): Promise<VisitRouteProbeResult[]> {
  const enabled = pool.entries.filter((e) => e.enabled && validateVisitWsUrl(e.wsUrl));
  if (enabled.length === 0) return [];
  const results = await Promise.all(enabled.map((entry) => probeRouteEntry(entry, timeoutMs)));
  return results.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    return a.rttMs - b.rttMs;
  });
}

function utf8ToBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUtf8(b64url: string): string {
  const norm = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export const ROUTE_SHARE_PREFIX = 'kurocat-route://v1/';

export function encodeRoutePoolShareCode(
  pool: VisitRoutePool,
  opts?: { includeAccessKey?: boolean },
): string {
  const payload: { n: string; k?: string; e: Array<[string, string]> } = {
    n: pool.name.trim().slice(0, 24) || '自建中继',
    e: pool.entries
      .filter((e) => e.enabled && validateVisitWsUrl(e.wsUrl))
      .map((e) => [e.label.trim().slice(0, 24) || extractHostLabel(e.wsUrl), e.wsUrl]),
  };
  if (opts?.includeAccessKey === true && pool.accessKey && pool.accessKey.trim()) {
    payload.k = pool.accessKey.trim().slice(0, 128);
  }
  return `${ROUTE_SHARE_PREFIX}${utf8ToBase64Url(JSON.stringify(payload))}`;
}

export function decodeRoutePoolShareCode(
  raw: string,
): { ok: true; pool: VisitRoutePool } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: '请输入线路分享码或 JSON 配置' };
  }
  let jsonText = trimmed;
  if (trimmed.startsWith(ROUTE_SHARE_PREFIX)) {
    try {
      jsonText = base64UrlToUtf8(trimmed.slice(ROUTE_SHARE_PREFIX.length));
    } catch {
      return { ok: false, error: '分享码格式损坏，无法解析' };
    }
  } else if (!trimmed.startsWith('{')) {
    return { ok: false, error: '分享码须以 kurocat-route://v1/ 开头或为合法 JSON' };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonText) as Record<string, unknown>;
  } catch {
    return { ok: false, error: '分享码 JSON 格式无效' };
  }

  const name = (typeof parsed.n === 'string' ? parsed.n : typeof parsed.name === 'string' ? parsed.name : '自建中继')
    .trim()
    .slice(0, 24) || '自建中继';
  const accessKey = (typeof parsed.k === 'string' ? parsed.k : typeof parsed.accessKey === 'string' ? parsed.accessKey : '')
    .trim()
    .slice(0, 128);
  const rawList = Array.isArray(parsed.e) ? parsed.e : Array.isArray(parsed.entries) ? parsed.entries : [];
  const entries: VisitRouteEntry[] = [];
  const seenUrls = new Set<string>();

  rawList.forEach((item, idx) => {
    let label = '';
    let url = '';
    if (Array.isArray(item) && item.length >= 2) {
      label = String(item[0] ?? '').trim();
      url = String(item[1] ?? '').trim();
    } else if (typeof item === 'string') {
      url = item.trim();
    } else if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>;
      label = String(o.label ?? '').trim();
      url = String(o.wsUrl ?? o.url ?? '').trim();
    }
    const validUrl = validateVisitWsUrl(url);
    if (!validUrl || seenUrls.has(validUrl)) return;
    seenUrls.add(validUrl);
    entries.push({
      id: `sh-imp-${idx + 1}`,
      label: label.slice(0, 24) || (idx === 0 ? '主线' : `备线 ${idx}`),
      wsUrl: validUrl,
      enabled: true,
    });
  });

  if (entries.length === 0) {
    return { ok: false, error: '未找到合法的 wss:// 或私网 ws:// 线路地址' };
  }

  return {
    ok: true,
    pool: {
      id: SELF_HOSTED_POOL_ID,
      name,
      kind: 'self-hosted',
      builtin: true,
      identityScope: generatePoolIdentityScope(),
      ...(accessKey ? { accessKey } : {}),
      pinnedEntryId: null,
      entries,
    },
  };
}
