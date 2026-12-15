#!/bin/sh
# Essai de bout en bout des outils des Poks sur un vrai terrier (voir lib/server/OUTILS.md, §10).
#   web/tests/e2e/run.sh                 tout
#   E2E_ONLY=mail,screen web/tests/e2e/run.sh   seulement certains essais (signin, password, mail, code, screen, web)
# Image du terrier : BURROW_IMAGE (par défaut pokko-burrow:latest, construite depuis le dépôt burrow).
# Tout tourne dans Docker, sur un réseau jetable ; rien ne touche une instance ni ses volumes.
set -eu
WEB=$(cd "$(dirname "$0")/../.." && pwd)
IMAGE=${BURROW_IMAGE:-pokko-burrow:latest}
NET=pokko-e2e-$$
OUT=$(mktemp -d)

cleanup() {
  docker rm -f "$NET-harness" "$NET-burrow" >/dev/null 2>&1 || true
  docker network rm "$NET" >/dev/null 2>&1 || true
  rm -rf "$OUT"
}
trap cleanup EXIT INT TERM

docker network create "$NET" >/dev/null
docker run -d --name "$NET-harness" --network "$NET" --network-alias harness --network-alias pages \
  -e E2E_ONLY="${E2E_ONLY:-}" -v "$WEB":/web:ro -w /web node:26-bookworm-slim \
  node --disable-warning=ExperimentalWarning --import /web/tests/setup.mjs /web/tests/e2e/burrow.mjs >/dev/null

TOKEN=""
for _ in $(seq 60); do
  TOKEN=$(docker logs "$NET-harness" 2>&1 | sed -n 's/^TOKEN //p')
  [ -n "$TOKEN" ] && break
  sleep 1
done
[ -n "$TOKEN" ] || { docker logs "$NET-harness"; exit 1; }

docker run -d --name "$NET-burrow" --network "$NET" --shm-size 1g \
  -e BURROW_URL=http://harness:4000 -e BURROW_TOKEN="$TOKEN" "$IMAGE" >/dev/null

docker logs -f "$NET-harness" 2>&1 | grep -v '^TOKEN' &
CODE=$(docker wait "$NET-harness")
sleep 1
if [ "$CODE" != 0 ]; then
  echo "--- terrier ---"
  docker logs --tail 40 "$NET-burrow" 2>&1
fi
exit "$CODE"
