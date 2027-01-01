// Звёздное небо: где что стоит в данную минуту. Каталог — data/stars.js.
import { STARS, FIGURES } from '../data/stars.js';
import { RAD, julian, sidereal, horizontal } from './astro.js';

export { STARS, FIGURES };
const DAY = 864e5,
  SIDEREAL = 23.9344696;

/**
 * Звёзды для картины дня: каждая стоит в том часе, когда проходит над югом, и на той высоте.
 * day0 — полночь (мс), view — { t0, span }, sky — [низ, верх] неба в долях картины. Возвращает массив для Scene.setStars.
 */
export function transits({ day0, lat, lon, view, sky, limit = 4.6 }) {
  const out = [],
    lst0 = sidereal(julian(day0)) + lon; // местное звёздное время в полночь, градусы
  for (const [ra, dec, mag, bv] of STARS) {
    const m = mag / 10;
    if (m > limit) continue;
    const alt = 90 - Math.abs(lat) + (Math.sign(lat || 1) * dec) / 100;
    if (alt < 4 || alt > 92) continue;
    let t = (((((ra / 100 - lst0) % 360) + 360) % 360) / 360) * SIDEREAL;
    while (t > view.t0) t -= SIDEREAL;
    for (t += SIDEREAL; t < view.t0 + view.span; t += SIDEREAL)
      out.push(
        (t - view.t0) / view.span,
        sky[0] + (sky[1] - sky[0]) * Math.min(1, alt / 92) ** 0.9,
        size(m),
        bv / 10,
        glow(m),
      );
  }
  return new Float32Array(out);
}
const size = m => 1.1 + Math.max(0, 4.4 - m) * 0.62,
  glow = m => Math.min(1, 0.42 + Math.max(0, 4 - m) * 0.16);
export { size as starSize, glow as starGlow };

/** Положение всех звёзд на куполе: [{alt, az}] в порядке каталога. */
export function dome(ms, lat, lon) {
  const jd = julian(ms);
  return STARS.map(([ra, dec]) => horizontal(ra / 100, dec / 100, jd, lat, lon));
}

/** Созвездия, которые целиком или почти целиком над горизонтом, самые высокие первыми. */
export function overhead(ms, lat, lon, minAlt = 8) {
  const jd = julian(ms),
    h = new Map(),
    get = i => {
      if (!h.has(i)) h.set(i, horizontal(STARS[i][0] / 100, STARS[i][1] / 100, jd, lat, lon));
      return h.get(i);
    };
  return FIGURES.map(f => {
    const ids = [...new Set(f.edges.flat())],
      alts = ids.map(i => get(i).alt);
    return {
      figure: f,
      min: Math.min(...alts),
      mean: alts.reduce((a, b) => a + b, 0) / alts.length,
      stars: ids.length,
    };
  })
    .filter(x => x.min > minAlt)
    .sort((a, b) => b.mean - a.mean);
}
