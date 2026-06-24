#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_FILE="$ROOT_DIR/logs/wrj-uav-backend.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "wrj-uav-backend is not running"
  exit 0
fi

PID="$(cat "$PID_FILE")"
if kill -0 "$PID" >/dev/null 2>&1; then
  kill "$PID"
  echo "wrj-uav-backend stopped: $PID"
else
  echo "stale pid file removed: $PID"
fi
rm -f "$PID_FILE"
