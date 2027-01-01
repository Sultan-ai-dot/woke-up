// Что говорит журнал ночей: средние, регулярность, связь сна и самочувствия.
import { addDays, daysBetween, gap, midnight } from './time.js';

const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
export const ON_TIME = 0.25; // 15 минут

/** Записи не раньше чем за days дней до today, по возрастанию даты. */
export const recent = (nights, today, days) =>
  Object.entries(nights)
    .filter(([d]) => {
      const n = daysBetween(d, today);
      return n >= 0 && n < days;
    })
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([d, r]) => ({ d, ...r }));

/**
 * Индекс регулярности сна (Phillips и др., 2017): вероятность, что через ровно сутки ты в том же
 * состоянии — спишь или нет. 100 — как часы, 0 — как попало. Нужны хотя бы 5 пар соседних ночей.
 */
export function regularity(list) {
  const by = new Map(list.map(r => [r.d, r])),
    down = (r, h) => h >= r.b && h < r.w;
  let same = 0,
    all = 0,
    pairs = 0;
  for (const r of list) {
    const next = by.get(addDays(r.d, 1));
    if (!next) continue;
    pairs++;
    for (let h = -8; h < 16; h += 1 / 12) {
      all++;
      if (down(r, h) === down(next, h)) same++;
    }
  }
  return pairs >= 5 ? Math.max(0, Math.round((200 * same) / all - 100)) : null;
}

/** Сводка за days дней. */
export function stats(nights, today, days = 14, latency = 0.25) {
  const list = recent(nights, today, days);
  if (!list.length) return null;
  const slept = list.map(r => Math.max(0, r.w - r.b - latency)),
    aimed = list.filter(r => r.p != null),
    mid = r => (r.b + r.w) / 2,
    off = r => [0, 6].includes(new Date(midnight(r.d)).getDay()),
    A = list.filter(off),
    B = list.filter(r => !off(r));
  return {
    list,
    count: list.length,
    sleep: mean(slept),
    wake: mean(list.map(r => r.w)),
    sri: regularity(recent(nights, today, 28)),
    onTime: aimed.filter(r => Math.abs(gap(r.w - r.p)) <= ON_TIME).length,
    aimed: aimed.length,
    jetlag: A.length >= 2 && B.length >= 3 ? mean(A.map(mid)) - mean(B.map(mid)) : null,
    short: Math.min(...slept),
    long: Math.max(...slept),
  };
}

/** Длиннее ли сон перед бодрым утром? Перестановочный тест: насколько легко такая разница возникает случайно. */
export function moodLink(nights, rounds = 2000) {
  const list = Object.values(nights).filter(r => r.m === 0 || r.m === 1 || r.m === 2),
    good = list.filter(r => r.m === 2).map(r => r.w - r.b),
    rest = list.filter(r => r.m !== 2).map(r => r.w - r.b);
  if (good.length < 5 || rest.length < 5) return { ready: false, good: good.length, rest: rest.length };
  const diff = mean(good) - mean(rest),
    all = [...good, ...rest];
  let seed = 7,
    hits = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < rounds; k++) {
    for (let i = all.length - 1; i; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    if (Math.abs(mean(all.slice(0, good.length)) - mean(all.slice(good.length))) >= Math.abs(diff) - 1e-9) hits++;
  }
  return {
    ready: true,
    good: good.length,
    rest: rest.length,
    a: mean(good),
    b: mean(rest),
    diff,
    p: (hits + 1) / (rounds + 1),
  };
}

/** Записи старого трекера «Датчик времени ко сну» из того же браузера. Время отбоя там не записывалось: берём привычное. */
export function importOld(text, usualBed) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    return {};
  }
  const out = {},
    time = s => {
      const m = /^(\d{1,2}):(\d{2})$/.exec(s || '');
      return m ? +m[1] + m[2] / 60 : null;
    };
  for (const r of Array.isArray(list) ? list : []) {
    const w = time(r?.actual),
      p = time(r?.plan);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r?.date || '') || w === null) continue;
    out[r.date] = { b: Math.min(usualBed, w - 1), w, p, m: { '😴': 0, '😐': 1, '⚡': 2 }[r.mood] ?? null, s: 'old' };
  }
  return out;
}
