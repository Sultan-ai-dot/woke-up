// Небо над точкой на Земле: Солнце, Луна, звёзды, восходы.
// Формулы: Ж. Меёс, «Astronomical Algorithms», главы 12, 13, 25, 47.
// Точность сверена с библиотекой astronomy-engine (tests/astro.test.mjs).

export const RAD = Math.PI / 180;
const { sin, cos, tan, asin, atan2, abs, floor } = Math;
const wrap = (x, n) => ((x % n) + n) % n;

/** Юлианская дата из миллисекунд Unix. */
export const julian = ms => ms / 864e5 + 2440587.5;
const DELTA_T = 70 / 86400; // земное время минус всемирное, сутки (2020-е годы)
const centuries = jd => (jd + DELTA_T - 2451545) / 36525;

/** Звёздное время Гринвича, градусы. */
export function sidereal(jd) {
  const d = jd - 2451545,
    T = d / 36525;
  return wrap(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T, 360);
}

/** Солнце: прямое восхождение, склонение и эклиптическая долгота, градусы. */
export function sun(jd) {
  const T = centuries(jd);
  const L = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * RAD;
  const C = (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  const node = (125.04 - 1934.136 * T) * RAD;
  const lon = (L + C - 0.00569 - 0.00478 * sin(node)) * RAD;
  const eps = (23.439291 - 0.0130042 * T + 0.00256 * cos(node)) * RAD;
  return {
    ra: wrap(atan2(cos(eps) * sin(lon), cos(lon)) / RAD, 360),
    dec: asin(sin(eps) * sin(lon)) / RAD,
    lon: wrap(lon / RAD, 360),
  };
}

// Главные члены ряда для Луны: [D, M, M', F, долгота ×1e-6°, расстояние ×1e-3 км]
const LON = [
  [0, 0, 1, 0, 6288774, -20905355],
  [2, 0, -1, 0, 1274027, -3699111],
  [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888],
  [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158],
  [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586],
  [0, 1, -1, 0, -40923, -129620],
  [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755],
  [2, 0, 0, -2, 15327, 10321],
  [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782],
  [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636],
  [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379],
  [1, 1, 0, 0, 4987, -16675],
  [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445],
  [4, 0, 0, 0, 3861, -11650],
  [2, 0, -3, 0, 3665, 14403],
];
const LAT = [
  [0, 0, 0, 1, 5128122],
  [0, 0, 1, 1, 280602],
  [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573],
  [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216],
  [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200],
  [2, 1, 0, -1, -3359],
  [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211],
  [2, -1, -1, -1, 2065],
  [0, 1, -1, -1, -1870],
  [4, 0, -1, -1, 1828],
  [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749],
  [0, 1, -1, 1, -1565],
  [1, 0, 0, 1, -1491],
];

/** Луна: координаты в градусах, расстояние в км. */
export function moon(jd) {
  const T = centuries(jd);
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T;
  const D = (297.8501921 + 445267.1114034 * T - 0.0018819 * T * T) * RAD;
  const M = (357.5291092 + 35999.0502909 * T - 0.0001536 * T * T) * RAD;
  const Mp = (134.9633964 + 477198.8675055 * T + 0.0087414 * T * T) * RAD;
  const F = (93.272095 + 483202.0175233 * T - 0.0036539 * T * T) * RAD;
  const E = 1 - 0.002516 * T;
  let sl = 0,
    sr = 0,
    sb = 0;
  for (const [d, m, p, f, l, r] of LON) {
    const a = d * D + m * M + p * Mp + f * F,
      k = m ? E : 1;
    sl += l * k * sin(a);
    sr += r * k * cos(a);
  }
  for (const [d, m, p, f, b] of LAT) sb += b * (m ? E : 1) * sin(d * D + m * M + p * Mp + f * F);
  const lon = (Lp + sl / 1e6) * RAD,
    lat = (sb / 1e6) * RAD,
    eps = (23.439291 - 0.0130042 * T) * RAD;
  return {
    ra: wrap(atan2(sin(lon) * cos(eps) - tan(lat) * sin(eps), cos(lon)) / RAD, 360),
    dec: asin(sin(lat) * cos(eps) + cos(lat) * sin(eps) * sin(lon)) / RAD,
    dist: 385000.56 + sr / 1e3,
    lon: wrap(lon / RAD, 360),
    lat: lat / RAD,
  };
}

/** Экваториальные координаты → высота и азимут (от севера по часовой стрелке), градусы. */
export function horizontal(ra, dec, jd, lat, lon) {
  const H = (sidereal(jd) + lon - ra) * RAD,
    d = dec * RAD,
    f = lat * RAD;
  const alt = asin(sin(f) * sin(d) + cos(f) * cos(d) * cos(H));
  const az = atan2(-cos(d) * sin(H), sin(d) * cos(f) - cos(d) * cos(H) * sin(f));
  return { alt: alt / RAD, az: wrap(az / RAD, 360) };
}

/** Геометрическая высота Солнца, градусы. */
export function sunAltitude(ms, lat, lon) {
  const jd = julian(ms),
    s = sun(jd);
  return horizontal(s.ra, s.dec, jd, lat, lon).alt;
}

/** Луна для наблюдателя: высота с учётом параллакса, азимут, доля освещённого диска, растёт ли. */
export function moonView(ms, lat, lon) {
  const jd = julian(ms),
    m = moon(jd),
    s = sun(jd),
    h = horizontal(m.ra, m.dec, jd, lat, lon);
  const parallax = asin(6378.14 / m.dist) / RAD;
  const elong = wrap(m.lon - s.lon, 360);
  const psi = Math.acos(cos(m.lat * RAD) * cos((m.lon - s.lon) * RAD));
  return {
    alt: h.alt - parallax * cos(h.alt * RAD),
    az: h.az,
    ra: m.ra,
    dec: m.dec,
    elong,
    lit: (1 - cos(psi)) / 2,
    waxing: elong < 180,
  };
}

/** Момент, когда высота Солнца пересекает h (деление пополам). */
function cross(a, b, h, lat, lon) {
  let fa = sunAltitude(a, lat, lon) - h;
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2,
      fm = sunAltitude(m, lat, lon) - h;
    if (fa < 0 === fm < 0) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return (a + b) / 2;
}

const EVENTS = { rise: -0.833, civil: -6, nautical: -12, astro: -18 };

/**
 * События суток от start (мс местной полуночи): рассветы, восход, полдень, закат.
 * Если Солнце не пересекает нужную высоту, поле равно null.
 */
export function sunDay(start, lat, lon) {
  const STEP = 10 * 6e4,
    N = 144,
    alt = [];
  for (let i = 0; i <= N; i++) alt.push(sunAltitude(start + i * STEP, lat, lon));
  const out = { maxAlt: -90, noon: start };
  alt.forEach((a, i) => {
    if (a > out.maxAlt) {
      out.maxAlt = a;
      out.noon = start + i * STEP;
    }
  });
  for (const [name, h] of Object.entries(EVENTS)) {
    let up = null,
      down = null;
    for (let i = 0; i < N; i++) {
      const a = alt[i] - h,
        b = alt[i + 1] - h;
      if (a < 0 && b >= 0 && up === null) up = cross(start + i * STEP, start + (i + 1) * STEP, h, lat, lon);
      if (a >= 0 && b < 0) down = cross(start + i * STEP, start + (i + 1) * STEP, h, lat, lon);
    }
    out[name] = [up, down];
  }
  return out;
}

// Освещённость под открытым небом по высоте Солнца: таблица USNO Circular 171.
const LUX = [
  [20, 3.74, 3.97, -4.07, 1.47],
  [5, 3.05, 13.28, -45.98, 64.33],
  [-0.8, 2.88, 22.26, -207.64, 1034.3],
  [-5, 2.88, 21.81, -258.11, -858.36],
  [-12, 2.7, 12.17, -431.69, -1899.83],
  [-18, 13.84, 262.72, 1447.42, 2797.93],
];
/** Освещённость на улице при ясном небе, люксы. */
export function daylightLux(alt) {
  const row = LUX.find(r => alt >= r[0]);
  if (!row) return 0.0006;
  const x = alt / 90;
  return 10 ** (row[1] + x * (row[2] + x * (row[3] + x * row[4])));
}

// Планеты: средние элементы орбит JPL («Approximate Positions of the Planets», 1800–2050).
// Большая полуось, эксцентриситет, наклон, средняя долгота, долгота перигелия, узел; вторая строка — изменение за век.
const ORBITS = {
  earth: [
    1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668,
    35999.37244981, 0.32327364, 0,
  ],
  mercury: [
    0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749,
    149472.67411175, 0.16047689, -0.12534081,
  ],
  venus: [
    0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889,
    58517.81538729, 0.00268329, -0.27769418,
  ],
  mars: [
    1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131,
    19140.30268499, 0.44441088, -0.29257343,
  ],
  jupiter: [
    5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714,
    3034.74612775, 0.21252668, 0.20469106,
  ],
  saturn: [
    9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609,
    1222.49362201, -0.41897216, -0.28867794,
  ],
};
function orbit(name, T) {
  // гелиоцентрические координаты в плоскости эклиптики J2000, а. е.
  const [a, e, I, L, p, N] = [0, 1, 2, 3, 4, 5].map(i => ORBITS[name][i] + ORBITS[name][i + 6] * T),
    M = wrap(L - p + 180, 360) - 180,
    w = (p - N) * RAD,
    n = N * RAD,
    k = I * RAD;
  let E = M * RAD + e * sin(M * RAD);
  for (let i = 0; i < 6; i++) E -= (E - e * sin(E) - M * RAD) / (1 - e * cos(E));
  const x = a * (cos(E) - e),
    y = a * Math.sqrt(1 - e * e) * sin(E);
  return [
    (cos(w) * cos(n) - sin(w) * sin(n) * cos(k)) * x + (-sin(w) * cos(n) - cos(w) * sin(n) * cos(k)) * y,
    (cos(w) * sin(n) + sin(w) * cos(n) * cos(k)) * x + (-sin(w) * sin(n) + cos(w) * cos(n) * cos(k)) * y,
    sin(w) * sin(k) * x + cos(w) * sin(k) * y,
  ];
}
/** Видимое положение планеты (на дату, с учётом времени хода света): { ra, dec } в градусах. */
export function planet(name, jd) {
  const T = (jd - 2451545) / 36525,
    s = orbit('earth', T);
  let q,
    d = 0;
  for (let i = 0; i < 2; i++) {
    const r = orbit(name, T - (d * 0.0057755) / 36525);
    q = r.map((v, j) => v - s[j]);
    d = Math.hypot(...q);
  }
  const lon = Math.atan2(q[1], q[0]) / RAD + 1.396971 * T,
    lat = asin(q[2] / d),
    eps = (23.43929 - 0.0130042 * T) * RAD,
    l = lon * RAD; // прецессия от J2000
  return {
    ra: wrap(Math.atan2(sin(l) * cos(eps) - Math.tan(lat) * sin(eps), cos(l)) / RAD, 360),
    dec: asin(sin(lat) * cos(eps) + cos(lat) * sin(eps) * sin(l)) / RAD,
    dist: d,
  };
}
