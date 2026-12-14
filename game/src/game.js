// game.js — Bannerfall Tactics v3: campaign map with difficulty select,
// deployment phase, grid battles (movement + attack ranges, danger zone,
// combat forecast with weapon triangle / high ground / support bonds /
// status odds, combat arts, poison & burn, items, terrain, villages, chests,
// forts, seize/defend/rout objectives), boss enrage + telegraphed Cinder
// Nova AoE, timed reinforcements, enemy AI phases, EXP and level-ups, weapon
// durability & breaking, between-battle roster/shop/forge/convoy/promotion,
// victory ratings with MVP + per-hero battle stats, 12 achievements, battle
// log, minimap, turn-order rail, hit flash / projectiles / particles /
// screen shake, mechanical weather with a next-turn forecast (petal storm,
// downpour, ember squall), a Banner Chain combo meter (consecutive hero
// hits stack +Hit/+Crit, a miss breaks it), pulsing objective markers with
// S-rank turn-pace pressure, enemy-phase threat preview in the forecast,
// keyboard + mouse,
// localStorage save and synthesized sound. No network, no assets.
import { mulberry, clamp, manhattan, key, inBounds, fmt, DIRS } from './util.js';
import { WEAPONS, ITEMS, CLASSES, HEROES, ENEMY_TYPES, ENEMY_COLORS, BOSS_COLORS, SHOP, ACHIEVEMENTS, BONDS, STATUS, triangle } from './units.js';
import { TERRAIN, CHAPTERS, CAMPAIGN_NODES } from './maps.js';
import { planEnemy, dangerZone } from './ai.js';
import { rr, panel, text, bar, hpColor, portrait, unitSprite, terrainTile } from './render.js';
import { sfx } from './audio.js';

const W = 1280; const H = 720;
const GX = 206; const GY = 62; const TILE = 56; const GW = 14; const GH = 9;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;
const params = new URLSearchParams(location.search);
const rng = mulberry(Number(params.get('seed')) || 20261214);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- campaign (persistent) state ----------
function freshHero(h) {
  return { id: h.id, level: 1, exp: 0, stats: { ...h.stats }, weaponId: h.weapon,
    items: ['vulnerary', 'antidote'], promoted: false, kills: 0, forge: 0 };
}
export const DIFFICULTIES = {
  story: { label: 'Story', icon: '☀', hp: -3, atk: -2, spd: 0, reward: 0.8, desc: 'gentler foes, 80% gold' },
  normal: { label: 'Normal', icon: '⚔', hp: 0, atk: 0, spd: 0, reward: 1, desc: 'the intended banner' },
  hard: { label: 'Hard', icon: '☠', hp: 4, atk: 2, spd: 1, reward: 1.5, desc: 'tougher foes, 150% gold' },
};
const G = {
  screen: 'campaign', gold: 3000, unlocked: 1, cleared: [], heroes: HEROES.map(freshHero),
  achievements: new Set(), buttons: [], log: [], floaters: [], banner: null,
  battle: null, prepSel: 'seren', help: false, toast: null, stats: { kills: 0, crits: 0, villages: 0 },
  lastVictory: null, hover: null, mouse: { x: 0, y: 0 },
  difficulty: 'normal', convoy: ['vulnerary', 'tonic'], particles: [], projectile: null,
  shakeUntil: 0, critBanner: null,
};
function save() {
  try {
    localStorage.setItem('bannerfall-save-v1', JSON.stringify({
      gold: G.gold, unlocked: G.unlocked, cleared: G.cleared, heroes: G.heroes,
      achievements: [...G.achievements], stats: G.stats,
      difficulty: G.difficulty, convoy: G.convoy,
    }));
  } catch { /* private mode */ }
}
function load() {
  if (params.has('shot') || params.has('seed')) return;
  try {
    const s = JSON.parse(localStorage.getItem('bannerfall-save-v1') || 'null');
    if (!s) return;
    G.gold = s.gold; G.unlocked = s.unlocked; G.cleared = s.cleared;
    G.heroes = s.heroes; G.achievements = new Set(s.achievements); G.stats = s.stats;
    if (s.difficulty && DIFFICULTIES[s.difficulty]) G.difficulty = s.difficulty;
    if (Array.isArray(s.convoy)) G.convoy = s.convoy;
    for (const h of G.heroes) if (h.forge === undefined) h.forge = 0; // v1 saves
  } catch { /* fresh start */ }
}
function unlock(id) {
  if (G.achievements.has(id)) return;
  G.achievements.add(id);
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  G.toast = { text: `🏆 Achievement: ${a.name} — ${a.desc}`, until: performance.now() + 3400 };
  sfx.levelup(); save();
}
function heroDef(id) { return HEROES.find((h) => h.id === id); }
function heroState(id) { return G.heroes.find((h) => h.id === id); }

// ---------- battle setup ----------
function makeUnit(base) {
  return { acted: false, gauge: 40, tonic: 0, resBonus: 0, phaseOff: rng() * 6, animX: 0, animY: 0,
    status: null, enraged: false, flashUntil: 0, battleStats: { dmg: 0, kills: 0, heals: 0 }, ...base };
}
function startChapter(idx, opts = {}) {
  const ch = CHAPTERS[idx];
  const units = [];
  HEROES.forEach((h, i) => {
    const st = heroState(h.id);
    const [x, y] = ch.spawns[i];
    units.push(makeUnit({
      id: h.id, name: h.name, cls: h.cls, side: 'player', x, y, level: st.level, exp: st.exp,
      ...st.stats, maxhp: st.stats.hp, hp: st.stats.hp,
      weapon: { ...WEAPONS[st.weaponId], id: st.weaponId, mt: WEAPONS[st.weaponId].mt + (st.forge || 0),
        forge: st.forge || 0 }, items: [...st.items],
      colors: h.colors, art: h.art, skill: h.skill, title: h.title, promoted: st.promoted,
      mov: CLASSES[h.cls].mov + (st.promoted ? 1 : 0),
    }));
  });
  const diff = DIFFICULTIES[G.difficulty];
  ch.enemies.forEach((e, i) => {
    const t = e.boss ? null : ENEMY_TYPES[e.type];
    const raw = e.stats || t.stats;
    const stats = { ...raw, hp: Math.max(6, raw.hp + diff.hp),
      str: Math.max(0, raw.str + (raw.str ? diff.atk : 0)),
      mag: Math.max(0, raw.mag + (raw.mag ? diff.atk : 0)), spd: raw.spd + diff.spd };
    const wid = e.weapon || t.weapon;
    const cls = e.boss ? (idx === 2 ? 'boss' : t?.cls || 'knight') : t.cls;
    units.push(makeUnit({
      id: `e${idx}-${i}`, name: e.name, cls, side: 'enemy', x: e.x, y: e.y,
      level: idx * 3 + (e.boss ? 8 : 2 + Math.floor(rng() * 3)), exp: 0,
      ...stats, maxhp: stats.hp, hp: stats.hp,
      weapon: { ...WEAPONS[wid], id: wid }, items: [], boss: !!e.boss,
      colors: e.boss ? BOSS_COLORS : ENEMY_COLORS,
      art: { name: '—', desc: '' }, skill: e.boss ? 'Boss: guards this tile, never retreats' : '—',
      title: e.boss ? 'Boss of ' + ch.short : CLASSES[cls].label, expValue: e.exp || t.exp,
      mov: CLASSES[cls].mov,
    }));
  });
  G.battle = {
    idx, ch, units, turn: 1, phase: opts.skipDeploy ? 'player' : 'deploy', mode: 'idle', selectedId: null,
    reachable: new Map(), parents: new Map(), forecast: null, movedFrom: null,
    cursor: { x: ch.spawns[0][0], y: ch.spawns[0][1] }, danger: false,
    villages: JSON.parse(JSON.stringify(ch.villages)),
    chests: JSON.parse(JSON.stringify(ch.chests || {})), fallen: [], cantoUsed: false,
    kills: 0, startedAt: performance.now(), over: false, wavesDone: new Set(),
    telegraph: null, novaCooldown: 0, deployTiles: ch.spawns.map(([x, y]) => ({ x, y })),
    chain: 0, chainBest: 0,
    shrines: (ch.shrines || []).map(([x, y]) => ({ x, y, claimed: false })),
    shrineBlessing: 0, // v4: +1 DMG / +5 Hit for all heroes per claimed shrine
  };
  G.screen = 'battle'; G.particles = []; G.projectile = null; G.critBanner = null;
  G.log = [`⚑ ${ch.name} · ${diff.label} difficulty`, `Objective: ${ch.objective}`, ch.intro];
  if (opts.skipDeploy) {
    showBanner('PLAYER PHASE', `Turn 1 · ${ch.objective}`);
    sfx.phasePlayer();
  } else {
    log('⚑ Deployment: click a hero, then a glowing tile to swap positions. Begin when ready!');
    showBanner('DEPLOYMENT', 'Position your heroes · then Begin Battle');
    sfx.deploy();
  }
}
function beginBattle() {
  const b = B();
  if (!b || b.phase !== 'deploy') return;
  b.phase = 'player'; b.mode = 'idle'; clearSelection();
  showBanner('PLAYER PHASE', `Turn 1 · ${b.ch.objective}`);
  log(`— Turn 1: Player Phase · ${b.ch.objective} —`);
  sfx.phasePlayer();
}
function B() { return G.battle; }
function unitAt(x, y) { return B().units.find((u) => u.hp > 0 && u.x === x && u.y === y); }
function byId(id) { return B().units.find((u) => u.id === id); }
function terrainCode(x, y) { return B().ch.grid[y][x]; }
function terrainAt(x, y) { return TERRAIN[terrainCode(x, y)]; }
function log(s) { G.log.push(s); if (G.log.length > 40) G.log.shift(); }
function showBanner(main, sub) { G.banner = { main, sub, until: performance.now() + 1500 }; }
function floater(x, y, s, color = '#fff', size = 22) {
  G.floaters.push({ x: GX + x * TILE + TILE / 2, y: GY + y * TILE + 8, s, color, size, born: performance.now() });
}
function burst(x, y, color, n = 14, speed = 130) {
  const cx = GX + x * TILE + TILE / 2; const cy = GY + y * TILE + TILE / 2;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2; const v = speed * (0.35 + rng() * 0.85);
    G.particles.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 55,
      born: performance.now(), life: 480 + rng() * 420, color, r: 2 + rng() * 3.4 });
  }
}
// Support bonds: adjacent allies steady each other (+5 Hit/Avoid each, cap
// +15); a named bonded pair standing adjacent adds +10 Hit/+10 Crit/+10 Avoid.
function adjacentAllies(unit) {
  return B().units.filter((u) => u.hp > 0 && u.side === unit.side && u.id !== unit.id
    && manhattan(u, unit) === 1);
}
function activeBond(unit) {
  if (unit.side !== 'player') return null;
  for (const bond of BONDS) {
    const partnerId = bond.a === unit.id ? bond.b : bond.b === unit.id ? bond.a : null;
    if (!partnerId) continue;
    const partner = byId(partnerId);
    if (partner && partner.hp > 0 && manhattan(partner, unit) === 1) return { ...bond, partner };
  }
  return null;
}
function applyStatus(unit, type) {
  if (unit.hp <= 0) return;
  unit.status = { type, turns: STATUS[type].turns };
  floater(unit.x, unit.y, `${STATUS[type].icon} ${STATUS[type].name}!`, STATUS[type].color, 21);
  log(`${STATUS[type].icon} ${unit.name} is afflicted with ${STATUS[type].name} (${STATUS[type].desc}, ${STATUS[type].turns} turns).`);
  burst(unit.x, unit.y, STATUS[type].color, 10, 80);
  if (type === 'poison') sfx.poison(); else sfx.burn();
}
async function tickStatus(side) {
  for (const u of B().units.filter((x) => x.hp > 0 && x.side === side && x.status)) {
    const st = STATUS[u.status.type];
    let dmg = st.tick;
    if (u.side === 'player') dmg = Math.min(dmg, Math.max(0, u.hp - 1)); // poison/burn never finish a hero
    u.hp = Math.max(0, u.hp - dmg); u.flashUntil = performance.now() + 260;
    floater(u.x, u.y, `${st.icon} -${dmg}`, st.color, 21);
    log(`${st.icon} ${u.name} suffers ${dmg} ${st.name} damage (HP ${u.hp}/${u.maxhp}).`);
    burst(u.x, u.y, st.color, 8, 70);
    u.status.turns--;
    if (u.status.turns <= 0) { log(`${u.name} shakes off the ${st.name}.`); u.status = null; }
    if (u.hp <= 0) await onDeath(u, null);
    await sleep(300);
  }
}

// ---------- movement (Dijkstra over terrain costs) ----------
function reachable(unit, movOverride = null) {
  const mov = movOverride ?? unit.mov;
  const dist = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0 }]]);
  const parents = new Map();
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of DIRS) {
      const x = cur.x + dx; const y = cur.y + dy;
      if (!inBounds(x, y, GW, GH)) continue;
      const terr = terrainAt(x, y);
      let cost = terr.cost;
      if (unit.cls === 'cavalier' && terrainCode(x, y) === 'F') cost = 3;
      if (cost >= 99) continue;
      const occ = unitAt(x, y);
      if (occ && occ.side !== unit.side) continue; // cannot pass enemies
      const nc = cur.cost + cost;
      if (nc > mov) continue;
      const k = key(x, y);
      if (!dist.has(k) || nc < dist.get(k).cost) {
        dist.set(k, { x, y, cost: nc });
        parents.set(k, key(cur.x, cur.y));
        queue.push({ x, y, cost: nc });
      }
    }
  }
  // cannot stop on an occupied tile (except own start)
  for (const [k, t] of [...dist]) {
    const occ = unitAt(t.x, t.y);
    if (occ && occ.id !== unit.id) dist.delete(k);
  }
  return { dist, parents };
}
function attackTilesFrom(unit, tiles) {
  const [lo, hi] = unit.weapon.rng;
  const out = new Set();
  for (const t of tiles) {
    for (let dx = -hi; dx <= hi; dx++) for (let dy = -hi; dy <= hi; dy++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d < lo || d > hi) continue;
      const x = t.x + dx; const y = t.y + dy;
      if (inBounds(x, y, GW, GH)) out.add(key(x, y));
    }
  }
  return out;
}

// ---------- combat math ----------
function charismaBonus(unit) {
  if (unit.side !== 'player') return 0;
  const seren = byId('seren');
  return seren && seren.hp > 0 && seren.id !== unit.id && manhattan(unit, seren) <= 2 ? 10 : 0;
}
// ---------- v3: mechanical weather (3-turn cycle, forecast shown in HUD) ----------
// Phase 0 = chapter weather, 1 = squall (harsher), 2 = calm. Effects apply to
// both sides and are folded into every combat forecast, so the player can
// plan around the sky: hold bows in a downpour, loose tomes in an ember squall.
const WEATHER = {
  petal: [
    { icon: '🌸', name: 'Petal drift', desc: 'heroes +5 Hit', heroHit: 5 },
    { icon: '🌪', name: 'Petal storm', desc: 'ranged −10 Hit · forest +10 Avo', rangedHit: -10, forestAvo: 10 },
    { icon: '☀', name: 'Clear skies', desc: 'no weather effect' },
  ],
  rain: [
    { icon: '🌧', name: 'Warm rain', desc: 'bows −10 Hit', bowHit: -10 },
    { icon: '⛈', name: 'Downpour', desc: 'all −10 Hit · forest +10 Avo', allHit: -10, forestAvo: 10 },
    { icon: '🌦', name: 'Clearing', desc: 'heroes +5 Hit', heroHit: 5 },
  ],
  ember: [
    { icon: '🌇', name: 'Ember dusk', desc: 'tomes +1 dmg', tomeDmg: 1 },
    { icon: '🔥', name: 'Ember squall', desc: 'tomes +2 dmg · burn +20% · −5 Hit', tomeDmg: 2, burnBonus: 20, allHit: -5 },
    { icon: '🌙', name: 'Ash calm', desc: 'no weather effect' },
  ],
};
function weatherNow(offset = 0) {
  const b = B();
  const table = WEATHER[b.ch.particles] || WEATHER.petal;
  return table[(((b.turn - 1 + offset) % 3) + 3) % 3];
}
// Pulsing objective marker target: the throne to seize, the bridge to hold,
// or the boss whose rout ends the chapter.
function objectiveTile() {
  const b = B();
  if (b.ch.objectiveType === 'seize') {
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++)
      if (terrainCode(x, y) === 'G') return { x, y, label: '🎯 SEIZE' };
  }
  if (b.ch.objectiveType === 'defend') return { x: 6, y: 4, label: `🛡 HOLD ${b.ch.defendTurns} TURNS` };
  const boss = b.units.find((u) => u.boss && u.hp > 0);
  return boss ? { x: boss.x, y: boss.y, label: '🎯 ROUT THE BOSS' } : null;
}
// Enemy-phase threat preview: how many living foes could strike this unit's
// tile next phase (reachable tile within weapon range; bosses hold position).
function threatCount(unit) {
  let n = 0;
  for (const e of B().units.filter((u) => u.side === 'enemy' && u.hp > 0)) {
    const [lo, hi] = e.weapon.rng;
    const tiles = e.boss ? [e] : [...reachable(e).dist.values()];
    if (tiles.some((t) => { const d = manhattan(t, unit); return d >= lo && d <= hi; })) n++;
  }
  return n;
}
function strikeCalc(att, def, from, art) {
  const tri = triangle(att.weapon.type, def.weapon.type);
  const magic = att.weapon.type === 'tome';
  const wx = weatherNow();
  const chain = att.side === 'player' ? (B().chain || 0) : 0; // Banner Chain bonus
  const blessing = att.side === 'player' ? (B().shrineBlessing || 0) : 0; // War Shrine blessing
  const highGround = terrainCode(from.x, from.y) === 'H';
  let atk = (magic ? att.mag : att.str) + att.weapon.mt + tri + (att.tonic || 0);
  if (art && att.art.dmg) atk += att.art.dmg;
  if (highGround) atk += 1; // height advantage
  atk += blessing; // each claimed shrine sharpens every hero blow
  if (magic && wx.tomeDmg) atk += wx.tomeDmg; // ember sky feeds tomes
  if (att.id === 'isolde' && highGround) atk += 2; // Stormheart
  const terr = terrainAt(def.x, def.y);
  let dmg = atk - ((magic ? def.res + (def.resBonus || 0) : def.def) + terr.def);
  if (def.id === 'bram') dmg -= 3; // Aegis
  dmg = Math.max(0, dmg);
  const attAllies = adjacentAllies(att).length;
  const defAllies = adjacentAllies(def).length;
  const attBond = activeBond(att); const defBond = activeBond(def);
  let avo = def.spd * 2 + terr.avo + Math.min(15, defAllies * 5) + (defBond ? 10 : 0);
  if (def.id === 'nyx' && terrainCode(def.x, def.y) === 'F') avo += 20;
  if (wx.forestAvo && terrainCode(def.x, def.y) === 'F') avo += wx.forestAvo;
  let hit = att.weapon.hit + att.skl * 2 + tri * 15 + charismaBonus(att)
    + Math.min(15, attAllies * 5) + (attBond ? 10 : 0) + (highGround ? 10 : 0) - avo;
  if (att.id === 'wren') hit += 15;
  hit += chain * 2; // Banner Chain: momentum sharpens every hero blow
  hit += blessing * 5; // War Shrine blessing steadies hero aim
  if (wx.allHit) hit += wx.allHit;
  if (wx.rangedHit && att.weapon.rng[1] > 1) hit += wx.rangedHit;
  if (wx.bowHit && att.weapon.type === 'bow') hit += wx.bowHit;
  if (wx.heroHit && att.side === 'player') hit += wx.heroHit;
  if (art && att.art.hit) hit += att.art.hit;
  hit = clamp(Math.round(hit), 0, 100);
  let crit = att.weapon.crit + Math.floor(att.skl / 2) - Math.floor(def.skl / 2) + (attBond ? 10 : 0) + chain;
  if (art && att.art.crit) crit += att.art.crit;
  crit = clamp(crit, 0, 100);
  const strikes = att.spd >= def.spd + 4 ? 2 : 1;
  // status rider: weapon effect, or a hero art (Meteor burns, Shadowstep poisons)
  let status = att.weapon.status ? { type: att.weapon.status, chance: att.weapon.statusChance || 40 } : null;
  if (art && att.id === 'isolde') status = { type: 'burn', chance: 100 };
  if (art && att.id === 'nyx') status = { type: 'poison', chance: 100 };
  if (status && status.type === 'burn' && wx.burnBonus) status = { ...status, chance: Math.min(100, status.chance + wx.burnBonus) };
  return { dmg, hit, crit, strikes, tri, highGround, bond: attBond, allies: attAllies, status, chain, weather: wx, blessing };
}
function forecast(att, def, from = { x: att.x, y: att.y }, art = false) {
  const main = strikeCalc(att, def, from, art);
  const d = manhattan(from, def);
  const [lo, hi] = def.weapon.rng;
  const counter = def.hp > 0 && def.weapon.type !== 'staff' && d >= lo && d <= hi
    ? strikeCalc(def, att, { x: def.x, y: def.y }, false) : null;
  return { ...main, counter, dist: d };
}
function healAmount(unit, art) {
  const base = art ? unit.art.heal || 24 : 10 + unit.mag;
  return Math.round(base * 1.5); // Mira's Renewal staff bonus
}

// ---------- player actions ----------
function selectUnit(u, keepMode = false) {
  const b = B();
  b.selectedId = u.id; b.forecast = null; b.movedFrom = null; b.cantoUsed = false;
  const r = reachable(u);
  b.reachable = r.dist; b.parents = r.parents;
  if (!keepMode) b.mode = 'move';
  b.cursor = { x: u.x, y: u.y };
  sfx.select();
}
function clearSelection() {
  const b = B();
  b.selectedId = null; b.mode = 'idle'; b.reachable = new Map(); b.forecast = null; b.movedFrom = null;
}
async function animateMove(unit, path) {
  for (const step of path) {
    unit.x = step.x; unit.y = step.y; sfx.step();
    await sleep(85);
  }
}
function pathTo(tx, ty) {
  const b = B(); const path = [];
  let k = key(tx, ty);
  while (k && b.parents.has(k)) {
    const [x, y] = k.split(',').map(Number);
    path.unshift({ x, y });
    k = b.parents.get(k);
  }
  return path;
}
async function moveSelected(tx, ty) {
  const b = B(); const u = byId(b.selectedId);
  if (!u || b.animating) return;
  b.movedFrom = { x: u.x, y: u.y };
  b.animating = true;
  await animateMove(u, pathTo(tx, ty));
  b.animating = false;
  b.mode = 'menu';
  b.cursor = { x: u.x, y: u.y };
  log(`${u.name} moves to ${terrainAt(u.x, u.y).name}.`);
}
function targetsInRange(u, side) {
  const [lo, hi] = u.weapon.rng;
  return B().units.filter((t) => t.hp > 0 && t.side === side && t.id !== u.id
    && manhattan(u, t) >= lo && manhattan(u, t) <= hi);
}
function openForecast(att, def, art) {
  const b = B();
  b.forecast = { attId: att.id, defId: def.id, art, calc: forecast(att, def, { x: att.x, y: att.y }, art), threat: threatCount(att) };
  b.mode = 'forecast';
  sfx.cursor();
}
async function resolveCombat(att, def, art) {
  const b = B();
  b.animating = true; b.mode = 'anim';
  const calc = forecast(att, def, { x: att.x, y: att.y }, art);
  if (art) { att.gauge = 0; sfx.art(); floater(att.x, att.y, `✦ ${att.art.name}!`, '#fde68a', 20); await sleep(420); }
  const seq = [];
  seq.push([att, def, calc]);
  if (calc.counter) seq.push([def, att, calc.counter]);
  if (calc.strikes === 2) seq.push([att, def, calc]);
  else if (calc.counter && calc.counter.strikes === 2) seq.push([def, att, calc.counter]);
  for (const [a, d, c] of seq) {
    if (a.hp <= 0 || d.hp <= 0) continue;
    a.animX = Math.sign(d.x - a.x) * 16; a.animY = Math.sign(d.y - a.y) * 16;
    sfx[a.weapon.type] ? sfx[a.weapon.type]() : sfx.sword();
    const ranged = manhattan(a, d) > 1 || ['bow', 'tome'].includes(a.weapon.type);
    if (ranged) { // arrow / spell bolt arcs to the target
      G.projectile = { x1: GX + a.x * TILE + TILE / 2, y1: GY + a.y * TILE + 14,
        x2: GX + d.x * TILE + TILE / 2, y2: GY + d.y * TILE + 22,
        born: performance.now(), dur: 300,
        color: a.weapon.type === 'tome' ? (a.weapon.status === 'poison' ? '#4ade80' : '#c084fc') : '#fde68a',
        icon: a.weapon.type === 'bow' ? '➶' : a.weapon.type === 'tome' ? '✦' : '•' };
      await sleep(300); G.projectile = null;
    } else await sleep(240);
    a.animX = 0; a.animY = 0;
    if (rng() * 100 < c.hit) {
      const crit = rng() * 100 < c.crit;
      const dmg = crit ? c.dmg * 3 : c.dmg;
      d.hp = Math.max(0, d.hp - dmg);
      d.flashUntil = performance.now() + 300;
      a.battleStats.dmg += dmg;
      burst(d.x, d.y, crit ? '#fbbf24' : '#fca5a5', crit ? 26 : 14, crit ? 190 : 130);
      floater(d.x, d.y, crit ? `CRIT ${dmg}!` : `-${dmg}`, crit ? '#fbbf24' : '#ffffff', crit ? 34 : 26);
      if (crit) {
        sfx.crit(); G.shakeUntil = performance.now() + 320;
        G.critBanner = { text: `✦ CRITICAL! ${a.name} — ${dmg} ✦`, until: performance.now() + 950 };
        if (a.side === 'player') { G.stats.crits++; unlock('crit'); }
      } else sfx.hurt();
      log(`${a.name} hits ${d.name} for ${dmg}${crit ? ' (CRITICAL!)' : ''}. ${d.name} HP ${d.hp}/${d.maxhp}.`);
      if (a.side === 'player') { // Banner Chain grows: +1 per hit, +2 per kill (cap ×8)
        b.chain = Math.min(8, (b.chain || 0) + (d.hp <= 0 ? 2 : 1));
        b.chainBest = Math.max(b.chainBest || 0, b.chain);
        if (b.chain >= 2) floater(a.x, a.y, `🔥 Chain ×${b.chain}`, '#fb923c', 19);
        if (b.chain === 4 || b.chain === 8) log(`🔥 Banner Chain ×${b.chain}! Heroes gain +${b.chain * 2} Hit / +${b.chain} Crit — a miss breaks it.`);
        if (b.chain >= 5) unlock('chain');
      }
      a.gauge = clamp(a.gauge + 34, 0, 100); d.gauge = clamp(d.gauge + 22, 0, 100);
      if (c.status && d.hp > 0 && rng() * 100 < c.status.chance) applyStatus(d, c.status.type);
      if (a.weapon.uses > 0) {
        a.weapon.uses--;
        if (a.weapon.uses <= 0) breakWeapon(a);
      }
      if (d.hp <= 0) await onDeath(d, a);
      else maybeEnrage(d);
    } else {
      floater(d.x, d.y, 'MISS', '#bae6fd', 21); sfx.miss();
      log(`${a.name} misses ${d.name} (${c.hit}% hit).`);
      if (a.side === 'player' && b.chain > 0) { log(`💨 The Banner Chain ×${b.chain} breaks on the miss!`); b.chain = 0; }
    }
    await sleep(330);
  }
  b.animating = false;
  if (att.side === 'player' && att.hp > 0) gainExp(att, def.hp <= 0 ? (def.expValue || 30) : 12);
  if (def.side === 'player' && def.hp > 0 && calc.counter) gainExp(def, att.hp <= 0 ? 30 : 8);
}
function breakWeapon(unit) {
  const old = unit.weapon;
  unit.weapon = { name: `Worn ${old.type}`, type: old.type, mt: 2, hit: 70, crit: 0,
    rng: [old.rng[0], old.rng[0]], uses: 99, id: old.id, forge: 0, broken: true };
  floater(unit.x, unit.y, '⚔ Weapon broke!', '#fca5a5', 19);
  log(`⚔ ${unit.name}'s ${old.name} breaks! Fighting on with a worn ${old.type} (Mt 2) — buy or forge a replacement at the War Camp.`);
  sfx.cancel();
}
function maybeEnrage(unit) {
  if (!unit.boss || unit.enraged || unit.hp <= 0 || unit.hp > unit.maxhp / 2) return;
  unit.enraged = true;
  unit.str += 3; unit.mag += 2; unit.spd += 2;
  showBanner(`${unit.name} ENRAGED!`, '+3 Str · +2 Spd — finish them fast!');
  log(`♛ ${unit.name} is ENRAGED at half health: +3 Str, +2 Mag, +2 Spd!`);
  burst(unit.x, unit.y, '#ef4444', 30, 200);
  G.shakeUntil = performance.now() + 380;
  sfx.enrage();
}
async function onDeath(unit, killer) {
  sfx.death();
  floater(unit.x, unit.y, unit.side === 'enemy' ? '💀 Defeated!' : '✚ Fallen!', '#fca5a5', 20);
  log(unit.side === 'enemy' ? `☠ ${unit.name} is defeated!` : `✚ ${unit.name} has fallen and retreats!`);
  burst(unit.x, unit.y, unit.side === 'enemy' ? '#f87171' : '#93c5fd', 30, 180);
  if (killer) {
    killer.battleStats.kills++;
    if (killer.side === 'player' && activeBond(killer)) unlock('bond');
    if (unit.boss && unit.enraged && killer.side === 'player') unlock('dragonslayer');
  }
  if (unit.side === 'enemy') {
    B().kills++; G.stats.kills++;
    const gold = unit.boss ? 1000 : 120 + Math.floor(rng() * 120);
    G.gold += gold; log(`💰 +${gold} gold spoils.`);
    if (G.stats.kills === 1) unlock('first-blood');
  } else {
    B().fallen.push(unit.id);
  }
  await sleep(420);
}
function gainExp(unit, amount) {
  if (unit.side !== 'player' || unit.hp <= 0) return;
  unit.exp += amount;
  log(`✨ ${unit.name} +${amount} EXP (${unit.exp}/100).`);
  while (unit.exp >= 100) {
    unit.exp -= 100; unit.level++;
    const h = heroDef(unit.id); const ups = [];
    for (const stat of ['hp', 'str', 'mag', 'skl', 'spd', 'def', 'res']) {
      if (rng() * 100 < h.growths[stat]) {
        unit[stat]++; if (stat === 'hp') { unit.maxhp++; unit.hp++; }
        ups.push(stat.toUpperCase());
      }
    }
    if (!ups.length) { unit.hp++; unit.maxhp++; ups.push('HP'); }
    floater(unit.x, unit.y, `LEVEL UP! Lv ${unit.level}`, '#fde68a', 24);
    log(`⬆ ${unit.name} reached Lv ${unit.level}! ${ups.join(' · ')} up!`);
    sfx.levelup();
    if (unit.level >= 5) unlock('level5');
  }
}
async function finishUnit(u) {
  const b = B();
  // Cassian's Canto: after attacking he may move again at half Mov.
  if (u.id === 'cassian' && !b.cantoUsed && u.hp > 0 && b.mode !== 'canto') {
    b.cantoUsed = true; b.mode = 'canto'; b.selectedId = u.id; b.forecast = null;
    const r = reachable(u, Math.ceil(u.mov / 2));
    b.reachable = r.dist; b.parents = r.parents;
    log('🐎 Canto! Cassian may move again (click a blue tile or Wait).');
    return;
  }
  u.acted = true;
  clearSelection();
  if (checkEnd()) return;
  const left = b.units.filter((x) => x.side === 'player' && x.hp > 0 && !x.acted);
  if (!left.length) { showBanner('ALL HEROES ACTED', 'Press E or End Turn'); log('All heroes have acted — end the turn (E).'); }
}
async function doAttack(art) {
  const b = B(); const f = b.forecast;
  const att = byId(f.attId); const def = byId(f.defId);
  b.forecast = null;
  await resolveCombat(att, def, art);
  if (!checkEnd()) await finishUnit(att);
}
async function doHeal(target, art) {
  const b = B(); const mira = byId(b.selectedId);
  b.animating = true; b.mode = 'anim';
  if (art) mira.gauge = 0;
  const amt = Math.min(healAmount(mira, art), target.maxhp - target.hp);
  target.hp += amt; sfx.heal();
  mira.battleStats.heals += amt;
  burst(target.x, target.y, '#86efac', 16, 90);
  floater(target.x, target.y, `+${amt} HP ✚`, '#86efac', 24);
  log(`✚ Mira heals ${target.name} for ${amt} HP (${target.hp}/${target.maxhp}).`);
  if (target.status) { log(`✚ The staff light burns away ${target.name}'s ${STATUS[target.status.type].name}.`); target.status = null; }
  if (mira.weapon.uses > 0) mira.weapon.uses--;
  await sleep(480); b.animating = false;
  gainExp(mira, 18);
  await finishUnit(mira);
}
async function useItem(u, itemId) {
  const item = ITEMS[itemId];
  const idx = u.items.indexOf(itemId);
  if (idx < 0) return;
  if (item.cure && u.status) {
    log(`${u.name} uses ${item.name}: ${STATUS[u.status.type].name} cured!`);
    u.status = null;
  }
  if (item.heal) {
    const amt = Math.min(item.heal, u.maxhp - u.hp);
    u.hp += amt; floater(u.x, u.y, `+${amt} HP`, '#86efac', 22); sfx.heal();
    log(`${u.name} uses ${item.name}: +${amt} HP.`);
  } else if (item.res) {
    u.resBonus = (u.resBonus || 0) + item.res;
    floater(u.x, u.y, `+${item.res} RES!`, '#93c5fd', 20); sfx.confirm();
    log(`${u.name} drinks Pure Water: +${item.res} Res this chapter.`);
  } else if (itemId === 'tonic') {
    u.tonic = 4; floater(u.x, u.y, '+4 STR/MAG!', '#fde68a', 20); sfx.confirm();
    log(`${u.name} drinks a War Tonic: +4 Str/Mag this chapter.`);
  }
  u.items.splice(idx, 1);
  await finishUnit(u);
}
async function visitVillage(u) {
  const b = B(); const k = key(u.x, u.y);
  const v = b.villages[k];
  if (!v) return;
  delete b.villages[k];
  G.gold += v.gold;
  if (v.item && u.items.length < 4) u.items.push(v.item);
  G.stats.villages++; unlock('village'); sfx.coin();
  floater(u.x, u.y, `+${v.gold} gold!`, '#fde68a', 22);
  log(`🏠 Village: ${v.text} (+${v.gold} gold${v.item ? `, ${ITEMS[v.item].name}` : ''})`);
  await finishUnit(u);
}
async function openChest(u) {
  const b = B(); const k = key(u.x, u.y);
  const chest = b.chests[k];
  if (!chest) return;
  delete b.chests[k];
  const bonus = u.id === 'nyx' ? 300 : 0; // Locktouch finds the false bottom
  G.gold += chest.gold + bonus;
  if (chest.item && u.items.length < 4) u.items.push(chest.item);
  sfx.chest(); burst(u.x, u.y, '#fbbf24', 24, 150);
  floater(u.x, u.y, `+${chest.gold + bonus} gold!`, '#fde68a', 22);
  log(`✦ Chest opened: +${chest.gold + bonus} gold${bonus ? ' (Locktouch bonus +300)' : ''}${chest.item ? `, ${ITEMS[chest.item].name}` : ''}.`);
  await finishUnit(u);
}
// v4 War Shrines: two capturable shrines per chapter. A hero standing on an
// unclaimed shrine claims it as their action: every hero gains a permanent
// chapter blessing (+1 DMG / +5 Hit, stacking to x2), the claimant is healed
// 12 HP and the shrine yields 250 gold in offerings. Foes cannot claim —
// but a foe standing on a shrine blocks the claim until driven off.
async function claimShrine(u) {
  const b = B();
  const shrine = b.shrines.find((s) => s.x === u.x && s.y === u.y && !s.claimed);
  if (!shrine) return;
  shrine.claimed = true;
  b.shrineBlessing = (b.shrineBlessing || 0) + 1;
  const healed = Math.min(12, u.maxhp - u.hp);
  u.hp += healed;
  G.gold += 250;
  sfx.heal(); sfx.coin();
  burst(u.x, u.y, '#fbbf24', 26, 160);
  floater(u.x, u.y, `⛩ BLESSING ×${b.shrineBlessing}!`, '#fde68a', 24);
  log(`⛩ ${u.name} claims the War Shrine! All heroes +1 DMG / +5 Hit (blessing ×${b.shrineBlessing}), +250 gold${healed ? `, ${u.name} +${healed} HP` : ''}.`);
  await finishUnit(u);
}
function checkEnd() {
  const b = B();
  if (!b || b.over) return true;
  const enemies = b.units.filter((u) => u.side === 'enemy' && u.hp > 0);
  const seren = byId('seren');
  if (seren.hp <= 0 || !b.units.some((u) => u.side === 'player' && u.hp > 0)) { defeat(); return true; }
  if (!enemies.length) { victory('Rout complete — every enemy defeated!'); return true; }
  return false;
}
function syncHeroesBack() {
  for (const u of B().units.filter((x) => x.side === 'player')) {
    const st = heroState(u.id);
    st.level = u.level; st.exp = u.exp;
    st.stats = { hp: u.maxhp, str: u.str, mag: u.mag, skl: u.skl, spd: u.spd, def: u.def, res: u.res };
    st.items = [...u.items];
    st.weaponId = u.weapon.id;
    st.forge = u.weapon.broken ? 0 : (u.weapon.forge || 0);
  }
}
function victory(reason) {
  const b = B(); b.over = true;
  syncHeroesBack();
  const reward = Math.round(b.ch.reward * DIFFICULTIES[G.difficulty].reward) + (b.chainBest || 0) * 25; // chain spoils
  G.gold += reward;
  if (G.difficulty === 'hard') unlock('hard');
  const heroStats = b.units.filter((u) => u.side === 'player').map((u) => ({
    id: u.id, name: u.name, level: u.level, dmg: u.battleStats.dmg,
    kills: u.battleStats.kills, heals: u.battleStats.heals, fallen: u.hp <= 0,
    score: u.battleStats.dmg + u.battleStats.kills * 18 + u.battleStats.heals,
  })).sort((a, z) => z.score - a.score);
  if (!G.cleared.includes(b.idx)) G.cleared.push(b.idx);
  G.unlocked = Math.max(G.unlocked, Math.min(3, b.idx + 2));
  const score = (b.turn <= b.ch.par ? 2 : b.turn <= b.ch.par + 3 ? 1 : 0) + (b.fallen.length === 0 ? 2 : b.fallen.length === 1 ? 1 : 0);
  const rating = ['C', 'C', 'B', 'A', 'S'][score];
  G.lastVictory = { idx: b.idx, reason, reward, rating, turns: b.turn, fallen: [...b.fallen], kills: b.kills, heroStats, mvp: heroStats[0], difficulty: G.difficulty, chainBest: b.chainBest || 0 };
  if (!b.fallen.length) unlock('rout');
  if (b.turn <= 6) unlock('swift');
  if (G.cleared.length >= 3) unlock('campaign');
  log(`🏆 VICTORY! ${reason} +${reward} gold. Rating ${rating}.`);
  sfx.victory(); save();
  setTimeout(() => { G.screen = 'victory'; }, 900);
}
function defeat() {
  B().over = true;
  log('💀 The banner falls… Seren has been defeated.');
  sfx.defeat();
  setTimeout(() => { G.screen = 'defeat'; }, 900);
}
function spawnReinforcement(x, y, type, name) {
  if (unitAt(x, y)) return false;
  const t = ENEMY_TYPES[type]; const diff = DIFFICULTIES[G.difficulty];
  const stats = { ...t.stats, hp: t.stats.hp + diff.hp, str: t.stats.str + (t.stats.str ? diff.atk : 0),
    mag: t.stats.mag + (t.stats.mag ? diff.atk : 0), spd: t.stats.spd + diff.spd };
  B().units.push(makeUnit({
    id: `reinf-${B().turn}-${x}-${y}`, name, cls: t.cls, side: 'enemy', x, y, level: 4 + B().idx * 2, exp: 0,
    ...stats, maxhp: stats.hp, hp: stats.hp, weapon: { ...WEAPONS[t.weapon], id: t.weapon },
    items: [], colors: ENEMY_COLORS, art: { name: '—', desc: '' }, skill: '—',
    title: CLASSES[t.cls].label, expValue: t.exp, mov: CLASSES[t.cls].mov,
  }));
  burst(x, y, '#f87171', 16, 120);
  return true;
}
// Malachar's Cinder Nova: telegraphs a 3×3 blast at the end of his phase;
// it detonates at the start of the next enemy phase. Move out or burn.
function telegraphNova(boss) {
  const b = B();
  const heroes = b.units.filter((u) => u.side === 'player' && u.hp > 0);
  if (!heroes.length) return;
  // aim at the tile whose 3×3 catches the most heroes (ties: nearest the boss)
  let best = null;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const caught = heroes.filter((h) => Math.abs(h.x - x) <= 1 && Math.abs(h.y - y) <= 1).length;
    const score = caught * 100 - manhattan({ x, y }, boss);
    if (caught && (!best || score > best.score)) best = { x, y, score, caught };
  }
  if (!best) return;
  const tiles = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = best.x + dx; const y = best.y + dy;
    if (inBounds(x, y, GW, GH)) tiles.push({ x, y });
  }
  b.telegraph = { tiles, cx: best.x, cy: best.y };
  b.novaCooldown = 2;
  showBanner('⚠ CINDER NOVA INCOMING!', 'Red tiles detonate next enemy phase — MOVE OUT!');
  log(`⚠ ${boss.name} raises the cinder brand — a 3×3 Cinder Nova will detonate on the red tiles next enemy phase!`);
  sfx.novaWarn();
}
async function detonateNova() {
  const b = B();
  if (!b.telegraph) return;
  const tiles = b.telegraph.tiles;
  b.telegraph = null;
  sfx.novaBoom(); G.shakeUntil = performance.now() + 520;
  showBanner('☄ CINDER NOVA!', 'The marked tiles erupt');
  for (const t of tiles) burst(t.x, t.y, '#f97316', 12, 170);
  for (const t of tiles) burst(t.x, t.y, '#fbbf24', 7, 120);
  await sleep(520);
  for (const u of b.units.filter((x) => x.side === 'player' && x.hp > 0
    && tiles.some((t) => t.x === x.x && t.y === x.y))) {
    const dmg = Math.max(4, 14 - Math.floor((u.res + (u.resBonus || 0)) / 2));
    u.hp = Math.max(0, u.hp - dmg); u.flashUntil = performance.now() + 320;
    floater(u.x, u.y, `☄ -${dmg}`, '#fb923c', 26);
    log(`☄ Cinder Nova blasts ${u.name} for ${dmg} (HP ${u.hp}/${u.maxhp})!`);
    if (u.hp > 0 && rng() < 0.6) applyStatus(u, 'burn');
    if (u.hp <= 0) await onDeath(u, null);
  }
  await sleep(420);
}
async function endTurn() {
  const b = B();
  if (b.phase !== 'player' || b.animating || b.over) return;
  clearSelection();
  b.phase = 'enemy'; b.mode = 'anim'; b.animating = true;
  showBanner('ENEMY PHASE', `Turn ${b.turn} · ${b.ch.short}`);
  sfx.phaseEnemy();
  await sleep(1100);
  await detonateNova();
  if (!b.over && checkEnd()) { b.animating = false; return; }
  await tickStatus('enemy');
  if (!b.over && checkEnd()) { b.animating = false; return; }
  const ctxAi = {
    units: b.units, w: GW, h: GH, rng,
    reachable: (u) => reachable(u).dist,
    terrainAt, forecast: (a, d, from) => forecast(a, d, from, false),
  };
  for (const e of b.units.filter((u) => u.side === 'enemy' && u.hp > 0)) {
    if (b.over) break;
    const plan = planEnemy(e, ctxAi);
    if (plan.moveTo.x !== e.x || plan.moveTo.y !== e.y) {
      const r = reachable(e);
      const parents = r.parents; const path = [];
      let k = key(plan.moveTo.x, plan.moveTo.y);
      while (k && parents.has(k)) { const [x, y] = k.split(',').map(Number); path.unshift({ x, y }); k = parents.get(k); }
      await animateMove(e, path);
    }
    if (plan.targetId) {
      const target = byId(plan.targetId);
      if (target && target.hp > 0) {
        log(`⚔ ${e.name} attacks ${target.name}!`);
        await resolveCombat(e, target, false);
        if (checkEnd()) break;
      }
    }
    await sleep(140);
  }
  b.animating = false;
  if (b.over) return;
  // boss telegraphs the next nova (enraged, or from turn 3 in the finale)
  if (b.ch.bossNova && !b.telegraph && b.novaCooldown <= 0) {
    const boss = b.units.find((u) => u.boss && u.hp > 0);
    if (boss && (boss.enraged || b.turn >= 2)) telegraphNova(boss);
  }
  if (b.novaCooldown > 0) b.novaCooldown--;
  // ---- next player turn ----
  b.turn++;
  if (b.ch.objectiveType === 'defend' && b.turn > b.ch.defendTurns) {
    victory(`The dawn bell rings — the chapel held for ${b.ch.defendTurns} turns!`);
    return;
  }
  for (const wave of b.ch.reinforcements || []) {
    if (wave.turn === b.turn && !b.wavesDone.has(wave.turn)) {
      b.wavesDone.add(wave.turn);
      let arrived = 0;
      for (const [x, y, type, name] of wave.units) if (spawnReinforcement(x, y, type, name)) arrived++;
      if (arrived) {
        log(`⚠ Enemy reinforcements arrive (${arrived})! Check the danger zone (D).`);
        showBanner('REINFORCEMENTS!', `${arrived} enemy forces join the battle`);
        sfx.phaseEnemy();
        await sleep(650);
      }
    }
  }
  b.phase = 'player'; b.mode = 'idle';
  b.chain = Math.floor((b.chain || 0) / 2); // momentum cools between turns
  const wxNow = weatherNow(); const wxNext = weatherNow(1);
  log(`${wxNow.icon} Weather: ${wxNow.name} (${wxNow.desc}). Next turn: ${wxNext.icon} ${wxNext.name}.`);
  for (const u of b.units.filter((x) => x.hp > 0)) {
    u.acted = false;
    const terr = terrainAt(u.x, u.y);
    if (terr.heal && u.hp < u.maxhp) {
      const amt = Math.min(terr.heal, u.maxhp - u.hp);
      u.hp += amt; floater(u.x, u.y, `+${amt} ${terr.name}`, '#86efac', 16);
    }
    if (u.id === 'mira' && u.hp < u.maxhp) u.hp = Math.min(u.maxhp, u.hp + 5);
  }
  await tickStatus('player');
  if (b.over || checkEnd()) return;
  showBanner('PLAYER PHASE', `Turn ${b.turn} · ${b.ch.objective}`);
  sfx.phasePlayer();
  log(`— Turn ${b.turn}: Player Phase —`);
}

// ---------- shared UI ----------
function button(x, y, w, h, label, action, opts = {}) {
  G.buttons.push({ x, y, w, h, label, action, disabled: !!opts.disabled });
  const hover = !opts.disabled && G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.save();
  if (opts.disabled) ctx.globalAlpha = 0.45;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, opts.color ? opts.color[0] : hover ? '#fde68a' : '#fff7ed');
  g.addColorStop(1, opts.color ? opts.color[1] : hover ? '#fbbf24' : '#fed7aa');
  rr(ctx, x, y, w, h, 8); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.8; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 0.5, opts.size || 15, opts.fg || '#451a03', '700', 'center');
  ctx.restore();
}
function wrap(s, x, y, maxW, size, color, lh = size + 5, weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  const words = s.split(' '); let line = ''; let yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { text(ctx, line, x, yy, size, color, weight); line = ''; yy += lh; }
    line += w + ' ';
  }
  if (line) text(ctx, line.trim(), x, yy, size, color, weight);
  return yy + lh;
}
function skyBg(top = '#7dd3fc', mid = '#bae6fd', bot = '#fef3c7') {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, bot);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun + clouds
  ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(1170, 78, 42, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(253,224,71,0.35)'; ctx.beginPath(); ctx.arc(1170, 78, 62, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [cx, cy, s] of [[180, 70, 1], [520, 46, 0.8], [880, 88, 1.1], [340, 120, 0.6]]) {
    for (const [dx, dy, r] of [[0, 0, 30], [34, 6, 24], [-34, 8, 22], [8, -14, 24]]) {
      ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, r * s, 0, 7); ctx.fill();
    }
  }
}
function statGrid(u, x, y, w) {
  const stats = [['HP', `${u.hp}/${u.maxhp}`], ['STR', u.str], ['MAG', u.mag], ['SKL', u.skl],
    ['SPD', u.spd], ['DEF', u.def], ['RES', u.res], ['MOV', u.mov]];
  const cw = w / 4;
  stats.forEach(([label, v], i) => {
    const cx = x + (i % 4) * cw; const cy = y + Math.floor(i / 4) * 30;
    rr(ctx, cx + 2, cy, cw - 4, 26, 5);
    ctx.fillStyle = i === 0 ? '#dcfce7' : '#fff7ed'; ctx.fill();
    ctx.strokeStyle = 'rgba(146,64,14,0.4)'; ctx.stroke();
    text(ctx, label, cx + 8, cy + 13, 10.5, '#92400e', '800', 'left', 'Arial');
    text(ctx, String(v), cx + cw - 8, cy + 13, 14, '#292524', '800', 'right', 'Arial');
  });
  return y + 64;
}
function unitCard(u, x, y, w, h, opts = {}) {
  panel(ctx, x, y, w, h, opts.fill || 'rgba(255,251,235,0.97)');
  portrait(ctx, u, x + 8, y + 8, 62, 76);
  text(ctx, `${u.name}`, x + 78, y + 20, 19, '#292524', '800');
  text(ctx, `${CLASSES[u.cls].icon} ${u.promoted ? CLASSES[u.cls].promo : CLASSES[u.cls].label} · Lv ${u.level}`, x + 78, y + 40, 12.5, '#92400e', '700');
  bar(ctx, x + 78, y + 50, w - 90, 11, u.hp / u.maxhp, hpColor(u.hp / u.maxhp));
  text(ctx, `HP ${u.hp}/${u.maxhp}`, x + 82, y + 55.5, 10, '#fff', '800', 'left', 'Arial');
  bar(ctx, x + 78, y + 66, w - 170, 8, u.exp / 100, '#a78bfa');
  text(ctx, `EXP ${u.exp}/100`, x + w - 12, y + 70, 10.5, '#57534e', '700', 'right', 'Arial');
  let yy = statGrid(u, x + 8, y + 92, w - 16);
  text(ctx, `⚔ ${u.weapon.name}${u.weapon.forge ? ' +' + u.weapon.forge + ' forged' : ''}  Mt ${u.weapon.mt} · Hit ${u.weapon.hit} · Crit ${u.weapon.crit} · Rng ${u.weapon.rng[0]}${u.weapon.rng[1] > u.weapon.rng[0] ? '–' + u.weapon.rng[1] : ''} · ${u.weapon.uses} uses${u.weapon.uses <= 5 ? ' ⚠' : ''}${u.weapon.status ? ` · ${STATUS[u.weapon.status].icon} ${STATUS[u.weapon.status].name} ${u.weapon.statusChance}%` : ''}`, x + 10, yy + 10, 12, u.weapon.uses <= 5 ? '#b91c1c' : '#7c2d12', '700');
  yy += 24;
  if (u.art && u.art.name !== '—') {
    text(ctx, `✦ Art: ${u.art.name}`, x + 10, yy + 6, 12.5, '#7c3aed', '800');
    bar(ctx, x + 150, yy, w - 205, 10, u.gauge / 100, u.gauge >= 100 ? '#f59e0b' : '#a78bfa');
    text(ctx, u.gauge >= 100 ? 'READY!' : `${Math.floor(u.gauge)}%`, x + w - 12, yy + 5, 10, '#7c3aed', '800', 'right', 'Arial');
    yy += 20;
    yy = wrap(u.skill, x + 10, yy + 4, w - 20, 11.5, '#57534e', 15);
  }
  if (u.items && u.items.length) text(ctx, `🎒 ${u.items.map((i) => ITEMS[i].name).join(' · ')}`, x + 10, yy + 6, 11.5, '#365314', '700');
  yy += 18;
  if (u.status) {
    text(ctx, `${STATUS[u.status.type].icon} ${STATUS[u.status.type].name} — ${STATUS[u.status.type].desc} (${u.status.turns} turns left; heal/antidote cures)`,
      x + 10, yy + 4, 11.5, STATUS[u.status.type].color, '800');
    yy += 17;
  }
  if (G.screen === 'battle' && B() && u.side === 'player' && byId(u.id)) {
    const bond = activeBond(u);
    if (bond) {
      text(ctx, `♥ Bond active: ${bond.name} with ${bond.partner.name} (+10 Hit/Crit/Avoid)`, x + 10, yy + 4, 11.5, '#db2777', '800');
      yy += 17;
    }
  }
  return yy;
}

// ---------- battle rendering ----------
function drawBattle(t) {
  const b = B(); const ch = b.ch;
  skyBg('#38bdf8', '#a5e3fc', '#fef3c7');
  // distant hills behind the board
  ctx.fillStyle = '#4ade80';
  ctx.beginPath(); ctx.moveTo(0, 120);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 92 + Math.sin(x / 170) * 26);
  ctx.lineTo(W, 140); ctx.lineTo(0, 140); ctx.closePath(); ctx.fill();
  // top bar
  panel(ctx, 8, 6, W - 16, 50, 'rgba(69,26,3,0.92)', '#fbbf24');
  text(ctx, '⚑ BANNERFALL TACTICS', 20, 31, 21, '#fde68a', '800');
  text(ctx, ch.name, 330, 22, 16, '#fff7ed', '800');
  const pace = b.turn <= ch.par ? `⏳ S-pace ≤${ch.par} · ${ch.par - b.turn + 1} left` : b.turn <= ch.par + 3 ? '⏳ rating slipping…' : '⏳ par long gone';
  const shrinesClaimed = b.shrines.filter((s) => s.claimed).length;
  text(ctx, `🎯 ${ch.objective}  ·  ${pace}  ·  ⛩ ${shrinesClaimed}/${b.shrines.length}`, 330, 42, 12, '#fed7aa', '600');
  const enemiesLeft = b.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
  const heroesLeft = b.units.filter((u) => u.side === 'player' && u.hp > 0).length;
  text(ctx, `Turn ${b.turn}`, 782, 22, 17, '#fff', '800', 'center');
  text(ctx, `🦸 ${heroesLeft} heroes · ☠ ${enemiesLeft} foes · 💰 ${fmt(G.gold)}g`, 782, 42, 12.5, '#fed7aa', '700', 'center');
  const phaseCol = b.phase === 'player' ? ['#2563eb', '#1d4ed8'] : b.phase === 'deploy' ? ['#16a34a', '#15803d'] : ['#dc2626', '#991b1b'];
  button(918, 13, 150, 36, b.phase === 'player' ? '🔵 PLAYER PHASE' : b.phase === 'deploy' ? '⚑ DEPLOYMENT' : '🔴 ENEMY PHASE', () => {}, { color: phaseCol, fg: '#fff', size: 14 });
  if (b.phase === 'deploy') button(1076, 13, 88, 36, '⚔ Begin!', () => beginBattle(), { color: ['#4ade80', '#16a34a'], fg: '#fff', size: 14 });
  else button(1076, 13, 88, 36, '⏭ End (E)', () => endTurn(), { disabled: b.phase !== 'player' || b.animating, size: 13.5 });
  button(1170, 13, 44, 36, b.danger ? '⚠✓' : '⚠', () => { b.danger = !b.danger; }, { size: 15 });
  button(1220, 13, 44, 36, sfx.muted ? '🔇' : '🔊', () => sfx.toggleMute(), { size: 15 });

  // left roster rail (turn order by SPD, acted dimmed)
  panel(ctx, 8, GY, 190, 504, 'rgba(255,251,235,0.95)');
  text(ctx, '🦸 HEROES · SPD order', 18, GY + 18, 13.5, '#451a03', '800');
  const roster = b.units.filter((u) => u.side === 'player').sort((a, z) => z.spd - a.spd);
  roster.forEach((u, i) => {
    const y = GY + 30 + i * 67;
    const sel = b.selectedId === u.id;
    rr(ctx, 14, y, 178, 62, 8);
    ctx.fillStyle = u.hp <= 0 ? '#d6d3d1' : sel ? '#bfdbfe' : u.acted ? '#e7e5e4' : '#ffffff';
    ctx.fill(); ctx.strokeStyle = sel ? '#2563eb' : 'rgba(146,64,14,0.45)'; ctx.lineWidth = sel ? 2.6 : 1.2; ctx.stroke();
    portrait(ctx, u, 18, y + 6, 42, 50);
    text(ctx, `${u.name} Lv${u.level}`, 66, y + 14, 14.5, '#292524', '800');
    text(ctx, `${CLASSES[u.cls].icon} ${CLASSES[u.cls].label} · SPD ${u.spd}`, 66, y + 30, 10.5, '#92400e', '700');
    bar(ctx, 66, y + 38, 118, 9, Math.max(0, u.hp / u.maxhp), hpColor(u.hp / u.maxhp));
    const bond = u.hp > 0 ? activeBond(u) : null;
    text(ctx, u.hp <= 0 ? 'FALLEN' : u.status ? `${STATUS[u.status.type].icon} ${STATUS[u.status.type].name} ${u.status.turns}` : u.acted ? '✓ acted' : '● ready',
      66, y + 55, 10, u.hp <= 0 ? '#991b1b' : u.status ? STATUS[u.status.type].color : u.acted ? '#78716c' : '#15803d', '800', 'left', 'Arial');
    if (bond) text(ctx, '♥ bond', 186, y + 14, 10, '#db2777', '800', 'right');
    bar(ctx, 122, y + 50, 62, 7, u.gauge / 100, '#a78bfa');
    G.buttons.push({ x: 14, y, w: 178, h: 62, action: () => {
      if (b.phase === 'deploy' && u.hp > 0) { b.selectedId = u.id; sfx.select(); }
      else if (b.phase === 'player' && !b.animating && u.hp > 0 && !u.acted) selectUnit(u);
    } });
  });

  // grid frame + terrain
  ctx.save();
  ctx.shadowColor = 'rgba(60,30,0,0.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
  rr(ctx, GX - 6, GY - 6, GW * TILE + 12, GH * TILE + 12, 12);
  ctx.fillStyle = '#78350f'; ctx.fill(); ctx.restore();
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    terrainTile(ctx, terrainCode(x, y), GX + x * TILE, GY + y * TILE, TILE, x, y, t);
  }
  ctx.fillStyle = ch.tint; ctx.fillRect(GX, GY, GW * TILE, GH * TILE);
  if (b.phase === 'deploy') { // glowing deployment tiles
    for (const tile of b.deployTiles) {
      const pulse = 0.35 + Math.sin(t / 240) * 0.14;
      ctx.fillStyle = `rgba(34,197,94,${pulse})`;
      ctx.fillRect(GX + tile.x * TILE + 2, GY + tile.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 2.6;
      ctx.strokeRect(GX + tile.x * TILE + 3, GY + tile.y * TILE + 3, TILE - 6, TILE - 6);
      text(ctx, '⚑', GX + tile.x * TILE + TILE - 11, GY + tile.y * TILE + 12, 14, '#14532d', '800', 'center');
    }
  }
  if (b.telegraph) { // Cinder Nova blast zone — pulsing, hatched, unmissable
    const pulse = 0.34 + Math.sin(t / 150) * 0.16;
    for (const tile of b.telegraph.tiles) {
      ctx.fillStyle = `rgba(220,38,38,${pulse})`;
      ctx.fillRect(GX + tile.x * TILE + 1, GY + tile.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 2.4;
      ctx.strokeRect(GX + tile.x * TILE + 2, GY + tile.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(127,29,29,0.65)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(GX + tile.x * TILE + 5, GY + tile.y * TILE + TILE - 5);
      ctx.lineTo(GX + tile.x * TILE + TILE - 5, GY + tile.y * TILE + 5);
      ctx.stroke();
    }
    text(ctx, '☄', GX + b.telegraph.cx * TILE + TILE / 2, GY + b.telegraph.cy * TILE + 14, 22, '#fff7ed', '800', 'center');
  }
  // danger zone
  if (b.danger) {
    const zone = dangerZone({ units: b.units, w: GW, h: GH, reachable: (u) => reachable(u).dist });
    ctx.fillStyle = 'rgba(220,38,38,0.17)';
    for (const k of zone) { const [x, y] = k.split(',').map(Number); ctx.fillRect(GX + x * TILE + 2, GY + y * TILE + 2, TILE - 4, TILE - 4); }
    ctx.strokeStyle = 'rgba(153,27,27,0.35)'; ctx.lineWidth = 1.2;
    for (const k of zone) { const [x, y] = k.split(',').map(Number); ctx.strokeRect(GX + x * TILE + 2.5, GY + y * TILE + 2.5, TILE - 5, TILE - 5); }
  }
  // selected unit ranges: blue move, red attack reach
  const sel = b.selectedId ? byId(b.selectedId) : null;
  if (sel && sel.hp > 0 && (b.mode === 'move' || b.mode === 'menu' || b.mode === 'target' || b.mode === 'forecast' || b.mode === 'canto')) {
    const reachTiles = [...b.reachable.values()];
    if (b.mode !== 'menu') {
      const atk = attackTilesFrom(sel, reachTiles.length ? reachTiles : [sel]);
      ctx.fillStyle = 'rgba(239,68,68,0.40)';
      for (const k of atk) {
        if (b.reachable.has(k)) continue;
        const [x, y] = k.split(',').map(Number);
        ctx.fillRect(GX + x * TILE + 2, GY + y * TILE + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = 'rgba(153,27,27,0.85)'; ctx.lineWidth = 1.6;
        ctx.strokeRect(GX + x * TILE + 2.5, GY + y * TILE + 2.5, TILE - 5, TILE - 5);
      }
    }
    ctx.fillStyle = 'rgba(37,99,235,0.42)';
    for (const tile of reachTiles) {
      if (tile.x === sel.x && tile.y === sel.y) continue;
      ctx.fillRect(GX + tile.x * TILE + 2, GY + tile.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(219,234,254,0.9)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(GX + tile.x * TILE + 2.5, GY + tile.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
    // path preview to hovered blue tile
    if (G.hover && b.reachable.has(key(G.hover.x, G.hover.y)) && b.mode === 'move') {
      const path = pathTo(G.hover.x, G.hover.y);
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.setLineDash([2, 9]);
      ctx.beginPath(); ctx.moveTo(GX + sel.x * TILE + TILE / 2, GY + sel.y * TILE + TILE / 2);
      for (const p of path) ctx.lineTo(GX + p.x * TILE + TILE / 2, GY + p.y * TILE + TILE / 2);
      ctx.stroke(); ctx.setLineDash([]);
    }
    // pulsing ring on selected
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(GX + sel.x * TILE + TILE / 2, GY + sel.y * TILE + TILE * 0.88, TILE * 0.42 + Math.sin(t / 180) * 2.5, TILE * 0.17, 0, 0, 7); ctx.stroke();
  }
  // targetable enemies pulse
  if (b.mode === 'target' && sel) {
    for (const e of targetsInRange(sel, 'enemy')) {
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3.4;
      ctx.strokeRect(GX + e.x * TILE + 3, GY + e.y * TILE + 3, TILE - 6, TILE - 6);
      text(ctx, '🎯', GX + e.x * TILE + TILE - 11, GY + e.y * TILE + 12, 16, '#fff', '800', 'center');
    }
  }
  // cursor
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
  ctx.strokeRect(GX + b.cursor.x * TILE + 2, GY + b.cursor.y * TILE + 2, TILE - 4, TILE - 4);
  ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.2;
  ctx.strokeRect(GX + b.cursor.x * TILE + 5, GY + b.cursor.y * TILE + 5, TILE - 10, TILE - 10);
  // bond links between adjacent bonded heroes
  for (const bond of BONDS) {
    const a = byId(bond.a); const z = byId(bond.b);
    if (!a || !z || a.hp <= 0 || z.hp <= 0 || manhattan(a, z) !== 1) continue;
    const x1 = GX + a.x * TILE + TILE / 2; const y1 = GY + a.y * TILE + TILE / 2;
    const x2 = GX + z.x * TILE + TILE / 2; const y2 = GY + z.y * TILE + TILE / 2;
    ctx.strokeStyle = 'rgba(236,72,153,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -t / 40;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
    const mx = (x1 + x2) / 2; const my = (y1 + y2) / 2 - 6 + Math.sin(t / 280) * 2.5;
    ctx.beginPath(); ctx.arc(mx, my, 10, 0, 7); ctx.fillStyle = '#ec4899'; ctx.fill();
    ctx.strokeStyle = '#fff7ed'; ctx.lineWidth = 1.8; ctx.stroke();
    text(ctx, '♥', mx, my + 1, 12, '#fff', '800', 'center');
  }
  // v4 War Shrines — golden arch + hanging banner; claimed turns Dawnmere blue
  for (const s of b.shrines) {
    const sx = GX + s.x * TILE; const sy = GY + s.y * TILE;
    const pulse = 0.5 + Math.sin(t / 300 + s.x) * 0.5;
    ctx.strokeStyle = s.claimed ? 'rgba(37,99,235,0.85)' : `rgba(245,158,11,${0.55 + pulse * 0.45})`;
    ctx.lineWidth = 3; ctx.strokeRect(sx + 3, sy + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = 'rgba(120,53,15,0.35)';
    ctx.beginPath(); ctx.ellipse(sx + TILE / 2, sy + TILE - 7, TILE * 0.38, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#d6d3d1'; ctx.strokeStyle = '#78716c'; ctx.lineWidth = 1.4;
    ctx.fillRect(sx + 9, sy + 18, 7, TILE - 26); ctx.strokeRect(sx + 9, sy + 18, 7, TILE - 26);
    ctx.fillRect(sx + TILE - 16, sy + 18, 7, TILE - 26); ctx.strokeRect(sx + TILE - 16, sy + 18, 7, TILE - 26);
    ctx.fillStyle = s.claimed ? '#1d4ed8' : '#b45309';
    ctx.beginPath(); ctx.moveTo(sx + 3, sy + 20); ctx.lineTo(sx + TILE / 2, sy + 4);
    ctx.lineTo(sx + TILE - 3, sy + 20); ctx.lineTo(sx + TILE - 8, sy + 20);
    ctx.lineTo(sx + TILE / 2, sy + 10); ctx.lineTo(sx + 8, sy + 20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.4; ctx.stroke();
    const sway = Math.sin(t / 420 + s.x * 2) * 2;
    ctx.fillStyle = s.claimed ? '#2563eb' : '#f59e0b';
    ctx.beginPath(); ctx.moveTo(sx + TILE / 2 - 8, sy + 16); ctx.lineTo(sx + TILE / 2 + 8, sy + 16);
    ctx.lineTo(sx + TILE / 2 + 8 + sway, sy + 34); ctx.lineTo(sx + TILE / 2 + sway, sy + 29);
    ctx.lineTo(sx + TILE / 2 - 8 + sway, sy + 34); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff7ed'; ctx.lineWidth = 1.2; ctx.stroke();
    text(ctx, s.claimed ? '✓' : '⛩', sx + TILE / 2 + sway * 0.5, sy + 24, 11, '#fff7ed', '800', 'center', 'Arial');
    if (!unitAt(s.x, s.y)) {
      ctx.font = '800 10px Arial';
      const label = s.claimed ? '⛩ CLAIMED' : '⛩ SHRINE';
      const lw = ctx.measureText(label).width + 12;
      rr(ctx, sx + TILE / 2 - lw / 2, sy + TILE - 15, lw, 14, 7);
      ctx.fillStyle = s.claimed ? 'rgba(30,58,138,0.9)' : 'rgba(180,83,9,0.94)'; ctx.fill();
      text(ctx, label, sx + TILE / 2, sy + TILE - 7.5, 10, '#fff7ed', '800', 'center', 'Arial');
    }
  }
  // units
  const sorted = [...b.units].filter((u) => u.hp > 0).sort((a, z) => a.y - z.y);
  for (const u of sorted) {
    unitSprite(ctx, u, GX + u.x * TILE + TILE / 2 + (u.animX || 0), GY + u.y * TILE + TILE / 2 + (u.animY || 0), TILE, t,
      { acted: u.side === 'player' && u.acted && b.phase !== 'deploy', bonded: !!activeBond(u),
        enraged: u.enraged, flash: t < (u.flashUntil || 0) });
    // name plates only where they help: heroes, the boss, the forecast target
    if (!(u.side === 'player' || u.boss || (b.forecast && b.forecast.defId === u.id))) continue;
    ctx.font = '800 11.5px Arial';
    const nw = ctx.measureText(u.name).width + 12;
    const nx = GX + u.x * TILE + TILE / 2; const ny = GY + u.y * TILE + 9;
    rr(ctx, nx - nw / 2, ny - 8, nw, 16, 8);
    ctx.fillStyle = u.side === 'player' ? 'rgba(30,58,138,0.88)' : 'rgba(127,29,29,0.88)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,247,237,0.75)'; ctx.lineWidth = 1.1; ctx.stroke();
    text(ctx, u.name, nx, ny + 0.5, 11.5, '#ffffff', '800', 'center', 'Arial');
  }
  // pulsing objective marker — where this map ends, always in frame
  const obj = objectiveTile();
  if (obj) {
    const ox = GX + obj.x * TILE + TILE / 2; const oy = GY + obj.y * TILE + TILE / 2;
    const pulse = 0.5 + Math.sin(t / 260) * 0.5;
    ctx.strokeStyle = `rgba(251,191,36,${0.55 + pulse * 0.45})`; ctx.lineWidth = 3.4;
    ctx.strokeRect(GX + obj.x * TILE + 3, GY + obj.y * TILE + 3, TILE - 6, TILE - 6);
    ctx.beginPath(); ctx.arc(ox, oy, 13 + pulse * 5, 0, 7);
    ctx.strokeStyle = `rgba(245,158,11,${0.35 + pulse * 0.4})`; ctx.lineWidth = 2.6; ctx.stroke();
    const ly = obj.y === 0 ? GY + 30 : GY + obj.y * TILE - 9 + Math.sin(t / 300) * 2.5;
    const labelCx = obj.y === 0 ? ox - TILE * 1.15 : ox;
    ctx.font = '800 11.5px Arial';
    const lw = ctx.measureText(obj.label).width + 16;
    rr(ctx, Math.min(Math.max(labelCx - lw / 2, GX + 2), GX + GW * TILE - lw - 2), ly - 9, lw, 18, 9);
    ctx.fillStyle = 'rgba(180,83,9,0.94)'; ctx.fill();
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, obj.label, Math.min(Math.max(labelCx, GX + lw / 2 + 2), GX + GW * TILE - lw / 2 - 2), ly + 0.5, 11.5, '#fff7ed', '800', 'center', 'Arial');
  }
  drawWeather(t);
  drawParticles(t);
  if (G.projectile) {
    const pr = G.projectile; const f = Math.min(1, (t - pr.born) / pr.dur);
    const px = pr.x1 + (pr.x2 - pr.x1) * f;
    const py = pr.y1 + (pr.y2 - pr.y1) * f - Math.sin(f * Math.PI) * 34;
    ctx.strokeStyle = pr.color; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px - (pr.x2 - pr.x1) * 0.09, py - (pr.y2 - pr.y1) * 0.09 + 6); ctx.lineTo(px, py); ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py, 6, 0, 7); ctx.fillStyle = pr.color; ctx.fill();
    ctx.strokeStyle = '#fff7ed'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, pr.icon, px, py + 0.5, 11, '#451a03', '800', 'center');
  }
  // floaters
  G.floaters = G.floaters.filter((f) => t - f.born < 1300);
  for (const f of G.floaters) {
    const age = (t - f.born) / 1300;
    ctx.save(); ctx.globalAlpha = 1 - age * age;
    ctx.font = `800 ${f.size}px Arial`; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(69,26,3,0.85)';
    ctx.strokeText(f.s, f.x, f.y - age * 44);
    ctx.fillStyle = f.color; ctx.fillText(f.s, f.x, f.y - age * 44);
    ctx.restore();
  }

  drawRightPanel(t);
  drawBottomBar(t);
  if (G.banner && t < G.banner.until) {
    const age = 1 - (G.banner.until - t) / 1500;
    ctx.save(); ctx.globalAlpha = Math.min(1, age * 5, (1 - age) * 5 + 0.2);
    const bw = 560; const bx = (W - bw) / 2; const by = 292;
    const g = ctx.createLinearGradient(bx, by, bx + bw, by);
    const enemy = G.banner.main.includes('ENEMY') || G.banner.main.includes('REINFORCE');
    g.addColorStop(0, 'rgba(69,26,3,0)'); g.addColorStop(0.18, enemy ? 'rgba(127,29,29,0.94)' : 'rgba(30,58,138,0.94)');
    g.addColorStop(0.82, enemy ? 'rgba(127,29,29,0.94)' : 'rgba(30,58,138,0.94)'); g.addColorStop(1, 'rgba(69,26,3,0)');
    ctx.fillStyle = g; ctx.fillRect(bx, by, bw, 92);
    ctx.fillStyle = '#fbbf24'; ctx.fillRect(bx + 60, by + 6, bw - 120, 2.4); ctx.fillRect(bx + 60, by + 84, bw - 120, 2.4);
    text(ctx, G.banner.main, W / 2, by + 36, 40, '#ffffff', '800', 'center');
    text(ctx, G.banner.sub, W / 2, by + 68, 16, '#fde68a', '700', 'center');
    ctx.restore();
  }
}
function drawWeather(t) {
  const kind = B().ch.particles;
  if (!kind) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(GX, GY, GW * TILE, GH * TILE); ctx.clip();
  for (let i = 0; i < 70; i++) {
    const seed = i * 137.5;
    if (kind === 'rain') {
      const x = GX + ((seed * 7 + t * 0.22) % (GW * TILE));
      const y = GY + ((seed * 13 + t * 0.62) % (GH * TILE));
      ctx.strokeStyle = 'rgba(191,219,254,0.75)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13); ctx.stroke();
    } else if (kind === 'ember') {
      const x = GX + ((seed * 7 + Math.sin(t / 700 + i) * 16) % (GW * TILE));
      const y = GY + GH * TILE - ((seed * 11 + t * 0.045) % (GH * TILE));
      const flicker = 0.45 + Math.abs(Math.sin(t / 180 + i * 2.3)) * 0.55;
      ctx.fillStyle = `rgba(251,146,60,${flicker})`;
      ctx.beginPath(); ctx.arc(x, y, 1.8 + (i % 3), 0, 7); ctx.fill();
    } else { // petal drift
      const x = GX + ((seed * 7 + t * 0.03) % (GW * TILE));
      const y = GY + ((seed * 11 + t * 0.02 + Math.sin(t / 600 + i) * 12) % (GH * TILE));
      ctx.save(); ctx.translate(x, y); ctx.rotate(t / 500 + i);
      ctx.fillStyle = i % 3 ? 'rgba(249,168,212,0.85)' : 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.ellipse(0, 0, 4.6, 2.6, 0, 0, 7); ctx.fill(); ctx.restore();
    }
  }
  ctx.restore();
}
function drawParticles(t) {
  G.particles = G.particles.filter((p) => t - p.born < p.life);
  for (const p of G.particles) {
    const age = (t - p.born) / 1000;
    const x = p.x + p.vx * age; const y = p.y + p.vy * age + 240 * age * age;
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - (t - p.born) / p.life);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, p.r, 0, 7); ctx.fill();
    ctx.restore();
  }
}
function drawRightPanel(t) {
  const b = B(); const x = 998; const w = 274;
  drawMinimap(x, GY + 504 - 92, w, 92);
  panel(ctx, x, GY + 364, w, 44, 'rgba(255,251,235,0.95)');
  text(ctx, '🌲 Forest +20 Avo · ⛰ Hill = high ground · 🏰 Fort heals', x + w / 2, GY + 378, 11, '#365314', '800', 'center');
  text(ctx, '🟦 move · 🟥 attack · ⛩ claim shrines!', x + w / 2, GY + 396, 11.5, '#7c2d12', '800', 'center');
  const sel = b.selectedId ? byId(b.selectedId) : null;
  const hoverUnit = G.hover ? unitAt(G.hover.x, G.hover.y) : null;
  if (b.phase === 'deploy') {
    const u = sel || hoverUnit || byId('seren');
    unitCard(u, x, GY, w, 252, { fill: u.side === 'enemy' ? 'rgba(254,242,242,0.97)' : 'rgba(255,251,235,0.97)' });
    panel(ctx, x, GY + 260, w, 104, 'rgba(240,253,244,0.98)');
    text(ctx, '⚑ DEPLOYMENT', x + 12, GY + 280, 15, '#14532d', '800');
    wrap(sel ? `${sel.name} selected — click a glowing green tile to swap positions.` :
      'Click a hero, then a glowing green tile to swap. Check the danger zone (D) first!',
      x + 12, GY + 302, w - 24, 12, '#44403c', 16);
    button(x + 12, GY + 260 + 62, w - 24, 34, '⚔ BEGIN BATTLE!', () => beginBattle(),
      { color: ['#4ade80', '#16a34a'], fg: '#fff', size: 16 });
  } else if (b.mode === 'forecast' && b.forecast) {
    const att = byId(b.forecast.attId); const def = byId(b.forecast.defId); const c = b.forecast.calc;
    panel(ctx, x, GY, w, 356, 'rgba(255,251,235,0.98)');
    text(ctx, b.forecast.art ? `✦ COMBAT ART — ${att.art.name}` : '⚔ COMBAT FORECAST', x + w / 2, GY + 22, 16, '#7c2d12', '800', 'center');
    portrait(ctx, att, x + 14, GY + 36, 92, 92);
    portrait(ctx, def, x + w - 106, GY + 36, 92, 92);
    text(ctx, 'VS', x + w / 2, GY + 82, 26, '#dc2626', '800', 'center');
    const triTxt = c.tri > 0 ? '▲ triangle!' : c.tri < 0 ? '▼ triangle!' : '◆ triangle';
    text(ctx, `${att.name} Lv${att.level}`, x + 60, GY + 140, 14.5, '#1d4ed8', '800', 'center');
    text(ctx, `${def.name} Lv${def.level}`, x + w - 60, GY + 140, 14.5, '#991b1b', '800', 'center');
    bar(ctx, x + 14, GY + 150, 92, 10, att.hp / att.maxhp, hpColor(att.hp / att.maxhp));
    bar(ctx, x + w - 106, GY + 150, 92, 10, def.hp / def.maxhp, hpColor(def.hp / def.maxhp));
    text(ctx, `HP ${att.hp} → ${Math.max(0, att.hp - (c.counter ? c.counter.dmg * c.counter.strikes : 0))}`, x + 60, GY + 170, 11.5, '#292524', '700', 'center', 'Arial');
    text(ctx, `HP ${def.hp} → ${Math.max(0, def.hp - c.dmg * c.strikes)}`, x + w - 60, GY + 170, 11.5, '#292524', '700', 'center', 'Arial');
    const rows = [
      ['DMG', `${c.dmg}${c.strikes === 2 ? ' ×2' : ''}`, c.counter ? `${c.counter.dmg}${c.counter.strikes === 2 ? ' ×2' : ''}` : '—'],
      ['HIT', `${c.hit}%`, c.counter ? `${c.counter.hit}%` : '—'],
      ['CRIT', `${c.crit}%`, c.counter ? `${c.counter.crit}%` : '—'],
    ];
    rows.forEach(([label, a, d], i) => {
      const y = GY + 194 + i * 30;
      rr(ctx, x + 12, y - 13, w - 24, 27, 6); ctx.fillStyle = i % 2 ? '#fff7ed' : '#ffedd5'; ctx.fill();
      text(ctx, a, x + 60, y + 1, 19, '#1d4ed8', '800', 'center', 'Arial');
      text(ctx, label, x + w / 2, y + 1, 12, '#92400e', '800', 'center', 'Arial');
      text(ctx, d, x + w - 60, y + 1, 19, '#991b1b', '800', 'center', 'Arial');
    });
    const lethal = c.dmg * c.strikes >= def.hp;
    const notes = [triTxt];
    if (c.bond) notes.push(`♥ ${c.bond.name} +10`);
    else if (c.allies) notes.push(`♥ ${c.allies} adjacent ${c.allies === 1 ? 'ally' : 'allies'} +${Math.min(15, c.allies * 5)} Hit`);
    if (c.highGround) notes.push('⛰ High ground +1 dmg / +10 hit');
    if (c.status) notes.push(`${STATUS[c.status.type].icon} May inflict ${STATUS[c.status.type].name} (${c.status.chance}%)`);
    if (def.boss && !def.enraged && def.hp - c.dmg * c.strikes <= def.maxhp / 2 && !lethal) notes.push('♛ Warning: this enrages the boss!');
    const noteLine = (lethal ? ['☠ LETHAL!', ...notes.slice(0, 2)] : notes).join(' · ');
    text(ctx, noteLine, x + w / 2, GY + 272, 12.5,
      lethal ? '#b91c1c' : c.tri > 0 ? '#15803d' : c.tri < 0 ? '#b91c1c' : '#78716c', '800', 'center');
    const chainTxt = c.chain ? `🔥Chain ×${c.chain} +${c.chain * 2}/+${c.chain}` : '🔥Chain ×0';
    const shrineTxt = c.blessing ? ` · ⛩Blessing ×${c.blessing}` : '';
    text(ctx, `${chainTxt}${shrineTxt} · ${c.weather.icon} ${c.weather.name}`,
      x + w / 2, GY + 290, 12, '#c2410c', '800', 'center');
    const threatTxt = b.forecast.threat ? `⚠ ${b.forecast.threat} foes can strike ${att.name} next phase` : `🛡 No foe can reach ${att.name} next phase`;
    text(ctx, threatTxt, x + w / 2, GY + 307, 12, '#991b1b', '800', 'center');
    button(x + 14, GY + 320, 118, 32, '⚔ Attack!', () => doAttack(b.forecast.art), { color: ['#f87171', '#dc2626'], fg: '#fff' });
    button(x + w - 132, GY + 320, 118, 32, '↩ Cancel', () => { b.forecast = null; b.mode = b.movedFrom ? 'menu' : 'move'; sfx.cancel(); });
  } else if (sel || hoverUnit) {
    const u = sel || hoverUnit;
    unitCard(u, x, GY, w, 252, { fill: u.side === 'enemy' ? 'rgba(254,242,242,0.97)' : 'rgba(255,251,235,0.97)' });
    // action menu / hints
    let y = GY + 260;
    if (sel && b.phase === 'player' && !b.animating) {
      if (b.mode === 'move') {
        panel(ctx, x, y, w, 104);
        text(ctx, `🟦 Blue = move (${sel.mov}) · 🟥 Red = attack reach`, x + 12, y + 20, 12.5, '#1d4ed8', '800');
        wrap(`Click a blue tile to move ${sel.name}, click a foe in ${sel.weapon.name} range to attack now, or Wait. ${sel.art.name} gauge ${Math.floor(sel.gauge)}%.`, x + 12, y + 42, w - 24, 12, '#44403c', 16);
        button(x + 12, y + 104 - 40, 118, 32, '⏸ Wait', () => finishUnit(sel));
        button(x + w - 130, y + 104 - 40, 118, 32, '↩ Deselect', () => clearSelection());
      } else if (b.mode === 'menu' || b.mode === 'target' || b.mode === 'canto') {
        const actions = menuActions(sel);
        panel(ctx, x, y, w, 30 + actions.length * 37);
        text(ctx, b.mode === 'target' ? '🎯 Choose a target!' : b.mode === 'canto' ? '🐎 Canto — move or Wait' : `${sel.name}, your orders?`, x + 12, y + 18, 14.5, '#451a03', '800');
        actions.forEach((a, i) => {
          button(x + 12, y + 28 + i * 37, w - 24, 32, a.label, a.fn, { disabled: a.disabled, size: 14, color: a.color, fg: a.fg });
        });
      }
    } else if (hoverUnit) {
      panel(ctx, x, y, w, 78);
      wrap(hoverUnit.side === 'enemy'
        ? `☠ ${hoverUnit.title}. ${hoverUnit.boss ? 'Boss — guards this tile.' : 'It will advance and strike soft targets.'} Press D for its danger zone.`
        : `“${heroDef(hoverUnit.id).quote}” — click to command ${hoverUnit.name}.`, x + 12, y + 20, w - 24, 12.5, '#44403c', 17);
    }
  } else {
    panel(ctx, x, GY, w, 252);
    text(ctx, '⚑ ORDERS', x + 14, GY + 24, 17, '#451a03', '800');
    wrap(B().ch.intro, x + 14, GY + 50, w - 28, 13, '#44403c', 18);
    const lines = [
      '🖱 Click a hero → blue move range, red attack reach.',
      '⚔ Forecast: DMG / HIT / CRIT, counters, bonds, status.',
      '♥ Adjacent allies +Hit/Avoid; bonded pairs even more.',
      '☠♨ Poison & burn tick each phase — Mira cures them.',
      '🔥 Chain hits for +Hit/Crit; weather shifts every turn.',
      '⛩ Claim War Shrines: all heroes +1 DMG/+5 Hit each.',
      '⌨ Arrows+Enter · Tab next hero · E end turn · D danger.',
    ];
    lines.forEach((s, i) => wrap(s, x + 14, GY + 128 + i * 25, w - 28, 12, '#57534e', 15));
  }
}
function drawMinimap(x, y, w, h) {
  const b = B();
  panel(ctx, x, y, w, h, 'rgba(255,251,235,0.95)');
  text(ctx, '🗺 MINIMAP', x + 10, y + 14, 11.5, '#451a03', '800');
  const cw = (w - 90) / GW; const chh = (h - 34) / GH;
  const ox = x + 10; const oy = y + 24;
  const cols = { '.': '#86d95e', R: '#e7c98a', F: '#15803d', H: '#a3e635', W: '#38bdf8', B: '#c98d54', T: '#a8a29e', V: '#f59e0b', M: '#78716c', G: '#dc2626', S: '#fde68a', C: '#fbbf24' };
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    ctx.fillStyle = cols[terrainCode(gx, gy)] || '#86d95e';
    ctx.fillRect(ox + gx * cw, oy + gy * chh, cw - 0.6, chh - 0.6);
  }
  if (b.telegraph) for (const tile of b.telegraph.tiles) {
    ctx.fillStyle = 'rgba(220,38,38,0.85)';
    ctx.fillRect(ox + tile.x * cw, oy + tile.y * chh, cw - 0.6, chh - 0.6);
  }
  for (const s of b.shrines) {
    ctx.fillStyle = s.claimed ? '#2563eb' : '#f59e0b';
    ctx.save(); ctx.translate(ox + (s.x + 0.5) * cw, oy + (s.y + 0.5) * chh); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-3.4, -3.4, 6.8, 6.8); ctx.strokeStyle = '#fff7ed'; ctx.lineWidth = 1.1; ctx.strokeRect(-3.4, -3.4, 6.8, 6.8);
    ctx.restore();
  }
  const objTile = objectiveTile();
  if (objTile) text(ctx, '★', ox + (objTile.x + 0.5) * cw, oy + (objTile.y + 0.5) * chh, 13, '#d97706', '800', 'center', 'Arial');
  for (const u of b.units.filter((z) => z.hp > 0)) {
    ctx.fillStyle = u.side === 'player' ? '#2563eb' : '#dc2626';
    ctx.beginPath(); ctx.arc(ox + (u.x + 0.5) * cw, oy + (u.y + 0.5) * chh, u.boss ? 4.4 : 3.2, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
  }
  const hov = G.hover || b.cursor;
  const hovShrine = b.shrines.find((s) => s.x === hov.x && s.y === hov.y);
  const terr = hovShrine
    ? { name: hovShrine.claimed ? '⛩ Shrine ✓' : '⛩ War Shrine',
        desc: hovShrine.claimed ? `Claimed. Blessing ×${b.shrineBlessing}: heroes +${b.shrineBlessing} DMG/+${b.shrineBlessing * 5} Hit.` : 'Stand here + Claim: all heroes +1 DMG/+5 Hit.' }
    : terrainAt(hov.x, hov.y);
  const tx = x + w - 74;
  text(ctx, terr.name, tx, y + 30, 13, '#451a03', '800');
  wrap(terr.desc, tx, y + 48, 68, 10, '#57534e', 13);
}
function menuActions(sel) {
  const b = B(); const acts = [];
  if (b.mode === 'canto') {
    acts.push({ label: '⏸ Wait (end Cassian)', fn: () => { b.mode = 'menu'; finishUnit(sel); } });
    return acts;
  }
  const foes = targetsInRange(sel, 'enemy');
  const allies = B().units.filter((u) => u.side === 'player' && u.hp > 0 && u.hp < u.maxhp && manhattan(sel, u) <= 1);
  if (sel.weapon.type !== 'staff') {
    acts.push({ label: `⚔ Attack ${foes.length ? `(${foes.length} in range)` : '(none in range)'}`, disabled: !foes.length,
      fn: () => { b.mode = 'target'; b.artPending = false; log('Choose a target 🎯'); } });
    acts.push({ label: `✦ Art: ${sel.art.name} ${sel.gauge >= 100 ? 'READY' : Math.floor(sel.gauge) + '%'}`, disabled: !foes.length || sel.gauge < 100,
      color: ['#c4b5fd', '#7c3aed'], fg: '#fff',
      fn: () => { b.mode = 'target'; b.artPending = true; } });
  } else {
    acts.push({ label: `✚ Heal ally ${allies.length ? `(${allies.length} hurt)` : '(none hurt)'}`, disabled: !allies.length,
      color: ['#86efac', '#16a34a'], fg: '#fff',
      fn: () => { b.mode = 'target'; b.healPending = true; b.artPending = false; } });
    acts.push({ label: `✦ Art: ${sel.art.name} ${sel.gauge >= 100 ? 'READY' : Math.floor(sel.gauge) + '%'}`, disabled: !allies.length || sel.gauge < 100,
      color: ['#c4b5fd', '#7c3aed'], fg: '#fff',
      fn: () => { b.mode = 'target'; b.healPending = true; b.artPending = true; } });
  }
  if (b.shrines.some((s) => s.x === sel.x && s.y === sel.y && !s.claimed)) {
    acts.push({ label: '⛩ Claim shrine — bless all heroes!', color: ['#fde68a', '#d97706'], fg: '#451a03',
      fn: () => claimShrine(sel) });
  }
  for (const itemId of [...new Set(sel.items)].slice(0, 2)) {
    acts.push({ label: `🎒 ${ITEMS[itemId].name} — ${ITEMS[itemId].desc}`, fn: () => useItem(sel, itemId) });
  }
  const k = key(sel.x, sel.y);
  if (b.villages[k]) acts.push({ label: '🏠 Visit village', color: ['#fde68a', '#f59e0b'], fn: () => visitVillage(sel) });
  if (b.chests[k]) acts.push({ label: '✦ Open chest (treasure!)', color: ['#fde68a', '#f59e0b'], fn: () => openChest(sel) });
  if (terrainCode(sel.x, sel.y) === 'G' && sel.id === 'seren') {
    acts.push({ label: '♛ SEIZE THE THRONE!', color: ['#fbbf24', '#b45309'], fg: '#fff',
      fn: () => victory('Seren seizes the Throne of Cinders — Dawnmere is free!') });
  }
  acts.push({ label: '⏸ Wait', fn: () => finishUnit(sel) });
  if (b.movedFrom) acts.push({ label: '↩ Undo move', fn: () => {
    sel.x = b.movedFrom.x; sel.y = b.movedFrom.y; selectUnit(sel);
  } });
  return acts.slice(0, 6);
}
function drawBottomBar(t) {
  const b = B();
  panel(ctx, 8, 574, W - 16, 138, 'rgba(255,251,235,0.96)');
  text(ctx, '⏳ TURN ORDER (SPD)', 20, 592, 12.5, '#451a03', '800');
  text(ctx, '⌨ Arrows/WASD cursor · Enter confirm · Tab next hero · E end turn · D danger · H help · M mute · Esc cancel', W - 20, 592, 11.5, '#92400e', '700', 'right');
  const order = [...b.units].filter((u) => u.hp > 0).sort((a, z) => z.spd - a.spd).slice(0, 14);
  order.forEach((u, i) => {
    const x = 20 + i * 58; const y = 602;
    rr(ctx, x, y, 52, 46, 7);
    ctx.fillStyle = u.side === 'player' ? (u.acted ? '#dbeafe' : '#2563eb') : '#fee2e2';
    ctx.fill(); ctx.strokeStyle = u.side === 'player' ? '#1d4ed8' : '#b91c1c'; ctx.lineWidth = 1.6; ctx.stroke();
    portrait(ctx, u, x + 4, y + 4, 26, 30);
    text(ctx, String(u.spd), x + 42, y + 14, 13, u.side === 'player' && !u.acted ? '#fff' : '#292524', '800', 'center', 'Arial');
    text(ctx, u.name.slice(0, 7), x + 26, y + 40, 8.5, u.side === 'player' && !u.acted ? '#fff' : '#44403c', '800', 'center', 'Arial');
  });
  // v3 strip: Banner Chain meter + weather forecast (now → next turn)
  {
    const sx = 848; const sy = 600; const sw = W - 16 - sx;
    rr(ctx, sx, sy, sw, 50, 8); ctx.fillStyle = 'rgba(69,26,3,0.92)'; ctx.fill();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.6; ctx.stroke();
    const chain = b.chain || 0;
    text(ctx, `🔥 BANNER CHAIN ×${chain}`, sx + 12, sy + 17, 14.5, chain ? '#fdba74' : '#d6d3d1', '800');
    for (let i = 0; i < 8; i++) {
      ctx.beginPath(); ctx.arc(sx + 168 + i * 15, sy + 16, 6, 0, 7);
      ctx.fillStyle = i < chain ? (i >= 5 ? '#ef4444' : '#f97316') : 'rgba(255,247,237,0.22)'; ctx.fill();
      ctx.strokeStyle = 'rgba(253,230,138,0.7)'; ctx.lineWidth = 1; ctx.stroke();
    }
    text(ctx, chain ? `+${chain * 2} Hit/+${chain} Crit` : 'hit to build · miss breaks it',
      sx + sw - 12, sy + 17, 11.5, '#fde68a', '800', 'right');
    const wx = weatherNow(); const wxN = weatherNow(1);
    text(ctx, `${wx.icon} ${wx.name}: ${wx.desc}`, sx + 12, sy + 38, 12, '#fff7ed', '700');
    text(ctx, `next ${wxN.icon} ${wxN.name}`, sx + sw - 12, sy + 38, 11.5, '#bae6fd', '800', 'right');
  }
  text(ctx, '📜 BATTLE LOG', 20, 660, 12.5, '#451a03', '800');
  G.log.slice(-3).forEach((s, i) => {
    text(ctx, s.length > 118 ? s.slice(0, 118) + '…' : s, 140, 660 + i * 17, 12, i === 2 ? '#292524' : '#78716c', i === 2 ? '700' : '600');
  });
}

// ---------- campaign map ----------
function drawCampaign(t) {
  skyBg('#38bdf8', '#bae6fd', '#fef3c7');
  // painted kingdom: hills, river, forest, mountains, road
  ctx.fillStyle = '#86efac'; ctx.beginPath(); ctx.ellipse(240, 760, 560, 330, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#4ade80'; ctx.beginPath(); ctx.ellipse(1020, 780, 640, 380, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.ellipse(640, 820, 700, 340, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 34; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(560, 130); ctx.bezierCurveTo(620, 300, 540, 430, 660, 720); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(548, 140); ctx.bezierCurveTo(606, 300, 528, 430, 646, 710); ctx.stroke();
  for (const [x, y, s] of [[120, 300, 1], [190, 350, 0.8], [1060, 420, 1], [1140, 360, 0.85], [420, 210, 0.75], [820, 520, 0.9]]) {
    ctx.fillStyle = '#78350f'; ctx.fillRect(x - 4, y + 18 * s, 8, 26 * s);
    ctx.fillStyle = '#15803d'; ctx.beginPath(); ctx.arc(x, y, 34 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(x - 12 * s, y - 12 * s, 22 * s, 0, 7); ctx.fill();
  }
  for (const [x, y, s] of [[1080, 210, 1], [1180, 260, 0.8], [90, 180, 0.7]]) {
    ctx.fillStyle = '#78716c'; ctx.beginPath(); ctx.moveTo(x - 62 * s, y + 46 * s); ctx.lineTo(x, y - 62 * s); ctx.lineTo(x + 62 * s, y + 46 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.moveTo(x - 20 * s, y - 28 * s); ctx.lineTo(x, y - 62 * s); ctx.lineTo(x + 20 * s, y - 28 * s); ctx.closePath(); ctx.fill();
  }
  // title banner
  panel(ctx, 310, 18, 660, 104, 'rgba(69,26,3,0.94)', '#fbbf24');
  text(ctx, '⚑ BANNERFALL TACTICS ⚑', W / 2, 58, 44, '#fde68a', '800', 'center');
  text(ctx, 'Raise the banner of Dawnmere · 3 chapters · 7 heroes · bonds · shrines · boss novas', W / 2, 96, 15, '#fff7ed', '600', 'center');
  text(ctx, `💰 ${fmt(G.gold)} gold`, 30, 44, 19, '#451a03', '800');
  text(ctx, `🏆 ${G.achievements.size}/${ACHIEVEMENTS.length} achievements`, 30, 72, 15, '#451a03', '700');
  button(1060, 26, 190, 42, '🎒 War Camp: Shop · Forge', () => { G.screen = 'prep'; }, { size: 13 });
  button(1060, 76, 90, 36, '❓ Help (H)', () => { G.help = true; }, { size: 13 });
  button(1160, 76, 90, 36, sfx.muted ? '🔇 Muted' : '🔊 Sound', () => sfx.toggleMute(), { size: 13 });
  // wheat fields + hamlet to fill the kingdom
  for (const [x, y, w2, h2] of [[70, 520, 170, 54], [760, 500, 190, 60], [400, 560, 150, 44]]) {
    rr(ctx, x, y, w2, h2, 10); ctx.fillStyle = '#fbbf24'; ctx.fill();
    ctx.strokeStyle = 'rgba(146,64,14,0.55)'; ctx.lineWidth = 2;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x + (w2 / 6) * i, y + 5); ctx.lineTo(x + (w2 / 6) * i, y + h2 - 5); ctx.stroke(); }
  }
  for (const [x, y] of [[150, 238], [205, 262], [845, 408]]) {
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(x, y, 44, 34);
    ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 22, y - 24); ctx.lineTo(x + 50, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#78350f'; ctx.fillRect(x + 17, y + 14, 11, 20);
    ctx.fillStyle = '#fde68a'; ctx.fillRect(x + 5, y + 9, 8, 8); ctx.fillRect(x + 31, y + 9, 8, 8);
  }
  // road + nodes
  ctx.strokeStyle = '#d6a860'; ctx.lineWidth = 13; ctx.setLineDash([4, 16]); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(CAMPAIGN_NODES[0].x, CAMPAIGN_NODES[0].y);
  ctx.quadraticCurveTo(470, 430, CAMPAIGN_NODES[1].x, CAMPAIGN_NODES[1].y);
  ctx.quadraticCurveTo(800, 260, CAMPAIGN_NODES[2].x, CAMPAIGN_NODES[2].y);
  ctx.stroke(); ctx.setLineDash([]);
  CHAPTERS.forEach((ch, i) => {
    const n = CAMPAIGN_NODES[i];
    const locked = i >= G.unlocked; const cleared = G.cleared.includes(i);
    // castle / chapel / throne icon
    ctx.fillStyle = locked ? '#a8a29e' : i === 2 ? '#7c2d12' : '#fff7ed';
    ctx.fillRect(n.x - 34, n.y - 52, 68, 58);
    ctx.fillStyle = locked ? '#78716c' : i === 2 ? '#dc2626' : '#2563eb';
    ctx.beginPath(); ctx.moveTo(n.x - 44, n.y - 50); ctx.lineTo(n.x, n.y - 92); ctx.lineTo(n.x + 44, n.y - 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#451a03'; rr(ctx, n.x - 11, n.y - 28, 22, 34, 9); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(n.x, n.y - 92); ctx.lineTo(n.x, n.y - 122); ctx.stroke();
    ctx.fillStyle = cleared ? '#22c55e' : locked ? '#a8a29e' : '#dc2626';
    ctx.beginPath(); ctx.moveTo(n.x, n.y - 122); ctx.lineTo(n.x + 34 + Math.sin(t / 240) * 3, n.y - 112); ctx.lineTo(n.x, n.y - 102); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(n.x, n.y + 16, 21, 0, 7);
    ctx.fillStyle = cleared ? '#22c55e' : locked ? '#a8a29e' : '#f59e0b'; ctx.fill();
    ctx.strokeStyle = '#fff7ed'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, cleared ? '✓' : locked ? '🔒' : String(i + 1), n.x, n.y + 17, 18, '#fff', '800', 'center', 'Arial');
    // chapter card
    const cw = 330; const cx = clamp(n.x - cw / 2, 16, W - cw - 16); const cy = n.y + 46;
    panel(ctx, cx, cy, cw, 118, locked ? 'rgba(231,229,228,0.94)' : 'rgba(255,251,235,0.97)');
    text(ctx, ch.name, cx + 14, cy + 22, 16.5, '#451a03', '800');
    text(ctx, `🎯 ${ch.objective}`, cx + 14, cy + 46, 13, '#7c2d12', '700');
    text(ctx, `${ch.weather} · par ${ch.par} turns · reward ${fmt(ch.reward)}g · ${ch.enemies.length} foes`, cx + 14, cy + 68, 12, '#57534e', '600');
    button(cx + 14, cy + 80, cw - 28, 30, locked ? '🔒 Clear the previous chapter' : cleared ? '⚔ Replay chapter' : '⚔ TO BATTLE!',
      () => { sfx.unlock(); startChapter(i); }, { disabled: locked, color: locked ? null : ['#f87171', '#dc2626'], fg: locked ? '#57534e' : '#fff', size: 15 });
  });
  // difficulty selector
  panel(ctx, 16, 140, 252, 104, 'rgba(255,251,235,0.96)');
  text(ctx, '⚔ DIFFICULTY', 30, 160, 14.5, '#451a03', '800');
  Object.entries(DIFFICULTIES).forEach(([id, d], i) => {
    const active = G.difficulty === id;
    button(28 + i * 80, 172, 74, 34, `${d.icon} ${d.label}`, () => { G.difficulty = id; sfx.confirm(); save(); },
      { size: 12.5, color: active ? ['#f87171', '#dc2626'] : null, fg: active ? '#fff' : '#451a03' });
  });
  text(ctx, DIFFICULTIES[G.difficulty].desc, 30, 224, 12, '#7c2d12', '700');
  // support bonds panel
  panel(ctx, 16, 256, 252, 150, 'rgba(255,251,235,0.96)');
  text(ctx, '♥ SUPPORT BONDS', 30, 276, 14.5, '#9d174d', '800');
  BONDS.forEach((bond, i) => {
    const y = 296 + i * 20;
    text(ctx, `${heroDef(bond.a).name} ♥ ${heroDef(bond.b).name}`, 30, y, 12.5, '#292524', '800');
    text(ctx, bond.name, 254, y, 11, '#db2777', '700', 'right');
  });
  text(ctx, 'Adjacent: +10 Hit/Crit/Avoid', 30, 296 + 5 * 20, 11, '#78716c', '600');
  // hero strip
  panel(ctx, 16, 612, 760, 96, 'rgba(255,251,235,0.96)');
  text(ctx, '🦸 YOUR SEVEN HEROES', 30, 632, 14, '#451a03', '800');
  HEROES.forEach((h, i) => {
    const st = heroState(h.id); const x = 30 + i * 104;
    const fake = { ...h, level: st.level, hp: st.stats.hp, maxhp: st.stats.hp, weapon: WEAPONS[st.weaponId] };
    portrait(ctx, fake, x, 644, 52, 56);
    text(ctx, h.name, x + 57, 656, 12, '#292524', '800');
    text(ctx, `Lv ${st.level}`, x + 57, 674, 11.5, '#92400e', '700');
    text(ctx, CLASSES[h.cls].icon, x + 57, 692, 13, '#292524', '700');
  });
  // achievements shelf
  panel(ctx, 792, 612, 472, 96, 'rgba(255,251,235,0.96)');
  text(ctx, '🏆 ACHIEVEMENTS', 808, 632, 14, '#451a03', '800');
  ACHIEVEMENTS.forEach((a, i) => {
    const x = 808 + (i % 3) * 154; const y = 650 + Math.floor(i / 3) * 15.5;
    const got = G.achievements.has(a.id);
    text(ctx, `${got ? '🏆' : '☆'} ${a.name}`, x, y, 11.5, got ? '#b45309' : '#a8a29e', '800');
  });
  text(ctx, 'Deploy your heroes · fight with bonds & terrain · forge and promote between battles · progress saves automatically', W / 2, 600, 13, '#451a03', '700', 'center');
}

// ---------- prep: roster / shop / promotion ----------
function drawPrep(t) {
  skyBg('#7dd3fc', '#bae6fd', '#fef3c7');
  panel(ctx, 8, 6, W - 16, 54, 'rgba(69,26,3,0.94)', '#fbbf24');
  text(ctx, '🎒 WAR CAMP — Roster · Shop · Forge · Convoy · Promotion', 22, 33, 24, '#fde68a', '800');
  text(ctx, `💰 ${fmt(G.gold)} gold`, 900, 33, 20, '#fff7ed', '800', 'center');
  button(1010, 14, 120, 38, '🗺 Campaign', () => { G.screen = 'campaign'; }, { size: 14 });
  button(1142, 14, 120, 38, '⚔ Next Battle', () => startChapter(Math.min(G.unlocked - 1, 2)), { color: ['#f87171', '#dc2626'], fg: '#fff', size: 14 });
  // roster list
  panel(ctx, 8, 70, 330, 500);
  text(ctx, '🦸 ROSTER (click to inspect)', 22, 92, 15, '#451a03', '800');
  HEROES.forEach((h, i) => {
    const st = heroState(h.id); const y = 108 + i * 64;
    const sel = G.prepSel === h.id;
    rr(ctx, 16, y, 314, 58, 8);
    ctx.fillStyle = sel ? '#bfdbfe' : '#ffffff'; ctx.fill();
    ctx.strokeStyle = sel ? '#2563eb' : 'rgba(146,64,14,0.4)'; ctx.lineWidth = sel ? 2.6 : 1.2; ctx.stroke();
    portrait(ctx, { ...h, level: st.level }, 20, y + 5, 44, 48);
    text(ctx, `${h.name} · Lv ${st.level}${st.promoted ? ' ★' : ''}`, 72, y + 16, 15.5, '#292524', '800');
    text(ctx, `${CLASSES[h.cls].icon} ${st.promoted ? CLASSES[h.cls].promo : CLASSES[h.cls].label} · ${WEAPONS[st.weaponId].name}`, 72, y + 36, 11.5, '#92400e', '700');
    bar(ctx, 72, y + 44, 150, 8, st.exp / 100, '#a78bfa');
    text(ctx, `EXP ${st.exp}/100`, 230, y + 48, 10.5, '#57534e', '700', 'left', 'Arial');
    G.buttons.push({ x: 16, y, w: 314, h: 58, action: () => { G.prepSel = h.id; sfx.select(); } });
  });
  text(ctx, '★ = promoted · Master Seal at Lv 3+', 22, 562, 11.5, '#92400e', '700');
  // detail card
  const h = heroDef(G.prepSel); const st = heroState(G.prepSel);
  const fake = { ...h, level: st.level, exp: st.exp, ...st.stats, maxhp: st.stats.hp, hp: st.stats.hp,
    weapon: { ...WEAPONS[st.weaponId], mt: WEAPONS[st.weaponId].mt + (st.forge || 0), forge: st.forge || 0 }, items: st.items, gauge: 100, mov: CLASSES[h.cls].mov + (st.promoted ? 1 : 0), promoted: st.promoted, side: 'player' };
  unitCard(fake, 350, 70, 430, 262);
  panel(ctx, 350, 342, 430, 228);
  text(ctx, `“${h.quote}”`, 366, 368, 14, '#7c2d12', '700');
  wrap(`${h.title}. Art: ${h.art.name} — ${h.art.desc}. Skill: ${h.skill}. Growths: HP ${h.growths.hp}% · Str ${h.growths.str}% · Mag ${h.growths.mag}% · Spd ${h.growths.spd}% · Def ${h.growths.def}%.`,
    366, 394, 398, 13, '#44403c', 18);
  const hasSeal = st.items.includes('seal');
  const canPromote = !st.promoted && st.level >= 3 && hasSeal;
  button(366, 512, 398, 42, st.promoted ? `★ Promoted: ${CLASSES[h.cls].promo}` :
    canPromote ? `★ PROMOTE to ${CLASSES[h.cls].promo} (+3 all stats, +1 Mov)` :
    `★ Promotion needs Lv 3+ & a Master Seal (${h.name}: Lv ${st.level}${hasSeal ? ', seal ✓' : ', no seal'})`,
    () => {
      st.items.splice(st.items.indexOf('seal'), 1);
      st.promoted = true;
      for (const k of Object.keys(st.stats)) st.stats[k] += 3;
      unlock('promote'); sfx.levelup(); save();
      G.toast = { text: `★ ${h.name} promoted to ${CLASSES[h.cls].promo}!`, until: performance.now() + 3200 };
    }, { disabled: !canPromote, color: ['#fbbf24', '#d97706'], fg: '#451a03', size: 14 });
  // shop
  panel(ctx, 792, 70, 480, 500);
  text(ctx, '🏪 CAMP SHOP — buys go to the selected hero', 808, 92, 15, '#451a03', '800');
  SHOP.forEach((entry, i) => {
    const y = 104 + i * 37.5;
    const data = entry.kind === 'item' ? ITEMS[entry.id] : WEAPONS[entry.id];
    const desc = entry.kind === 'item' ? data.desc : `Mt ${data.mt} · Hit ${data.hit} · Crit ${data.crit} · Rng ${data.rng[0]}${data.rng[1] > data.rng[0] ? '–' + data.rng[1] : ''}`;
    rr(ctx, 804, y, 456, 34, 7); ctx.fillStyle = i % 2 ? '#fff7ed' : '#ffedd5'; ctx.fill();
    ctx.strokeStyle = 'rgba(146,64,14,0.35)'; ctx.stroke();
    text(ctx, `${entry.kind === 'item' ? '🎒' : '⚔'} ${data.name}${data.status ? ' ' + STATUS[data.status].icon : ''}`, 814, y + 11, 13.5, '#292524', '800');
    text(ctx, desc, 814, y + 25, 10.5, '#78716c', '600');
    const afford = G.gold >= data.price && (entry.kind === 'weapon' || st.items.length < 4);
    button(1136, y + 3, 112, 28, `💰 ${fmt(data.price)}g`, () => {
      G.gold -= data.price; sfx.coin();
      if (entry.kind === 'item') st.items.push(entry.id);
      else st.weaponId = entry.id;
      save();
      G.toast = { text: `${h.name} received ${data.name}!`, until: performance.now() + 2600 };
    }, { disabled: !afford, size: 13 });
  });
  text(ctx, `🎒 ${h.name}'s pack (${st.items.length}/4) — click in convoy below to swap`, 808, 558, 12, '#365314', '700');
  // forge + convoy strip
  panel(ctx, 8, 580, W - 16, 128, 'rgba(255,251,235,0.96)');
  text(ctx, '🔨 FORGE', 22, 600, 14.5, '#451a03', '800');
  const forgeCost = 400 * ((st.forge || 0) + 1);
  const canForge = (st.forge || 0) < 3 && G.gold >= forgeCost;
  text(ctx, `${h.name}'s ${WEAPONS[st.weaponId].name}${st.forge ? ' +' + st.forge : ''} (Mt ${WEAPONS[st.weaponId].mt + (st.forge || 0)})`, 22, 624, 13, '#292524', '700');
  button(22, 638, 300, 38, (st.forge || 0) >= 3 ? '🔨 Fully forged (+3 Mt)' : `🔨 Forge +1 Mt — ${fmt(forgeCost)}g`,
    () => {
      G.gold -= forgeCost; st.forge = (st.forge || 0) + 1;
      unlock('forge'); sfx.forge(); save();
      G.toast = { text: `🔨 ${h.name}'s ${WEAPONS[st.weaponId].name} forged to +${st.forge} (Mt ${WEAPONS[st.weaponId].mt + st.forge})!`, until: performance.now() + 3000 };
    }, { disabled: !canForge, color: ['#fdba74', '#ea580c'], fg: '#fff', size: 14 });
  text(ctx, 'Weapons break at 0 uses — forge & shop keep you sharp.', 22, 692, 11.5, '#78716c', '600');
  text(ctx, `🐴 CONVOY (${G.convoy.length}) — click to give to ${h.name}; click a pack item to store it`, 352, 600, 14.5, '#451a03', '800');
  G.convoy.slice(0, 5).forEach((itemId, i) => {
    button(352 + i * 184, 614, 176, 34, `🎒 ${ITEMS[itemId].name}`, () => {
      if (st.items.length >= 4) { G.toast = { text: `${h.name}'s pack is full (4)!`, until: performance.now() + 2400 }; return; }
      G.convoy.splice(i, 1); st.items.push(itemId); sfx.confirm(); save();
    }, { size: 12.5 });
  });
  if (!G.convoy.length) text(ctx, 'Convoy empty — store pack items here for later chapters.', 352, 632, 12.5, '#78716c', '600');
  if (G.convoy.length > 5) text(ctx, `+${G.convoy.length - 5} more in convoy`, 352, 632, 11.5, '#78716c', '700');
  text(ctx, `${h.name}'s pack →`, 352, 674, 12.5, '#365314', '800');
  st.items.forEach((itemId, i) => {
    button(472 + i * 200, 660, 192, 28, `${ITEMS[itemId].name} → convoy`, () => {
      st.items.splice(i, 1); G.convoy.push(itemId); sfx.confirm(); save();
    }, { size: 11 });
  });
}

// ---------- victory / defeat ----------
function drawVictory(t) {
  skyBg('#38bdf8', '#fef3c7', '#fde68a');
  const v = G.lastVictory || { idx: 0, reason: 'Victory!', reward: 0, rating: 'S', turns: 1, fallen: [], kills: 0, heroStats: [], mvp: null };
  const ch = CHAPTERS[v.idx];
  // confetti
  const cols = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];
  for (let i = 0; i < 90; i++) {
    const x = (i * 137.5 + t / 9) % W; const y = (i * 89.3 + t / 6) % H;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t / 300 + i);
    ctx.fillStyle = cols[i % 6]; ctx.fillRect(-5, -2.5, 10, 5); ctx.restore();
  }
  panel(ctx, 170, 30, 940, 640, 'rgba(255,251,235,0.98)', '#b45309');
  text(ctx, '🏆 VICTORY! 🏆', W / 2, 84, 50, '#b45309', '800', 'center');
  text(ctx, `${ch.name} · ${DIFFICULTIES[v.difficulty || 'normal'].label} difficulty`, W / 2, 122, 19, '#451a03', '800', 'center');
  wrap(v.reason, 330, 148, 420, 14.5, '#57534e', 19);
  // rating seal
  ctx.beginPath(); ctx.arc(950, 238, 68, 0, 7);
  const g = ctx.createRadialGradient(928, 214, 10, 950, 238, 72);
  g.addColorStop(0, '#fef08a'); g.addColorStop(1, '#d97706');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#92400e'; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, v.rating, 950, 232, 70, '#fff7ed', '800', 'center');
  text(ctx, 'RATING', 950, 282, 13, '#fff7ed', '800', 'center', 'Arial');
  const rows = [
    ['⏳ Turns taken', `${v.turns} (par ${ch.par})`],
    ['☠ Enemies defeated', String(v.kills)],
    ['✚ Heroes fallen', v.fallen.length ? v.fallen.map((id) => heroDef(id).name).join(', ') : 'None — flawless!'],
    ['💰 Chapter reward', `+${fmt(v.reward)} gold`],
    ['💰 Treasury', `${fmt(G.gold)} gold`],
    ['🔥 Best Banner Chain', `×${v.chainBest || 0} (+${(v.chainBest || 0) * 25}g spoils)`],
    ['🏆 Achievements', `${G.achievements.size}/${ACHIEVEMENTS.length}`],
  ];
  rows.forEach(([label, val], i) => {
    const y = 206 + i * 36;
    rr(ctx, 230, y - 15, 520, 32, 7); ctx.fillStyle = i % 2 ? '#fff7ed' : '#ffedd5'; ctx.fill();
    text(ctx, label, 246, y + 1, 14.5, '#57534e', '700');
    text(ctx, val, 734, y + 1, 15.5, '#292524', '800', 'right');
  });
  // MVP spotlight + per-hero battle honours
  if (v.mvp) {
    const mvpHero = heroDef(v.mvp.id);
    panel(ctx, 800, 322, 280, 118, 'rgba(254,243,199,0.98)', '#d97706');
    portrait(ctx, { ...mvpHero, level: v.mvp.level }, 814, 336, 74, 90);
    text(ctx, '★ MVP ★', 988, 348, 20, '#b45309', '800', 'center');
    text(ctx, `${v.mvp.name} · Lv ${v.mvp.level}`, 988, 376, 16, '#292524', '800', 'center');
    text(ctx, `${v.mvp.dmg} dmg · ${v.mvp.kills} kills${v.mvp.heals ? ` · ${v.mvp.heals} healed` : ''}`, 988, 400, 13, '#57534e', '700', 'center');
    text(ctx, `“${mvpHero.quote}”`, 947, 424, 10, '#92400e', '600', 'center');
  }
  text(ctx, '⚔ BATTLE HONOURS — damage · kills · healing', 230, 448, 14, '#451a03', '800');
  (v.heroStats || []).forEach((hs, i) => {
    const y = 472 + i * 21;
    const isMvp = v.mvp && hs.id === v.mvp.id;
    rr(ctx, 230, y - 9, 520, 19, 5);
    ctx.fillStyle = isMvp ? '#fde68a' : i % 2 ? '#fff7ed' : '#ffedd5'; ctx.fill();
    text(ctx, `${isMvp ? '★ ' : ''}${hs.name} Lv${hs.level}${hs.fallen ? ' ✚ fallen' : ''}`, 242, y + 1, 12.5, '#292524', '800');
    text(ctx, `${hs.dmg} dmg`, 560, y + 1, 12.5, '#b91c1c', '800', 'right', 'Arial');
    text(ctx, `${hs.kills} kills`, 640, y + 1, 12.5, '#451a03', '800', 'right', 'Arial');
    text(ctx, hs.heals ? `${hs.heals} healed` : '—', 734, y + 1, 12.5, '#15803d', '800', 'right', 'Arial');
  });
  text(ctx, '🦸 THE BANNER STILL FLIES', 940, 462, 13.5, '#451a03', '800', 'center');
  HEROES.forEach((h, i) => {
    const st = heroState(h.id); const x = 812 + (i % 4) * 66; const y = 476 + Math.floor(i / 4) * 74;
    portrait(ctx, { ...h, level: st.level }, x, y, 54, 50);
    text(ctx, `${h.name} Lv${st.level}`, x + 27, y + 60, 10.5, '#292524', '800', 'center');
  });
  const next = v.idx + 1;
  if (next < 3) button(230, 622, 340, 42, `⚔ Chapter ${next + 1}: ${CHAPTERS[next].short}`, () => startChapter(next), { color: ['#f87171', '#dc2626'], fg: '#fff', size: 15 });
  else button(230, 622, 340, 42, '👑 Campaign complete!', () => { G.screen = 'campaign'; }, { color: ['#fbbf24', '#d97706'], size: 15 });
  button(590, 622, 340, 42, '🎒 War Camp (shop · forge · convoy)', () => { G.screen = 'prep'; }, { size: 14.5 });
}
function drawDefeat(t) {
  skyBg('#475569', '#94a3b8', '#e2e8f0');
  panel(ctx, 340, 150, 600, 400, 'rgba(255,251,235,0.98)', '#991b1b');
  text(ctx, '💀 THE BANNER FALLS', W / 2, 220, 42, '#991b1b', '800', 'center');
  wrap('Seren has fallen and the company retreats under a grey sky. The banner can be raised again — check the danger zone (D), use forests and forts, heal with Mira, and strike with triangle advantage.',
    400, 272, 480, 15, '#44403c', 21);
  const idx = B() ? B().idx : 0;
  button(440, 420, 400, 48, `⚔ Retry ${CHAPTERS[idx].name}`, () => startChapter(idx), { color: ['#f87171', '#dc2626'], fg: '#fff', size: 16 });
  button(440, 482, 400, 42, '🗺 Back to campaign map', () => { G.screen = 'campaign'; }, { size: 15 });
}
function drawHelp() {
  ctx.fillStyle = 'rgba(28,25,23,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 240, 70, 800, 580, 'rgba(255,251,235,0.99)');
  text(ctx, '❓ HOW TO PLAY — Bannerfall Tactics', W / 2, 108, 26, '#451a03', '800', 'center');
  const lines = [
    ['🎯 Goal', 'Clear 3 chapters: rout Emberford, defend the River Chapel 6 turns, seize the Throne of Cinders. If Seren falls, you lose. Pick Story/Normal/Hard on the map.'],
    ['⚑ Deployment', 'Before each battle, click a hero then a glowing green tile to swap starting positions. Press Begin Battle (or Enter) when the line is set.'],
    ['🖱 Move & fight', 'Click a hero: blue tiles = movement, red = attack reach. Click a blue tile to move, then Attack / Art / Heal / Item / Wait. Clicking a foe in range attacks at once.'],
    ['⚔ Forecast', 'Every attack previews DMG × strikes, HIT%, CRIT%, the counter, triangle, high ground, bond and status odds. Sword > Axe > Lance > Sword. SPD +4 doubles. Crits ×3.'],
    ['♥ Bonds', 'Adjacent allies grant +5 Hit/Avoid each. Named bonded pairs (Seren♥Bram, Wren♥Nyx…) standing adjacent gain +10 Hit/Crit/Avoid — pink heart links show it.'],
    ['☠♨ Status', 'Venom tomes poison, fire burns: damage ticks each phase. Mira’s staff and Antidotes cure. Meteor Call always burns; Shadowstep always poisons.'],
    ['♛ Bosses', 'Bosses enrage at half HP (+Str/Spd). Malachar telegraphs a 3×3 Cinder Nova — red tiles detonate next enemy phase, so move out! Reinforcements arrive on schedule.'],
    ['🌲 Terrain', 'Forest +1Def/+20Avo · Hill high ground (+1 dmg/+10 hit attacking) · Fort heals 6 · Village & chest: stand there to claim · River/mountains impassable.'],
    ['🎒 War Camp', 'Shop, forge weapons +1 Mt (max +3; weapons break at 0 uses!), move items through the convoy, promote Lv 3+ heroes with a Master Seal.'],
    ['⛩ Shrines', 'Two War Shrines per chapter (gold arch). Stand on one and Claim it: every hero gains +1 DMG / +5 Hit for the chapter (stacks ×2), claimant heals 12, +250 gold. A foe standing on a shrine blocks the claim.'],
    ['🔥 Chain & sky', 'Hero hits build the Banner Chain (×8): +2 Hit/+1 Crit per link, kills double, a miss breaks it. Weather cycles each turn with real effects (HUD shows now → next). Gold marker = objective; beat par for S-pace.'],
    ['⌨ Keys', 'Arrows/WASD cursor · Enter confirm/Begin · Tab next hero · E end turn · D danger zone · H help · M mute · Esc cancel. Progress saves automatically.'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 130 + i * 40;
    text(ctx, head, 276, y, 15.5, '#7c2d12', '800');
    wrap(body, 430, y, 560, 13.5, '#44403c', 18);
  });
  button(520, 606, 240, 38, '⚔ Back to the battle', () => { G.help = false; }, { color: ['#f87171', '#dc2626'], fg: '#fff' });
}

// ---------- input ----------
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('mousemove', (e) => {
  G.mouse = canvasPos(e);
  if (G.screen === 'battle') {
    const gx = Math.floor((G.mouse.x - GX) / TILE); const gy = Math.floor((G.mouse.y - GY) / TILE);
    G.hover = inBounds(gx, gy, GW, GH) ? { x: gx, y: gy } : null;
  }
});
canvas.addEventListener('click', (e) => {
  sfx.unlock();
  const p = canvasPos(e); G.mouse = p;
  if (G.help) {
    for (const btn of [...G.buttons].reverse()) {
      if (p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) { btn.action(); return; }
    }
    G.help = false; return;
  }
  for (const btn of [...G.buttons].reverse()) {
    if (!btn.disabled && p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) { btn.action(); return; }
  }
  if (G.screen !== 'battle') return;
  const gx = Math.floor((p.x - GX) / TILE); const gy = Math.floor((p.y - GY) / TILE);
  if (inBounds(gx, gy, GW, GH)) tileClick(gx, gy);
});
async function tileClick(gx, gy) {
  const b = B();
  if (!b || b.animating || b.over) return;
  if (b.phase === 'deploy') {
    b.cursor = { x: gx, y: gy };
    const clicked = unitAt(gx, gy);
    const sel = b.selectedId ? byId(b.selectedId) : null;
    if (sel && (!clicked || clicked.id !== sel.id) && b.deployTiles.some((t) => t.x === gx && t.y === gy)) {
      const other = unitAt(gx, gy);
      if (other && other.side === 'player') { other.x = sel.x; other.y = sel.y; }
      sel.x = gx; sel.y = gy;
      burst(gx, gy, '#4ade80', 10, 80);
      log(`⚑ ${sel.name} deploys at the marked tile.`);
      sfx.confirm();
    } else if (clicked && clicked.side === 'player') { b.selectedId = clicked.id; sfx.select(); }
    else sfx.cancel();
    return;
  }
  if (b.phase !== 'player') return;
  b.cursor = { x: gx, y: gy };
  const clicked = unitAt(gx, gy);
  const sel = b.selectedId ? byId(b.selectedId) : null;
  if (b.mode === 'target' && sel) {
    if (b.healPending && clicked && clicked.side === 'player' && manhattan(sel, clicked) <= 1 && clicked.hp < clicked.maxhp) {
      b.healPending = false; await doHeal(clicked, b.artPending); return;
    }
    if (!b.healPending && clicked && clicked.side === 'enemy' && targetsInRange(sel, 'enemy').includes(clicked)) {
      openForecast(sel, clicked, b.artPending); return;
    }
    b.mode = 'menu'; sfx.cancel(); return;
  }
  if (b.mode === 'forecast') return;
  if (b.mode === 'canto' && sel) {
    if (b.reachable.has(key(gx, gy)) && !(gx === sel.x && gy === sel.y)) {
      b.animating = true; await animateMove(sel, pathTo(gx, gy)); b.animating = false;
    }
    sel.acted = true; clearSelection();
    if (!checkEnd()) {
      const left = b.units.filter((x) => x.side === 'player' && x.hp > 0 && !x.acted);
      if (!left.length) showBanner('ALL HEROES ACTED', 'Press E or End Turn');
    }
    return;
  }
  if (sel && b.mode === 'move') {
    if (clicked && clicked.side === 'enemy' && sel.weapon.type !== 'staff'
      && targetsInRange(sel, 'enemy').includes(clicked)) { openForecast(sel, clicked, false); return; }
    if (clicked && clicked.side === 'player' && clicked.id !== sel.id && !clicked.acted) { selectUnit(clicked); return; }
    if (b.reachable.has(key(gx, gy))) {
      if (gx === sel.x && gy === sel.y) { b.mode = 'menu'; b.movedFrom = null; return; }
      await moveSelected(gx, gy); return;
    }
    sfx.cancel(); return;
  }
  if (sel && b.mode === 'menu') return; // use the menu buttons (or Esc/undo)
  if (clicked && clicked.side === 'player' && !clicked.acted) selectUnit(clicked);
  else if (clicked) sfx.cursor();
}
window.addEventListener('keydown', (e) => {
  sfx.unlock();
  const k = e.code;
  if (k === 'KeyM') { sfx.toggleMute(); return; }
  if (k === 'KeyH') { G.help = !G.help; return; }
  if (G.help) { if (k === 'Escape') G.help = false; return; }
  if (G.screen !== 'battle') {
    if (k === 'Enter' || k === 'Space') {
      if (G.screen === 'campaign') startChapter(Math.min(G.unlocked - 1, 2));
      else if (G.screen === 'victory' && G.lastVictory && G.lastVictory.idx < 2) startChapter(G.lastVictory.idx + 1);
      else if (G.screen === 'defeat') startChapter(B() ? B().idx : 0);
      e.preventDefault();
    }
    return;
  }
  const b = B();
  const moves = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: null, ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  if (k === 'KeyD' && !e.shiftKey) { b.danger = !b.danger; return; }
  if (moves[k]) {
    b.cursor.x = clamp(b.cursor.x + moves[k][0], 0, GW - 1);
    b.cursor.y = clamp(b.cursor.y + moves[k][1], 0, GH - 1);
    G.hover = { ...b.cursor }; sfx.cursor(); e.preventDefault(); return;
  }
  if (k === 'Enter' || k === 'Space') {
    if (b.phase === 'deploy' && !b.selectedId) beginBattle();
    else tileClick(b.cursor.x, b.cursor.y);
    e.preventDefault(); return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    const ready = b.units.filter((u) => u.side === 'player' && u.hp > 0 && !u.acted);
    if (ready.length) {
      const cur = ready.findIndex((u) => u.id === b.selectedId);
      selectUnit(ready[(cur + 1) % ready.length]);
    }
    return;
  }
  if (k === 'KeyE') { if (b.phase === 'deploy') beginBattle(); else endTurn(); return; }
  if (k === 'Escape') {
    if (b.mode === 'forecast') { b.forecast = null; b.mode = b.movedFrom ? 'menu' : 'move'; }
    else if (b.mode === 'target') b.mode = 'menu';
    else if (b.mode === 'menu' && b.movedFrom) {
      const sel = byId(b.selectedId); sel.x = b.movedFrom.x; sel.y = b.movedFrom.y; selectUnit(sel);
    } else clearSelection();
    sfx.cancel();
  }
});

// ---------- screenshot staging (?shot=cover|campaign|prep|victory) ----------
function stageShot(name) {
  if (name === 'campaign') {
    G.cleared = [0]; G.unlocked = 2; G.gold = 4850; G.difficulty = 'normal';
    G.achievements = new Set(['first-blood', 'crit', 'village', 'rout', 'bond', 'forge', 'level5']);
    heroState('seren').level = 4; heroState('wren').level = 3; heroState('mira').level = 3;
    heroState('seren').forge = 1;
    G.screen = 'campaign';
  } else if (name === 'prep') {
    G.gold = 6200; G.cleared = [0, 1]; G.unlocked = 3;
    const levels = { seren: 6, bram: 5, wren: 5, isolde: 6, mira: 5, cassian: 5, nyx: 6 };
    for (const h of G.heroes) {
      h.level = levels[h.id]; h.exp = 40 + (h.level * 7) % 50;
      for (const k of Object.keys(h.stats)) h.stats[k] += h.level - 1;
      h.items = ['vulnerary', 'antidote'];
    }
    heroState('seren').items = ['vulnerary', 'seal', 'elixir'];
    heroState('seren').forge = 2;
    heroState('nyx').promoted = true;
    G.convoy = ['elixir', 'antidote', 'pureWater', 'tonic', 'vulnerary'];
    G.prepSel = 'seren'; G.screen = 'prep';
  } else if (name === 'victory') {
    G.gold = 9250; G.cleared = [0, 1, 2]; G.unlocked = 3; G.difficulty = 'hard';
    G.achievements = new Set(ACHIEVEMENTS.map((a) => a.id));
    for (const h of G.heroes) { h.level = 7; }
    const heroStats = [
      { id: 'seren', name: 'Seren', level: 7, dmg: 86, kills: 3, heals: 0, fallen: false, score: 140 },
      { id: 'isolde', name: 'Isolde', level: 7, dmg: 74, kills: 2, heals: 0, fallen: false, score: 110 },
      { id: 'wren', name: 'Wren', level: 7, dmg: 58, kills: 2, heals: 0, fallen: false, score: 94 },
      { id: 'nyx', name: 'Nyx', level: 7, dmg: 51, kills: 1, heals: 0, fallen: false, score: 69 },
      { id: 'cassian', name: 'Cassian', level: 7, dmg: 44, kills: 1, heals: 0, fallen: false, score: 62 },
      { id: 'mira', name: 'Mira', level: 7, dmg: 0, kills: 0, heals: 57, fallen: false, score: 57 },
      { id: 'bram', name: 'Bram', level: 7, dmg: 33, kills: 0, heals: 0, fallen: false, score: 33 },
    ];
    G.lastVictory = { idx: 2, reason: 'Seren seizes the Throne of Cinders — Dawnmere is free and the banner flies again!',
      reward: 3750, rating: 'S', turns: 7, fallen: [], kills: 9, heroStats, mvp: heroStats[0], difficulty: 'hard', chainBest: 8 };
    startChapter(2, { skipDeploy: true }); G.screen = 'victory'; G.banner = null;
  } else { // cover: Chapter 3 boss fight — forecast, bonds, status, nova telegraph, danger zone
    G.difficulty = 'hard';
    for (const h of G.heroes) {
      h.level = 6; h.exp = 55;
      for (const k of Object.keys(h.stats)) h.stats[k] += 4;
    }
    heroState('seren').forge = 2;
    startChapter(2, { skipDeploy: true });
    const b = B(); b.turn = 5; b.danger = false; G.banner = null; // clean cover: no danger wash
    b.shrines[0].claimed = true; b.shrineBlessing = 1; // west shrine claimed, east one still gold
    b.chain = 5; b.chainBest = 7; // Banner Chain mid-streak; turn 5 = ember squall
    const place = (id, x, y, hp) => { const u = byId(id); u.x = x; u.y = y; if (hp) u.hp = hp; return u; };
    place('seren', 8, 4); place('bram', 8, 5); place('cassian', 7, 3);
    place('mira', 6, 5); place('isolde', 6, 4); place('wren', 5, 6); place('nyx', 5, 5);
    const foes = b.units.filter((u) => u.side === 'enemy');
    // foes order: guard(knight) guard(soldier) duelist bow pyromancer lancer berserker guard(knight) MALACHAR
    const spots = [[11, 1, null], [9, 6, 18], [9, 3, 15], [11, 2, null], [10, 5, null], [10, 7, null], [9, 4, 24], [11, 4, null], [12, 0, 19]];
    foes.forEach((e, i) => { e.x = spots[i][0]; e.y = spots[i][1]; if (spots[i][2]) e.hp = spots[i][2]; });
    const malachar = foes[8];
    malachar.enraged = true; malachar.str += 3; malachar.spd += 2;
    byId('bram').status = { type: 'burn', turns: 2 };
    byId('bram').hp = 26;
    foes[6].status = { type: 'poison', turns: 3 }; // berserker, forecast target
    byId('seren').gauge = 100; byId('isolde').gauge = 84; byId('wren').gauge = 68; byId('nyx').gauge = 100;
    byId('cassian').acted = true;
    b.telegraph = { cx: 6, cy: 5, tiles: [] };
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) b.telegraph.tiles.push({ x: 6 + dx, y: 5 + dy });
    G.log = [
      '♛ MALACHAR is ENRAGED! Cinder Nova telegraphed on the red tiles — move out!',
      '♥ Oathbound: Seren and Bram stand together (+10 Hit/Crit/Avoid).',
      '☠ Nyx’s Shadowstep poisons the Berserker. ♨ Bram is burning — Mira, cure him!',
      '🔥 Banner Chain ×5! Heroes +10 Hit / +5 Crit — a miss breaks it. 🔥 Ember squall: tomes +2 dmg.',
      '⛩ Isolde claimed the west War Shrine — blessing ×1: all heroes +1 DMG / +5 Hit. One shrine remains!',
      '✦ Seren’s Dawnfall Strike is READY — forecast vs the poisoned Berserker! 🎯 Seize the throne (gold marker).',
    ];
    const seren = byId('seren');
    selectUnit(seren);
    openForecast(seren, foes[6], true);
    b.cursor = { x: 9, y: 4 }; G.hover = { x: 9, y: 4 };
  }
  window.__shotReady = true;
}

// ---------- main loop ----------
load();
if (params.has('shot')) stageShot(params.get('shot'));
else G.screen = 'campaign';
function frame(t) {
  G.buttons = [];
  ctx.save();
  if (t < G.shakeUntil) ctx.translate((rng() - 0.5) * 9, (rng() - 0.5) * 7);
  if (G.screen === 'battle') drawBattle(t);
  else if (G.screen === 'prep') drawPrep(t);
  else if (G.screen === 'victory') drawVictory(t);
  else if (G.screen === 'defeat') drawDefeat(t);
  else drawCampaign(t);
  if (G.help) drawHelp();
  ctx.restore();
  if (G.critBanner && t < G.critBanner.until) {
    const age = 1 - (G.critBanner.until - t) / 950;
    ctx.save(); ctx.globalAlpha = Math.min(1, age * 6, (1 - age) * 4 + 0.25);
    const scale = 1 + Math.max(0, 0.35 - age) * 0.9;
    ctx.translate(W / 2, 250); ctx.scale(scale, scale);
    ctx.font = '800 44px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(69,26,3,0.9)';
    ctx.strokeText(G.critBanner.text, 0, 0);
    const g = ctx.createLinearGradient(0, -26, 0, 26);
    g.addColorStop(0, '#fef08a'); g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g; ctx.fillText(G.critBanner.text, 0, 0);
    ctx.restore();
  }
  if (G.toast && t < G.toast.until) {
    ctx.save();
    const w = ctx.measureText(G.toast.text).width;
    panel(ctx, (W - 620) / 2, 640, 620, 44, 'rgba(69,26,3,0.95)', '#fbbf24');
    text(ctx, G.toast.text, W / 2, 662, 15, '#fde68a', '800', 'center');
    ctx.restore();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// debug / playtest hook (also handy for curious players in the console)
window.__game = G;
window.__bannerfall = {
  startChapter, beginBattle, selectUnit, tileClick, endTurn, byId, forecast, reachable,
  activeBond, telegraphNova, applyStatus, openChest, claimShrine, menuActions, weatherNow, objectiveTile, threatCount,
  tileCenter: (x, y) => ({ x: GX + x * TILE + TILE / 2, y: GY + y * TILE + TILE / 2 }),
  forceVictory: () => victory('Rout complete — every enemy defeated!'),
};
document.getElementById('status').textContent =
  'Bannerfall Tactics: click a hero to see blue movement and red attack ranges, move, then attack with a combat forecast. E ends the turn, H shows help.';
