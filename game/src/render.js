// render.js — all canvas painting primitives: panels, bars, portraits, unit
// sprites (drawn per class with weapon, cape, horse, shield, staff…), terrain
// tiles (plains/forest/hill/river/bridge/fort/village/mountain/throne) and the
// campaign-map scenery. Everything is procedural — no image assets.
import { hashStr, mulberry } from './util.js';

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export function panel(ctx, x, y, w, h, fill = 'rgba(255,251,235,0.96)', stroke = '#92400e') {
  ctx.save();
  ctx.shadowColor = 'rgba(60,30,0,0.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  rr(ctx, x, y, w, h, 10); ctx.fillStyle = fill; ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 10); ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
  rr(ctx, x + 4, y + 4, w - 8, h - 8, 7); ctx.strokeStyle = 'rgba(146,64,14,0.35)'; ctx.lineWidth = 1; ctx.stroke();
}
export function text(ctx, s, x, y, size = 14, color = '#292524', weight = '600', align = 'left', font = 'Georgia, serif') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
export function bar(ctx, x, y, w, h, frac, fg, bg = '#44403c') {
  rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = bg; ctx.fill();
  if (frac > 0) { rr(ctx, x + 1, y + 1, Math.max(h - 2, (w - 2) * Math.min(1, frac)), h - 2, (h - 2) / 2); ctx.fillStyle = fg; ctx.fill(); }
  rr(ctx, x, y, w, h, h / 2); ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1; ctx.stroke();
}
export function hpColor(frac) { return frac > 0.55 ? '#22c55e' : frac > 0.28 ? '#f59e0b' : '#ef4444'; }

// ---- portraits: bust with class accessory, hair style keyed by unit id ----
export function portrait(ctx, unit, x, y, w, h) {
  const c = unit.colors;
  ctx.save(); rr(ctx, x, y, w, h, 8); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#fef3c7'); g.addColorStop(0.55, c.main); g.addColorStop(1, c.cape);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  // sun rays behind head
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(x + w / 2, y + h * 0.42);
    ctx.lineTo(x + w / 2 + Math.cos(a - 0.16) * w, y + h * 0.42 + Math.sin(a - 0.16) * w);
    ctx.lineTo(x + w / 2 + Math.cos(a + 0.16) * w, y + h * 0.42 + Math.sin(a + 0.16) * w);
    ctx.closePath(); ctx.fill();
  }
  const cx = x + w / 2; const headR = w * 0.21; const headY = y + h * 0.42;
  // cape + shoulders / armour
  ctx.fillStyle = c.cape;
  ctx.beginPath(); ctx.moveTo(cx - w * 0.46, y + h); ctx.lineTo(cx - w * 0.30, y + h * 0.62);
  ctx.lineTo(cx + w * 0.30, y + h * 0.62); ctx.lineTo(cx + w * 0.46, y + h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.main;
  ctx.beginPath(); ctx.moveTo(cx - w * 0.34, y + h); ctx.lineTo(cx - w * 0.22, y + h * 0.64);
  ctx.lineTo(cx + w * 0.22, y + h * 0.64); ctx.lineTo(cx + w * 0.34, y + h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.trim; ctx.fillRect(cx - w * 0.035, y + h * 0.64, w * 0.07, h * 0.36);
  ctx.beginPath(); ctx.arc(cx, y + h * 0.74, w * 0.07, 0, 7); ctx.fillStyle = '#fbbf24'; ctx.fill();
  ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.5; ctx.stroke();
  // neck + head
  ctx.fillStyle = c.skin; ctx.fillRect(cx - headR * 0.32, headY + headR * 0.55, headR * 0.64, headR * 0.7);
  ctx.beginPath(); ctx.arc(cx, headY, headR, 0, 7); ctx.fill();
  // hair: style by hash — long sides, spiky, bun, hood
  const style = hashStr(unit.id || unit.name) % 4;
  ctx.fillStyle = c.hair;
  ctx.beginPath(); ctx.arc(cx, headY - headR * 0.18, headR * 1.04, Math.PI, 0); ctx.fill();
  if (style === 0) { // long
    ctx.fillRect(cx - headR * 1.04, headY - headR * 0.2, headR * 0.42, headR * 1.9);
    ctx.fillRect(cx + headR * 0.62, headY - headR * 0.2, headR * 0.42, headR * 1.9);
  } else if (style === 1) { // spiky
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * headR * 0.42 - headR * 0.24, headY - headR * 0.72);
      ctx.lineTo(cx + i * headR * 0.42, headY - headR * 1.45);
      ctx.lineTo(cx + i * headR * 0.42 + headR * 0.24, headY - headR * 0.72); ctx.closePath(); ctx.fill();
    }
  } else if (style === 2) { // bun + sides
    ctx.beginPath(); ctx.arc(cx, headY - headR * 1.18, headR * 0.42, 0, 7); ctx.fill();
    ctx.fillRect(cx - headR * 1.02, headY - headR * 0.2, headR * 0.34, headR * 1.1);
    ctx.fillRect(cx + headR * 0.68, headY - headR * 0.2, headR * 0.34, headR * 1.1);
  } else { // hood
    ctx.beginPath(); ctx.arc(cx, headY - headR * 0.05, headR * 1.28, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(cx + headR * 1.05, headY + headR * 1.3); ctx.lineTo(cx - headR * 1.05, headY + headR * 1.3);
    ctx.closePath(); ctx.fillStyle = c.main; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, headY, headR * 0.92, 0, 7); ctx.fillStyle = c.skin; ctx.fill();
    ctx.fillStyle = c.hair; ctx.beginPath(); ctx.arc(cx, headY - headR * 0.3, headR * 0.92, Math.PI, 0); ctx.fill();
  }
  // circlet / crown for lord & boss
  if (unit.cls === 'lord' || unit.boss) {
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(cx - headR * 0.95, headY - headR * 0.92, headR * 1.9, headR * 0.3);
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * headR * 0.62 - headR * 0.2, headY - headR * 0.92);
      ctx.lineTo(cx + i * headR * 0.62, headY - headR * 1.34);
      ctx.lineTo(cx + i * headR * 0.62 + headR * 0.2, headY - headR * 0.92); ctx.closePath(); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(cx, headY - headR * 0.77, headR * 0.16, 0, 7); ctx.fillStyle = '#dc2626'; ctx.fill();
  }
  // eyes + brows + mouth + blush
  ctx.fillStyle = '#1c1917';
  ctx.beginPath(); ctx.arc(cx - headR * 0.36, headY + headR * 0.08, headR * 0.1, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + headR * 0.36, headY + headR * 0.08, headR * 0.1, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(28,25,23,0.7)'; ctx.lineWidth = Math.max(1.4, w * 0.016);
  ctx.beginPath(); ctx.moveTo(cx - headR * 0.52, headY - headR * 0.22); ctx.lineTo(cx - headR * 0.2, headY - headR * 0.16); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + headR * 0.52, headY - headR * 0.22); ctx.lineTo(cx + headR * 0.2, headY - headR * 0.16); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, headY + headR * 0.42, headR * 0.3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.fillStyle = 'rgba(244,114,182,0.45)';
  ctx.beginPath(); ctx.arc(cx - headR * 0.62, headY + headR * 0.34, headR * 0.18, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + headR * 0.62, headY + headR * 0.34, headR * 0.18, 0, 7); ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 8); ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2; ctx.stroke();
}

// ---- battlefield sprite, centred on tile (cx,cy), tile size s ----
export function unitSprite(ctx, unit, cx, cy, s, t, opts = {}) {
  const c = unit.colors;
  const bob = opts.acted ? 0 : Math.sin(t / 420 + (unit.phaseOff || 0)) * s * 0.03;
  const baseY = cy + s * 0.34 + bob * 0.3;
  ctx.save();
  if (opts.acted) ctx.globalAlpha = 0.62;
  // shadow + side ring
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.4, s * 0.34, s * 0.12, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#2563eb' : '#dc2626';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.4, s * 0.36, s * 0.14, 0, 0, 7); ctx.stroke();
  if (unit.cls === 'cavalier') { // horse
    ctx.fillStyle = '#b45309';
    ctx.beginPath(); ctx.ellipse(cx, baseY - s * 0.08, s * 0.36, s * 0.2, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + s * 0.34, baseY - s * 0.3, s * 0.16, s * 0.12, -0.6, 0, 7); ctx.fill();
    ctx.fillStyle = '#78350f';
    for (const dx of [-0.26, -0.12, 0.16, 0.28]) ctx.fillRect(cx + dx * s - 2, baseY + s * 0.05, 4.5, s * 0.3);
    ctx.beginPath(); ctx.moveTo(cx - s * 0.36, baseY - s * 0.18); ctx.lineTo(cx - s * 0.5, baseY + s * 0.16);
    ctx.lineTo(cx - s * 0.3, baseY + s * 0.05); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.main; ctx.fillRect(cx - s * 0.2, baseY - s * 0.3, s * 0.4, s * 0.16);
  }
  const bodyTop = baseY - s * (unit.cls === 'cavalier' ? 0.78 : 0.62);
  // cape
  ctx.fillStyle = c.cape;
  ctx.beginPath(); ctx.moveTo(cx - s * 0.1, bodyTop + s * 0.06);
  ctx.lineTo(cx - s * 0.34, baseY + s * 0.02); ctx.lineTo(cx + s * 0.06, baseY + s * 0.02);
  ctx.closePath(); ctx.fill();
  // body / armour
  const bw = unit.cls === 'knight' || unit.boss ? 0.37 : 0.3;
  ctx.fillStyle = c.main;
  ctx.beginPath(); ctx.moveTo(cx - bw * s, baseY); ctx.lineTo(cx - bw * 0.72 * s, bodyTop);
  ctx.lineTo(cx + bw * 0.72 * s, bodyTop); ctx.lineTo(cx + bw * s, baseY); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.trim; ctx.fillRect(cx - 2.5, bodyTop, 5, baseY - bodyTop);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(cx - bw * 0.72 * s, bodyTop, bw * 0.5 * s, baseY - bodyTop);
  // shield for knight/lord
  if (unit.cls === 'knight' || unit.cls === 'lord' || unit.boss) {
    ctx.fillStyle = unit.side === 'player' ? '#1d4ed8' : '#7f1d1d';
    rr(ctx, cx - s * 0.42, bodyTop + s * 0.08, s * 0.26, s * 0.42, 5); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '⚑', cx - s * 0.29, bodyTop + s * 0.3, s * 0.24, '#fde68a', '700', 'center');
  }
  // head + hair
  const headY = bodyTop - s * 0.17;
  ctx.fillStyle = c.skin; ctx.beginPath(); ctx.arc(cx, headY, s * 0.215, 0, 7); ctx.fill();
  ctx.fillStyle = c.hair; ctx.beginPath(); ctx.arc(cx, headY - s * 0.045, s * 0.225, Math.PI, 0); ctx.fill();
  ctx.fillRect(cx - s * 0.195, headY - s * 0.05, s * 0.09, s * 0.24);
  ctx.fillRect(cx + s * 0.105, headY - s * 0.05, s * 0.09, s * 0.24);
  if (unit.cls === 'lord' || unit.boss) {
    ctx.fillStyle = '#fbbf24'; ctx.fillRect(cx - s * 0.18, headY - s * 0.24, s * 0.36, s * 0.09);
    ctx.beginPath(); ctx.arc(cx, headY - s * 0.195, s * 0.045, 0, 7); ctx.fillStyle = '#dc2626'; ctx.fill();
  }
  ctx.fillStyle = '#1c1917';
  ctx.beginPath(); ctx.arc(cx - s * 0.065, headY + s * 0.02, 1.9, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + s * 0.065, headY + s * 0.02, 1.9, 0, 7); ctx.fill();
  // weapon in right hand
  drawWeapon(ctx, unit.weapon.type, cx + s * 0.26, bodyTop + s * 0.16, s, c);
  ctx.restore();
  // HP bar + level badge (never dimmed)
  const frac = Math.max(0, unit.hp / unit.maxhp);
  bar(ctx, cx - s * 0.4, cy + s * 0.44, s * 0.8, 7, frac, hpColor(frac));
  ctx.beginPath(); ctx.arc(cx - s * 0.42, cy - s * 0.42, 10, 0, 7);
  ctx.fillStyle = unit.side === 'player' ? '#1d4ed8' : '#991b1b'; ctx.fill();
  ctx.strokeStyle = '#fff7ed'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, String(unit.level), cx - s * 0.42, cy - s * 0.42 + 0.5, 11, '#fff', '800', 'center', 'Arial');
  if (unit.boss) text(ctx, '♛ BOSS', cx, cy - s * 0.52, 11, '#fbbf24', '800', 'center', 'Arial');
}
function drawWeapon(ctx, type, x, y, s, c) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  if (type === 'sword') {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s * 0.3, -s * 0.42); ctx.stroke();
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(s * 0.05, -s * 0.07); ctx.lineTo(s * 0.32, -s * 0.46); ctx.stroke();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-s * 0.02, -s * 0.12); ctx.lineTo(s * 0.14, -s * 0.01); ctx.stroke();
  } else if (type === 'lance') {
    ctx.beginPath(); ctx.moveTo(-s * 0.08, s * 0.3); ctx.lineTo(s * 0.2, -s * 0.52); ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(s * 0.2, -s * 0.62); ctx.lineTo(s * 0.27, -s * 0.44); ctx.lineTo(s * 0.13, -s * 0.44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.cape;
    ctx.beginPath(); ctx.moveTo(s * 0.17, -s * 0.42); ctx.lineTo(s * 0.42, -s * 0.34); ctx.lineTo(s * 0.15, -s * 0.28); ctx.closePath(); ctx.fill();
  } else if (type === 'axe') {
    ctx.beginPath(); ctx.moveTo(0, s * 0.22); ctx.lineTo(s * 0.16, -s * 0.36); ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.arc(s * 0.2, -s * 0.32, s * 0.17, -1.2, 1.5); ctx.lineTo(s * 0.14, -s * 0.32); ctx.closePath(); ctx.fill();
  } else if (type === 'bow') {
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.arc(s * 0.02, -s * 0.12, s * 0.34, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.4;
    const bx = s * 0.02 + Math.cos(1.25) * s * 0.34; const by = Math.sin(1.25) * s * 0.34;
    ctx.beginPath(); ctx.moveTo(bx, -s * 0.12 - by); ctx.lineTo(bx, -s * 0.12 + by); ctx.stroke();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-s * 0.12, -s * 0.12); ctx.lineTo(s * 0.3, -s * 0.12); ctx.stroke();
  } else if (type === 'tome') {
    ctx.fillStyle = '#7c3aed'; rr(ctx, -s * 0.02, -s * 0.2, s * 0.3, s * 0.38, 3); ctx.fill();
    ctx.fillStyle = '#fef9c3'; rr(ctx, s * 0.02, -s * 0.16, s * 0.22, s * 0.3, 2); ctx.fill();
    text(ctx, '✦', s * 0.13, -s * 0.01, s * 0.24, '#7c3aed', '800', 'center');
    ctx.fillStyle = 'rgba(192,132,252,0.85)';
    ctx.beginPath(); ctx.arc(s * 0.3, -s * 0.34, 4.5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.42, -s * 0.2, 3.2, 0, 7); ctx.fill();
  } else if (type === 'staff') {
    ctx.beginPath(); ctx.moveTo(0, s * 0.3); ctx.lineTo(s * 0.12, -s * 0.44); ctx.stroke();
    ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(s * 0.14, -s * 0.5, s * 0.11, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff7ed'; ctx.beginPath(); ctx.arc(s * 0.14, -s * 0.5, s * 0.055, 0, 7); ctx.fill();
    text(ctx, '✚', s * 0.14, -s * 0.5, s * 0.13, '#b45309', '800', 'center');
  }
  ctx.restore();
}

// ---- terrain tiles ----
const BASE = {
  '.': ['#86d95e', '#7ccc52'], R: ['#e7c98a', '#dfbd76'], F: ['#5cb85c', '#4fae52'],
  H: ['#a8d86e', '#9ccb5e'], W: ['#38bdf8', '#2bb3f0'], B: ['#c98d54', '#bd8148'],
  T: ['#d6c9a8', '#cbbd97'], V: ['#8fd95e', '#83cb52'], M: ['#a8a29e', '#9c968f'],
  G: ['#e7c98a', '#d9b96a'], S: ['#fde68a', '#fcd34d'],
};
export function terrainTile(ctx, code, x, y, s, gx, gy, t) {
  const [a, b] = BASE[code] || BASE['.'];
  ctx.fillStyle = (gx + gy) % 2 ? a : b;
  ctx.fillRect(x, y, s, s);
  const rng = mulberry(hashStr(`${gx},${gy},${code}`));
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip();
  if (code === '.' || code === 'V' || code === 'F' || code === 'H') {
    ctx.strokeStyle = 'rgba(21,101,52,0.5)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 7; i++) {
      const px = x + 5 + rng() * (s - 10); const py = y + 8 + rng() * (s - 12);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 2.5, py - 6); ctx.moveTo(px, py); ctx.lineTo(px + 2.5, py - 7); ctx.stroke();
    }
    if (rng() > 0.55) { // wildflowers
      const cols = ['#f472b6', '#facc15', '#ffffff', '#fb923c'];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = cols[Math.floor(rng() * 4)];
        ctx.beginPath(); ctx.arc(x + 6 + rng() * (s - 12), y + 6 + rng() * (s - 12), 2.4, 0, 7); ctx.fill();
      }
    }
  }
  if (code === 'R' || code === 'G') {
    ctx.fillStyle = 'rgba(146,64,14,0.25)';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(x + rng() * s, y + rng() * s, 4 + rng() * 5, 2.6, 0, 0, 7); ctx.fill(); }
  }
  if (code === 'F') {
    for (const [dx, dy, r] of [[0.3, 0.36, 0.3], [0.68, 0.3, 0.26], [0.5, 0.62, 0.32]]) {
      ctx.fillStyle = '#78350f'; ctx.fillRect(x + dx * s - 2.5, y + dy * s + r * s * 0.4, 5, s * 0.24);
      ctx.fillStyle = '#15803d'; ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(x + dx * s - r * s * 0.3, y + dy * s - r * s * 0.35, r * s * 0.62, 0, 7); ctx.fill();
      ctx.fillStyle = '#86efac'; ctx.beginPath(); ctx.arc(x + dx * s - r * s * 0.42, y + dy * s - r * s * 0.5, r * s * 0.3, 0, 7); ctx.fill();
    }
  }
  if (code === 'H') {
    ctx.fillStyle = '#84cc16';
    ctx.beginPath(); ctx.moveTo(x + 3, y + s - 4); ctx.lineTo(x + s * 0.5, y + s * 0.16); ctx.lineTo(x + s - 3, y + s - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#bef264';
    ctx.beginPath(); ctx.moveTo(x + s * 0.36, y + s * 0.44); ctx.lineTo(x + s * 0.5, y + s * 0.16); ctx.lineTo(x + s * 0.64, y + s * 0.44); ctx.closePath(); ctx.fill();
  }
  if (code === 'W') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const wy = y + s * (0.24 + i * 0.26) + Math.sin(t / 500 + gx + i) * 2;
      ctx.beginPath();
      for (let px = 0; px <= s; px += 6) ctx.lineTo(x + px, wy + Math.sin((px / s) * 6.28 + t / 380 + gy) * 2.4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(186,230,253,0.6)';
    ctx.beginPath(); ctx.ellipse(x + s * 0.3, y + s * 0.2, s * 0.2, 3.4, 0, 0, 7); ctx.fill();
  }
  if (code === 'B') {
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(x, y, s, 7); ctx.fillRect(x, y + s - 7, s, 7);
    ctx.strokeStyle = 'rgba(69,26,3,0.65)'; ctx.lineWidth = 2;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + (s / 5) * i, y + 4); ctx.lineTo(x + (s / 5) * i, y + s - 4); ctx.stroke(); }
    ctx.fillStyle = '#92400e'; ctx.fillRect(x, y + 3, s, 5); ctx.fillRect(x, y + s - 8, s, 5);
  }
  if (code === 'T' || code === 'G') {
    ctx.fillStyle = code === 'G' ? '#b45309' : '#a8a29e';
    ctx.fillRect(x + 5, y + 8, s - 10, s - 14);
    ctx.fillStyle = code === 'G' ? '#f59e0b' : '#d6d3d1';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 6 + i * (s - 14) / 3.4, y + 3, 7, 10);
    ctx.fillStyle = '#44403c'; rr(ctx, x + s / 2 - 7, y + s - 24, 14, 20, 6); ctx.fill();
    ctx.fillStyle = '#fde68a'; ctx.fillRect(x + 11, y + 18, 6, 8); ctx.fillRect(x + s - 17, y + 18, 6, 8);
    if (code === 'G') text(ctx, '♛', x + s / 2, y + 20, 19, '#fbbf24', '800', 'center');
    else { ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x + s / 2, y + 2); ctx.lineTo(x + s / 2, y + 16); ctx.stroke();
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(x + s / 2, y + 2); ctx.lineTo(x + s / 2 + 13, y + 6); ctx.lineTo(x + s / 2, y + 11); ctx.closePath(); ctx.fill(); }
  }
  if (code === 'V') {
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(x + s * 0.22, y + s * 0.42, s * 0.56, s * 0.4);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(x + s * 0.14, y + s * 0.44); ctx.lineTo(x + s * 0.5, y + s * 0.14); ctx.lineTo(x + s * 0.86, y + s * 0.44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#78350f'; ctx.fillRect(x + s * 0.44, y + s * 0.6, s * 0.14, s * 0.22);
    ctx.fillStyle = '#fde68a'; ctx.fillRect(x + s * 0.28, y + s * 0.54, 7, 7); ctx.fillRect(x + s * 0.66, y + s * 0.54, 7, 7);
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + s * 0.82, y + s * 0.2); ctx.lineTo(x + s * 0.82, y + s * 0.5); ctx.stroke();
    ctx.fillStyle = '#2563eb'; ctx.beginPath(); ctx.moveTo(x + s * 0.82, y + s * 0.2); ctx.lineTo(x + s * 0.98, y + s * 0.27); ctx.lineTo(x + s * 0.82, y + s * 0.35); ctx.closePath(); ctx.fill();
  }
  if (code === 'M') {
    ctx.fillStyle = '#78716c';
    ctx.beginPath(); ctx.moveTo(x + 1, y + s - 2); ctx.lineTo(x + s * 0.5, y + 4); ctx.lineTo(x + s - 1, y + s - 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(x + s * 0.38, y + s * 0.3); ctx.lineTo(x + s * 0.5, y + 4); ctx.lineTo(x + s * 0.62, y + s * 0.3);
    ctx.lineTo(x + s * 0.54, y + s * 0.22); ctx.lineTo(x + s * 0.46, y + s * 0.34); ctx.closePath(); ctx.fill();
  }
  if (code === 'S') {
    ctx.strokeStyle = 'rgba(180,83,9,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + s * (0.25 + i * 0.25), y + s * (0.35 + (i % 2) * 0.3), 8, 0.2, 2.6); ctx.stroke(); }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(69,26,3,0.16)'; ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
}
