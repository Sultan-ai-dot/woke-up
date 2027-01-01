// Купол настоящего неба над городом: север сверху, восток слева, как если лечь на спину.
import { STARS, FIGURES, dome, starSize } from './heaven.js';
import { RAD, julian, horizontal, sun, moonView, planet } from './astro.js';
import { skyColor } from './sky.js';
import { KYRGYZ } from './figure.js';

const PLANETS = [
  ['venus', 'Чолпон, Венера', '#fff4d6', 3.6],
  ['jupiter', 'Юпитер', '#ffe9c4', 3],
  ['mars', 'Марс', '#ffb08a', 2.4],
  ['saturn', 'Сатурн', '#f5e2b0', 2.2],
];
const MARKS = [
  [37.95, 89.26, 'Алтын казык'],
  [56.75, 24.12, 'Үркөр'],
]; // Полярная и Плеяды
const SIDES = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'],
  LONG = [
    'на севере',
    'на северо-востоке',
    'на востоке',
    'на юго-востоке',
    'на юге',
    'на юго-западе',
    'на западе',
    'на северо-западе',
  ];
export const side = az => LONG[Math.round(az / 45) % 8];
/** Видна ли Венера в момент ms: { alt, az } или null. */
export function venus(ms, lat, lon) {
  const jd = julian(ms),
    p = planet('venus', jd),
    h = horizontal(p.ra, p.dec, jd, lat, lon),
    s = sun(jd),
    a = horizontal(s.ra, s.dec, jd, lat, lon).alt;
  return h.alt > 7 && a < -3 ? h : null;
}

/** Млечный Путь: точки вдоль галактической плоскости в экваториальных координатах. */
const MILKY = (() => {
  const out = [],
    ngp = [192.8595 * RAD, 27.1283 * RAD],
    l0 = 122.932 * RAD;
  let seed = 3;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 620; i++) {
    const l = rnd() * 360 * RAD,
      c = Math.cos(l),
      b = (rnd() + rnd() + rnd() - 1.5) * (11 + 7 * c) * RAD,
      dec = Math.asin(Math.sin(ngp[1]) * Math.sin(b) + Math.cos(ngp[1]) * Math.cos(b) * Math.cos(l0 - l)),
      ra =
        ngp[0] +
        Math.atan2(
          Math.cos(b) * Math.sin(l0 - l),
          Math.cos(ngp[1]) * Math.sin(b) - Math.sin(ngp[1]) * Math.cos(b) * Math.cos(l0 - l),
        );
    out.push([ra / RAD, dec / RAD, 0.5 + 0.5 * Math.max(0, c), 0.5 + rnd()]);
  }
  return out;
})();

/** Силуэт гор по кругу: ломаная из нескольких масштабов, замкнутая на полный оборот. Возвращает функцию доли круга → 0…1. */
function ridge(seed) {
  let s = seed;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647,
    parts = [
      [9, 0.34],
      [23, 0.3],
      [53, 0.22],
      [131, 0.14],
    ].map(([n, a]) => ({ n, a, v: Array.from({ length: n }, rnd) }));
  return u =>
    parts.reduce((h, { n, a, v }) => {
      const x = u * n,
        i = Math.floor(x),
        f = x - i;
      return h + a * (v[i % n] * (1 - f) + v[(i + 1) % n] * f);
    }, 0);
}
const FAR = ridge(77),
  NEAR = ridge(5);

export class Dome {
  constructor(canvas, onpick) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    new ResizeObserver(() => this.last && this.draw(this.last)).observe(canvas);
    canvas.addEventListener('click', e => {
      const r = canvas.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top;
      let best = null,
        d = 34;
      for (const s of this.spots || []) {
        const q = Math.hypot(s.x - x, s.y - y);
        if (q < d) {
          d = q;
          best = s.id;
        }
      }
      onpick?.(best);
    });
  }
  draw(o) {
    this.last = o;
    const { ms, place, lit = {}, focus = null } = o,
      c = this.canvas,
      g = this.g,
      W = c.clientWidth,
      H = c.clientHeight;
    if (!W) return;
    const k = Math.min(3, devicePixelRatio || 1);
    if (c.width !== Math.round(W * k) || c.height !== Math.round(H * k)) {
      c.width = Math.round(W * k);
      c.height = Math.round(H * k);
    }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, W, H);
    const R = Math.min(W, H) / 2 - 20,
      cx = W / 2,
      cy = H / 2,
      at = (alt, az) => {
        const r = R * Math.tan(((90 - alt) / 2) * RAD),
          a = az * RAD;
        return [cx - r * Math.sin(a), cy - r * Math.cos(a)];
      },
      jd = julian(ms),
      { lat, lon } = place;
    const s = sun(jd),
      sh = horizontal(s.ra, s.dec, jd, lat, lon),
      dark = Math.max(0, Math.min(1, (-2 - sh.alt) / 12)),
      pos = dome(ms, lat, lon);
    g.save();
    g.beginPath();
    g.arc(cx, cy, R, 0, 7);
    g.clip();
    const sky = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    for (const q of [0, 0.45, 0.75, 1]) sky.addColorStop(q, skyColor(Math.max(-20, sh.alt), 1 - q));
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    if (sh.alt > -12) {
      const [x, y] = at(Math.max(0, sh.alt), sh.az),
        glow = g.createRadialGradient(x, y, 0, x, y, R * 0.9),
        v = Math.max(0, 1 - Math.abs(sh.alt) / 16);
      glow.addColorStop(0, `rgba(255,170,110,${0.55 * v})`);
      glow.addColorStop(1, 'rgba(255,150,110,0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, W, H);
    }
    if (dark > 0.2)
      for (const [ra, dec, v, w] of MILKY) {
        const h = horizontal(ra, dec, jd, lat, lon);
        if (h.alt < -3) continue;
        const [x, y] = at(h.alt, h.az),
          r = R * 0.1 * w,
          m = g.createRadialGradient(x, y, 0, x, y, r);
        m.addColorStop(0, `rgba(176,205,232,${0.055 * v * dark})`);
        m.addColorStop(1, 'rgba(176,205,232,0)');
        g.fillStyle = m;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    this.spots = [];
    const names = [];
    g.lineCap = 'round';
    for (const f of FIGURES) {
      const on = !!lit[f.id],
        sel = focus === f.id,
        ids = [...new Set(f.edges.flat())],
        up = ids.filter(i => pos[i].alt > 0);
      if (up.length < ids.length * 0.5) continue;
      g.strokeStyle = sel ? '#ff9e80' : on ? 'rgba(255,227,168,.95)' : `rgba(170,208,226,${0.15 + 0.15 * dark})`;
      g.lineWidth = sel || on ? 1.8 : 1;
      if (on || sel) {
        g.shadowColor = sel ? '#ff9e80' : '#ffd889';
        g.shadowBlur = 9;
      }
      g.beginPath();
      for (const [a, b] of f.edges) {
        if (pos[a].alt < -4 || pos[b].alt < -4) continue;
        g.moveTo(...at(pos[a].alt, pos[a].az));
        g.lineTo(...at(pos[b].alt, pos[b].az));
      }
      g.stroke();
      g.shadowBlur = 0;
      const p = up.map(i => at(pos[i].alt, pos[i].az)),
        x = p.reduce((q, v) => q + v[0], 0) / p.length,
        y = p.reduce((q, v) => q + v[1], 0) / p.length;
      this.spots.push({ id: f.id, x, y });
      if (on || sel) names.push([KYRGYZ[f.id] || f.ru, x, y, sel]);
    }
    pos.forEach((h, i) => {
      if (h.alt < 0) return;
      const m = STARS[i][2] / 10,
        v = Math.min(1, 0.35 + dark) * Math.min(1, 1.25 - m * 0.16);
      if (v < 0.08) return;
      const [x, y] = at(h.alt, h.az),
        b = STARS[i][3] / 10;
      g.globalAlpha = v;
      g.fillStyle = b < 0 ? '#cfe0ff' : b > 1 ? '#ffd9b0' : '#ffffff';
      g.beginPath();
      g.arc(x, y, starSize(m) * 0.52, 0, 7);
      g.fill();
    });
    g.globalAlpha = 1;
    g.font = '500 13px Geologica, sans-serif';
    g.textAlign = 'center';
    const taken = [];
    const say = (t, x, y, c, must = true) => {
      const w = g.measureText(t).width / 2 + 6;
      // Середина подписи в строке q: сдвигается к центру, чтобы текст не обрезало краем неба
      const fit = q => {
        const half = Math.sqrt(Math.max(0, (0.92 * R) ** 2 - (Math.abs(q - 4 - cy) + 8) ** 2)) - w;
        return half < 0 ? null : Math.max(cx - half, Math.min(cx + half, x));
      };
      const free = q => {
        const p = fit(q);
        return p !== null && !taken.some(b => Math.abs(b[0] - p) < b[2] + w && Math.abs(b[1] - q) < 16);
      };
      y = [0, 16, -16, 32, -32, 48, -48].map(d => y + d).find(free) ?? (must ? y : null);
      if (y === null) return;
      const X = fit(y) ?? cx;
      taken.push([X, y, w]);
      g.strokeStyle = 'rgba(4,14,28,.75)';
      g.lineWidth = 4;
      g.strokeText(t, X, y);
      g.fillStyle = c;
      g.fillText(t, X, y);
    };
    const m = moonView(ms, lat, lon);
    if (m.alt > 0) {
      const [x, y] = at(m.alt, m.az),
        r = 9;
      g.fillStyle = '#33414f';
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
      g.fillStyle = '#f6f1e0';
      g.beginPath();
      const a = Math.atan2(at(Math.max(-40, sh.alt), sh.az)[1] - y, at(Math.max(-40, sh.alt), sh.az)[0] - x);
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      g.ellipse(0, 0, Math.abs(1 - 2 * m.lit) * r, r, 0, Math.PI / 2, -Math.PI / 2, m.lit < 0.5);
      g.fill();
      g.restore();
      say('Луна', x, y + 24, '#f6f1e0');
    }
    for (const [id, name, color, size] of PLANETS) {
      const p = planet(id, jd),
        h = horizontal(p.ra, p.dec, jd, lat, lon);
      if (h.alt < 1) continue;
      const [x, y] = at(h.alt, h.az);
      g.fillStyle = color;
      g.shadowColor = color;
      g.shadowBlur = 12 * Math.max(0.3, dark);
      g.beginPath();
      g.arc(x, y, size, 0, 7);
      g.fill();
      g.shadowBlur = 0;
      if (dark > 0.05 || id === 'venus') say(name, x, y - 9, color);
    }
    if (dark > 0.3)
      for (const [ra, dec, name] of MARKS) {
        const h = horizontal(ra, dec, jd, lat, lon);
        if (h.alt > 4) {
          const [x, y] = at(h.alt, h.az);
          say(name, x, y - 8, '#a9dbe6');
        }
      }
    for (const [t, x, y, sel] of names.sort((a, b) => !!b[3] - !!a[3]))
      say(t, x, y + 4, sel ? '#ffb59c' : '#ffe3a8', sel);
    g.restore();
    // Горы по кругу горизонта
    for (const [line, low, high, color] of [
      [FAR, 0.03, 0.17, 'rgba(18,58,76,.8)'],
      [NEAR, 0, 0.11, '#0a2530'],
    ]) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(cx, cy, R + 1, 0, 2 * Math.PI);
      for (let i = 0; i <= 776; i++) {
        const u = i / 776,
          a = u * 2 * Math.PI,
          h = line(u),
          r = R * (1 - low - (high - low) * Math.max(0, h * 1.9 - 0.45));
        g[i ? 'lineTo' : 'moveTo'](cx - r * Math.sin(a), cy - r * Math.cos(a));
      }
      g.fill('evenodd');
    }
    g.fillStyle = '#9cc0c6';
    g.font = '600 13px Geologica, sans-serif';
    SIDES.forEach((t, i) => {
      if (i % 2) return;
      const a = i * 45 * RAD,
        r = R + 9;
      g.fillText(t, cx - r * Math.sin(a), cy - r * Math.cos(a) + 5);
    });
    return { dark, sun: sh.alt };
  }
}
