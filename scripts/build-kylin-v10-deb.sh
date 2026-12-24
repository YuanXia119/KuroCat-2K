#!/usr/bin/env bash
# Package and verify the UOS 20 / KylinOS V10 SP1 / Debian 10+ (glibc <= 2.28 + libwebkit2gtk-4.0)
# .deb installer and portable .tar.gz green archive.
# Usage: scripts/build-kylin-v10-deb.sh [release_tag] [arch]
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

PKG_VER="$(node -p "require('./package.json').version" 2>/dev/null || grep -m1 '^version' src-kylin/Cargo.toml | cut -d'"' -f2)"
TAG="${1:-v${PKG_VER}}"
RAW_ARCH="${2:-$(dpkg --print-architecture 2>/dev/null || uname -m)}"

case "$RAW_ARCH" in
  amd64|x86_64) DEB_ARCH="amd64" ;;
  arm64|aarch64) DEB_ARCH="arm64" ;;
  *) DEB_ARCH="$RAW_ARCH" ;;
esac

BIN_PATH="${KUROCAT_KYLIN_BIN:-$ROOT_DIR/src-kylin/target/release/KuroCat}"
OUT_DIR="${KUROCAT_KYLIN_OUT_DIR:-$ROOT_DIR}"
if [[ ! -x "$BIN_PATH" ]]; then
  echo "ERROR: release binary not found at $BIN_PATH" >&2
  exit 1
fi

echo "=== [1/5] Inspect ELF dynamic libraries ==="
LDD_OUT="$(ldd "$BIN_PATH")"
echo "$LDD_OUT"

if grep -q 'not found' <<<"$LDD_OUT"; then
  echo "ERROR: Unresolved shared library dependency detected in binary!" >&2
  exit 1
fi
if grep -qE 'libwebkit2gtk-4\.1|libsoup-3\.0|libssl\.so\.3' <<<"$LDD_OUT"; then
  echo "ERROR: Forbidden modern ABI library linked into UOS 20 / Kylin V10 binary!" >&2
  exit 1
fi
if ! grep -q 'libwebkit2gtk-4\.0' <<<"$LDD_OUT"; then
  echo "ERROR: Expected libwebkit2gtk-4.0 linkage not found!" >&2
  exit 1
fi

echo "=== [2/5] Verify max GLIBC symbol <= 2.28 (UOS 20 / Debian 10 baseline) ==="
GLIBC_SYMS="$(
  {
    objdump -T "$BIN_PATH" 2>/dev/null || true
    readelf -W --dyn-syms "$BIN_PATH" 2>/dev/null || true
  } | grep -oE 'GLIBC_[0-9]+\.[0-9]+(\.[0-9]+)?' | sort -Vu || true
)"
echo "Top GLIBC symbol versions required:"
echo "$GLIBC_SYMS" | tail -n 10
MAX_GLIBC="$(echo "$GLIBC_SYMS" | tail -n 1 || true)"
echo "Max GLIBC required: ${MAX_GLIBC:-none}"
if [[ -z "$MAX_GLIBC" ]]; then
  echo "ERROR: No GLIBC versioned symbols found in dynamically linked binary!" >&2
  exit 1
fi
MAX_VER="${MAX_GLIBC#GLIBC_}"
if ! dpkg --compare-versions "$MAX_VER" le "2.28"; then
  echo "ERROR: Binary requires $MAX_GLIBC (> GLIBC_2.28); build inside Debian 10 (Buster) container!" >&2
  exit 1
fi
if grep -qE '^GLIBC_(2\.(29|[3-9][0-9])|[3-9]\.)' <<<"$GLIBC_SYMS"; then
  echo "ERROR: Detected forbidden GLIBC >= 2.29 symbol in binary!" >&2
  exit 1
fi
echo "ABI_VERIFY_OK arch=${DEB_ARCH} max_glibc=${MAX_GLIBC}"

echo "=== [3/5] Smoke-test --version & --mcp stdio ==="
"$BIN_PATH" --version
RESP="$(printf '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"uos20-kylin-ci","version":"1"}}}\n' | "$BIN_PATH" --mcp)"
echo "$RESP"
echo "$RESP" | grep -q '"name":"kurocat"'

echo "=== [4/5] Assemble Debian package (.deb) ==="
STAGE_DIR="$(mktemp -d)"
TAR_STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGE_DIR" "$TAR_STAGE_DIR"' EXIT

mkdir -p \
  "$STAGE_DIR/DEBIAN" \
  "$STAGE_DIR/usr/bin" \
  "$STAGE_DIR/usr/share/applications" \
  "$STAGE_DIR/usr/share/icons/hicolor/32x32/apps" \
  "$STAGE_DIR/usr/share/icons/hicolor/128x128/apps" \
  "$STAGE_DIR/usr/share/icons/hicolor/256x256/apps"

install -m 0755 "$BIN_PATH" "$STAGE_DIR/usr/bin/KuroCat"
install -m 0644 "$ROOT_DIR/src-tauri/icons/32x32.png" "$STAGE_DIR/usr/share/icons/hicolor/32x32/apps/kurocat.png"
install -m 0644 "$ROOT_DIR/src-tauri/icons/128x128.png" "$STAGE_DIR/usr/share/icons/hicolor/128x128/apps/kurocat.png"
install -m 0644 "$ROOT_DIR/src-tauri/icons/128x128@2x.png" "$STAGE_DIR/usr/share/icons/hicolor/256x256/apps/kurocat.png"

cat > "$STAGE_DIR/usr/share/applications/KuroCat.desktop" <<'EOF'
[Desktop Entry]
Name=KuroCat-2K
Name[zh_CN]=KuroCat-2K（二开版）
Comment=Minimalist desktop cat typing & mouse companion (UOS 20 / KylinOS V10 SP1 edition)
Comment[zh_CN]=极简轻量桌面打字伴侣猫（统信 UOS 20 / 银河麒麟 V10 SP1 兼容版）
Exec=/usr/bin/KuroCat
Icon=kurocat
Terminal=false
Type=Application
Categories=Utility;Amusement;
StartupNotify=false
EOF
chmod 0644 "$STAGE_DIR/usr/share/applications/KuroCat.desktop"

INSTALLED_KB="$(du -sk "$STAGE_DIR/usr" | cut -f1)"

cat > "$STAGE_DIR/DEBIAN/control" <<EOF
Package: kuro-cat-pet
Version: ${PKG_VER}
Section: utility
Priority: optional
Architecture: ${DEB_ARCH}
Installed-Size: ${INSTALLED_KB}
Maintainer: YuanXia <https://github.com/YuanXia119/KuroCat-2K>
Homepage: https://github.com/YuanXia119/KuroCat-2K
Depends: libwebkit2gtk-4.0-37, libgtk-3-0
Recommends: libappindicator3-1 | libayatana-appindicator3-1, libxtst6
Description: KuroCat-2K (community fork of KuroCat) desktop cat typing & mouse companion (UOS 20 / KylinOS V10 SP1 / glibc 2.28+)
 Native GTK3 + WebKitGTK-4.0 (glibc 2.28) build compatible with UnionTech OS (UOS) 20
 (1070+), KylinOS V10 SP1, Debian 10+, and Ubuntu 20.04+ Linux desktops (amd64 & arm64).
EOF
chmod 0644 "$STAGE_DIR/DEBIAN/control"

OUT_DEB="$OUT_DIR/KuroCat-2K-${TAG}-kylin-v10-${DEB_ARCH}.deb"
mkdir -p "$OUT_DIR"
dpkg-deb --root-owner-group --build "$STAGE_DIR" "$OUT_DEB"
echo "=== Built DEB: $OUT_DEB ==="
dpkg-deb -I "$OUT_DEB"
ls -lh "$OUT_DEB"

echo "=== [5/5] Assemble portable green archive (.tar.gz) ==="
BUNDLE_NAME="KuroCat-2K-${TAG}-uos20-kylin-${DEB_ARCH}"
DST_DIR="$TAR_STAGE_DIR/$BUNDLE_NAME"
mkdir -p "$DST_DIR"

install -m 0755 "$BIN_PATH" "$DST_DIR/KuroCat"
install -m 0644 "$ROOT_DIR/src-tauri/icons/128x128.png" "$DST_DIR/kurocat.png"

cat > "$DST_DIR/run.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${1:-}" == "--2d" ]]; then
  shift
  export WEBKIT_DISABLE_COMPOSITING_MODE=1
  export KUROCAT_SOFTWARE_RENDER=1
  export KUROCAT_DISABLE_WEBGL=1
fi

if ! ldconfig -p 2>/dev/null | grep -q 'libwebkit2gtk-4\.0\.so\.37'; then
  echo "[KuroCat] 未检测到系统组件 libwebkit2gtk-4.0-37。" >&2
  echo "[KuroCat] 若系统可联网或有内网软件源，请先执行：sudo apt install libwebkit2gtk-4.0-37" >&2
fi

exec "$DIR/KuroCat" "$@"
EOF
chmod 0755 "$DST_DIR/run.sh"

cat > "$DST_DIR/README.txt" <<EOF
KuroCat-2K ${TAG}（基于 MIT 开源项目 qianyiai/KuroCat 非官方二次开发版）— 统信 UOS 20 / 银河麒麟 V10 SP1 通用兼容版（${DEB_ARCH} · glibc 2.28+）

开源仓库：https://github.com/YuanXia119/KuroCat-2K
原项目：https://github.com/qianyiai/KuroCat

一、适用系统
- 统信 UOS 20 专业版 / 家庭版（含 1070 / 麒麟 9000C ARM64 与 x86_64，glibc 2.28）
- 银河麒麟 V10 SP1（ARM64 / x86_64，glibc 2.31）
- Debian 10+ / Ubuntu 20.04+（GTK3 + WebKitGTK-4.0）

二、如何运行（任选一种）
1. 绿色免安装方式（当前压缩包）：
   - 解压后在终端进入本目录执行：./run.sh
   - 若在麒麟 9000C / 国产独显 / 虚拟机下遇到 3D 黑屏、花屏或卡顿，请切换纯 2D 轻量模式启动：
     ./run.sh --2d
     或直接设置环境变量：
     KUROCAT_SOFTWARE_RENDER=1 ./KuroCat
2. .deb 安装包方式：
   - 终端执行：sudo dpkg -i KuroCat-2K-${TAG}-kylin-v10-${DEB_ARCH}.deb
   - 若提示缺少依赖：sudo apt --fix-broken install
   - 安装后在「开始菜单」找到「KuroCat-2K（二开版）」，或终端执行 KuroCat
   - 卸载方法：sudo apt remove kuro-cat-pet

三、统信 UOS 20 常见问题
1. 提示「无数字签名 / 无法安装或运行」：
   - 统信 UOS 20 专业版默认开启应用签名校验。请在「控制中心 -> 通用 -> 开发者模式」开启开发者模式，并在「安全中心 -> 应用安全」中开启「允许任意应用」；若不想安装 .deb，也可直接解压本绿色包终端运行 ./run.sh。
2. 小猫窗口出现黑色矩形背景（不透明）：
   - 请在统信「控制中心 -> 个性化 -> 通用」中开启「窗口特效」。
3. 误勾「锁定鼠标穿透」后无法右键：
   - 终端执行 ./KuroCat --unlock 即可立即解除锁定。
EOF
chmod 0644 "$DST_DIR/README.txt"

OUT_TAR="$OUT_DIR/${BUNDLE_NAME}.tar.gz"
tar -czf "$OUT_TAR" -C "$TAR_STAGE_DIR" "$BUNDLE_NAME"
echo "=== Built Portable Tarball: $OUT_TAR ==="
ls -lh "$OUT_TAR"
