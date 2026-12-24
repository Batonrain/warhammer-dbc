// module/sheets/roll-window/calc.mjs
// Порог окна проверки, посчитанный по самой форме. Живой чек и кнопка броска берут числа
// отсюда же, поэтому показанное не расходится с брошенным. Правила здесь только читаются.

import { resolveTest, isMoraleOpposedSkill } from "../../rules/resolve-test.mjs";
import { withSocialFaction } from "../../rules/social-faction.mjs";
import { withSense } from "../../rules/awareness-talents.mjs";
import { testTargetList, parseTestTarget } from "../../rules/test-kind.mjs";
import { flightCombinedDodge } from "../../rules/flight-combined.mjs";
import { LOGIS_ROUTINE_RULE } from "../../rules/logis-phase2.mjs";
import { infamyBoostModOf } from "../../combat/infamy-boost.mjs";
import { plain } from "../attack/fields.mjs";
import { rankParts, testSide } from "./lines.mjs";

const charTotal = (actor, key) => Number(actor.system.characteristics?.[key]?.total) || 0;

/** Что игрок выбрал на одной стороне: Сложность, ручная поправка, отмеченное в меню. */
function readSide(form, { manual, difficulty, menu }) {
  const num = sel => parseInt(form.querySelector(sel)?.value) || 0;
  return {
    manual: num(manual), difficulty: num(difficulty),
    picked: [...form.querySelectorAll(`${menu} [data-value]:checked`)].map(({ dataset: d }) => ({
      key: d.mod, label: d.name, value: parseInt(d.value) || 0, halve: d.halve === "1", ruleId: d.ruleId, word: d.word
    }))
  };
}
const SIDE_A = { manual: "#skill-modifier", difficulty: "#test-difficulty", menu: "#test-menu" };
const SIDE_B = { manual: "#cmb-b-modifier", difficulty: "#cmb-b-difficulty", menu: "#cmb-b-menu" };

/**
 * @param {object} actor кто бросает
 * @param {object} p
 * @param {object} p.ctx контекст теста для правил, без выбора из окна
 * @param {?object} p.autoTarget цель, которую увидят автоматические поправки самого броска
 * @param {string} p.charKey Характеристика, с которой окно открыто
 * @param {boolean} p.fixedChar Характеристику сменить нельзя
 * @param {?object} p.entry запись Навыка (ранг и поправка)
 * @param {number} p.baseTotal Цель теста: Характеристика вместе с Рангом
 * @param {{label:string, value:number}[]} [p.recipient] поправки того, за кого бросают
 * @param {{a:object[], b:object[]}} p.helpers Ассистенты двух сторон
 */
export function testCalc(actor, { ctx, autoTarget, charKey, fixedChar, entry, baseTotal, recipient = [], helpers }) {
  const ownBase = charKey in (actor.system.characteristics ?? {}) ? charTotal(actor, charKey) : baseTotal;
  const rank = [...rankParts(entry, baseTotal - ownBase), ...recipient];

  // Пока окно открыто, актор не меняется, а чек пересобирается на каждое нажатие.
  const cache = new Map();
  const resolved = c => {
    const key = JSON.stringify([c.char, c.skill, c.socialFaction, c.sense, c.psychicDetect, !!c.targetActor]);
    if (!cache.has(key)) cache.set(key, resolveTest({ actor, ...c }));
    return cache.get(key);
  };
  const autoOf = (c, skip) => resolved({ ...c, targetActor: autoTarget }).autoMods
    .filter(m => m.ruleId !== skip && Number(m.value)).map(m => ({ label: plain(m.label), value: Number(m.value) }));
  const chosen = (form, base) => {
    const c = withSense(withSocialFaction(base, form.querySelector("#social-faction-select")?.value), form.querySelector("#sense-select")?.value);
    if (form.querySelector("#witchfinder-psychic")?.checked) c.psychicDetect = true;
    return c;
  };

  return {
    resolved,

    /** Тест, на который кликнули. */
    a(form) {
      const char = fixedChar ? charKey : form.querySelector("#skill-char-select")?.value || charKey;
      const context = chosen(form, { ...ctx, char }), own = readSide(form, SIDE_A);
      const base = char === charKey ? ownBase : charTotal(actor, char);
      // Логис Рутина не действует на Расширенный тест, и _runTest её там не считает.
      const extended = !!form.querySelector("#kind-extended")?.checked;
      const side = testSide({ base, rank, auto: autoOf(context, extended ? LOGIS_ROUTINE_RULE : null), ...own,
        infamy: infamyBoostModOf(form), assistants: helpers.a });
      return { char, base, ctx: context, difficulty: own.difficulty, picked: own.picked, ...side };
    },

    /** Второй тест Комбинированного. null — ещё не выбран. */
    b(form) {
      const value = form.querySelector("#cmb-b-target-select")?.value;
      if (!value) return null;
      const { skillKey, charKey: bookChar } = parseTestTarget(value, charKey);
      const char = form.querySelector("#cmb-b-char-select")?.value || bookChar, own = readSide(form, SIDE_B);
      const skill = skillKey ? actor.system.skills?.[skillKey] ?? {} : null;
      const bonus = skill ? (skill.total ?? -20) - charTotal(actor, bookChar) : 0;
      const context = chosen(form, { kind: "skill", char, skill: skillKey ?? undefined, targetActor: ctx.targetActor,
        ...(isMoraleOpposedSkill(skillKey) ? { morale: true } : {}) });
      const base = charTotal(actor, char);
      return {
        label: testTargetList().find(t => t.value === value)?.label ?? "", skillKey, bookChar, char, base, ctx: context, difficulty: own.difficulty,
        ...testSide({ base, rank: rankParts(skill, bonus), auto: autoOf(context), ...own, assistants: helpers.b, prefix: "b:" })
      };
    },

    /** Акробатика в полёте сама становится Комбинированной с Вождением (Aeronautica), стр. 30. null — не летит. */
    flight(total) {
      if (ctx.skill !== "acrobatics") return null;
      const ag = charTotal(actor, "ag"), rankBonus = (Number(actor.system.skills?.acrobatics?.total) || ag) - ag;
      return flightCombinedDodge(actor, { threshold: total, rankBonus })?.aero ?? null;
    }
  };
}
