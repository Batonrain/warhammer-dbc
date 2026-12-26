// module/rules/imperative-effects.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Эффекты простых Императивов на целях (core-7 п.6, книга «Пастырь Императивов», стр. 367–392):
//   • Защитник — +30 к тестам BS, −30 к тестам WS;
//   • Завоеватель — +30 к тестам WS, −30 к тестам BS;
//   • Оплот — +4 к AP высокотехнологичной брони, SPD −3 до минимума 1;
//   • Агрессор — SPD +3, AP высокотехнологичной брони −4 до минимума 1.
//
//  Числа — в TECH_IMPERATIVES (constants/tech-imperatives.mjs). Носитель
//  Императива на цели (rules/imperative.mjs) несёт:
//   • testMods во флаге imperativeBonuses — читает источник правил
//     «imperative» (rules/sources.mjs → imperativeRules): тест BS и стрельба,
//     тест WS и рукопашная;
//   • AP и SPD — ActiveEffect носителя (imperativeTargetChanges), посчитанный
//     в момент наложения: «до минимума 1» зависит от брони и SPD цели, а
//     Императив держится до конца следующего Хода техножреца.
//  «Высокотехнологичная броня» — надетая, не на хранении и без свойства
//  «Примитивное» (тот же признак, что у Инфограждения, apps/infoguard.mjs).
//  Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

import { activeImperativeBonuses } from "./imperative.mjs";
import { spdOfMovement } from "./speed-multipliers.mjs";

export const AP_LOCS = ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"];

const isPrimitive = armor => (armor?.system?.properties ?? []).some(p => (p?.key ?? p) === "primitive");

/** AP высокотехнологичной брони по зонам (лучшая надетая). */
export function highTechArmourAp(actor) {
  const out = Object.fromEntries(AP_LOCS.map(l => [l, 0]));
  for (const a of actor?.items ?? []) {
    if (a?.type !== "armor" || !a.system?.equipped || a.system?.stored || isPrimitive(a)) continue;
    for (const l of AP_LOCS) out[l] = Math.max(out[l], Number(a.system?.[l]) || 0);
  }
  return out;
}

/**
 * ActiveEffect-изменения носителя для цели: AP высокотехнологичной брони и
 * SPD с учётом «до минимума 1». Пусто — Императив не меняет ни того, ни другого.
 */
export function imperativeTargetChanges(target, config = {}) {
  const changes = [];
  const add = (key, value) => changes.push({ key, type: "add", value: String(value), phase: "initial", priority: 0 });
  const apDelta = Number(config.highTechAp) || 0;
  if (apDelta) {
    const ap = highTechArmourAp(target);
    for (const l of AP_LOCS) {
      if (ap[l] <= 0) continue;
      const d = apDelta > 0 ? apDelta : -Math.min(-apDelta, Math.max(0, ap[l] - 1));
      if (d) add(`system.armorBonus.${l}`, d);
    }
  }
  const spdDelta = Number(config.spd) || 0;
  if (spdDelta) {
    const spd = spdOfMovement(target?.system?.movement);
    const d = spdDelta > 0 ? spdDelta : -Math.min(-spdDelta, Math.max(0, spd - 1));
    if (d) add("system.movement.spdBonus", d);
  }
  // Характеристика (Песнь Беспощадного Кулака: +20 к S) — в totalFx, фаза initial: так растут
  // и S.b, и рукопашный урон, и Навыки от S (по готовому total в final менялся только тест S).
  for (const [k, v] of Object.entries(config.charTotal ?? {})) {
    if (Number(v)) changes.push({ key: `system.characteristics.${k}.totalFx`, type: "add", value: String(Number(v)), phase: "initial", priority: 0 });
  }
  return changes;
}

const TEST_TARGETS = {
  bs: ["basedon:bs", "weapon:ranged"],
  ws: ["basedon:ws", "weapon:melee"]
};

/** Правила-модификаторы тестов от активного Императива актора (источник правил). */
export function imperativeRules(actor) {
  const b = activeImperativeBonuses(actor);
  // Эффекты правил Императива (пачка Ж: перебросы Благословения, Железной Души, Машинного Гнева).
  const extra = (b?.rules ?? []).map((effect, i) => ({ id: `imperative.rule.${i}`,
    label: effect.label || b.label || "Императив", effects: [effect] }));
  const mods = b?.testMods;
  if (!mods) return extra;
  return [...extra, ...Object.entries(mods).filter(([k, v]) => TEST_TARGETS[k] && Number(v)).map(([k, v]) => ({
    id: `imperative.${k}`,
    // Число в подпись не вписываем: строка окна показывает значение отдельной колонкой —
    // иначе выходило «BS +30 +30», будто бонус двойной (Sahara task-37bf).
    label: `${b.label || "Императив"}: тесты ${k.toUpperCase()}`,
    effects: [{ kind: "rollBonus", target: TEST_TARGETS[k], value: Number(v), auto: true }]
  }))];
}
