process.env.TZ = 'Asia/Bishkek';
import test from 'node:test';
import assert from 'node:assert/strict';
const { build, summary, bedtime, nightOf, dayKey, DEFAULTS } = await import('../js/day.js');
const { keyOf } = await import('../js/time.js');

const place = { lat: 42.87, lon: 74.59 },
  now = new Date(2027, 0, 1, 20).getTime();
const state = (config = {}, nights = {}) => ({ config: { ...DEFAULTS, ...config }, nights });

test('Отбой по умолчанию: подъём минус норма минус 15 минут на засыпание', () => {
  const st = state(),
    b = bedtime(st, build(st, now, place));
  assert.equal(b.key, '2027-01-02');
  assert.ok(Math.abs(b.bed - (7 - 8.75)) < 0.05, b.bed);
  assert.equal(b.early, null);
});
test('Недосып сдвигает отбой раньше, но не больше чем на час', () => {
  const nights = Object.fromEntries(['2026-12-30', '2026-12-31', '2027-01-01'].map(d => [d, { b: 2, w: 7 }])),
    st = state({}, nights),
    b = bedtime(st, build(st, now, place));
  assert.equal(b.extra, 1);
  assert.ok(Math.abs(b.debt - 11.25) < 1e-9);
});
test('Сове нельзя велеть лечь в девять вечера: часы ещё не готовы', () => {
  const st = state({ bed: 2, wake: 10, tonight: { d: '2027-01-02', b: -1, w: 6 } }),
    b = bedtime(st, build(st, now, place));
  assert.ok(b.early !== null && b.bed > -1.5, `${b.bed}`);
});
test('Чем позже отбой, тем ниже завтрашняя ясность', () => {
  const st = state(),
    base = build(st, now, place);
  let prev = 101;
  for (const b of [-2, -1, 0, 1, 2, 3, 4]) {
    const m = summary(
      build(st, now, place, { override: { '2027-01-02': { b, w: 7 } }, cache: base }),
      1,
      st.config,
    ).mean;
    assert.ok(m < prev, `${b}: ${m}`);
    prev = m;
  }
});
test('Порядок дня: пик, спад, второй подъём; восход в Бишкеке 2 января около 08:33', () => {
  const st = state(),
    s = summary(build(st, now, place), 1, st.config);
  assert.ok(24 + 8 < s.peak.t && s.peak.t < s.dip.t && s.dip.t < s.second.t && s.second.t < s.end);
  assert.ok(s.dip.v < s.peak.v && s.dip.v < s.second.v);
  assert.ok(Math.abs(s.sun.rise - 24 - 8.55) < 0.05, `${s.sun.rise}`);
});
test('Запись важнее выбора, выбор важнее плана, план важнее привычки', () => {
  const plan = {
      start: '2027-01-02',
      days: [
        [-1.5, 6.5],
        [-2, 6],
      ],
    },
    k = '2027-01-02';
  assert.equal(nightOf(k, state()).kind, 'usual');
  assert.equal(nightOf(k, state({ plan })).wake, 6.5);
  assert.equal(nightOf('2027-02-02', state({ plan })).wake, 6);
  assert.equal(nightOf(k, state({ plan, tonight: { d: k, b: 0, w: 8 } })).kind, 'chosen');
  assert.equal(nightOf(k, state({ plan }, { [k]: { b: 1, w: 9 } })).kind, 'fact');
});
test('Пересекающиеся записи не ломают расчёт', () => {
  const nights = { '2026-12-31': { b: -1, w: 13 }, '2027-01-01': { b: -12, w: 7 }, '2026-12-30': { b: 3, w: 3.05 } },
    st = state({}, nights),
    d = build(st, now, place);
  for (let i = 1; i < d.sleeps.length; i++) assert.ok(d.sleeps[i][0] >= d.sleeps[i - 1][1] + 0.4);
  assert.ok(Number.isFinite(summary(d, 0, st.config).mean));
  assert.equal(keyOf(now), d.today);
});
test('После полуночи продолжается вчерашний день, пока подъём впереди', () => {
  const at = (h, m = 0) => new Date(2027, 0, 2, h, m).getTime(),
    early = state({ bed: -5, wake: 3 });
  assert.equal(dayKey(at(0, 40), state()), '2027-01-01');
  assert.equal(dayKey(at(4, 10), state()), '2027-01-02');
  assert.equal(dayKey(at(3, 10), early), '2027-01-02'); // жаворонок уже встал
  assert.equal(dayKey(at(3), state({}, { '2027-01-02': { b: -4, w: 2.5 } })), '2027-01-02'); // ночь уже записана
});
test('Подъём сдвинут, отбой не выбран: отбой считается от нового подъёма', () => {
  const k = '2027-01-02',
    n = nightOf(k, state({ tonight: { d: k, b: null, w: 6 } }));
  assert.equal(n.wake, 6);
  assert.equal(n.bed, 6 - 8.75);
});
