# KuroCat 自建联机中继（kurocat-visit-relay）

基于 Rust + Tokio + Axum + DashMap 构建的高并发、低内存自建中继服务，无 C / OpenSSL / SQLite 依赖，支持与 KuroCat 桌面端（Windows / macOS / Linux / 麒麟）对接核心联机协议（具体吞吐与内存占用请以你的部署压测为准）。

## 架构示意

```text
KuroCat 客户端（服务池隔离身份 + 并发探测择优 + 超时冷却自动切线）
   ├── 主线 wss://relay.example.com/ws/visit
   ├── 备线 wss://edge-hk.example.com/ws/visit  ──┐ (Nginx/Caddy TLS 校验证书 + X-Forwarded-For)
   └── 备线 wss://edge-cn.example.com/ws/visit  ──┼──▶ 核心单实例 kurocat-visit-relay (127.0.0.1:8787)
                                                  │      • 全内存房间/匹配/转发（原子双人建房锁序）
                                                  │      • 后台 spawn_blocking 代数原子快照 + .bak 恢复
                                                  │      • /health 探测 & /metrics Prometheus 指标
```

**优势**：所有多入口线路共享同一个核心中继状态，因此走不同入口的好友依然能**实时互查在线状态、敲门串门、盲盒匹配**；同时预留了 `/admin/redirect` 动态排水调度能力。注意：多入口容灾可应对单条网络线路故障，不能替代核心源站宕机高可用。

## 快速启动（Docker Compose）

```bash
cd server/kurocat-visit-relay
cp .env.example .env
# 按需编辑 .env（例如设置 RELAY_ACCESS_KEY、ADMIN_TOKEN、TRUSTED_PROXIES）
docker compose up -d --build
curl http://127.0.0.1:8787/health
```

Docker Compose 默认使用命名卷 `kurocat-relay-data:/data` 避免宿主机目录 UID `10001` 权限错误；若改为绑定挂载 `./data:/data`，请先执行 `mkdir -p ./data && chown -R 10001:10001 ./data`。

## 本地 / 裸机编译（Rust）

```bash
cd server/kurocat-visit-relay
cargo build --release --locked
./target/release/kurocat-visit-relay
```

生产环境推荐使用 [`deploy/kurocat-visit-relay.service`](./deploy/kurocat-visit-relay.service) 配合 `systemd` 托管（已包含 `LimitNOFILE=65536` 与最小权限隔离）。

## TLS 与多入口加速反代

- **源站 Nginx**：[`deploy/nginx-origin.conf`](./deploy/nginx-origin.conf)
- **边缘加速中转 Nginx**（国内 / 香港 / 东京多入口，已启用 `proxy_ssl_verify on` 校验证书）：[`deploy/nginx-edge-relay.conf`](./deploy/nginx-edge-relay.conf)
  - 接入边缘节点后，请把边缘 VPS 公网 IP 加入源站 `.env` 的 `TRUSTED_PROXIES` 白名单，以便从右向左准确还原真实客户端 IP，避免共用单 IP 并发限流。
- **Caddy 自动 HTTPS**（同时含源站与边缘示例）：[`deploy/Caddyfile`](./deploy/Caddyfile)

## 常用环境变量说明

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `BIND_ADDR` | `0.0.0.0:8787` | 监听地址与端口 |
| `WS_PATH` | `/ws/visit` | WebSocket 入口路径 |
| `NODE_ID` / `PUBLIC_REGION` | `relay-main` / `self-hosted` | 返回在 `/health` 的节点标识 |
| `RELAY_ACCESS_KEY` | 空（开放） | 可选访问密钥，支持 `?key=`、`X-KuroCat-Key` 或 `register.accessKey` |
| `TRUST_PROXY_HEADERS` / `TRUSTED_PROXIES` | `true` / `127.0.0.1/8,::1/128` | 仅信任白名单代理传入的 `X-Forwarded-For`（Compose 默认另含 `172.16.0.0/12`） |
| `MAX_CONNECTIONS` / `MAX_CONN_PER_IP` | `20000` / `30` | 全局（含未注册连接 `Semaphore` 许可）与单 IP 并发连接上限 |
| `REGISTER_TIMEOUT_SECS` / `WS_WRITE_TIMEOUT_SECS` | `10` / `10` | 未注册连接握手期限与单帧发送超时 |
| `RATE_LIMIT_PER_SEC` / `RATE_LIMIT_BURST` | `120` / `180` | 每连接消息令牌桶速率/突发 |
| `SKIN_COOLDOWN_MS` | `500` | `v_skin` 换肤冷却时间（毫秒） |
| `BLIND_BOX_FREE_CHAT` | `false` | 盲盒陌生人阶段是否直接解锁自由聊天（`false` 时强制重写官方预设短语并拦截旁路文本） |
| `PERSIST_PATH` | 空（纯内存） | 配置后启用后台 `spawn_blocking` 代数原子快照持久化与 `.bak` 滚动备份（启动校验目录可写，主文件损坏且无有效备份时拒绝带空状态启动） |
| `MODERATION_WORDS_FILE` | 空（关闭） | 可选敏感词词表路径（每行一词） |
| `REDIRECT_URL` / `REDIRECT_AT_ONLINE` | 空（关闭） | 动态重定向目标与在线数阈值 |
| `ADMIN_TOKEN` | 空（禁用） | 启用 `POST /admin/redirect` 与 `POST /admin/vanity-uid` |

## 在 KuroCat 桌面端配置与分享线路

1. 打开右键菜单 →「联机」标签页 → 点击顶部的「🌐 联机线路」折叠条。
2. 选择 **「🏠 自建中继」** → 点击 **「✏️ 编辑」**，填入服务池名称、可选 `Access Key`，以及一条或多条入口地址（如 `wss://relay.example.com/ws/visit`、`wss://edge-hk.example.com/ws/visit`）。
3. **身份隔离与安全边界**：不同服务池（官方 / 各独立自建服）自动隔离本地 UID、Token、好友列表与本机聊天记录；重定向仅放行当前池已登记的精确入口（或显式 `allowedRedirectHosts`），禁止 `wss://` 降级。
4. 点击 **「📋 分享」** 可生成 `kurocat-route://v1/...` 一键分享码，**默认不包含 `Access Key`**；如需随分享码携带密钥，请先显式开启「🔑 含密钥」开关再复制（复制后自动复位关闭）。

## 构建期预置自建线路（可选）

编译桌面端前端时支持通过环境变量预置自建线路池：

```bash
VITE_VISIT_SELF_HOSTED_NAME="我的猫窝中继" \
VITE_VISIT_SELF_HOSTED_URLS="主线|wss://relay.example.com/ws/visit,香港备线|wss://edge-hk.example.com/ws/visit" \
VITE_VISIT_SELF_HOSTED_KEY="your-optional-key" \
npm run build
```

## 健康检查与指标

- `GET /health`：返回 `{ ok, service, nodeId, region, version, online, rooms, waiting, serverMs, authRequired }`
- `GET /metrics`：Prometheus 文本指标（建议在 Nginx/Caddy 中仅对本机或内网开放）
