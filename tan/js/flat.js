// Запасная картина без WebGL: те же высоты и те же цвета неба, только плоские силуэты.
import { skyColor } from './sky.js';
import { SHORE, skyY } from './shape.js';

export class Flat {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.view = { t0: -6, span: 30 };
    this.look = { rise: 1, tall: 0.44, moon: null, sun: 12 };
    this.ready = true;
  }
  setTerrain() {}
  setStars(list) {
    this.list = list;
  }
  touch() {}
  setCurve(t0, t1, n, data) {
    this.range = [t0, t1, n, data];
  }
  resize(w, h, dpr) {
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }
  get(t, k) {
    const [a, b, n, d] = this.range,
      i = Math.max(0, Math.min(n - 1, Math.round(((t - a) / (b - a)) * n - 0.5)));
    return d[i * 4 + k];
  }
  render() {
    if (!this.range) return;
    const { g, view: v, look: k } = this,
      W = this.canvas.width,
      H = this.canvas.height,
      T = x => v.t0 + (x / W) * v.span,
      water = H * (1 - SHORE),
      step = Math.max(2, Math.round(W / 220));
    for (let x = 0; x < W; x += step) {
      const alt = this.get(T(x + step / 2), 2) * 90,
        a = alt * (0.46 + 0.54 * Math.min(1, Math.abs(alt) / 30)),
        s = g.createLinearGradient(0, 0, 0, water);
      for (const q of [0, 0.5, 0.8, 1]) s.addColorStop(q, skyColor(a, 1 - q));
      g.fillStyle = s;
      g.fillRect(x, 0, step + 1, water);
    }
    g.fillStyle = '#fff';
    for (let i = 0; i < (this.list?.length || 0); i += 5) {
      const x = this.list[i] * W,
        y = H * (1 - this.list[i + 1]);
      if (y < water && this.get(T(x), 2) * 90 < -9) {
        g.globalAlpha = this.list[i + 4];
        g.fillRect(x, y, this.list[i + 2], this.list[i + 2]);
      }
    }
    g.globalAlpha = 1;
    const ball = (t, y, r, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(((t - v.t0) / v.span) * W, H * (1 - y), r * H, 0, 7);
      g.fill();
    };
    if (k.moon) ball(k.moon.t, k.moon.y, 0.02, '#f3efdf');
    const sa = this.get(k.sun, 2) * 90;
    if (sa > 0) ball(k.sun, skyY(sa, k.tall), 0.022, '#fff6de');
    for (const [q, c] of [
      [0.72, '#2b4a63'],
      [1, '#14303f'],
    ]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, water);
      for (let x = 0; x <= W; x += step) {
        const t = T(x),
          e = this.get(t, 0) * k.rise,
          n = 0.9 + 0.1 * Math.sin(t * 2.1 + q * 5) * Math.sin(t * 0.77 + q) + (q < 1 ? 0.06 : 0) * Math.sin(t * 3.3);
        g.lineTo(x, water - e * k.tall * H * q * n);
      }
      g.lineTo(W, water);
      g.fill();
    }
    const s = g.createLinearGradient(0, water, 0, H);
    s.addColorStop(0, '#16465a');
    s.addColorStop(1, '#0a2530');
    g.fillStyle = s;
    g.fillRect(0, water, W, H - water);
  }
}
