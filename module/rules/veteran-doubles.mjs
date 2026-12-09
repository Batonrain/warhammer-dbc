// module/rules/veteran-doubles.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Ветеран Долгой Войны (core стр. 114): что даёт ДУБЛЬ, выпавший при «обращении»
//  броска, и бонус Боевого Мудреца. Само обращение — записи Конструктора на
//  Талантах (rules/reroll-pick.mjs). Какой Талант обращал — видно по подписи
//  переброса: её игрок и выбирает в окне.
// ════════════════════════════════════════════════════════════════════════════

import { hasItemNamed } from "./req-atom.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { isItemActivated } from "./item-activation.mjs";

const isDouble = rv => { const n = Number(rv) || 0; return n >= 11 && n <= 99 && n % 11 === 0; };
const isReverse = reroll => !!reroll && (reroll.mode === "reverse" || !!reroll.reverse);
const labelHas = (reroll, text) => isReverse(reroll) && String(reroll.label ?? "").includes(text);

/**
 * Строитель Мостов и Прозелит: «Если он выбрасывает при этом дубль, он удваивает
 * количество Успехов, или превращает Провал в 1 Успех».
 * @returns {{autoSuccess:boolean, mul:number}|null}
 */
export function socialDouble(reroll, rv, { success }) {
  if (!isDouble(rv) || !(labelHas(reroll, "Строитель Мостов") || labelHas(reroll, "Прозелит"))) return null;
  return success ? { autoSuccess: false, mul: 2 } : { autoSuccess: true, mul: 1 };
}

/** Лорд Жнец: дубль на атаке — Избегать нельзя, попадание ещё по одному рядовому в 2 м. */
export const lordReaperDouble = (reroll, rv) => isDouble(rv) && labelHas(reroll, "Лорд Жнец");

/** Убийца Чемпионов: дубль на атаке — Помеха на Избегания от неё. */
export const slayerDouble = (reroll, rv) => isDouble(rv) && labelHas(reroll, "Убийца Чемпионов");

/** Крадущийся в Тенях (включён): дубль на атаке из скрытности — +2d10 урона. */
export function shadowStalkerDice(actor, rv, { fromStealth = false } = {}) {
  if (!fromStealth || !isDouble(rv)) return 0;
  const talent = [...(actor?.items ?? [])].find(i => hasItemNamed({ items: [i] }, "Shadow Stalker", ["talent"]));
  return isItemActivated(talent) ? 2 : 0;
}

const LORE_GROUPS = ["forbiddenLore", "commonLore", "scholasticLore"];

/**
 * Боевой Мудрец: «+3 на все встречные тесты и реакции против его действий и ещё
 * +3 за каждый уровень этого Знания выше +0». Каким Знанием распознан противник,
 * отмечает игрок — по галочке на каждый уровень Знаний, который у него есть.
 */
export function warSageRules(actor, ctx = {}) {
  if (!hasItemNamed(actor, "War Sage", ["talent"])) return [];
  const reaction = ctx.evasion === true || ctx.skill === "dodge" || ctx.skill === "parry" || ctx.contest === true;
  const against = ["skill", "char"].includes(ctx.kind) && !!ctx.targetActor;
  if (!reaction && !against) return [];
  const bonuses = new Set(LORE_GROUPS.flatMap(g => [...(actor.system?.groupSkills?.[g] ?? [])])
    .map(e => SKILL_RANKS[e?.rank]?.bonus).filter(b => b >= 0));
  return [...bonuses].sort((a, b) => a - b).map(b => ({
    id: `veteran.warSage.${b}`, label: "Боевой Мудрец", when: {},
    effects: [{ kind: "rollBonus", target: "all", value: 3 + 3 * (b / 10), askOnly: true,
      label: `Боевой Мудрец: противник распознан Знанием +${b}` }]
  }));
}
