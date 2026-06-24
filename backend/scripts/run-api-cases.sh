#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BASE_URL="${BASE_URL:-}"
TEST_PORT="${WRJ_TEST_PORT:-19004}"
CAPTURE_DIR=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --capture)
      CAPTURE_DIR="$ROOT_DIR/test-cases/backend-api/baselines/current"
      shift
      ;;
    --capture-dir)
      CAPTURE_DIR="$2"
      shift 2
      ;;
    --base-url)
      BASE_URL="$2"
      shift 2
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

docker_env() {
  local key="$1"
  if ! command -v docker >/dev/null 2>&1; then
    return 0
  fi
  docker inspect wrj-mysql --format '{{range .Config.Env}}{{println .}}{{end}}' 2>/dev/null \
    | awk -F= -v key="$key" '$1==key{print $2; exit}'
}

redis_requirepass() {
  if ! command -v docker >/dev/null 2>&1; then
    return 0
  fi
  docker inspect wrj-redis --format '{{json .Config.Cmd}}' 2>/dev/null \
    | python3 -c 'import json,sys
try:
    cmd=json.load(sys.stdin)
except Exception:
    cmd=[]
for i, item in enumerate(cmd):
    if item == "--requirepass" and i + 1 < len(cmd):
        print(cmd[i + 1])
        break
    if isinstance(item, str) and item.startswith("--requirepass="):
        print(item.split("=", 1)[1])
        break
' || true
}

ENV_FILE="$ROOT_DIR/.env"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

run_cases() {
  local url="$1"
  local args=(--base-url "$url")
  if [[ -n "$CAPTURE_DIR" ]]; then
    rm -rf "$CAPTURE_DIR"
    mkdir -p "$CAPTURE_DIR"
    args+=(--capture-dir "$CAPTURE_DIR")
  fi
  (cd "$ROOT_DIR" && python3 scripts/run-api-cases.py "${args[@]}")
}

if [[ -n "$BASE_URL" ]]; then
  run_cases "$BASE_URL"
  exit 0
fi

(cd "$ROOT_DIR" && mvn -q -DskipTests package)

MYSQL_USER_VALUE="${WRJ_DB_USERNAME:-$(docker_env MYSQL_USER)}"
MYSQL_PASSWORD_VALUE="${WRJ_DB_PASSWORD:-$(docker_env MYSQL_PASSWORD)}"
MYSQL_USER_VALUE="${MYSQL_USER_VALUE:-dji}"
REDIS_PASSWORD_VALUE="${WRJ_REDIS_PASSWORD:-$(redis_requirepass)}"

LOG_FILE="/tmp/wrj-uav-backend-api-cases.log"
rm -f "$LOG_FILE"

WRJ_SERVER_PORT="$TEST_PORT" \
WRJ_DB_USERNAME="$MYSQL_USER_VALUE" \
WRJ_DB_PASSWORD="$MYSQL_PASSWORD_VALUE" \
WRJ_REDIS_PASSWORD="$REDIS_PASSWORD_VALUE" \
WRJ_LIVE_PUBLISH_ENABLED=false \
WRJ_LIVE_ALLOWED_SNS= \
WRJ_LIVE_PUBLISH_WITHOUT_WHITELIST=false \
WRJ_CONTROL_PUBLISH_ENABLED=false \
WRJ_CONTROL_ALLOWED_SNS= \
WRJ_CONTROL_PUBLISH_WITHOUT_WHITELIST=false \
DEBUG=false \
LOGGING_LEVEL_ROOT=INFO \
LOGGING_LEVEL_ORG_SPRINGFRAMEWORK=INFO \
LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_JDBC_CORE=WARN \
LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_WEB=INFO \
java -jar "$ROOT_DIR/target/wrj-uav-backend-0.1.0.jar" >"$LOG_FILE" 2>&1 &
PID=$!

cleanup() {
  kill "$PID" >/dev/null 2>&1 || true
  wait "$PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT

for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$TEST_PORT/sys/api/v1/health" >/dev/null 2>&1; then
    run_cases "http://127.0.0.1:$TEST_PORT"
    exit 0
  fi
  if ! kill -0 "$PID" >/dev/null 2>&1; then
    echo "Backend exited before API cases could run." >&2
    tail -n 100 "$LOG_FILE" >&2 || true
    exit 1
  fi
  sleep 1
done

echo "Backend did not become healthy on port $TEST_PORT." >&2
tail -n 100 "$LOG_FILE" >&2 || true
exit 1
