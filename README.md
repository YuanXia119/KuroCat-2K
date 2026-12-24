<div align="center">
  <img src="docs/kurocat-icon.png" alt="KuroCat-2K" width="64" height="64" />
  <h1>KuroCat-2K（基于 qianyiai/KuroCat 非官方二次开发版）— 开源桌面打字小黑猫 &amp; 自建联机中继</h1>
  <p>
    <strong>非官方社区二次开发版 · 基于 MIT 开源项目 <a href="https://github.com/qianyiai/KuroCat">qianyiai/KuroCat</a>（v5.2.7）增强自建多入口联机中继与安全隔离</strong><br />
    <sub>Rust + Tauri v2 + Tokio/Axum · 独立维护 · 支持 Windows / macOS / Linux / 麒麟 / Android</sub>
  </p>

  <p>
    <strong>简体中文</strong> &nbsp;·&nbsp;
    <a href="./docs/i18n/README.en.md">English</a>
  </p>

  <p>
    <a href="https://github.com/YuanXia119/KuroCat-2K/stargazers"><img src="https://img.shields.io/github/stars/YuanXia119/KuroCat-2K?style=flat-square&amp;color=eab308" alt="GitHub Stars" height="19" /></a>
    <a href="https://github.com/YuanXia119/KuroCat-2K/releases/latest"><img src="https://img.shields.io/github/v/release/YuanXia119/KuroCat-2K?style=flat-square&amp;color=38bdf8" alt="Latest Release" height="19" /></a>
    <a href="https://github.com/YuanXia119/KuroCat-2K/blob/main/LICENSE"><img src="https://img.shields.io/github/license/YuanXia119/KuroCat-2K?style=flat-square&amp;color=22c55e" alt="MIT License" height="19" /></a>
    <a href="https://github.com/qianyiai/KuroCat"><img src="https://img.shields.io/badge/Based%20on-qianyiai%2FKuroCat-6366f1?style=flat-square" alt="Based on qianyiai/KuroCat" height="19" /></a>
    <img src="https://img.shields.io/badge/OS-Win%C2%B7Mac%C2%B7Linux%C2%B7Android-818cf8?style=flat-square" alt="Cross Platform" height="19" />
  </p>
</div>

> **📢 开源溯源与免责声明**  
> 本项目 **KuroCat-2K** 是基于 MIT 开源项目 [**qianyiai/KuroCat**](https://github.com/qianyiai/KuroCat)（`v5.2.7`）进行的**非官方二次开发版本**，由社区（[@YuanXia119](https://github.com/YuanXia119)）独立维护，与原项目官网及原作者**无任何官方隶属关系**。  
> - 本仓库的更新检查仅指向 [`YuanXia119/KuroCat-2K`](https://github.com/YuanXia119/KuroCat-2K/releases)，已移除原项目的商业推广、打赏与个人社交信息。  
> - 如需获取原版官方客户端或使用官方服务，请前往原项目仓库 [**github.com/qianyiai/KuroCat**](https://github.com/qianyiai/KuroCat)。

---

## 🚀 本二次开发版本（KuroCat-2K）核心增强

在保留原项目完整桌面宠体验的基础上，**KuroCat-2K** 重点新增并加固了**自建多入口联机中继**与**客户端安全隔离**：

### 1. 独立 Rust 自建联机中继（`server/kurocat-visit-relay/`）
- 基于 **Rust + Tokio + Axum + DashMap** 构建，无 C / OpenSSL / SQLite 运行依赖，适合低内存长连接部署。
- **单核心多入口架构**：多条边缘加速入口共享同一套核心房间与在线状态，好友跨入口仍可实时互查在线、敲门串门与盲盒匹配；预留 `/admin/redirect` 动态排水调度与 `/admin/vanity-uid` 接口。
- **并发一致性与资源管控**：双人建房按 `session_id` 升序加锁实现原子状态转换；全局 `Semaphore` + RAII 连接许可覆盖未注册连接；补齐注册握手期限与写帧超时清理。
- **后台持久化与恢复**：使用 `spawn_blocking` 与代数计数原子写入快照，保留 `.bak` 滚动备份；启动时校验目录可写，主文件损坏时自动尝试备份恢复并保留 `.corrupt.<ts>`。
- **开箱即用部署模板**：内置 `Dockerfile`（`--locked` + 非 root UID `10001`）、`docker-compose.yml`（命名卷 + 只读根文件系统 + `/health` 健康检查）、`Caddyfile`、`nginx-origin.conf`、`nginx-edge-relay.conf`（已开启 `proxy_ssl_verify on`）与 `systemd` unit。

### 2. 客户端线路调度与安全隔离加固
- **服务池身份严格隔离**：官方服务池与每个自建服务池使用独立 `identityScope`，严格隔离本地 UID、Token、好友列表、最近访问记录与本机聊天记录，切池不串号。
- **Access Key 泄露防护**：公共状态快照剥离明文 `accessKey`（仅暴露 `hasAccessKey`）；生成 `kurocat-route://v1/...` 分享码时默认**不包含密钥**，需用户显式开启且复制后自动复位。
- **严格重定向与降级防护**：自建池仅允许已登记精确入口或显式 `allowedRedirectHosts`，全局禁止 `wss://` 降级到 `ws://`。
- **好友授权与匿名保护**：好友申请回复严格校验待处理申请编号、申请人与有效期并一次性消费；盲盒陌生人阶段由服务端权威重写预设短语并拦截旁路自由文本。
- **真实容灾选线与冷却**：独立控制 HTTP 探测（校验 JSON schema）、WebSocket 握手、注册确认与 Pong 超时，支持故障节点冷却期快速切线。

---

## 🎨 继承自原项目（qianyiai/KuroCat）的核心能力

以下演示图继承自原 MIT 开源项目 `qianyiai/KuroCat`：

<p align="center">
  <img src="docs/hero-demo.webp" alt="KuroCat 继承功能演示（素材源自 MIT 原项目 qianyiai/KuroCat）" width="100%" />
</p>

- **3D 手办 / 2D 经典双引擎**：多款猫咪与大肥鱼（鲸鱼娘）角色，支持 3D 项圈、小鱼猫牌、电竞耳机、65% / 98 / 108 / MacBook 全配列与手柄同步。
- **系统级密码框自动防偷窥**：底层检测密码输入状态，直接拦截按键不外传并触发闭眼捂眼动画。
- **OBS 透明直播源**：内置本机 `127.0.0.1:27421/obs` Alpha 透明源，支持免抠像叠放与仅 OBS 显示模式。
- **桌面互动与联机玩法**：支持帆船钓鱼、双猫桌宠串门、4K 钢琴合弹、咖啡厅等玩法。
- **原生 MCP & AI Agent Hooks**：内置本机 Streamable HTTP（`127.0.0.1:27420/mcp`）与 `--mcp` Stdio 双模式。

---

## 📥 下载与自建中继快速启动

### 客户端下载
请仅从本仓库 [**GitHub Releases**](https://github.com/YuanXia119/KuroCat-2K/releases)（或 Actions 构建产物）下载并校验 SHA-256。

> Windows 若使用未签名构建首次启动出现 SmartScreen 提示属正常现象，正式发版将通过 GitHub Actions + SignPath 签名（见 [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md)）。

### 自建联机中继（Docker Compose）
```bash
cd server/kurocat-visit-relay
cp .env.example .env
# 按需编辑 NODE_ID、PUBLIC_REGION、RELAY_ACCESS_KEY、TRUSTED_PROXIES 等
docker compose up -d --build
curl -fsS http://127.0.0.1:8787/health
```
完整反代与多入口配置说明见 [server/kurocat-visit-relay/README.md](server/kurocat-visit-relay/README.md)。

在客户端中使用：右键菜单 →「联机」→ 展开「🌐 联机线路」→ 选择「🏠 自建中继」→ 填入 `wss://<你的域名>/ws/visit` 及可选 `Access Key`。

---

## 🛠️ 本地源码构建与测试

前置环境：Windows 10/11 或 macOS 11+ / Linux、Node.js 18+、Rust（`cargo`）。

```bash
git clone https://github.com/YuanXia119/KuroCat-2K.git
cd KuroCat-2K
npm install
npm run tauri:dev      # 本地热更新调试
npm run tauri:build    # 编译 Release 安装包（Windows 推荐使用 MSVC 工具链）
```

运行自建中继与跨层容灾测试：
```bash
cargo test --manifest-path server/kurocat-visit-relay/Cargo.toml
cargo build --release --manifest-path server/kurocat-visit-relay/Cargo.toml --locked
node scripts/test-visit-routes-and-relay.mjs
node scripts/test-core-architecture.mjs
```

---

## 📄 开源协议与致谢

本项目基于 [MIT License](LICENSE) 开源，保留原作者及贡献者的全部版权声明。

- **原项目致谢**：感谢 [**qianyiai/KuroCat**](https://github.com/qianyiai/KuroCat) 及所有上游社区贡献者提供的优秀 MIT 开源基础。
- **素材溯源**：大肥鱼（鲸鱼娘）运行时素材继承自原项目引用的 MIT 开源项目 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（衍生自 [QCYTSN/dsh-dafeiyu](https://github.com/QCYTSN/dsh-dafeiyu)），详见 `src/assets/dafeiyu/LICENSE-MIT.txt`。
- **Windows 代码签名**：Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/). See [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).
- **问题反馈**：[GitHub Issues](https://github.com/YuanXia119/KuroCat-2K/issues)
