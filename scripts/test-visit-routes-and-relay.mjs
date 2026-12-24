// Cross-layer verification for KuroCat self-hosted route pool, identity isolation,
// real `KuroVisitClient` failover, and Rust relay binary persistence & authorization.
// Run AFTER building:
//   1) server/kurocat-visit-relay/target/release/kurocat-visit-relay(.exe)
//   2) node scripts/test-visit-routes-and-relay.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { registerHooks } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

// Allow Node 24 native TS loader to resolve extensionless relative TS imports.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !path.extname(specifier)) {
      const parentDir = context.parentURL ? path.dirname(fileURLToPath(context.parentURL)) : repoRoot;
      const tsCandidate = path.resolve(parentDir, `${specifier}.ts`);
      if (fs.existsSync(tsCandidate)) {
        return {
          shortCircuit: true,
          url: pathToFileURL(tsCandidate).href,
        };
      }
    }
    return nextResolve(specifier, context);
  },
});

// Minimal in-memory localStorage shim for testing real TS storage helpers in Node.
const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
  key: (i) => Array.from(memStore.keys())[i] ?? null,
  get length() { return memStore.size; },
};

const routes = await import('../src/visit/visitRoutes.ts');
const types = await import('../src/visit/visitTypes.ts');
const chatHistory = await import('../src/visit/visitChatHistory.ts');
const { KuroVisitClient } = await import('../src/visit/visitClient.ts');

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on('error', reject);
  });
}

function waitForHealth(port, timeoutMs = 8000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`, { cache: 'no-store' });
        if (res.ok) return resolve(await res.json());
      } catch {
        // retry
      }
      if (Date.now() - start > timeoutMs) {
        return reject(new Error('relay health check timed out'));
      }
      setTimeout(tick, 120);
    };
    tick();
  });
}

// Starts a mock server that can either return invalid HTML on /health OR pretend to be
// healthy on /health while hanging WS `register` (testing real register-timeout failover).
function startHangingMockEdge(healthyProbe = false) {
  const sockets = new Set();
  const server = http.createServer((req, res) => {
    if (healthyProbe) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, service: 'kurocat-visit-relay', online: 1 }));
    } else {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><body>not a relay</body></html>');
    }
  });
  server.on('upgrade', (req, socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    const key = req.headers['sec-websocket-key'];
    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    // Intentionally hang: never respond to `register`.
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        port: addr.port,
        close: () => {
          for (const s of sockets) s.destroy();
          server.close();
        },
      });
    });
  });
}

function waitFor(predicate, timeoutMs = 5000, label = 'condition') {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (predicate()) return resolve();
      if (Date.now() - start > timeoutMs) {
        return reject(new Error(`timed out waiting for ${label}`));
      }
      setTimeout(tick, 30);
    };
    tick();
  });
}

function makeRawWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue = [];
    const waiters = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (waiters.length > 0) {
        const w = waiters.shift();
        clearTimeout(w.timer);
        w.resolve(msg);
      } else {
        queue.push(msg);
      }
    });
    ws.addEventListener('open', () => {
      resolve({
        ws,
        send: (obj) => ws.send(JSON.stringify(obj)),
        recv: (timeoutMs = 4000) => {
          if (queue.length > 0) return Promise.resolve(queue.shift());
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error('ws recv timed out')), timeoutMs);
            waiters.push({ resolve: res, timer });
          });
        },
        close: () => {
          try { ws.close(); } catch { /* ignore */ }
        },
      });
    });
    ws.addEventListener('error', reject);
  });
}

// ── Part 1: URL validation, strict redirect policy, key redaction & share code ──
console.log('[1/5] Verifying URL policy, strict redirect boundary, redaction & share code...');
assert.equal(routes.validateVisitWsUrl('wss://relay.example.com/ws/visit'), 'wss://relay.example.com/ws/visit');
assert.equal(routes.validateVisitWsUrl('wss://kurocat.org/ws/visit'), 'wss://kurocat.org/ws/visit');
assert.equal(routes.validateVisitWsUrl('ws://127.0.0.1:8787/ws/visit'), 'ws://127.0.0.1:8787/ws/visit');
assert.equal(routes.validateVisitWsUrl('ws://192.168.1.25:8787/ws/visit'), 'ws://192.168.1.25:8787/ws/visit');
assert.equal(routes.validateVisitWsUrl('ws://100.88.12.34:8787/ws/visit'), 'ws://100.88.12.34:8787/ws/visit');
assert.equal(routes.validateVisitWsUrl('ws://public.example.com/ws/visit'), null);
assert.equal(routes.validateVisitWsUrl('ws://user:pass@127.0.0.1:8787/ws/visit'), null);

const testPool = {
  id: 'self-hosted',
  name: '我的猫窝',
  kind: 'self-hosted',
  builtin: true,
  identityScope: 'sh_11223344',
  accessKey: 'demo-key-42',
  allowedRedirectHosts: ['explicit-edge.example.org'],
  entries: [
    { id: 'e1', label: '主线', wsUrl: 'wss://relay.example.com/ws/visit', enabled: true },
    { id: 'e2', label: '香港备线', wsUrl: 'wss://edge-hk.example.com/ws/visit', enabled: true },
  ],
};

// Registered endpoint & explicit allowlist allowed; unregistered same-root subdomain & downgrade REJECTED!
assert.equal(
  routes.validateVisitRedirectUrl('wss://edge-hk.example.com/ws/visit', testPool, 'wss://relay.example.com/ws/visit'),
  'wss://edge-hk.example.com/ws/visit',
);
assert.equal(
  routes.validateVisitRedirectUrl('wss://explicit-edge.example.org/ws/visit', testPool, 'wss://relay.example.com/ws/visit'),
  'wss://explicit-edge.example.org/ws/visit',
);
assert.equal(
  routes.validateVisitRedirectUrl('wss://unlisted.example.com/ws/visit', testPool, 'wss://relay.example.com/ws/visit'),
  null,
);
assert.equal(
  routes.validateVisitRedirectUrl('ws://127.0.0.1:8787/ws/visit', testPool, 'wss://relay.example.com/ws/visit'),
  null,
);

// Official pool redirect lock
const officialPool = {
  id: 'official',
  name: '官方',
  kind: 'official',
  builtin: true,
  identityScope: 'official',
  entries: [{ id: 'official-main', label: '官方主线', wsUrl: 'wss://kurocat.org/ws/visit', enabled: true }],
};
assert.equal(routes.validateVisitRedirectUrl('wss://edge.kurocat.org/ws/visit', officialPool), 'wss://edge.kurocat.org/ws/visit');
assert.equal(routes.validateVisitRedirectUrl('wss://evil.other.org/ws/visit', officialPool), null);

// Redaction strips accessKey while keeping hasAccessKey=true
const redactedCfg = routes.redactVisitRouteConfig({ version: 1, activePoolId: 'self-hosted', pools: [testPool, officialPool] });
assert.equal('accessKey' in redactedCfg.pools[0], false);
assert.equal(redactedCfg.pools[0].hasAccessKey, true);

// Share code omits accessKey by default; only includes when explicitly opted in; always rotates identityScope
const shareNoKey = routes.encodeRoutePoolShareCode(testPool);
const decNoKey = routes.decodeRoutePoolShareCode(shareNoKey);
assert.equal(decNoKey.ok, true);
assert.equal(decNoKey.pool.accessKey, undefined);
assert.notEqual(decNoKey.pool.identityScope, testPool.identityScope);

const shareWithKey = routes.encodeRoutePoolShareCode(testPool, { includeAccessKey: true });
const decWithKey = routes.decodeRoutePoolShareCode(shareWithKey);
assert.equal(decWithKey.ok, true);
assert.equal(decWithKey.pool.accessKey, 'demo-key-42');
assert.notEqual(decWithKey.pool.identityScope, decNoKey.pool.identityScope);
console.log('  OK: strict redirect, redaction, and safe share code passed.');

// ── Part 2: Cross-pool isolation (UID, Token, Friends, Recent, Chat History) ──
console.log('[2/5] Verifying per-pool identity, friends, and chat history isolation...');
const scopeOff = 'official';
const scopeA = 'sh_aaaaaaaa';
const scopeB = 'sh_bbbbbbbb';

const uidOff = types.getOrCreateVisitUid(scopeOff);
const uidA = types.getOrCreateVisitUid(scopeA);
const uidB = types.getOrCreateVisitUid(scopeB);
assert.notEqual(uidOff, uidA);
assert.notEqual(uidA, uidB);

const tokOff = types.getOrCreateVisitToken(scopeOff);
const tokA = types.getOrCreateVisitToken(scopeA);
const tokB = types.getOrCreateVisitToken(scopeB);
assert.notEqual(tokOff, tokA);
assert.notEqual(tokA, tokB);

types.upsertSavedFriend('KC-2A3B4C5', '官方好友', 'OffCat', 'black', scopeOff);
types.upsertSavedFriend('KC-3B4C5D6', '自建A好友', 'CatA', 'white', scopeA);
types.rememberRecentFriend('KC-2A3B4C5', 'OffCat', scopeOff);
assert.equal(types.getSavedFriends(scopeOff).length, 1);
assert.equal(types.getSavedFriends(scopeA).length, 1);
assert.equal(types.getSavedFriends(scopeA)[0].uid, 'KC-3B4C5D6');
assert.equal(types.getSavedFriends(scopeB).length, 0);
assert.equal(types.getRecentFriends(scopeA).length, 0);

// Validate Tauri normalize_peer_uid length constraint (<= 32 chars) even for 20-char vanity UIDs
const vanityKey = chatHistory.encodeScopedPeerKey('abcdefghijklmnopqrst', scopeA);
assert.ok(vanityKey.length <= 32, `scoped key too long: ${vanityKey} (${vanityKey.length})`);
assert.match(vanityKey, /^[A-Za-z0-9_-]+$/);

await chatHistory.appendVisitChatRecord('KC-2A3B4C5', {
  id: 'm1', dir: 'self', kind: 'bubble', text: 'official msg', ts: Date.now(), senderNick: 'Me',
}, scopeOff);
await chatHistory.appendVisitChatRecord('KC-2A3B4C5', {
  id: 'm2', dir: 'peer', kind: 'bubble', text: 'poolA msg', ts: Date.now(), senderNick: 'Peer',
}, scopeA);

const histOff = await chatHistory.listVisitChatHistory('KC-2A3B4C5', scopeOff);
const histA = await chatHistory.listVisitChatHistory('KC-2A3B4C5', scopeA);
const histB = await chatHistory.listVisitChatHistory('KC-2A3B4C5', scopeB);
assert.deepEqual(histOff.records.map((r) => r.text), ['official msg']);
assert.deepEqual(histA.records.map((r) => r.text), ['poolA msg']);
assert.equal(histB.records.length, 0);
assert.deepEqual(Object.keys(histOff.peerCounts), ['KC-2A3B4C5']);
assert.deepEqual(Object.keys(histA.peerCounts), ['KC-2A3B4C5']);
console.log('  OK: cross-pool identity, friends, and chat history isolation passed.');

// ── Part 3: Hanging mock edge + real Rust relay + real KuroVisitClient failover ──
const binName = process.platform === 'win32' ? 'kurocat-visit-relay.exe' : 'kurocat-visit-relay';
const binPath = path.join(repoRoot, 'server/kurocat-visit-relay/target/release', binName);
assert.ok(fs.existsSync(binPath), `Missing relay binary at ${binPath}`);

const snapPath = path.join(os.tmpdir(), `kurocat_smoke_${Date.now()}.json`);
const bakPath = `${snapPath}.bak`;
const accessKey = 'smoke-secret-2026';

function spawnRelay(port) {
  return spawn(binPath, [], {
    env: {
      ...process.env,
      BIND_ADDR: `127.0.0.1:${port}`,
      WS_PATH: '/ws/visit',
      RELAY_ACCESS_KEY: accessKey,
      PERSIST_PATH: snapPath,
      PERSIST_FLUSH_SECS: '1',
      RUST_LOG: 'warn',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function startSlowHealthProxy(delayMs = 120) {
  const server = http.createServer((_req, res) => {
    setTimeout(() => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, service: 'kurocat-visit-relay', online: 0 }));
    }, delayMs);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}/health`,
        close: () => server.close(),
      });
    });
  });
}

const mockEdge = await startHangingMockEdge(false);
const mockHangAfterProbe = await startHangingMockEdge(true);
const slowRustHealth = await startSlowHealthProxy(120);
let port = await findFreePort();
let proc = spawnRelay(port);
let client = null;
try {
  console.log(`[3/5] Probing hanging mock HTML edge & live Rust relay (127.0.0.1:${port})...`);
  const badProbe = await routes.probeRouteEntry(
    { id: 'mock-bad', label: '假健康页', wsUrl: `ws://127.0.0.1:${mockEdge.port}/ws/visit`, enabled: true },
    1000,
  );
  assert.equal(badProbe.ok, false);
  assert.equal(badProbe.error, 'invalid_health_payload');

  const health = await waitForHealth(port);
  assert.equal(health.ok, true);
  assert.equal(health.service, 'kurocat-visit-relay');
  assert.equal(health.authRequired, true);

  const metricsResp = await fetch(`http://127.0.0.1:${port}/metrics`);
  const metricsText = await metricsResp.text();
  assert.ok(metricsText.includes('kurocat_relay_active_sockets'));

  console.log('[4/5] Testing real KuroVisitClient register-timeout failover & pool identity switch...');
  let status = 'offline';
  let routeInfo = null;
  const failoverPool = {
    id: 'pool-failover',
    name: '容灾测试池',
    kind: 'self-hosted',
    identityScope: scopeA,
    accessKey,
    entries: [
      { id: 'hang-primary', label: '挂起主线', wsUrl: `ws://127.0.0.1:${mockHangAfterProbe.port}/ws/visit`, enabled: true },
      { id: 'rust-backup', label: 'Rust 备线', wsUrl: `ws://127.0.0.1:${port}/ws/visit`, healthUrl: slowRustHealth.url, enabled: true },
    ],
  };

  client = new KuroVisitClient({
    routePool: failoverPool,
    timeouts: { probeMs: 500, handshakeMs: 600, registerMs: 350, pongMs: 800, failoverDelayMs: 80, cooldownMs: 10_000 },
    uid: 'KC-2A3B4C5',
    token: '11111111111111111111111111111111',
    nick: 'ClientA',
    breed: 'black',
    doorPolicy: 'all',
    callbacks: {
      onStatusChange: (s) => { status = s; },
      onRouteChange: (info) => { routeInfo = info; },
    },
  });
  client.connect();
  await waitFor(() => status === 'online' && routeInfo?.entryId === 'rust-backup', 6000, 'failover to rust-backup');
  assert.equal(routeInfo.entryId, 'rust-backup');
  assert.ok(routeInfo.failoverCount >= 1, `expected failoverCount >= 1, got ${routeInfo.failoverCount}`);

  // Switch to poolB with distinct identity -> verify peer sees poolB UID online and poolA UID offline
  const poolB = {
    id: 'pool-b',
    name: '独立池B',
    kind: 'self-hosted',
    identityScope: scopeB,
    accessKey,
    entries: [
      { id: 'rust-b', label: 'Rust B', wsUrl: `ws://127.0.0.1:${port}/ws/visit`, enabled: true },
    ],
  };
  client.setRoutePool(poolB, {
    reconnectNow: true,
    identity: {
      uid: 'KC-4C5D6E7',
      token: '44444444444444444444444444444444',
      friendUids: [],
    },
  });
  await waitFor(() => status === 'online' && client.getIdentityScope() === scopeB, 5000, 'poolB reconnect');

  const observer = await makeRawWs(`ws://127.0.0.1:${port}/ws/visit?key=${accessKey}`);
  observer.send({ t: 'register', uid: 'KC-6D7E8F9', token: '22222222222222222222222222222222', nick: 'Bob', breed: 'orange-tabby', doorPolicy: 'all' });
  assert.equal((await observer.recv()).t, 'registered');
  observer.send({ t: 'check_friends', uids: ['KC-2A3B4C5', 'KC-4C5D6E7'] });
  const fsRes = await observer.recv();
  assert.equal(fsRes.friends['KC-2A3B4C5'].online, false);
  assert.equal(fsRes.friends['KC-4C5D6E7'].online, true);

  // Forged uid_friend_reply blocked
  observer.send({ t: 'uid_friend_reply', reqId: 'fr-bad', fromUid: 'KC-4C5D6E7', accept: true });
  assert.equal((await observer.recv()).t, 'uid_friend_req_removed');
  assert.equal((await observer.recv()).code, 'FRIEND_REQ_NOT_FOUND');

  // Offline friend request to Carol (KC-3C4D5E6)
  observer.send({ t: 'uid_friend_req', targetUid: 'KC-3C4D5E6', note: 'smoke-test' });
  const reqSent = await observer.recv();
  assert.equal(reqSent.t, 'uid_friend_sent');
  assert.equal(reqSent.targetOnline, false);

  observer.close();
  client.dispose();
  client = null;

  // ── Part 5: Restart Rust relay & verify persisted offline friend request ──
  console.log('[5/5] Restarting Rust relay to verify persisted offline friend request...');
  await new Promise((r) => setTimeout(r, 1500));
  proc.kill();
  await new Promise((r) => proc.once('exit', r));

  port = await findFreePort();
  proc = spawnRelay(port);
  await waitForHealth(port);

  const carol = await makeRawWs(`ws://127.0.0.1:${port}/ws/visit?key=${accessKey}`);
  carol.send({ t: 'register', uid: 'KC-3C4D5E6', token: '33333333333333333333333333333333', nick: 'Carol', breed: 'white', doorPolicy: 'all' });
  assert.equal((await carol.recv()).t, 'registered');
  const pending = await carol.recv();
  assert.equal(pending.t, 'uid_friend_pending');
  assert.equal(pending.requests[0].fromUid, 'KC-6D7E8F9');
  assert.equal(pending.requests[0].note, 'smoke-test');
  carol.close();

  console.log('ALL CHECKS PASSED: policy + isolation + real KuroVisitClient failover + live Rust relay + persistence.');
} finally {
  if (client) client.dispose();
  mockEdge.close();
  mockHangAfterProbe.close();
  slowRustHealth.close();
  try { proc.kill(); } catch { /* ignore */ }
  try { fs.unlinkSync(snapPath); } catch { /* ignore */ }
  try { fs.unlinkSync(bakPath); } catch { /* ignore */ }
}
