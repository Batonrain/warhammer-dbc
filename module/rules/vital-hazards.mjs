// module/rules/vital-hazards.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Жажда, голод, недосыпание по книге (core-11 п.1.1, Основная книга,
//  «Опасности» стр. 483; вопрос 27 — Сергей: «да», книжные тесты вместо
//  придуманных штрафов −5/−10 к Характеристикам).
//
//  Книга:
//  - Жажда: «прежде чем “недостающая” порция воды не накопится до 2-х дневной
//    нормы (7-дневной для космодесантника), после чего он получает 1 Усталости…
//    и должен пройти тест Т+0, или получить 1d5+Провалы урона в S, T и A…
//    когда они накапливаются на еще одну дневную норму, он должен повторить
//    тест Т, со штрафом –10 за каждую дневную норму поверх предела».
//  - Голод: «голодать без штрафов в течение ½ T.b (окр.▼) суток. По истечении
//    этого срока он получает 1 Усталости… тест Т+0, или получить 1 урона во
//    все Характеристики… повторять этот тест за каждые сутки голодания и
//    получает штраф –5 к нему за каждые 3 дня голодания».
//  - Без сна: «за каждые бессонные сутки он получает 1 Усталости и проходит
//    тест Т–10×<количество бессонных суток подряд>, при Провале получая
//    <Провалы>d5 урона в W».
//
//  Здесь только арифметика: какие сутки пересёк отрезок времени [from, to] и
//  что на каждые сутки положено. Броски, урон и карточка — combat/
//  vital-hazards.mjs, часы — combat/condition-clock.mjs. Стадии на листе
//  (constants/vitals.mjs) остаются подписью «насколько плохо»; штрафов к
//  Характеристикам у них больше нет.
//
//  Каденция голода (−5 за каждые 3 дня) отсчитана от начала голодания
//  после льготных ½ T.b суток — так же, как уже считались стадии листа
//  (constants/vitals.mjs::_hungerDayThresholds).
// ════════════════════════════════════════════════════════════════════════════

import { SECONDS_PER_DAY } from "../constants/imperial-calendar.mjs";

/** Предел событий одной потребности за один сдвиг Календаря. */
export const MAX_VITAL_EVENTS = 60;

/** Космодесантник: «может обходиться без сна до 3 месяцев» (Каталептический Узел). */
export const ASTARTES_SLEEP_GRACE_DAYS = 90;

/** С каких суток начинаются тесты. ctx = { tb, isAstartes, sleepGraceDays }. */
export function vitalStartDay(key, ctx = {}) {
  if (key === "thirst") return ctx.isAstartes ? 7 : 2;
  if (key === "hunger") return Math.max(1, Math.floor((Number(ctx.tb) || 0) / 2));
  if (key === "sleep") {
    const grace = ctx.isAstartes ? ASTARTES_SLEEP_GRACE_DAYS : (Number(ctx.sleepGraceDays) || 1);
    return Math.max(1, Math.floor(grace));
  }
  return null;
}

/**
 * Что положено на сутки `day` (считая от последнего удовлетворения).
 * @returns {{day:number, mod:number, fatigue:boolean}|null}
 */
export function vitalDayEvent(key, day, ctx = {}) {
  const start = vitalStartDay(key, ctx);
  if (start == null || day < start) return null;
  const over = day - start;
  if (key === "thirst") return { day, mod: (-10 * over) || 0, fatigue: over === 0 };
  if (key === "hunger") return { day, mod: (-5 * Math.floor(over / 3)) || 0, fatigue: over === 0 };
  if (key === "sleep") return { day, mod: -10 * (over + 1), fatigue: true };
  return null;
}

/**
 * События потребности за отрезок: каждые целые сутки от `last`, которые
 * наступили в (from, to]. last == null — отсчёт не начат, событий нет.
 * @returns {{day:number, mod:number, fatigue:boolean, at:number}[]}
 */
export function vitalEvents(key, last, { from, to } = {}, ctx = {}) {
  if (last == null || !(Number(to) > Number(from))) return [];
  const base = Number(last);
  const dFrom = Math.floor((Number(from) - base) / SECONDS_PER_DAY);
  const dTo = Math.floor((Number(to) - base) / SECONDS_PER_DAY);
  const out = [];
  for (let d = Math.max(dFrom + 1, 1); d <= dTo && out.length < MAX_VITAL_EVENTS; d++) {
    const ev = vitalDayEvent(key, d, ctx);
    if (ev) out.push({ ...ev, at: base + d * SECONDS_PER_DAY });
  }
  return out;
}

/** Характеристики, которые бьёт провал (голод — «во все»). */
export const VITAL_DAMAGE_KEYS = {
  thirst: ["s", "t", "ag"],
  hunger: ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"],
  sleep: ["wp"]
};

/**
 * Урон за провал: формула и как он восстанавливается.
 * - жажда: 1d5+Провалы в S, T, A; «не может быть вылечен отдыхом или
 *   медитацией, пока не снята Усталость от жажды» — порция с замком thirst;
 * - голод: 1 во все; «не может быть вылечен, пока он не снимет Усталость от
 *   голода… восстанавливается в 4 раза медленнее – обычно 1 за 4 часа
 *   отдыха – и не может быть снят медитацией» — замок hunger, 4 ч, noMagic;
 * - сон: <Провалы>d5 в W; «нельзя вылечить, пока он не выспится хотя бы 8
 *   часов» — замок sleepW (снимает только полноценный сон).
 * @returns {{formula:string, keys:string[], portion:object}}
 */
export function vitalFailDamage(key, dof) {
  const f = Math.max(1, Math.floor(Number(dof) || 1));
  if (key === "thirst") return { formula: `1d5+${f}`, keys: VITAL_DAMAGE_KEYS.thirst,
    portion: { hours: 1, lock: "thirst", source: "жажда" } };
  if (key === "hunger") return { formula: "1", keys: VITAL_DAMAGE_KEYS.hunger,
    portion: { hours: 4, lock: "hunger", noMagic: true, source: "голод" } };
  if (key === "sleep") return { formula: `${f}d5`, keys: VITAL_DAMAGE_KEYS.sleep,
    portion: { hours: 1, lock: "sleepW", source: "недосыпание" } };
  return null;
}

/**
 * Сон неполной длины (книга, «Недосыпание»). hours — сколько проспал;
 * у Астартес «аналог человеческих 6 часов… – 2 часа», полный — 3 часа.
 * @returns {"full"|"short"|"tooShort"}
 *   full — выспался (снимает всё и замки сна);
 *   short — 6–7 ч: снимает Усталость, но при пробуждении тест T+0, провал —
 *     1 Усталости, «которую нельзя снять отдыхом», и Провалы урона в W;
 *   tooShort — меньше 6 ч: «не снимает Усталость сном и не может снимать
 *     Усталость отдыхом, пока не выспится хотя бы 6 часов».
 */
export function sleepQuality(hours, { isAstartes = false } = {}) {
  const h = Number(hours) || 0;
  const full = isAstartes ? 3 : 8;
  const short = isAstartes ? 2 : 6;
  if (h >= full) return "full";
  if (h >= short) return "short";
  return "tooShort";
}
