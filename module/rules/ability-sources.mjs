// module/rules/ability-sources.mjs
// Откуда у персонажа Черта или бесплатный Талант. Каждый выданный предмет
// помнит своего выдавшего (флаг grantedByItem), а тот — своего: «Сверхъест.
// Воля» пришла от Черты «Рубрика Аримана», а та от элитного архетипа. Вкладка
// «Черты» раскладывает строки по корню этой цепочки. Без Foundry.

import { mainName } from "../helpers/bi-name.mjs";

const NS = "warhammer-dbc";

/** Группы вкладки «Черты» по порядку показа. types — типы предмета-корня. */
export const TRAIT_GROUPS = [
  { key: "elite",     label: "Элитный архетип", types: ["eliteArchetype"], named: true },
  { key: "archetype", label: "Архетип",         types: ["archetype"],      named: true },
  { key: "mutation",  label: "Мутации и Дары",  types: ["mutation"] },
  { key: "talent",    label: "От Талантов",     types: ["talent"] },
  { key: "origin",    label: "Раса, легион, родной мир", types: ["race", "subrace", "homeworld", "divination", "aspiration", "faction"] },
  { key: "implant",   label: "Импланты",        types: ["implant", "cybernetic"] },
  { key: "gear",      label: "Снаряжение",      types: ["armor", "armorMod", "weapon", "weaponMod", "forcefield", "gear", "tool", "runicWeave"] },
  { key: "other",     label: "Остальные",       types: [] }
];

/** Предмет, который выдал этот. */
export const giverOf = (item, byId) => byId.get(item?.flags?.[NS]?.grantedByItem) ?? null;

/**
 * Корень цепочки: первый выдавший, который сам не Черта (Черта, выданная
 * Чертой, стоит там же, где её родитель). null — источник не записан.
 */
export function rootGiver(item, byId) {
  const seen = new Set([item?.id]);
  let g = giverOf(item, byId);
  while (g?.type === "trait" && !seen.has(g.id)) {
    seen.add(g.id);
    const next = giverOf(g, byId);
    if (!next) break;
    g = next;
  }
  return g;
}

/** Ключ группы для Черты. Черты легиона флага не несут, у них подписан источник. */
export function traitGroupKey(item, byId) {
  const root = rootGiver(item, byId);
  if (!root || root.type === "trait") {
    const own = root ?? item;
    return own?.system?.source === "Легион" ? "origin" : "other";
  }
  return TRAIT_GROUPS.find(g => g.types.includes(root.type))?.key ?? "other";
}

/**
 * Подпись источника в строке. Одного и двух выдавших называем по имени, больше
 * считаем: рейтинг в строке общий, и видно, что он сложился.
 * @returns {{text: string, title: string}|null}
 */
export function sourceChip(items, byId) {
  const names = items.map(i => {
    const g = giverOf(i, byId);
    return g ? mainName(g.name) : (i?.system?.source === "Легион" ? "Легион" : "");
  });
  const known = names.filter(Boolean);
  if (!known.length) return null;
  const uniq = [...new Set(known)];
  const title = uniq.join(", ");
  return { text: uniq.length <= 2 ? title : `источников: ${uniq.length}`, title };
}

/**
 * Разложить строки Черт по источникам. Строка — склейка одноимённых предметов
 * (merge-abilities.mjs), её место решает первый из них. Черта, которую выдала
 * другая Черта с листа, встаёт сразу под ней (parent).
 *
 * @param {Array<{id, items}>} rows  строки таблицы Черт, items — их предметы
 * @param {Map} byId                 все предметы актора
 * @returns {Array<{key, label, count, rows}>} непустые группы
 */
export function groupTraitRows(rows, byId) {
  const rowOf = new Map();
  for (const r of rows) for (const i of r.items) rowOf.set(i.id, r);

  const parentOf = r => {
    const p = r.items.length ? giverOf(r.items[0], byId) : null;
    const row = p?.type === "trait" ? rowOf.get(p.id) : null;
    return row && row !== r ? row : null;
  };
  const kids = new Map();
  const tops = [];
  for (const r of rows) {
    const p = parentOf(r);
    if (p) kids.set(p, [...(kids.get(p) ?? []), r]); else tops.push(r);
  }

  const placed = new Set();
  const place = (r, kid, out) => {
    if (placed.has(r)) return;
    placed.add(r);
    out.push({ ...r, kid });
    for (const k of kids.get(r) ?? []) place(k, true, out);
  };

  const groups = TRAIT_GROUPS.map(def => {
    const own = tops.filter(r => traitGroupKey(r.items[0], byId) === def.key);
    const out = [];
    for (const r of own) place(r, false, out);
    const name = def.named && own.length ? mainName(rootGiver(own[0].items[0], byId)?.name) : "";
    return { key: def.key, label: name ? `${def.label}: ${name}` : def.label, rows: out };
  });
  // Черты, выдавшие друг друга по кругу, корня не имеют: терять их нельзя.
  for (const r of rows) if (!placed.has(r)) place(r, false, groups.at(-1).rows);
  return groups.filter(g => g.rows.length).map(g => ({ ...g, count: g.rows.length }));
}
