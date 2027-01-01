import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run, step, START, settle } from '../js/clock.js';

// Эталон: библиотека circadian 1.0.3, класс Hilaire07, 40 суток с шагом 0,1 часа.
const ref = JSON.parse(readFileSync(new URL('./fixtures/clock.json', import.meta.url)));
const asleepAt = c => t => {
  const h = t % 24;
  return c.bed > c.wake ? h >= c.bed || h < c.wake : h >= c.bed && h < c.wake;
};
const lightAt = c => t => (asleepAt(c)(t) ? 0 : t % 24 < 18 ? c.day : c.eve);

test('Состояние модели совпадает с эталоном до девятого знака', () => {
  for (const c of ref) {
    const s = [...START],
      sleep = asleepAt(c),
      light = lightAt(c);
    for (let i = 1; i <= 9600; i++) {
      const t = i * 0.1;
      step(t, s, light(t), sleep(t), 0.1);
      const want = c.states[i];
      if (want) want.forEach((w, k) => assert.ok(Math.abs(w - s[k]) < 1e-9, `шаг ${i}, [${k}]: ${s[k]} и ${w}`));
    }
  }
});

test('Минимум температуры тела найден в той же точке, что у эталона', () => {
  for (const c of ref) {
    const r = run({ t0: 0, t1: 960, light: lightAt(c), asleep: asleepAt(c) });
    const mine = r.mins.slice(-4),
      theirs = c.cbt.slice(-4);
    mine.forEach((m, i) => assert.ok(Math.abs(m - theirs[i]) < 0.11, `${m} и ${theirs[i]}`));
  }
});

test('Кто ложится на четыре часа позже, у того и часы стоят позже', () => {
  const a = settle({ light: lightAt(ref[0]), asleep: asleepAt(ref[0]) });
  const b = settle({ light: lightAt(ref[1]), asleep: asleepAt(ref[1]) });
  assert.ok(b.cbt - a.cbt > 2.5 && b.cbt - a.cbt < 6, `${a.cbt} и ${b.cbt}`);
});
