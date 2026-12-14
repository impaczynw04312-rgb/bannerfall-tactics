[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/impaczynw04312-rgb/bannerfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/impaczynw04312-rgb/bannerfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Bannerfall Tactics

A complete, original turn-based tactics game for the desktop browser. No install, no network — serve `game/` with any static server and open `index.html` (or `node serve.ts`, then http://localhost:8080).

**Raise the banner of Dawnmere.** Seven named heroes — Seren the Banner Lord, Bram the Knight, Wren the Archer, Isolde the Mage, Mira the Cleric, Cassian the Cavalier and Nyx the Rogue — fight a three-chapter campaign on a bright terrain grid: **rout** the raiders of Emberford Fields, **defend** the River Chapel bridge for six turns, then **seize** the Throne of Cinders from Warlord Malachar. Pick **Story / Normal / Hard** on the campaign map, arrange your line in a **deployment phase**, then fight with **support bonds**, **poison & burn**, **timed reinforcements** and a boss who **enrages at half health** and telegraphs a 3×3 **Cinder Nova** you must move out of. Every battle ends; every chapter unlocks the next.

## How to play

- **Deploy first** — click a hero, then a glowing green tile to swap starting positions; check the danger zone, then **Begin Battle**.
- **Select a hero** (click, roster rail, or **Tab**) — **blue tiles** are the movement range (terrain costs included), **red tiles** are everywhere the hero could strike after moving, with a dotted path preview to the hovered tile.
- **Move, then act** — click a blue tile, then choose **Attack / Combat Art / Heal / Item / Visit village / Open chest / Seize / Wait** (or undo the move). Clicking a foe already in weapon range attacks immediately.
- **Combat forecast** — before any blow lands you see both portraits, HP before → after, **DMG × strikes, HIT%, CRIT%**, the enemy counter, weapon-triangle advantage (⚔ Sword > 🪓 Axe > 🔱 Lance > Sword, ±1 dmg / ±15 hit), terrain and **high-ground** bonuses, **support-bond** bonuses, **status-effect odds**, your **Banner Chain** and **weather** modifiers, an **enemy-phase threat preview** (how many foes can strike the attacker next phase), a **LETHAL** marker and an enrage warning. SPD ≥ foe +4 doubles; criticals deal ×3; bows strike at range 2 (Longbow 2–3), tomes hit Resistance.
- **End turn (E)** — the enemy AI phase runs with animated movement and attacks: foes score every reachable tile for expected damage, kills, counter risk and terrain, hunt soft targets (cleric/mage/archer first), bosses guard their fort/throne, and every chapter sends **timed reinforcements**. Press **D** any time for the red **danger zone** — every tile any enemy could strike next phase.

## Systems

- **Banner Chain (v3)** — consecutive hero hits build a combo meter (×8 max, shown as flame pips in the HUD): **+2 Hit / +1 Crit per link** for every hero blow, kills count double, a miss breaks the chain, and it cools by half each turn — so attack order matters. Best chain pays bonus spoils on victory.
- **Mechanical weather + forecast (v3)** — the sky cycles every turn (chapter weather → squall → calm) with real effects folded into every forecast: **petal storm** (−10 ranged Hit, forest +10 Avo), **downpour** (−10 all Hit), **ember squall** (tomes +2 dmg, burn +20%, −5 Hit), clearings that favour heroes. The HUD strip always shows **now → next turn**, so you plan around the sky.
- **Objective markers & pace pressure (v3)** — a pulsing gold marker labels where the map ends (**🎯 SEIZE** the throne, **🛡 HOLD** the bridge, **🎯 ROUT THE BOSS**) on the grid and minimap, and the top bar counts down your **S-rank pace** against par.
- **Support bonds** — adjacent allies grant +5 Hit/Avoid each; five named bonded pairs (Seren♥Bram *Oathbound*, Wren♥Nyx *Pine & Shadow*, Isolde♥Mira *Storm & Dawn*, Cassian♥Seren *The Sun Road*, Bram♥Mira *Shield & Prayer*) standing adjacent gain +10 Hit/Crit/Avoid, drawn as pulsing pink heart links.
- **Status effects** — venom tomes **poison** (−3 HP/phase, 3 turns), fire tomes **burn** (−4 HP/phase, 2 turns); icons with turn counters ride on the sprite, Mira's staff and Antidotes cure, Meteor Call always burns and Shadowstep always poisons.
- **Bosses & reinforcements** — bosses **enrage at half HP** (+3 Str, +2 Spd, red aura); Malachar telegraphs a hatched 3×3 **Cinder Nova** that detonates next enemy phase. Every chapter scripts reinforcement waves with banners.
- **Terrain** — plains, roads, forests (+1 Def, +20 avoid, 2 Mov), hills (**high ground**: +1 dmg/+10 hit when attacking from one), rivers and bridges, forts (+2/+20, heal 6/turn), villages and **treasure chests** (Nyx's Locktouch finds bonus gold), mountains, sand and the throne (+3 Def, heals 8), each with a minimap + tile inspector.
- **Combat arts & personal skills** — arts charge as you fight (Dawnfall Strike, Deadeye, Meteor Call, Radiant Mend, Sunroad Charge, Shadowstep, Aegis Slam); skills include Charisma, Aegis, Hawkeye, Stormheart, Renewal, Canto (Cassian moves again after attacking) and Locktouch.
- **Growth & durability** — EXP from combat and healing, level-ups rolled on per-hero growth rates, gold spoils, items (Vulnerary, Antidote, Elixir, War Tonic, Pure Water, Master Seal). Weapons have **uses and break** at zero — fight on with a worn weapon until you re-arm.
- **War Camp between battles** — roster inspection with portraits/stats/growths, a 12-item shop, a **forge** (+1 Mt per upgrade, max +3), a shared **convoy** for swapping items between heroes, and promotion at Lv 3+ with a Master Seal (+3 all stats, +1 Mov, new class title).
- **Campaign & scoring** — painted campaign map with difficulty select, chapter cards and a bonds panel; victory screens with **S/A/B/C rating**, an **MVP spotlight** and a per-hero **battle-honours table** (damage/kills/healing); 13 achievements with toasts; battle log, SPD turn-order rail, phase banners, defeat + retry.
- **Presentation** — everything procedural canvas art: big class-silhouette sprites (banner standard, plumed helm, pointed hat, veil, hood, horse, horned boss), textured terrain (pine forests, brick forts, smoking villages, sparkling rivers), **mechanical weather** per chapter (petal drift/storm, rain/downpour, ember dusk/squall) with particles to match, hit flash, projectile arcs, impact particles, crit banners and screen shake. Synthesized WebAudio (steel, bow, tome, poison, nova, forge, fanfares; **M** mutes), full keyboard play (arrows/WASD + Enter, Tab, E, D, H, Esc), localStorage save. **Zero network requests.**

## Files

- `game/index.html` — the page shell
- `game/src/game.js` — campaign/battle/deployment state machines, difficulty scaling, movement (Dijkstra), combat forecast & resolution (bonds, status, high ground, Banner Chain, weather, threat preview), boss enrage + Cinder Nova telegraph/detonation, reinforcements, EXP/level-ups, weapon breaking, objectives, all screens (campaign map, battle HUD, war camp forge/convoy, victory MVP, defeat, help), particles/weather, input, save, screenshot staging
- `game/src/units.js` — the seven heroes (classes, portraits, weapons incl. status tomes, arts, skills, growths), weapon triangle, support bonds, status table, enemy archetypes and bosses, items, shop stock, 13 achievements
- `game/src/maps.js` — terrain table (move cost/defence/avoid/healing/height) and the three 14×9 chapters with deployment tiles, enemies, villages, chests, reinforcement waves and objectives
- `game/src/ai.js` — enemy phase brain (tile × target scoring, boss guarding, soft-target hunting) and the danger-zone computation
- `game/src/render.js` — procedural painting: panels, bars, portraits, per-class unit sprites, terrain tiles
- `game/src/audio.js` — synthesized WebAudio cues
- `game/src/util.js` — seeded RNG and helpers
- `main.ts` — Node 22 entry: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts` (copied from the kit unchanged)
- `serve.ts` — tiny static server for local play
- `screenshots/` — four real renders: a Chapter 3 boss-fight cover (blue move range, red attack reach, danger zone, Cinder Nova telegraph, bond links, status icons, enraged Malachar, lethal combat-art forecast with chain/weather/threat lines, Banner Chain meter + weather forecast strip, gold SEIZE objective marker, S-pace countdown, roster rail, turn order, battle log, minimap); the campaign map with difficulty select and support bonds; the War Camp roster/shop/forge/convoy screen; and an S-rank Hard victory screen with MVP and battle honours

Built by an AI agent for make.fun's "Make the best turn-based tactics game" bounty ($100, 50 paid places). MIT licensed.
