// module/rules/psy-schools.mjs
// Психосилы на «Мистике»: по школам (школа = Дисциплина), внутри по алфавиту,
// поиск по русскому и английскому названию. Без Foundry, см. test/rules.

import { mainName } from "../helpers/bi-name.mjs";

const NO_SCHOOL = "Без Дисциплины";

/** Для сравнения в поиске: регистр и «ё» не важны. */
export const searchKey = s => String(s ?? "").trim().toLowerCase().replaceAll("ё", "е");

/** Подходит ли сила под запрос. Пустой запрос подходит всем. */
export const matchesPower = (name, query) => searchKey(name).includes(searchKey(query));

/**
 * @param {Array<{name, disciplineLabel, hasFocus, isSustained}>} powers строки таблицы
 * @returns {Array<{key, label, focus, sustained, powers}>}
 */
export function psySchools(powers = []) {
  const byLabel = new Map();
  for (const p of powers) {
    const label = p.disciplineLabel || NO_SCHOOL;
    if (!byLabel.has(label)) byLabel.set(label, { key: label, label, focus: false, sustained: 0, powers: [] });
    const school = byLabel.get(label);
    school.powers.push(p);
    if (p.hasFocus)    school.focus = true;
    if (p.isSustained) school.sustained++;
  }
  const schools = [...byLabel.values()].sort((a, b) =>
    (a.label === NO_SCHOOL) - (b.label === NO_SCHOOL) || a.label.localeCompare(b.label, "ru"));
  for (const s of schools) s.powers.sort((a, b) => mainName(a.name).localeCompare(mainName(b.name), "ru"));
  return schools;
}
