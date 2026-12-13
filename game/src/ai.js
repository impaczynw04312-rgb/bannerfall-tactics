// ai.js — enemy phase brain. Each enemy scores every reachable tile × every
// hero it could strike from there: expected damage, kill bonus, counterattack
// risk, terrain defence, and a preference for soft targets (cleric/mage/archer).
// Bosses guard their tile (fort/throne) and only strike what comes in range.
// With nobody in reach, enemies advance toward the nearest hero, preferring
// defensive terrain. Pure scoring — game.js animates the chosen plan.
import { manhattan } from './util.js';

const SOFT = { cleric: 14, mage: 10, archer: 8, rogue: 4, lord: 6 };

export function planEnemy(unit, ctx) {
  const heroes = ctx.units.filter((u) => u.side === 'player' && u.hp > 0);
  if (!heroes.length) return { moveTo: { x: unit.x, y: unit.y }, targetId: null };
  const reach = ctx.reachable(unit); // Map "x,y" -> {x,y,cost}
  const tiles = [...reach.values()];
  let best = null;
  for (const tile of tiles) {
    if (unit.boss && (tile.x !== unit.x || tile.y !== unit.y)) continue;
    const terr = ctx.terrainAt(tile.x, tile.y);
    for (const hero of heroes) {
      const d = manhattan(tile, hero);
      const [lo, hi] = unit.weapon.rng;
      if (d < lo || d > hi) continue;
      const f = ctx.forecast(unit, hero, tile);
      const expected = (f.dmg * f.hit) / 100 * f.strikes;
      const kill = f.dmg * f.strikes >= hero.hp ? 60 + hero.level * 2 : 0;
      const counterRisk = f.counter ? (f.counter.dmg * f.counter.hit) / 100 * f.counter.strikes : 0;
      const score = expected * 3 + kill + (SOFT[hero.cls] || 0) + terr.def * 4 + terr.avo / 10
        - counterRisk * 2.2 - tile.cost * 0.4 + ctx.rng() * 2;
      if (!best || score > best.score) best = { score, moveTo: tile, targetId: hero.id };
    }
  }
  if (best) return best;
  // Nobody in reach: advance on the nearest hero (bosses hold position).
  if (unit.boss) return { moveTo: { x: unit.x, y: unit.y }, targetId: null };
  let bestTile = { x: unit.x, y: unit.y };
  let bestScore = -Infinity;
  for (const tile of tiles) {
    const nearest = Math.min(...heroes.map((h) => manhattan(tile, h)));
    const terr = ctx.terrainAt(tile.x, tile.y);
    const score = -nearest * 10 + terr.def * 5 + terr.avo / 8 - tile.cost * 0.3 + ctx.rng();
    if (score > bestScore) { bestScore = score; bestTile = tile; }
  }
  return { moveTo: bestTile, targetId: null };
}

// Danger-zone helper: every tile any living enemy could strike next phase.
// Used for the red threat overlay (key D) and the staged cover screenshot.
export function dangerZone(ctx) {
  const zone = new Set();
  for (const e of ctx.units.filter((u) => u.side === 'enemy' && u.hp > 0)) {
    const reach = ctx.reachable(e);
    const [lo, hi] = e.weapon.rng;
    for (const t of reach.values()) {
      for (let dx = -hi; dx <= hi; dx++) {
        for (let dy = -hi; dy <= hi; dy++) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (d < lo || d > hi) continue;
          const x = t.x + dx; const y = t.y + dy;
          if (x >= 0 && y >= 0 && x < ctx.w && y < ctx.h) zone.add(`${x},${y}`);
        }
      }
    }
  }
  return zone;
}
