# TUI DOOM

A raycasting Doom-inspired FPS built in plain TypeScript with [`vercel-labs/tui`](https://github.com/vercel-labs/tui) — running natively on Node.js 24+ at 60 FPS with 24-bit truecolor rendering, switchable sub-pixel resolution modes, two multi-room levels, and polyphonic Doom sound effects.

![TUI DOOM Title Screen](docs/screenshots/title.png)

## Screenshots

### Nukage Courtyard Combat (Pump Shotgun, Explosive Barrels & Automap)
![Nukage Courtyard Combat](docs/screenshots/combat.png)

### Hellstone Exit Chamber (Cacodemon Boss & Chaingun)
![Hellstone Exit Chamber](docs/screenshots/boss.png)

## Features

- **Software 3D Raycaster:** Textured procedural walls (UAC steel, Startan bunker, animated computer consoles, nukage masonry, crimson hellstone), recessed sliding doors, floor/ceiling casting, radioactive glowing nukage pools, dynamic muzzle-flash lighting, and distance fog.
- **4 Switchable Video Modes (`V` key):**
  - `QUAD 2×2` (default — 4 pixels/cell via Unicode Block Elements, works cleanly in Windows Terminal & VS Code)
  - `HALF 1×2` (exact per-pixel `▀` via `tui`'s `drawShader`)
  - `SEXT 2×3` (6 pixels/cell via Unicode 13 Legacy Computing Sextants)
  - `VGA` (auto-selected native Kitty Graphics RGBA pixels via `drawImage` on Kitty/Ghostty/Rex)
- **Truecolor & Theme Isolation:** Forces explicit 24-bit RGB output (`colors: "truecolor"`, `surfaces: false`) so custom terminal 16-color palettes don't distort game colors.
- **2 Interconnected Levels:** `E1M1: Hangar` → `E1M2: Nuclear Plant` with weapon/ammo/armor carryover, locked Red Keycard double doors, and Exit switches.
- **Classic Doom Arsenal & Enemies:** Pistol, 7-pellet Pump Shotgun, and rapid-fire Chaingun vs. Zombiemen, fireball-throwing Imps, floating Cacodemons, and chain-exploding green barrels.
- **Polyphonic Sound Effects (`N` key to mute):** 21 open-source [Freedoom](https://freedoom.github.io/) (BSD-3-Clause) `.wav` sound effects with distance attenuation and a low-latency Win32 `waveOut` polyphonic mixer (plus macOS/Linux fallback).
- **Classic Status Bar & Automap:** Health/Armor meters, reactive Doomguy portrait, ammo & weapon indicators, keycard/kills/FPS readout, and toggleable corner automap (`M`).

## Quick Start

Requires **Node.js 24+** (native TypeScript execution, no build step required).

```bash
npm install
npm run dev
```

Optional CLI flags:

```bash
node src/main.ts --mode=quad    # auto | quad | half | sext | vga
node src/main.ts --mute         # start with sound effects muted
node src/main.ts --colors=256   # truecolor | 256 | 16 | none
```

## Scripts

- `npm run dev` — Launch TUI DOOM in your terminal
- `npm test` — Run unit and `createTestApp` integration tests (14 tests across 5 suites)
- `npm run typecheck` — Strict TypeScript checking (`tsc --noEmit`)
- `npm run check` — Run typecheck + full test suite

## Controls

| Key | Action |
| --- | --- |
| `W` / `S` or `↑` / `↓` | Move forward / backward (`Shift` to sprint) |
| `A` / `D` | Strafe left / right |
| `←` / `→` or `J` / `L` | Turn left / right |
| `Space` / `F` / Left Click | Fire weapon |
| `E` | Open doors / unlock Red Door / trigger Exit switch |
| `1` / `2` / `3` | Switch weapon (Pistol, Pump Shotgun, Chaingun) |
| `M` | Toggle automap |
| `V` | Cycle video resolution (`QUAD 2×2` → `HALF 1×2` → `SEXT 2×3` / `VGA`) |
| `N` | Mute / unmute sound effects |
| `R` | Restart current level (or campaign after victory) |
| `Q` / `Ctrl+C` | Quit |

## Project Structure

```text
assets/sounds/             # Freedoom BSD-3-Clause WAV sound effects
docs/screenshots/          # Gameplay screenshots
src/
├── main.ts                # CLI entrypoint (runApp, truecolor & audio setup)
├── app.ts                 # Controller wiring game state, renderer, UI, audio & input
├── engine/                # Reusable spatial, pixel & audio primitives
│   ├── audio.ts           # Low-latency polyphonic audio engine (WinMM waveOut / afplay / aplay)
│   ├── framebuffer.ts     # Multi-mode framebuffer (quad, half, sext, Kitty VGA)
│   ├── map.ts             # LevelMap builder, tile/door queries, collision checks
│   └── raycast.ts         # DDA raycaster (with recessed sliding doors) & line-of-sight
├── levels/                # Data-driven maps
│   ├── types.ts           # LevelDefinition schema
│   ├── e1m1.ts            # E1M1: Hangar
│   ├── e1m2.ts            # E1M2: Nuclear Plant
│   └── index.ts           # Ordered level registry
├── game/                  # Headless simulation (zero UI or rendering dependencies)
│   ├── types.ts           # State, entity & sound event interfaces
│   ├── weapons.ts         # Weapon specs & ammo logic
│   ├── combat.ts          # Hitscan, spread, barrel chain explosions, damage/armor
│   ├── entities.ts        # Enemy AI, projectiles, pickups, doors, particles
│   └── state.ts           # Simulation loop, interactions, level progression
├── render/                # Software 3D renderer (reads GameState -> Framebuffer)
│   ├── textures.ts        # Procedural wall, floor, and ceiling textures
│   ├── sprites.ts         # Z-buffered enemy, barrel, pickup, and projectile sprites
│   ├── weapon.ts          # First-person animated weapon overlay & muzzle flash
│   └── scene.ts           # Full 3D scene compositor (1:1 aspect-corrected camera)
└── ui/                    # tui status bar, automap, and modal overlays
    ├── hud.ts             # Doom status bar, meters, reactive Doomguy portrait, banners
    ├── minimap.ts         # Toggleable createCanvas automap
    └── overlays.ts        # Title, Level Clear, Episode Victory, and Death overlays
test/
├── audio.test.ts          # WAV asset validation, sound event emission, mute toggle
├── combat.test.ts         # Combat, armor absorption, barrels, weapon switching
├── framebuffer.test.ts    # Quadrant/sextant glyph validation, mode scaling, Kitty VGA
├── map.test.ts            # Level data invariants, map parsing, raycasting, doors
└── app.test.ts            # End-to-end createTestApp integration & multi-level progression
```

## Credits & License

- Built with [`vercel-labs/tui`](https://github.com/vercel-labs/tui).
- Sound effects from [Freedoom](https://github.com/freedoom/freedoom), licensed under the BSD 3-Clause License (see [`assets/sounds/COPYING-FREEDOOM.adoc`](assets/sounds/COPYING-FREEDOOM.adoc)).
