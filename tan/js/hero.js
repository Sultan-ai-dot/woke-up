// Картина дня с разметкой: линия ясности, часы, луна и солнце, которые можно двигать.
import { Scene } from './scene.js';
import { Flat } from './flat.js';
import { SHORE, tallFor, skyY } from './shape.js';
import { steps } from './terrain.js';
import { buildCurve, season } from './picture.js';
import { transits } from './heaven.js';
import { sunAltitude, moonView } from './astro.js';
import { HOUR, clock, snap, span as long, weekday, addDays } from './time.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'),
  ease = t => 1 - (1 - t) ** 3,
  FROM = -38,
  TO = 62; // часы вокруг сегодняшней полуночи, на которые хватает расчёта
const $ = (r, s) => r.querySelector(s);

export class Hero {
  /** onmove({ which: 'bed' | 'wake', value, done }) — палец двигает луну или солнце; onswipe(1 | −1) — листает дни. */
  constructor(root, onmove, onswipe) {
    this.root = root;
    this.canvas = $(root, 'canvas');
    this.svg = $(root, 'svg');
    this.knobs = { bed: $(root, '[data-knob=bed]'), wake: $(root, '[data-knob=wake]') };
    this.label = $(root, '.slept');
    this.onmove = onmove;
    try {
      this.scene = new Scene(this.canvas);
      this.scene.onrestore = () => this.paint(true);
    } catch {
      const c = this.canvas.cloneNode();
      this.canvas.replaceWith(c);
      this.canvas = c;
      this.scene = new Flat(c);
      this.flat = true;
    }
    this.scene.look.rise = this.flat ? 1 : 0;
    this.scale = 1;
    this.t0 = null;
    this.seen = true;
    new ResizeObserver(() => this.resize()).observe(root);
    new IntersectionObserver(e => {
      this.seen = e[0].isIntersecting;
      this.loop();
    }).observe(root);
    document.addEventListener('visibilitychange', () => this.loop());
    calm.addEventListener?.('change', () => this.loop());
    for (const [which, el] of Object.entries(this.knobs)) this.grab(el, which);
    root.addEventListener('pointermove', e => e.pointerType === 'mouse' && !this.drag && this.point(e));
    root.addEventListener('pointerleave', () => this.cursorAt(null));
    root.addEventListener('click', e => {
      if (!e.target.closest('button,a,h1,p,.knob') && e.timeStamp - (this.swiped ?? -1e3) > 400)
        this.flash(this.time(e.clientX - root.getBoundingClientRect().left));
    });
    let down = null;
    root.addEventListener('pointerdown', e => {
      down = e.target.closest('.knob,button') ? null : e;
    });
    root.addEventListener('pointerup', e => {
      if (!down) return;
      const dx = e.clientX - down.clientX,
        dy = e.clientY - down.clientY;
      down = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > 2 * Math.abs(dy)) {
        this.swiped = e.timeStamp;
        onswipe(dx < 0 ? 1 : -1);
      }
    });
    if (this.flat) this.root.classList.add('ready');
    else this.grow();
  }
  get width() {
    return this.root.clientWidth;
  }
  get height() {
    return this.root.clientHeight;
  }
  spanFor() {
    return Math.max(28.5, Math.min(46, this.width / 15));
  }
  x(t) {
    return ((t - this.scene.view.t0) / this.scene.view.span) * this.width;
  }
  time(px) {
    return this.scene.view.t0 + (px / this.width) * this.scene.view.span;
  }
  resize() {
    if (!this.width) return;
    const w = this.width,
      dpr = Math.min(2.5, devicePixelRatio || 1) * this.scale;
    this.scene.resize(w, this.height, dpr);
    this.scene.view.span = this.spanFor();
    this.scene.look.tall = tallFor(this.height, $(this.root, '.say').offsetTop + 122);
    if (this.day) {
      this.lights();
      this.t0 = this.home();
      this.scene.view.t0 = this.t0;
      this.stars();
    }
    this.paint(true);
  }
  home(d = this.focus) {
    return d * 24 + 8.1 - this.scene.view.span / 2;
  }

  /** Рельеф считается кусочками, чтобы страница не замирала; потом горы вырастают из воды. */
  grow() {
    const it = steps();
    const run = () => {
      const t = performance.now();
      for (;;) {
        const r = it.next();
        if (r.done) {
          this.scene.setTerrain(r.value);
          this.root.classList.add('ready');
          this.lift();
          return;
        }
        if (performance.now() - t > 9) break;
      }
      setTimeout(run);
    };
    setTimeout(run, 30);
  }
  lift(ms = 1700) {
    if (this.flat) return;
    this.loop();
    if (calm.matches) {
      this.scene.look.rise = 1;
      return this.paint(true);
    }
    const t0 = performance.now(),
      f = now => {
        const k = Math.min(1, Math.max(0, now - t0) / ms);
        this.scene.look.rise = ease(k);
        this.paint(true);
        if (k < 1) requestAnimationFrame(f);
      };
    requestAnimationFrame(f);
  }

  /** day — из day.js; focus — 0 сегодня, 1 завтра; night — { bed, wake } выбранной ночи в часах от day.day0. */
  show(day, focus, night, marks) {
    const changed = !this.day || this.day.day0 !== day.day0 || this.day.place !== day.place,
      moved = this.focus !== undefined && this.focus !== focus;
    this.day = day;
    this.night = night;
    this.marks = marks || [];
    if (changed) {
      const memo = f => {
          const m = new Map();
          return t => {
            const k = Math.round(t * 12);
            if (!m.has(k)) m.set(k, f(k / 12));
            return m.get(k);
          };
        },
        { lat, lon } = day.place,
        at = t => day.day0 + t * HOUR;
      this.alt = memo(t => sunAltitude(at(t), lat, lon));
      this.moonlight = memo(t => {
        const m = moonView(at(t), lat, lon);
        return m.lit * Math.max(0, Math.min(1, m.alt / 25));
      });
      Object.assign(this.scene.look, season(new Date(day.day0), lat));
    }
    this.focus = focus;
    if (!this.width) return;
    if (this.t0 === null) {
      this.scene.view.span = this.spanFor();
      this.t0 = this.scene.view.t0 = this.home();
      this.stars();
    }
    const c = buildCurve({
      from: FROM,
      to: TO,
      clarity: day.clarity,
      sleeps: day.sleeps,
      sunAlt: this.alt,
      noon: day.suns[1].noon,
      moonlight: this.moonlight,
    });
    this.curve = c;
    this.scene.setCurve(c.from, c.to, c.n, c.data);
    this.lights();
    if (moved || changed) this.pan();
    this.paint(true);
    this.loop();
  }
  lights() {
    // ведущее солнце и луна выбранных суток
    const s = this.day.suns[this.focus + 1],
      now = this.day.now;
    this.scene.look.sun = this.focus === 0 && now > (s.rise ?? 99) && now < (s.set ?? -99) ? now : s.noon;
    let best = null;
    for (let t = this.home() + 1; t < this.home() + this.scene.view.span - 1; t += 0.5) {
      const m = moonView(this.day.day0 + t * HOUR, this.day.place.lat, this.day.place.lon),
        score = m.alt - Math.max(0, this.alt(t) + 6) * 4;
      if (m.alt > 6 && (!best || score > best.score)) best = { ...m, t, score };
    } // лучше в тёмном небе
    const south = this.day.place.lat < 0 ? -1 : 1;
    this.scene.look.moon =
      best && best.alt > 6 && best.lit > 0.015
        ? {
            t: best.t,
            y: skyY(best.alt, this.scene.look.tall),
            lit: best.lit,
            angle: Math.acos(1 - 2 * best.lit),
            dx: (best.waxing ? 0.95 : -0.95) * south,
            dy: -0.3,
          }
        : null;
  }
  stars() {
    this.scene.setStars(
      transits({
        day0: this.day.day0,
        lat: this.day.place.lat,
        lon: this.day.place.lon,
        view: this.scene.view,
        sky: [SHORE, 1],
      }),
    );
  }
  pan() {
    const a = this.scene.view.t0,
      b = this.home();
    if (Math.abs(a - b) < 0.01) return;
    const ms = calm.matches ? 1 : 750,
      t0 = performance.now(),
      id = (this.panning = {});
    const f = now => {
      if (this.panning !== id) return;
      const k = Math.min(1, Math.max(0, now - t0) / ms),
        e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      this.scene.view.t0 = this.t0 = a + (b - a) * e;
      this.stars();
      this.paint(true);
      if (k < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }

  paint(world) {
    if (world) {
      this.scene.touch();
      this.overlay();
    }
    if (this.queued) return;
    this.queued = requestAnimationFrame(now => {
      this.queued = 0;
      this.scene.render(now / 1000);
    });
  }
  /** Рябь и мерцание: около 30 кадров в секунду и только пока картина видна. */
  loop() {
    if (this.spinning || this.flat || !this.scene.ready) return;
    let last = 0,
      slow = 0;
    const f = now => {
      if (!this.seen || document.hidden || calm.matches) {
        this.spinning = false;
        return;
      }
      requestAnimationFrame(f);
      if (now - last < 31) return;
      if (last && now - last > 70 && now - last < 1000) slow++;
      else slow = Math.max(0, slow - 0.2);
      last = now;
      if (slow > 12 && this.scale > 0.45) {
        slow = 0;
        this.scale *= 0.75;
        this.resize();
      }
      this.scene.render(now / 1000);
    };
    this.spinning = true;
    requestAnimationFrame(f);
  }

  overlay() {
    if (!this.curve || !this.width) return;
    const W = this.width,
      H = this.height,
      { t0, span } = this.scene.view,
      { tall, rise } = this.scene.look,
      y = t => H * (1 - SHORE - tall * this.curve.height(t) * rise),
      sea = H * (1 - SHORE);
    let s = '';
    const awake = [];
    let from = -99;
    for (const [b, w] of this.day.sleeps) {
      awake.push([from, b]);
      from = w;
    }
    awake.push([from, 99]);
    for (const [a, b] of awake) {
      const p = [];
      for (let t = Math.max(a, t0 - 0.2); t <= Math.min(b, t0 + span + 0.2); t += 0.125)
        p.push(`${this.x(t).toFixed(1)} ${(y(t) - 3).toFixed(1)}`);
      if (p.length > 1) s += `<polyline class="ridge" points="${p.join(',')}"/>`;
    }
    for (let h = Math.ceil(t0 / 3) * 3; h < t0 + span; h += 3) {
      const x = this.x(h);
      if (x < 12 || x > W - 12) continue;
      const mid = ((h % 24) + 24) % 24 === 0;
      s += `<text class="hour${mid ? ' mid' : ''}" x="${x}" y="${H - 12}">${mid ? weekday(addDays(this.day.today, h / 24)) : ((h % 24) + 24) % 24}</text>`;
    }
    const n = this.day.now;
    if (n > t0 && n < t0 + span) {
      const x = this.x(n),
        near = [this.night.bed, this.night.wake].some(k => Math.abs(this.x(k) - x) < 56),
        top = sea + (near ? 60 : 2);
      if (top < H - 50)
        // на низком экране рядом с подписью луны или солнца для слова нет места
        s += `<path class="now" d="M${x} ${top}V${H - 46}"/><text class="hour now" x="${Math.max(30, Math.min(W - 30, x))}" y="${H - 32}">сейчас</text>`;
    }
    for (const m of this.marks) {
      const x = this.x(m.t);
      if (x > 14 && x < W - 14)
        s += `<circle class="dot" cx="${x}" cy="${y(m.t) - 3}" r="3.5"/><text class="value" x="${x}" y="${y(m.t) - 13}">${Math.round(m.v)}</text>`;
    }
    if (this.cursor != null) {
      const t = this.cursor,
        x = this.x(t),
        sleep = this.day.sleeps.some(([b, w]) => t > b && t < w),
        text = sleep ? `${clock(t)} · сон` : `${clock(t)} · ${Math.round(this.day.clarity(t))}\u00a0%`,
        w = text.length * 8.6 + 20,
        px = Math.max(8, Math.min(W - w - 8, x - w / 2)),
        top = Math.max(8, (sleep ? sea : y(t)) - 52);
      s += `<path class="cursor" d="M${x} ${top + 30}V${sea}"/><rect class="tip" x="${px}" y="${top}" width="${w}" height="30" rx="8"/><text class="tip-text" x="${px + w / 2}" y="${top + 20}">${text}</text>`;
    }
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.svg.innerHTML = s;
    const { bed, wake } = this.night,
      xb = this.x(bed),
      xw = this.x(wake);
    for (const [k, x, v] of [
      ['bed', xb, bed],
      ['wake', xw, wake],
    ]) {
      const el = this.knobs[k];
      el.style.transform = `translate(${x - 26}px,${sea - 26}px)`;
      el.hidden = x < -10 || x > W + 10;
      $(el, 'b').textContent = clock(v);
      el.setAttribute('aria-valuetext', clock(v));
      el.setAttribute('aria-valuenow', Math.round(v * 60));
    }
    const wide = xw - xb,
      push = Math.max(0, (62 - wide) / 2);
    $(this.knobs.bed, 'b').style.marginLeft = `${-2 * push}px`;
    $(this.knobs.wake, 'b').style.marginLeft = `${2 * push}px`;
    this.label.hidden = wide < 150;
    this.label.style.transform = `translate(${(xb + xw) / 2}px,${sea + 34}px) translateX(-50%)`;
    this.label.textContent = `сон ${long(this.night.slept)}`;
  }
  /** Ненадолго показывает метку в момент t; если картина ушла вверх, возвращает к ней. */
  flash(t) {
    this.cursorAt(t);
    clearTimeout(this.hide);
    this.hide = setTimeout(() => this.cursorAt(null), 5000);
    if (this.root.getBoundingClientRect().bottom < 200)
      this.root.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
  }
  point(e) {
    const r = this.root.getBoundingClientRect();
    this.cursorAt(this.time(e.clientX - r.left));
  }
  cursorAt(t) {
    if (t === null && this.cursor == null) return;
    this.cursor = t === null ? null : snap(t);
    this.overlay();
  }

  grab(el, which) {
    const give = (value, done) => this.onmove({ which, value: snap(value), done });
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      el.setPointerCapture(e.pointerId);
      this.drag = {
        which,
        off: this.time(e.clientX - this.root.getBoundingClientRect().left) - this.night[which],
        x: e.clientX,
      };
      el.classList.add('held');
      this.cursor = null;
    });
    el.addEventListener('pointermove', e => {
      if (this.drag?.which !== which) return;
      const v = this.time(e.clientX - this.root.getBoundingClientRect().left) - this.drag.off;
      if (Math.abs(v - this.night[which]) > 0.04) {
        this.drag.moved = true;
        give(v, false);
      }
    });
    const end = () => {
      if (this.drag?.which !== which) return;
      const moved = this.drag.moved;
      this.drag = null;
      el.classList.remove('held');
      if (moved) give(this.night[which], true);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', e => {
      const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -6, PageUp: 6 }[e.key];
      if (!k) return;
      e.preventDefault();
      give(this.night[which] + k / 12, true);
    });
  }
}
