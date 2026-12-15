'use strict';
(() => {
const cv = document.getElementById('c');
const ctx = cv.getContext('2d', { alpha: false });
const $ = id => document.getElementById(id);

// ---------- projection (isometric: x goes right-down, y goes left-down, z goes up) ----------
const HW = 32, HH = 16, ZS = 30;
const PX = (x, y) => (x - y) * HW;
const PY = (x, y, z) => (x + y) * HH - (z || 0) * ZS;
const FONT = 'ui-rounded,"SF Pro Rounded","Arial Rounded MT Bold",Nunito,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';

let W = 0, H = 0, DPR = 1, zoom = 1, time = 0;
const cam = { x: 17.4, y: 14 };
let vx0 = 0, vx1 = 0, vy0 = 0, vy1 = 0;

// ---------- utils ----------
const rnd = (a, b) => b === undefined ? Math.random() * (a === undefined ? 1 : a) : a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const pop = born => { const t = (time - born) / 0.45; return t >= 1 ? 1 : t <= 0 ? 0 : easeOutBack(t); };
function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- drawing helpers (g = any 2d context) ----------
function E(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, 6.2832); g.fill(); }
function RR(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function RF(g, x, y, w, h, r) { RR(g, x, y, w, h, r); g.fill(); }
function TRI(g, ax, ay, bx, by, cx, cy) { g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.closePath(); g.fill(); }
// iso quad / box / line on the main context
function Q(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, fill) {
  ctx.fillStyle = fill; ctx.strokeStyle = fill; ctx.lineWidth = 0.6; ctx.beginPath();
  ctx.moveTo(PX(ax, ay), PY(ax, ay, az)); ctx.lineTo(PX(bx, by), PY(bx, by, bz)); ctx.lineTo(PX(cx, cy), PY(cx, cy, cz)); ctx.lineTo(PX(dx, dy), PY(dx, dy, dz));
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function T3(ax, ay, az, bx, by, bz, cx, cy, cz, fill) {
  ctx.fillStyle = fill; ctx.strokeStyle = fill; ctx.lineWidth = 0.6; ctx.beginPath();
  ctx.moveTo(PX(ax, ay), PY(ax, ay, az)); ctx.lineTo(PX(bx, by), PY(bx, by, bz)); ctx.lineTo(PX(cx, cy), PY(cx, cy, cz)); ctx.closePath(); ctx.fill(); ctx.stroke();
}
function BOX(x0, y0, x1, y1, z0, z1, top, left, right) {
  Q(x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1, left);
  Q(x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1, right);
  Q(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, top);
}
function LN(x0, y0, z0, x1, y1, z1) { ctx.beginPath(); ctx.moveTo(PX(x0, y0), PY(x0, y0, z0)); ctx.lineTo(PX(x1, y1), PY(x1, y1, z1)); ctx.stroke(); }

// ---------- sprites (pre-rendered once) ----------
const SS = 3, SPR = {};
function mk(w, h, ax, ay, draw) {
  const c = document.createElement('canvas'); c.width = w * SS; c.height = h * SS;
  const g = c.getContext('2d'); g.scale(SS, SS); g.translate(ax, ay); g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g); return { c, w, h, ax, ay };
}
function spr(s, x, y, sc) { sc = sc || 1; ctx.drawImage(s.c, x - s.ax * sc, y - s.ay * sc, s.w * sc, s.h * sc); }

function plantArt(g, v) {
  g.fillStyle = 'rgba(60,35,10,.28)'; E(g, 0, 0, 9, 3.2);
  g.strokeStyle = '#3d8a2a'; g.lineWidth = 4.2; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(1.5, -30, 0, -58); g.stroke();
  g.strokeStyle = '#5fb33c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-0.9, -1); g.quadraticCurveTo(0.6, -30, -0.9, -57); g.stroke();
  const leaf = (y, dir, len, droop, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, y + 2.6); g.quadraticCurveTo(dir * len * 0.55, y - 11, dir * len, y + droop); g.quadraticCurveTo(dir * len * 0.5, y - 2, 0, y - 2.6); g.closePath(); g.fill(); };
  const f = v === 1 ? -1 : 1;
  leaf(-11, -f, 17, 5, '#3c8f2a'); leaf(-17, f, 19, 4, '#47a130'); leaf(-29, -f, 18, 1, '#47a130');
  leaf(-37, f, 17, -1, '#56b339'); leaf(-47, -f, 14, -5, '#56b339'); leaf(-52, f, 12, -8, '#68c344');
  g.strokeStyle = '#ead27a'; g.lineWidth = 1.4;
  for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(0, -57); g.lineTo(i * 3.3, -67 + Math.abs(i) * 1.5); g.stroke(); }
  const cob = (x, y, rot) => {
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = '#4c9a2a'; E(g, 0, 3.5, 5.4, 8);
    g.fillStyle = '#f9cb33'; E(g, 0, -2.5, 4.4, 8.6);
    g.fillStyle = '#e6a41c'; g.beginPath(); g.ellipse(0, -2.5, 4.4, 8.6, 0, -1.2, 1.2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)'; E(g, -1.6, -5.5, 1.1, 3.4);
    g.fillStyle = '#6dbb3b'; g.beginPath(); g.moveTo(-5.4, 2); g.quadraticCurveTo(-1, 4, 0.5, -1); g.quadraticCurveTo(3, 6, 5.2, 4); g.quadraticCurveTo(2, 13, -3, 10.5); g.closePath(); g.fill();
    g.restore();
  };
  cob(6.5 * f, -27, 0.4 * f); if (v !== 2) cob(-6 * f, -39, -0.45 * f);
}

function buildSprites() {
  SPR.corn = mk(30, 16, 15, 14, g => {
    g.fillStyle = '#4c9a2a'; g.beginPath(); g.moveTo(-14, -6); g.quadraticCurveTo(-9, -14, -1, -12); g.lineTo(-1, -1.5); g.quadraticCurveTo(-9, 0.5, -14, -6); g.fill();
    g.save(); RR(g, -8, -12, 21.5, 10.5, 5.2); g.clip();
    g.fillStyle = '#f9cb33'; g.fillRect(-9, -13, 24, 12);
    g.fillStyle = '#e8a91d'; g.fillRect(-9, -5.5, 24, 6);
    g.fillStyle = 'rgba(150,95,0,.3)';
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) E(g, -5 + i * 3.4 + (j & 1) * 1.7, -10 + j * 3.2, 0.75, 0.75);
    g.fillStyle = 'rgba(255,255,255,.5)'; RF(g, -3, -11, 12, 2.2, 1.1);
    g.restore();
    g.fillStyle = '#6dbb3b'; g.beginPath(); g.moveTo(-14, -6.5); g.quadraticCurveTo(-7, -9.5, 0.5, -4.5); g.quadraticCurveTo(-6, 0, -14, -6.5); g.fill();
  });
  SPR.egg = mk(18, 21, 9, 19, g => {
    g.fillStyle = '#dcc6a2'; E(g, 0, -9, 7.4, 9.1);
    g.fillStyle = '#fff8ea'; E(g, -0.5, -9.7, 6.7, 8.3);
    g.fillStyle = '#fff'; E(g, -2.4, -13, 1.9, 2.8, -0.4);
  });
  SPR.bread = mk(30, 18, 15, 16, g => {
    g.fillStyle = '#b06c27'; RF(g, -13, -13, 26, 13, 6.5);
    g.fillStyle = '#dd9a45'; RF(g, -12.4, -13.4, 24.8, 10.5, 5.5);
    g.fillStyle = '#efb968'; RF(g, -9.5, -12.6, 19, 4, 2);
    g.strokeStyle = '#fae3b5'; g.lineWidth = 1.6;
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 6.5 - 1.5, -11.5); g.lineTo(i * 6.5 + 1.5, -6.5); g.stroke(); }
  });
  SPR.cash = mk(30, 20, 15, 12, g => {
    const pt = (x, y, z) => [(x - y) * 32, (x + y) * 16 - z * 30];
    const a = 0.25, b = 0.16, zt = 0.1;
    const poly = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); };
    poly([pt(-a, b, 0), pt(a, b, 0), pt(a, b, zt), pt(-a, b, zt)], '#2a8338');
    poly([pt(a, -b, 0), pt(a, b, 0), pt(a, b, zt), pt(a, -b, zt)], '#37a046');
    poly([pt(-a, -b, zt), pt(a, -b, zt), pt(a, b, zt), pt(-a, b, zt)], '#7fdc6c');
    poly([pt(-a * 0.28, -b, zt), pt(a * 0.28, -b, zt), pt(a * 0.28, b, zt), pt(-a * 0.28, b, zt)], '#effce8');
  });
  SPR.pack = mk(22, 15, 11, 13, g => {
    g.fillStyle = '#8a5a2c'; RF(g, -9, -11, 18, 11, 3.5);
    g.fillStyle = '#b9823f'; RF(g, -9.5, -12, 19, 4.5, 2.2);
    g.strokeStyle = 'rgba(60,30,5,.35)'; g.lineWidth = 1;
    for (let i = -6; i <= 6; i += 4) { g.beginPath(); g.moveTo(i, -7); g.lineTo(i, -1.5); g.stroke(); }
  });
  for (let v = 0; v < 3; v++) SPR['plant' + v] = mk(46, 76, 23, 71, g => plantArt(g, v));
  SPR.stub = mk(24, 13, 12, 9, g => {
    g.fillStyle = 'rgba(60,35,10,.3)'; E(g, 0, 0, 8.5, 3);
    g.strokeStyle = '#6aa33e'; g.lineWidth = 3; g.beginPath(); g.moveTo(-1.5, 0); g.lineTo(-2.5, -5); g.stroke();
    g.strokeStyle = '#84ba50'; g.beginPath(); g.moveTo(2.2, 0.5); g.lineTo(3.4, -3.6); g.stroke();
  });
  SPR.tree = mk(88, 112, 44, 104, g => {
    g.fillStyle = 'rgba(0,0,0,.16)'; E(g, 2, 0, 30, 9);
    g.fillStyle = '#7a4f2a'; RF(g, -6, -34, 12, 36, 4); g.fillStyle = '#93633a'; RF(g, -6, -34, 5, 36, 3);
    g.fillStyle = '#3a8f3a'; E(g, 0, -58, 36, 32);
    g.fillStyle = '#4fae45'; E(g, -8, -66, 28, 25); E(g, 14, -52, 20, 18);
    g.fillStyle = '#6bc85a'; E(g, -12, -74, 17, 14); E(g, 12, -62, 11, 9);
    g.fillStyle = 'rgba(255,255,255,.14)'; E(g, -16, -80, 8, 6);
  });
  SPR.bush = mk(60, 42, 30, 36, g => {
    g.fillStyle = 'rgba(0,0,0,.14)'; E(g, 1, 0, 24, 6);
    g.fillStyle = '#3a8f3a'; E(g, 0, -13, 25, 15);
    g.fillStyle = '#4fae45'; E(g, -8, -18, 15, 12); E(g, 10, -14, 13, 10);
    g.fillStyle = '#6bc85a'; E(g, -10, -23, 8, 6);
  });
  SPR.tuft = mk(14, 9, 7, 8, g => {
    g.strokeStyle = '#6fb844'; g.lineWidth = 1.5;
    [[-3, -4], [0, -6], [3.4, -4.4]].forEach(p => { g.beginPath(); g.moveTo(p[0] * 0.3, 0); g.lineTo(p[0], p[1]); g.stroke(); });
  });
  ['#ffffff', '#ffd94a', '#ff9bb5'].forEach((c, i) => {
    SPR['fl' + i] = mk(10, 10, 5, 8, g => {
      g.strokeStyle = '#5aa33a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -4); g.stroke();
      g.fillStyle = c; for (let k = 0; k < 5; k++) E(g, Math.cos(k * 1.257) * 2, -5 + Math.sin(k * 1.257) * 2, 1.5, 1.5);
      g.fillStyle = '#f2a51e'; E(g, 0, -5, 1.1, 1.1);
    });
  });
  SPR.milk = mk(16, 24, 8, 22, g => {
    g.fillStyle = '#c9d4de'; RF(g, -5.3, -15, 10.6, 15, 3.2);
    g.fillStyle = '#ffffff'; RF(g, -4.7, -15.4, 9.4, 14.4, 3); RF(g, -2.6, -19.5, 5.2, 6, 1.5);
    g.fillStyle = '#3f86c0'; RF(g, -3.1, -21, 6.2, 2.7, 1.2);
    g.fillStyle = '#5aa9e6'; RF(g, -4.7, -10.5, 9.4, 4.8, 1);
    g.fillStyle = 'rgba(255,255,255,.8)'; E(g, -2.6, -8.1, 1, 1.6);
  });
  SPR.cheese = mk(28, 18, 14, 16, g => {
    g.fillStyle = '#e3a21a'; g.beginPath(); g.moveTo(-12, -1.5); g.lineTo(11, -1.5); g.lineTo(11, -9); g.lineTo(-12, -5); g.closePath(); g.fill();
    g.fillStyle = '#ffd24a'; g.beginPath(); g.moveTo(-12, -5); g.lineTo(11, -9); g.lineTo(3, -13.5); g.closePath(); g.fill();
    g.fillStyle = '#c98a10'; E(g, 3, -5, 1.7, 1.4); E(g, 7.5, -4.4, 1.2, 1); E(g, -4, -3.7, 1.2, 0.9);
    g.fillStyle = '#f3b92c'; E(g, 3.5, -10.6, 1.5, 0.8);
  });
  SPR.cake = mk(26, 22, 13, 20, g => {
    g.fillStyle = '#7a4226'; RF(g, -10, -10, 20, 10, 3);
    g.fillStyle = '#fff3d6'; g.fillRect(-10, -6.4, 20, 1.9);
    g.fillStyle = '#ff9ec6'; RF(g, -10.7, -13.2, 21.4, 5.6, 2.8); E(g, -6, -8, 2, 2.2); E(g, 1, -7.6, 1.8, 2.4); E(g, 7, -8, 1.9, 2);
    g.fillStyle = 'rgba(255,255,255,.55)'; RF(g, -7, -12.4, 9, 1.6, 0.8);
    g.fillStyle = '#e23c32'; E(g, 0, -15.6, 2.7, 2.7); g.fillStyle = '#fff'; E(g, -0.9, -16.5, 0.8, 0.8);
  });
  // icons for pads (centered, 30x30)
  const icon = draw => mk(30, 30, 15, 15, draw);
  SPR.i_chicken = icon(g => {
    g.fillStyle = '#e23c32'; E(g, -2, -9.5, 3.2, 3); E(g, 2.5, -8.5, 2.6, 2.4);
    g.fillStyle = '#fffaf0'; E(g, -1, 0.5, 9, 9.5);
    g.fillStyle = '#f29b1d'; TRI(g, 6.5, -1.5, 13.5, 1.2, 6.5, 4);
    g.fillStyle = '#e23c32'; E(g, 5.5, 7.5, 1.9, 2.8);
    g.fillStyle = '#222'; E(g, 2.5, -2, 1.5, 1.7);
  });
  SPR.i_basket = icon(g => {
    g.strokeStyle = '#7a4f22'; g.lineWidth = 2.4; g.beginPath(); g.arc(0, -2, 8, Math.PI, 0); g.stroke();
    g.fillStyle = '#8a5a2c'; g.beginPath(); g.moveTo(-11, -2); g.lineTo(11, -2); g.lineTo(8, 10); g.lineTo(-8, 10); g.closePath(); g.fill();
    g.fillStyle = '#b9823f'; RF(g, -12, -4, 24, 5, 2.5);
    g.fillStyle = '#3fae4a'; E(g, 8, -8, 5.5, 5.5); g.fillStyle = '#fff'; g.fillRect(5, -8.9, 6, 1.8); g.fillRect(7.1, -11, 1.8, 6);
  });
  const face = cap => icon(g => {
    g.fillStyle = '#f6cfa5'; E(g, 0, 2, 9, 9.5);
    g.fillStyle = cap; g.beginPath(); g.ellipse(0, -1.5, 9.6, 9, 0, Math.PI, 0); g.fill(); E(g, 6, -1.6, 7.5, 2.6);
    g.fillStyle = '#2e2219'; E(g, -2, 3.5, 1.3, 1.8); E(g, 4, 3.5, 1.3, 1.8);
    g.strokeStyle = '#8a4a34'; g.lineWidth = 1.3; g.beginPath(); g.arc(1, 6, 3, 0.3, 2.84); g.stroke();
  });
  SPR.i_worker = face('#2f9d62'); SPR.i_carrier = face('#7a5bd1');
  SPR.i_boots = icon(g => {
    g.fillStyle = '#c2523a'; RF(g, -6, -11, 9, 17, 3); RF(g, -6, 1, 16, 8, 4);
    g.fillStyle = '#8a3324'; RF(g, -7, 7, 18, 3.5, 1.7);
    g.fillStyle = '#ffd94a'; RF(g, -6, -11, 9, 3.5, 1.7);
    g.strokeStyle = '#fff'; g.lineWidth = 1.8; [[-13, -4], [-14, 1], [-12, 6]].forEach(p => { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + 4.5, p[1]); g.stroke(); });
  });
  SPR.i_house = icon(g => {
    g.fillStyle = '#f4e4c1'; RF(g, -9, -2, 18, 12, 2);
    g.fillStyle = '#cf5a3c'; TRI(g, -12.5, -1, 0, -12, 12.5, -1);
    g.fillStyle = '#8a5a34'; RF(g, -2.5, 2.5, 5, 7.5, 1.5);
    g.fillStyle = '#b9b0a2'; g.fillRect(5, -11, 3.5, 6);
  });
  SPR.i_trophy = icon(g => {
    g.fillStyle = '#d08a00'; E(g, 0.6, 0.8, 8.6, 11);
    g.fillStyle = '#ffd54a'; E(g, 0, 0, 8.2, 10.6);
    g.fillStyle = '#fff3b0'; E(g, -3, -4.5, 2.2, 3.6, -0.4);
  });
  SPR.i_plant = icon(g => { g.drawImage(SPR.plant0.c, -9.5, -15.5, 46 * 0.42, 76 * 0.42); });
  SPR.i_corn = icon(g => { g.rotate(-0.5); g.drawImage(SPR.corn.c, -15, -8, 30, 16); });
  SPR.i_egg = icon(g => { g.drawImage(SPR.egg.c, -9, -11, 18, 21); });
  SPR.i_bread = icon(g => { g.drawImage(SPR.bread.c, -14, -9, 28, 16.8); });
  SPR.i_milk = icon(g => { g.drawImage(SPR.milk.c, -8, -13, 16, 24); });
  SPR.i_cheese = icon(g => { g.drawImage(SPR.cheese.c, -14, -8, 28, 18); });
  SPR.i_cake = icon(g => { g.drawImage(SPR.cake.c, -13, -12, 26, 22); });
  SPR.i_cow = icon(g => {
    g.fillStyle = '#e8dcc0'; TRI(g, -8, -7, -11, -13, -5, -9); TRI(g, 8, -7, 11, -13, 5, -9);
    g.fillStyle = '#f3b6b0'; E(g, -10.5, -3, 3.2, 2.1, 0.4); E(g, 10.5, -3, 3.2, 2.1, -0.4);
    g.fillStyle = '#fffaf0'; E(g, 0, 0, 9, 10);
    g.fillStyle = '#3b2f2a'; E(g, -4.6, -4, 4, 4.8, 0.3);
    g.fillStyle = '#f3b6b0'; E(g, 0, 6.4, 6.6, 4.4);
    g.fillStyle = '#8a4a44'; E(g, -2.3, 6.6, 1, 1.4); E(g, 2.3, 6.6, 1, 1.4);
    g.fillStyle = '#222'; E(g, -3.6, -1.6, 1.3, 1.6); E(g, 3.8, -1.6, 1.3, 1.6);
  });
  SPR.i_feather = icon(g => {
    g.rotate(0.5); g.fillStyle = '#d08a00'; E(g, 0.5, -1.5, 5.4, 11);
    g.fillStyle = '#ffd54a'; E(g, 0, -2, 4.6, 10.2); g.fillStyle = '#fff3b0'; E(g, -1.6, -5, 1.4, 4.6);
    g.strokeStyle = '#a86e00'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 13.5); g.stroke();
  });
  SPR.i_cashbag = icon(g => {
    g.fillStyle = '#8a6a2c'; E(g, 0, 3.8, 10.6, 9.8); RF(g, -4.8, -9.6, 9.6, 6, 2.4);
    g.fillStyle = '#e3c177'; E(g, 0, 3.4, 9.2, 8.5); RF(g, -3.5, -8.4, 7, 3.8, 1.6);
    g.fillStyle = '#c0392b'; RF(g, -5.4, -5.6, 10.8, 2.6, 1.2);
    g.fillStyle = 'rgba(255,255,255,.45)'; E(g, -4.2, 0.6, 2, 3.4);
    g.fillStyle = '#2f8f3d'; g.font = '900 12px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 0.6, 4.6);
  });
}

// ---------- audio (synthesised, no files) ----------
let AC = null, master = null, muted = false, noiseBuf = null;
function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
    noiseBuf = AC.createBuffer(1, Math.floor(AC.sampleRate * 0.2), AC.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function tone(f, dur, type, vol, slide, delay) {
  if (!AC || muted) return;
  const t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
  if (slide && slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(40, f * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
}
function noise(dur, freq, vol) {
  if (!AC || muted) return;
  const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
}
const lastS = {};
const can = (k, gap) => { const t = performance.now(); if (t - (lastS[k] || 0) < gap) return false; lastS[k] = t; return true; };
const sfx = {
  cut() { if (can('cut', 55)) noise(0.09, 2600 + Math.random() * 1200, 0.16); },
  pick(n) { if (can('pick', 35)) tone(380 + Math.min(n, 28) * 24, 0.09, 'triangle', 0.14, 1.35); },
  drop() { if (can('drop', 45)) tone(330, 0.08, 'sine', 0.13, 0.6); },
  cash() { if (can('cash', 40)) { tone(1250, 0.06, 'square', 0.03); tone(1880, 0.09, 'sine', 0.08, 1, 0.03); } },
  pay() { if (can('pay', 60)) tone(620, 0.05, 'triangle', 0.08, 1.3); },
  egg() { if (can('egg', 140)) tone(760, 0.07, 'sine', 0.06, 1.5); },
  sale() { if (can('sale', 160)) { tone(990, 0.08, 'sine', 0.05); tone(1320, 0.12, 'sine', 0.05, 1, 0.07); } },
  unlock() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.16, 1, i * 0.08)); },
  win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.35, 'triangle', 0.17, 1, i * 0.11)); },
};

// ---------- world ----------
const U = new Set(['cornStand']);                 // unlocked things
const S = { money: 0, shown: 0, cap: 10, speed: 5.0, helperSpeedLevel: 0, helperCapLevel: 0, won: false, confT: 0, feathers: 0, spot: false, xp: 0, level: 1 };
const mult = () => 1 + 0.25 * S.feathers;         // every golden feather from a finished season raises prices
const FA = { x0: 7, x1: 13, y0: 10, y1: 18 }, FB = { x0: 1, x1: 5, y0: 10, y1: 18 }, FC = { x0: 7, x1: 13, y0: 39, y1: 45 };
const STAT = { x: 19.7, y: 27.9 };                // the golden egg stands beside the lane
// upgrades bought in the shop instead of on a pad; the pads keep their position only to tell north from south
const ROOM_PAD_IDS = new Set(['basket', 'basket2', 'basket3', 'boots', 'helper1', 'helper2', 'helper3', 'helper4', 'mowersN', 'mowersS', 'carriersN', 'carriersS',
  'cornCap', 'eggCap', 'breadCap', 'milkCap', 'cheeseCap', 'cakeCap']);
// prices: the costs written in PADS are the base. From the bread stand on the farm costs more, its buildings
// much more, so they take saving up for; and those prices grow with every golden feather, a little slower
// than the goods do, so a new season starts quickly while the late farm keeps its weight
const LATE_NORTH_K = { breadStand: 2.5, statue: 2.5, bakerySpeed: 1.5, breadCap: 1.5, bakeryCap: 1.5 };
const SOUTH_BUILDINGS = new Set(['cows', 'fieldC', 'milkStand', 'dairy', 'cheeseStand', 'pastry', 'cakeStand', 'season']);
const SOUTH_BUILD_K = 3.5, SOUTH_UP_K = 1.5, FEATHER_COST = 0.2;
const HELPER_SPEED_BASE = [700, 1600, 3200], HELPER_CAP_BASE = [800, 1800, 3400];
const HELPER_SPEED_COSTS = HELPER_SPEED_BASE.slice(), HELPER_CAP_COSTS = HELPER_CAP_BASE.slice();
const NORTH_HELPER_LEVELS = 2;
const helperSpeed = () => (3.7 + S.helperSpeedLevel * 0.5) * (boostOn('helpers') ? 1.6 : 1);
const helperCap = () => 8 + S.helperCapLevel * 2;
const NORTH_END_Y = 29.2, SOUTH = 61.2, DY = 29.5; // northern upgrade boundary, southern fence, cow pasture offset
const LANE = 17.4, REGROW = 6, GROW = 0.8;
const IH = { corn: 0.2, egg: 0.27, bread: 0.25, milk: 0.3, cheese: 0.2, cake: 0.27 };  // height of one item in a carried tower
const mkStore = cap => ({ n: 0, pend: 0, cap });
const room = s => s.cap - s.n - s.pend;

function mkStand(id, type, price, c, colA, colAd, colB, wmin, wmax) {
  return { id, type, price, c, colA, colAd, colB, wmin, wmax, store: mkStore(24), slots: [null, null, null], spawnT: 1.5, cash: [], cashX: 20, cashY: c + 2.6, cashIn: false, born: -9 };
}
const stands = {
  corn: mkStand('cornStand', 'corn', 4, 14, '#f4b52e', '#d99a18', '#fff6dc', 2, 5),
  egg: mkStand('eggStand', 'egg', 15, 5, '#e8584c', '#c4433a', '#fff1ea', 1, 4),
  bread: mkStand('breadStand', 'bread', 45, 23, '#2fb0a8', '#238a84', '#e9fbf8', 1, 3),
  milk: mkStand('milkStand', 'milk', 30, 34, '#5aa9e6', '#3f86c0', '#eef7ff', 2, 4),
  cheese: mkStand('cheeseStand', 'cheese', 90, 49.5, '#f0a030', '#cf8418', '#fff4d6', 1, 3),
  cake: mkStand('cakeStand', 'cake', 220, 56.5, '#e86aa6', '#c44c88', '#ffeef6', 1, 2),
};
const standList = [stands.corn, stands.egg, stands.bread, stands.milk, stands.cheese, stands.cake];
const coop = { trough: mkStore(12), tray: mkStore(12), timer: 0, chickens: [], born: -9 };
const bakery = { corn: mkStore(12), egg: mkStore(8), out: mkStore(9), timer: 0, dur: 2.6, baking: false, smoke: 0, born: -9 };
let statueBorn = -9;
const pasture = { trough: mkStore(16), tank: mkStore(12), timer: 0, cows: [], born: -9 };
// a workshop turns the goods in its crate into one product: the dairy makes cheese, the pastry shop makes cake
function mkProc(id, y0, need, outType, dur) {
  const ins = {}; for (const t in need) ins[t] = mkStore(Math.max(6, need[t] * 5));
  return { id, y0, need, ins, out: mkStore(8), outType, dur, timer: 0, busy: false, smoke: 0, born: -9, inA: [13.7, y0 + 1.2, 0.7], outA: [13.7, y0 + 3.8, 0.8] };
}
const dairy = mkProc('dairy', 47, { milk: 2 }, 'cheese', 3.0), pastry = mkProc('pastry', 54, { bread: 1, egg: 1, milk: 1 }, 'cake', 4.0);
const procs = [dairy, pastry];

const zones = [
  { x: 20, y: 14, kind: 'drop', on: () => true, acc: { corn: stands.corn.store }, anchor: [21.7, 14, 1.0], dir: [1, 0] },
  { x: 20, y: 5, kind: 'drop', on: () => U.has('eggStand'), acc: { egg: stands.egg.store }, anchor: [21.7, 5, 1.0], dir: [1, 0] },
  { x: 20, y: 23, kind: 'drop', on: () => U.has('breadStand'), acc: { bread: stands.bread.store }, anchor: [21.7, 23, 1.0], dir: [1, 0] },
  { x: 15.2, y: 3.4, kind: 'drop', on: () => U.has('coop'), acc: { corn: coop.trough }, anchor: [13.7, 3.4, 0.6], dir: [-1, 0] },
  { x: 15.2, y: 6.0, kind: 'pick', on: () => U.has('coop'), type: 'egg', store: coop.tray, anchor: [13.7, 6.0, 0.6], dir: [1, 0] },
  { x: 15.2, y: 22.2, kind: 'drop', on: () => U.has('bakery'), acc: { corn: bakery.corn, egg: bakery.egg }, anchor: [13.7, 22.2, 0.7], dir: [-1, 0] },
  { x: 15.2, y: 24.8, kind: 'pick', on: () => U.has('bakery'), type: 'bread', store: bakery.out, anchor: [13.7, 24.8, 0.8], dir: [1, 0] },
  { x: 20, y: 34, kind: 'drop', on: () => U.has('milkStand'), acc: { milk: stands.milk.store }, anchor: [21.7, 34, 1.0], dir: [1, 0] },
  { x: 20, y: 49.5, kind: 'drop', on: () => U.has('cheeseStand'), acc: { cheese: stands.cheese.store }, anchor: [21.7, 49.5, 1.0], dir: [1, 0] },
  { x: 20, y: 56.5, kind: 'drop', on: () => U.has('cakeStand'), acc: { cake: stands.cake.store }, anchor: [21.7, 56.5, 1.0], dir: [1, 0] },
  { x: 15.2, y: 3.4 + DY, kind: 'drop', on: () => U.has('cows'), acc: { corn: pasture.trough }, anchor: [13.7, 3.4 + DY, 0.6], dir: [-1, 0] },
  { x: 15.2, y: 6.0 + DY, kind: 'pick', on: () => U.has('cows'), type: 'milk', store: pasture.tank, anchor: [13.7, 6.0 + DY, 0.6], dir: [1, 0] },
  { x: 15.2, y: 48.2, kind: 'drop', on: () => U.has('dairy'), acc: dairy.ins, anchor: dairy.inA, dir: [-1, 0] },
  { x: 15.2, y: 50.8, kind: 'pick', on: () => U.has('dairy'), type: 'cheese', store: dairy.out, anchor: dairy.outA, dir: [1, 0] },
  { x: 15.2, y: 55.2, kind: 'drop', on: () => U.has('pastry'), acc: pastry.ins, anchor: pastry.inA, dir: [-1, 0] },
  { x: 15.2, y: 57.8, kind: 'pick', on: () => U.has('pastry'), type: 'cake', store: pastry.out, anchor: pastry.outA, dir: [1, 0] },
];
const MILK_Z = zones[11];
zones.forEach(z => { z.in = false; });

const PADS = [
  { id: 'coop', x: 15.2, y: 4.7, cost: 40, icon: 'i_chicken', title: 'Chicken coop', req: [], ghost: [7, 2, 6, 5.5] },
  { id: 'eggStand', x: 20, y: 5, cost: 60, icon: 'i_egg', title: 'Egg stand', req: ['coop'] },
  { id: 'basket', x: 17.4, y: 9.2, cost: 120, icon: 'i_basket', title: 'Bigger basket', req: ['eggStand'], msg: 'Basket +8' },
  { id: 'helper1', x: 17.4, y: 11.8, cost: 250, icon: 'i_worker', title: 'Mower', req: ['eggStand'], msg: 'The mower mows for you' },
  { id: 'fieldB', x: 3, y: 14, cost: 300, icon: 'i_plant', title: 'New field', req: ['basket'], ghost: [0.4, 9.4, 5.2, 9.2] },
  { id: 'chickens', x: 15.1, y: 7.5, cost: 350, icon: 'i_chicken', title: 'More chickens', req: ['helper1'], msg: 'Chickens +3' },
  { id: 'helper2', x: 17.4, y: 16.4, cost: 450, icon: 'i_carrier', title: 'Carrier', req: ['chickens'], msg: 'The carrier stocks the stands' },
  { id: 'boots', x: 17.4, y: 19.2, cost: 400, icon: 'i_boots', title: 'Fast boots', req: ['fieldB'], msg: 'Faster walk' },
  { id: 'basket2', x: 17.4, y: 9.2, cost: 500, icon: 'i_basket', title: 'Huge basket', req: ['boots'], msg: 'Basket +10' },
  { id: 'bakery', x: 15.2, y: 23.5, cost: 700, icon: 'i_house', title: 'Bakery', req: ['helper2'], ghost: [7.5, 21, 5.3, 5] },
  { id: 'breadStand', x: 20, y: 23, cost: 400, icon: 'i_bread', title: 'Bread stand', req: ['bakery'] },
  { id: 'statue', x: STAT.x, y: STAT.y, cost: 2000, icon: 'i_trophy', title: 'Golden egg', req: ['breadStand'], msg: 'South farm unlocked!' },
  // repeatable upgrades: each purchase raises the level and the next one costs more
  { id: 'hens', x: 15.1, y: 1.1, costs: [500, 900, 1500, 2400], icon: 'i_chicken', title: 'Buy chickens', req: ['chickens'], msg: 'Chickens +2' },
  { id: 'cornCap', x: 20.0, y: 10.8, costs: [300, 700, 1400], icon: 'i_corn', title: 'Bigger corn stand', req: ['fieldB'], msg: 'Room +12' },
  { id: 'eggCap', x: 19.8, y: 1.4, costs: [400, 900, 1800], icon: 'i_egg', title: 'Bigger egg stand', req: ['chickens'], msg: 'Room +12' },
  { id: 'mowersN', x: 17.4, y: 11.8, costs: [600, 1200, 2000], icon: 'i_worker', title: 'Buy a mower', req: ['helper1'], msg: 'Mower +1', up() { helpers.push(mkHelper('harv', this.x, this.y)); } },
  { id: 'mowersS', x: 17.4, y: 38.3, costs: [1500, 2500, 4000], icon: 'i_worker', title: 'Buy a mower', req: ['helper3'], msg: 'Mower +1', up() { helpers.push(mkHelper('harv', this.x, this.y, { x: 16.5, y: 37.6 })); } },
  { id: 'carriersN', x: 17.4, y: 16.4, costs: [700, 1300], icon: 'i_carrier', title: 'Buy a carrier', req: ['helper2'], msg: 'Carrier +1', up() { helpers.push(mkHelper('carry', this.x, this.y)); } },
  { id: 'carriersS', x: 17.4, y: 53.0, costs: [1800, 3000, 4500], icon: 'i_carrier', title: 'Buy a carrier', req: ['helper4'], msg: 'Carrier +1', up() { helpers.push(mkHelper('carry', this.x, this.y, { x: 16.5, y: 45.6 })); } },
  { id: 'bakerySpeed', x: 12.0, y: 27.6, costs: [800, 1500], icon: 'i_bread', title: 'Faster bakery', req: ['breadStand'], msg: 'Bakes faster', up: () => { bakery.dur -= 0.65; } },
  { id: 'breadCap', x: 20.0, y: 19.5, costs: [500, 900], icon: 'i_bread', title: 'Bigger bread stand', req: ['breadStand'], msg: 'Room +12', up: () => { stands.bread.store.cap += 12; } },
  { id: 'bakeryCap', x: 15.2, y: 19.8, costs: [600, 1000], icon: 'i_house', title: 'Bigger bakery', req: ['breadStand'], msg: 'More storage', up: () => { bakery.corn.cap += 8; bakery.egg.cap += 6; bakery.out.cap += 6; } },
  { id: 'milkCap', x: 19.8, y: 30.3, costs: [800, 1500], icon: 'i_milk', title: 'Bigger milk stand', req: ['milkStand'], msg: 'Room +12', up: () => { stands.milk.store.cap += 12; } },
  { id: 'cheeseCap', x: 20.0, y: 46.0, costs: [1200, 2000], icon: 'i_cheese', title: 'Bigger cheese stand', req: ['cheeseStand'], msg: 'Room +12', up: () => { stands.cheese.store.cap += 12; } },
  { id: 'cakeCap', x: 20.0, y: 54.5, costs: [1800, 3000], icon: 'i_cake', title: 'Bigger cake stand', req: ['cakeStand'], msg: 'Room +12', up: () => { stands.cake.store.cap += 12; } },
  { id: 'dairyCap', x: 15.2, y: 45.2, costs: [1500, 2500], icon: 'i_house', title: 'Bigger dairy', req: ['cheeseStand'], msg: 'More storage', up: () => { dairy.ins.milk.cap += 8; dairy.out.cap += 6; } },
  { id: 'pastryCap', x: 15.2, y: 53.0, costs: [2000, 3500], icon: 'i_house', title: 'Bigger pastry shop', req: ['cakeStand'], msg: 'More storage', up: () => { for (const t in pastry.ins) pastry.ins[t].cap += 6; pastry.out.cap += 6; } },
  { id: 'cowsMore', x: 15.2, y: 37.8, costs: [1500, 2500, 4000], icon: 'i_cow', title: 'Buy cows', req: ['cows2'], msg: 'Cows +2' },
  // the southern half of the farm, opened by the golden egg
  { id: 'cows', x: 15.2, y: 4.7 + DY, cost: 600, icon: 'i_cow', title: 'Pasture', req: ['statue'], ghost: [7, 2 + DY, 6, 5.5] },
  { id: 'fieldC', x: 10, y: 42, cost: 800, icon: 'i_plant', title: 'South field', req: ['statue'], ghost: [6.4, 38.4, 7.2, 7.2] },
  { id: 'milkStand', x: 20, y: 34, cost: 700, icon: 'i_milk', title: 'Milk stand', req: ['cows'] },
  { id: 'helper3', x: 17.4, y: 38.3, cost: 1200, icon: 'i_worker', title: 'Second mower', req: ['milkStand'], msg: 'One more mower' },
  { id: 'dairy', x: 15.2, y: 49.5, cost: 2200, icon: 'i_house', title: 'Dairy', req: ['helper3'], ghost: [7.5, 47, 5.3, 5] },
  { id: 'cheeseStand', x: 20, y: 49.5, cost: 1500, icon: 'i_cheese', title: 'Cheese stand', req: ['dairy'] },
  { id: 'basket3', x: 17.4, y: 46.2, cost: 2000, icon: 'i_basket', title: 'Golden basket', req: ['fieldC'], msg: 'Basket +12' },
  { id: 'cows2', x: 15.2, y: 40.8, cost: 1800, icon: 'i_cow', title: 'More cows', req: ['dairy'], msg: 'Cows +2' },
  { id: 'helper4', x: 17.4, y: 53.0, cost: 2500, icon: 'i_carrier', title: 'Second carrier', req: ['cheeseStand'], msg: 'One more carrier' },
  { id: 'pastry', x: 15.2, y: 56.5, cost: 4500, icon: 'i_house', title: 'Pastry shop', req: ['helper4'], ghost: [7.5, 54, 5.3, 5] },
  { id: 'cakeStand', x: 20, y: 56.5, cost: 2500, icon: 'i_cake', title: 'Cake stand', req: ['pastry'] },
  { id: 'season', x: 15.2, y: 60.2, cost: 8000, icon: 'i_feather', title: 'Golden feather', req: ['cakeStand'], msg: 'Season complete!' },
];
const PADBY = {};
PADS.forEach(p => { p.base = p.costs ? p.costs.slice() : [p.cost]; if (p.costs) { p.lvl = 0; p.cost = p.costs[0]; } p.paid = 0; p.done = false; p.on = false; p.acc = 0; p.fx = 0; p.half = false; PADBY[p.id] = p; });
const priceOf = (base, k) => k === 1 ? base : Math.round(base * k / 50) * 50;
const lateK = p => LATE_NORTH_K[p.id] || (p.y < NORTH_END_Y ? 0 : SOUTH_BUILDINGS.has(p.id) ? SOUTH_BUILD_K : SOUTH_UP_K);
const padK = (p, f) => lateK(p) ? lateK(p) * (1 + FEATHER_COST * f) : 1;
const padCosts = (p, f) => p.base.map(c => priceOf(c, padK(p, f)));
// the first helper levels belong to the north before the bakery, the last one to the south
const helperCosts = (base, f) => base.map((c, i) => i < NORTH_HELPER_LEVELS ? c : priceOf(c, SOUTH_UP_K * (1 + FEATHER_COST * f)));
function applyPrices() {
  for (const p of PADS) {
    const c = padCosts(p, S.feathers);
    if (p.costs) { p.costs = c; p.cost = c[Math.min(p.lvl, c.length - 1)]; } else p.cost = c[0];
  }
  helperCosts(HELPER_SPEED_BASE, S.feathers).forEach((c, i) => { HELPER_SPEED_COSTS[i] = c; });
  helperCosts(HELPER_CAP_BASE, S.feathers).forEach((c, i) => { HELPER_CAP_COSTS[i] = c; });
}
// what buying the whole farm costs in a season played with f feathers
const sum = a => a.reduce((t, c) => t + c, 0);
const seasonCost = f => sum(PADS.map(p => sum(padCosts(p, f)))) + sum(helperCosts(HELPER_SPEED_BASE, f)) + sum(helperCosts(HELPER_CAP_BASE, f));
applyPrices();
// the golden egg and the golden feather stay locked until everything else on their part of the farm is bought,
// shop upgrades included; gateParts tells how much of what is left is on the farm and how much in the shop
function gateParts(p) {
  const r = { farm: 0, shop: 0 };
  if (p.id !== 'statue' && p.id !== 'season') return r;
  for (const q of PADS) if (q !== p && !q.done && (p.id === 'season' ? q.id !== 'statue' : q.y < NORTH_END_Y && q.id !== 'season')) r[ROOM_PAD_IDS.has(q.id) ? 'shop' : 'farm'] += q.costs ? q.costs.length - q.lvl : 1;
  const helperLevels = p.id === 'statue' ? NORTH_HELPER_LEVELS : HELPER_SPEED_COSTS.length;
  r.shop += Math.max(0, helperLevels - S.helperSpeedLevel) + Math.max(0, helperLevels - S.helperCapLevel);
  return r;
}
function gateLeft(p) { const r = gateParts(p); return r.farm + r.shop; }
const padVisible = p => !p.done && p.req.every(id => U.has(id)) && gateLeft(p) === 0;
// a pad one step away is shown as a locked preview, so there is always something to look forward to
const padTeased = p => !p.done && !padVisible(p) && p.req.every(id => U.has(id) || padVisible(PADBY[id]));
// what still has to be bought before a locked pad opens, as short lines; shop items are named after their shop card
function unlockNeeds(p) {
  const need = new Map();
  const add = (name, shop, n) => { const k = name + (shop ? '/shop' : ''), e = need.get(k) || { name, shop, n: 0 }; e.n += n; need.set(k, e); };
  const addPad = (q, n) => ROOM_PAD_IDS.has(q.id) ? add(CARD_OF[q.id].name, true, n) : add(q.title, false, n);
  for (const id of p.req) if (!U.has(id)) addPad(PADBY[id], 1);
  if (p.id === 'statue' || p.id === 'season') {
    for (const q of PADS) if (q !== p && !q.done && !p.req.includes(q.id) && (p.id === 'season' ? q.id !== 'statue' : q.y < NORTH_END_Y && q.id !== 'season')) addPad(q, q.costs ? q.costs.length - q.lvl : 1);
    const levels = p.id === 'statue' ? NORTH_HELPER_LEVELS : HELPER_SPEED_COSTS.length;
    if (S.helperSpeedLevel < levels) add('Helper speed', true, levels - S.helperSpeedLevel);
    if (S.helperCapLevel < levels) add('Helper basket', true, levels - S.helperCapLevel);
  }
  // things on the farm first, then the shop
  return [...need.values()].sort((a, b) => a.shop - b.shop).map(e => e.name + (e.n > 1 ? ' ×' + e.n : '') + (e.shop ? ' (shop)' : ''));
}

const OBST = [
  { on: () => U.has('coop'), r: [6.8, 1.8, 14.3, 7.75] },
  { on: () => U.has('bakery'), r: [7.3, 20.8, 14.3, 26.2] },
  { on: () => U.has('eggStand'), r: [21.05, 3.4, 23, 6.6] },
  { on: () => true, r: [21.05, 12.4, 23, 15.6] },
  { on: () => U.has('breadStand'), r: [21.05, 21.4, 23, 24.6] },
  { on: () => U.has('statue'), r: [STAT.x - 0.7, STAT.y - 0.7, STAT.x + 0.7, STAT.y + 0.7] },
  { on: () => U.has('cows'), r: [6.8, 1.8 + DY, 14.3, 7.75 + DY] },
  { on: () => U.has('dairy'), r: [7.3, 46.8, 14.3, 52.2] },
  { on: () => U.has('pastry'), r: [7.3, 53.8, 14.3, 59.2] },
  { on: () => U.has('milkStand'), r: [21.05, 32.4, 23, 35.6] },
  { on: () => U.has('cheeseStand'), r: [21.05, 47.9, 23, 51.1] },
  { on: () => U.has('cakeStand'), r: [21.05, 54.9, 23, 58.1] },
];

const plants = [], statics = [], tufts = [], helpers = [], customers = [], flyers = [], parts = [], texts = [];
const ZERO = { x: 0, y: 0 };
const pl = { x: 17.4, y: 14, vx: 0, vy: 0, fdx: -1, fdy: 0, bx: 0.4, by: 0, fx: -1, front: false, walkT: 0, mv: 0, stack: [], sway: [], inc: 0, cutT: 0, cutCd: 0, xfer: 0, cashCd: 0, idle: 0, fullT: 0, d: 0 };
pl.draw = () => drawChar(pl, PLAYER_LOOK);
const PLAYER_LOOK = { shirt: '#e8604c', pants: '#3f6fd1', skin: '#f6cfa5', hair: '#6b4423', hat: 'straw', hatC: '#d2523a', bib: true, pack: true, tool: true };
const HARV_LOOK = { shirt: '#f4f1e6', pants: '#2f9d62', skin: '#e9b98a', hair: '#3a2a1e', hat: 'cap', hatC: '#2f9d62', bib: true, pack: true, tool: true };
const CARRY_LOOK = { shirt: '#ffd166', pants: '#7a5bd1', skin: '#c98f62', hair: '#1e1e24', hat: 'cap', hatC: '#7a5bd1', bib: true, pack: true };
const SHIRTS = ['#e8604c', '#4c8fe8', '#f2b632', '#6cc24a', '#b06fd8', '#ff8fb1', '#39b7b0', '#f08a3c', '#ffffff'];
const PANTS = ['#3b4a6b', '#5a4634', '#44566b', '#6b4a5a', '#2f5d50'];
const SKINS = ['#f6cfa5', '#e9b98a', '#c98f62', '#8d5a3b', '#fbd9b8'];
const HAIRS = ['#3a2a1e', '#6b4423', '#d9a441', '#1e1e24', '#a3562c', '#c7c7c7'];

function mkPlant(x, y, grown, delay) {
  const p = { x, y, d: x + y, px: PX(x, y), py: PY(x, y), state: grown ? 2 : 0, t: grown ? 0 : delay, v: (x * 7 + y * 13) % 3, ph: rnd(6.28), bend: 0, claim: null };
  p.draw = () => drawPlant(p);
  return p;
}
function addField(f, grown) {
  for (let x = f.x0; x <= f.x1; x++) for (let y = f.y0; y <= f.y1; y++) plants.push(mkPlant(x, y, grown, 0.2 + (x - f.x0 + y - f.y0) * 0.08));
}
function addChickens(n) {
  for (let i = 0; i < n; i++) {
    const c = { x: rnd(10.2, 12.4), y: rnd(2.8, 6.8), tx: 0, ty: 0, wait: rnd(0.2, 1.5), walkT: 0, mv: 0, fx: 1, peck: false, peckA: 0, lay: 0, d: 0 };
    c.tx = c.x; c.ty = c.y; c.draw = () => drawChicken(c); coop.chickens.push(c);
  }
}
function addCows(n) {
  for (let i = 0; i < n; i++) {
    const c = { x: rnd(10.2, 12.4), y: rnd(2.8, 6.8) + DY, tx: 0, ty: 0, wait: rnd(0.2, 1.5), walkT: 0, mv: 0, fx: 1, peck: false, peckA: 0, lay: 0, d: 0, v: pasture.cows.length % 3 };
    c.tx = c.x; c.ty = c.y; c.draw = () => drawCow(c); pasture.cows.push(c);
  }
}
function mkHelper(kind, x, y, home) {
  const h = { kind, home: home || { x: 16.5, y: 8.0 }, x, y, vx: 0, vy: 0, fdx: 0, fdy: 1, bx: 0, by: -0.4, fx: 1, front: true, walkT: 0, mv: 0, stack: [], sway: [], inc: 0, cap: helperCap(), state: 'idle', job: '', path: [], wait: 0.6, cutT: 0, cutCd: 0, tp: null, zone: null, xfer: 0, xw: 0, d: 0, born: time };
  h.draw = () => drawChar(h, kind === 'harv' ? HARV_LOOK : CARRY_LOOK);
  return h;
}

// ---------- effects ----------
function fly(type, x0, y0, z0, tgt, dur, done, arc) { flyers.push({ type, x0, y0, z0, tgt, t: 0, dur, done, arc: arc === undefined ? 1 : arc }); }
function part(x, y, z, vx, vy, vz, life, col, size, g, kind) { if (parts.length > 420) return; parts.push({ x, y, z, vx, vy, vz, life, max: life, col, size, g: g === undefined ? 9 : g, kind: kind || 0, rot: rnd(6.28) }); }
function floatText(x, y, z, txt, col, size) { texts.push({ x, y, z, txt, col: col || '#fff', size: size || 15, life: 1.2 }); }
function burst(x, y) {
  for (let i = 0; i < 34; i++) { const a = rnd(6.28), s = rnd(1, 4.2); part(x, y, 0.3, Math.cos(a) * s, Math.sin(a) * s, rnd(3, 8), rnd(0.6, 1.1), pick(['#fff7b0', '#ffd94a', '#ffffff', '#7fe3ff']), rnd(3, 5.5), 10, 1); }
}
function leaves(x, y) {
  for (let i = 0; i < 4; i++) part(x + rnd(-0.2, 0.2), y + rnd(-0.2, 0.2), rnd(0.5, 1.4), rnd(-1.6, 1.6), rnd(-1.6, 1.6), rnd(1.5, 4), rnd(0.45, 0.8), pick(['#4faa33', '#7bc74a', '#3c8f2a', '#f4c531']), rnd(3, 5), 9, 0);
}

// ---------- characters: movement helpers ----------
function faceUpd(ch, dt) {
  const sxd = ch.fdx - ch.fdy; if (Math.abs(sxd) > 0.15) ch.fx = sxd > 0 ? 1 : -1;
  ch.front = (ch.fdx + ch.fdy) > -0.25;
  const k = Math.min(1, dt * 9); ch.bx += (-ch.fdx * 0.42 - ch.bx) * k; ch.by += (-ch.fdy * 0.42 - ch.by) * k;
}
function updSway(ch, dt) {
  const n = ch.stack.length, k = Math.min(1, dt * 16);
  for (let i = 0; i < n; i++) {
    let s = ch.sway[i]; if (!s) s = ch.sway[i] = { x: 0, y: 0 };
    const px = i ? ch.sway[i - 1].x : 0, py = i ? ch.sway[i - 1].y : 0;
    s.x += (px - ch.vx * 0.0065 - s.x) * k; s.y += (py - ch.vy * 0.0065 - s.y) * k;
  }
}
function stackPos(ch, i) {
  let z = 0.74; const n = Math.min(i, ch.stack.length);
  for (let k = 0; k < n; k++) z += IH[ch.stack[k]];
  const s = ch.sway[Math.min(i, ch.sway.length - 1)] || ZERO;
  return [ch.x + ch.bx + s.x, ch.y + ch.by + s.y, z];
}
const stackTop = ch => stackPos(ch, ch.stack.length);
function step(ch, tx, ty, sp, dt) {
  const dx = tx - ch.x, dy = ty - ch.y, d = Math.hypot(dx, dy);
  if (d < 0.06) { ch.x = tx; ch.y = ty; return true; }
  const s = Math.min(d, sp * dt); ch.fdx = dx / d; ch.fdy = dy / d; ch.vx = ch.fdx * sp; ch.vy = ch.fdy * sp;
  ch.x += ch.fdx * s; ch.y += ch.fdy * s; ch.walkT += dt * sp * 2.3; ch.mv = 1;
  return s >= d - 1e-6;
}
function halt(ch) { ch.vx = 0; ch.vy = 0; ch.mv = 0; }
function follow(ch, sp, dt) {
  if (!ch.path.length) { halt(ch); return true; }
  const w = ch.path[0];
  if (step(ch, w.x, w.y, sp, dt)) { ch.path.shift(); if (!ch.path.length) { halt(ch); return true; } }
  return false;
}
function collide(p) {
  const R = 0.32; p.x = clamp(p.x, 0.45, 21.55); p.y = clamp(p.y, 0.45, SOUTH - 0.45);
  for (const o of OBST) {
    if (!o.on()) continue; const a = o.r[0], b = o.r[1], c = o.r[2], d = o.r[3];
    if (p.x > a - R && p.x < c + R && p.y > b - R && p.y < d + R) {
      const dl = p.x - (a - R), dr = (c + R) - p.x, du = p.y - (b - R), dd = (d + R) - p.y, m = Math.min(dl, dr, du, dd);
      if (m === dl) p.x = a - R; else if (m === dr) p.x = c + R; else if (m === du) p.y = b - R; else p.y = d + R;
    }
  }
}

// ---------- item transfers ----------
function cutPlant(pt, ch) {
  pt.state = 0; pt.t = REGROW + rnd(0, 2); pt.claim = null; ch.inc++;
  fly('corn', pt.x, pt.y, 1.0, () => stackTop(ch), 0.28, () => { ch.inc--; ch.stack.push('corn'); if (ch === pl) sfx.pick(ch.stack.length); }, 0.8);
  leaves(pt.x, pt.y); if (ch === pl) sfx.cut();
}
function doXfer(z, ch) {
  if (z.kind === 'drop') {
    for (let i = ch.stack.length - 1; i >= 0; i--) {
      const t = ch.stack[i], st = z.acc[t];
      if (st && room(st) > 0) {
        const p = stackPos(ch, i); ch.stack.splice(i, 1); st.pend++;
        fly(t, p[0], p[1], p[2], () => z.anchor, 0.26, () => { st.pend--; st.n++; }, 1.0);
        if (ch === pl) sfx.drop(); return true;
      }
    }
    return false;
  }
  const cap = ch === pl ? S.cap : ch.cap;
  if (z.store.n > 0 && cap - ch.stack.length - ch.inc > 0) {
    z.store.n--; ch.inc++; const a = z.anchor;
    fly(z.type, a[0], a[1], a[2], () => stackTop(ch), 0.26, () => { ch.inc--; ch.stack.push(z.type); if (ch === pl) sfx.pick(ch.stack.length); }, 1.0);
    return true;
  }
  return false;
}
function cashPos(st, i) {
  const layer = Math.floor(i / 6), j = i % 6;
  return [st.cashX - 0.28 + (j % 2) * 0.56, st.cashY - 0.42 + Math.floor(j / 2) * 0.42, 0.02 + layer * 0.11];
}
function addCash(st, v) { if (st.cash.length < 72) st.cash.push(v); else st.cash[rint(0, 71)] += v; }

// ---------- unlocking ----------
function unlock(pad, fx) {
  if (pad.costs) {
    pad.lvl++; pad.on = false; pad.half = false; pad.lock = !!fx;
    if (pad.up) pad.up();
    else if (pad.id === 'hens') { addChickens(2); coop.trough.cap += 4; coop.tray.cap += 4; }
    else if (pad.id === 'cowsMore') { addCows(2); pasture.trough.cap += 4; pasture.tank.cap += 4; }
    else if (pad.id === 'cornCap') stands.corn.store.cap += 12;
    else if (pad.id === 'eggCap') stands.egg.store.cap += 12;
    if (pad.lvl < pad.costs.length) { pad.cost = pad.costs[pad.lvl]; pad.paid = 0; } else { pad.done = true; pad.paid = pad.cost; }
    if (fx) { const x = ROOM_PAD_IDS.has(pad.id) ? pl.x : pad.x, y = ROOM_PAD_IDS.has(pad.id) ? pl.y : pad.y; burst(x, y); floatText(x, y, 1.8, pad.msg, '#fff', 17); sfx.unlock(); save(); }
    return;
  }
  pad.done = true; pad.paid = pad.cost; pad.on = false; U.add(pad.id);
  const born = fx ? time : -9;
  switch (pad.id) {
    case 'coop': coop.born = born; addChickens(3); break;
    case 'eggStand': stands.egg.born = born; break;
    case 'basket': S.cap += 8; break;
    case 'helper1': helpers.push(mkHelper('harv', pad.x, pad.y)); break;
    case 'fieldB': addField(FB, false); break;
    case 'chickens': addChickens(3); break;
    case 'helper2': helpers.push(mkHelper('carry', pad.x, pad.y)); break;
    case 'boots': S.speed = 6.4; break;
    case 'basket2': S.cap += 10; break;
    case 'bakery': bakery.born = born; break;
    case 'breadStand': stands.bread.born = born; break;
    case 'statue': statueBorn = born; if (fx) unlockSouth(); break;
    case 'cows': pasture.born = born; addCows(3); break;
    case 'cows2': addCows(2); break;
    case 'fieldC': addField(FC, false); break;
    case 'milkStand': stands.milk.born = born; break;
    case 'cheeseStand': stands.cheese.born = born; break;
    case 'cakeStand': stands.cake.born = born; break;
    case 'helper3': helpers.push(mkHelper('harv', pad.x, pad.y, { x: 16.5, y: 37.6 })); break;
    case 'helper4': helpers.push(mkHelper('carry', pad.x, pad.y, { x: 16.5, y: 45.6 })); break;
    case 'dairy': dairy.born = born; break;
    case 'pastry': pastry.born = born; break;
    case 'basket3': S.cap += 12; break;
    case 'season': if (fx) seasonDone(); break;
  }
  if (fx) {
    const x = ROOM_PAD_IDS.has(pad.id) ? pl.x : pad.x, y = ROOM_PAD_IDS.has(pad.id) ? pl.y : pad.y;
    burst(x, y); floatText(x, y, 1.8, pad.msg || pad.title + '!', '#fff', 17); sfx.unlock();
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(30);
    save();
  }
}
function unlockSouth() { S.confT = 3; sfx.win(); floatText(STAT.x, STAT.y, 2.6, 'South farm unlocked!', '#fff7b0', 20); }
// seasons: finishing the farm earns a golden feather; a new season rebuilds the farm with higher prices
function showWin() {
  const n = S.feathers + 1;
  $('winT').textContent = 'Season ' + n + ' complete!';
  $('winP').textContent = 'Start a new season: the farm is rebuilt from scratch. Each golden feather raises the prices of your goods by 25% for good, so the early farm grows faster. From the bread stand on, the farm costs more with every feather too. You will have ' + n + (n === 1 ? ' feather' : ' feathers') + ': goods +' + n * 25 + '%.';
  $('win').hidden = false;
}
function seasonDone() { S.confT = 4; sfx.win(); S.spot = true; setTimeout(showWin, 1400); }
function newSeason() {
  wiped = true;
  try { localStorage.setItem(KEY, JSON.stringify({ m: 0, u: [], p: {}, mu: muted, f: S.feathers + 1, x: Math.floor(S.xp) })); } catch (e) { /* private mode */ }
  location.reload();
}

// ---------- save / load ----------
const KEY = 'farma-zlatno-jaje-v1';
function save() {
  if (wiped) return;
  try {
    const p = {}; PADS.forEach(x => { if (!x.done && x.paid > 0) p[x.id] = x.paid; });
    const l = {}; PADS.forEach(x => { if (x.costs && x.lvl) l[x.id] = x.lvl; });
    localStorage.setItem(KEY, JSON.stringify({ m: S.money, u: PADS.filter(x => x.done && !x.costs).map(x => x.id), p, l, hs: S.helperSpeedLevel, hc: S.helperCapLevel, mu: muted, f: S.feathers, x: Math.floor(S.xp) }));
  } catch (e) { /* private mode: play without saving */ }
}
function importSaveFromLink() {
  const raw = new URLSearchParams(location.hash.slice(1)).get('save');
  if (!raw) return;
  // drop the save from the address first, so a reload or a bookmark never applies it again
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.u) || !Number.isFinite(data.m)) return;
    const mine = localStorage.getItem(KEY);
    if (mine === raw) return;
    // a farm already saved on this device is only replaced when the player agrees
    if (mine && !confirm('This link holds another farm. Replace the farm saved on this device with it?')) return;
    localStorage.setItem(KEY, raw);
  } catch (e) { /* ignore an invalid transfer link */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!d) return;
    S.money = d.m | 0; S.shown = S.money; muted = !!d.mu; S.feathers = Math.max(0, d.f | 0);
    applyPrices();
    S.helperSpeedLevel = clamp(d.hs | 0, 0, HELPER_SPEED_COSTS.length);
    S.helperCapLevel = clamp(d.hc | 0, 0, HELPER_CAP_COSTS.length);
    PADS.forEach(p => { if (p.costs && d.l) for (let i = Math.min(p.costs.length, d.l[p.id] | 0); i > 0; i--) unlock(p, false); });
    PADS.forEach(p => { if (p.done) return; if (d.u && d.u.includes(p.id)) unlock(p, false); else if (d.p && d.p[p.id]) { p.paid = Math.min(p.cost - 1, d.p[p.id] | 0); p.half = p.paid >= p.cost / 2; } });
    plants.forEach(p => { if (p.state === 0) { p.state = 2; p.t = 0; } });
    // a save from before levels gets the experience of every finished season plus what it has bought in this one
    S.xp = Number.isFinite(d.x) && d.x >= 0 ? Math.floor(d.x) : legacyXp();
  } catch (e) { /* ignore a broken save */ }
  S.level = levelOf(S.xp);
}
function spentThisSeason() {
  return sum(PADS.map(p => p.costs ? sum(p.costs.slice(0, p.lvl)) + (p.done ? 0 : p.paid) : p.paid))
    + sum(HELPER_SPEED_COSTS.slice(0, S.helperSpeedLevel)) + sum(HELPER_CAP_COSTS.slice(0, S.helperCapLevel));
}
function legacyXp() { let x = spentThisSeason(); for (let f = 0; f < S.feathers; f++) x += seasonCost(f); return x; }

// ---------- player level ----------
// every coin spent on the farm counts as experience, and the level carries over from season to season;
// the curve puts the end of the first season near level 12 and the end of the eighth near level 25
const LV_K = 76, LV_P = 3.28;
const xpFor = L => L <= 1 ? 0 : Math.round(LV_K * Math.pow(L - 1, LV_P));   // experience needed to reach level L
const levelOf = xp => { let L = 1; while (L < 999 && xpFor(L + 1) <= xp) L++; return L; };
// boosts unlock with the level, so they only start showing up once the farm is going
const BOOSTS = [
  { id: 'speed', level: 7, icon: 'i_boots', name: 'Speed boost', col: '#2bc8ff', dur: 60 },
  { id: 'cash', level: 9, icon: 'i_cashbag', name: 'Cash bag', col: '#62cf58', dur: 0 },
  { id: 'helpers', level: 11, icon: 'i_worker', name: 'Helper rush', col: '#ffb02e', dur: 60 },
];
// a small reward: a twenty-fifth of what the level took, never less than 30
const levelReward = L => Math.max(30, Math.round((xpFor(L) - xpFor(L - 1)) * 0.04 / 10) * 10);
function gainXp(n) {
  S.xp += n;
  while (S.xp >= xpFor(S.level + 1)) { S.level++; levelUp(S.level); }
}
function levelUp(L) {
  const reward = levelReward(L), boost = BOOSTS.find(b => b.level === L);
  S.money += reward;
  showToast('Level ' + L + '!', '+$' + reward + (boost ? ' · New: ' + boost.name : ''));
  [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.2, 'triangle', 0.13, 1, i * 0.07));
  $('lvl').classList.remove('bump'); void $('lvl').offsetWidth; $('lvl').classList.add('bump');
  save();
}
let toastT = 0;
function showToast(title, text) { $('toastT').textContent = title; $('toastP').textContent = text; $('toast').hidden = false; toastT = 2.8; }

// ---------- upgrade shop (opened with the button on the screen) ----------
const ROOM_CARDS = [
  { id: 'basket', group: 'playerCards', name: 'Basket', icon: 'i_basket', stages: ['basket', 'basket2', 'basket3'], effect: p => '+' + ({ basket: 8, basket2: 10, basket3: 12 })[p.id] + ' carrying slots' },
  { id: 'boots', group: 'playerCards', name: 'Walk speed', icon: 'i_boots', stages: ['boots'], effect: () => '+1.4 walk speed' },
  { id: 'mowers', group: 'helperCards', name: 'Mowers', icon: 'i_worker', stages: ['helper1', 'mowersN', 'helper3', 'mowersS'], effect: () => '+1 mower' },
  { id: 'carriers', group: 'helperCards', name: 'Carriers', icon: 'i_carrier', stages: ['helper2', 'carriersN', 'helper4', 'carriersS'], effect: () => '+1 carrier' },
  { id: 'helperSpeed', group: 'helperCards', name: 'Helper speed', icon: 'i_boots', costs: HELPER_SPEED_COSTS, field: 'helperSpeedLevel', req: 'helper1', effect: () => '+0.5 helper speed' },
  { id: 'helperCap', group: 'helperCards', name: 'Helper basket', icon: 'i_basket', costs: HELPER_CAP_COSTS, field: 'helperCapLevel', req: 'helper2', effect: () => '+2 helper slots' },
  // a stand's card shows up once the stand is built
  ...['corn', 'egg', 'bread', 'milk', 'cheese', 'cake'].map(t => ({ id: t + 'Stand', group: 'standCards', name: t[0].toUpperCase() + t.slice(1) + ' stand', icon: 'i_' + t, stages: [t + 'Cap'], show: () => U.has(t + 'Stand'), effect: () => '+12 room on the stand' })),
];
const CARD_OF = {};   // pad id -> the shop card that sells it
ROOM_CARDS.forEach(c => { if (c.stages) c.stages.forEach(id => { CARD_OF[id] = c; }); });
const roomButtons = new Map();
let roomMenuOpen = false, roomRefreshT = 0, shopDotT = 0;

// level and max count every level of the card; `open` is how many of them can be bought before the golden egg
function roomCardState(card) {
  const egg = U.has('statue');
  if (card.stages) {
    const all = card.stages.map(id => PADBY[id]), stages = all.filter(p => egg || p.y < NORTH_END_Y);
    const size = p => p.costs ? p.costs.length : 1;
    const level = all.reduce((n, p) => n + (p.costs ? p.lvl : Number(p.done)), 0);
    const max = all.reduce((n, p) => n + size(p), 0), open = stages.reduce((n, p) => n + size(p), 0);
    const pad = stages.find(p => !p.done);
    const missing = pad && pad.req.find(id => !U.has(id));
    return { level, max, open, pad, cost: pad ? pad.cost - pad.paid : 0, ready: !!pad && padVisible(pad), effect: pad ? card.effect(pad) : '', reason: missing ? 'Requires ' + PADBY[missing].title : '' };
  }
  const level = S[card.field], max = card.costs.length, open = egg ? max : NORTH_HELPER_LEVELS;
  const missing = !U.has(card.req);
  return { level, max, open, cost: level < open ? card.costs[level] : 0, ready: level < open && !missing, effect: level < open ? card.effect() : '', reason: missing ? 'Requires ' + PADBY[card.req].title : '' };
}
let menuTop = 0;   // top edge of the open shop panel in CSS pixels, so the camera can keep the farmer above it
function renderUpgradeMenu() {
  if (!roomMenuOpen) return;
  for (const card of ROOM_CARDS) {
    const state = roomCardState(card), ui = roomButtons.get(card.id);
    const maxed = state.level >= state.max, later = !maxed && state.level >= state.open;
    ui.button.hidden = !!card.show && !card.show();
    ui.level.textContent = state.level + '/' + state.max;
    ui.effect.textContent = maxed ? 'Complete' : later ? 'More after the golden egg' : state.effect + (state.reason ? ' · ' + state.reason : '');
    ui.price.textContent = maxed ? 'MAX' : later ? 'Later' : '$' + state.cost.toLocaleString('en-US');
    ui.button.disabled = maxed || later || !state.ready || S.money < state.cost;
    ui.button.classList.toggle('max', maxed);
    ui.button.setAttribute('aria-label', card.name + ', level ' + ui.level.textContent + ', ' + ui.effect.textContent + ', ' + ui.price.textContent);
  }
  for (const sec of document.querySelectorAll('.upgradeSection')) sec.hidden = ![...sec.querySelectorAll('.upgradeCard')].some(b => !b.hidden);
  menuTop = $('upgradeMenu').getBoundingClientRect().top;
}
const cardBuyable = state => state.ready && state.level < state.open && S.money >= state.cost;
function buyRoomCard(id) {
  if (!roomMenuOpen) return false;
  const card = ROOM_CARDS.find(c => c.id === id); if (!card) return false;
  const state = roomCardState(card);
  if (!cardBuyable(state)) return false;
  S.money -= state.cost; gainXp(state.cost);
  if (state.pad) { state.pad.paid = state.pad.cost; unlock(state.pad, true); }
  else {
    S[card.field]++;
    if (card.field === 'helperCapLevel') for (const h of helpers) h.cap = helperCap();
    burst(pl.x, pl.y); floatText(pl.x, pl.y, 1.8, state.effect, '#fff', 17); sfx.unlock(); save();
  }
  renderUpgradeMenu();
  return true;
}
function openUpgradeMenu() { roomMenuOpen = true; $('upgradeMenu').hidden = false; renderUpgradeMenu(); roomRefreshT = 0.2; }
function closeUpgradeMenu() { roomMenuOpen = false; $('upgradeMenu').hidden = true; }
// the shop button shows up with the first thing the shop can sell, and a dot on it says something is affordable
const shopOpenable = () => U.has('eggStand');
function updateUpgradeRoom(dt) {
  shopDotT -= dt;
  if (shopDotT <= 0) {
    shopDotT = 0.25;
    const btn = $('shopBtn'), show = shopOpenable();
    if (btn.hidden === show) btn.hidden = !show;
    const dot = show && ROOM_CARDS.some(c => (!c.show || c.show()) && cardBuyable(roomCardState(c)));
    if ($('shopDot').hidden === dot) $('shopDot').hidden = !dot;
  }
  if (roomMenuOpen) { roomRefreshT -= dt; if (roomRefreshT <= 0) { roomRefreshT = 0.2; renderUpgradeMenu(); } }
}
function initUpgradeMenu() {
  for (const card of ROOM_CARDS) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'upgradeCard';
    button.innerHTML = '<span class="upgradeIcon"><canvas width="90" height="90"></canvas></span><span class="upgradeInfo"><strong class="upgradeName"></strong><span class="upgradeLevel"></span><span class="upgradeEffect"></span></span><strong class="upgradePrice"></strong>';
    button.querySelector('.upgradeName').textContent = card.name;
    button.querySelector('canvas').getContext('2d').drawImage(SPR[card.icon].c, 0, 0);
    button.addEventListener('click', () => buyRoomCard(card.id));
    $(card.group).append(button);
    roomButtons.set(card.id, { button, level: button.querySelector('.upgradeLevel'), effect: button.querySelector('.upgradeEffect'), price: button.querySelector('.upgradePrice') });
  }
  $('upgradeClose').addEventListener('click', closeUpgradeMenu);
  $('shopBtn').addEventListener('click', () => { begin(); if (roomMenuOpen) closeUpgradeMenu(); else openUpgradeMenu(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && roomMenuOpen) closeUpgradeMenu(); });
}

// ---------- input ----------
const joy = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0, dx: 0, dy: 0 };
const keys = {};
const JR = 52;
function begin() { audioInit(); }
cv.addEventListener('pointerdown', e => {
  begin(); if (joy.active) return;
  joy.active = true; joy.id = e.pointerId; joy.ox = joy.x = e.clientX; joy.oy = joy.y = e.clientY; joy.dx = joy.dy = 0;
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointers cannot be captured */ }
  e.preventDefault();
});
cv.addEventListener('pointermove', e => {
  if (!joy.active || e.pointerId !== joy.id) return;
  joy.x = e.clientX; joy.y = e.clientY;
  let dx = joy.x - joy.ox, dy = joy.y - joy.oy; const l = Math.hypot(dx, dy);
  if (l > JR) { joy.ox = joy.x - dx / l * JR; joy.oy = joy.y - dy / l * JR; dx = joy.x - joy.ox; dy = joy.y - joy.oy; }
  joy.dx = dx / JR; joy.dy = dy / JR;
});
const endJoy = e => { if (e.pointerId === joy.id) { joy.active = false; joy.dx = joy.dy = 0; } };
cv.addEventListener('pointerup', endJoy); cv.addEventListener('pointercancel', endJoy);
cv.addEventListener('contextmenu', e => e.preventDefault());
// stop the phone browser from scrolling, zooming or selecting while a finger is on the game
cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (!e.target.closest('#upgradeMenu')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
const KEYMAP = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd' };
addEventListener('keydown', e => { const k = KEYMAP[e.key]; if (k) { keys[k] = true; begin(); e.preventDefault(); } });
addEventListener('keyup', e => { const k = KEYMAP[e.key]; if (k) keys[k] = false; });
addEventListener('blur', () => { keys.l = keys.r = keys.u = keys.d = false; joy.active = false; joy.dx = joy.dy = 0; });

// ---------- update ----------
let gainAcc = 0, gainT = 0, lockedOn = null;
let incomeAcc = 0, incomeT = 0, incomeRate = 0;   // coins collected per second, smoothed over the last minute or so
function updPlayer(dt) {
  const p = pl;
  let jx = 0, jy = 0;
  if (joy.active) { jx = joy.dx; jy = joy.dy; }
  else { if (keys.l) jx -= 1; if (keys.r) jx += 1; if (keys.u) jy -= 1; if (keys.d) jy += 1; const l = Math.hypot(jx, jy); if (l > 1) { jx /= l; jy /= l; } }
  const m = Math.hypot(jx, jy); let tvx = 0, tvy = 0;
  if (m > 0.14) {
    const wx = jx + 2 * jy, wy = 2 * jy - jx, wl = Math.hypot(wx, wy), sp = S.speed * (boostOn('speed') ? 1.45 : 1) * Math.min(1, m * 1.15);
    tvx = wx / wl * sp; tvy = wy / wl * sp; p.fdx = wx / wl; p.fdy = wy / wl; p.idle = 0;
  } else p.idle += dt;
  const k = Math.min(1, dt * 14); p.vx += (tvx - p.vx) * k; p.vy += (tvy - p.vy) * k;
  p.x += p.vx * dt; p.y += p.vy * dt; collide(p);
  const spd = Math.hypot(p.vx, p.vy); p.mv = Math.min(1, spd / 2); p.walkT += dt * spd * 2.3;
  faceUpd(p, dt); updSway(p, dt);

  // mowing: every grown plant within reach is cut, one every 45 ms
  p.cutCd -= dt; p.cutT = Math.max(0, p.cutT - dt); p.fullT -= dt;
  let free = S.cap - p.stack.length - p.inc, near = false;
  for (const pt of plants) {
    if (pt.state !== 2) continue;
    const dx = pt.x - p.x, dy = pt.y - p.y;
    if (dx * dx + dy * dy < 1.45) { near = true; if (free > 0 && p.cutCd <= 0) { cutPlant(pt, p); free--; p.cutCd = 0.045; p.cutT = 0.3; } }
  }
  if (near && free <= 0 && p.fullT <= 0) { floatText(p.x, p.y, 2.2 + p.stack.length * 0.2, 'FULL!', '#ffe27a', 16); p.fullT = 1.6; }

  // drop / pick-up zones
  p.xfer -= dt;
  for (const z of zones) {
    z.in = false; if (!z.on()) continue;
    if (Math.abs(p.x - z.x) < 1.0 && Math.abs(p.y - z.y) < 1.0) { z.in = true; if (p.xfer <= 0 && doXfer(z, p)) p.xfer = 0.06; }
  }
  // cash piles
  p.cashCd -= dt;
  for (const st of standList) {
    st.cashIn = false; if (!U.has(st.id)) continue;
    if (Math.abs(p.x - st.cashX) < 1.05 && Math.abs(p.y - st.cashY) < 1.05) {
      st.cashIn = true;
      if (st.cash.length && p.cashCd <= 0) {
        const take = st.cash.length > 30 ? 3 : 1; p.cashCd = 0.035;
        for (let i = 0; i < take && st.cash.length; i++) {
          const v = st.cash.pop(), c = cashPos(st, st.cash.length);
          fly('cash', c[0], c[1], c[2], () => [p.x, p.y, 1.0], 0.22, () => { S.money += v; gainAcc += v; gainT = 0.3; incomeAcc += v; sfx.cash(); }, 0.9);
        }
      }
    }
  }
  // unlock pads: stand still on one and the money flows into it
  for (const pad of PADS) {
    if (ROOM_PAD_IDS.has(pad.id) || !padVisible(pad)) { pad.on = false; continue; }
    pad.on = Math.abs(p.x - pad.x) < 1.0 && Math.abs(p.y - pad.y) < 1.0;
    if (!pad.on) pad.lock = false;   // a repeatable pad sells one level per visit: step off it to buy the next
    if (pad.on && !pad.lock && p.idle > 0.25 && S.money > 0) {
      const rem = pad.cost - pad.paid; pad.acc += Math.max(70, pad.cost / 1.3) * dt;
      const n = Math.min(Math.floor(pad.acc), rem, S.money);
      if (n > 0) {
        pad.acc -= n; pad.paid += n; S.money -= n; gainXp(n); pad.fx -= dt;
        if (pad.fx <= 0) { pad.fx = 0.05; fly('cash', p.x, p.y, 1.0, () => [pad.x, pad.y, 0.05], 0.2, null, 0.8); sfx.pay(); }
        if (!pad.half && pad.cost >= 800 && pad.paid >= pad.cost / 2 && pad.paid < pad.cost) { pad.half = true; floatText(pad.x, pad.y, 1.7, 'Halfway!', '#c6f2ff', 15); sfx.sale(); }
        if (pad.paid >= pad.cost) unlock(pad, true);
      }
    } else pad.acc = 0;
  }
  // a locked pad under the farmer explains what has to be bought before it opens
  lockedOn = null;
  for (const pad of PADS) if (!ROOM_PAD_IDS.has(pad.id) && Math.abs(p.x - pad.x) < 1.0 && Math.abs(p.y - pad.y) < 1.0 && padTeased(pad)) lockedOn = pad;
  // after the season is finished, standing on the feather spot opens the new-season choice again
  if (U.has('season')) {
    const on = Math.abs(p.x - PADBY.season.x) < 1.0 && Math.abs(p.y - PADBY.season.y) < 1.0;
    if (!on) S.spot = false; else if (!S.spot && p.idle > 0.5 && $('win').hidden) { S.spot = true; showWin(); }
  }
  if (gainAcc > 0) { gainT -= dt; if (gainT <= 0) { floatText(p.x, p.y, 2.4, '+' + gainAcc, '#b8ff9a', 18); gainAcc = 0; } }
  p.d = p.x + p.y;
}

function bendFrom(p, c) {
  const dx = p.x - c.x, dy = p.y - c.y, d2 = dx * dx + dy * dy; if (d2 > 0.8) return 0;
  return ((dx - dy) >= 0 ? 1 : -1) * (1 - Math.sqrt(d2) / 0.9) * 0.4;
}
function updPlants(dt) {
  const k = Math.min(1, dt * 9);
  for (const p of plants) {
    if (p.state === 0) { p.t -= dt; if (p.t <= 0) { p.state = 1; p.t = GROW; } }
    else if (p.state === 1) { p.t -= dt; if (p.t <= 0) p.state = 2; }
    let tb = 0;
    if (p.state === 2) { tb = bendFrom(p, pl); for (const h of helpers) tb += bendFrom(p, h); }
    p.bend += (tb - p.bend) * k;
  }
}

function updCoop(dt) {
  if (!U.has('coop')) return;
  const period = Math.max(0.3, 4.5 / coop.chickens.length);   // every hen adds to the laying rate
  coop.timer = Math.min(period, coop.timer + dt);
  if (coop.timer >= period && coop.trough.n > 0 && room(coop.tray) > 0) {
    coop.timer = 0; coop.trough.n--; coop.tray.pend++;
    const c = pick(coop.chickens); c.lay = 0.5;
    fly('egg', c.x, c.y, 0.3, () => zones[4].anchor, 0.5, () => { coop.tray.pend--; coop.tray.n++; }, 1.1);
    part(c.x, c.y, 0.5, rnd(-1, 1), rnd(-1, 1), 2.5, 0.7, '#ffffff', 4, 4, 0);
    if (dist(c.x, c.y, pl.x, pl.y) < 9) sfx.egg();
  }
  for (const c of coop.chickens) {
    c.lay = Math.max(0, c.lay - dt);
    c.peckA += ((c.peck && c.wait > 0 ? (Math.sin(time * 11 + c.x * 5) > 0 ? 1 : 0) : 0) - c.peckA) * Math.min(1, dt * 18);
    if (c.wait > 0) { c.wait -= dt; c.mv = 0; }
    else {
      const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
      if (d < 0.08) {
        c.wait = rnd(0.6, 2.4); c.peck = false;
        if (coop.trough.n > 0 && Math.random() < 0.45) { c.tx = 12.55; c.ty = rnd(2.8, 4.0); c.peck = true; }
        else { do { c.tx = rnd(7.5, 12.5); c.ty = rnd(2.6, 7.0); } while (c.tx < 10.1 && c.ty < 4.8); c.peck = Math.random() < 0.3; }
        if (c.peck && c.tx > 12.4) c.fx = 1;
      } else {
        const s = Math.min(d, 1.3 * dt); c.x += dx / d * s; c.y += dy / d * s; c.mv = 1; c.walkT += dt * 12;
        const sxd = dx - dy; if (Math.abs(sxd) > 0.05) c.fx = sxd > 0 ? 1 : -1;
      }
    }
    c.d = c.x + c.y;
  }
}

function updBakery(dt) {
  if (!U.has('bakery')) return;
  const b = bakery;
  if (!b.baking && b.corn.n >= 2 && b.egg.n >= 1 && room(b.out) > 0) { b.corn.n -= 2; b.egg.n--; b.baking = true; b.timer = b.dur; b.out.pend++; }
  if (b.baking) {
    b.timer -= dt; b.smoke -= dt;
    if (b.smoke <= 0) { b.smoke = 0.22; part(9.55, 22.55, 4.0, rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(0.9, 1.4), 1.4, '#ffffff', 5, -0.2, 2); }
    if (b.timer <= 0) {
      b.baking = false;   // the shelf slot stays reserved (pend) until the loaf lands on it
      fly('bread', 12.9, 23.5, 1.0, () => zones[6].anchor, 0.4, () => { b.out.pend--; b.out.n++; }, 0.9);
    }
  }
}

function updPasture(dt) {
  if (!U.has('cows')) return;
  const period = Math.max(0.5, 7.8 / pasture.cows.length), a = MILK_Z.anchor;   // every cow adds to the milking rate
  pasture.timer = Math.min(period, pasture.timer + dt);
  if (pasture.timer >= period && pasture.trough.n >= 2 && room(pasture.tank) > 0) {
    pasture.timer = 0; pasture.trough.n -= 2; pasture.tank.pend++;
    const c = pick(pasture.cows); c.lay = 0.5;
    fly('milk', c.x, c.y, 0.6, () => a, 0.55, () => { pasture.tank.pend--; pasture.tank.n++; }, 1.1);
    if (dist(c.x, c.y, pl.x, pl.y) < 9) sfx.egg();
  }
  for (const c of pasture.cows) {
    c.lay = Math.max(0, c.lay - dt);
    c.peckA += ((c.peck && c.wait > 0 ? 1 : 0) - c.peckA) * Math.min(1, dt * 5);
    if (c.wait > 0) { c.wait -= dt; c.mv = 0; }
    else {
      const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
      if (d < 0.08) {
        c.wait = rnd(1.2, 3.6); c.peck = false;
        if (pasture.trough.n > 0 && Math.random() < 0.45) { c.tx = 12.4; c.ty = rnd(2.8, 4.0) + DY; c.peck = true; }
        else { do { c.tx = rnd(7.7, 12.3); c.ty = rnd(2.7, 6.9) + DY; } while (c.tx < 10.2 && c.ty < 4.9 + DY); c.peck = Math.random() < 0.5; }
        if (c.peck && c.tx > 12.3) c.fx = 1;
      } else {
        const s = Math.min(d, 0.8 * dt); c.x += dx / d * s; c.y += dy / d * s; c.mv = 1; c.walkT += dt * 7;
        const sxd = dx - dy; if (Math.abs(sxd) > 0.05) c.fx = sxd > 0 ? 1 : -1;
      }
    }
    c.d = c.x + c.y;
  }
}
function updProcs(dt) {
  for (const b of procs) {
    if (!U.has(b.id)) continue;
    if (!b.busy && room(b.out) > 0) {
      let ok = true; for (const t in b.need) if (b.ins[t].n < b.need[t]) ok = false;
      if (ok) { for (const t in b.need) b.ins[t].n -= b.need[t]; b.busy = true; b.timer = b.dur; b.out.pend++; }
    }
    if (b.busy) {
      b.timer -= dt; b.smoke -= dt;
      if (b.smoke <= 0) { b.smoke = 0.22; part(9.55, b.y0 + 1.55, 4.0, rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(0.9, 1.4), 1.4, '#ffffff', 5, -0.2, 2); }
      if (b.timer <= 0) { b.busy = false; fly(b.outType, 12.9, b.y0 + 2.5, 1.0, () => b.outA, 0.4, () => { b.out.pend--; b.out.n++; }, 0.9); }
    }
  }
}
function spawnCustomer(st, slot) {
  const fromTop = Math.random() < 0.5, sy0 = st.c - 1.0 + slot * 1.0;
  const far = rnd(8, 11);
  const c = { st, slot, x: 23.9 + rnd(-0.25, 0.25), y: sy0 + (fromTop ? -far : far), vx: 0, vy: 0, fdx: 0, fdy: fromTop ? 1 : -1, bx: 0, by: 0, fx: 1, front: true, walkT: rnd(6), mv: 0, born: time,
    path: [{ x: 23.9, y: sy0 }, { x: 23.05, y: sy0 }], state: 'in', want: rint(st.wmin, st.wmax), got: 0, inc: 0, t: 0.3, exitY: sy0 + (fromTop ? 14 : -14), stack: [], sway: [], d: 0,
    look: { shirt: pick(SHIRTS), pants: pick(PANTS), skin: pick(SKINS), hair: pick(HAIRS), hat: Math.random() < 0.2 ? 'cap' : '', hatC: pick(SHIRTS), sc: rnd(0.92, 1.02) } };
  c.draw = () => drawChar(c, c.look);
  st.slots[slot] = c; customers.push(c);
}
function updStands(dt) {
  for (const st of standList) {
    if (!U.has(st.id)) continue;
    st.spawnT -= dt;
    if (st.spawnT <= 0) {
      const free = [0, 1, 2].filter(i => !st.slots[i]);
      if (free.length) spawnCustomer(st, pick(free));
      st.spawnT = rnd(1.3, 2.8);
    }
  }
  for (let i = customers.length - 1; i >= 0; i--) {
    const c = customers[i], st = c.st;
    if (c.state === 'in') { if (follow(c, 3.1, dt)) { c.state = 'wait'; c.fdx = -1; c.fdy = 0; } }
    else if (c.state === 'wait') {
      c.t -= dt;
      if (c.t <= 0 && st.store.n > 0 && c.got + c.inc < c.want) {
        st.store.n--; c.inc++; c.t = 0.16;
        fly(st.type, 21.7, c.y, 1.0, () => [c.x, c.y, 0.9], 0.22, () => { c.inc--; c.got++; }, 0.6);
      }
      if (c.got >= c.want) {
        for (let k = 0; k < c.want; k++) fly('cash', c.x, c.y, 1.0, () => cashPos(st, st.cash.length), 0.34 + k * 0.05, () => addCash(st, Math.round(st.price * mult())), 1.3);
        if (dist(c.x, c.y, pl.x, pl.y) < 10) sfx.sale();
        c.state = 'out'; c.look.bag = true; c.path = [{ x: 23.9, y: c.y }, { x: 23.9 + rnd(-0.3, 0.3), y: c.exitY }];
        st.slots[c.slot] = null; st.spawnT = Math.min(st.spawnT, rnd(0.8, 1.8));
      }
    } else if (follow(c, 2.8, dt)) { customers.splice(i, 1); continue; }
    faceUpd(c, dt); c.d = c.x + c.y;
  }
}

// helpers: a mower (cuts corn, feeds whoever needs corn) and a carrier (moves eggs and bread)
const inField = (x, y) => x >= 14.2 ? 0 : (y > 8.9 && y < 19.1) ? 1 : (y > 37.9 && y < 46.1) ? 2 : 0;
function route(h, tx, ty) {
  h.path.length = 0;
  const fa = inField(h.x, h.y);
  if (!(fa && fa === inField(tx, ty))) {
    if (Math.abs(h.x - LANE) > 0.4) h.path.push({ x: LANE, y: h.y });
    if (Math.abs(h.y - ty) > 0.4) h.path.push({ x: LANE, y: ty });
  }
  h.path.push({ x: tx, y: ty }); h.state = 'go';
}
function bestDrop(type) {
  let best = null, br = 2;
  for (const z of zones) {
    if (z.kind !== 'drop' || !z.on()) continue; const st = z.acc[type]; if (!st || room(st) <= 0) continue;
    const r = (st.n + st.pend) / st.cap; if (r < br) { br = r; best = z; }
  }
  return best;
}
function nearestPlant(h) {
  let best = null, bd = 1e9;
  for (const p of plants) {
    if (p.state !== 2) continue; if (p.claim && p.claim !== h && p.claim.tp === p) continue;
    const d = (p.x - h.x) * (p.x - h.x) + (p.y - h.y) * (p.y - h.y); if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function decide(h) {
  const free = h.cap - h.stack.length - h.inc;
  if (h.kind === 'harv') {
    const g = free > 0 ? nearestPlant(h) : null;
    if (h.stack.length && !g) {
      const z = bestDrop(h.stack[h.stack.length - 1]);
      if (z) { h.job = 'drop'; h.zone = z; route(h, z.x, z.y); } else h.wait = 0.6;
    } else if (g) { h.job = 'cut'; h.tp = g; g.claim = h; route(h, g.x, g.y); }
    else h.wait = 0.5;
    return;
  }
  if (h.stack.length) {
    const z = bestDrop(h.stack[h.stack.length - 1]);
    if (z) { h.job = 'drop'; h.zone = z; route(h, z.x, z.y); } else h.wait = 0.6;
    return;
  }
  let best = null, bn = 1;
  for (const z of zones) if (z.kind === 'pick' && z.on() && z.store.n > bn && bestDrop(z.type)) { best = z; bn = z.store.n; }
  if (best) { h.job = 'pick'; h.zone = best; h.xw = 0; route(h, best.x, best.y); }
  else if (dist(h.x, h.y, h.home.x, h.home.y) > 0.5) { h.job = 'home'; route(h, h.home.x, h.home.y); }
  else h.wait = 0.4;
}
function updHelpers(dt) {
  for (const h of helpers) {
    h.cutT = Math.max(0, h.cutT - dt); h.cutCd -= dt;
    if (h.wait > 0) { h.wait -= dt; halt(h); }
    else if (h.state === 'idle') decide(h);
    else if (h.state === 'go') {
      const arrived = follow(h, helperSpeed(), dt);
      if (h.job === 'cut') {
        let free = h.cap - h.stack.length - h.inc;
        if (free > 0 && h.cutCd <= 0) for (const p of plants) {
          if (p.state === 2 && (p.x - h.x) * (p.x - h.x) + (p.y - h.y) * (p.y - h.y) < 0.95) { cutPlant(p, h); h.cutCd = 0.13; h.cutT = 0.3; break; }
        }
        if (arrived || free <= 0 || !h.tp || h.tp.state !== 2) { if (h.tp && h.tp.claim === h) h.tp.claim = null; h.tp = null; h.state = 'idle'; h.path.length = 0; }
      } else if (arrived) { if (h.job === 'home') { h.state = 'idle'; h.wait = 0.4; } else { h.state = 'xfer'; h.xfer = 0.15; h.xw = 0; } }
    } else if (h.state === 'xfer') {
      halt(h); h.xfer -= dt;
      if (h.xfer <= 0) {
        if (doXfer(h.zone, h)) { h.xfer = 0.09; h.xw = 0; }
        else {
          h.xw += dt; const full = h.cap - h.stack.length - h.inc <= 0;
          if (h.job === 'drop' || full || h.xw > 1.2) { if (h.inc === 0) h.state = 'idle'; }
        }
      }
    }
    faceUpd(h, dt); updSway(h, dt); h.d = h.x + h.y;
  }
}

function updFx(dt) {
  for (let i = flyers.length - 1; i >= 0; i--) { const f = flyers[i]; f.t += dt / f.dur; if (f.t >= 1) { flyers.splice(i, 1); if (f.done) f.done(); } }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt; p.rot += dt * 6;
    if (p.z < 0 && p.kind !== 2) { p.z = 0; p.vz = 0; p.vx *= 0.8; p.vy *= 0.8; }
  }
  for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.life -= dt; t.z += dt * 1.1; if (t.life <= 0) texts.splice(i, 1); }
  if (S.confT > 0) {
    S.confT -= dt;
    for (let i = 0; i < 3; i++) part(pl.x + rnd(-6, 6), pl.y + rnd(-6, 6), rnd(5, 8), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(1.6, 2.6), pick(['#ff5a5a', '#ffd94a', '#5ad0ff', '#7fdc6c', '#c98bff', '#ffffff']), rnd(4, 7), 3.5, 0);
  }
  if (U.has('statue') && Math.random() < dt * 3) part(STAT.x + rnd(-0.5, 0.5), STAT.y + rnd(-0.5, 0.5), rnd(0.8, 2.2), 0, 0, 0.6, 0.8, '#fff7b0', rnd(2, 4), 0, 1);
}

// ---------- boosts ----------
// now and then a boost lies on the lane for a while; walking over it takes it
const boost = { pick: null, spawnT: rnd(90, 150), active: {}, off: false };
const boostOn = id => (boost.active[id] || 0) > 0;
function updBoosts(dt) {
  for (const id in boost.active) if (boost.active[id] > 0) boost.active[id] -= dt;
  incomeT += dt;
  if (incomeT >= 10) { const r = incomeAcc / incomeT; incomeRate = incomeRate ? incomeRate * 0.8 + r * 0.2 : r; incomeAcc = 0; incomeT = 0; }
  const k = boost.pick;
  if (k) {
    k.t -= dt;
    if (Math.random() < dt * 5) part(k.x + rnd(-0.4, 0.4), k.y + rnd(-0.4, 0.4), rnd(0.7, 1.5), 0, 0, 0.7, 0.8, '#fff7b0', rnd(2, 3.5), 0, 1);
    if (Math.abs(pl.x - k.x) < 0.8 && Math.abs(pl.y - k.y) < 0.8) takeBoost(k); else if (k.t <= 0) boost.pick = null;
    return;
  }
  const avail = BOOSTS.filter(b => S.level >= b.level);
  if (!avail.length || boost.off) return;
  boost.spawnT -= dt;
  if (boost.spawnT <= 0) { boost.spawnT = rnd(180, 330); spawnBoost(pick(avail)); }
}
function spawnBoost(b) {
  const maxY = U.has('statue') ? 59.5 : 28.4;
  for (let i = 0; i < 30; i++) {
    const x = LANE + rnd(-0.45, 0.45), y = clamp(pl.y + rnd(-8, 8), 1.4, maxY);
    if (dist(x, y, pl.x, pl.y) < 3) continue;
    if (PADS.some(p => !ROOM_PAD_IDS.has(p.id) && (padVisible(p) || padTeased(p)) && dist(p.x, p.y, x, y) < 1.7)) continue;
    boost.pick = { b, x, y, t: 40, born: time }; return;
  }
}
function takeBoost(k) {
  boost.pick = null; burst(k.x, k.y); sfx.unlock();
  if (k.b.id === 'cash') {
    // about forty seconds of the current income, never less than a small bag
    const v = Math.max(Math.round(6 * mult()) * 10, Math.round(incomeRate * 40 / 10) * 10);
    S.money += v; floatText(k.x, k.y, 1.8, '+$' + v, '#b8ff9a', 19);
  } else { boost.active[k.b.id] = k.b.dur; floatText(k.x, k.y, 1.8, k.b.name + '!', '#fff', 17); }
}

let hudMoney = -1, hudCap = '', hudLvl = -1, hudXp = -1, hudBoost = '', saveT = 0;
function updHud(dt) {
  S.shown += (S.money - S.shown) * Math.min(1, dt * 12); if (Math.abs(S.money - S.shown) < 0.6) S.shown = S.money;
  const m = Math.round(S.shown);
  if (m !== hudMoney) { hudMoney = m; $('moneyTxt').textContent = m; }
  const n = pl.stack.length + pl.inc, c = n + '/' + S.cap;
  if (c !== hudCap) { hudCap = c; $('capTxt').textContent = c; $('cap').classList.toggle('full', n >= S.cap); }
  if (S.level !== hudLvl) { hudLvl = S.level; $('lvlTxt').textContent = S.level; $('lvl').setAttribute('aria-label', 'Level ' + S.level); }
  const lo = xpFor(S.level), w = Math.round(clamp((S.xp - lo) / (xpFor(S.level + 1) - lo), 0, 1) * 100);
  if (w !== hudXp) { hudXp = w; $('xpFill').style.width = w + '%'; }
  const b = BOOSTS.filter(x => boostOn(x.id)).map(x => x.name + ' ' + Math.ceil(boost.active[x.id]) + 's').join(' · ');
  if (b !== hudBoost) { hudBoost = b; $('boost').hidden = !b; $('boostTxt').textContent = b; }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').hidden = true; }
  saveT += dt; if (saveT > 5) { saveT = 0; save(); }
}

function update(dt) {
  time += dt;
  updPlayer(dt); updPlants(dt); updCoop(dt); updBakery(dt); updPasture(dt); updProcs(dt); updStands(dt); updHelpers(dt); updBoosts(dt); updFx(dt);
  const k = Math.min(1, dt * 5);
  cam.x += (pl.x + pl.vx * 0.22 - cam.x) * k; cam.y += (pl.y + pl.vy * 0.22 - cam.y) * k;
  updHud(dt);
  updateUpgradeRoom(dt);
  // with the shop open the farmer moves up the screen, so the panel never covers them
  const oyT = roomMenuOpen && menuTop > 0 ? Math.min(H * 0.56, menuTop * 0.62) : H * 0.56;
  camOy = camOy < 0 ? oyT : camOy + (oyT - camOy) * Math.min(1, dt * 6);
}
let camOy = -1;

// ---------- drawing: characters ----------
function drawStack(ch) {
  let z = 0.74; const n = ch.stack.length;
  spr(SPR.pack, PX(ch.x + ch.bx, ch.y + ch.by), PY(ch.x + ch.bx, ch.y + ch.by, 0.5));
  for (let i = 0; i < n; i++) {
    const t = ch.stack[i], s = ch.sway[i] || ZERO, x = ch.x + ch.bx + s.x, y = ch.y + ch.by + s.y;
    spr(SPR[t], PX(x, y), PY(x, y, z)); z += IH[t];
  }
}
function person(px, py, o) {
  const g = ctx, flip = o.fx < 0 ? -1 : 1, s = o.sc || 1, mv = o.mv || 0;
  g.save(); g.translate(px, py); g.scale(s * flip, s);
  const sw = Math.sin(o.walk) * mv, bob = Math.abs(Math.cos(o.walk)) * 1.8 * mv;
  const la = Math.max(0, sw) * 4.5, lb = Math.max(0, -sw) * 4.5;
  g.fillStyle = o.pants; RF(g, -6.2 + sw * 2.2, -14 - la, 5.6, 12, 2.4); RF(g, 0.6 - sw * 2.2, -14 - lb, 5.6, 12, 2.4);
  g.fillStyle = '#5a3a22'; RF(g, -6.8 + sw * 2.2, -4 - la, 7.6, 4, 2); RF(g, 0.2 - sw * 2.2, -4 - lb, 7.6, 4, 2);
  g.translate(0, -bob);
  g.fillStyle = o.shirt; RF(g, -8.5, -32, 17, 20.5, 6.5);
  if (o.bib) {
    g.fillStyle = o.pants; RF(g, -6.2, -26, 12.4, 14.5, 3);
    if (o.front) { g.fillStyle = 'rgba(255,255,255,.6)'; E(g, -3.6, -23.8, 1.1, 1.1); E(g, 3.6, -23.8, 1.1, 1.1); }
    else { g.fillRect(-5.2, -31.5, 2.4, 6.5); g.fillRect(2.8, -31.5, 2.4, 6.5); }
  }
  const ar = sw * 0.55;
  const arm = (x, rot) => { g.save(); g.translate(x, -28.5); g.rotate(rot); g.fillStyle = o.shirt; RF(g, -2.8, 0, 5.6, 10, 2.8); g.fillStyle = o.skin; E(g, 0, 11, 2.7, 2.7); g.restore(); };
  arm(-9, 0.15 + ar);
  if (o.cut > 0) {
    // swinging scythe
    const a = -0.9 + Math.sin(time * 17) * 1.0;
    g.save(); g.translate(9, -24); g.rotate(a);
    g.strokeStyle = '#8a5a2c'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 6); g.lineTo(0, -22); g.stroke();
    g.strokeStyle = '#eef3f6'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(0, -22); g.quadraticCurveTo(10, -25, 17, -15); g.stroke();
    g.strokeStyle = '#b9c4cc'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(1, -20.5); g.quadraticCurveTo(9, -22.5, 15.5, -14.5); g.stroke();
    g.restore();
    arm(9, -1.2 + Math.sin(time * 17) * 0.5);
  } else arm(9, -0.15 - ar);
  if (o.bag) { g.fillStyle = '#c9a26b'; RF(g, 7, -19, 8.5, 10, 1.5); g.fillStyle = '#a9824f'; g.fillRect(7, -19, 8.5, 2.2); }
  g.fillStyle = o.skin; E(g, 0, -39.5, 8.2, 8.4);
  if (o.front) {
    g.fillStyle = o.hair; g.beginPath(); g.ellipse(0, -41.5, 8.5, 6.8, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#2e2219'; E(g, 1.2, -38.6, 1.15, 1.7); E(g, 5.6, -38.6, 1.15, 1.7);
    g.fillStyle = 'rgba(255,110,90,.3)'; E(g, 6.3, -35.4, 1.9, 1.2);
  } else { g.fillStyle = o.hair; E(g, 0, -40.4, 8.5, 8); }
  if (o.hat === 'straw') {
    g.fillStyle = '#d6ae4e'; E(g, 0, -43.6, 13.5, 4.9);
    g.fillStyle = '#f1d17a'; g.beginPath(); g.ellipse(0, -44.6, 8, 7.6, 0, Math.PI, 0); g.fill();
    g.fillStyle = o.hatC; g.fillRect(-8, -46.6, 16, 2.3);
  } else if (o.hat === 'cap') {
    g.fillStyle = o.hatC; g.beginPath(); g.ellipse(0, -42.4, 8.7, 7.3, 0, Math.PI, 0); g.fill();
    if (o.front) E(g, 5.6, -42.3, 6.6, 2.3);
  }
  g.restore();
}
function drawChar(ch, o) {
  const px = PX(ch.x, ch.y), py = PY(ch.x, ch.y), g = ctx;
  let sc = 1;
  if (ch.born !== undefined) { sc = pop(ch.born); if (sc <= 0) return; }
  if (o.tool && ch.cutT > 0) {
    g.save(); g.translate(px, py); g.transform(HW, HH, -HW, HH, 0, 0);
    const a0 = time * 15; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.22; g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, 0.95, a0, a0 + 1.7); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(0, 0, 0.72, a0 + 3.1, a0 + 4.4); g.stroke();
    g.restore();
  }
  g.fillStyle = 'rgba(0,0,0,.17)'; E(g, px, py, 11 * sc, 5.2 * sc);
  const behind = (ch.bx + ch.by) < 0, pack = o.pack && sc === 1;
  if (pack && behind) drawStack(ch);
  o.walk = ch.walkT; o.mv = ch.mv; o.fx = ch.fx; o.front = ch.front; o.cut = o.tool ? ch.cutT : 0;
  if (sc !== 1) { const keep = o.sc; o.sc = (keep || 1) * sc; person(px, py, o); o.sc = keep; } else person(px, py, o);
  if (pack && !behind) drawStack(ch);
}
function drawChicken(c) {
  const g = ctx, hop = c.lay > 0 ? Math.sin((0.5 - c.lay) / 0.5 * Math.PI) * 9 : 0;
  const px = PX(c.x, c.y), py = PY(c.x, c.y);
  g.fillStyle = 'rgba(0,0,0,.15)'; E(g, px, py, 8.5, 3.8);
  g.save(); g.translate(px, py - hop); g.scale(c.fx < 0 ? -1 : 1, 1);
  const wk = Math.sin(c.walkT) * c.mv;
  g.strokeStyle = '#e8912a'; g.lineWidth = 1.7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-2, -4); g.lineTo(-2 + wk * 2.4, 0); g.moveTo(2.5, -4); g.lineTo(2.5 - wk * 2.4, 0); g.stroke();
  g.fillStyle = '#efe4cf'; TRI(g, -7, -12, -14.5, -19.5, -5, -17.5);
  g.fillStyle = '#fffaf0'; E(g, 0, -10.5, 9.6, 7.6);
  const pk = c.peckA, hx = 6.5 + pk * 3.5, hy = -19.5 + pk * 13;
  g.fillStyle = '#fffaf0'; E(g, (4.5 + hx) / 2, (-13 + hy) / 2 - 1, 4.2, 6, 0.5 + pk * 0.7);
  g.fillStyle = '#e9dcc4'; E(g, -1.8, -9.5, 5.6, 4.1, -0.2);
  g.fillStyle = '#e23c32'; E(g, hx - 0.8, hy - 4.8, 2.6, 2.2); E(g, hx + 1.9, hy - 4.2, 1.9, 1.7);
  g.fillStyle = '#fffaf0'; E(g, hx, hy, 4.9, 4.9);
  g.fillStyle = '#f29b1d'; TRI(g, hx + 3.8, hy - 1.4, hx + 9, hy + 0.5, hx + 3.8, hy + 2.1);
  g.fillStyle = '#e23c32'; E(g, hx + 3.3, hy + 3.6, 1.3, 1.9);
  g.fillStyle = '#222'; E(g, hx + 1.5, hy - 0.9, 0.95, 0.95);
  g.restore();
}
function drawPlant(p) {
  if (p.state === 0) { spr(SPR.stub, p.px, p.py); return; }
  const s = p.state === 1 ? Math.max(0.05, easeOutBack(1 - p.t / GROW)) : 1;
  const g = ctx, sp = SPR['plant' + p.v];
  g.save(); g.translate(p.px, p.py); g.rotate(Math.sin(time * 1.7 + p.ph) * 0.03 + p.bend); if (s !== 1) g.scale(s, s);
  g.drawImage(sp.c, -sp.ax, -sp.ay, sp.w, sp.h); g.restore();
}

// ---------- drawing: buildings ----------
function pile(type, n, x, y, z, nx, dx, ny, dy, lh) {
  const s = SPR[type], per = nx * ny;
  for (let i = 0; i < n; i++) {
    const ix = i % nx, iy = Math.floor(i / nx) % ny, l = Math.floor(i / per), X = x + ix * dx, Y = y + iy * dy;
    spr(s, PX(X, Y), PY(X, Y, z + l * lh));
  }
}
function withPop(born, x, y, fn) {
  const s = pop(born); if (s <= 0) return; if (s >= 1) { fn(); return; }
  const px = PX(x, y), py = PY(x, y); ctx.save(); ctx.translate(px, py); ctx.scale(s, s); ctx.translate(-px, -py); fn(); ctx.restore();
}
// a stand looks richer with every upgrade bought for it in the shop:
// the first adds an awning, the second bunting, and the last one makes the sign golden
function drawStand(st) {
  const c = st.c, x0 = 21.2, x1 = 22.2, y0 = c - 1.5, y1 = c + 1.5, zt = 0.85;
  const cap = PADBY[st.type + 'Cap'], tier = cap.lvl, gold = cap.lvl >= cap.costs.length;
  const wood = gold ? '#d9a521' : '#8a5a2c', g = ctx;
  const za = 2.62, zb = 2.3, xa = x0 - 0.1, xb = x0 + 0.66;   // the awning, high above the goods
  if (tier >= 1) {   // back post, behind the table
    g.strokeStyle = wood; g.lineWidth = 3; g.lineCap = 'round';
    LN(x0 + 0.06, y0 + 0.06, 0, x0 + 0.06, y0 + 0.06, za);
  }
  Q(x0, y1, 0, x1, y1, 0, x1, y1, zt, x0, y1, zt, st.colAd);
  for (let i = 0; i < 6; i++) { const ya = y0 + i * 0.5, yb = ya + 0.5; Q(x1, ya, 0, x1, yb, 0, x1, yb, zt, x1, ya, zt, i % 2 ? st.colB : st.colA); }
  if (tier >= 2) { g.strokeStyle = gold ? '#ffd54a' : '#fff6dc'; g.lineWidth = 2; LN(x1 + 0.01, y0, zt - 0.08, x1 + 0.01, y1, zt - 0.08); LN(x0, y1 + 0.01, zt - 0.08, x1, y1 + 0.01, zt - 0.08); }
  Q(x0 - 0.06, y0 - 0.06, zt, x1 + 0.06, y0 - 0.06, zt, x1 + 0.06, y1 + 0.06, zt, x0 - 0.06, y1 + 0.06, zt, gold ? '#f0c64a' : '#d9ae72');
  Q(x0 + 0.06, y0 + 0.06, zt, x1 - 0.06, y0 + 0.06, zt, x1 - 0.06, y1 - 0.06, zt, x0 + 0.06, y1 - 0.06, zt, '#f3d9a8');
  pile(st.type, st.store.n, 21.48, c - 1.2, zt, 2, 0.44, 6, 0.48, 0.2);
  if (tier >= 1) {   // a striped awning over the back of the table, on a post at each end
    g.strokeStyle = wood; g.lineWidth = 3; LN(x0 + 0.06, y1 - 0.06, zt, x0 + 0.06, y1 - 0.06, za);
    for (let i = 0; i < 6; i++) { const ya = y0 - 0.08 + i * 0.527, yb = ya + 0.527; Q(xa, ya, za, xb, ya, zb, xb, yb, zb, xa, yb, za, i % 2 ? '#fffaf0' : st.colA); }
    for (let i = 0; i < 6; i++) { const ya = y0 - 0.08 + i * 0.527, yb = ya + 0.527; T3(xb, ya, zb, xb, yb, zb, xb, (ya + yb) / 2, zb - 0.18, i % 2 ? '#fffaf0' : st.colAd); }
  }
  if (tier >= 2) {   // bunting along the front of the table
    const cols = ['#ff5a5a', '#ffd94a', '#5ad0ff', '#7fdc6c'];
    for (let i = 0; i < 8; i++) { const ya = y0 + 0.05 + i * 0.36, yb = ya + 0.3; T3(x1 + 0.02, ya, zt + 0.02, x1 + 0.02, yb, zt + 0.02, x1 + 0.02, (ya + yb) / 2, zt - 0.3, cols[i % 4]); }
  }
  // sign on a post at the far end
  const sxp = PX(21.7, y0 - 0.3), top = PY(21.7, y0 - 0.3, 2.15), bot = PY(21.7, y0 - 0.3, 0);
  g.strokeStyle = wood; g.lineWidth = 3.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(sxp, bot); g.lineTo(sxp, top + 10); g.stroke();
  if (gold) {
    g.fillStyle = '#d08a00'; E(g, sxp, top, 17.5, 17.5); g.fillStyle = '#ffd54a'; E(g, sxp, top, 15.5, 15.5);
    g.fillStyle = '#ffd54a'; g.strokeStyle = '#d08a00'; g.lineWidth = 1.4; star(g, sxp, top - 21, 6.5, 2.8); g.fill(); g.stroke();
  } else { g.fillStyle = st.colAd; E(g, sxp, top, 15.5, 15.5); }
  g.fillStyle = '#fffaf0'; E(g, sxp, top, 12.5, 12.5);
  spr(SPR['i_' + st.type], sxp, top, 0.72);
}
function star(g, x, y, ro, ri) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? ri : ro; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath();
}
function drawCash(st) {
  const s = SPR.cash;
  for (let i = 0; i < st.cash.length; i++) { const p = cashPos(st, i); spr(s, PX(p[0], p[1]), PY(p[0], p[1], p[2])); }
}
function drawShed(oy, w1, w2, r1, r2) {
  Q(8.5, 2.2 + oy, 2.05, 7.15, 2.2 + oy, 1.2, 7.15, 4.4 + oy, 1.2, 8.5, 4.4 + oy, 2.05, r1);
  Q(7.4, 4.2 + oy, 0, 9.6, 4.2 + oy, 0, 9.6, 4.2 + oy, 1.3, 7.4, 4.2 + oy, 1.3, w1);
  T3(7.4, 4.2 + oy, 1.3, 9.6, 4.2 + oy, 1.3, 8.5, 4.2 + oy, 2.0, w1);
  Q(9.6, 2.4 + oy, 0, 9.6, 4.2 + oy, 0, 9.6, 4.2 + oy, 1.3, 9.6, 2.4 + oy, 1.3, w2);
  Q(9.6, 2.95 + oy, 0, 9.6, 3.65 + oy, 0, 9.6, 3.65 + oy, 0.8, 9.6, 2.95 + oy, 0.8, '#4a2c1a');
  Q(7.9, 4.2 + oy, 0.55, 8.7, 4.2 + oy, 0.55, 8.7, 4.2 + oy, 1.05, 7.9, 4.2 + oy, 1.05, '#ffe9a8');
  Q(8.5, 2.2 + oy, 2.05, 9.85, 2.2 + oy, 1.2, 9.85, 4.4 + oy, 1.2, 8.5, 4.4 + oy, 2.05, r2);
}
function drawHenHouse() { drawShed(0, '#c4433a', '#e25a4f', '#5f381d', '#8a5530'); }
function drawCowShed() { drawShed(DY, '#b9773f', '#d79556', '#3f4a5a', '#5f7088'); }
function drawTrough(oy, st) {
  oy = oy || 0; st = st || coop.trough;
  BOX(13.3, 2.6 + oy, 14.1, 4.2 + oy, 0, 0.42, '#6b4a2a', '#8a6238', '#a37646');
  Q(13.4, 2.7 + oy, 0.42, 14.0, 2.7 + oy, 0.42, 14.0, 4.1 + oy, 0.42, 13.4, 4.1 + oy, 0.42, '#4f3520');
  pile('corn', st.n, 13.7, 2.85 + oy, 0.42, 1, 0, 4, 0.37, 0.2);
}
function drawTray() {
  BOX(13.3, 5.2, 14.1, 6.8, 0, 0.42, '#d9b65c', '#a9823f', '#c79b4c');
  Q(13.4, 5.3, 0.42, 14.0, 5.3, 0.42, 14.0, 6.7, 0.42, 13.4, 6.7, 0.42, '#f3dc8c');
  pile('egg', coop.tray.n, 13.7, 5.45, 0.42, 1, 0, 4, 0.37, 0.27);
}
function drawTank() {
  BOX(13.3, 5.2 + DY, 14.1, 6.8 + DY, 0, 0.42, '#dfe8ef', '#8fa3b3', '#b4c4d1');
  Q(13.4, 5.3 + DY, 0.42, 14.0, 5.3 + DY, 0.42, 14.0, 6.7 + DY, 0.42, 13.4, 6.7 + DY, 0.42, '#f6fafc');
  pile('milk', pasture.tank.n, 13.7, 5.45 + DY, 0.42, 1, 0, 4, 0.37, 0.3);
}
// one building shape for the bakery, the dairy and the pastry shop; oy shifts it down the farm
function drawWorkshop(oy, lit, wall, side, roofA, roofB, ridge) {
  const x0 = 7.5, x1 = 12.8, y0 = 21 + oy, y1 = 26 + oy, zw = 1.9, xr = 10.15, zr = 3.0, ov = 0.35, ze = zw - 0.12;
  Q(xr, y0 - ov, zr, x0 - ov, y0 - ov, ze, x0 - ov, y1 + ov, ze, xr, y1 + ov, zr, roofA);
  Q(x0, y1, 0, x1, y1, 0, x1, y1, zw, x0, y1, zw, wall);
  T3(x0, y1, zw, x1, y1, zw, xr, y1, zr - 0.12, wall);
  Q(8.6, y1, 0.8, 9.7, y1, 0.8, 9.7, y1, 1.5, 8.6, y1, 1.5, '#8a5a34'); Q(8.7, y1, 0.87, 9.6, y1, 0.87, 9.6, y1, 1.43, 8.7, y1, 1.43, '#a6dcf2');
  Q(10.7, y1, 0.8, 11.8, y1, 0.8, 11.8, y1, 1.5, 10.7, y1, 1.5, '#8a5a34'); Q(10.8, y1, 0.87, 11.7, y1, 0.87, 11.7, y1, 1.43, 10.8, y1, 1.43, '#a6dcf2');
  Q(x1, y0, 0, x1, y1, 0, x1, y1, zw, x1, y0, zw, side);
  Q(x1, y0 + 2.0, 0, x1, y0 + 3.0, 0, x1, y0 + 3.0, 1.35, x1, y0 + 2.0, 1.35, '#8a5a34');
  Q(x1, y0 + 2.12, 0, x1, y0 + 2.88, 0, x1, y0 + 2.88, 1.25, x1, y0 + 2.12, 1.25, lit ? '#ffb347' : '#6b4526');
  Q(x1, y0 + 0.5, 0.8, x1, y0 + 1.5, 0.8, x1, y0 + 1.5, 1.45, x1, y0 + 0.5, 1.45, '#8a5a34'); Q(x1, y0 + 0.6, 0.87, x1, y0 + 1.4, 0.87, x1, y0 + 1.4, 1.38, x1, y0 + 0.6, 1.38, '#a6dcf2');
  Q(x1, y0 + 3.5, 0.8, x1, y0 + 4.5, 0.8, x1, y0 + 4.5, 1.45, x1, y0 + 3.5, 1.45, '#8a5a34'); Q(x1, y0 + 3.6, 0.87, x1, y0 + 4.4, 0.87, x1, y0 + 4.4, 1.38, x1, y0 + 3.6, 1.38, '#a6dcf2');
  Q(xr, y0 - ov, zr, x1 + ov, y0 - ov, ze, x1 + ov, y1 + ov, ze, xr, y1 + ov, zr, roofB);
  ctx.strokeStyle = ridge; ctx.lineWidth = 2; LN(xr, y0 - ov, zr, xr, y1 + ov, zr);
  BOX(9.2, y0 + 1.2, 9.9, y0 + 1.9, 2.7, 3.75, '#cfc7ba', '#a59c8e', '#bdb4a6');
}
function drawBakery() { drawWorkshop(0, bakery.baking, '#f6e7c6', '#e5cfa5', '#a3432f', '#d4603f', '#e98a66'); }
function drawDairy() { drawWorkshop(26, dairy.busy, '#eef4f8', '#d5e0e8', '#2f6f9f', '#4a93c8', '#8cc3ea'); }
function drawPastry() { drawWorkshop(33, pastry.busy, '#ffeaf3', '#f3cfe0', '#a8457a', '#d46aa0', '#f0a6cc'); }
function drawCrate(oy, items) {
  oy = oy || 0; items = items || [['corn', bakery.corn], ['egg', bakery.egg]];
  BOX(13.3, 21.4 + oy, 14.1, 23.0 + oy, 0, 0.45, '#8f6a3c', '#a97a43', '#c08f52');
  Q(13.4, 21.5 + oy, 0.45, 14.0, 21.5 + oy, 0.45, 14.0, 22.9 + oy, 0.45, 13.4, 22.9 + oy, 0.45, '#6b4a2a');
  const n = items.length, rows = n > 2 ? 1 : 2;
  for (let k = 0; k < n; k++) pile(items[k][0], items[k][1].n, 13.55, 21.62 + oy + k * (n > 2 ? 0.45 : n > 1 ? 0.83 : 0.4), 0.45, 2, 0.32, rows, 0.3, IH[items[k][0]]);
}
function drawShelf(oy, type, st, top, left, right) {
  oy = oy || 0; type = type || 'bread'; st = st || bakery.out;
  BOX(13.3, 24.0 + oy, 14.1, 25.6 + oy, 0, 0.55, top || '#f3d9a8', left || '#23857f', right || '#2fb0a8');
  pile(type, st.n, 13.7, 24.3 + oy, 0.55, 1, 0, 3, 0.5, IH[type]);
}
function drawStatue() {
  BOX(STAT.x - 0.6, STAT.y - 0.6, STAT.x + 0.6, STAT.y + 0.6, 0, 0.55, '#e9e4da', '#b9b2a4', '#cfc8ba');
  const px = PX(STAT.x, STAT.y), py = PY(STAT.x, STAT.y, 0.55), g = ctx;
  g.fillStyle = 'rgba(0,0,0,.18)'; E(g, px, py, 15, 6);
  const b = Math.sin(time * 2) * 1.5;
  const gr = g.createLinearGradient(px - 16, py - 44, px + 16, py - 4);
  gr.addColorStop(0, '#fff3a8'); gr.addColorStop(0.45, '#ffd23f'); gr.addColorStop(1, '#c98a00');
  g.fillStyle = gr; E(g, px, py - 23 + b, 16, 21);
  g.fillStyle = 'rgba(255,255,255,.7)'; E(g, px - 6, py - 31 + b, 3.4, 6.5, -0.4);
}
function drawCow(c) {
  const g = ctx, px = PX(c.x, c.y), py = PY(c.x, c.y), hop = c.lay > 0 ? Math.sin((0.5 - c.lay) / 0.5 * Math.PI) * 3 : 0;
  const spot = c.v === 1 ? '#8a5a3a' : '#3b2f2a';
  g.fillStyle = 'rgba(0,0,0,.16)'; E(g, px, py, 15, 6);
  g.save(); g.translate(px, py - hop); g.scale(c.fx < 0 ? -1 : 1, 1);
  const wk = Math.sin(c.walkT) * c.mv * 2;
  g.strokeStyle = '#d9cfbb'; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-13, -19); g.quadraticCurveTo(-17.5, -15, -16, -8); g.stroke();
  g.fillStyle = spot; E(g, -16, -7.4, 1.5, 2);
  g.fillStyle = '#e9e2d2'; RF(g, -10 + wk, -9.5, 3.6, 9.5, 1.3); RF(g, -4.6 - wk, -9.5, 3.6, 9.5, 1.3); RF(g, 3.6 + wk, -9.5, 3.6, 9.5, 1.3); RF(g, 8 - wk, -9.5, 3.6, 9.5, 1.3);
  g.fillStyle = '#4a3a30'; g.fillRect(-10 + wk, -2, 3.6, 2); g.fillRect(-4.6 - wk, -2, 3.6, 2); g.fillRect(3.6 + wk, -2, 3.6, 2); g.fillRect(8 - wk, -2, 3.6, 2);
  g.fillStyle = '#f3b6b0'; E(g, 2.6, -8.6, 3.6, 2.6);
  g.fillStyle = '#fffaf0'; E(g, 0, -16.5, 14, 9);
  g.fillStyle = spot; E(g, -5.5, -19, 5.2, 4.2, 0.3); E(g, 5, -13.6, 4.2, 3, -0.2); if (c.v === 2) E(g, 7, -21, 3, 2.4);
  const pk = c.peckA, hx = 14.5 + pk * 2.5, hy = -23 + pk * 14;
  g.fillStyle = '#fffaf0'; E(g, (9.5 + hx) / 2, (-18 + hy) / 2, 5, 7, 0.6 + pk * 0.5);
  g.fillStyle = '#e8dcc0'; TRI(g, hx - 2.6, hy - 4, hx - 4.2, hy - 8.6, hx - 0.4, hy - 4.6);
  g.fillStyle = spot; E(g, hx - 4.4, hy - 2.6, 2.8, 1.7, -0.5);
  g.fillStyle = '#fffaf0'; E(g, hx, hy, 5.8, 5.3);
  g.fillStyle = '#f3b6b0'; E(g, hx + 3.6, hy + 1.8, 3.3, 2.9);
  g.fillStyle = '#8a4a44'; E(g, hx + 4.6, hy + 1.4, 0.7, 0.9);
  g.fillStyle = '#222'; E(g, hx + 0.6, hy - 1.3, 0.95, 1.05);
  g.restore();
}
// ---------- drawing: static scenery ----------
function addStatic(d, x, y, draw, on) { statics.push({ d, px: PX(x, y), py: PY(x, y), draw, on }); }
function fenceSeg(xa, ya, xb, yb, kind, on, endPost) {
  const d = (xa + xb + ya + yb) / 2 + 0.01;
  addStatic(d, (xa + xb) / 2, (ya + yb) / 2, () => {
    ctx.lineCap = 'round';
    if (kind === 'wood') {
      ctx.strokeStyle = '#c08a4e'; ctx.lineWidth = 3; LN(xa, ya, 0.33, xb, yb, 0.33); LN(xa, ya, 0.68, xb, yb, 0.68);
      ctx.strokeStyle = '#9a6634'; ctx.lineWidth = 4.2; LN(xa, ya, 0, xa, ya, 0.88); if (endPost) LN(xb, yb, 0, xb, yb, 0.88);
    } else {
      ctx.strokeStyle = '#e3e9ee'; ctx.lineWidth = 2.6; LN(xa, ya, 0.26, xb, yb, 0.26); LN(xa, ya, 0.6, xb, yb, 0.6);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.6;
      for (let t = 0; t < 1; t += 0.25) { const x = xa + (xb - xa) * t, y = ya + (yb - ya) * t; LN(x, y, 0, x, y, 0.82); }
    }
  }, on);
}
function buildWorld() {
  addField(FA, true);
  // farm perimeter
  for (let x = 0; x < 22; x++) { fenceSeg(x, 0, x + 1, 0, 'wood'); fenceSeg(x, SOUTH, x + 1, SOUTH, 'wood', null, x === 21); }
  for (let y = 0; y < 61; y++) fenceSeg(0, y, 0, y + 1, 'wood');
  fenceSeg(0, 61, 0, SOUTH, 'wood');
  for (let y = 0; y < 61; y++) fenceSeg(22, y, 22, y + 1, 'picket', () => !standList.some(st => U.has(st.id) && y + 1 > st.c - 1.6 && y < st.c + 1.6));
  // chicken pen
  const hasCoop = () => U.has('coop');
  for (let x = 7; x < 13; x++) { fenceSeg(x, 2, x + 1, 2, 'wood', hasCoop, x === 12); fenceSeg(x, 7.5, x + 1, 7.5, 'wood', hasCoop, x === 12); }
  for (let i = 0; i < 6; i++) { const ya = 2 + i * 5.5 / 6, yb = ya + 5.5 / 6; fenceSeg(7, ya, 7, yb, 'wood', hasCoop); fenceSeg(13, ya, 13, yb, 'wood', hasCoop); }
  addStatic(8.5 + 4.2, 8.5, 3.3, () => withPop(coop.born, 8.5, 3.3, drawHenHouse), hasCoop);
  addStatic(13.7 + 3.4, 13.7, 3.4, () => withPop(coop.born, 13.7, 3.4, drawTrough), hasCoop);
  addStatic(13.7 + 6.0, 13.7, 6.0, () => withPop(coop.born, 13.7, 6.0, drawTray), hasCoop);
  // bakery
  const hasBak = () => U.has('bakery');
  addStatic(10.15 + 23.5, 10.15, 23.5, () => withPop(bakery.born, 10.15, 23.5, drawBakery), hasBak);
  addStatic(13.7 + 22.2, 13.7, 22.2, () => withPop(bakery.born, 13.7, 22.2, drawCrate), hasBak);
  addStatic(13.7 + 24.8, 13.7, 24.8, () => withPop(bakery.born, 13.7, 24.8, drawShelf), hasBak);
  // cow pasture: the coop layout moved DY down the farm
  const hasCows = () => U.has('cows');
  for (let x = 7; x < 13; x++) { fenceSeg(x, 2 + DY, x + 1, 2 + DY, 'wood', hasCows, x === 12); fenceSeg(x, 7.5 + DY, x + 1, 7.5 + DY, 'wood', hasCows, x === 12); }
  for (let i = 0; i < 6; i++) { const ya = 2 + DY + i * 5.5 / 6, yb = ya + 5.5 / 6; fenceSeg(7, ya, 7, yb, 'wood', hasCows); fenceSeg(13, ya, 13, yb, 'wood', hasCows); }
  addStatic(8.5 + 4.2 + DY, 8.5, 3.3 + DY, () => withPop(pasture.born, 8.5, 3.3 + DY, drawCowShed), hasCows);
  addStatic(13.7 + 3.4 + DY, 13.7, 3.4 + DY, () => withPop(pasture.born, 13.7, 3.4 + DY, () => drawTrough(DY, pasture.trough)), hasCows);
  addStatic(13.7 + 6.0 + DY, 13.7, 6.0 + DY, () => withPop(pasture.born, 13.7, 6.0 + DY, drawTank), hasCows);
  // dairy and pastry shop
  const hasDairy = () => U.has('dairy'), hasPastry = () => U.has('pastry');
  addStatic(10.15 + 49.5, 10.15, 49.5, () => withPop(dairy.born, 10.15, 49.5, drawDairy), hasDairy);
  addStatic(13.7 + 48.2, 13.7, 48.2, () => withPop(dairy.born, 13.7, 48.2, () => drawCrate(26, [['milk', dairy.ins.milk]])), hasDairy);
  addStatic(13.7 + 50.8, 13.7, 50.8, () => withPop(dairy.born, 13.7, 50.8, () => drawShelf(26, 'cheese', dairy.out, '#fff0c2', '#cf8418', '#f0a030')), hasDairy);
  addStatic(10.15 + 56.5, 10.15, 56.5, () => withPop(pastry.born, 10.15, 56.5, drawPastry), hasPastry);
  addStatic(13.7 + 55.2, 13.7, 55.2, () => withPop(pastry.born, 13.7, 55.2, () => drawCrate(33, [['bread', pastry.ins.bread], ['egg', pastry.ins.egg], ['milk', pastry.ins.milk]])), hasPastry);
  addStatic(13.7 + 57.8, 13.7, 57.8, () => withPop(pastry.born, 13.7, 57.8, () => drawShelf(33, 'cake', pastry.out, '#ffe3ef', '#c44c88', '#e86aa6')), hasPastry);
  // stands and their cash piles
  for (const st of standList) {
    addStatic(21.7 + st.c, 21.7, st.c, () => withPop(st.born, 21.7, st.c, () => drawStand(st)), () => U.has(st.id));
    addStatic(st.cashX + st.cashY + 0.4, st.cashX, st.cashY, () => drawCash(st), () => U.has(st.id) && st.cash.length > 0);
  }
  addStatic(STAT.x + STAT.y, STAT.x, STAT.y, () => withPop(statueBorn, STAT.x, STAT.y, drawStatue), () => U.has('statue'));
  // trees, bushes, grass tufts (fixed seed so the scenery is the same every time)
  const R = seeded(20261213), placed = [];
  const tryPlace = (x, y, sprite, minD) => {
    for (const p of placed) if (dist(p[0], p[1], x, y) < minD) return;
    placed.push([x, y]); const s = SPR[sprite]; addStatic(x + y, x, y, () => spr(s, PX(x, y), PY(x, y)));
  };
  for (let i = 0; i < 270; i++) {
    const r = R(), big = R() < 0.6;
    if (r < 0.36) tryPlace(-1.8 - R() * 6, -7 + R() * 76, big ? 'tree' : 'bush', 2.1);
    else if (r < 0.55) { const x = -7 + R() * 28; tryPlace(x, -1.8 - R() * 6, big ? 'tree' : 'bush', 2.1); }
    else if (r < 0.68) { const y = SOUTH + 1.2 + R() * 7; tryPlace(-7 + R() * 28, y, y > SOUTH + 5 && big ? 'tree' : 'bush', 2.0); }
    else tryPlace(31.4 + R() * 6, -8 + R() * 78, big ? 'tree' : 'bush', 2.2);
  }
  for (let i = 0; i < 560; i++) {
    const x = -8 + R() * 30, y = -8 + R() * 78;
    if (x > 6.2 && x < 13.8 && y > 38.2 && y < 45.8) continue;
    if (x > 6.8 && x < 14.3 && y > 1.8 + DY && y < 7.8 + DY) continue;
    if (x > 7.2 && x < 14.3 && y > 46.7 && y < 59.3) continue;
    if (x > 6.2 && x < 13.8 && y > 9.2 && y < 18.8) continue;
    if (x > 0.2 && x < 5.8 && y > 9.2 && y < 18.8) continue;
    if (x > 16.4 && x < 18.4 && y > 0 && y < 60.5) continue;
    if (x > 6.8 && x < 14.3 && y > 1.8 && y < 7.8) continue;
    if (x > 7.2 && x < 14.3 && y > 20.7 && y < 26.3) continue;
    if (x > 21.7) continue;
    const k = R(); tufts.push({ px: PX(x, y), py: PY(x, y), s: k < 0.72 ? SPR.tuft : SPR['fl' + Math.floor(R() * 3)] });
  }
}

// ---------- drawing: ground ----------
function fieldDecal(f) {
  const g = ctx; g.fillStyle = '#a8703c'; RF(g, f.x0 - 0.6, f.y0 - 0.6, f.x1 - f.x0 + 1.2, f.y1 - f.y0 + 1.2, 0.5);
  g.fillStyle = 'rgba(70,35,10,.13)'; for (let x = f.x0; x <= f.x1; x++) g.fillRect(x - 0.28, f.y0 - 0.4, 0.56, f.y1 - f.y0 + 0.8);
}
function zoneDecal(x, y, on, dir, pickup) {
  const g = ctx, h = 0.9;
  g.fillStyle = on ? 'rgba(43,200,255,.42)' : 'rgba(255,255,255,.16)'; RF(g, x - h, y - h, 2 * h, 2 * h, 0.32);
  g.strokeStyle = on ? '#c6f2ff' : '#ffffff'; g.lineWidth = 0.09; g.setLineDash([0.36, 0.26]); g.lineDashOffset = -time * 0.6;
  RR(g, x - h, y - h, 2 * h, 2 * h, 0.32); g.stroke(); g.setLineDash([]);
  if (dir) {
    const s = (pickup ? -1 : 1), o = ((time * 0.9) % 1) * 0.3 - 0.15;
    g.save(); g.translate(x + dir[0] * o * s, y + dir[1] * o * s); g.rotate(Math.atan2(dir[1], dir[0]));
    g.fillStyle = on ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.55)';
    g.beginPath(); g.moveTo(-0.36, -0.16); g.lineTo(0.02, -0.16); g.lineTo(0.02, -0.38); g.lineTo(0.44, 0); g.lineTo(0.02, 0.38); g.lineTo(0.02, 0.16); g.lineTo(-0.36, 0.16); g.closePath(); g.fill();
    g.restore();
  }
}
function padDecal(p) {
  const g = ctx, h = 1.0;
  g.fillStyle = p.on ? 'rgba(43,200,255,.4)' : 'rgba(20,70,25,.26)'; RF(g, p.x - h, p.y - h, 2 * h, 2 * h, 0.35);
  const f = p.paid / p.cost;
  if (f > 0) { g.save(); RR(g, p.x - h, p.y - h, 2 * h, 2 * h, 0.35); g.clip(); g.fillStyle = 'rgba(43,200,255,.6)'; g.fillRect(p.x - h, p.y - h, 2 * h * f, 2 * h); g.restore(); }
  if (p.cost >= 800) { g.fillStyle = f >= 0.5 ? '#ffffff' : 'rgba(255,255,255,.75)'; g.fillRect(p.x - 0.035, p.y - h + 0.08, 0.07, 0.34); g.fillRect(p.x - 0.035, p.y + h - 0.42, 0.07, 0.34); }
  g.strokeStyle = p.on ? '#c6f2ff' : '#ffffff'; g.lineWidth = 0.1; g.setLineDash([0.4, 0.28]); g.lineDashOffset = -time * 0.6;
  RR(g, p.x - h, p.y - h, 2 * h, 2 * h, 0.35); g.stroke(); g.setLineDash([]);
  g.save(); g.translate(p.x, p.y + 0.48); g.scale(0.027, 0.027);
  const txt = String(p.cost - p.paid); g.font = '800 22px ' + FONT; g.textAlign = 'left'; g.textBaseline = 'middle';
  const tw = g.measureText(txt).width, bw = 17, gap = 4, x0 = -(bw + gap + tw) / 2;
  g.fillStyle = '#2f8f3d'; RF(g, x0, -6.5, bw, 13, 2.5); g.fillStyle = '#7fdc6c'; RF(g, x0 + 1.5, -5, bw - 3, 10, 1.5); g.fillStyle = '#effce8'; E(g, x0 + bw / 2, 0, 2.6, 2.6);
  g.lineWidth = 4.5; g.strokeStyle = 'rgba(10,50,20,.6)'; g.lineJoin = 'round'; g.strokeText(txt, x0 + bw + gap, 1); g.fillStyle = '#fff'; g.fillText(txt, x0 + bw + gap, 1);
  g.restore();
}
function drawGround() {
  const g = ctx; g.save(); g.transform(HW, HH, -HW, HH, 0, 0);
  // lawn of the farm
  g.fillStyle = '#90d25a'; RF(g, -0.25, -0.25, 22.5, SOUTH + 0.5, 0.4);
  g.fillStyle = 'rgba(255,255,255,.05)';
  for (let x = 0; x < 22; x += 2) for (let y = 0; y < 60; y += 2) if (((x + y) >> 1) & 1) g.fillRect(x, y, 2, 2);
  // paths
  g.fillStyle = '#e8d2a0'; RF(g, 16.6, 0.8, 1.6, 59.9, 0.7); RF(g, 13.5, 13.3, 3.6, 1.4, 0.5);
  for (const st of standList) if (U.has(st.id)) RF(g, 17.7, st.c - 0.7, 3.7, 1.4, 0.5);
  if (U.has('coop')) { RF(g, 14.2, 2.7, 2.9, 1.4, 0.5); RF(g, 14.2, 5.3, 2.9, 1.4, 0.5); }
  if (U.has('bakery')) { RF(g, 14.2, 21.5, 2.9, 1.4, 0.5); RF(g, 14.2, 24.1, 2.9, 1.4, 0.5); }
  if (U.has('cows')) { RF(g, 14.2, 2.7 + DY, 2.9, 1.4, 0.5); RF(g, 14.2, 5.3 + DY, 2.9, 1.4, 0.5); }
  for (const b of procs) if (U.has(b.id)) { RF(g, 14.2, b.y0 + 0.5, 2.9, 1.4, 0.5); RF(g, 14.2, b.y0 + 3.1, 2.9, 1.4, 0.5); }
  if (U.has('fieldC')) { RF(g, 13.5, 41.3, 3.6, 1.4, 0.5); }
  fieldDecal(FA); if (U.has('fieldB')) fieldDecal(FB); if (U.has('fieldC')) fieldDecal(FC);
  if (U.has('cows')) { g.fillStyle = '#a9dc6c'; RF(g, 7, 2 + DY, 6, 5.5, 0.3); g.fillStyle = 'rgba(60,120,30,.14)'; for (let i = 0; i < 5; i++) g.fillRect(7.3 + i * 1.2, 2.3 + DY, 0.5, 4.9); }
  for (const b of procs) if (U.has(b.id)) { g.fillStyle = '#d9cdb6'; RF(g, 7.1, b.y0 - 0.4, 7.3, 5.8, 0.4); }
  if (U.has('season')) { const p = PADBY.season; g.fillStyle = S.spot ? 'rgba(255,213,74,.75)' : 'rgba(255,213,74,.45)'; RF(g, p.x - 0.9, p.y - 0.9, 1.8, 1.8, 0.35); g.strokeStyle = '#fff3b0'; g.lineWidth = 0.09; RR(g, p.x - 0.9, p.y - 0.9, 1.8, 1.8, 0.35); g.stroke(); }
  if (U.has('coop')) { g.fillStyle = '#e6cf86'; RF(g, 7, 2, 6, 5.5, 0.3); g.fillStyle = 'rgba(150,110,30,.16)'; for (let i = 0; i < 5; i++) g.fillRect(7.3 + i * 1.2, 2.3, 0.5, 4.9); }
  if (U.has('bakery')) { g.fillStyle = '#d9cdb6'; RF(g, 7.1, 20.6, 7.3, 5.8, 0.4); }
  // road
  g.fillStyle = '#ddd6c6'; g.fillRect(22.3, -14, 2.4, 94);
  g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 0.05; g.beginPath(); for (let y = -14; y < 80; y += 1.2) { g.moveTo(22.3, y); g.lineTo(24.7, y); } g.stroke();
  g.fillStyle = '#b9b1a0'; g.fillRect(24.7, -14, 0.22, 94);
  g.fillStyle = '#737986'; g.fillRect(24.92, -14, 4.9, 94);
  g.fillStyle = 'rgba(255,255,255,.75)'; for (let y = -14; y < 80; y += 2.6) g.fillRect(27.3, y, 0.13, 1.3);
  g.fillStyle = '#b9b1a0'; g.fillRect(29.82, -14, 0.22, 94);
  // footprints of things that can be built
  for (const p of PADS) if (padVisible(p) && p.ghost) {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.08; g.setLineDash([0.5, 0.4]); RR(g, p.ghost[0], p.ghost[1], p.ghost[2], p.ghost[3], 0.4); g.stroke(); g.setLineDash([]);
  }
  for (const p of PADS) if (!ROOM_PAD_IDS.has(p.id) && padTeased(p)) {
    g.fillStyle = 'rgba(20,70,25,.13)'; RF(g, p.x - 1, p.y - 1, 2, 2, 0.35);
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 0.07; g.setLineDash([0.3, 0.3]); RR(g, p.x - 1, p.y - 1, 2, 2, 0.35); g.stroke();
    if (p.ghost) { RR(g, p.ghost[0], p.ghost[1], p.ghost[2], p.ghost[3], 0.4); g.stroke(); }
    g.setLineDash([]);
  }
  for (const z of zones) if (z.on()) zoneDecal(z.x, z.y, z.in, z.dir, z.kind === 'pick');
  for (const st of standList) if (U.has(st.id)) {
    g.fillStyle = st.cashIn ? 'rgba(43,200,255,.42)' : 'rgba(25,90,40,.3)'; RF(g, st.cashX - 0.85, st.cashY - 0.85, 1.7, 1.7, 0.3);
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 0.07; g.setLineDash([0.3, 0.24]); RR(g, st.cashX - 0.85, st.cashY - 0.85, 1.7, 1.7, 0.3); g.stroke(); g.setLineDash([]);
  }
  for (const p of PADS) if (!ROOM_PAD_IDS.has(p.id) && padVisible(p)) padDecal(p);
  g.restore();
}

// ---------- drawing: overlays in the world ----------
function drawBubbles() {
  const g = ctx; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const c of customers) {
    if (c.state !== 'wait') continue;
    const px = PX(c.x, c.y), py = PY(c.x, c.y, 2.05);
    g.fillStyle = 'rgba(0,0,0,.18)'; RF(g, px - 20, py - 11, 40, 24, 9);
    g.fillStyle = '#fff'; RF(g, px - 20, py - 13, 40, 24, 9); TRI(g, px - 5, py + 10, px + 5, py + 10, px, py + 16);
    spr(SPR['i_' + c.st.type], px - 8, py - 1, 0.62);
    g.fillStyle = '#3a2a1e'; g.font = '800 14px ' + FONT; g.fillText(String(c.want - c.got), px + 9, py);
  }
  for (const p of PADS) {
    if (ROOM_PAD_IDS.has(p.id) || !padVisible(p)) continue;
    const px = PX(p.x, p.y), py = PY(p.x, p.y, 2.25) + Math.sin(time * 2.4 + p.x) * 2.5;
    if (px < vx0 - 40 || px > vx1 + 40 || py < vy0 - 40 || py > vy1 + 40) continue;
    const afford = S.money >= p.cost - p.paid;
    g.fillStyle = 'rgba(0,0,0,.18)'; E(g, px, py + 2.5, 19, 19);
    g.fillStyle = afford ? '#2bc8ff' : '#ffffff'; E(g, px, py, 19, 19);
    g.fillStyle = '#fffdf6'; E(g, px, py, 16, 16);
    spr(SPR[p.icon], px, py, 0.92);
    g.font = '800 12px ' + FONT; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,50,25,.75)'; g.strokeText(p.title, px, py - 28); g.fillStyle = '#fff'; g.fillText(p.title, px, py - 28);
  }
  for (const p of PADS) {
    if (ROOM_PAD_IDS.has(p.id) || !padTeased(p)) continue;
    const px = PX(p.x, p.y), py = PY(p.x, p.y, 2.0);
    if (px < vx0 - 40 || px > vx1 + 40 || py < vy0 - 40 || py > vy1 + 40) continue;
    g.globalAlpha = 0.6; g.fillStyle = '#c9d2c9'; E(g, px, py, 16, 16); g.fillStyle = '#eef1ea'; E(g, px, py, 13.5, 13.5);
    g.globalAlpha = 0.4; spr(SPR[p.icon], px, py, 0.74);
    g.globalAlpha = 0.95; g.fillStyle = '#566a59'; RF(g, px + 5, py + 4, 11, 9, 2.2);
    g.strokeStyle = '#566a59'; g.lineWidth = 2.2; g.beginPath(); g.arc(px + 10.5, py + 4.5, 3.3, Math.PI, 0); g.stroke();
    g.fillStyle = '#eef1ea'; E(g, px + 10.5, py + 8.5, 1.4, 1.4); g.globalAlpha = 1;
    if (p === lockedOn) { drawNeeds(p, px, py - 24); continue; }
    const left = gateParts(p), n = left.farm + left.shop;
    if (n) { const t = n + ' left' + (left.shop ? ' · ' + left.shop + ' in the shop' : ''); g.font = '800 12px ' + FONT; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,50,25,.75)'; g.strokeText(t, px, py - 25); g.fillStyle = '#fff'; g.fillText(t, px, py - 25); }
  }
}
// the list of what a locked pad waits for, in a speech bubble above it
function drawNeeds(p, px, by) {
  const g = ctx, lines = unlockNeeds(p), max = 8, head = 'To unlock, buy:';
  const shown = lines.length > max ? lines.slice(0, max - 1).concat('+' + (lines.length - max + 1) + ' more') : lines;
  g.font = '800 12px ' + FONT; let w = g.measureText(head).width;
  g.font = '700 12px ' + FONT; for (const l of shown) w = Math.max(w, g.measureText(l).width);
  const lh = 15, bw = w + 22, h = 12 + lh * (shown.length + 1), x = px - bw / 2, y = by - h - 7;
  g.fillStyle = 'rgba(0,0,0,.18)'; RF(g, x, y + 3, bw, h, 10);
  g.fillStyle = '#fffaf0'; RF(g, x, y, bw, h, 10); TRI(g, px - 7, y + h - 1, px + 7, y + h - 1, px, y + h + 7);
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#8a6139'; g.font = '800 12px ' + FONT; g.fillText(head, x + 11, y + 6 + lh / 2);
  g.font = '700 12px ' + FONT;
  shown.forEach((l, i) => { g.fillStyle = l.endsWith('(shop)') ? '#1f78a8' : '#3a2a1e'; g.fillText(l, x + 11, y + 6 + lh * (i + 1.5)); });
  g.textAlign = 'center';
}
// how full every spot the farmer loads goods into is: troughs, crates and stands
const COUNTERS = [];
function counterSpots() {
  for (const z of zones) {
    if (z.kind !== 'drop') continue;
    const st = standList.find(s => Object.values(z.acc)[0] === s.store);
    COUNTERS.push({ z, x: st ? 21.7 : z.anchor[0], y: st ? st.c - 1.8 : z.anchor[1], h: st ? 1.32 : z.anchor[2] + 1.05, items: Object.entries(z.acc) });
  }
}
function drawCounters() {
  const g = ctx; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '800 11px ' + FONT;
  for (const k of COUNTERS) {
    if (!k.z.on()) continue;
    const px = PX(k.x, k.y), py = PY(k.x, k.y, k.h);
    if (px < vx0 - 60 || px > vx1 + 60 || py < vy0 - 20 || py > vy1 + 20) continue;
    const parts = k.items.map(([t, s]) => { const n = Math.min(s.cap, s.n + s.pend), txt = n + '/' + s.cap; return { t, txt, full: n >= s.cap, w: 15 + g.measureText(txt).width }; });
    const bw = parts.reduce((a, q) => a + q.w, 0) + 6 * parts.length + 4, h = 17;
    let x = px - bw / 2;
    g.fillStyle = parts.every(q => q.full) ? 'rgba(200,110,10,.9)' : 'rgba(18,44,22,.72)'; RF(g, x, py - h / 2, bw, h, 8.5);
    x += 5;
    for (const q of parts) {
      spr(SPR['i_' + q.t], x + 6, py, 0.42);
      g.fillStyle = q.full ? '#ffd27a' : '#fff'; g.fillText(q.txt, x + 14, py + 0.5);
      x += q.w + 6;
    }
  }
  g.textAlign = 'center';
}
// a boost waiting on the lane: a bobbing bubble with a ring that runs down until it disappears
function drawBoostPick() {
  const k = boost.pick; if (!k) return;
  const g = ctx, s = pop(k.born), px = PX(k.x, k.y), py = PY(k.x, k.y, 1.05) + Math.sin(time * 3) * 3;
  g.globalAlpha = k.t < 6 && Math.sin(time * 14) < 0 ? 0.45 : 1;
  g.fillStyle = 'rgba(0,0,0,.18)'; E(g, px, PY(k.x, k.y), 16 * s, 7 * s);
  g.fillStyle = k.b.col; g.globalAlpha *= 0.3; E(g, px, py, 27 * s, 27 * s); g.globalAlpha /= 0.3;
  E(g, px, py, 20 * s, 20 * s); g.fillStyle = '#fffdf6'; E(g, px, py, 16.5 * s, 16.5 * s);
  spr(SPR[k.b.icon], px, py, 0.9 * s);
  g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 23.5 * s, -Math.PI / 2, -Math.PI / 2 + 6.2832 * Math.max(0, k.t) / 40); g.stroke();
  g.globalAlpha = 1;
}
function drawFx() {
  const g = ctx;
  for (const f of flyers) {
    const t = f.t, e = t * t * (3 - 2 * t), tg = f.tgt();
    const x = f.x0 + (tg[0] - f.x0) * e, y = f.y0 + (tg[1] - f.y0) * e, z = f.z0 + (tg[2] - f.z0) * e + Math.sin(Math.PI * t) * f.arc;
    spr(SPR[f.type], PX(x, y), PY(x, y, z));
  }
  for (const p of parts) {
    const px = PX(p.x, p.y), py = PY(p.x, p.y, p.z), a = Math.min(1, p.life / p.max * 2);
    if (p.kind === 2) { const k = 1 - p.life / p.max; g.globalAlpha = a * 0.45; g.fillStyle = p.col; E(g, px, py, p.size * (1 + k * 1.8), p.size * (1 + k * 1.8)); }
    else if (p.kind === 1) { g.globalAlpha = a; g.fillStyle = p.col; E(g, px, py, p.size * 0.5, p.size * 0.5); }
    else { g.globalAlpha = a; g.fillStyle = p.col; g.save(); g.translate(px, py); g.rotate(p.rot); g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); g.restore(); }
  }
  g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const t of texts) {
    const px = PX(t.x, t.y), py = PY(t.x, t.y, t.z);
    g.globalAlpha = Math.min(1, t.life * 2.5); g.font = '800 ' + t.size + 'px ' + FONT;
    g.lineWidth = 4; g.strokeStyle = 'rgba(20,45,25,.8)'; g.strokeText(t.txt, px, py); g.fillStyle = t.col; g.fillText(t.txt, px, py);
  }
  g.globalAlpha = 1;
}

// ---------- frame ----------
const list = [];
function render() {
  const g = ctx;
  g.setTransform(DPR, 0, 0, DPR, 0, 0); g.fillStyle = '#7cc04a'; g.fillRect(0, 0, W, H);
  const cx = PX(cam.x, cam.y), cy = PY(cam.x, cam.y), oy = camOy < 0 ? H * 0.56 : camOy;
  g.setTransform(DPR * zoom, 0, 0, DPR * zoom, DPR * (W / 2 - cx * zoom), DPR * (oy - cy * zoom));
  vx0 = cx - W / 2 / zoom; vx1 = cx + W / 2 / zoom; vy0 = cy - oy / zoom; vy1 = cy + (H - oy) / zoom;
  g.lineCap = 'round'; g.lineJoin = 'round';
  drawGround();
  for (const t of tufts) if (t.px > vx0 - 10 && t.px < vx1 + 10 && t.py > vy0 - 5 && t.py < vy1 + 12) spr(t.s, t.px, t.py);
  list.length = 0;
  const L = vx0 - 170, R = vx1 + 170, T = vy0 - 40, B = vy1 + 190;
  for (const p of plants) if (p.px > vx0 - 30 && p.px < vx1 + 30 && p.py > vy0 - 5 && p.py < vy1 + 80) list.push(p);
  for (const s of statics) { if (s.on && !s.on()) continue; if (s.px > L && s.px < R && s.py > T && s.py < B) list.push(s); }
  list.push(pl);
  for (const h of helpers) list.push(h);
  for (const c of customers) { const px = PX(c.x, c.y), py = PY(c.x, c.y); if (px > vx0 - 30 && px < vx1 + 30 && py > vy0 - 10 && py < vy1 + 70) list.push(c); }
  if (U.has('coop')) for (const c of coop.chickens) list.push(c);
  if (U.has('cows')) for (const c of pasture.cows) list.push(c);
  list.sort((a, b) => a.d - b.d);
  for (let i = 0; i < list.length; i++) list[i].draw();
  drawFx(); drawCounters(); drawBoostPick(); drawBubbles();
  // joystick, in screen space
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (joy.active) {
    g.fillStyle = 'rgba(255,255,255,.2)'; E(g, joy.ox, joy.oy, JR + 6, JR + 6);
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(joy.ox, joy.oy, JR + 6, 0, 6.2832); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.88)'; E(g, joy.ox + joy.dx * JR, joy.oy + joy.dy * JR, 23, 23);
  }
}

let last = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
  update(dt); render(); requestAnimationFrame(frame);
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2); W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  zoom = clamp(Math.min(W, H * 0.62) / 350, 0.85, 1.6);
}

// ---------- boot ----------
buildSprites(); buildWorld(); counterSpots(); importSaveFromLink(); load(); resize(); initUpgradeMenu();
addEventListener('resize', resize); addEventListener('orientationchange', resize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); last = performance.now(); });
addEventListener('pagehide', save);
$('snd').classList.toggle('muted', muted);
$('snd').addEventListener('click', () => { muted = !muted; $('snd').classList.toggle('muted', muted); audioInit(); save(); });
let wiped = false;
function reset() { wiped = true; try { localStorage.removeItem(KEY); } catch (e) { /* nothing saved */ } location.reload(); }
$('rst').addEventListener('click', () => { if (confirm('Start over? All progress will be erased.')) reset(); });
$('cont').addEventListener('click', () => { $('win').hidden = true; });
$('next').addEventListener('click', newSeason);
if (S.feathers > 0) { $('fea').hidden = false; $('feaTxt').textContent = S.feathers + ' · prices +' + S.feathers * 25 + '%'; }
// handle for testing from the console: __farm.sim(2) advances the game by two seconds
window.__farm = { gateLeft, gateParts, S, U, pl, PADS, stands, standList, coop, bakery, pasture, dairy, pastry, plants, helpers, customers, zones, joy, reset, padVisible, padTeased, room, unlock, newSeason,
  boost, seasonCost, xpFor, levelOf, legacyXp, unlockNeeds, get income() { return incomeRate; }, get lockedOn() { return lockedOn; },
  upgradeRoom: { cardState: id => roomCardState(ROOM_CARDS.find(c => c.id === id)), buy: buyRoomCard, show: openUpgradeMenu, hide: closeUpgradeMenu, get open() { return roomMenuOpen; } },
  sim(sec) { for (let i = 0, n = Math.round(sec * 60); i < n; i++) update(1 / 60); render(); },
  tick(n) { for (let i = 0; i < n; i++) update(1 / 60); }, now: () => time };
requestAnimationFrame(frame);
})();
