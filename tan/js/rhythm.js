// Экран «Режим»: сводка, ночи по дням, план сдвига, связь сна и бодрости.
import { stats, moodLink, importOld } from './journal.js';
import { make, follow, ics } from './plan.js';
import { nightOf, planned } from './day.js';
import { sunDay } from './astro.js';
import {
  HOUR,
  midnight,
  addDays,
  daysBetween,
  clock,
  parse,
  span,
  gap,
  snap,
  dayMonth,
  weekday,
  plural,
} from './time.js';

const $ = id => document.getElementById(id),
  near5 = h => snap(h, 1 / 12);

export function initRhythm(ctx) {
  let goal = null;
  const nightWord = n => plural(n, 'ночь', 'ночи', 'ночей');
  const first = () => {
    const c = ctx.state.config,
      n = nightOf(ctx.day.today, { config: { ...c, tonight: null }, nights: {} });
    return n;
  };
  /** План из полей формы; null, если цель совпадает с нынешним подъёмом. */
  function draft() {
    const c = ctx.state.config,
      w = parse(goal ?? '');
    if (w === null) return null;
    const from = first(),
      step = +$('step').value,
      days = make({ wake: from.wake, target: w, need: c.need, latency: c.latency, step });
    return Math.abs(gap(w - from.wake)) < 0.04
      ? null
      : { from, target: w, step, days, start: addDays(ctx.day.today, 1) };
  }

  function head() {
    const s = stats(ctx.state.nights, ctx.day.today, 14, ctx.state.config.latency),
      cell = (b, t) => `<div><b>${b}</b><span>${t}</span></div>`;
    if (!s) {
      $('rhythmTitle').textContent = 'Журнал пока пуст';
      $('rhythmSub').textContent =
        'Запиши первую ночь на экране «День» или нажми на строку ниже. Через неделю здесь появится картина режима.';
      $('figs').innerHTML = '';
      return;
    }
    const need = ctx.state.config.need,
      lack = need - s.sleep;
    // По одной-двум ночам судить рано
    $('rhythmTitle').textContent =
      s.count < 3 ? 'Журнал начат' : lack > 0.25 ? `Не хватает ${span(near5(lack))} за ночь` : 'Сна хватает';
    $('rhythmSub').textContent =
      s.count < 3
        ? `Запиши ещё ${3 - s.count} ${nightWord(3 - s.count)}, и станет видно, хватает ли сна. Твоя норма ${span(need)}.`
        : `За ${s.count} ${nightWord(s.count)} из последних 14. Твоя норма ${span(need)}.`;
    $('figs').innerHTML =
      cell(span(near5(s.sleep)), 'спишь в среднем') +
      cell(
        s.sri === null ? '–' : s.sri,
        s.sri === null
          ? 'регулярность: нужно 6 ночей подряд'
          : `регулярность из 100${s.sri >= 85 ? ', почти как часы' : s.sri < 60 ? ', режим прыгает' : ''}`,
      ) +
      cell(
        s.aimed ? `${s.onTime} из ${s.aimed}` : '–',
        s.aimed ? 'подъёмов вовремя, ±15\u00a0минут' : 'подъёмы вовремя: пока не с чем сравнить',
      ) +
      cell(
        s.jetlag === null ? '–' : span(near5(s.jetlag)),
        s.jetlag === null
          ? 'выходные против будней: мало ночей'
          : s.jetlag > 0.25
            ? 'на столько выходные позже будней'
            : 'разница выходных и будней',
      );
  }
  function acto() {
    const svg = $('acto'),
      W = svg.clientWidth,
      c = ctx.state.config,
      today = ctx.day.today,
      d0 = draft(),
      active = c.plan,
      rows = [];
    if (!W) return;
    const first13 = Object.keys(ctx.state.nights)
        .filter(k => k <= today)
        .sort()
        .find(k => daysBetween(k, today) < 14),
      back = Math.max(6, first13 ? daysBetween(first13, today) : 0);
    for (let d = -back; d <= 0; d++) {
      const key = addDays(today, d),
        r = ctx.state.nights[key];
      rows.push({ key, d, b: r?.b, w: r?.w, c: r?.c, kind: r ? 'fact' : 'none', guess: nightOf(key, ctx.state) });
    }
    const ahead = d0 ? d0.days : active ? active.days.slice(Math.max(0, daysBetween(active.start, today) + 1)) : [];
    (ahead.length ? ahead : [0, 1, 2].map(() => null)).slice(0, 14).forEach((x, i) => {
      const key = addDays(today, i + 1),
        n = x
          ? { bed: x[0], wake: x[1] }
          : i
            ? nightOf(key, ctx.state)
            : { bed: ctx.tips.plan.b, wake: ctx.tips.plan.w };
      rows.push({ key, d: i + 1, b: n.bed, w: n.wake, kind: 'plan' });
    });
    const seen = rows.filter(r => r.b != null),
      a = Math.max(-11, Math.floor(Math.min(-2, ...seen.map(r => r.b)) - 0.3)),
      z = Math.min(20, Math.ceil(Math.max(9, ...seen.map(r => r.w)) + 0.7)),
      L = 54,
      H = 28,
      T = 24,
      X = h => L + ((h - a) / (z - a)) * (W - L - 8),
      y = i => T + i * H,
      out = [],
      { lat, lon } = ctx.place,
      rise = [];
    for (let h = Math.ceil(a / 3) * 3; h <= z; h += 3)
      out.push(
        `<path d="M${X(h)} ${T - 4}V${y(rows.length)}" stroke="#1f4b5b"/><text x="${X(h)}" y="13" text-anchor="middle">${clock(h)}</text>`,
      );
    rows.forEach((r, i) => {
      const m = y(i) + H / 2,
        s = sunDay(midnight(r.key), lat, lon).rise[0];
      if (s) rise.push(`${X((s - midnight(r.key)) / HOUR).toFixed(1)} ${m}`);
      if (r.d === 0) out.push(`<rect x="0" y="${y(i)}" width="${W}" height="${H}" rx="8" fill="#fff" opacity=".06"/>`);
      out.push(`<text x="4" y="${m + 5}" class="${r.d === 0 ? 'on' : ''}">${weekday(r.key)} ${+r.key.slice(8)}</text>`);
      const bar = (b, w, st) => {
        const p = X(Math.max(a, b + c.latency)),
          q = X(Math.min(z, w));
        return `<rect x="${p.toFixed(1)}" y="${m - 7}" width="${Math.max(3, q - p).toFixed(1)}" height="14" rx="7" ${st}/>`;
      };
      if (r.kind === 'fact')
        out.push(
          bar(r.b, r.w, 'fill="#55bcd2"') +
            (r.c
              ? `<path transform="translate(${X(Math.min(z, r.w)) + 11},${m})" d="M0-6L1.6-1.6 6 0 1.6 1.6 0 6-1.6 1.6-6 0-1.6-1.6z" fill="#ffe3a8"/>`
              : ''),
        );
      else if (r.kind === 'plan')
        out.push(
          bar(r.b, r.w, 'fill="#ffe3a8" fill-opacity=".1" stroke="#ffe3a8" stroke-width="1.5" stroke-dasharray="4 4"'),
        );
      else
        out.push(
          bar(
            r.guess.bed,
            r.guess.wake,
            'fill="none" stroke="#2f6070" stroke-width="1.3" stroke-dasharray="1 5" stroke-linecap="round"',
          ),
        );
      const p = ctx.day.inner.points.find(q => q.t > r.d * 24 - 7 && q.t < r.d * 24 + 15),
        from = d0 || (active && r.d > 0 ? { ...active, from: first() } : null);
      let t = p ? p.t - r.d * 24 : null;
      if (r.d > 0 && from && race) t = race.a[d0 ? r.d - 1 : daysBetween(active.start, r.key)]?.cbt ?? null;
      if (t != null && t > a && t < z)
        out.push(`<circle cx="${X(t).toFixed(1)}" cy="${m}" r="4" fill="#ff9e80" stroke="#0a2530" stroke-width="2"/>`);
    });
    if (rise.length > 1)
      out.push(`<polyline points="${rise.join(',')}" fill="none" stroke="#ffe3a8" stroke-width="2" opacity=".75"/>`);
    rows.forEach((r, i) => {
      if (r.d <= 0)
        out.push(
          `<rect class="hit" role="button" tabindex="0" data-d="${r.key}" x="0" y="${y(i)}" width="${W}" height="${H}" aria-label="${dayMonth(r.key)}: ${r.b != null ? `отбой ${clock(r.b)}, подъём ${clock(r.w)}` : 'нет записи'}"/>`,
        );
    });
    const h = y(rows.length) + 6;
    svg.setAttribute('viewBox', `0 0 ${W} ${h}`);
    svg.style.height = h + 'px';
    svg.innerHTML = out.join('');
  }
  let race = null;
  /** Сравнение: догоняют ли внутренние часы план со светом и без него. */
  function chase(p) {
    const s = ctx.day.suns[1],
      base = { bed: p.from.bed, wake: p.from.wake, days: p.days, rise: s.rise ?? 25, set: s.set ?? 24 };
    return { a: follow({ ...base, help: true }), b: follow({ ...base, help: false }) };
  }
  function planBox() {
    const c = ctx.state.config,
      box = $('planOut'),
      on = c.plan,
      d = draft();
    race = null;
    $('goal').value = goal ?? clock(on ? on.target : first().wake);
    if (on && goal === null) $('step').value = String(on.step);
    if (on && !d) {
      const n = daysBetween(on.start, ctx.day.today) + 1,
        total = on.days.length,
        done = n >= total,
        next = planned(addDays(ctx.day.today, 1), c);
      race = chase({ from: { bed: on.from[0], wake: on.from[1] }, days: on.days });
      box.innerHTML = `<h3 style="margin-top:20px">${done ? 'План пройден' : n < 1 ? 'План начнётся завтра' : `План идёт: ${n}-й день из ${total}`}</h3><p class="soft" style="margin-top:6px">${done ? `Подъём в ${clock(on.target)} теперь твой обычный.` : `Сегодня отбой в ${clock(next.bed)}, завтра подъём в ${clock(next.wake)}. ${light(on.target, on.from[1])}`}</p><div class="row" style="margin-top:16px"><button type="button" class="btn${done ? ' main' : ''}" data-plan="stop">${done ? 'Закончить план' : 'Остановить'}</button>${done ? '' : '<button type="button" class="btn" data-plan="ics">В календарь</button>'}</div>`;
      return;
    }
    if (!d) {
      box.innerHTML =
        '<p class="soft" style="margin-top:18px">Сейчас это твой обычный подъём. Поставь другое время, и я разложу путь по дням и проверю его на модели внутренних часов.</p>';
      return;
    }
    race = chase(d);
    const need = Math.abs(gap(d.target - d.from.wake)),
      n = d.days.length - 3,
      at = i => Math.max(0, Math.min(need, i)),
      a = at(race.a[n - 1].moved),
      b = at(race.b[n - 1].moved),
      line = (t, v, cl) =>
        `<div><span>${t}: ${span(near5(v))} из ${span(near5(need))}</span><div class="bar2 ${cl}"><i style="width:${Math.round((v / need) * 100)}%"></i></div></div>`;
    box.innerHTML = `<h3 style="margin-top:20px">${n} ${plural(n, 'день', 'дня', 'дней')} сдвига и 3 на закрепление, до ${dayMonth(addDays(d.start, d.days.length - 1))}</h3><p class="soft" style="margin-top:6px">${light(d.target, d.from.wake)}</p><p style="margin-top:16px">Через ${n} ${plural(n, 'день', 'дня', 'дней')} внутренние часы сдвинутся:</p><div class="race">${line('Со светом', a, '')}${line('Только будильник', b, 'alone')}</div><div class="row"><button type="button" class="btn main" data-plan="start">Начать завтра</button><button type="button" class="btn" data-plan="ics">В календарь</button></div>`;
  }
  const light = (to, from) =>
    gap(to - from) < 0
      ? 'Сразу после подъёма яркая лампа, после восхода улица. Последние два часа вечера приглушённо.'
      : 'Здесь наоборот: мягкое утро без яркого света и светлый вечер, но последний час перед сном приглушённо.';
  function links() {
    const m = moodLink(ctx.state.nights);
    $('moodPart').hidden = !Object.keys(ctx.state.nights).length;
    $('moodOut').textContent = m.ready
      ? `Перед бодрыми утрами ты спишь ${m.diff >= 0 ? 'дольше' : 'меньше'} на ${span(near5(Math.abs(m.diff)))}. ${m.p < 0.05 ? `На совпадение не похоже: случай даёт такую разницу в ${Math.max(1, Math.round(m.p * 100))}\u00a0% проб.` : `Но это может быть и совпадением: случай даёт такую разницу в ${Math.round(m.p * 100)}\u00a0% проб. Нужно больше ночей.`}`
      : `Отмечай самочувствие утром. Когда наберётся по 5 бодрых и не бодрых утр, здесь появится связь со сном. Сейчас ${m.good} и ${m.rest}.`;
    let old = {};
    try {
      old = importOld(localStorage.getItem('sleep_sensor_records_v1') || '[]', ctx.state.config.bed);
    } catch {
      /* нет доступа */
    }
    const fresh = Object.keys(old).filter(d => !ctx.state.nights[d]);
    $('oldPart').hidden = !fresh.length;
    if (fresh.length)
      $('oldOut').textContent =
        `Нашлось ${fresh.length} ${plural(fresh.length, 'подъём', 'подъёма', 'подъёмов')}. Время отбоя там не записывалось, поэтому поставлю привычное, ${clock(ctx.state.config.bed)}.`;
    $('oldBtn').onclick = () => {
      const n = ctx.store.addNights(old);
      ctx.toast(`Перенесено ${n} ${nightWord(n)}`);
    };
  }
  const show = () => {
    head();
    planBox();
    acto();
    links();
  };
  $('goal').addEventListener('input', () => {
    goal = $('goal').value || null;
    planBox();
    acto();
  });
  $('step').addEventListener('change', () => {
    goal ??= $('goal').value;
    planBox();
    acto();
  });
  const open = e => {
    const d = e.target.closest('[data-d]')?.dataset.d;
    if (d) ctx.openNight(d);
  };
  $('acto').addEventListener('click', open);
  $('acto').addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open(e);
    }
  });
  $('planOut').addEventListener('click', e => {
    const k = e.target.closest('[data-plan]')?.dataset.plan,
      c = ctx.state.config,
      d = draft();
    if (k === 'ics') ctx.download('tan-plan.ics', ics(d ?? c.plan), 'text/calendar');
    if (k === 'start') {
      goal = null;
      ctx.store.setConfig({
        plan: { start: d.start, days: d.days, target: d.target, step: d.step, from: [d.from.bed, d.from.wake] },
        tonight: null,
      });
      ctx.toast(`План начат. Завтра подъём в ${clock(d.days[0][1])}`);
      scrollTo({ top: 0 });
    }
    if (k === 'stop') {
      const n = planned(ctx.day.today, c);
      goal = null;
      ctx.store.setConfig({ plan: null, tonight: null, ...(n ? { bed: n.bed, wake: n.wake } : {}) });
      ctx.toast('План убран');
    }
  });
  new ResizeObserver(() => !$('rhythm').hidden && ctx.day && acto()).observe($('acto'));
  return { show };
}
