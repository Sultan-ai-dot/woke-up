// Созвездия как рисунок: имя, выбор на утро и раскладка звёзд для SVG.
import { STARS, FIGURES, overhead, starSize } from './heaven.js';

/** Кыргызские имена; у остальных созвездий показываем русское. */
export const KYRGYZ = { UMa: 'Чоң Жетиген', UMi: 'Кичи Жетиген' };
const RAD = Math.PI / 180,
  byId = new Map(FIGURES.map(f => [f.id, f]));
export const figure = id => byId.get(id);
/** Полное имя: «Чоң Жетиген, Большая Медведица» или просто «Лев». */
export const fullName = f => (KYRGYZ[f.id] ? `${KYRGYZ[f.id]}, ${f.ru}` : f.ru);

/** Созвездие для утра: стоит над городом, не слишком простое и не слишком сложное, по возможности ещё не зажжённое. */
export function choose(ms, place, lit) {
  const size = f => new Set(f.edges.flat()).size;
  const list = overhead(ms, place.lat, place.lon)
      .map(x => x.figure)
      .filter(f => size(f) >= 4 && size(f) <= 12),
    fresh = list.filter(f => !lit[f.id]);
  return fresh[0] || list.sort((a, b) => (lit[a.id] < lit[b.id] ? -1 : 1))[0] || figure('Cas');
}

/** Звёзды фигуры, вписанные в прямоугольник w × h с полями m: север сверху, восток слева. → [{ id, x, y, r }] */
export function layout(f, w, h, m) {
  const ids = [...new Set(f.edges.flat())],
    sky = ids.map(i => [(STARS[i][0] / 100) * RAD, (STARS[i][1] / 100) * RAD]);
  const vec = sky.map(([a, d]) => [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]),
    c = [0, 1, 2].map(k => vec.reduce((s, v) => s + v[k], 0));
  const ra = Math.atan2(c[1], c[0]),
    dec = Math.asin(c[2] / Math.hypot(...c)); // середина фигуры на небе
  const flat = sky.map(([a, d]) => {
    const q = 1 + Math.sin(dec) * Math.sin(d) + Math.cos(dec) * Math.cos(d) * Math.cos(a - ra);
    return [
      (-Math.cos(d) * Math.sin(a - ra)) / q,
      (Math.sin(dec) * Math.cos(d) * Math.cos(a - ra) - Math.cos(dec) * Math.sin(d)) / q,
    ];
  });
  const xs = flat.map(p => p[0]),
    ys = flat.map(p => p[1]),
    x0 = Math.min(...xs),
    y0 = Math.min(...ys),
    dx = Math.max(...xs) - x0,
    dy = Math.max(...ys) - y0;
  const k = Math.min((w - 2 * m) / dx, (h - 2 * m) / dy),
    ox = (w - dx * k) / 2,
    oy = (h - dy * k) / 2;
  return flat.map(([x, y], i) => ({
    id: ids[i],
    x: ox + (x - x0) * k,
    y: oy + (y - y0) * k,
    r: starSize(STARS[ids[i]][2] / 10) * 1.35 + 1.5,
  }));
}
