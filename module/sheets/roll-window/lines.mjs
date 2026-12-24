// module/sheets/roll-window/lines.mjs
// Расчёт чека окна броска: из каких строк сложился Порог одной стороны теста.
// Чистый модуль. Число в чеке и число в броске берутся отсюда же (modifierOf).

import { SKILL_RANKS } from "../../constants/characteristics.mjs";
import { assistThresholdBonus } from "../../rules/assists.mjs";

const sum = list => list.reduce((n, x) => n + (Number(x?.value) || 0), 0);

/**
 * Что Навык добавил к Характеристике, поимённо.
 * @param {?{rank?:string, mod?:number}} entry запись Навыка; null — тест без Навыка
 * @param {number} bonus вся разница между Целью теста и Характеристикой
 */
export function rankParts(entry, bonus) {
  const all = Number(bonus) || 0;
  if (!entry) return all ? [{ label: "Поправка теста", value: all }] : [];
  const rank = SKILL_RANKS[entry.rank] ?? SKILL_RANKS.untrained, mod = Number(entry.mod) || 0;
  return [
    { label: rank === SKILL_RANKS.untrained ? "Навык не обучен" : `Ранг «${rank.label}»`, value: rank.bonus },
    { label: "Поправка Навыка", value: mod },
    { label: "Прочее к Навыку", value: all - rank.bonus - mod }
  ].filter(p => p.value);
}

/** «Ополовинить штраф» действует на сумму ручной поправки и отмеченного, плюс не трогает. */
const halved = (raw, picked) => (raw < 0 && picked.some(p => p.halve) ? -Math.floor(-raw / 2) : raw);

/** Модификатор броска одним числом: ручная поправка, отмеченное, Ассистенты, Усиление. */
export function modifierOf({ manual = 0, picked = [], assists = 0, infamy = 0 } = {}) {
  return halved(manual + sum(picked), picked) + assistThresholdBonus(assists) + infamy;
}

/**
 * Одна сторона теста. Характеристика, Сложность, ручная поправка и Усиление стоят
 * в окне своими полями, поэтому в lines их нет, а в total они есть.
 * @returns {{lines: {label:string, value:number|string|null, off?:string}[], target:number, modifier:number, total:number}}
 *   target — Характеристика с Рангом, modifier — всё, что включил игрок, кроме Сложности
 */
export function testSide({
  base = 0, rank = [], difficulty = 0, auto = [], picked = [], manual = 0, assistants = [], infamy = 0, prefix = ""
} = {}) {
  const raw = manual + sum(picked), back = halved(raw, picked) - raw;
  const halver = back ? picked.find(p => p.halve) : null;
  const lines = [
    ...rank,
    ...auto.map(m => ({ label: m.label, value: Number(m.value) || 0 })),
    ...picked.map(p => ({ label: p.label, value: (p.value + (p === halver ? back : 0)) || p.word || null, off: p.key })),
    ...assistants.map(a => ({
      label: `Помогает ${a.name}${a.beyondCap ? ", сверх лимита" : ""}`, value: assistThresholdBonus(1), off: `${prefix}as:${a.uuid}`
    }))
  ];
  const target = base + sum(rank), modifier = modifierOf({ manual, picked, assists: assistants.length, infamy });
  return { lines, target, modifier, total: target + difficulty + sum(auto) + modifier };
}
