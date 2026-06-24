#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
JAR_FILE="$ROOT_DIR/target/wrj-uav-backend-0.1.0.jar"
LOG_DIR="$ROOT_DIR/logs"
PID_FILE="$LOG_DIR/wrj-uav-backend.pid"

if [[ ! -f "$JAR_FILE" ]]; then
  (cd "$ROOT_DIR" && mvn -DskipTests package)
fi

mkdir -p "$LOG_DIR"

ENV_FILE="$ROOT_DIR/.env"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" >/dev/null 2>&1; then
  echo "wrj-uav-backend already running: $(cat "$PID_FILE")"
  exit 0
fi

docker_env() {
  local key="$1"
  docker inspect wrj-mysql --format '{{range .Config.Env}}{{println .}}{{end}}' \
    | awk -F= -v key="$key" '$1==key{print $2; exit}'
}

redis_requirepass() {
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

export WRJ_SERVER_PORT="${WRJ_SERVER_PORT:-9004}"
export WRJ_DB_USERNAME="${WRJ_DB_USERNAME:-$(docker_env MYSQL_USER)}"
export WRJ_DB_PASSWORD="${WRJ_DB_PASSWORD:-$(docker_env MYSQL_PASSWORD)}"
export WRJ_DB_USERNAME="${WRJ_DB_USERNAME:-dji}"
export WRJ_REDIS_PASSWORD="${WRJ_REDIS_PASSWORD:-$(redis_requirepass)}"
export DEBUG="${WRJ_SPRING_BOOT_DEBUG:-false}"
export LOGGING_LEVEL_ROOT="${LOGGING_LEVEL_ROOT:-INFO}"
export LOGGING_LEVEL_ORG_SPRINGFRAMEWORK="${LOGGING_LEVEL_ORG_SPRINGFRAMEWORK:-INFO}"
export LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_JDBC_CORE="${LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_JDBC_CORE:-WARN}"
export LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_WEB="${LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_WEB:-INFO}"

nohup java -jar "$JAR_FILE" >>"$LOG_DIR/wrj-uav-backend.log" 2>&1 &
echo "$!" >"$PID_FILE"
echo "wrj-uav-backend started on port $WRJ_SERVER_PORT, pid $(cat "$PID_FILE")"
