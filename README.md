# GeoFS Combat

A client-side combat mod for [GeoFS](https://www.geo-fs.com) that adds:

- **Two distinct air-to-air missiles** to every military aircraft (short-range IR + medium/long-range radar, historically-appropriate per airframe — e.g. Su-27 gets R-73/R-77, F-16 gets AIM-9X/AIM-120).
- **Health bars** floating above every player (self and remotes), with damage, kill feed and automatic crash on 0 HP.
- **Nuclear warhead option** — arm it once, fire either missile slot, get a kiloton-scale AoE blast with a rising mushroom cloud, shockwave ring and fireball.
- **Multiplayer sync** over the existing GeoFS chat channel (no external server required). Every other player running the mod sees your missiles, takes damage from them, and broadcasts their own.

Works as both a Tampermonkey/Violentmonkey userscript **and** a pasteable browser-console snippet.

---

## Install

### Option 1 — Tampermonkey / Violentmonkey (recommended)

1. Install [Tampermonkey](https://www.tampermonkey.net/) (Chrome/Edge/Firefox) or [Violentmonkey](https://violentmonkey.github.io/).
2. Open [`dist/geofs-combat.user.js`](./dist/geofs-combat.user.js) on GitHub and click **Raw** — your userscript manager will prompt to install.
3. Go to <https://www.geo-fs.com/geofs.php>. Choose a military aircraft. You should see the HP bar in the bottom-left.

### Option 2 — Paste into the browser console

1. Open <https://www.geo-fs.com/geofs.php> and wait for your aircraft to spawn.
2. Open DevTools → Console (`F12`).
3. Copy the contents of [`dist/geofs-combat.console.js`](./dist/geofs-combat.console.js), paste into the console, press Enter.
4. The mod stays loaded for the duration of the tab.

---

## Controls

| Key | Action |
|---|---|
| **Z** | Fire missile slot A (short-range IR) |
| **X** | Fire missile slot B (medium/long-range) |
| **N** | Arm / safe the nuclear warhead (next missile fired = nuke) |
| **T** | Attempt radar lock on the nearest player in front (±30°) |
| **Y** | Drop current lock |
| **B** | Cycle through visible players as lock target |
| **H** | Toggle HUD visibility |

The HUD shows HP, loadout counts per slot, current arm state (`NORMAL` / `☢ NUCLEAR ☢`), lock target, and a live kill feed.

---

## Aircraft & loadouts

Any aircraft whose GeoFS ID is in `MILITARY_IDS` gets a loadout. The current list:

| ID | Aircraft | Slot A | Slot B |
|---|---|---|---|
| `9`, `18` | Sukhoi Su-27 | R-73 | R-77 |
| `2948` | MiG-29 | R-73 | R-27 |
| `13` | MiG-21 | R-60 | R-23 |
| `52` | F-16 | AIM-9X | AIM-120 |
| `2840` | F-22 | AIM-9X | AIM-120 |
| `4090` | F-35 | AIM-9X | AIM-120 |
| `2808` | J-20 | PL-10 | PL-15 |
| `2750` | A-10 | AGM-65 | AIM-9X |
| `4251` | F-14 | AIM-9M | AIM-54 |
| `40` | F/A-18 | AIM-9X | AIM-120 |
| `2581` | Mirage F1 | MICA-IR | MICA-EM |
| `3460` | Typhoon | ASRAAM | Meteor |
| `21` | Harrier | AIM-9M | AIM-120 |
| `8` | Alphajet | Magic-2 | R-550 |
| `12` | Mirage 2000 | MICA-IR | MICA-EM |
| `1069` | F-4 Phantom | AIM-9J | AIM-7 |
| `2` | generic mil | AIM-9X | AIM-120 |
| `2988` | SR-71 | AIM-9X | AIM-120 |

Default for any other ID listed as military: `AIM-9X` + `AIM-120`.

Non-military aircraft (airliners, GA) cannot fire, but they **can** still receive damage, see remote missiles and use the HUD.

You can whitelist extra IDs at runtime:

```js
GFCombat.forceMilitary(1234); // e.g. if you add the SR-71 variant 9999
```

---

## Multiplayer

Every event (`fire`, `mpos`, `hit`, `hp`, `pos`, `hello`) is serialized to JSON, prefixed with `⚔GFC1:` and sent as a chat line. Other modded clients:

- parse the JSON and update local state,
- hide the raw packet line from the chat UI.

Unmodded players see raw gibberish in their chat — that's the tradeoff for zero infrastructure. If you want a cleaner experience, run only on servers where everyone has the mod, or stand up your own WebSocket relay and wire it via `GFCombat.setRelay(url)` (stub — extend `Net.send`/`Net._handlePacket`).

A `BroadcastChannel` fallback keeps everything working for same-browser multi-tab testing.

---

## Development

```bash
# Sanity-check both builds:
node --check dist/geofs-combat.user.js
node --check dist/geofs-combat.console.js

# Rebuild the console version from the userscript source:
./build.sh
```

The userscript is the source of truth. The console build is just the userscript with the `==UserScript==` header stripped.

---

## API surface (GeoFS internals used)

- `geofs.aircraft.instance` — local aircraft, `llaLocation`, `aircraftRecord.id`, `crash()`
- `geofs.animation.values` — heading, pitch, kias
- `geofs.api.viewer` / `Cesium` — for all 3D entities (missiles, trails, explosions, mushroom cloud, remote labels)
- `geofs.api.addFrameCallback` — main tick loop
- GeoFS chat DOM (`.geofs-chat-input`, `.geofs-chat-output`) — multiplayer transport

---

## License

MIT © 2026 Monsterindev
