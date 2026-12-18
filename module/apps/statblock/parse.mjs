// module/apps/statblock/parse.mjs
// ════════════════════════════════════════════════════════════════════════
//  Конвертер «текст → профиль врага», шаг 1: разбор текста. Без Foundry.
//
//  Формат — мини-язык профилей Книги Жертв (kzdsl.py, ~1600 профилей): одна
//  строка — одна вещь, в начале строки короткая метка.
//    @ключ            начало профиля (можно вставить несколько разом)
//    n Имя | Раны     c WS BS S T Ag Int Per WP Fel Inf      grp Группа
//    ap Броня         s Навык +10; …     t Талант; …     r Черта (X), …
//    m Оружие / Рус | хват | Тип | Дальн. | Урон | Проб. | Свойства | Баланс
//    m+ Тип | Дальн. | Урон | Проб. | Свойства | Баланс   (ещё режим того же оружия)
//    g Оружие | Класс | Дальн. | RoF | Урон | Проб. | Обойма | Перезар. | Свойства | Вес
//    x Правило / Рус: текст     v Вариация: текст     e снаряжение   k примечание
//    lore описание    b поведение   (abs/spd/init/inf/tt/tr/md — лист считает сам или
//    это вёрстка книги, конвертер их не переносит)
//  ==…== — пометка правки автора Книги Жертв, на смысл не влияет: снимается.
//  $SLUGGA и т.п. — готовые строки орочьего оружия (MACROS ниже, как в kzdsl).
//
//  Строка без известной метки — продолжение предыдущей (текст, вставленный из
//  окна с переносами). Что не разобралось — сообщение уровня warn или error;
//  error не даёт создать актёра (нет имени, нет 9–10 характеристик).
// ════════════════════════════════════════════════════════════════════════

import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";

export const CHAR_ORDER = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];

const TAGS = new Set(["n", "grp", "c", "ap", "abs", "s", "t", "r", "m", "m+", "g", "x", "v",
  "e", "k", "lore", "b", "spd", "init", "inf", "tt", "tr", "md", "h"]);

/** Готовые строки оружия Книги Жертв (kzdsl.py → MAC). */
export const MACROS = {
  $SLUGGA:    "Пуляло | Пистолет | 20м | О/3/– | 1d10+4 I | 0 | 18 | Полн. | Inaccurate, Unreliable | –",
  $SHOOTA:    "Стреляло | Основное | 60м | –/3/10 | 1d10+4 I | 0 | 30 | Полн. | Inaccurate, Unreliable | –",
  $BIGSHOOTA: "Большое стреляло | Тяжёлое | 120м | –/–/10 | 2d10+5 I | 2 | 120 | Полн. | Inaccurate, Unreliable | –",
  $ROKKIT:    "Ракетница | Тяжёлое | 120м | О/–/– | 3d10+5 X | 6 | 1 | Полу. | Inaccurate, Unreliable | –",
  $STIKK:     "Стикбомба | Метательное | SB×3 | О/–/– | 2d10+5 X | 0 | – | – | Blast (1) | –",
  $BURNA:     "Горелка | Основное | 20м | О/–/– | 1d10+4 E | 2 | 6 | Полн. | Flame, Spray, Unreliable | –"
};

export const SKILL_RANK_BY_MOD = { 0: "knows", 10: "trained", 20: "veteran", 30: "expert" };

const unmark = s => String(s ?? "").replace(/==/g, "").trim();
const isDash = s => /^[–—−-]?$/.test(String(s ?? "").trim());
/** Число из «–1», «+2», «−3», «20м»; null — не число. */
export function num(s) {
  const m = String(s ?? "").replace(/[–—−]/g, "-").match(/^\s*([+-]?\d+)/);
  return m ? Number(m[1]) : null;
}
const norm = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Делит по разделителю, не разрезая скобки: «Size (1), Resistance (Cold, Heat)». */
export function splitOutsideParens(text, sep) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(text ?? "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === sep && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim()).filter(Boolean);
}

/** «Name (inner)» → { base, inner }; без скобок inner = "". */
function splitParen(s) {
  const str = String(s).trim();
  if (!str.endsWith(")")) return { base: str, inner: "" };
  // Скобка, парная последней: «L. (Eldannar (Exodite))» → внутри «Eldannar (Exodite)».
  let depth = 0;
  for (let i = str.length - 1; i >= 0; i--) {
    if (str[i] === ")") depth++;
    else if (str[i] === "(" && --depth === 0) return { base: str.slice(0, i).trim(), inner: str.slice(i + 1, -1).trim() };
  }
  return { base: str, inner: "" };
}

// ── Навыки ───────────────────────────────────────────────────────────────

const SKILL_ALIASES = (() => {
  const map = new Map();
  for (const [key, d] of Object.entries(SKILLS_DEF)) { map.set(norm(d.en), { key }); map.set(norm(d.label), { key }); }
  for (const [key, d] of Object.entries(GROUP_SKILLS_DEF)) {
    map.set(norm(d.en), { key, group: true }); map.set(norm(d.label), { key, group: true });
  }
  const extra = {
    "c l": "commonLore", "f l": "forbiddenLore", "s l": "scholasticLore", "l": "linguistics",
    "navigate": "navigation", "pilot": "operate", "drive": "operate", "t": "trade"
  };
  for (const [k, v] of Object.entries(extra)) map.set(k, { key: v, group: true });
  map.set("interrogation", { key: "interrogate" });
  map.set("tech use", { key: "techUse" });
  return map;
})();

/** «Athletics +10», «C.L. (Ork, War) +0», «Intimidate ==+30==», «Awareness +0 (P)». */
export function parseSkill(raw) {
  const s = unmark(raw);
  const m = s.match(/^(.+?)\s*([+\-–−]\s*\d+)\s*(?:\(\w+\))?$/);
  if (!m) return { raw: s, error: `навык «${s}»: нет модификатора +0/+10/+20/+30` };
  const mod = num(m[2].replace(/\s/g, ""));
  const { base, inner } = splitParen(m[1]);
  const ref = SKILL_ALIASES.get(norm(base));
  if (!ref) return { raw: s, error: `навык «${base}» — такого Навыка в DoomBC нет, пропущен` };
  const rank = SKILL_RANK_BY_MOD[mod] ?? (mod > 30 ? "expert" : null);
  if (!rank) return { raw: s, error: `навык «${s}»: модификатор ${mod} не из +0/+10/+20/+30, пропущен` };
  const out = { raw: s, key: ref.key, group: !!ref.group, rank, mod };
  if (mod > 30) out.note = `навык «${s}»: выше +30 не бывает, записан Экспертом (+30)`;
  if (ref.group) out.specialties = inner ? splitOutsideParens(inner, inner.includes(";") ? ";" : ",") : [];
  return out;
}

// ── Таланты и Черты ──────────────────────────────────────────────────────

/** «Resistance (Cold, Heat)» → { name:"Resistance", specialization:"Cold, Heat" }; «Name=текст» — с описанием. */
export function parseTalent(raw) {
  const [head, ...rest] = unmark(raw).split("=");
  const { base, inner } = splitParen(head);
  return { raw: head.trim(), name: base, specialization: inner, desc: rest.join("=").trim() };
}

/**
 * «Unnatural T (2)» → рейтинг 2; «Daemonic Presence (10/20)» → 10 и 20; «Deadly Natural Weapons (когти)» — уточнение;
 * «Deadly Natural Weapons (3, Укус)» — рейтинг и уточнение; «Natural Armour (8/8/6/6)» — по зонам, рейтинг — наименьшая.
 */
export function parseTrait(raw) {
  const s = unmark(raw);
  const { base, inner } = splitParen(s);
  const r = inner.replace(/[–—−]/g, "-").match(/^([+-]?\d+)(?:\s*\/\s*([+-]?\d+))?$/);
  if (r) return { raw: s, name: base, rating: Number(r[1]), rating2: r[2] != null ? Number(r[2]) : null, spec: "" };
  const both = inner.match(/^(\d+)\s*,\s*(.*\p{L}.*)$/u);
  if (both) return { raw: s, name: base, rating: Number(both[1]), rating2: null, spec: both[2] };
  if (/^\d+(\s*\/\s*\d+){3}$/.test(inner)) return { raw: s, name: base, rating: Math.min(...inner.match(/\d+/g).map(Number)), rating2: null, spec: "" };
  return { raw: s, name: base, rating: null, rating2: null, spec: inner };
}

// ── Броня ────────────────────────────────────────────────────────────────

const ZONE_WORDS = [
  [/голов|head/i, ["head"]],
  [/п\.\s*рук/i, ["rightArm"]], [/л\.\s*рук/i, ["leftArm"]],
  [/рук|arm/i, ["leftArm", "rightArm"]],
  [/торс|тел|body|корпус/i, ["body"]],
  [/п\.\s*ног/i, ["rightLeg"]], [/л\.\s*ног/i, ["leftLeg"]],
  [/ног|leg/i, ["leftLeg", "rightLeg"]]
];
const ZONES = ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"];
const allZones = v => Object.fromEntries(ZONES.map(z => [z, v]));

/** «5», «Грубая броня 3», «Мега-броня: голова 8, руки 10, торс 14, ноги 10», «Пластины (−/3/2/2)». */
export function parseArmour(raw) {
  const s = unmark(raw);
  if (isDash(s) || /^нет(?!\p{L})/iu.test(s) || /нет в источнике/i.test(s)) return null;
  // Книжная четвёрка «Голова/Руки/Тело/Ноги».
  const quad = s.match(/(?:^|\s|\()([–—−-]|\d+)\s*\/\s*([–—−-]|\d+)\s*\/\s*([–—−-]|\d+)\s*\/\s*([–—−-]|\d+)\)?/);
  if (quad) {
    const v = i => (isDash(quad[i]) ? 0 : Number(quad[i]));
    const name = s.slice(0, quad.index).replace(/[(:]\s*$/, "").trim() || "Броня";
    return { name, zones: { head: v(1), leftArm: v(2), rightArm: v(2), body: v(3), leftLeg: v(4), rightLeg: v(4) } };
  }
  const colon = s.indexOf(":");
  if (colon >= 0) {
    const name = s.slice(0, colon).trim() || "Броня";
    const zones = allZones(0);
    let hit = 0;
    for (const part of s.slice(colon + 1).split(/[,;]/)) {
      const n = num(part.replace(/^\D*/, ""));
      const z = ZONE_WORDS.find(([re]) => re.test(part));
      if (z && n != null) { for (const k of z[1]) zones[k] = n; hit++; }
      else if (/^\s*(все|всё|all)\b/i.test(part) && n != null) { Object.assign(zones, allZones(n)); hit++; }
    }
    if (hit) return { name, zones };
    const only = s.slice(colon + 1).match(/\d+/g);
    if (only?.length === 1) return { name, zones: allZones(Number(only[0])) };
    return { name, zones: null, error: `броня «${s}»: не разобрал зоны` };
  }
  const nums = s.match(/\d+/g) || [];
  if (nums.length === 1) {
    const name = s.replace(/\s*\d+\s*$/, "").trim() || "Броня";
    return { name, zones: allZones(Number(nums[0])) };
  }
  return { name: s, zones: null, error: `броня «${s}»: не разобрал AP` };
}

// ── Оружие ───────────────────────────────────────────────────────────────

const PROP_BY_NAME = (() => {
  const map = new Map();
  for (const p of Object.values(WEAPON_PROPERTIES)) {
    if (p.en) map.set(norm(p.en), p);
    if (p.label) map.set(norm(p.label), p);
  }
  return map;
})();

/** «Tearing, Blast (3), Felling (2)» → weaponProps [{key, rating}] + нераспознанное текстом. */
export function parseWeaponProps(raw) {
  const props = [], unknown = [];
  const s = unmark(raw);
  if (isDash(s)) return { props, unknown };
  for (const part of splitOutsideParens(s, ",")) {
    const { base, inner } = splitParen(part);
    const p = PROP_BY_NAME.get(norm(base));
    if (!p) { unknown.push(part); continue; }
    const r = inner.replace(/[–—−]/g, "-").match(/^(-?\d+)(?:\s*\/\s*(\d+))?$/);
    const e = { key: p.key };
    if (p.rating && r) { e.rating = Number(r[1]); if (p.rating2 && r[2]) e.rating2 = Number(r[2]); }
    props.push(e);
  }
  return { props, unknown };
}

export const DAMAGE_TYPE = { R: "rending", I: "impact", E: "energy", X: "blast", C: "chemical" };
/** «1d10+6 R» → { formula:"1d10+6", damageType:"rending" }. */
export function parseDamage(raw) {
  const s = unmark(raw).replace(/[–—−]/g, "-").replace(/\s+/g, " ");
  // «–», «нет» — урона нет (сеть, газ); «особый» — урон в тексте правила.
  if (isDash(s) || /^(нет|особ)/i.test(s)) return { formula: "0", damageType: "impact" };
  // «1d10+S.b R», «1d10+X R» — формула с буквами: хранится целиком, тип читается с конца.
  const lettered = s.match(/^(\d*d\d+\s*[+-]\s*\p{L}\S*)(?:\s+([RIEXC]))?$/u);
  if (lettered) return { formula: lettered[1].replace(/\s/g, ""), damageType: DAMAGE_TYPE[lettered[2] || "I"] };
  const m = s.match(/^(\d*d\d+(?:\s*[+-]\s*\d+)?|\d+)\s*([RIEXC])?\b/i);
  if (!m) return { formula: s, damageType: "impact", error: `урон «${unmark(raw)}» не разобран` };
  return { formula: m[1].replace(/\s/g, ""), damageType: DAMAGE_TYPE[(m[2] || "I").toUpperCase()] };
}

const RANGED_CLASS = [
  [/пистол|pistol/i, "pistol"], [/основн|basic/i, "basic"], [/тяж|heavy/i, "heavy"], [/винтовк|ручное/i, "basic"],
  [/гранатом|пусков|launcher/i, "launcher"], [/метат|гранат|взрывчат|throw/i, "thrown"],
  [/стационар|stationary/i, "stationary"]
];

/** Имя «Choppa / Рубило» → обе половины для поиска по компендиуму. */
function splitName(s) {
  const [a, b] = unmark(s).split("/").map(x => x.trim());
  return { name: b ? `${a} / ${b}` : a, nameEn: b ? a : "", nameRu: b || a };
}

function meleeRow(title, hands, f) {
  const [type = "", range = "", dmg = "", pen = "", props = "", bal = ""] = f.map(unmark);
  const d = parseDamage(dmg);
  const pr = parseWeaponProps(props);
  return {
    kind: "melee", ...splitName(title), hands: unmark(hands).replace(/^хв:\s*/i, ""), typeText: type,
    range: Math.max(0, ...String(range).split(/[-–]/).map(x => num(x) ?? 0)),
    damage: d.formula, damageType: d.damageType, pen: num(pen) ?? 0,
    props: pr.props, unknownProps: pr.unknown, balance: num(bal) ?? 0, error: d.error
  };
}

/** RoF «О/3/–» → { single, semi, full }; первая клетка — буква (О/S) или число. */
export function parseRof(raw) {
  const [a = "", b = "", c = ""] = unmark(raw).split("/");
  return { single: isDash(a) ? 0 : 1, semi: num(b) ?? 0, full: num(c) ?? 0 };
}

/** Перезарядка «Полн.» → "1", «2 Полн.» → "2", «Полу.» → "½", «¼» — как есть. */
export function parseReload(raw) {
  const s = unmark(raw);
  if (isDash(s)) return "–";
  if (/^[¼¾]$/.test(s)) return s;
  const n = num(s);
  if (/полу|half/i.test(s)) return n && n > 1 ? String(n / 2) : "½";
  return String(n ?? 1);
}

function rangedRow(f) {
  const [title = "", cls = "", range = "", rof = "", dmg = "", pen = "", clip = "", rld = "", props = "", weight = ""] = f.map(unmark);
  const d = parseDamage(dmg);
  const pr = parseWeaponProps(props);
  const c = RANGED_CLASS.find(([re]) => re.test(cls));
  return {
    kind: "ranged", ...splitName(title), cls: c ? c[1] : "basic", typeText: cls,
    range: /sb/i.test(range) ? 0 : (num(range) ?? 0), rangeText: range,
    rof: parseRof(rof), damage: d.formula, damageType: d.damageType, pen: num(pen) ?? 0,
    clip: num(clip) ?? 0, reload: parseReload(rld), props: pr.props, unknownProps: pr.unknown,
    weight: parseFloat(weight.replace(",", ".")) || 0,
    error: d.error || (c ? undefined : `оружие «${title}»: класс «${cls}» не узнан, записано Основным`)
  };
}

// ── Профиль целиком ─────────────────────────────────────────────────────

function newProfile(key) {
  return {
    key, name: "", wounds: null, group: "", chars: null, armour: null,
    skills: [], talents: [], traits: [], weapons: [], rules: [], variants: [],
    notes: { e: [], k: [], lore: [], b: [] }, messages: [], lines: 0
  };
}

/** Разворачивает «g $SLUGGA» в полную строку (с пометкой ==… или без). */
function expandMacro(rest) {
  const key = unmark(rest);
  return MACROS[key] ?? rest;
}

function applyLine(p, tag, rest) {
  const warn = text => p.messages.push({ level: "warn", text });
  const err = text => p.messages.push({ level: "error", text });
  switch (tag) {
    case "n": {
      const i = rest.lastIndexOf("|");
      p.name = unmark(i >= 0 ? rest.slice(0, i) : rest);
      p.wounds = i >= 0 ? num(unmark(rest.slice(i + 1))) : null;
      if (p.wounds == null) err(`«${p.name || "?"}»: нет Ран после «|»`);
      break;
    }
    case "grp": p.group = unmark(rest); break;
    case "c": {
      const vals = unmark(rest).split(/\s+/).filter(Boolean);
      if (vals.length < 9 || vals.length > 10) { err(`строка c: нужно 10 чисел (WS…Inf), а их ${vals.length}`); break; }
      p.chars = {};
      CHAR_ORDER.forEach((k, i) => { p.chars[k] = num(vals[i]); });
      const bad = vals.filter(v => !isDash(v) && num(v) == null);
      if (bad.length) err(`строка c: не числа — ${bad.join(", ")}`);
      break;
    }
    case "ap": {
      p.armour = parseArmour(rest);
      if (p.armour?.error) warn(p.armour.error);
      break;
    }
    case "s":
      for (const s of splitOutsideParens(unmark(rest), ";")) {
        const sk = parseSkill(s);
        if (sk.error) warn(sk.error); else { p.skills.push(sk); if (sk.note) warn(sk.note); }
      }
      break;
    case "t":
      for (const t of splitOutsideParens(rest, ";")) p.talents.push(parseTalent(t));
      break;
    case "r":
      for (const r of splitOutsideParens(unmark(rest), ",")) p.traits.push(parseTrait(r));
      break;
    case "m": {
      const f = rest.split("|").map(x => x.trim());
      const w = meleeRow(f[0], f[1] ?? "", f.slice(2));
      p.weapons.push(w);
      if (w.error) warn(w.error);
      break;
    }
    case "m+": {
      const host = [...p.weapons].reverse().find(w => w.kind === "melee");
      if (!host) { warn("строка m+ без строки m перед ней — пропущена"); break; }
      const f = rest.split("|").map(x => x.trim());
      const w = meleeRow(host.name, host.hands, f);
      w.name = `${host.name} (${w.typeText || "режим 2"})`;
      w.nameEn = ""; w.nameRu = w.name; w.mode = true;
      p.weapons.push(w);
      break;
    }
    case "g": {
      const w = rangedRow(expandMacro(rest).split("|").map(x => x.trim()));
      p.weapons.push(w);
      if (w.error) warn(w.error);
      break;
    }
    case "x": case "v": {
      const s = unmark(rest);
      const i = s.indexOf(":");
      const item = { name: (i >= 0 ? s.slice(0, i) : s).trim(), text: i >= 0 ? s.slice(i + 1).trim() : "" };
      (tag === "x" ? p.rules : p.variants).push(item);
      break;
    }
    case "e": case "k": case "lore": case "b": p.notes[tag].push(unmark(rest)); break;
    default: break;   // abs/spd/init/inf/tt/tr/md — считает лист или это вёрстка книги
  }
}

/**
 * Текст → профили. Каждый: name, wounds, group, chars{ws…inf}, armour{name,zones},
 * skills[], talents[], traits[], weapons[], rules[] (x), variants[] (v),
 * notes{e,k,lore,b}, messages[{level:"error"|"warn", text}].
 */
export function parseStatblocks(text) {
  const profiles = [];
  let cur = null;
  let last = null;   // [tag, rest] последней строки — для продолжений
  const flush = () => { if (last && cur) applyLine(cur, last[0], last[1]); last = null; };
  for (const rawLine of String(text ?? "").replace(/\r/g, "").split("\n")) {
    const line = rawLine.replace(/\s+$/, "");
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (line.startsWith("@")) { flush(); cur = newProfile(line.slice(1).trim()); profiles.push(cur); continue; }
    const t = line.trimStart();
    const sp = t.search(/\s/);
    const tag = sp < 0 ? t : t.slice(0, sp);
    const continues = /^\s/.test(line) || !TAGS.has(tag);
    if (continues && last) { last[1] += " " + t; continue; }
    if (!TAGS.has(tag)) {
      if (!cur) { cur = newProfile(""); profiles.push(cur); }
      cur.messages.push({ level: "warn", text: `строка «${t.slice(0, 40)}»: неизвестная метка «${tag}», пропущена` });
      continue;
    }
    flush();
    if (!cur || (tag === "n" && cur.name)) { cur = newProfile(""); profiles.push(cur); }
    cur.lines++;
    last = [tag, sp < 0 ? "" : t.slice(sp + 1).trim()];
  }
  flush();
  for (const p of profiles) {
    if (!p.name) p.messages.unshift({ level: "error", text: "нет строки n (имя | Раны)" });
    if (!p.chars) p.messages.unshift({ level: "error", text: `«${p.name || "?"}»: нет строки c (10 характеристик)` });
  }
  return profiles;
}

/** Профиль годится для создания актёра: ни одного error. */
export const canCreate = p => !p.messages.some(m => m.level === "error");
