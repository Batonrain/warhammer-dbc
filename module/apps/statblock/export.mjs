// module/apps/statblock/export.mjs
// ════════════════════════════════════════════════════════════════════════
//  Конвертер профиля, обратная операция: лист → текст (мини-язык Книги Жертв,
//  разбор — parse.mjs). Без Foundry: актёр — любой объект с name/system/items.
//
//  known(kind, name) — есть ли такое имя в компендиумах. Чего там нет, того
//  конвертер на той стороне не найдёт, поэтому у своих Черт рядом идёт строка x
//  с текстом, а у своих Талантов текст дописывается через «=».
//
//  Числа берутся из ХРАНИМЫХ данных (_source), не из итоговых: прибавки
//  Талантов и Черт лист получателя посчитает заново, и бонус лёг бы дважды.
//  shortcut: дополнительные режимы оружия (system.profiles) в текст не идут;
//  у оружия из компендиума они вернутся вместе с ним, у самодельного — нет.
// ════════════════════════════════════════════════════════════════════════

import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import { IMPROVEMENT_BONUS } from "../../constants/characteristics.mjs";
import { CHAR_ORDER, SKILL_RANK_BY_MOD, DAMAGE_TYPE, parseTrait } from "./parse.mjs";
import { nameKeys, qualifiers, rowStrength, subtractFlat, traitArmour, unnaturalRatings } from "./build.mjs";

/** Типы актёров, которые формат умеет описать. */
export const EXPORT_TYPES = new Set(["character", "daemon", "demonPrince", "minion"]);

const MOD_BY_RANK = Object.fromEntries(Object.entries(SKILL_RANK_BY_MOD).map(([mod, rank]) => [rank, mod]));
const LETTER = Object.fromEntries(Object.entries(DAMAGE_TYPE).map(([letter, type]) => [type, letter]));
const CLASS_TEXT = { pistol: "Пистолет", basic: "Основное", heavy: "Тяжёлое", thrown: "Метательное",
  launcher: "Пусковое", stationary: "Стационарное" };
const ZONE_TEXT = [["head", "голова"], ["rightArm", "п. рука"], ["leftArm", "л. рука"], ["body", "торс"],
  ["rightLeg", "п. нога"], ["leftLeg", "л. нога"]];
/** Предметы, у которых в формате есть своя строка; остальное — снаряжение (e). */
const OWN_LINE = new Set(["weapon", "armor", "talent", "trait", "psychicPower"]);
const GEAR = new Set(["gear", "tool", "drug", "ammo", "forcefield", "cybernetic", "implant"]);

/** Одна строка без знаков, которыми формат делит поля. */
const clean = s => String(s ?? "").replace(/\s+/g, " ").replace(/\|/g, "/").replace(/==/g, "=").trim();

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: "\"", "#39": "'", "#x27": "'", nbsp: " " };
/** HTML заметок → абзацы { title, text }; title — жирное начало «Имя:». */
export function noteParagraphs(html) {
  return String(html ?? "").split(/<\/(?:p|li|h\d|div)>|<br\s*\/?>/i).map(part => {
    const plain = s => clean(s.replace(/<[^>]*>/g, "").replace(/&(#?\w+);/g, (m, k) => ENTITIES[k] ?? m));
    const m = part.match(/^\s*(?:<[^>]+>\s*)*?<(b|strong)>([^<]*):<\/\1>([\s\S]*)$/i);
    return m ? { title: plain(m[2]), text: plain(m[3]) } : { title: "", text: plain(part) };
  }).filter(p => p.title || p.text);
}

/** HTML предмета одной строкой. */
const plainText = html => noteParagraphs(html).map(p => (p.title ? `${p.title}: ` : "") + p.text).join(" ");

const isNumber = s => /^[+\-–−]?\d+(\s*\/\s*\d+)*$/.test(s);
/**
 * «Brutal Charge / Брутальный Натиск (X)» → { base:"Brutal Charge", tail:"" }; «(когти)» — в tail.
 * Число ищется в любых скобках: «Unnatural S (4) / Сверхъест. Сила» — рейтинг только в имени.
 */
function splitTitle(name) {
  const full = clean(name);
  const all = qualifiers(full);
  return { base: clean(full.replace(/\([^()]*\)/g, " ").split("/")[0]), tail: all.find(isNumber) ?? all.at(-1) ?? "" };
}

function skillLine(system) {
  const out = [];
  for (const [key, def] of Object.entries(SKILLS_DEF)) {
    const mod = MOD_BY_RANK[system.skills?.[key]?.rank];
    if (mod != null) out.push(`${def.en} +${mod}`);
  }
  for (const [key, def] of Object.entries(GROUP_SKILLS_DEF)) {
    for (const e of Object.values(system.groupSkills?.[key] ?? {})) {
      const mod = MOD_BY_RANK[e?.rank];
      if (mod == null) continue;
      // Запятая внутри одной специализации: «;» говорит разбору не делить по запятым.
      const spec = clean(e.specialty).replace(/;/g, ",");
      out.push(`${def.en}${spec ? ` (${spec}${spec.includes(",") ? ";" : ""})` : ""} +${mod}`);
    }
  }
  return out.join("; ");
}

function propText(p) {
  const def = WEAPON_PROPERTIES[p.key];
  const rating = def?.rating && p.rating != null && p.rating !== ""
    ? ` (${p.rating}${p.rating2 != null && p.rating2 !== "" ? `/${p.rating2}` : ""})` : "";
  return (def?.en || p.key) + rating;
}

/** Подпись, которую конвертер сложил в «Особенности» (build.mjs → weaponFromRow). */
const special = (s, label) =>
  String(s ?? "").match(new RegExp(`(?:^|\\. )${label}: (.*?)(?=\\. (?:Свойства|Хват|Тип|Дальность): |$)`))?.[1] ?? "";

function reloadText(v) {
  const s = String(v ?? "").trim();
  if (!s || s === "–" || s === "-") return "–";
  if (s === "½") return "Полу.";
  const n = Number(s);
  if (!Number.isFinite(n)) return clean(s);
  return Number.isInteger(n) ? `${n} Полн.` : `${n * 2} Полу.`;
}

const isMode = item => {
  const type = special(item.system.special, "Тип");
  return !!type && clean(item.name).endsWith(` (${type})`);
};

function weaponLine(item, sb, before) {
  const w = item.system;
  const props = [...(w.weaponProps ?? []).map(propText), special(w.special, "Свойства")].filter(Boolean).join(", ") || "–";
  // Неразобранный урон («†», «*») — как есть, без буквы типа.
  const letter = /^\d/.test(w.damage || "0") ? ` ${LETTER[w.damageType] ?? "I"}` : "";
  const name = clean(item.name);
  if (w.weaponClass === "melee") {
    const damage = subtractFlat(w.damage || "0", -rowStrength(w.weaponProps, sb));
    const type = special(w.special, "Тип") || "–";
    // Режим из строки m+ конвертер кладёт отдельным оружием «Имя (Тип)».
    const host = before.findLast(i => i.system.weaponClass === "melee" && !isMode(i));
    const head = isMode(item) && host && nameKeys(name)[0] === nameKeys(host.name)[0] ? [`m+ ${type}`]
      : ["m " + name, special(w.special, "Хват") || clean(w.grips) || "–", type];
    return [...head, w.range ?? 0, damage + letter, w.penetration ?? 0, props, w.balance ?? 0].join(" | ");
  }
  const range = special(w.special, "Дальность") || (w.range ? `${parseFloat(w.range) || clean(w.range)}м` : "–");
  const rof = [w.rof_single ? "О" : "–", w.rof_semi || "–", w.rof_full || "–"].join("/");
  return ["g " + name, CLASS_TEXT[w.weaponClass] ?? "Основное", range, rof, (w.damage || "0") + letter,
    w.penetration ?? 0, w.magazineMax || "–", reloadText(w.reload), props, w.weight || "–"].join(" | ");
}

/** Строка ap — броня итогом: надетое плюс Natural Armour/Machine (own), как в Книге Жертв. */
function armourLine(items, own) {
  if (!items.length) return own ? `ap Броня ${own}` : "";
  const zones = {};
  for (const [z] of ZONE_TEXT) {
    const ap = items.map(i => ({ v: Number(i.system[z]) || 0, stacks: i.system.stacks }));
    zones[z] = own + Math.max(0, ...ap.filter(a => !a.stacks).map(a => a.v))
      + ap.filter(a => a.stacks).reduce((n, a) => n + a.v, 0);
  }
  const name = items.map(i => clean(i.name).replace(/:/g, " ")).join(" + ");
  return `ap ${name}: ${ZONE_TEXT.map(([z, label]) => `${label} ${zones[z]}`).join(", ")}`;
}

/** Лист → текст профиля. Пустые строки пропускаются. */
export function actorToStatblock(actor, { known = () => true } = {}) {
  const system = actor.system ?? {};
  const stored = actor._source?.system ?? system;
  const all = [...(actor.items ?? [])];
  const FLAG = "warhammer-dbc";

  // Выданное другим Талантом или Чертой из компендиума тот выдаст получателю сам.
  const byId = new Map(all.map(i => [i.id ?? i._id, i]));
  const regranted = i => {
    const id = i.flags?.[FLAG]?.grantedByItem;
    const by = id && byId.get(id);
    return !!by && (by.type === "talent" || by.type === "trait") && known(by.type, by.name);
  };
  const items = all.filter(i => !regranted(i));
  const of = type => items.filter(i => i.type === type);

  const chars = Object.fromEntries(CHAR_ORDER.map(k => {
    const c = stored.characteristics?.[k];
    return [k, c ? (Number(c.base) || 0) + (Number(c.advance) || 0) + (IMPROVEMENT_BONUS[c.improvement] || 0) : null];
  }));

  const traits = [], rules = [];
  for (const i of of("trait")) {
    const { base, tail } = splitTitle(i.name);
    const word = /\p{L}/u.test(tail);
    // «Unnatural S (2)» с hasRating:false и rating:1 по умолчанию: настоящее число — в имени.
    const inName = !i.system.hasRating && isNumber(tail);
    const rated = !!i.system.hasRating && (!!i.system.rating || !word);
    const spec = !rated ? tail : word ? tail.replace(/^\d+\s*,\s*/, "") : "";
    const rating = [rated ? `${i.system.rating ?? 0}${i.system.hasRating2 ? `/${i.system.rating2 ?? 0}` : ""}` : "", spec].filter(Boolean).join(", ");
    traits.push({ name: base, rating: rated ? Number(i.system.rating) || 0 : inName ? parseTrait(`x (${tail})`).rating : null,
      text: base.replace(/,/g, " ") + (rating ? ` (${rating})` : "") });
    if (!known("trait", i.name))
      rules.push(`x ${clean(i.name).replace(/:/g, " ")}: ${plainText(i.system.benefit || i.system.description)}`);
  }
  const talents = of("talent").map(i => {
    const { base, tail } = splitTitle(i.name);
    const spec = clean(i.system.specialization) || (i.system.hasRating ? String(i.system.rating ?? 0) : tail);
    const text = known("talent", i.name) ? "" : plainText(i.system.benefit || i.system.description).replace(/;/g, ",");
    return base.replace(/;/g, ",") + (spec ? ` (${spec})` : "") + (text ? ` = ${text}` : "");
  });

  const sb = Math.floor((chars.s || 0) / 10) + (unnaturalRatings(traits).s || 0);

  // Заметки: то, что конвертер сложил туда из своих же строк, возвращается в них,
  // текст к Черте из компендиума — в строку x; у своих Черт она уже написана.
  const ruleKeys = new Set(rules.flatMap(r => nameKeys(r.slice(2).split(":")[0])));
  const traitKeys = new Set(traits.map(t => nameKeys(t.name)[0]));
  const notes = { lore: [], v: [], e: [], b: [] };
  let inVariants = false;
  for (const p of noteParagraphs(system.notes)) {
    if (p.title === "Вариации" && !p.text) { inVariants = true; continue; }
    if (p.title === "Снаряжение") { inVariants = false; notes.e.push(p.text); continue; }
    if (p.title === "Поведение") { inVariants = false; notes.b.push(p.text); continue; }
    if (!p.title) { inVariants = false; notes.lore.push(p.text); continue; }
    if (inVariants) { notes.v.push(`${p.title}: ${p.text}`); continue; }
    const keys = nameKeys(p.title);
    if (keys.some(k => ruleKeys.has(k))) continue;
    if (traitKeys.delete(keys[0])) { rules.push(`x ${p.title}: ${p.text}`); continue; }
    notes.lore.push(`${p.title}: ${p.text}`);
  }
  const gear = items.filter(i => GEAR.has(i.type) && !OWN_LINE.has(i.type)).map(i => clean(i.name));
  const listed = notes.e.join("; ").toLowerCase();
  notes.e.push(...gear.filter(n => !listed.includes(n.toLowerCase())));
  const powers = of("psychicPower").map(i => clean(i.name));

  const list = (tag, arr, sep) => arr.length ? `${tag} ${arr.join(sep)}` : "";
  const group = actor.folder?.name;
  return [
    `n ${clean(actor.name)} | ${Number(stored.wounds?.max) || 0}`,
    group ? `grp ${clean(group)}` : "",
    `c ${CHAR_ORDER.map(k => chars[k] ?? "–").join(" ")}`,
    armourLine(of("armor").filter(i => i.system.equipped && !i.system.stored), traitArmour(items)),
    list("s", [skillLine(system)].filter(Boolean), ""),
    list("t", talents, "; "),
    list("r", traits.map(t => t.text), ", "),
    ...of("weapon").filter(i => !i.system.destroyed).map((i, n, arr) => weaponLine(i, sb, arr.slice(0, n))),
    ...rules,
    ...notes.v.map(t => `v ${t}`),
    list("e", notes.e, "; "),
    powers.length ? `k Психосилы: ${powers.join("; ")}` : "",
    ...notes.b.map(t => `b ${t}`),
    ...notes.lore.map(t => `lore ${t}`)
  ].filter(Boolean).join("\n") + "\n";
}
