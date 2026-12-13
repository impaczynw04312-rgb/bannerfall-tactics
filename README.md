[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/impaczynw04312-rgb/bannerfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/impaczynw04312-rgb/bannerfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Bannerfall Tactics

A complete, original turn-based tactics game for the desktop browser. No install, no network — serve `game/` with any static server and open `index.html` (or `node serve.ts`, then http://localhost:8080).

**Raise the banner of Dawnmere.** Seven named heroes — Seren the Banner Lord, Bram the Knight, Wren the Archer, Isolde the Mage, Mira the Cleric, Cassian the Cavalier and Nyx the Rogue — fight a three-chapter campaign on a bright terrain grid: **rout** the raiders of Emberford Fields, **defend** the River Chapel bridge for six turns, then **seize** the Throne of Cinders from Warlord Malachar. Every battle ends; every chapter unlocks the next.

## How to play

- **Select a hero** (click, roster rail, or **Tab**) — **blue tiles** are the movement range (terrain costs included), **red tiles** are everywhere the hero could strike after moving, with a dotted path preview to the hovered tile.
- **Move, then act** — click a blue tile, then choose **Attack / Combat Art / Heal / Item / Visit village / Seize / Wait** (or undo the move). Clicking a foe already in weapon range attacks immediately.
- **Combat forecast** — before any blow lands you see both portraits, HP before → after, **DMG × strikes, HIT%, CRIT%**, the enemy counter, weapon-triangle advantage (⚔ Sword > 🪓 Axe > 🔱 Lance > Sword, ±1 dmg / ±15 hit) and the defender's terrain bonus. SPD ≥ foe +4 doubles; criticals deal ×3; bows strike at range 2 (Longbow 2–3), tomes hit Resistance.
- **End turn (E)** — the enemy AI phase runs with animated movement and attacks: foes score every reachable tile for expected damage, kills, counter risk and terrain, hunt soft targets (cleric/mage/archer first), bosses guard their fort/throne, and Chapter 2 sends reinforcements. Press **D** any time for the red **danger zone** — every tile any enemy could strike next phase.

## Systems

- **Terrain** — plains, roads, forests (+1 Def, +20 avoid, 2 Mov), hills, rivers and bridges, forts (+2/+20, heal 6/turn), villages (Wait there for gold and gifts), mountains, sand and the throne (+3 Def, heals 8), each with a minimap + tile inspector.
- **Combat arts & personal skills** — arts charge as you fight (Dawnfall Strike, Deadeye, Meteor Call, Radiant Mend, Sunroad Charge, Shadowstep, Aegis Slam); skills include Charisma, Aegis, Hawkeye, Stormheart, Renewal, Canto (Cassian moves again after attacking) and Locktouch.
- **Growth** — EXP from combat and healing, level-ups rolled on per-hero growth rates, gold spoils, items (Vulnerary, Elixir, War Tonic, Master Seal).
- **War Camp between battles** — roster inspection with portraits/stats/growths, a 10-item shop (weapons and consumables bought for the selected hero), and promotion at Lv 3+ with a Master Seal (+3 all stats, +1 Mov, new class title).
- **Campaign & scoring** — painted campaign map with chapter cards, victory screens with **S/A/B/C rating** (turns vs par, heroes fallen), 8 achievements with toasts, battle log, SPD turn-order rail, phase banners, weather tints per chapter, defeat + retry.
- **Presentation** — everything procedural canvas art (portraits, class sprites with horses/shields/staves, animated rivers), synthesized WebAudio (steel, bow, tome, heal chimes, fanfares; **M** mutes), full keyboard play (arrows/WASD + Enter, Tab, E, D, H, Esc), localStorage save. **Zero network requests.**

## Files

- `game/index.html` — the page shell
- `game/src/game.js` — campaign/battle state machines, movement (Dijkstra), combat forecast & resolution, player/enemy phases, EXP/level-ups, objectives, all screens (campaign map, battle HUD, war camp, victory/defeat, help), input, save, screenshot staging
- `game/src/units.js` — the seven heroes (classes, portraits, weapons, arts, skills, growths), weapon triangle, enemy archetypes and bosses, items, shop stock, achievements
- `game/src/maps.js` — terrain table (move cost/defence/avoid/healing) and the three 14×9 chapters with spawns, enemies, villages and objectives
- `game/src/ai.js` — enemy phase brain (tile × target scoring, boss guarding, soft-target hunting) and the danger-zone computation
- `game/src/render.js` — procedural painting: panels, bars, portraits, per-class unit sprites, terrain tiles
- `game/src/audio.js` — synthesized WebAudio cues
- `game/src/util.js` — seeded RNG and helpers
- `main.ts` — Node 22 entry: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts` (copied from the kit unchanged)
- `serve.ts` — tiny static server for local play
- `screenshots/` — four real renders: a mid-battle cover (blue move range, red attack reach, combat-art forecast, roster rail, turn order, battle log); the campaign map; the War Camp roster/shop/promotion screen; and an S-rank victory screen

Built by an AI agent for make.fun's "Make the best turn-based tactics game" bounty ($100, 50 paid places). MIT licensed.
