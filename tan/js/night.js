// Ночной режим: тусклые часы, звук, рассвет на экране, будильник. Выключается, когда зажжёшь созвездие.
import { Sound, KINDS } from './sound.js';
import { skyColor } from './sky.js';
import { choose, layout, fullName } from './figure.js';
import { clock, span, HOUR } from './time.js';

const DAWN = 25 / 60,
  $ = (r, s) => r.querySelector(s); // рассвет за 25 минут до звонка
export const MOODS = [
  ['Разбито', 0],
  ['Нормально', 1],
  ['Бодро', 2],
];

export class Night {
  constructor(root, { onend }) {
    this.root = root;
    this.onend = onend;
    this.sound = null;
    const on = (s, f) => $(root, s).addEventListener('click', f);
    $(root, '.kinds').innerHTML = KINDS.map(
      ([id, name]) => `<button type="button" class="chip" data-kind="${id}">${name}</button>`,
    ).join('');
    $(root, '.kinds').addEventListener('click', e => {
      const id = e.target.closest('[data-kind]')?.dataset.kind;
      if (id) this.kind(id, true);
    });
    on('.awake', () => this.ring(true));
    on('.cancel', () => this.stop());
    $(root, '.volume').addEventListener('input', e => {
      this.volume = e.target.value / 100;
      this.sound?.ramp(this.sound.bed, this.kindId === 'off' ? 0 : this.volume, 0.2);
    });
    root.addEventListener('pointerdown', () => {
      this.light();
      this.revive();
    });
    document.addEventListener('visibilitychange', () => {
      if (this.on && !document.hidden) {
        this.lock();
        this.tick();
      }
    });
    $(root, '.moods').innerHTML = MOODS.map(
      ([t, v]) => `<button type="button" class="mood" data-mood="${v}">${ICON[v]}<span>${t}</span></button>`,
    ).join('');
    $(root, '.moods').addEventListener('click', e => {
      const b = e.target.closest('[data-mood]');
      if (b) this.finish(+b.dataset.mood);
    });
    const hold = $(root, '.hold');
    let timer;
    const stop = () => {
      clearTimeout(timer);
      hold.classList.remove('held');
    };
    hold.addEventListener('pointerdown', () => {
      hold.classList.add('held');
      timer = setTimeout(() => this.lit(false), 10000);
    });
    for (const e of ['pointerup', 'pointerleave', 'pointercancel']) hold.addEventListener(e, stop);
    hold.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
        hold.classList.add('held');
        timer = setTimeout(() => this.lit(false), 10000);
      }
    });
    hold.addEventListener('keyup', stop);
  }
  /** lit0 — уже зажжённые созвездия, kind — звук, test — короткая проверка: рассвет за 12 секунд, from — когда ночь началась на самом деле. */
  async start({ wakeMs, place, lit0 = {}, kind = 'river', test = false, from = Date.now() }) {
    Object.assign(this, { wakeMs, place, lit0, test, from, on: true });
    this.onsave?.(test ? null : { wakeMs, from });
    this.stage = 'sleep';
    this.volume = $(this.root, '.volume').value / 100;
    this.root.hidden = false;
    this.root.dataset.stage = 'sleep';
    document.documentElement.classList.add('night');
    this.root.style.background = '';
    $(this.root, '.when').textContent = this.test
      ? 'Проверка: рассвет начнётся сразу'
      : `Подъём в ${clock((this.wakeMs - new Date(this.wakeMs).setHours(0, 0, 0, 0)) / HOUR)}`;
    this.figure = choose(test ? Date.now() : wakeMs, place, lit0);
    this.timer = setInterval(() => this.tick(), 1000);
    this.tick();
    this.light(); // будильник заведён раньше, чем что-то может не получиться
    this.sound ??= new Sound();
    const ready = this.sound.unlock();
    this.full(true);
    this.lock();
    const ok = await ready;
    if (!this.on) return;
    $(this.root, '.silent').hidden = ok;
    if (this.stage !== 'alarm') this.kind(test ? 'off' : kind);
  }
  /** После перезагрузки звук ждёт первого касания. */
  async revive() {
    const c = this.sound?.ctx;
    if (!this.on || !c || c.state === 'running') return;
    if (await this.sound.unlock()) {
      $(this.root, '.silent').hidden = true;
      if (this.stage === 'alarm') this.sound.alarm();
      else if (this.stage !== 'mood') this.sound.play(this.kindId, this.volume);
    }
  }
  /** Полный экран прячет светлые панели браузера. Где его нет (iPhone), остаётся как есть. */
  async full(on) {
    if (on && navigator.userActivation?.isActive === false) return;
    try {
      if (on) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      else if (document.fullscreenElement) await document.exitFullscreen();
    } catch {
      /* нельзя */
    }
  }
  kind(id, save) {
    this.kindId = id;
    this.sound?.play(id, this.volume);
    this.fadeAt = Date.now() + 40 * 6e4;
    for (const b of this.root.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', b.dataset.kind === id);
    if (save) this.onkind?.(id);
  }
  async lock() {
    try {
      this.wake = await navigator.wakeLock?.request('screen');
    } catch {
      this.wake = null;
    }
    $(this.root, '.screen').textContent = this.wake
      ? 'Экран не погаснет сам. Поставь телефон на зарядку и оставь на всякий случай обычный будильник.'
      : 'Поставь телефон на зарядку, отключи автоблокировку и оставь обычный будильник: этот звонит, только пока страница открыта и экран включён.';
  }
  light() {
    this.root.classList.add('lit');
    clearTimeout(this.dim);
    this.dim = setTimeout(() => this.root.classList.remove('lit'), 12000);
  }
  tick() {
    const now = Date.now(),
      d = new Date(now),
      left = (this.wakeMs - now) / HOUR;
    $(this.root, '.time').textContent = clock(d.getHours() + d.getMinutes() / 60);
    this.drift(Math.floor(now / 6e4));
    if (this.stage === 'sleep' || this.stage === 'dawn') {
      const dawn = this.test ? 12 / 3600 : DAWN,
        k = 1 - left / dawn;
      $(this.root, '.left').textContent =
        left > 0 ? (this.test ? `до звонка ${Math.ceil(left * 3600)} с` : `осталось ${span(left)}`) : '';
      if (this.fadeAt && now > this.fadeAt) {
        this.fadeAt = 0;
        this.sound?.fade(300);
      }
      if (k > 0) {
        this.stage = this.root.dataset.stage = 'dawn';
        this.paint(Math.min(1, k));
        if (k > 0.55) this.sound?.morning((k - 0.55) * (this.test ? 1 : 0.35));
      }
      if (left <= 0) this.ring(left < -0.5); // экран был выключен и звонок давно прошёл: без шума
    }
  }
  /** Раз в минуту часы сдвигаются на пару точек, чтобы не выжечь экран. Без анимации: она всю ночь грела бы телефон. */
  drift(minute) {
    if (this.minute === minute) return;
    this.minute = minute;
    $(this.root, '.drift').style.transform =
      `translate(${(Math.sin(minute / 15) * 10).toFixed(1)}px,${(Math.cos(minute / 12) * 14).toFixed(1)}px)`;
  }
  paint(k) {
    // цвет настоящего неба: Солнце поднимается с −14° до +5°
    const alt = -14 + 19 * k,
      b = Math.min(1, 0.04 + k ** 1.7);
    this.root.style.background = `linear-gradient(to top, ${skyColor(alt, 0)}, ${skyColor(alt, 0.3)} 34%, ${skyColor(alt, 0.62)} 68%, ${skyColor(alt, 0.95)})`;
    this.root.style.setProperty('--veil', String(1 - b));
  }
  ring(early = false) {
    if (this.stage === 'alarm') return;
    this.stage = this.root.dataset.stage = 'alarm';
    this.rang = Date.now();
    this.paint(1);
    this.light();
    if (early) this.sound?.hush(2);
    else {
      this.sound?.unlock();
      this.sound?.alarm({ quick: this.test });
      this.buzz = setInterval(() => navigator.vibrate?.([300, 200, 300]), 3000);
    }
    this.game();
  }
  game() {
    const f = this.figure,
      svg = $(this.root, '.stars'),
      stars = layout(f, 340, 340, 40),
      at = new Map(stars.map(p => [p.id, [p.x, p.y]])),
      lit = new Set();
    $(this.root, '.task').textContent = `Проведи пальцем по звёздам: ${fullName(f)}`;
    svg.innerHTML =
      f.edges.map(([a, b], i) => `<path data-e="${i}" d="M${at.get(a)}L${at.get(b)}"/>`).join('') +
      stars
        .map(
          p =>
            `<g role="button" tabindex="0" aria-label="Звезда" data-s="${p.id}" transform="translate(${p.x},${p.y})"><circle class="hit" r="23"/><circle class="star" r="${p.r.toFixed(1)}"/></g>`,
        )
        .join('');
    const touch = id => {
      if (!id || lit.has(id)) return;
      lit.add(id);
      svg.querySelector(`[data-s="${id}"]`).classList.add('on');
      f.edges.forEach(([a, b], i) => {
        if (lit.has(String(a)) && lit.has(String(b))) svg.querySelector(`[data-e="${i}"]`).classList.add('on');
      });
      this.sound?.tap(lit.size);
      if (lit.size === stars.length) setTimeout(() => this.lit(true), 700);
    };
    const under = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-s]')?.dataset.s;
    svg.onpointerdown = e => {
      svg.releasePointerCapture?.(e.pointerId);
      touch(under(e));
    };
    svg.onpointermove = e => {
      if (e.buttons || e.pointerType === 'touch') touch(under(e));
    };
    svg.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        touch(e.target.closest('[data-s]')?.dataset.s);
      }
    };
  }
  lit(won) {
    if (this.stage === 'mood') return;
    clearInterval(this.buzz);
    this.won = won;
    this.up = Date.now();
    this.sound?.quiet();
    if (this.test) return this.stop(true);
    this.stage = this.root.dataset.stage = 'mood';
    $(this.root, '.hello').focus?.({ preventScroll: true });
  }
  finish(mood) {
    const r = { from: this.from, up: this.up, mood, figure: this.won ? this.figure.id : null, wakeMs: this.wakeMs };
    this.close();
    this.onend(r);
  }
  stop(tested = false) {
    const t = tested === true;
    this.close();
    this.onend(t ? { tested: true } : null);
  }
  close() {
    this.on = false;
    this.onsave?.(null);
    this.full(false);
    clearInterval(this.buzz);
    clearInterval(this.timer);
    clearTimeout(this.dim);
    this.sound?.quiet(0.8);
    this.wake?.release?.().catch(() => {});
    this.wake = null;
    this.root.hidden = true;
    document.documentElement.classList.remove('night');
  }
}
export const ICON = [
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M21 5a11 11 0 1 0 6 15A9 9 0 0 1 21 5z"/></svg>',
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 22h22M9 22a7 7 0 0 1 14 0M16 8v3M6.5 12.5l2 2M25.5 12.5l-2 2"/></svg>',
  '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="6"/><path d="M16 4v3M16 25v3M4 16h3M25 16h3M7.5 7.5l2.1 2.1M22.4 22.4l2.1 2.1M7.5 24.5l2.1-2.1M22.4 9.6l2.1-2.1"/></svg>',
];
