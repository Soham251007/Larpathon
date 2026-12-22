# BEDBORNE

A hand-inked gothic Souls-like / Metroidvania action platformer about fighting your way out of bed before the 8:00 AM alarm. Explore interconnected bedroom wings and under-bed catacombs, defeat five bosses, discover hidden weapons, and compare runs in a zero-backend Daily Ritual board.

---

## Quick Start

```bash
npm install
npm run dev       # starts dev server on http://localhost:3000
```

### Verification Commands

```bash
npm run lint      # TypeScript check (tsc --noEmit)
npm run build     # production build to dist/
npx tsx --test src/game/rules.test.ts src/game/stats.test.ts src/game/daily.test.ts
```

BEDBORNE is **100% client-side** — no backend server, database, or API keys are required. Saves, daily streaks, run history, and imported friend codes are stored locally in `localStorage` with graceful fallbacks if storage is unavailable.

---

## Controls

| Action | Keys | Mouse / Touch |
| :--- | :--- | :--- |
| Move | `A` / `D` or `←` / `→` | On-screen D-pad |
| Jump / Double Jump / Wall-Jump | `Space`, `W`, or `↑` | Jump button |
| Drop Through One-Way / Bridge | `S` / `↓` + Jump | Down + Jump |
| Dash / Dodge-Roll (i-frames) | `Shift` or `L` | Dash button |
| Fast Slash / Up-Slash / Down Pogo | `J` or `Z` | Left Click |
| Heavy Slam (high poise break) | `K` or `X` | Right Click |
| Sip Cold Brew (heal) | `E` | Flask button |
| Interact (Lamps, Switches, Chests) | `F` | Interact button |
| Toggle Map | `M` | Map button |
| Pause | `Esc` or `P` | Pause button |

---

## Core Mechanics

### Exploration & Combat
- **Snappy Platforming:** Variable-height jump, jump buffering, double jump, wall-jump (resets air-dash and double jump), air-dash, directional pogo slashes (resets air movement on hit), springboards, memory-foam pads, and drop-through platforms.
- **Boss & World Progression:** Pull the **Curtain** and **Alarm** switches across the manor to weaken **Lord Slumber's** armor (`0.58×` damage taken with 0 switches, `1.0×` with 1 switch, `1.35×` staggerable with both switches pulled).
- **Study Lamps & Sleep Shade:** Rest at lamps to refill Cold Brew flasks, spend **Slumber** to level stats, and set your respawn point. Resting respawns seeded enemies in the wing. Dying advances the **Morning Clock** by **+10 minutes** and leaves behind your **Sleep Shade** holding dropped Slumber until you defeat it.
- **Stamina, Poise & Hazards:** Light slashes, heavy slams, and rolls spend Focus/stamina. Warm blanket patches drain/slow stamina unless countered by **Lucidity (`LUC`)**. Heavy attacks break enemy poise and trigger hitstop, knockback, and trauma screen shake.
- **Secret Chests & Weapons:** Slash or interact with hidden alcoves across rooms to open Slumber chests and unlock relic weapons.

### Playable Classes (5)

| Class | Lv | Starter Weapon | Flasks | Signature Perk |
| :--- | :---: | :--- | :---: | :--- |
| **Early Bird** | 5 | Steel Ruler | 3 | **Morning Headstart:** Clock starts at 6:25 AM instead of 6:30 AM. |
| **Back-Bench Bruiser** | 5 | Heavy Textbook | 3 | **Stubborn Inertia:** Poise armor during heavy swings resists stagger. |
| **Last-Minute Sprinter** | 5 | Drafting Compass | 2 | **Panic Reflex:** Shorter dash cooldown and +20% pogo crit damage. |
| **Overcaffeinated** | 5 | Cold Brew Thermos | 4 | **Jitter Surge:** Sipping Cold Brew grants +25% damage & regen for 6s. |
| **The All-Nighter** | 1 | Chewed Ballpoint Pen | 2 | **Cramming Grit:** Starts Lv 1 with +25% Slumber gained from all foes. |

### Stats (6)

- **WIL (Willpower):** Max HP & pull resist.
- **FOC (Focus):** Max stamina/FP, regen rate & roll cost.
- **SHP (Sharpness):** Fast slash & aerial pogo damage.
- **HFT (Heft):** Heavy slam damage & poise break (also offsets Heavy Textbook roll penalty).
- **CAF (Caffeine):** Cold Brew heal amount & extra flask charges (at 14 / 20 CAF).
- **LUC (Lucidity):** Resistance to eyelid vignette, warm patches & extra dash i-frames.

### Weapons (10)

- **Starters (5):** Steel Ruler, Heavy Textbook, Drafting Compass, Cold Brew Thermos, Chewed Ballpoint Pen.
- **Hidden / Relic Finds (5):** Gilded Bookmark, Twin Alarm Bell, Architect's Protractor, Belfry Clapper, Velvet Seam-Scythe.
- Each weapon has distinct swing speed, reach, stamina cost, poise break, pogo multiplier, and S/A/B/C/D stat scaling.

---

## World Map (13 Rooms & 5 Bosses)

- **Center Hub:** Fitted Sheet Crossroads
- **West — Pillow Lands:** Plump Hollows → Sir Bolster's Chamber (**Sir Bolster**, *Knight of Memory Foam*)
- **East — Bedsheet Labyrinth:** Draped Folds → Quilt Loom (**Lady Quilt**, *Weaver of Overthinking*)
- **North — Citadel:** Headboard Ascent → Summit Arena (**Lord Slumber**, *Sovereign of Snooze* / Daily Demon)
- **South — Under-Bed Catacombs:** Under-Bed Descent →
  - Dust Bunny Catacombs → Reliquary of Dead Hours (**Duchess Velvet**, *Sovereign of Dead Hours*)
  - The Laundry Nave → Springs Ossuary → Midnight Belfry (**Midnight Bellkeeper**, *Warden of the Seventh Chime*)

---

## Daily Ritual, Seeded Variety & Social Stats

### Deterministic Seeds & Modes
Powered by a Mulberry32 PRNG keyed by local date (`YYYY-MM-DD`) or custom seed:
- **TODAY:** Default daily seed (counts toward consecutive daily streak).
- **YESTERDAY:** Practice mode (does not change streak).
- **RANDOM / CUSTOM:** Roll or type any seed to play and preview variations immediately.

### Morning Weather Modifiers (5)
Every seed rolls one weather condition affecting gameplay and visuals:
- **Clear Morning:** Standard baseline.
- **Rainy Morning:** Stronger Blanket Gravity pull (`1.24×`), +15% Slumber, drifting rain streaks.
- **Post-All-Nighter:** Starting eyelid vignette, +25% Slumber, deeper dusk tint.
- **Winter Blankets:** Slower idle stamina regen, +10% flask heal, drifting frost crystals.
- **Exam Day:** Tighter **7:30 AM** clock goal, double badge prestige, golden motes.

### Seeded Room Twists & Daily Demon Boss
- **Vetted Room Swaps:** In West (*Pillow Lands*) and East (*Bedsheet Labyrinth*), non-boss enemy variants, subtle biome hue tints, and collectible **bonus Slumber caches** rotate deterministically per seed — collision geometry and jump clearances are never altered.
- **Procedural Daily Demon:** The Summit Arena final boss combines a prefix (`Heavy-Eyed`, `Doomscrolling`, `Overcaffeinated`, `Snooze-Touched`, `3AM`) with an archetype (`Quilt`, `Bolster`, `Alarm Fiend`, `Pillow Wraith`, `Fog Sovereign`), applying unique tint color, eye glow, one of 5 crown silhouettes (`spikes`, `halo`, `crescent`, `bells`, `horns`), capped HP (480–620), and a threat-budgeted **3-slot fair moveset**:
  - *Slot 1 (Space Control):* Sweeping Blanket Arc · Pillow Lunge · Diagonal Sheet Lash
  - *Slot 2 (Projectile / i-Frame Check):* Doomscroll Ring · Falling Textbook · `+5 MIN` Greed Orbs
  - *Slot 3 (Tempo / Positioning):* Headboard Gravity Pull · Warm Stamina Patch · Heavy Eyelid Dim
- **Fairness Guardrails:** Telegraphs locked to `0.65–0.90s`, recoveries `>= 0.75s`, and banned overlapping combos enforced in combat (no `gravity_pull` during `doomscroll_ring`, no `eyelid_dim` during `pillow_lunge`, no `warm_patch` during `greed_orbs`).

### Daily Board, Badges & Friend Battles
- **5 SVG Percentile Tabs:** *Fastest Wake-Up*, *Highest Single Hit*, *Cleanest Run*, *Minimalist Clear*, and *Snooze Discipline*.
- **Honest Local Benchmark:** Optionally compare against 120 deterministically seeded benchmark runs marked with `BENCH` badges, or toggle **`HIDE BENCH` / `SHOW BENCH`** to view strictly local + imported friend runs.
- **Run Identity Badges (6):** *The Early Bird*, *Doomscroll Survivor*, *Zero Snooze*, *Cold-Turkey*, *Heavyweight* (75+ single hit), and *Lucid Minimalist* (`Lv <= 4`).
- **Build Comparison Codes (`BB1:`):** Export and import compact base64 run codes to plot friends directly on your distribution curve — zero backend required.
- **Morning Share Card:** Copy-to-clipboard summary with seed, demon, weather, wake time, percentile, build tag, 6-stat split, switches, flasks, and badges.
- **Daily Streak Props:** Consecutive *Today* clears unlock live cozy props inside Fitted Sheet Crossroads (Day 1: Steaming Mug, Day 2: Potted Plant, Day 3: Folded Sheet, Day 5: Sleeping Cat).

---

## Project Layout

```text
src/
├── App.tsx                       # App shell & HUD/modal wiring
├── components/
│   ├── DailyBoardModal.tsx       # Seed selector, SVG percentile graph, badges & friend codes
│   └── PixelHud.tsx              # HUD, lamp upgrade menu, victory/defeat screens & map
└── game/
    ├── engine.ts                 # Fixed-timestep game loop, combat, AI, rooms & Daily Demon logic
    ├── rooms.ts                  # 13 handcrafted rooms, platforms, lamps, chests & bosses
    ├── classes.ts                # 5 classes, 6 stats & 10 weapon definitions
    ├── rules.ts                  # Pure physics/combat/save helpers
    ├── stats.ts                  # BuildSnapshot & derived stat math
    ├── dailySeed.ts              # Mulberry32 PRNG, Morning Weather & vetted room twists
    ├── demonGen.ts               # Procedural Daily Demon & banned-overlap guardrails
    ├── socialStats.ts            # Badges, benchmark cohort, BB1: codes, streak & share card
    ├── audio.ts                  # Procedural soundtrack & boss/SFX audio
    └── art/
        ├── painterlyRenderer.ts  # Hand-inked gothic Canvas 2D renderer, weather & streak props
        └── grittyTextures.ts     # Procedural paper/ink texture generators
```

---

## Deploying

Because the app compiles to static files (`dist/`), you can deploy it directly from AI Studio's **Publish** panel or host `dist/` on any static host (Vercel, Netlify, Cloudflare Pages, GitHub Pages):

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variables:** None required
