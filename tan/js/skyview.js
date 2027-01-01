// Экран «Небо»: купол над городом в любую минуту суток и зажжённые созвездия.
import { Dome } from './dome.js';
import { figure, fullName } from './figure.js';
import { FIGURES, overhead } from './heaven.js';
import { HOUR, clock, dayMonth, keyOf } from './time.js';

const $ = id => document.getElementById(id);

export function initSky(ctx) {
  let focus = null;
  const dome = new Dome($('dome'), id => {
    focus = id;
    draw();
  });
  const at = () => Date.now() + $('skyTime').value * 6e4;
  function draw() {
    const ms = at(),
      c = ctx.state.config,
      lit = c.sky,
      off = +$('skyTime').value,
      d = new Date(ms),
      t = clock(d.getHours() + d.getMinutes() / 60),
      day = keyOf(ms),
      r = dome.draw({ ms, place: ctx.place, lit, focus });
    $('skyWhen').textContent = off
      ? `${day === ctx.day.today ? 'Сегодня' : day < ctx.day.today ? 'Вчера' : 'Завтра'}, ${t}`
      : `Сейчас, ${t}`;
    const f = focus && figure(focus);
    $('skyPick').textContent = f
      ? `${fullName(f)}. ${lit[f.id] ? `Зажжено ${dayMonth(lit[f.id])}.` : 'Ещё не зажжено.'}`
      : r && r.sun > -4
        ? 'Днём звёзд не видно, но они на месте. Подвинь бегунок к ночи.'
        : 'Нажми на созвездие, чтобы узнать имя. Север сверху, восток слева: так небо выглядит, если лечь на спину.';
  }
  function show() {
    const c = ctx.state.config,
      ids = Object.keys(c.sky).filter(figure),
      n = ids.length,
      w = ctx.day.nights.find(x => x.d === 1).wake,
      next = overhead(ctx.day.day0 + w * HOUR, ctx.place.lat, ctx.place.lon)
        .map(x => x.figure)
        .filter(f => !c.sky[f.id])
        .slice(0, 3);
    $('skyTitle').textContent = n ? `Зажжено ${n} из ${FIGURES.length}` : 'Небо ждёт твоих подъёмов';
    $('skySub').textContent =
      `Каждый подъём вовремя зажигает созвездие, которое в эту минуту стоит над городом.${next.length ? ` Завтра в ${clock(w)} там будут ${next.map(f => f.ru).join(', ')}.` : ''}`;
    $('skyNames').innerHTML = n
      ? ids
          .sort((a, b) => (c.sky[a] < c.sky[b] ? 1 : -1))
          .map(id => `<li>${fullName(figure(id))}<small>${dayMonth(c.sky[id])}</small></li>`)
          .join('')
      : '<li class="soft">Пока ни одного. Запиши ночь с подъёмом вовремя, и появится первое.</li>';
    const now = ctx.day.now,
      evening = (23 - now) * 60;
    $('skyChips').innerHTML = [
      ['Сейчас', 0],
      ['В 23:00', evening],
      [`Завтра в ${clock(w)}`, (w - now) * 60],
    ]
      .filter(([, m]) => m >= 0 && m <= 720)
      .map(([t, m]) => `<button type="button" class="chip" data-m="${Math.round(m)}">${t}</button>`)
      .join('');
    draw();
  }
  $('skyTime').addEventListener('input', draw);
  $('skyChips').addEventListener('click', e => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m != null) {
      $('skyTime').step = 1;
      $('skyTime').value = m;
      draw();
      $('skyTime').step = 5;
    }
  });
  return { show };
}
