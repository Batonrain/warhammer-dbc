// module/rules/psy-learn.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Изучение психосил (книга стр. 293, core-5 п.9) — вердикт до того, как сила
//  ляжет на лист. Читатель: sheets/actor-sheet.mjs::_onDropItem (перетаскивание
//  силы на лист персонажа; ГМ с зажатым Shift — без проверок: стартовые силы,
//  NPC). Модуль чистый.
//
//   • бPR ≥ требуемого PR — иначе отказ;
//   • своя дисциплина Фокуса — только опыт; чужая — наставник или литература
//     (решает ГМ, окно спрашивает);
//   • Тауматургия — не Фокусом; без наставника, если есть Forbidden Lore
//     (Psykers) (уровень из требований силы сверяет стол);
//   • Колдовство и Демонология — не Фокусом; не-Хаосит +1 Порчи за изучение
//     Колдовства (и за каждую успешную манифестацию — sheets/tabs/psychic.mjs);
//   • Высшее Колдовство — только Хаосит без Покровительства Богов;
//   • дисциплина бога — только с Покровительством этого бога.
// ════════════════════════════════════════════════════════════════════════════

import { effectiveFocusDisciplines } from "./psy-focus.mjs";
import { blocksHighSorcery } from "./perfect-sorcerer.mjs";

const GODS = { khorne: "Кхорна", nurgle: "Нургла", tzeentch: "Тзинча", slaanesh: "Слаанеш" };
const GOD_NAME = { khorne: "Кхорн", nurgle: "Нургл", tzeentch: "Тзинч", slaanesh: "Слаанеш" };
/** Дисциплины, которые нельзя выучить через Фокус. */
const NOT_BY_FOCUS = new Set(["thaumaturgy", "sorcery", "highSorcery", "daemonology"]);

const isHeretic = actor => actor?.system?.alignment === "heretic";

function knowsLorePsykers(actor) {
  const list = actor?.system?.groupSkills?.forbiddenLore;
  return Array.isArray(list) && list.some(s => /psyker/i.test(String(s?.specialty ?? "")) && s?.rank && s.rank !== "untrained");
}

/**
 * @returns {{block: ?string, needMentor: boolean, corruption: number, notes: string[]}}
 */
export function psyLearnVerdict(actor, power) {
  const sys = power?.system ?? {};
  const disc = String(sys.discipline || "");
  const bpr = Number(actor?.system?.psyker?.rating) || 0;
  const need = Number(sys.prRequired) || 0;
  const out = { block: null, needMentor: false, corruption: 0, notes: [] };
  if (need > bpr) {
    out.block = `нужен PR ${need}, а бPR ${bpr}`;
    return out;
  }
  const patron = String(actor?.system?.patronGod || "");
  if (disc === "highSorcery") {
    if (!isHeretic(actor)) { out.block = "не-Хаосит не может изучать Высшее Колдовство"; return out; }
    if (blocksHighSorcery(patron)) { out.block = "Высшее Колдовство учат только без Покровительства Богов"; return out; }
  }
  if (GODS[disc] && patron !== disc) {
    out.block = `психосилы ${GODS[disc]} учат только под Покровительством ${GODS[disc]} (${GOD_NAME[disc]})`;
    return out;
  }
  if (disc === "sorcery" && !isHeretic(actor)) {
    out.corruption = 1;
    out.notes.push("не-Хаосит: +1 Порчи за изучение Колдовства");
  }
  if (disc === "thaumaturgy") {
    out.needMentor = !knowsLorePsykers(actor);
    if (!out.needMentor) out.notes.push("Тауматургия: по Forbidden Lore (Psykers) — уровень из требований сверьте");
    return out;
  }
  const byFocus = !NOT_BY_FOCUS.has(disc) && effectiveFocusDisciplines(actor).includes(disc);
  out.needMentor = !byFocus;
  return out;
}
