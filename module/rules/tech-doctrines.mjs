// module/rules/tech-doctrines.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Доктрины Люминен меняют профиль других чудес, пока держатся в Процессах
//  (пачка Ж, стр. 376–392). Чистые функции; читает sheets/tabs/tech.mjs.
//   • Доктрина Фульгурит — Люминен Шок: Tearing, Pen +½I.b (окр.▲);
//   • Доктрина Корпускарии — Люминен Всплеск: Tearing, Pen +½ Успехов (окр.▲),
//     теряет тип Компенсатор;
//   • Доктрина Негавольт — урон любого Люминен: до 3 ⚙ за доп. кубик (спрашивает
//     лист), по Ненавистной — один кубик даром и не больше 2 ⚙ сверху.
//  Не сделано (Разобрать): тест T+0/Усталость и дуга Фульгурита; доп. Дуги
//  Корпускарии за ⚙; «Успехи после вычета Уклонения» — берутся Успехи активации;
//  у Негавольта — игнор Daemonic/Stuff of Nightmares и возврат ⚡ за убийства и боль.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName, hatredTargetsOf } from "./predicates.mjs";
import { anyTargetMatches } from "./talent-targets.mjs";

const doctrineOn = (actor, name) => [...(actor?.items ?? [])].some(i =>
  i?.type === "techPower" && i.system?.sustained && itemHasName(i, name));

/** Чудо — из подшколы Люминен. */
export const isLuminen = item => String(item?.system?.subtype ?? "").includes("Люминен");

/** Снимает ли активная Доктрина тип Компенсатор у этого чуда. */
export function doctrineDropsCompensator(actor, item) {
  return itemHasName(item, "Luminen Surge") && doctrineOn(actor, "Doctrina Corpuscarii");
}

/** Поправки профиля атаки: { props, pen, lines }. */
export function doctrineAttackMods(actor, item, { ib = 0, deg = 0 } = {}) {
  const out = { props: [], pen: 0, lines: [] };
  if (itemHasName(item, "Luminen Shock") && doctrineOn(actor, "Doctrina Fulgurite")) {
    const pen = Math.ceil(Math.max(0, Number(ib) || 0) / 2);
    out.props.push({ key: "tearing" }); out.pen += pen;
    out.lines.push(`Доктрина Фульгурит: Tearing, Pen +${pen}`);
  }
  if (itemHasName(item, "Luminen Surge") && doctrineOn(actor, "Doctrina Corpuscarii")) {
    const pen = Math.ceil(Math.max(0, Number(deg) || 0) / 2);
    out.props.push({ key: "tearing" }); out.pen += pen;
    out.lines.push(`Доктрина Корпускарии: Tearing, Pen +${pen} (½ Успехов), без Компенсатора`);
  }
  return out;
}

/**
 * Негавольт: «Ненавистная цель» — все цели подходят под Талант Hatred жреца.
 * Не скидка Цифровой Ненависти: та ещё требует свой Талант и вредящее чудо.
 */
export function negavoltHated(actor, targetActors) {
  if (!Array.isArray(targetActors) || !targetActors.length) return false;
  const hated = hatredTargetsOf(actor);
  return hated.length > 0 && targetActors.every(t => !!t && anyTargetMatches(hated, { targetActor: t }));
}

/** Негавольт: можно ли докупить кубики урона и сколько максимум (⚙). */
export function negavoltSpendMax(actor, item, { hated = false } = {}) {
  if (!isLuminen(item) || !doctrineOn(actor, "Doctrina Negavolt")) return 0;
  return hated ? 2 : 3;
}
