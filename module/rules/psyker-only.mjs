// module/rules/psyker-only.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Навыки только для псайкеров (core-12-m п.4, Основная книга, «Навыки»):
//  Psyniscience и Forbidden Lore (Warp, Daemons and Psykers) может изучать
//  только псайкер. Признак специализации — psykerOnly
//  (constants/skill-specializations.mjs), у Психочутья — сам Навык.
//  Пробудившийся псайкер (system.isPsyker) получает доступ сразу.
// ════════════════════════════════════════════════════════════════════════════

import { SKILL_SPECIALIZATIONS } from "../constants/skill-specializations.mjs";

export const PSYKER_ONLY_SKILLS = ["psyniscience"];

/** Псайкер ли персонаж для этой проверки. */
export function isPsykerActor(actor) {
  const s = actor?.system ?? {};
  return !!s.isPsyker || (Number(s.psyker?.rating) || 0) > 0;
}

/**
 * Почему нельзя поднять ранг: строка для предупреждения, "" — можно.
 * @param {{skill?:string, group?:string, specKey?:string, rank?:string}} what
 */
export function psykerOnlyBlock(actor, { skill = "", group = "", specKey = "", rank = "" } = {}) {
  if (!rank || rank === "untrained") return "";
  if (isPsykerActor(actor)) return "";
  if (skill && PSYKER_ONLY_SKILLS.includes(skill)) return "Психочутьё может изучать только псайкер.";
  const spec = group && specKey ? (SKILL_SPECIALIZATIONS[group] ?? []).find(s => s.key === specKey) : null;
  if (spec?.psykerOnly) return `«${spec.ru || spec.label || specKey}» может изучать только псайкер.`;
  return "";
}
