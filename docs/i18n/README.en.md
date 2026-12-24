<div align="center">
  <img src="../kurocat-icon.png" alt="KuroCat-2K" width="64" height="64" />
  <h1>KuroCat-2K (Unofficial Fork of qianyiai/KuroCat) — Open-Source Desktop Typing Cat &amp; Self-Hosted Visit Relay</h1>
  <p>
    <strong>Unofficial community fork based on MIT-licensed <a href="https://github.com/qianyiai/KuroCat">qianyiai/KuroCat</a> (v5.2.7) · Hardened self-hosted relay &amp; per-pool identity isolation</strong><br />
    <sub>Rust + Tauri v2 + Tokio/Axum · Independently maintained · Windows / macOS / Linux / Android</sub>
  </p>

  <p>
    <a href="../../README.md">简体中文</a> &nbsp;·&nbsp;
    <strong>English</strong>
  </p>

  <p>
    <a href="https://github.com/YuanXia119/KuroCat-2K/stargazers"><img src="https://img.shields.io/github/stars/YuanXia119/KuroCat-2K?style=flat-square&amp;color=eab308" alt="GitHub Stars" height="19" /></a>
    <a href="https://github.com/YuanXia119/KuroCat-2K/releases/latest"><img src="https://img.shields.io/github/v/release/YuanXia119/KuroCat-2K?style=flat-square&amp;color=38bdf8" alt="Latest Release" height="19" /></a>
    <a href="https://github.com/YuanXia119/KuroCat-2K/blob/main/LICENSE"><img src="https://img.shields.io/github/license/YuanXia119/KuroCat-2K?style=flat-square&amp;color=22c55e" alt="MIT License" height="19" /></a>
    <a href="https://github.com/qianyiai/KuroCat"><img src="https://img.shields.io/badge/Based%20on-qianyiai%2FKuroCat-6366f1?style=flat-square" alt="Based on qianyiai/KuroCat" height="19" /></a>
    <img src="https://img.shields.io/badge/OS-Win%C2%B7Mac%C2%B7Linux%C2%B7Android-818cf8?style=flat-square" alt="Cross Platform" height="19" />
  </p>
</div>

> **📢 Attribution &amp; Disclaimer**  
> **KuroCat-2K** is an **unofficial community fork / derivative** based on the MIT-licensed open-source project [**qianyiai/KuroCat**](https://github.com/qianyiai/KuroCat) (`v5.2.7`), independently maintained by [@YuanXia119](https://github.com/YuanXia119). It is **not** affiliated with or endorsed by the upstream author or `kurocat.org`.  
> - Update checks in this repository point exclusively to [`YuanXia119/KuroCat-2K`](https://github.com/YuanXia119/KuroCat-2K/releases). Upstream promotional banners, donation QR codes, and personal social links have been removed.  
> - For the original upstream app and official services, visit [**github.com/qianyiai/KuroCat**](https://github.com/qianyiai/KuroCat).

---

## 🚀 What's New in KuroCat-2K

- **Standalone Rust Self-Hosted Relay (`server/kurocat-visit-relay/`)**: Built with Tokio + Axum + DashMap (no C / OpenSSL / SQLite dependencies). Supports a single core instance behind multiple edge TLS proxies, atomic room creation locks, global `Semaphore` connection permits covering unregistered sockets, handshake/write timeouts, `spawn_blocking` atomic snapshots with `.bak` recovery, and Docker Compose / Caddy / Nginx (`proxy_ssl_verify on`) / systemd templates.
- **Per-Pool Identity &amp; Security Isolation**: Separate `identityScope` for official vs. each self-hosted route pool — isolating UID, token, friend list, recent friends, and local chat history.
- **Hardened Secrets &amp; Redirect Boundaries**: Public snapshots expose `hasAccessKey` only (never plaintext); share codes exclude access keys by default; redirects are restricted to registered exact entries (or explicit `allowedRedirectHosts`) and `wss://` → `ws://` downgrade is blocked.
- **Friend Authorization &amp; Blind-Box Guard**: One-time consumption of validated pending friend requests with TTL; server-authoritative preset phrase rewriting during anonymous blind-box visits.
- **Real Client Failover &amp; Cooldown**: Distinct timeouts for `/health` JSON schema probes, WebSocket handshake, registration, and pong, with node cooldown switching.

---

## 🎨 Inherited Upstream Features

Preview media below is inherited from the MIT-licensed upstream repository `qianyiai/KuroCat`:

<p align="center">
  <img src="../hero-demo-en.webp" alt="KuroCat inherited desktop pet preview (from MIT upstream qianyiai/KuroCat)" width="100%" />
</p>

- **3D &amp; 2D Desktop Pet Engines** with 65% / 98 / 108 / MacBook keyboards, trackpad, and gamepad sync.
- **System-Level Password Privacy Guard** that suppresses keystrokes before UI/OBS rendering.
- **Native OBS Alpha Overlay** (`127.0.0.1:27421/obs`) and OBS-only mode.
- **Built-in Local MCP Server** (`127.0.0.1:27420/mcp` and `--mcp` stdio) &amp; AI Agent hooks.

---

## 📥 Downloads &amp; Self-Hosted Relay Quick Start

- **Desktop Releases**: Download strictly from [**GitHub Releases**](https://github.com/YuanXia119/KuroCat-2K/releases) and verify SHA-256 digests.
- **Self-Hosted Relay (Docker Compose)**:
  ```bash
  cd server/kurocat-visit-relay
  cp .env.example .env
  docker compose up -d --build
  curl -fsS http://127.0.0.1:8787/health
  ```
  See [server/kurocat-visit-relay/README.md](../../server/kurocat-visit-relay/README.md) for TLS proxy and multi-entry setup.

---

## 🛠️ Build from Source &amp; Tests

```bash
git clone https://github.com/YuanXia119/KuroCat-2K.git
cd KuroCat-2K
npm install
npm run tauri:dev
npm run tauri:build   # Windows: MSVC toolchain recommended
```

Verification:
```bash
cargo test --manifest-path server/kurocat-visit-relay/Cargo.toml
cargo build --release --manifest-path server/kurocat-visit-relay/Cargo.toml --locked
node scripts/test-visit-routes-and-relay.mjs
node scripts/test-core-architecture.mjs
```

---

## 📄 License &amp; Credits

Released under the [MIT License](../../LICENSE), retaining all original copyright notices.

- **Upstream Project**: [qianyiai/KuroCat](https://github.com/qianyiai/KuroCat) and its MIT contributors.
- **Assets**: BigFish character assets originate from MIT-licensed [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) (derived from [QCYTSN/dsh-dafeiyu](https://github.com/QCYTSN/dsh-dafeiyu)); see `src/assets/dafeiyu/LICENSE-MIT.txt`.
- **Windows Code Signing**: Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/). See [CODE_SIGNING_POLICY.md](../../CODE_SIGNING_POLICY.md).
- **Issues**: [GitHub Issues](https://github.com/YuanXia119/KuroCat-2K/issues)
