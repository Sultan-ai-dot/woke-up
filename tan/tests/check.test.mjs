import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanConfig, cleanNight, cleanNights, isDate } from '../js/check.js';
import { DEFAULTS, build, summary, bedtime } from '../js/day.js';
import { make } from '../js/plan.js';
import { find } from '../js/places.js';

test('Хорошая ночь проходит без изменений, лишние поля отбрасываются', () => {
  const r = { b: -1.5, w: 7, p: 7, m: 2, s: 'night', c: 'LMi' };
  assert.deepEqual(cleanNight(r), r);
  assert.deepEqual(cleanNight({ ...r, evil: '<img>', c: '<b>', m: 9, s: 'x', p: 'семь' }), {
    b: -1.5,
    w: 7,
    p: null,
    m: null,
    s: 'hand',
  });
});
test('Непонятные ночи и даты не проходят', () => {
  for (const r of [null, 5, 'x', {}, { b: 1, w: 0 }, { b: NaN, w: 7 }, { b: '-1', w: 7 }, { b: -20, w: 7 }])
    assert.equal(cleanNight(r), null);
  for (const d of ['2027-13-01', '27-01-01', '<b>', '', null, 20270101]) assert.equal(isDate(d), false);
  assert.deepEqual(Object.keys(cleanNights({ '2027-01-01': { b: -1, w: 7 }, 'a<b': { b: -1, w: 7 } })), ['2027-01-01']);
  assert.deepEqual(cleanNights(null), {});
});
test('Настройки: обычные, с планом и с разовым выбором проходят целиком', () => {
  const days = make({ wake: 7, target: 20, need: 8.5, step: 1 }); // подъём уезжает через полночь
  for (const c of [
    DEFAULTS,
    { ...DEFAULTS, city: 'osh', sky: { Leo: '2026-12-25' }, tonight: { d: '2027-01-02', b: null, w: 6.5 } },
    { ...DEFAULTS, plan: { start: '2027-01-02', days, target: 20, step: 1, from: [-1, 7] } },
  ]) {
    const { v, ...rest } = c;
    assert.deepEqual(cleanConfig(c), rest);
  }
});
test('С любым мусором в настройках прогноз всё равно считается', () => {
  const junk = [
    { bed: 'a', wake: {}, need: -5, latency: 99, city: '<b>', sound: 1, sky: [1], tonight: 7, plan: { days: [] } },
    { bed: 9, wake: 3, tonight: { d: 'x' }, plan: { start: '2027-01-01', days: [[1]], target: 1, step: 1 } },
    { sky: { Leo: 'вчера', Nope: '2027-01-01' }, plan: 'нет' },
    [],
    'строка',
  ];
  const now = new Date(2027, 0, 1, 21).getTime();
  for (const j of junk) {
    const config = { ...DEFAULTS, ...cleanConfig(j) },
      state = { config, nights: cleanNights(j) },
      day = build(state, now, find(config.city, now)),
      s = summary(day, 1, config);
    assert.ok(s.mean > 60 && s.mean < 110, JSON.stringify(j));
    assert.ok(Number.isFinite(bedtime(state, day).bed));
    assert.deepEqual(config.sky, {});
  }
});
