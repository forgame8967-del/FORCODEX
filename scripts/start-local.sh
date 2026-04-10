#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/home/hajun/code/schedule-assistant-web"
APP_URL="http://127.0.0.1:3000"
LOG_FILE="/tmp/schedule-assistant-web.log"
NPM_BIN="/home/hajun/.nvm/versions/node/v22.22.0/bin/npm"
SESSION_NAME="schedule_web_local"

mkdir -p "$(dirname "$LOG_FILE")"
cd "$APP_DIR"

if curl -fsS "$APP_URL" >/dev/null 2>&1; then
  exit 0
fi

if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
  tmux kill-session -t "$SESSION_NAME"
fi

rm -rf .next
"$NPM_BIN" run build >"$LOG_FILE" 2>&1
tmux new-session -d -s "$SESSION_NAME" "cd '$APP_DIR' && '$NPM_BIN' run start -- --hostname 0.0.0.0 --port 3000 >>'$LOG_FILE' 2>&1"

for _ in $(seq 1 20); do
  if curl -fsS "$APP_URL" >/dev/null 2>&1; then
    exit 0
  fi
  sleep 1
done

echo "Failed to start schedule-assistant-web. Check $LOG_FILE" >&2
exit 1
