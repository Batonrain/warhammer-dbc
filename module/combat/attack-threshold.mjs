// module/combat/attack-threshold.mjs
//
// Фаза 4 конвейера (docs/architecture-plan.md, этап 2) со стороны атаки: что
// диалог делает с отмеченными галочками, прежде чем бросить кубик.
//
// Тот же порядок, что у диалога броска навыка
// ([actor-sheet.mjs](../sheets/actor-sheet.mjs), `_showSkillRollDialog`):
// модификаторы складываются, и только потом итоговый штраф ополовинивается.
// Разойдись эти два места — одно и то же правило («Закалка» Схолы Прогениум)
// считалось бы в атаке иначе, чем в тесте навыка.

import { resolveWeaponPropsList, aggregateAuto } from "./weapon-properties.mjs";
import { getModEffects, mergeWeaponPropEntries }  from "./weapon-mods.mjs";
import { qualityEffects }                         from "../constants/quality.mjs";
import { ironGardenQuality }                      from "../rules/iron-garden.mjs";
import { isMechadendriteWeapon }                  from "../rules/mechadendrites.mjs";
import { weaponTrainingPenalty }                  from "../rules/weapon-training.mjs";
import { isVengeanceWeapon }                      from "../rules/revenant.mjs";
import { legionAttackPenalty, LEGION_FIT_FLAG, OVERSIZED_FIT_FLAG, GIANTS_ARMS_FLAG, wearsPowerArmour }
                                                  from "../rules/legion-fit.mjs";
import { ogrynAttackPenalty, OGRYN_FIT_FLAG }     from "../rules/ogryn-fit.mjs";
import { offHandAttackPenalty }                   from "../rules/off-hand.mjs";
import { hasRuleFlag }                            from "../rules/flags.mjs";
import { hasRetiarius }                           from "../rules/gladiator-arena.mjs";
import { attackCharOf, attackCharBest }           from "../rules/psy-arms.mjs";
import { meleeBaseBonus }                         from "../rules/berserker-talents.mjs";
import { secondRofBonus }                         from "../rules/full-fire.mjs";
import { grenadeSingleFallback }                  from "../rules/throwing-talents.mjs";
import { MELEE_STANCES }                          from "../constants/combat.mjs";
import { isIntegralAttack }                       from "./equipped-melee.mjs";

/**
 * Итоговый порог теста атаки.
 *
 * @param {number}   base          порог до ситуативных модификаторов
 * @param {number[]} mods          всё отмеченное: режим, прицел, обстановка, правила
 * @param {boolean}  halvePenalty  ополовинить итоговый штраф
 */
export function attackThreshold({ base, mods = [], halvePenalty = false }) {
  let sum = mods.reduce((acc, m) => acc + (Number(m) || 0), 0);
  // Округление в пользу игрока: −25 даёт −12, а не −13.
  if (halvePenalty && sum < 0) sum = -Math.floor(Math.abs(sum) / 2);
  return base + sum;
}

/**
 * Характеристика броска атаки: "ws" | "bs" | "wp".
 * Ретиарий (Гладиатор): метательное на цепи — WS вместо BS (rules/gladiator-arena.mjs).
 * anyChar — профиль «как WS, так и BS по выбору» (Модуль Ярнсрума): берётся лучшая.
 * Оружие психосил (Вихрь Клинков, джеты Верхом на Пламени, телекинетические руки): W вместо WS/BS.
 */
export function attackCharKey(actor, item, { isMelee, weaponClass, anyChar = false }) {
  const own = attackCharOf(item);
  if (own) return own;
  if (isMelee || (weaponClass === "thrown" && hasRetiarius(actor))) return "ws";
  const total = k => Number(actor.system?.characteristics?.[k]?.total) || 0;
  return (anyChar || attackCharBest(item)) && total("ws") > total("bs") ? "ws" : "bs";
}

/**
 * Штрафы за оружие не по сложению: Легион (стр. 179) и Огрины. Одни на окно
 * атаки, вторую руку и список «Бой».
 * @param {Array}  o.entries     свойства оружия вместе с модификациями и боеприпасом
 * @param {string} o.weaponType  тип оружия или выбранного профиля
 */
export function bodyFitPenalties(actor, item, { entries, isMelee, weaponType }) {
  const has = key => entries.some(e => e.key === key);
  const who = {
    size: actor.system?.size ?? 0,
    sBonus: actor.system?.characteristics?.s?.bonus ?? 0,
    // «кроме гранат»; свой кулак — часть тела, не оружие.
    isGrenade: weaponType === "grenade",
    isNatural: isIntegralAttack(item),
    // Best.Q Откатная Перчатка (wdbc-vsma): чужое оружие без штрафов за Размер
    // и Силу, «неудобная форма» −10 остаётся. Книга даёт её и Легиону, и Огринам.
    ignoresSizeStrength: hasRuleFlag(actor, OVERSIZED_FIT_FLAG)
  };
  return {
    legion: legionAttackPenalty({
      ...who, hasLegion: has("legion"), fitsLegion: hasRuleFlag(actor, LEGION_FIT_FLAG),
      // Giant's Arms / Оружие Гигантов (wdbc-3-65ff): в НАДЕТОЙ силовой броне
      // снимает все три слагаемых разом, «неудобная форма» тоже уходит.
      ignoresHandFit: hasRuleFlag(actor, GIANTS_ARMS_FLAG) && wearsPowerArmour(actor)
    }),
    ogryn: ogrynAttackPenalty({
      ...who, hasOgrynized: has("ogryned"), fitsOgryn: hasRuleFlag(actor, OGRYN_FIT_FLAG), isRanged: !isMelee
    })
  };
}

/**
 * «Оружейная» часть порога: всё, что зависит от КОНКРЕТНОГО оружия и от
 * характеристики, которой оно бьёт. Обстановка (укрытие, стойка цели, приём,
 * прицеливание) сюда не входит — она относится к атаке целиком.
 *
 * Нужна для второй руки (wdbc-rhr): её бросок уходил против порога ПЕРВОГО
 * оружия — то есть меч в левой руке катился по навыку стрельбы и с бонусами
 * пистолета. Считать обе руки одной функцией — единственный способ не дать им
 * разъехаться снова.
 *
 * @param {Actor}  actor
 * @param {Item}   item     оружие
 * @param {string} charKey  характеристика броска ("ws"/"bs")
 * @returns {number}
 */
export function weaponThresholdPart(actor, item, charKey) {
  const sys   = item?.system ?? {};
  const modFx = getModEffects(actor, item);
  const entries = mergeWeaponPropEntries(item, modFx);
  const wp    = aggregateAuto(resolveWeaponPropsList(entries));
  const melee = sys.weaponClass === "melee";
  const fit   = bodyFitPenalties(actor, item, { entries, isMelee: melee, weaponType: sys.weaponType });
  return (actor?.system?.characteristics?.[charKey]?.total ?? 0)
       + (sys.attackBonus  || 0)
       + (wp.attackMod     || 0)
       + (modFx.attackMod  || 0)
       // Качество даёт мод теста только рукопашному — так же, как в диалоге.
       + (melee ? (qualityEffects(item, ironGardenQuality(actor, item)).auto.testMod || 0) : 0)
       + fit.legion.total + fit.ogryn.total
       // Шаг За Шагом (стр. 73 Книги Аэльдари): +10 в рукопашной, безусловно.
       + (melee && wp.stepByStep ? 10 : 0)
       + weaponTrainingPenalty({ actor, weaponType: sys.weaponType,
                                 weaponClass: sys.weaponClass,
                                 isGrenade: sys.weaponType === "grenade",
                                 weaponName: item?.name ?? "",
                                 mechadendrite: isMechadendriteWeapon(item), pactWeapon: isVengeanceWeapon(item) }).total;
}

/**
 * Порог, с которым откроется окно атаки без цели и Прицеливания: оружие, рука,
 * База и Стойка, первый режим огня. Его показывает список «Бой». Обстановку и
 * боеприпас добавляет само окно.
 */
export function openingThreshold(actor, item) {
  const sys = item?.system ?? {}, melee = sys.weaponClass === "melee";
  const charKey = attackCharKey(actor, item, { isMelee: melee, weaponClass: sys.weaponClass });
  const own = weaponThresholdPart(actor, item, charKey) + offHandAttackPenalty(actor, item).value;
  if (!melee) {
    const mode = sys.rof_single > 0 || grenadeSingleFallback(sys) ? "single" : sys.rof_semi > 0 ? "semi" : sys.rof_full > 0 ? "full" : "";
    return own + secondRofBonus(mode, getModEffects(actor, item));
  }
  // Булава +10, Крюк −10 на не-Избирательные атаки (core.json, «Типы Рукопашного Оружия»).
  const shape = { "Булава": 10, "Крюк": -10 }[sys.meleeCategory] ?? 0;
  return own + shape + meleeBaseBonus(actor, actor.system.meleeBase || "standard")
    + (MELEE_STANCES[actor.system.meleeStance || "standard"]?.wsBonus ?? 0);
}
