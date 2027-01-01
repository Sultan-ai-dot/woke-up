// Проверка данных, пришедших снаружи: из памяти браузера, базы страницы или файла копии.
// Берём только понятные поля, поэтому испорченная запись не сломает экран.
import { FIGURES } from './heaven.js';
import { PLACES } from './places.js';
import { KINDS } from './sound.js';

const FIGURE = new Set(FIGURES.map(f => f.id)),
  PLACE = new Set(['', 'zone', ...PLACES.map(p => p.id)]),
  SOUND = new Set(KINDS.map(([id]) => id));
const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b; // NaN сюда не проходит
const pair = (b, w) => num(b, -48, 48) && num(w, -24, 48) && w > b && w - b <= 24;
const entries = o => (o && typeof o === 'object' ? Object.entries(o) : []);

export const isDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d));

/** Ночь: отбой b, подъём w, намеченный подъём p, самочувствие m, откуда запись s, зажжённое созвездие c. */
export function cleanNight(r) {
  if (!pair(r?.b, r?.w)) return null;
  return {
    b: r.b,
    w: r.w,
    p: num(r.p, -24, 48) ? r.p : null,
    m: [0, 1, 2].includes(r.m) ? r.m : null,
    s: ['night', 'hand', 'old'].includes(r.s) ? r.s : 'hand',
    ...(FIGURE.has(r.c) ? { c: r.c } : {}),
  };
}
export const cleanNights = map =>
  Object.fromEntries(
    entries(map)
      .map(([d, r]) => [d, isDate(d) && cleanNight(r)])
      .filter(([, r]) => r),
  );

/** Настройки: возвращает только те поля, которым можно верить. */
export function cleanConfig(c) {
  const out = {};
  if (!c || typeof c !== 'object') return out;
  if (pair(c.bed, c.wake)) Object.assign(out, { bed: c.bed, wake: c.wake });
  if (num(c.need, 4, 12)) out.need = c.need;
  if (num(c.latency, 0, 2)) out.latency = c.latency;
  if (PLACE.has(c.city)) out.city = c.city;
  if (SOUND.has(c.sound)) out.sound = c.sound;
  if (c.sky) out.sky = Object.fromEntries(entries(c.sky).filter(([id, d]) => FIGURE.has(id) && isDate(d)));

  const t = c.tonight;
  if (t === null) out.tonight = null;
  else if (isDate(t?.d) && (t.b === null ? num(t.w, -24, 48) : pair(t.b, t.w)))
    out.tonight = { d: t.d, b: t.b, w: t.w };

  const p = c.plan,
    days = Array.isArray(p?.days) ? p.days : [];
  if (p === null) out.plan = null;
  else if (
    isDate(p?.start) &&
    days.length &&
    days.length < 200 &&
    [...days, p.from].every(x => Array.isArray(x) && pair(...x)) &&
    num(p.target, 0, 24) &&
    num(p.step, 0.05, 2)
  )
    out.plan = { start: p.start, days: days.map(x => [...x]), target: p.target, step: p.step, from: [...p.from] };
  return out;
}
