#!/usr/bin/env bash
# Regenerate dist/geofs-combat.console.js from dist/geofs-combat.user.js
set -euo pipefail
cd "$(dirname "$0")"
awk '/^\/\* eslint-disable/{p=1} p' dist/geofs-combat.user.js > dist/geofs-combat.console.js
node --check dist/geofs-combat.user.js
node --check dist/geofs-combat.console.js
echo "Built: dist/geofs-combat.console.js ($(wc -l < dist/geofs-combat.console.js) lines)"
