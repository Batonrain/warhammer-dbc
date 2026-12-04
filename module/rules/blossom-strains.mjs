// module/rules/blossom-strains.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Штаммы Цветения (Книга Болезней, «Цветение», стр. 29). Каждый штамм — свой
//  предмет пака (packs-src/diseases, поле system.strain); общие симптомы
//  (урон T по утрам, восстановление) — как у основного Цветения.
//  «Персонажи, имеющие покровительство Нургла, игнорируют все эффекты этой
//  болезни» — и вместо них получают свои (patron ниже).
//
//   poxus       — −20 к социальным тестам F и W, PR не выше 7 │ покровитель:
//                 +20 к тестам F и W (+49 против психосил и убеждения сдаться),
//                 нет Экстремального урона от вражеских атак, Крит. Эффекты −1
//                 и ещё −1 за каждые 7 T.b;
//   mortus      — каждое утро +1 Усталость (данные пака) │ покровитель: эффекты
//                 Усталости не действуют, +20 к тестам крафта;
//   necrosus    — нет T.b и Machine в Поглощении, AP всей брони −1 │ покровитель:
//                 T.b против любого урона, Natural Armour (1), в бою +1 за Раунд до 7;
//   dolorus     — непоглощённый урон → тест W+0 или ступор (Оглушён) 1+Провалы
//                 Раундов │ покровитель: Страх, Шок и Подавление не действуют;
//   tentarus    — Mutant (1) │ покровитель: Дар «Абсурдно Толстый» или Mutant (3);
//   technophage — поражает только Духов Машин │ покровитель: снаряжение не
//                 подвержено Haywire.
//  Чистый модуль: данные с предметов актора, без isItemActive (иммунитеты —
//  rules/disease-immunity.mjs::diseaseEffectsSuppressed с «все активны»).
// ════════════════════════════════════════════════════════════════════════════

import { diseaseEffectsSuppressed } from "./disease-immunity.mjs";

export const STRAIN_KEYS = ["poxus", "mortus", "necrosus", "dolorus", "tentarus", "technophage"];

export const isNurglePatron = actor => String(actor?.system?.patronGod ?? "") === "nurgle";

/**
 * Действующие штаммы актора: { strain, patron, item }. Покровитель — свои
 * эффекты всегда; иначе — только если болезнь не погашена иммунитетом.
 */
export function activeStrains(actor, isActive = () => true) {
  const patron = isNurglePatron(actor);
  return [...(actor?.items ?? [])]
    .filter(i => i?.type === "disease" && i.system?.active && STRAIN_KEYS.includes(i.system?.strain))
    // isActive — общий рубильник предметов: невыпитый Струп или снятая Метка иммунитета не дают (ревью).
    .filter(i => patron || !diseaseEffectsSuppressed(i, isActive))
    .map(i => ({ strain: i.system.strain, patron, item: i }));
}
const has = (actor, strain, patron, isActive) => activeStrains(actor, isActive).some(s => s.strain === strain && s.patron === patron);

/** Поглощение (combat/damage.mjs). */
export function strainAbsorption(actor, { round = 0, inCombat = false, isActive } = {}) {
  const necro = has(actor, "necrosus", false, isActive);
  const necroPatron = has(actor, "necrosus", true, isActive);
  return {
    noTbMachine: necro,                       // «не получает бонус T.b и Machine в расчёте поглощения»
    armourMinus: necro ? 1 : 0,               // «снижает AP всей носимой брони на −1»
    tbAlways: necroPatron,                    // «использовать T.b против любого урона»
    naturalArmour: necroPatron ? (inCombat ? Math.min(7, Math.max(1, Number(round) || 1)) : 1) : 0
  };
}

/** Поксус покровителя: без Экстремального урона, Крит. Эффекты слабее. */
export function strainCritGuard(actor, isActive) {
  if (!has(actor, "poxus", true, isActive)) return { noExtreme: false, critReduce: 0 };
  const tb = Math.max(0, Number(actor?.system?.characteristics?.t?.bonus) || 0);
  return { noExtreme: true, critReduce: 1 + Math.floor(tb / 7) };
}

/** Поксус: «PR не может превышать 7» (null — без потолка). */
export const strainPrCap = (actor, isActive) => has(actor, "poxus", false, isActive) ? 7 : null;
/** Мортус покровителя: «игнорирование эффектов от Усталости». */
export const strainIgnoresFatigue = (actor, isActive) => has(actor, "mortus", true, isActive);
/** Долорус покровителя: «игнорирование эффектов Страха, Шока и Подавления». */
export const strainImmuneConditions = (actor, isActive) => has(actor, "dolorus", true, isActive) ? new Set(["shocked", "pinned"]) : new Set();
/** Долорус: непоглощённый урон → тест W+0 или ступор. */
export const strainPainStupor = (actor, isActive) => has(actor, "dolorus", false, isActive);

/** Правила штаммов для источника blossomStrains (rules/sources.mjs). */
export function strainRules(actor, isActive) {
  const out = [];
  for (const { strain, patron, item } of activeStrains(actor, isActive)) {
    const id = `disease.strain.${strain}.${patron ? "patron" : "base"}.${item.id ?? item.name}`;
    const L = `🦠 ${item.name}`;
    const rule = effects => out.push({ id, label: `${item.name}${patron ? " (покровитель Нургла)" : ""}`, when: {}, effects });
    if (strain === "poxus") rule(patron ? [
      { kind: "rollBonus", target: "basedon:fel", value: 20, auto: true, label: `${L}: F +20` },
      { kind: "rollBonus", target: "basedon:wp", value: 20, auto: true, label: `${L}: W +20` },
      { kind: "rollBonus", target: "psychicPower", value: 29, auto: true, label: `${L}: против психосил до +49` },
      { kind: "rollBonus", target: "basedon:wp", value: 29, askOnly: true, label: `${L}: против убеждения сдаться (до +49)` }
    ] : [{ kind: "rollBonus", target: "social", value: -20, auto: true, label: `${L}: −20 к социальным` }]);
    if (strain === "mortus" && patron) rule([{ kind: "rollBonus", target: "skill:trade", value: 20, auto: true, label: `${L}: крафт +20` }]);
    if (strain === "dolorus" && patron) rule([{ kind: "grantFlag", target: "fear.immune" }]);
    if (strain === "technophage" && patron) rule([{ kind: "grantFlag", target: "weaponPropertyImmunity.haywire" }]);
  }
  return out;
}
