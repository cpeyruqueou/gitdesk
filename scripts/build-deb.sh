#!/usr/bin/env bash
# AI-generated
# Construit le paquet Debian de GitDesk (à lancer sur Linux x86_64).
# Usage : ./scripts/build-deb.sh   → release/gitdesk_<version>_amd64.deb
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$(uname -s)" != "Linux" ]; then
  echo "Ce script doit être lancé sous Linux." >&2
  exit 1
fi
for cmd in node npm git; do
  command -v "$cmd" >/dev/null || { echo "Commande manquante : $cmd" >&2; exit 1; }
done
major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$major" -lt 20 ]; then
  echo "Node.js 20 ou plus est requis (version actuelle : $(node -v))." >&2
  exit 1
fi

# Dépendances propres à Linux (un node_modules copié depuis Windows ne convient pas)
if [ ! -x node_modules/.bin/electron-builder ] || [ ! -f node_modules/electron/dist/electron ]; then
  rm -rf node_modules
  npm ci || npm install
fi

npm run dist:linux

deb=$(ls -t release/*.deb | head -n1)
echo
echo "Paquet créé : $deb"
echo "Installation : sudo apt install ./$deb"
