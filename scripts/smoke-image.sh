#!/usr/bin/env bash
# Checks a built image the way it is used: usage: scripts/smoke-image.sh <version tag of the local image>
set -euo pipefail

export DASHBOARD_VERSION=${1:?usage: scripts/smoke-image.sh <version>}
export COMPOSE_PROJECT_NAME=dashboard-smoke
image="ghcr.io/orioko/vm-dashboard-demo:$DASHBOARD_VERSION"
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
simulation=dashboard-smoke-simulation

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    docker logs "$simulation" 2>&1 || true
    (cd "$work" && docker compose logs) || true
  fi
  docker rm -f "$simulation" >/dev/null 2>&1 || true
  (cd "$work" && docker compose down -v >/dev/null 2>&1) || true
  rm -rf "$work"
}
trap cleanup EXIT

step() { echo "== $*"; }
fail() {
  echo "FAILED: $*" >&2
  exit 1
}

wait_healthy() {
  for _ in $(seq 40); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$1")" = healthy ] && return
    sleep 0.5
  done
  fail "$1 did not become healthy"
}

http_status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
expect_status() {
  local expected=$1 actual
  shift
  actual=$(http_status "$@")
  [ "$actual" = "$expected" ] || fail "expected HTTP $expected, got $actual: ${*: -1}"
}

step 'the simulation starts without any settings'
docker run -d --name "$simulation" -p 127.0.0.1:4100:4000 "$image" >/dev/null
wait_healthy "$simulation"
page=$(curl -fsS http://127.0.0.1:4100/)
script=$(grep -o '/assets/[^"]*\.js' <<<"$page" | head -n 1)
[ -n "$script" ] || fail 'the page has no script'
expect_status 200 "http://127.0.0.1:4100$script"
inventory=$(curl -fsS http://127.0.0.1:4100/api/vms)
grep -q '"simulation":true' <<<"$inventory" || fail 'the simulation has no inventory'

step 'it does not run as root and holds nothing extra'
[ "$(docker exec "$simulation" id -u)" != 0 ] || fail 'runs as root'
extra=$(docker exec "$simulation" find /app -maxdepth 2 \( -name '.env*' -o -name '*.pem' -o -name data -o -name src -o -name vite \))
[ -z "$extra" ] || fail "unexpected files: $extra"

step 'it stops at once'
started=$SECONDS
docker stop "$simulation" >/dev/null
[ $((SECONDS - started)) -lt 8 ] || fail 'does not react to SIGTERM'

step 'a real inventory needs a login'
connection=(-e PROXMOX_URL=https://127.0.0.1:1 -e 'PROXMOX_TOKEN_ID=smoke@pve!test' -e PROXMOX_TOKEN_SECRET=smoke)
if output=$(timeout 20 docker run --rm "${connection[@]}" "$image" 2>&1); then fail 'started without a login'; fi
grep -q 'without a login' <<<"$output" || fail "unexpected refusal: $output"

step 'the login works with compose, and users survive a new container'
cp "$root/compose.yaml" "$work/"
cd "$work"
printf '%s\n' PROXMOX_URL=https://127.0.0.1:1 'PROXMOX_TOKEN_ID=smoke@pve!test' PROXMOX_TOKEN_SECRET=smoke >.env
password=$(head -c 18 /dev/urandom | base64 | tr -d '+/=')
docker compose run --rm -T --pull never dashboard node server/auth/cli.js add anna --role operator <<<"$password"
docker compose up -d --pull never --no-build
wait_healthy "$(docker compose ps -q dashboard)"

login=(-H 'Content-Type: application/json' -c cookies -b cookies)
expect_status 401 http://127.0.0.1:4000/api/vms
expect_status 401 "${login[@]}" -d '{"name":"anna","password":"wrong"}' http://127.0.0.1:4000/api/login
expect_status 200 "${login[@]}" -d "{\"name\":\"anna\",\"password\":\"$password\"}" http://127.0.0.1:4000/api/login
expect_status 200 -b cookies http://127.0.0.1:4000/api/vms

echo 'The image works'
