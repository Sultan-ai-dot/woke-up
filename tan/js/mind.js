// Ясность ума по часам: модель SAFTE (Hursh и др., 2004, Aviat. Space Environ. Med. 75:A44–A53).
// Представь резервуар: днём он расходуется, во сне наполняется, а суточный ритм
// помогает или мешает. 100 % означает форму хорошо выспавшегося человека.

const TAU = 2 * Math.PI;
export const CAPACITY = 2880; // ёмкость резервуара, единиц
const RITHM = [7, 5]; // размах суточного ритма, %: постоянная часть и добавка за недосып
const SLEEP_RITHM = 0.55; // насколько ритм ускоряет наполнение во сне
const DEBT = 0.0026243; // насколько недосып ускоряет наполнение
const MAX_FILL = 3.4; // предел наполнения, единиц в минуту
const INERTIA = 5,
  INERTIA_TAU = 1.17; // вялость после подъёма, % и часы (Jewett и др., 1999)
export const STEP = 1 / 12; // шаг расчёта: 5 минут

/** Суточный ритм: два горба и послеобеденная седловина. h: время по внутренним часам. */
export const rhythm = h => Math.cos((TAU * (h - 18)) / 24) + 0.5 * Math.cos((2 * TAU * (h - 21)) / 24);

/** Расход за минуту бодрствования. У SAFTE 0,5 при норме 8 часов; здесь подогнан под личную норму. */
export const drain = need => need / (24 - need);

/**
 * sleeps: отрезки сна [[от, до], …] по возрастанию, часы от нулевой полуночи.
 * shift(t): на сколько часов внутренние часы отстают от эталонных (23:00–07:00).
 */
export function simulate({ t0, t1, sleeps, need = 8, level = CAPACITY * 0.95, shift = () => 0 }) {
  const n = Math.round((t1 - t0) / STEP) + 1,
    K = drain(need);
  const E = new Float32Array(n),
    R = new Float32Array(n),
    S = new Uint8Array(n);
  let r = level,
    j = 0,
    woke = -99;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * STEP;
    while (j < sleeps.length && sleeps[j][1] <= t + 1e-9) {
      woke = sleeps[j][1];
      j++;
    }
    const cur = sleeps[j],
      c = rhythm(t - shift(t)),
      lack = (CAPACITY - r) / CAPACITY;
    const down = !!cur && cur[0] <= t + 1e-9;
    const inertia = down ? 0 : INERTIA * Math.exp(-(t - woke) / INERTIA_TAU);
    E[i] = (100 * r) / CAPACITY + (RITHM[0] + RITHM[1] * lack) * c - inertia;
    R[i] = r;
    S[i] = down ? 1 : 0;
    // Доля ближайших пяти минут, проведённая во сне
    let f = 0;
    if (cur) f = Math.max(0, Math.min(t + STEP, cur[1]) - Math.max(t, cur[0])) / STEP;
    const fill = Math.min(MAX_FILL, Math.max(0, -SLEEP_RITHM * c + DEBT * (CAPACITY - r)));
    r = Math.max(0, Math.min(CAPACITY, r + 60 * STEP * (f * fill - (1 - f) * K)));
  }
  return {
    t0,
    E,
    R,
    S,
    at: t => {
      const x = (t - t0) / STEP,
        i = Math.max(0, Math.min(n - 2, Math.floor(x))),
        u = Math.max(0, Math.min(1, x - i));
      return E[i] + (E[i + 1] - E[i]) * u;
    },
    level: r,
  };
}

/** Уровень резервуара в момент подъёма при вечном повторении одного режима. */
export function steady({ bed, wake, need, shift = 0 }) {
  const sleeps = [];
  for (let d = 1; d <= 30; d++) sleeps.push([d * 24 + bed, d * 24 + wake]);
  const m = simulate({ t0: 0, t1: 30 * 24 + wake, sleeps, need, shift: () => shift });
  return m.level;
}
