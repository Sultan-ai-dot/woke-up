import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';

/** Память браузера и база страницы понарошку. */
const browser = () => {
  const m = new Map();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
};
class Base {
  docs = new Map();
  log = [];
  listeners = new Set();
  fail = null;
  constructor(prefix = 'data/users/') {
    this.prefix = prefix;
  }
  open(id) {
    const path = this.prefix + id + '/',
      tell = () => this.listeners.forEach(f => f()),
      act = (name, f) => async v => {
        if (this.fail) throw Object.assign(new Error('сбой'), { code: this.fail });
        this.log.push(name);
        f(v && structuredClone(v));
        setTimeout(tell);
      };
    const use = async n =>
      n === 'user'
        ? { id: async () => id }
        : {
            collection: p => {
              assert.equal(p, this.prefix + id);
              return {
                doc: k => ({
                  set: act('set ' + k, v => this.docs.set(path + k, v)),
                  delete: act('delete ' + k, () => this.docs.delete(path + k)),
                }),
                onSnapshot: next => {
                  const send = () =>
                    next({
                      metadata: { fromCache: false },
                      docs: [...this.docs]
                        .filter(([k]) => k.startsWith(path))
                        .map(([k, v]) => ({ id: k.slice(path.length), data: () => v })),
                    });
                  this.listeners.add(send);
                  setTimeout(send);
                },
              };
            },
          };
    globalThis.claude = { use };
  }
  close() {
    this.listeners.clear();
  }
}
const wait = (ms = 25) => new Promise(r => setTimeout(r, ms)),
  night = { b: -1, w: 7, p: 7, m: 1, s: 'hand' };
async function open(base, local, id = 'u1') {
  base.close();
  base.open(id);
  globalThis.localStorage = local;
  const s = new Store();
  await s.connect();
  await wait();
  return s;
}
const dates = s => Object.keys(s.state.nights).sort();

test('Без базы записи живут в браузере', async () => {
  delete globalThis.claude;
  const local = (globalThis.localStorage = browser()),
    s = new Store();
  assert.equal(s.fresh, true);
  await s.connect();
  s.setNight('2027-01-01', night);
  s.setConfig({ need: 9 });
  const again = new Store();
  assert.deepEqual(again.state, s.state);
  assert.equal(again.fresh, false);
  assert.equal(again.place, 'browser');
  local.setItem('tan-v1', '{испорчено');
  assert.equal(new Store().fresh, true);
});
test('Записанное без сети уходит в базу при первом подключении и видно на другом устройстве', async () => {
  delete globalThis.claude;
  const phone = (globalThis.localStorage = browser()),
    base = new Base();
  new Store().setNight('2027-01-01', night);
  const a = await open(base, phone);
  assert.equal(a.place, 'cloud');
  a.setConfig({ wake: 6, bed: -2 });
  await wait();
  const b = await open(base, browser());
  assert.deepEqual(dates(b), ['2027-01-01']);
  assert.equal(b.state.config.wake, 6);
  assert.equal(b.fresh, false);
});
test('Удалённая на одном устройстве ночь не возвращается с другого, даже если оно было закрыто', async () => {
  const phone = browser(),
    laptop = browser(),
    base = new Base();
  const a = await open(base, phone);
  a.addNights({ '2027-01-01': night, '2027-01-02': night });
  await wait();
  await open(base, laptop);
  const c = await open(base, phone);
  c.removeNight('2027-01-01');
  await wait();
  base.log.length = 0;
  const d = await open(base, laptop);
  assert.deepEqual(dates(d), ['2027-01-02']);
  assert.deepEqual(base.log, []);
});
test('Пустая база новой страницы ничего не стирает: всё отправляется заново', async () => {
  const phone = browser(),
    a = await open(new Base(), phone);
  a.setConfig({ need: 9 });
  a.setNight('2027-01-01', night);
  await wait();
  const base = new Base(),
    b = await open(base, phone);
  assert.deepEqual(dates(b), ['2027-01-01']);
  assert.deepEqual(base.log.sort(), ['set config', 'set n-2027-01-01']);
});
test('Два человека в одном браузере не видят записей друг друга', async () => {
  const shared = browser(),
    base = new Base();
  (await open(base, shared, 'u1')).setNight('2027-01-01', night);
  await wait();
  const two = await open(base, shared, 'u2');
  assert.deepEqual(dates(two), []);
  two.setNight('2027-01-05', night);
  await wait();
  assert.deepEqual(dates(await open(base, shared, 'u1')), ['2027-01-01']);
  assert.deepEqual([...base.docs.keys()].filter(k => k.includes('/n-')).sort(), [
    'data/users/u1/n-2027-01-01',
    'data/users/u2/n-2027-01-05',
  ]);
});
test('Сбой базы: запись ждёт и уходит сама; если писать нельзя, остаётся в браузере', async () => {
  const base = new Base(),
    local = browser(),
    s = await open(base, local);
  base.fail = 'unavailable';
  s.setNight('2027-01-01', night);
  await wait();
  assert.equal(s.place, 'error');
  base.fail = null;
  await wait(1300);
  assert.equal(s.place, 'cloud');
  assert.ok(base.docs.has('data/users/u1/n-2027-01-01'));

  base.fail = 'invalid_argument';
  s.setNight('2027-01-02', night);
  await wait();
  assert.equal(s.place, 'browser');
  globalThis.localStorage = local;
  assert.deepEqual(dates(new Store()), ['2027-01-01', '2027-01-02']);
});
