// module/helpers/serial-queue.mjs
// ════════════════════════════════════════════════════════════════════════
//  Очередь «по одному» для асинхронных обработчиков хуков (Sahara 13-5,
//  возврат QA 30.11). Foundry не ждёт async-обработчик хука: два быстрых
//  сдвига времени запускают updateWorldTime дважды параллельно, оба читают
//  ещё не обновлённый флаг — и Боевая форма Вампира получала две карточки
//  «Срок вышел». serialized(fn) ставит вызовы в цепочку: следующий стартует,
//  когда предыдущий дописал свои флаги, и видит уже новое состояние.
//  Ошибка одного вызова цепочку не рвёт.
// ════════════════════════════════════════════════════════════════════════

/**
 * @template {(...args:any[]) => any} F
 * @param {F} fn
 * @returns {(...args:Parameters<F>) => Promise<Awaited<ReturnType<F>>>}
 */
export function serialized(fn) {
  let tail = Promise.resolve();
  return (...args) => {
    const run = tail.then(() => fn(...args));
    tail = run.catch(e => console.error("Warhammer DBC | ошибка в очереди обработчика:", e));
    return run;
  };
}

/**
 * Очереди по цели: задачи одного документа идут друг за другом, разных — независимо.
 * Отказ одной задачи следующие не глушит. Каждый вызов keyedQueue() — свой набор очередей:
 * задача не должна ждать задачу той же очереди и той же цели, иначе запрётся сама на себе.
 * @returns {(target:object, task:() => any) => Promise<any>}
 */
export function keyedQueue() {
  const chains = new Map();
  return (target, task) => {
    const key = target.uuid ?? target.id ?? target;
    const run = (chains.get(key) ?? Promise.resolve()).then(task);
    const tail = run.catch(() => {});
    chains.set(key, tail);
    tail.then(() => { if (chains.get(key) === tail) chains.delete(key); });
    return run;
  };
}

/**
 * «По одному, без хвоста» (возврат QA 03.12): пока идёт вызов, новые не копятся
 * в очередь, а сливаются в ОДИН следующий — с последними аргументами (merge
 * сводит прежние и новые, например суммирует dt). Вызовы одного синхронного
 * куска сливаются ещё до первого запуска. Время мира идёт само по
 * секунде, а обход всех акторов на updateWorldTime занимает больше: у
 * serialized очередь росла без конца, и сроки вне боя не снимались вовсе.
 * @template {(...args:any[]) => any} F
 * @param {F} fn
 * @param {(prev:any[], next:any[]) => any[]} [merge] по умолчанию — последние аргументы
 * @returns {(...args:Parameters<F>) => Promise<void>}
 */
export function coalesced(fn, merge = (_prev, next) => next) {
  let running = null, pending = null, waiters = [];
  const pump = async () => {
    // Сначала отдать управление: иначе синхронный throw обычной (не async) fn
    // докрутил бы pump до «running = null» ДО того, как вызов ниже запишет
    // running, — и очередь умерла бы навсегда (ревью 03.12).
    await null;
    while (pending) {
      const args = pending, done = waiters;
      pending = null; waiters = [];
      try { await fn(...args); } catch (e) { console.error("Warhammer DBC | ошибка в очереди обработчика:", e); }
      done.forEach(r => r());
    }
    running = null;
  };
  return (...args) => {
    pending = pending ? merge(pending, args) : args;
    const p = new Promise(r => waiters.push(r));
    running ??= pump();
    return p;
  };
}

/**
 * Шаги одного обработчика «под присмотром» (возврат QA 03.12). Ошибка шага
 * пишется в консоль и не обрывает остальные; шаг дольше limitMs не держит
 * очередь — обработчик идёт дальше, а сам шаг дорабатывает в фоне, и пока он
 * не кончился, тот же шаг (та же метка) в следующих вызовах пропускается, а не
 * запускается параллельно. Шаг дольше warnMs называет себя в консоли — по этой
 * строке видно, что именно тормозит живой мир.
 * @param {{warnMs?:number, limitMs?:number, tag?:string}} [opts]
 * @returns {(label:string, fn:() => any) => Promise<"done"|"late"|"busy">}
 */
export function stepRunner({ warnMs = 1000, limitMs = 5000, tag = "" } = {}) {
  const busy = new Set();
  return async (label, fn) => {
    if (busy.has(label)) return "busy";
    busy.add(label);
    const t0 = Date.now();
    const work = Promise.resolve()
      .then(fn)
      .catch(e => console.error(`Warhammer DBC | ${tag}шаг «${label}»:`, e))
      .finally(() => busy.delete(label));
    let timer;
    const late = await Promise.race([
      work.then(() => false),
      new Promise(r => { timer = setTimeout(() => r(true), limitMs); })
    ]);
    clearTimeout(timer);
    const ms = Date.now() - t0;
    if (late) console.warn(`Warhammer DBC | ${tag}шаг «${label}» идёт дольше ${limitMs / 1000} с — обработчик пошёл дальше, шаг доработает сам`);
    else if (ms > warnMs) console.warn(`Warhammer DBC | ${tag}шаг «${label}»: ${ms} мс`);
    return late ? "late" : "done";
  };
}

/**
 * Пропускать вызовы внутри одной игровой минуты: (worldTime, dt) → null (пропуск) или сумма dt
 * с прошлого пропущенного запуска. Первая же минута после сдвига назад (перемотка) тоже запускает.
 */
export function sweepEveryMinute(step = 60) {
  let lastSlot = null, held = 0;
  return (worldTime, dt) => {
    held += Number(dt) || 0;
    const slot = Math.floor((Number(worldTime) || 0) / step);
    if (slot === lastSlot) return null;
    lastSlot = slot;
    const out = held; held = 0;
    return out;
  };
}
