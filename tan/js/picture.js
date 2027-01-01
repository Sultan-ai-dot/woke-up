// Переводит модель в рельеф: какой высоты гора в каждый момент и где плещется озеро.
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const LOW = 70,
  HIGH = 98; // ясность, при которой гора сравнивается с берегом, и полная высота
export const PER_HOUR = 12;

/** Ясность в процентах → высота горы 0…1. */
export const heightOf = E => Math.max(0, Math.min(1.06, (E - LOW) / (HIGH - LOW))) ** 1.25;

/**
 * from, to — границы в часах; clarity(t) — ясность, %; sleeps — отрезки сна;
 * sunAlt(t) — высота Солнца, градусы; noon — истинный полдень; moonlight(t) — 0…1.
 */
export function buildCurve({ from, to, clarity, sleeps, sunAlt, noon, moonlight = () => 0 }) {
  const n = Math.round((to - from) * PER_HOUR) + 1,
    data = new Float32Array(n * 8),
    env = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = from + i / PER_HOUR;
    let h = null,
      ramp = 1,
      fog = 0;
    for (const [b, w] of sleeps) {
      const reach = Math.min(2.7, (w - b) * 0.45);
      if (t >= b && t <= w) {
        // во сне горы пологими склонами уходят в воду с обоих берегов
        const a = Math.max(0, 1 - (t - b) / reach) ** 1.6,
          c = Math.max(0, 1 - (w - t) / reach) ** 1.6;
        h = 0.5 * heightOf(clarity(b - 0.05)) * a + 0.5 * heightOf(clarity(w + 1 / PER_HOUR)) * c;
      } else if (t < b) ramp = Math.min(ramp, 0.5 + 0.5 * smooth(0, 2.2, b - t));
      else ramp = Math.min(ramp, 0.5 + 0.5 * smooth(0, 1.6, t - w));
      fog = Math.max(fog, 0.75 * Math.exp(-(((t - w - 0.1) / 1.1) ** 2)));
    }
    env[i] = h ?? heightOf(clarity(t)) * ramp;
    const k = i * 4,
      m = (n + i) * 4,
      alt = sunAlt(t);
    data[k] = env[i];
    data[k + 2] = alt / 90;
    data[k + 3] = Math.sin(((((t - noon + 36) % 24) - 12) * 15 * Math.PI) / 180);
    data[m + 1] = moonlight(t);
    data[m + 2] = fog;
  }
  const at = (arr, t) => {
    const x = Math.max(0, Math.min(n - 1.001, (t - from) * PER_HOUR)),
      i = Math.floor(x);
    return arr[i] + (arr[i + 1] - arr[i]) * (x - i);
  };
  return { from: from - 0.5 / PER_HOUR, to: to + 0.5 / PER_HOUR, n, data, height: t => at(env, t) };
}

/** Снег опускается зимой и отступает летом. Северное полушарие; для южного сдвиг на полгода. */
export function season(date, lat) {
  const day = (date - new Date(date.getFullYear(), 0, 1)) / 864e5 + (lat < 0 ? 182 : 0),
    w = Math.cos((2 * Math.PI * (day - 25)) / 365);
  return { snow: 0.33 - 0.47 * w, summer: 0.5 - 0.5 * w };
}
