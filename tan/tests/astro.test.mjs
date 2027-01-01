import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { julian, sun, horizontal, moonView, sunDay, daylightLux, sidereal } from '../js/astro.js';

// Эталон: astronomy-engine 2.1.19, четыре города, весь 2027 год.
const ref = JSON.parse(readFileSync(new URL('./fixtures/astro.json', import.meta.url)));
const angle = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test('Солнце: высота и азимут совпадают с эталоном до 0,02°', () => {
  for (const p of ref.pos) {
    const jd = julian(p.ms),
      s = sun(jd),
      h = horizontal(s.ra, s.dec, jd, p.lat, p.lon);
    assert.ok(Math.abs(h.alt - p.Sun[0]) < 0.02, `${p.name}: ${h.alt} и ${p.Sun[0]}`);
    assert.ok(angle(h.az, p.Sun[1]) * Math.cos((h.alt * Math.PI) / 180) < 0.02);
  }
});

test('Луна: высота до 0,06°, освещённость до 0,5 %', () => {
  for (const p of ref.pos) {
    const m = moonView(p.ms, p.lat, p.lon);
    assert.ok(Math.abs(m.alt - p.Moon[0]) < 0.06, `${p.name}: ${m.alt} и ${p.Moon[0]}`);
    assert.ok(Math.abs(m.lit - p.lit) < 0.005, `${m.lit} и ${p.lit}`);
    assert.ok(angle(m.elong, p.elong) < 0.1);
  }
});

test('Восход, закат и сумерки: расхождение меньше 30 секунд', () => {
  for (const r of ref.rise) {
    const d = sunDay(r.start, r.lat, r.lon);
    for (const [mine, theirs, what] of [
      [d.rise[0], r.rise, 'восход'],
      [d.rise[1], r.set, 'закат'],
      [d.civil[0], r.civil, 'сумерки'],
    ])
      assert.ok(Math.abs(mine - theirs) < 30e3, `${r.name}, ${what}: ${(mine - theirs) / 1e3} с`);
  }
});

test('Полярная ночь и полярный день не ломают расчёт', () => {
  const night = sunDay(Date.UTC(2027, 11, 21), 78.2, 15.6),
    day = sunDay(Date.UTC(2027, 5, 21), 78.2, 15.6);
  assert.deepEqual(night.rise, [null, null]);
  assert.deepEqual(day.rise, [null, null]);
  assert.ok(night.maxAlt < 0 && day.maxAlt > 30);
});

test('Освещённость растёт с высотой Солнца и непрерывна на стыках таблицы', () => {
  let prev = 0;
  for (let a = -17.9; a < 80; a += 0.1) {
    const l = daylightLux(a);
    assert.ok(l >= prev * 0.97, `${a}: ${l} < ${prev}`);
    prev = l;
  }
  assert.ok(daylightLux(60) > 80000 && daylightLux(0) < 900 && daylightLux(-12) < 0.02);
});

test('Звёздное время за звёздные сутки возвращается к себе', () => {
  const a = sidereal(2461406.5),
    b = sidereal(2461406.5 + 0.99726956633);
  assert.ok(angle(a, b) < 1e-4);
});

test('Планеты: расхождение с astronomy-engine меньше 0,12°', async () => {
  const { planet, julian } = await import('../js/astro.js'),
    list = JSON.parse(readFileSync(new URL('./fixtures/planets.json', import.meta.url)));
  let worst = 0;
  for (const f of list) {
    const p = planet(f.name, julian(f.ms)),
      d = Math.hypot((((p.ra - f.ra + 540) % 360) - 180) * Math.cos((f.dec * Math.PI) / 180), p.dec - f.dec);
    worst = Math.max(worst, d);
  }
  assert.ok(worst < 0.12, `${worst}`);
});
