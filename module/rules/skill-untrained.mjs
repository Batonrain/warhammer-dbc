// module/rules/skill-untrained.mjs
// Сноска ² (книга, стр. 57): Psyniscience и Forbidden Lore (а у групп — Operate
// Aeronautica/Voidship) нельзя использовать неизученными — тест недоступен
// вовсе, а не −20. Лист персонажа проверяет это сам (actor-sheet.mjs::
// blockedUntrained); здесь та же проверка для обходных путей — делегированный
// тест от эффекта, ответ во встречном тесте, лист Орды (Sahara task-8f82).

import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { SKILL_SPECIALIZATIONS } from "../constants/skill-specializations.mjs";

/** Нельзя бросать: одиночный Навык с cannotUntrained и rank «untrained». */
export function skillBlockedUntrained(actor, skillKey) {
  const def = SKILLS_DEF[skillKey];
  if (!def?.cannotUntrained) return false;
  return (actor?.system?.skills?.[skillKey]?.rank ?? "untrained") === "untrained";
}

/** То же с предупреждением; true — бросок отменён. */
export function warnSkillBlockedUntrained(actor, skillKey) {
  if (!skillBlockedUntrained(actor, skillKey)) return false;
  const label = SKILLS_DEF[skillKey]?.label ?? skillKey;
  globalThis.ui?.notifications?.warn(`${actor?.name ?? ""}: ${label} нельзя использовать неизученным — тест не проводится.`);
  return true;
}

// ── Неизученная специализация группы (просьба Сергея 25.12) ──────────────────
// Книга, стр. 57: «Большая часть Навыков может быть использована, даже когда они
// не изучены, но тест получает штраф −20»; нельзя только по сноске ² — вся группа
// Forbidden Lore, у Operate — Aeronautica и Voidship. Список того, что можно
// бросить у группы без записи на листе. Штраф группы — system.groupSkillUntrainedBonus
// (rules/character.mjs: −20, смягчённый, «не ниже +0» Вложенных Знаний, зомби).


/** [{ specKey, specialty, label, char, total }] — специализации группы, доступные неизученными. */
export function untrainedSpecChoices(actor, groupKey) {
  const def = GROUP_SKILLS_DEF[groupKey];
  if (!def || def.cannotUntrained) return [];
  const sys = actor?.system ?? {};
  const own = Array.isArray(sys.groupSkills?.[groupKey]) ? sys.groupSkills[groupKey] : [];
  const has = spec => own.some(e => e?.specKey === spec.key
    || String(e?.specialty ?? "").trim().toLowerCase() === spec.label.toLowerCase());
  const bonus = Number(sys.groupSkillUntrainedBonus?.[groupKey] ?? -20);
  return (SKILL_SPECIALIZATIONS[groupKey] ?? [])
    .filter(spec => !spec.free && !spec.cannotUntrained && !has(spec))
    .map(spec => {
      const char = spec.char || def.char;
      return { specKey: spec.key, specialty: spec.label, label: `${def.label}: ${spec.ru}`, char,
        total: (Number(sys.characteristics?.[char]?.total) || 0) + bonus };
    });
}

// ── Навигация (Варп) в Путешествии по Варпу (домашнее правило Сергея 26.12, 5Б) ──
// Неизученной не бросается: без изученной специализации Варп у Проводника тест не проводится
// (раньше шёл от −20). value — выбор навыка в окне Путешествия (constants/rituals.mjs::buildRitualSkills).
export function warpNavigationBlocked(actor, value) {
  const m = /^group:navigation:(\d+)$/.exec(String(value ?? ""));
  const e = m ? actor?.system?.groupSkills?.navigation?.[Number(m[1])] : null;
  if (!e || (e.rank ?? "untrained") === "untrained") return true;
  return !(e.specKey === "warp" || /warp|варп/i.test(String(e.specialty ?? e.name ?? "")));
}
