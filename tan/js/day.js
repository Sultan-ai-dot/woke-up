// Сердце приложения: из журнала, плана и привычного режима собирает вчера, сегодня и завтра.
// bed везде — отбой, свет выключен; сон начинается через latency часов после него.
import { simulate, steady, STEP } from './mind.js';
import { run, settle } from './clock.js';
import { sunDay } from './astro.js';
import { HOUR, midnight, keyOf, addDays, daysBetween, gap, snap } from './time.js';

export const DEFAULTS = {
  v: 1,
  bed: -1,
  wake: 7,
  need: 8.5,
  latency: 0.25,
  city: '',
  tonight: null,
  plan: null,
  sky: {},
  sound: 'river',
};
const BACK = 14; // столько прошлых ночей влияет на прогноз
const READY = 1.5; // на столько часов раньше «своего» времени ещё можно уснуть; за 2–3 часа до него сон почти не идёт

/** Дата «сегодня». До четырёх утра, пока подъём ещё впереди, продолжается вчерашний день. */
export function dayKey(now, state) {
  const key = keyOf(now),
    h = (now - midnight(key)) / HOUR;
  return h < 4 && !state.nights[key] && h < nightOf(key, state).wake - 0.5 ? addDays(key, -1) : key;
}

/** Какой сон у дня подъёма key: запись, выбор на сегодня, план или привычка. */
export function nightOf(key, { config: c, nights }) {
  const r = nights[key];
  if (r) return { bed: r.b, wake: r.w, kind: 'fact' };
  if (c.tonight?.d === key)
    return { bed: c.tonight.b ?? c.tonight.w - c.need - c.latency, wake: c.tonight.w, kind: 'chosen' }; // b: null — отбой по совету
  const p = planned(key, c);
  return p ? { ...p, kind: 'plan' } : { bed: c.bed, wake: c.wake, kind: 'usual' };
}
export function planned(key, c) {
  if (!c.plan) return null;
  const n = daysBetween(c.plan.start, key);
  if (n < 0) return null;
  const [bed, wake] = c.plan.days[Math.min(n, c.plan.days.length - 1)];
  return { bed, wake };
}

/** Освещённость за день без подробностей: в помещении при свете дня и вечером под лампой. */
export const ordinary = (rise, set) => h => (h > rise && h < set ? 400 : 70);
const inside = (t, list) => list.some(([a, b]) => t >= a && t < b);

/** Сдвиг внутренних часов относительно режима 23:00–07:00, по ночам. */
function innerClock(sleeps, usual, light, from, to) {
  const ref = settle({ light: h => (h >= 7 && h < 23 ? light(h) : 0), asleep: h => h < 7 || h >= 23, days: 40 }).cbt;
  const u = ([b, w], h) =>
      inside(h, [
        [b, w],
        [b + 24, w + 24],
      ]),
    start = settle({ light: h => (u(usual, h) ? 0 : light(h)), asleep: h => u(usual, h), days: 40 });
  const near = t => sleeps.filter(s => s[1] > t - 1 && s[0] < t + 25);
  let day = NaN,
    list = [];
  const cur = t => {
    const d = Math.floor(t / 24);
    if (d !== day) {
      day = d;
      list = near(d * 24);
    }
    return list;
  };
  const r = run({
    t0: from,
    t1: to,
    state: start.state,
    light: t => (inside(t, cur(t)) ? 0 : light(((t % 24) + 24) % 24)),
    asleep: t => inside(t, cur(t)),
  });
  const points = r.mins.map(t => ({ t, late: gap(t - ref) }));
  const shift = t => {
    if (!points.length) return 0;
    let i = points.findIndex(p => p.t > t);
    if (i < 0) return points.at(-1).late;
    if (!i) return points[0].late;
    const a = points[i - 1],
      b = points[i];
    return a.late + ((b.late - a.late) * (t - a.t)) / (b.t - a.t);
  };
  return { points, shift, ref };
}

/** Полная картина вокруг «сегодня». override — { дата: { b, w } }: ночи, которые сейчас примеряют. cache — прошлый результат при тех же записях. */
export function build(state, now, place, { override = {}, cache = null } = {}) {
  const c = state.config,
    today = dayKey(now, state),
    day0 = midnight(today),
    sleeps = [],
    list = [];
  for (let d = -BACK; d <= 2; d++) {
    const key = addDays(today, d),
      o = override[key],
      n = o ? { bed: o.b, wake: o.w, kind: 'move' } : nightOf(key, state),
      base = (midnight(key) - day0) / HOUR;
    let a = base + n.bed;
    const b = base + n.wake,
      last = sleeps.at(-1);
    if (last && a < last[1] + 0.5) a = last[1] + 0.5; // ночи не накладываются
    if (b - a < 0.5) continue;
    sleeps.push([Math.min(a + c.latency, b - 0.05), b]);
    list.push({ key, d, bed: a, wake: b, kind: n.kind });
  }
  const suns = [-1, 0, 1, 2].map(d => {
    const s = sunDay(midnight(today, d), place.lat, place.lon),
      h = ms => (ms === null ? null : (ms - day0) / HOUR);
    return {
      d,
      maxAlt: s.maxAlt,
      noon: h(s.noon),
      rise: h(s.rise[0]),
      set: h(s.rise[1]),
      dawn: h(s.civil[0]),
      dusk: h(s.civil[1]),
    };
  });
  const sun = suns[1],
    light = ordinary(sun.rise ?? (sun.maxAlt > 0 ? 0 : 25), sun.set ?? 24),
    from = -BACK * 24,
    to = 72;
  const inner = cache?.today === today ? cache.inner : innerClock(sleeps, [c.bed + c.latency, c.wake], light, from, to);
  const level = steady({ bed: c.bed + c.latency, wake: c.wake, need: c.need, shift: inner.points[0]?.late ?? 0 });
  const first = sleeps[0],
    sim = simulate({ t0: first[1], t1: to, sleeps: sleeps.slice(1), need: c.need, level, shift: inner.shift });
  return {
    today,
    day0,
    now: (now - day0) / HOUR,
    place,
    sleeps,
    nights: list,
    suns,
    inner,
    sim,
    clarity: t => sim.at(t),
  };
}

/** Итоги дня d (0 — сегодня, 1 — завтра): средняя ясность, пики, спад и советы. */
export function summary(day, d, c) {
  const i = day.nights.findIndex(n => n.d === d),
    n = day.nights[i];
  if (!n) return null;
  const end = day.nights[i + 1]?.bed ?? n.wake + 24 - c.need,
    { at } = day.sim,
    scan = (a, b, pick) => {
      let best = a;
      for (let t = a; t <= b; t += STEP) if (pick(at(t), at(best))) best = t;
      return best;
    },
    up = (x, y) => x > y,
    down = (x, y) => x < y;
  const peak = scan(n.wake + 1, Math.min(end - 1, n.wake + 6), up),
    dip = scan(Math.min(end - 1, peak + 1.5), Math.min(end - 1, n.wake + 11), down),
    second = scan(Math.min(end - 0.5, dip + 1), end - 0.5, up);
  const wide = (t, k, max) => {
    let a = t,
      b = t;
    while (a > n.wake + 0.5 && Math.abs(at(a - STEP) - at(t)) < k && t - a < max) a -= STEP;
    while (b < end && Math.abs(at(b + STEP) - at(t)) < k && b - t < max) b += STEP;
    return [a, b];
  };
  let sum = 0,
    k = 0,
    low = 200;
  for (let t = n.wake + 0.5; t < end - 0.5; t += STEP) {
    const e = at(t);
    sum += e;
    k++;
    if (e < low) low = e;
  }
  const s = day.suns.find(x => x.d === d);
  return {
    key: n.key,
    bed: n.bed,
    wake: n.wake,
    end,
    kind: n.kind,
    slept: Math.max(0, n.wake - n.bed - c.latency),
    mean: k ? sum / k : 0,
    low,
    peak: { t: peak, v: at(peak), range: wide(peak, 1.2, 1.5) },
    dip: { t: dip, v: at(dip), range: wide(dip, 1, 0.75) },
    second: { t: second, v: at(second), range: wide(second, 1.2, 1.25) },
    coffee: end - 8.8,
    dim: end - 1.5,
    sun: s,
  };
}

/** Во сколько лечь, чтобы встать в wake. Учитывает недосып трёх ночей и готовность внутренних часов. */
export function bedtime(state, day, d = 1) {
  const c = state.config,
    key = addDays(day.today, d),
    { wake } = nightOf(key, state),
    base = (midnight(key) - day.day0) / HOUR;
  const last = [1, 2, 3].map(k => state.nights[addDays(key, -k)]).filter(Boolean),
    debt = last.reduce((s, r) => s + Math.max(0, c.need - (r.w - r.b - c.latency)), 0),
    extra = Math.min(1, debt / 3);
  const ready = base - 1 + day.inner.shift(base) - READY,
    want = base + wake - c.need - c.latency - extra,
    bed = snap(Math.max(want, ready));
  return { key, bed: bed - base, wake, debt, extra, early: want < ready - 0.1 ? snap(ready) - base : null };
}
