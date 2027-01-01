// Звуки без единого файла: река, дождь и ветер из шума, птицы из свиста, комуз из модели струны.
export const KINDS = [
  ['river', 'Река'],
  ['rain', 'Дождь'],
  ['wind', 'Ветер'],
  ['off', 'Тишина'],
];
const rnd = (a, b) => a + Math.random() * (b - a);

export class Sound {
  constructor() {
    const A = globalThis.AudioContext || globalThis.webkitAudioContext;
    this.ctx = A ? new A() : null;
    if (!this.ctx) return;
    this.out = this.ctx.createDynamicsCompressor();
    this.out.connect(this.gain(0.74, this.ctx.destination)); // запас, чтобы щипки не хрипели
    this.bed = this.gain(0);
    this.wake = this.gain(0);
  }
  gain(v, to = this.out) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  }
  /** Вызывать из нажатия: браузер не даёт звуку начаться самому. */
  async unlock() {
    if (!this.ctx) return false;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {
      /* старый iOS */
    }
    try {
      await Promise.race([this.ctx.resume(), new Promise(r => setTimeout(r, 900))]);
    } catch {
      return false;
    }
    return this.ctx.state === 'running';
  }
  ramp(node, v, sec) {
    const p = node.gain,
      t = this.ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(v, t + Math.max(0.05, sec));
  }

  buffer(sec, fill) {
    const r = this.ctx.sampleRate,
      b = this.ctx.createBuffer(1, Math.round(sec * r), r);
    fill(b.getChannelData(0), r);
    return b;
  }
  /** Шум, склеенный в бесшовное кольцо. */
  noise(sec, color) {
    return this.buffer(sec, (d, r) => {
      const n = d.length,
        x = Math.round(r * 0.5);
      let brown = 0,
        p0 = 0,
        p1 = 0,
        p2 = 0;
      const raw = new Float32Array(n + x);
      for (let i = 0; i < n + x; i++) {
        const w = Math.random() * 2 - 1;
        if (color === 'brown') {
          brown = (brown + 0.02 * w) / 1.02;
          raw[i] = brown * 3.2;
        } else {
          p0 = 0.99765 * p0 + w * 0.099046;
          p1 = 0.963 * p1 + w * 0.2965164;
          p2 = 0.57 * p2 + w * 1.0526913;
          raw[i] = (p0 + p1 + p2 + w * 0.1848) * 0.16;
        }
      }
      for (let i = 0; i < n; i++) d[i] = i < x ? raw[i] * (i / x) + raw[n + i] * (1 - i / x) : raw[i];
    });
  }
  loop(buf, filters, vol, lfo) {
    const c = this.ctx,
      s = c.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    let n = s;
    for (const [type, f, q] of filters) {
      const k = c.createBiquadFilter();
      k.type = type;
      k.frequency.value = f;
      k.Q.value = q;
      n.connect(k);
      n = k;
      if (lfo?.filter && type === 'bandpass') {
        const o = c.createOscillator(),
          g = c.createGain();
        o.frequency.value = lfo.rate;
        g.gain.value = lfo.filter;
        o.connect(g);
        g.connect(k.frequency);
        o.start();
        this.live.push(o);
      }
    }
    const g = this.gain(vol, this.bed);
    n.connect(g);
    if (lfo?.depth) {
      const o = c.createOscillator(),
        a = c.createGain();
      o.frequency.value = lfo.rate * 0.7;
      a.gain.value = vol * lfo.depth;
      o.connect(a);
      a.connect(g.gain);
      o.start();
      this.live.push(o);
    }
    s.start(0, Math.random() * buf.duration);
    this.live.push(s);
  }
  /** Включает фоновый звук сна. */
  play(kind, volume = 0.5) {
    if (!this.ctx) return;
    this.hush(0.4);
    if (kind === 'off') return;
    this.live = [];
    const pink = this.noise(7, 'pink');
    if (kind === 'river') {
      this.loop(pink, [['bandpass', 420, 0.6]], 0.9, { rate: 0.13, filter: 120, depth: 0.25 });
      this.loop(
        this.noise(5, 'pink'),
        [
          ['highpass', 900, 0.5],
          ['lowpass', 3800, 0.5],
        ],
        0.3,
        { rate: 0.31, depth: 0.35 },
      );
      this.loop(this.noise(9, 'brown'), [['lowpass', 260, 0.4]], 0.35);
    }
    if (kind === 'rain') {
      this.loop(
        pink,
        [
          ['highpass', 1100, 0.3],
          ['lowpass', 7000, 0.4],
        ],
        0.65,
        { rate: 0.07, depth: 0.2 },
      );
      this.loop(this.drops(), [['bandpass', 2600, 1.1]], 0.9);
      this.loop(this.noise(8, 'brown'), [['lowpass', 320, 0.3]], 0.25);
    }
    if (kind === 'wind') {
      this.loop(this.noise(11, 'brown'), [['bandpass', 330, 1.4]], 1.5, { rate: 0.09, filter: 190, depth: 0.5 });
      this.loop(pink, [['bandpass', 760, 2.5]], 0.3, { rate: 0.05, filter: 320, depth: 0.8 });
    }
    this.ramp(this.bed, volume, 3);
  }
  drops() {
    return this.buffer(6, (d, r) => {
      for (let k = 0; k < 420; k++) {
        const at = Math.floor(Math.random() * (d.length - 900)),
          f = rnd(900, 3600),
          v = rnd(0.05, 0.5) ** 2 * 2;
        for (let i = 0; i < 700; i++) d[at + i] += Math.sin((2 * Math.PI * f * i) / r) * Math.exp(-i / 90) * v;
      }
    });
  }
  hush(sec = 2) {
    if (!this.ctx) return;
    const old = this.live || [];
    this.live = [];
    this.ramp(this.bed, 0, sec);
    setTimeout(
      () =>
        old.forEach(n => {
          try {
            n.stop();
          } catch {
            /* уже */
          }
        }),
      sec * 1000 + 100,
    );
  }
  fade(sec) {
    if (this.ctx) {
      this.ramp(this.bed, 0, sec);
    }
  }

  /** Одна птичья фраза. */
  chirp(at, base, pan, vol) {
    const c = this.ctx,
      p = c.createStereoPanner ? c.createStereoPanner() : null,
      g = this.gain(1, p || this.wake);
    if (p) {
      p.pan.value = pan;
      p.connect(this.wake);
    }
    const n = Math.floor(rnd(2, 7)),
      up = Math.random() < 0.5;
    let t = at;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(),
        e = c.createGain(),
        len = rnd(0.05, 0.16),
        f = base * rnd(0.88, 1.18);
      o.frequency.setValueAtTime(f * (up ? 0.8 : 1.25), t);
      o.frequency.exponentialRampToValueAtTime(f * (up ? 1.3 : 0.82), t + len);
      e.gain.setValueAtTime(0.0001, t);
      e.gain.exponentialRampToValueAtTime(vol, t + len * 0.3);
      e.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(e);
      e.connect(g);
      o.start(t);
      o.stop(t + len + 0.02);
      t += len + rnd(0.02, 0.12);
    }
  }
  /** Струна по Карплусу — Стронгу: щепок шума бегает по кольцу и мягко гаснет. */
  string(freq) {
    return (
      (this.strings ??= new Map()).get(freq) ||
      (() => {
        const b = this.buffer(2.6, (d, r) => {
          const n = Math.round(r / freq - 0.5),
            ring = new Float32Array(n);
          for (let i = 0; i < n; i++) ring[i] = (Math.random() * 2 - 1) * (1 - (0.5 * i) / n);
          let prev = 0;
          for (let i = 0; i < d.length; i++) {
            const k = i % n,
              v = ring[k];
            prev = ring[k] = 0.4985 * (v + prev);
            d[i] = v * Math.min(1, i / 40);
          }
        });
        this.strings.set(freq, b);
        return b;
      })()
    );
  }
  pluck(at, freq, vol) {
    const s = this.ctx.createBufferSource(),
      f = this.ctx.createBiquadFilter(),
      g = this.gain(vol, this.wake);
    s.buffer = this.string(freq);
    f.type = 'peaking';
    f.frequency.value = 480;
    f.gain.value = 6;
    s.connect(f);
    f.connect(g);
    s.start(at);
  }
  /** Наигрыш на три струны: средняя ведёт, крайние гудят. Мотив свой, не народный. */
  komuz(at, vol) {
    const D = 146.83,
      A = 220,
      scale = [220, 246.94, 293.66, 329.63, 369.99, 440, 493.88],
      tune = [0, 2, 3, 2, 4, 3, 2, 0, 1, 2, 3, 5, 4, 3, 2, 2];
    tune.forEach((k, i) => {
      const t = at + i * 0.3 + (i % 2 ? 0.03 : 0);
      this.pluck(t, scale[k], vol);
      if (i % 2 === 0) {
        this.pluck(t + 0.012, D, vol * 0.55);
        this.pluck(t + 0.024, A, vol * 0.4);
      }
    });
    return tune.length * 0.3;
  }
  /** Будильник: сначала птицы, через полминуты вступает комуз; громкость растёт минуту. */
  alarm({ quick = false } = {}) {
    if (!this.ctx) return;
    this.hush(4);
    const t0 = this.ctx.currentTime,
      from = quick ? 3 : 25,
      g = this.wake.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.35, t0);
    g.linearRampToValueAtTime(2.6, t0 + (quick ? 8 : 60));
    let bird = t0 + 0.3,
      song = t0 + from;
    const tick = () => {
      const now = this.ctx.currentTime;
      while (bird < now + 1.5) {
        this.chirp(bird, rnd(2300, 4300), rnd(-0.8, 0.8), rnd(0.14, 0.34));
        bird += rnd(0.25, 1.3);
      }
      while (song < now + 1.5) song += this.komuz(song, 0.9) + 1.6;
    };
    clearInterval(this.timer);
    tick();
    this.timer = setInterval(tick, 500);
  }
  quiet(sec = 1.2) {
    clearInterval(this.timer);
    if (this.ctx) {
      this.ramp(this.wake, 0, sec);
      this.hush(sec);
    }
  }
  /** Тихие птицы во время рассвета, до звонка. */
  morning(level) {
    if (!this.ctx) return;
    this.wake.gain.value = Math.max(this.wake.gain.value, 0.25);
    if (Math.random() < level)
      this.chirp(this.ctx.currentTime + 0.1, rnd(2400, 4200), rnd(-0.9, 0.9), 0.02 + 0.05 * level);
  }
  tap(k = 0) {
    if (this.ctx?.state === 'running') {
      this.wake.gain.value = Math.max(0.5, this.wake.gain.value);
      this.pluck(this.ctx.currentTime, [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26, 739.99][k % 8], 0.5);
    }
  }
}
