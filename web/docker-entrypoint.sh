#!/bin/sh
# Démarrage du conteneur : prépare la copie de travail du code, puis lance le superviseur.
set -e

SEED="${POKKO_SEED_REPO:-/repo.git}"   # dépôt git de l'hôte, monté en lecture seule
SRC="${POKKO_APP_DIR:-/srv/app}/src"   # copie de travail, dans un volume

# Dépôt privé GitHub : le token remplace SSH, sans être écrit dans la configuration git.
if [ -n "$POKKO_GIT_TOKEN" ]; then
  auth="url.https://x-access-token:${POKKO_GIT_TOKEN}@github.com/.insteadOf"
  export GIT_CONFIG_COUNT=3 \
    GIT_CONFIG_KEY_0="$auth" GIT_CONFIG_VALUE_0="git@github.com:" \
    GIT_CONFIG_KEY_1="$auth" GIT_CONFIG_VALUE_1="ssh://git@github.com/" \
    GIT_CONFIG_KEY_2="$auth" GIT_CONFIG_VALUE_2="https://github.com/"
fi
export GIT_TERMINAL_PROMPT=0

if [ ! -d "$SRC/.git" ]; then
  if [ ! -f "$SEED/HEAD" ]; then
    echo "[pokko] dépôt git introuvable : lance docker compose depuis un clone git de Open-Pokko." >&2
    exit 1
  fi
  echo "[pokko] premier démarrage : copie du code…"
  rm -rf "$SRC"
  git clone --quiet "$SEED" "$SRC"
  # Les mises à jour viennent du même dépôt distant que celui de l'hôte.
  url="$(git --git-dir="$SEED" config --get remote.origin.url || true)"
  [ -n "$url" ] && git -C "$SRC" remote set-url origin "$url"
elif [ -f "$SEED/HEAD" ]; then
  # `git pull` fait sur l'hôte puis redémarrage : on reprend ses commits s'ils sont plus récents.
  if git -C "$SRC" fetch --quiet "$SEED" HEAD; then
    git -C "$SRC" merge --quiet --ff-only FETCH_HEAD 2>/dev/null \
      || echo "[pokko] le code de l'hôte a divergé : on garde la version du conteneur."
  fi
fi

cd "$SRC/web"
exec node scripts/serve.mjs
