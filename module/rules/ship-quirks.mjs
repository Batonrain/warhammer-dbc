// module/rules/ship-quirks.mjs
// ════════════════════════════════════════════════════════════════════════════
//  СТРАННОСТИ КОРАБЛЯ (Книга Пустоты v4): Предыстория 1d100 и Характер
//  машинного духа 1d10 (гл. I, «Странности»), для нового корабля — Таблица
//  Обстоятельств постройки 1d10 (гл. VIII). Чистые функции без Foundry.
//
//  Каждая строка несёт Свойства, которые действуют на корабль ВСЕГДА — они
//  ложатся в ship.system.history/spirit.shipProps и считаются rules/ship.mjs
//  как Свойства Корпуса. Условное («в бою», «в 5 ПЕ от планеты», «если
//  известно, откуда персонаж») и бесплатные узлы остаются текстом строки:
//  их решает ГМ.
// ════════════════════════════════════════════════════════════════════════════

const p = (key, rating, rating2) => (rating2 === undefined ? { key, rating } : { key, rating, rating2 });

/** Таблица Предысторий корабля, 1d100. `max` — верх диапазона. */
export const SHIP_HISTORIES = [
  { key: "reliquary",  max: 7,   label: "Реликварий",                        props: [] },
  { key: "haunted",    max: 14,  label: "Населённый призраками",             props: [p("highSpirit", -10), p("sensitive", 6), p("internalDefense", 5)] },
  { key: "emissary",   max: 21,  label: "Эмиссар",                           props: [p("controlFeatures", 5, "Intimidate"), p("controlFeatures", -5, "Charm, Deceive")] },
  { key: "wolf",       max: 28,  label: "Волк в овечьей шкуре",              props: [] },
  { key: "turbulent",  max: 35,  label: "Бурное прошлое",                    props: [] },
  { key: "deathCult",  max: 42,  label: "Культ Смерти",                      props: [p("highSpirit", -8), p("enduringSpirit", 2)] },
  { key: "hulk",       max: 49,  label: "Собранный из космического скитальца", props: [p("armored", 1), p("fast", 1), p("maneuverable", 3)] },
  { key: "warpEngine", max: 56,  label: "Капризный варп-двигатель",          props: [] },
  { key: "kabal",      max: 63,  label: "Кабала",                            props: [] },
  { key: "xenophile",  max: 70,  label: "Ксенофильский",                     props: [] },
  { key: "explorator", max: 76,  label: "Эксплоратор",                       props: [p("sensitive", 10), p("fast", -1), p("maneuverable", -5)] },
  { key: "pirate",     max: 82,  label: "Пиратское прошлое",                 props: [p("easyToRepair", 5), p("voidShadow", 10, 0), p("ruggedHull", -5)] },
  { key: "buried",     max: 88,  label: "Погребённый",                       props: [p("ruggedHull", "-1d5")] },
  { key: "fleet",      max: 94,  label: "Служба во Флоте",                   props: [] },
  { key: "crusade",    max: 100, label: "Ветеран Крестового похода",         props: [p("aimer", 10), p("voidShadow", -30, 0)] }
];

/** Таблица Характера машинного духа, 1d10 (индекс = бросок − 1). */
export const SPIRIT_QUIRKS = [
  { key: "troubleNose", label: "Нюх на неприятности", props: [p("sensitive", 5), p("armored", -1)] },
  { key: "unholy",      label: "Нечестивец",          props: [p("controlFeatures", 15, "Navigation (Warp)"), p("controlFeatures", -5, "W")] },
  { key: "proud",       label: "Воинственный гордец", props: [p("aimer", 5)] },
  { key: "defiant",     label: "Непокорный",          props: [] },
  { key: "stoic",       label: "Стоик",               props: [p("fast", -1)] },
  { key: "skittish",    label: "Норовистый",          props: [] },
  { key: "wrathful",    label: "Гневливый",           props: [] },
  { key: "unstoppable", label: "Непоколебимый",       props: [p("fast", -1), p("ruggedHull", 3)] },
  { key: "reckless",    label: "Безрассудный",        props: [] },
  { key: "ancient",     label: "Древний и мудрый",    props: [p("ruggedHull", -4)] }
];

/** Таблица Обстоятельств постройки, 1d10: какую Предысторию даёт постройка (null — нет, дух бросают дважды). */
export const BUILD_CIRCUMSTANCES = [null, "reliquary", "emissary", "explorator", "wolf", "xenophile", "kabal", "warpEngine", "haunted", "deathCult"];

// Поиск строки таблицы по диапазону, не тест d100.
export const historyByRoll = n => SHIP_HISTORIES.find(h => h.max >= n) ?? SHIP_HISTORIES.at(-1);
export const spiritByRoll  = d10 => SPIRIT_QUIRKS[Math.min(Math.max(d10, 1), 10) - 1];
export const historyByKey  = key => SHIP_HISTORIES.find(h => h.key === key) ?? null;
export const spiritByKey   = key => SPIRIT_QUIRKS.find(s => s.key === key) ?? null;
export const historyForBuild = d10 => historyByKey(BUILD_CIRCUMSTANCES[Math.min(Math.max(d10, 1), 10) - 1]);

/**
 * Свойства строки с брошенными кубиками («−1d5» → −3): кладутся на корабль
 * числами, чтобы итог не менялся от пересчёта к пересчёту.
 * @param {object} entry   строка таблицы
 * @param {(faces:number)=>number} die  бросок одного кубика
 */
export function rolledProps(entry, die) {
  return (entry?.props ?? []).map(prop => {
    const m = String(prop.rating).match(/^([+-]?)(\d*)d(\d+)$/);
    if (!m) return { ...prop };
    let sum = 0;
    for (let i = 0; i < (Number(m[2]) || 1); i++) sum += die(Number(m[3]));
    return { ...prop, rating: m[1] === "-" ? -sum : sum };
  });
}
