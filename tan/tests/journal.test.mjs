process.env.TZ = 'Asia/Bishkek';
import test from 'node:test';
import assert from 'node:assert/strict';
const { regularity, stats, moodLink, importOld, recent } = await import('../js/journal.js');
const { addDays, clock, parse, bedFrom, span, gap, plural } = await import('../js/time.js');
const days = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays('2026-12-01', i), f(i)]));

test('Регулярность: одинаковые ночи дают 100, качели 23–7 / 3–11 — заметно меньше', () => {
  assert.equal(
    regularity(
      recent(
        days(14, () => ({ b: -1, w: 7 })),
        '2026-12-14',
        28,
      ),
    ),
    100,
  );
  const swing = regularity(
    recent(
      days(14, i => (i % 2 ? { b: 3, w: 11 } : { b: -1, w: 7 })),
      '2026-12-14',
      28,
    ),
  );
  assert.ok(Math.abs(swing - 33) <= 2, `${swing}`);
  assert.equal(
    regularity(
      recent(
        days(4, () => ({ b: -1, w: 7 })),
        '2026-12-04',
        28,
      ),
    ),
    null,
  );
});
test('Сводка: средний сон, вовремя ли, сдвиг выходных', () => {
  const s = stats(
    days(14, i => {
      const weekend = [4, 5, 11, 12].includes(i);
      return { b: weekend ? 1 : -1, w: weekend ? 10 : 7, p: 7 };
    }),
    '2026-12-14',
  ); // 5, 6, 12 и 13 декабря 2026 — суббота и воскресенье
  assert.equal(s.count, 14);
  assert.equal(s.aimed, 14);
  assert.equal(s.onTime, 10);
  assert.ok(Math.abs(s.jetlag - 2.5) < 1e-9);
  assert.ok(Math.abs(s.sleep - (10 * 8 + 4 * 9) / 14 + 0.25) < 1e-9);
});
test('Связь с самочувствием: мало данных, настоящая связь и её отсутствие', () => {
  assert.equal(moodLink(days(6, () => ({ b: -1, w: 7, m: 2 }))).ready, false);
  const real = moodLink(days(20, i => ({ b: i % 2 ? -1 : 2, w: 7 + (i % 3) * 0.2, m: i % 2 ? 2 : 0 })));
  assert.ok(real.ready && real.p < 0.01 && real.diff > 2);
  const none = moodLink(days(20, i => ({ b: -1 + (i % 4) * 0.5, w: 7, m: i % 8 < 4 ? 2 : 0 })));
  assert.ok(none.p > 0.5, `${none.p}`);
});
test('Перенос из старого трекера', () => {
  const r = importOld(
    JSON.stringify([
      { date: '2026-12-02', plan: '07:00', actual: '07:10', diff: 10, mood: '⚡' },
      { date: 'x', actual: '07:00' },
      { date: '2026-12-03', plan: '07:00', actual: '' },
    ]),
    -1,
  );
  assert.deepEqual(Object.keys(r), ['2026-12-02']);
  assert.equal(r['2026-12-02'].m, 2);
  assert.ok(Math.abs(r['2026-12-02'].w - 7.1667) < 1e-3);
  assert.deepEqual(importOld('не json', -1), {});
});
test('Время и склонения', () => {
  assert.equal(clock(-1.5), '22:30');
  assert.equal(clock(23.9999), '00:00');
  assert.equal(parse('07:15'), 7.25);
  assert.equal(parse('25:00'), null);
  assert.equal(bedFrom(22.5), -1.5);
  assert.equal(bedFrom(0.5), 0.5);
  assert.equal(span(7.5), '7\u00a0ч\u00a030\u00a0мин');
  assert.equal(span(8), '8\u00a0ч');
  assert.equal(span(0), '0\u00a0мин');
  assert.equal(gap(23), -1);
  assert.equal(plural(21, 'ночь', 'ночи', 'ночей'), 'ночь');
  assert.equal(plural(12, 'ночь', 'ночи', 'ночей'), 'ночей');
});
