import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate, steady, rhythm, drain, CAPACITY } from '../js/mind.js';

const week = (bed, wake, n) => Array.from({ length: n }, (_, d) => [(d + 1) * 24 + bed, (d + 1) * 24 + wake]);

test('Суточный ритм: дно около четырёх утра, пик около восьми вечера, днём седловина', () => {
  const at = Array.from({ length: 240 }, (_, i) => rhythm(i / 10));
  assert.equal(at.indexOf(Math.min(...at)) / 10, 4);
  assert.equal(at.indexOf(Math.max(...at)) / 10, 20);
  assert.ok(Math.abs(rhythm(12)) < 1e-9 && rhythm(14) < 0.1);
});

test('Расход при норме 8 часов равен 0,5 единицы в минуту, как у Hursh', () => assert.equal(drain(8), 0.5));

test('Восемь часов сна держат днём не меньше 90 %', () => {
  const level = steady({ bed: -1, wake: 7, need: 8 });
  const m = simulate({ t0: 7, t1: 23, sleeps: [], need: 8, level });
  for (let t = 9; t <= 20; t += 0.5) assert.ok(m.at(t) > 90, `${t}: ${m.at(t)}`);
  assert.ok(m.at(10) > m.at(14.5), 'после обеда должен быть спад');
  assert.ok(m.at(19.5) > m.at(14.5), 'вечером должен быть второй подъём');
});

test('Чем короче сон, тем ниже следующий день; и неделя по 5 часов хуже одной ночи', () => {
  const level = steady({ bed: -1, wake: 7, need: 8 }),
    day = sleeps => simulate({ t0: 7, t1: 24 * 8 + 23, sleeps, need: 8, level });
  let prev = 101;
  for (const h of [9, 8, 7, 6, 5, 4, 3]) {
    const e = day([[24 + 7 - h, 24 + 7]]).at(24 + 11);
    assert.ok(e <= prev + 1e-3, `${h}: ${e}`);
    prev = e;
  }
  const one = day([...week(-1, 7, 6), [7 * 24 + 2, 7 * 24 + 7]]).at(7 * 24 + 11),
    all = day(week(2, 7, 7)).at(7 * 24 + 11);
  assert.ok(all < one - 3, `неделя ${all}, одна ночь ${one}`);
});

test('Резервуар не выходит за границы даже после пяти суток без сна и суток сна', () => {
  const m = simulate({ t0: 0, t1: 200, sleeps: [[120, 150]], need: 8 });
  assert.ok(m.R.every(r => r >= 0 && r <= CAPACITY));
  assert.ok(m.E.every(Number.isFinite));
});
