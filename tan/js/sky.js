// Цвет неба по высоте Солнца. Опорные цвета подобраны вручную, между ними — плавный переход в OkLab.
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255);
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4),
  enc = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function lab(s) {
  const [r, g, b] = hex(s).map(lin),
    l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b),
    m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b),
    q = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [
    0.2105 * l + 0.7936 * m - 0.0041 * q,
    1.978 * l - 2.4286 * m + 0.4506 * q,
    0.0259 * l + 0.7828 * m - 0.8087 * q,
  ];
}
function rgb([L, a, b]) {
  const l = (L + 0.3963 * a + 0.2158 * b) ** 3,
    m = (L - 0.1056 * a - 0.0639 * b) ** 3,
    s = (L - 0.0895 * a - 1.2915 * b) ** 3;
  return [
    4.0767 * l - 3.3077 * m + 0.231 * s,
    -1.2684 * l + 2.6098 * m - 0.3413 * s,
    -0.0042 * l - 0.7034 * m + 1.7076 * s,
  ].map(c => enc(Math.max(0, Math.min(1, c))));
}
// Высота Солнца, °; рассеянный свет; прямой свет; небо: у горизонта, ниже середины, середина, зенит
const KEYS = [
  [-20, '#0a1526', '#5a2a18', '#17384f', '#112a43', '#0a1a33', '#050d20'],
  [-12, '#13253f', '#7a3318', '#2b5470', '#1c3d5f', '#102848', '#07122b'],
  [-7, '#2c3c62', '#c34d22', '#b87a76', '#5f5b83', '#263a6c', '#0c1c40'],
  [-3, '#565c86', '#ff6a35', '#ff9a62', '#c67c86', '#4e5690', '#132b58'],
  [0, '#7c82a6', '#ff8a4a', '#ffb570', '#e79c8b', '#6d78ad', '#193c6e'],
  [4, '#95a6c6', '#ffb877', '#ffdba2', '#dcc5b2', '#7ba0cc', '#1e4b82'],
  [10, '#a4bfda', '#ffdba8', '#eef0dc', '#b9d5e1', '#69a4d6', '#21578f'],
  [25, '#a9c8e2', '#fff0d4', '#d6ebf1', '#a3cfe8', '#5699d3', '#1f5590'],
  [60, '#a9c8e2', '#fff7e6', '#cfe8f3', '#98c9e8', '#488fd0', '#1b4f8b'],
].map(([a, ...c]) => [a, ...c.map(lab)]);
const LEVEL = [0, 0.26, 0.58, 1]; // на каких долях высоты стоят четыре цвета неба
const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
function at(alt, col) {
  const a = Math.max(-20, Math.min(59.99, alt)),
    i = KEYS.findIndex((k, n) => a >= k[0] && a < KEYS[n + 1][0]);
  return mix(KEYS[i][col], KEYS[i + 1][col], (a - KEYS[i][0]) / (KEYS[i + 1][0] - KEYS[i][0]));
}
const sky = (alt, h) => {
  const x = Math.max(0, Math.min(1, h)),
    i = x < LEVEL[1] ? 0 : x < LEVEL[2] ? 1 : 2;
  return mix(at(alt, 3 + i), at(alt, 4 + i), (x - LEVEL[i]) / (LEVEL[i + 1] - LEVEL[i]));
};
const css = c =>
  `rgb(${rgb(c)
    .map(v => Math.round(v * 255))
    .join(' ')})`;
/** Цвет неба: alt — высота Солнца, h — от 0 (горизонт) до 1 (зенит). */
export const skyColor = (alt, h) => css(sky(alt, h));
export const sunColor = alt => css(at(alt, 2));

export const W = 96,
  H = 50; // строка 0 — рассеянный свет, 1 — прямой, 2…49 — небо от зенита к горизонту
export function texture() {
  const out = new Uint8Array(W * H * 3);
  for (let x = 0; x < W; x++) {
    const alt = -20 + 80 * (x / (W - 1)) ** 1.6;
    for (let y = 0; y < H; y++)
      out.set(
        rgb(y < 2 ? at(alt, 1 + y) : sky(alt, 1 - (y - 2) / (H - 3))).map(v => Math.round(v * 255)),
        (y * W + x) * 3,
      );
  }
  return out;
}
