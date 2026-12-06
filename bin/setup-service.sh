#!/usr/bin/env bash
set -euo pipefail

# 在目标部署电脑上自动生成并注册 systemd --user 常驻服务
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PORT="${1:-3218}"
NODE_BIN="$(command -v node || true)"

if [ -z "$NODE_BIN" ]; then
	echo "错误: 未找到 node 可执行文件，请先安装 Node.js (建议 >= 20)。" >&2
	exit 1
fi

TEMPLATE_FILE="$REPO_DIR/deploy/doit-12138.service"
TARGET_DIR="$HOME/.config/systemd/user"
TARGET_FILE="$TARGET_DIR/doit-12138.service"

mkdir -p "$TARGET_DIR"

sed \
	-e "s|__WORKDIR__|$REPO_DIR|g" \
	-e "s|__NODE_BIN__|$NODE_BIN|g" \
	-e "s|__PORT__|$PORT|g" \
	"$TEMPLATE_FILE" > "$TARGET_FILE"

echo "已生成服务文件: $TARGET_FILE"

if command -v systemctl >/dev/null 2>&1; then
	systemctl --user daemon-reload
	systemctl --user enable --now doit-12138.service
	echo "服务已启动，当前状态:"
	systemctl --user status doit-12138.service --no-pager || true
	echo ""
	echo "提示: 若需在未登录桌面会话时也保持服务后台常驻，请执行:"
	echo "  sudo loginctl enable-linger $USER"
else
	echo "提示: 当前系统未检测到 systemctl，请使用 pm2、nohup 或手动执行 npm start 运行。"
fi
