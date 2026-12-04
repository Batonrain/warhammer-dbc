// module/rules/signum.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Сигнум (снаряжение, core стр. 243; справка Аудита «Снаряжение» С-3б):
//  «Целеуказательное устройство … как оружие со свойством Independent.
//  «Стрельба» из Сигнума попадает автоматически и до начала следующего Хода
//  персонажа, или пока цель не покинет его поле зрения, все союзники, имеющие
//  синхронизированные с ним по воксу ретинальные дисплеи, получают +10 на все
//  тесты BS против «подсвеченной» цели. Эффект нескольких Сигнумов не
//  складывается». Good.Q — +15; Best.Q — как Good.Q, плюс отказ от своих атак
//  даёт союзникам перебросы (за столом); Poor.Q — ручная наводка, не стрелять
//  другим оружием в тот же Ход (за столом).
//
//  «Выстрел» — кнопка предмета (combat/signum.mjs): цель — выбранный токен,
//  Атака без броска. Метка signumTarget лежит на НОСИТЕЛЕ и живёт до начала его
//  следующего Хода (rules/turn-flags.mjs). Союзник — тот же «свой» по
//  расположению токена, что и носитель; «синхронизированный дисплей» — любой
//  надетый ретинальный дисплей (предмет по имени или метка device.retinalDisplay,
//  как у модов оружия, combat/weapon-mods.mjs). Поле зрения не проверяется.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { itemHasKey } from "./item-marker.mjs";
import { retinalDisplayBlocked } from "./vision-aids.mjs";

const NS = "warhammer-dbc";
export const SIGNUM_FLAG = "signum";
export const SIGNUM_TARGET_FLAG = "signumTarget";
const DISPLAY = { name: "Retinal Display" };
const DISPLAY_KEY = "device.retinalDisplay";

/** Бонус Сигнума по Качеству предмета. */
export function signumBonus(item) {
  return ["good", "best"].includes(item?.system?.quality) ? 15 : 10;
}

/** Надетый ретинальный дисплей, от которого есть польза. */
export function hasRetinalDisplay(actor, isActive = () => true) {
  if (retinalDisplayBlocked(actor)) return false;
  return [...(actor?.items ?? [])].some(i => (itemHasName(i, DISPLAY.name) || itemHasKey(i, DISPLAY_KEY)) && isActive(i));
}

/**
 * Бонус BS союзника против цели. marks — [{ holder, mark, ally }]: метка
 * signumTarget носителя и «свой ли он атакующему». Несколько Сигнумов не
 * складываются — берётся больший.
 */
export function signumBonusFor(attacker, target, marks = [], { hasDisplay = false } = {}) {
  if (!attacker || !target || !hasDisplay) return null;
  const tu = target.uuid ?? null, ti = target.id ?? null;
  let best = null;
  for (const { holder, mark, ally } of marks) {
    if (!mark || !ally || holder === attacker) continue;
    const hit = (tu && mark.actorUuid === tu) || (!tu && ti && mark.actorId === ti);
    if (!hit) continue;
    const v = Number(mark.bonus) || 0;
    if (!best || v > best.value) best = { value: v, holder: holder?.name ?? "" };
  }
  return best;
}

/** Правило окна атаки: +N к BS по подсвеченной цели. */
export function signumRules(best) {
  if (!best?.value) return [];
  const label = `Сигнум (${best.holder}): подсвеченная цель +${best.value}`;
  return [{ id: "gear.signum", label, when: {}, effects: [{ kind: "rollBonus", target: "attack", value: best.value, auto: true, label }] }];
}
