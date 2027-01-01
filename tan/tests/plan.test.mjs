process.env.TZ = 'Asia/Bishkek';
import test from 'node:test';
import assert from 'node:assert/strict';
const { make, follow, stepFor, ics } = await import('../js/plan.js');

test('План идёт шагами и заканчивается на цели', () => {
  const d = make({ wake: 9, target: 7, need: 8.5 });
  assert.deepEqual(
    d.slice(0, 4).map(x => x[1]),
    [8.5, 8, 7.5, 7],
  );
  assert.equal(d.length, 7);
  assert.ok(d.every(([b, w]) => Math.abs(w - b - 8.75) < 0.05));
  assert.deepEqual(
    make({ wake: 7, target: 7.5, need: 8, step: 0.25, hold: 0 }).map(x => x[1]),
    [7.25, 7.5],
  );
  assert.equal(stepFor(9, 7, 4), 0.5);
});
test('Со светом внутренние часы сдвигаются быстрее — и раньше, и позже', () => {
  for (const [w, t] of [
    [9, 7],
    [8, 10],
  ]) {
    const days = make({ wake: w, target: t, need: 8.5 }),
      base = { bed: w - 8.75, wake: w, days, rise: 8.5, set: 17.6 },
      a = follow({ ...base, help: true }).at(-1).moved,
      b = follow({ ...base, help: false }).at(-1).moved;
    assert.ok(a > b + 0.3 && b > 0, `${w}→${t}: ${a} и ${b}`);
  }
});
test('Файл календаря: по два события в день, строки не длиннее 75 байт', () => {
  const t = ics({
    start: '2027-01-02',
    days: [
      [-1.5, 7],
      [0.25, 6.5],
    ],
  });
  assert.equal(t.match(/BEGIN:VEVENT/g).length, 4);
  assert.ok(
    t.includes('DTSTART:20270101T223000') &&
      t.includes('DTSTART:20270103T001500') &&
      t.includes('DTSTART:20270103T063000'),
  );
  for (const line of t.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(t.endsWith('END:VCALENDAR\r\n'));
});
