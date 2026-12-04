// module/rules/infamy-purchase.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ПОКУПКА БЕСЧЕСТИЯ ЗА ОПЫТ (корбук, «VII. Бесчестие и Порча», стр. 437;
//  core-10 п.2). «Персонаж может увеличивать свое Бесчестие тратой опыта,
//  покупая 1 Inf за 100 xp… Тратой опыта Inf нельзя поднимать выше 45».
//
//  Куплено — счётчик system.experience.infamyBought: +1 к базе Влияния
//  (тот же INFAMY_PATH, что у наград сессии) и 100 xp в «На характеристики»
//  (rules/character.mjs). Предел 45 — по ПОСТОЯННОМУ Бесчестию (без наркотиков
//  и прочих временных слагаемых, rules/session-rewards.mjs::permanentInfamy).
//  Чистые функции; запись — sheets/tabs/advance.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { permanentInfamy, INFAMY_PATH } from "./session-rewards.mjs";

export const INFAMY_XP_COST = 100;
export const INFAMY_BUY_LIMIT = 45;
export const INFAMY_BOUGHT_PATH = "system.experience.infamyBought";

const int = v => Math.trunc(Number(v) || 0);
export const infamyBought = actor => Math.max(0, int(actor?.system?.experience?.infamyBought));

/** Можно ли купить ещё 1 Inf: {ok, reason}. */
export function infamyBuyGate(actor) {
  if (permanentInfamy(actor) >= INFAMY_BUY_LIMIT)
    return { ok: false, reason: `за опыт Бесчестие поднимается только до ${INFAMY_BUY_LIMIT}` };
  if (int(actor?.system?.experience?.current) < INFAMY_XP_COST)
    return { ok: false, reason: `нужно ${INFAMY_XP_COST} свободного опыта` };
  return { ok: true, reason: "" };
}

/** Правка актора: купить 1 Inf. */
export function infamyBuyUpdate(actor) {
  return {
    [INFAMY_PATH]: int(actor?.system?.characteristics?.inf?.base) + 1,
    [INFAMY_BOUGHT_PATH]: infamyBought(actor) + 1
  };
}

/** Правка актора: вернуть последнюю покупку (null — возвращать нечего). */
export function infamyRefundUpdate(actor) {
  if (!infamyBought(actor)) return null;
  return {
    [INFAMY_PATH]: Math.max(0, int(actor?.system?.characteristics?.inf?.base) - 1),
    [INFAMY_BOUGHT_PATH]: infamyBought(actor) - 1
  };
}

/** Опыт, потраченный на Бесчестие. */
export const infamyXpSpent = actor => infamyBought(actor) * INFAMY_XP_COST;
