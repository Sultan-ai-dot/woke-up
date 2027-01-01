// Рельеф хребта: шум, затем капельная эрозия. Вода сама прорезает ущелья.
// Результат — бесшовная по X карта: [высота, наклон по x, наклон по z, затенённость].

export const W = 1024,
  H = 256,
  PERIOD = 2; // PERIOD: сколько высот экрана занимает вся карта по ширине

function random(seed) {
  // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Градиентный шум, периодический по x с периодом px ячеек. */
function makeNoise(rnd) {
  const p = new Uint8Array(512),
    g = new Float32Array(512),
    a = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  for (let i = 0; i < 512; i++) p[i] = a[i & 255];
  for (let i = 0; i < 256; i++) {
    const t = rnd() * 2 * Math.PI;
    g[i * 2] = Math.cos(t);
    g[i * 2 + 1] = Math.sin(t);
  }
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10),
    d = (c, r, du, dv) => {
      const k = p[p[c & 255] + r];
      return g[k * 2] * du + g[k * 2 + 1] * dv;
    };
  return (x, y, px) => {
    const X = Math.floor(x),
      Y = Math.floor(y),
      u = x - X,
      v = y - Y,
      a0 = ((X % px) + px) % px,
      a1 = (a0 + 1) % px,
      y0 = Y & 255,
      y1 = (Y + 1) & 255,
      s = fade(u);
    const n0 = d(a0, y0, u, v),
      n2 = d(a0, y1, u, v - 1),
      q = n0 + (d(a1, y0, u - 1, v) - n0) * s;
    return (q + (n2 + (d(a1, y1, u - 1, v - 1) - n2) * s - q) * fade(v)) * 1.5;
  };
}

/** Капли катятся вниз, уносят породу с круч и бросают её в долинах. */
function* erode(h, w, d, rnd, drops, life, force) {
  const M = w - 1;
  for (let n = 0; n < drops; n++) {
    if (n % 1500 === 1499) yield;
    let x = rnd() * w,
      z = (0.1 + 0.88 * rnd()) * (d - 2),
      dx = 0,
      dz = 0,
      speed = 1,
      water = 1,
      load = 0;
    for (let k = 0; k < life; k++) {
      const X = x | 0,
        Z = z | 0,
        u = x - X,
        v = z - Z,
        i0 = Z * w + (X & M),
        i1 = Z * w + ((X + 1) & M),
        a = h[i0],
        b = h[i1],
        c = h[i0 + w],
        e = h[i1 + w];
      const gx = (b - a) * (1 - v) + (e - c) * v,
        gz = (c - a) * (1 - u) + (e - b) * u,
        old = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
      dx = dx * 0.07 - gx * 0.93;
      dz = dz * 0.07 - gz * 0.93;
      const l = Math.sqrt(dx * dx + dz * dz);
      if (l < 1e-7) break;
      dx /= l;
      dz /= l;
      x = (x + dx + w) % w;
      z += dz;
      if (z < 1 || z >= d - 2) break;
      const X2 = x | 0,
        Z2 = z | 0,
        u2 = x - X2,
        v2 = z - Z2,
        j0 = Z2 * w + (X2 & M),
        j1 = Z2 * w + ((X2 + 1) & M);
      const dh =
          h[j0] * (1 - u2) * (1 - v2) + h[j1] * u2 * (1 - v2) + h[j0 + w] * (1 - u2) * v2 + h[j1 + w] * u2 * v2 - old,
        cap = Math.max(-dh * speed * water * 5, 0.008);
      if (load > cap || dh > 0) {
        const q = dh > 0 ? Math.min(dh, load) : (load - cap) * 0.3;
        load -= q;
        h[i0] += q * (1 - u) * (1 - v);
        h[i1] += q * u * (1 - v);
        h[i0 + w] += q * (1 - u) * v;
        h[i1 + w] += q * u * v;
      } else {
        const take = Math.min((cap - load) * force, -dh);
        load += take;
        for (let j = -1; j <= 2; j++) {
          const q = Z + j;
          if (q < 0 || q >= d) continue;
          for (let i = -1; i <= 2; i++) {
            const r = 1.9 - Math.sqrt((i - u) * (i - u) + (j - v) * (j - v));
            if (r > 0) h[q * w + ((X + i) & M)] -= (take * r) / 11.3;
          }
        }
      }
      speed = Math.sqrt(Math.max(0.01, speed * speed - dh * 4));
      water *= 0.985;
    }
  }
}
/** Осыпи: слишком крутой склон сползает, и вместо игл остаются вершины. */
function settle(h, w, d, limit, rounds) {
  for (let r = 0; r < rounds; r++)
    for (let z = 0; z < d - 1; z++)
      for (let x = 0; x < w; x++) {
        const i = z * w + x;
        for (const j of [z * w + ((x + 1) & (w - 1)), i + w]) {
          const q = h[i] - h[j],
            over = Math.abs(q) - limit;
          if (over > 0) {
            const m = Math.sign(q) * over * 0.25;
            h[i] -= m;
            h[j] += m;
          }
        }
      }
}

/** Строит карту кусками: между yield можно отдать управление странице. Итог — Float32Array W×H×4. */
export function* steps(seed = 27) {
  const rnd = random(seed),
    noise = makeNoise(rnd),
    w = W / 2,
    d = H / 2,
    TALL = 44;
  let h = new Float32Array(w * d);
  for (let z = 0; z < d; z++) {
    if (z % 32 === 31) yield;
    for (let x = 0; x < w; x++) {
      const X = (x / w) * 8,
        Z = (z / d) * 2,
        wx = noise(X + 7, Z + 3, 8) * 0.45,
        wz = noise(X + 3, Z + 9, 8) * 0.3;
      let f = 1,
        a = 0.6,
        r = 0,
        carry = 1;
      for (let o = 0; o < 4; o++) {
        let n = Math.max(0, 1 - Math.abs(noise((X + wx) * f, (Z + wz) * f + o * 13, 8 * f)) * 1.5);
        n *= n;
        r += n * a * carry;
        carry = Math.min(1, n * 1.5);
        f *= 2;
        a *= 0.46;
      }
      const crest = 0.74 + 0.2 * noise(X / 2, 1.7, 4),
        s = z / d,
        slope = s < crest ? s / crest : 1 - 1.5 * (s - crest);
      h[z * w + x] = TALL * slope * (0.4 + 0.66 * r);
    }
  }
  yield* erode(h, w, d, rnd, 16000, 44, 0.34);
  settle(h, w, d, 0.62, 5);
  yield;
  // Вдвое подробнее: дорисовываем мелкие овраги
  const big = new Float32Array(W * H);
  for (let z = 0; z < H; z++)
    for (let x = 0; x < W; x++) {
      const u = x / 2,
        v = Math.min(d - 1.001, z / 2),
        X = u | 0,
        Z = v | 0,
        p = u - X,
        q = v - Z,
        a = h[Z * w + X],
        b = h[Z * w + ((X + 1) & (w - 1))],
        c = h[(Z + 1) * w + X],
        e = h[(Z + 1) * w + ((X + 1) & (w - 1))];
      big[z * W + x] =
        2 * ((a + (b - a) * p) * (1 - q) + (c + (e - c) * p) * q) +
        1.1 * Math.min(1, z / 60) * noise((x / W) * 64, (z / H) * 16, 64);
    }
  h = big;
  yield;
  yield* erode(h, W, H, rnd, 15000, 30, 0.3);
  settle(h, W, H, 0.75, 2);
  yield;
  // Вершины касаются верхней границы: она и есть график
  const top = new Float32Array(W),
    near = new Float32Array(W),
    env = new Float32Array(W),
    soft = new Float32Array(W),
    R = 46;
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) top[x] = Math.max(top[x], h[z * W + x]);
  for (let x = 0; x < W; x++) {
    let m = 0,
      s = 0;
    for (let i = -R; i <= R; i++) m = Math.max(m, top[(x + i) & (W - 1)]);
    for (let i = -9; i <= 9; i++) s += top[(x + i) & (W - 1)];
    env[x] = m;
    near[x] = s / 19;
  }
  for (let x = 0; x < W; x++) {
    let m = 0;
    for (let i = -R; i <= R; i++) m += env[(x + i) & (W - 1)];
    soft[x] = (0.66 * m) / (2 * R + 1) + 0.34 * near[x];
  }
  const out = new Float32Array(W * H * 4),
    at = (x, z) => h[Math.max(0, Math.min(H - 1, z)) * W + (x & (W - 1))] / soft[x & (W - 1)],
    dx = PERIOD / W,
    dz = 0.6 / H;
  for (let z = 0; z < H; z++) {
    if (z % 48 === 47) yield;
    for (let x = 0; x < W; x++) {
      const k = (z * W + x) * 4,
        c = at(x, z),
        blur =
          (at(x - 6, z) +
            at(x + 6, z) +
            at(x, z - 6) +
            at(x, z + 6) +
            at(x - 4, z - 4) +
            at(x + 4, z + 4) +
            at(x - 4, z + 4) +
            at(x + 4, z - 4)) /
          8;
      out[k] = Math.max(0, c);
      out[k + 1] = (at(x + 2, z) - at(x - 2, z)) / (4 * dx);
      out[k + 2] = (at(x, z + 2) - at(x, z - 2)) / (4 * dz);
      out[k + 3] = Math.max(0, Math.min(1, 0.55 + (c - blur) * 8));
    }
  }
  return out;
}
export function build(seed) {
  const it = steps(seed);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}
