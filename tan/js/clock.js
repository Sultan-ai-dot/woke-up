// Внутренние часы человека: модель St. Hilaire и др., 2007
// («Addition of a non-photic component to a light-based mathematical model
// of the human circadian pacemaker», J. Theor. Biol. 247:583–599).
// На вход идёт свет (люксы) и сон, на выходе минимум температуры тела (CBTmin),
// то есть «дно» биологической ночи. Порт сверен с библиотекой circadian 1.0.3.

const P = {
  tau: 24.2,
  G: 37,
  k: 0.55,
  mu: 0.13,
  beta: 0.007,
  q: 1 / 3,
  rho: 0.032,
  I0: 9500,
  p: 0.5,
  a0: 0.1,
  phiXcx: -2.98,
  phiRef: 0.97,
};
const PI12 = Math.PI / 12;
const TAU_TERM = (24 / (0.99729 * P.tau)) ** 2;
const CBT_LOCAL = ((P.phiXcx + P.phiRef) * 24) / (2 * Math.PI);

/** Состояние часов после долгой жизни в режиме «16 часов света, 8 часов темноты». */
export const START = [-0.0480751, -1.22504441, 0.51854818];

/** Сила воздействия света на рецепторы. */
const drive = lux => P.a0 * (lux / P.I0) ** P.p * (lux / (lux + 100));

function derive(t, x, c, n, alpha, asleep, out) {
  const B = P.G * (1 - n) * alpha * (1 - 0.4 * x) * (1 - 0.4 * c);
  const psi = ((((t % 24) - CBT_LOCAL) % 24) + 24) % 24;
  let ns = P.rho * (1 / 3 - (asleep ? 1 : 0));
  if (psi > 16.5 && psi < 21) ns = P.rho / 3;
  ns *= 1 - Math.tanh(10 * x);
  const x3 = x * x * x,
    x7 = x3 * x3 * x;
  out[0] = PI12 * (c + P.mu * (x / 3 + (4 / 3) * x3 - (256 / 105) * x7) + B + ns);
  out[1] = PI12 * (P.q * B * c - x * (TAU_TERM + P.k * B));
  out[2] = 60 * (alpha * (1 - n) - P.beta * n);
}

/** Один шаг Рунге — Кутты четвёртого порядка при постоянном свете. */
const k1 = [0, 0, 0],
  k2 = [0, 0, 0],
  k3 = [0, 0, 0],
  k4 = [0, 0, 0];
export function step(t, s, lux, asleep, dt) {
  const a = drive(lux),
    h = dt / 2;
  derive(t, s[0], s[1], s[2], a, asleep, k1);
  derive(t, s[0] + k1[0] * h, s[1] + k1[1] * h, s[2] + k1[2] * h, a, asleep, k2);
  derive(t, s[0] + k2[0] * h, s[1] + k2[1] * h, s[2] + k2[2] * h, a, asleep, k3);
  derive(t, s[0] + k3[0] * dt, s[1] + k3[1] * dt, s[2] + k3[2] * dt, a, asleep, k4);
  for (let i = 0; i < 3; i++) s[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
}

/**
 * Прогон модели от t0 до t1 (часы от местной полуночи «нулевого» дня).
 * light(t) → люксы, asleep(t) → спит ли. Возвращает моменты CBTmin и конечное состояние.
 */
export function run({ t0, t1, light, asleep, state = START, dt = 0.1 }) {
  const s = [...state],
    mins = [],
    n = Math.round((t1 - t0) / dt);
  let a = Infinity,
    b = s[0];
  for (let i = 1; i <= n; i++) {
    const t = t0 + i * dt;
    step(t, s, light(t), asleep(t), dt);
    if (b < a && b <= s[0] && b < -0.3) {
      const d = a - 2 * b + s[0]; // вершина параболы точнее шага сетки
      mins.push(t - dt + (d ? (dt * (a - s[0])) / (2 * d) : 0) + P.phiRef);
    }
    a = b;
    b = s[0];
  }
  return { mins, state: s };
}

/** Привычный режим повторяется, пока часы не подстроятся. Возвращает состояние и CBTmin по модулю суток. */
export function settle({ light, asleep, days = 60 }) {
  const r = run({ t0: 0, t1: 24 * days, light: t => light(t % 24), asleep: t => asleep(t % 24) });
  return { state: r.state, cbt: ((r.mins.at(-1) % 24) + 24) % 24 };
}
