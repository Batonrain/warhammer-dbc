// tools/void-enemy-ships-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Корабли, чудовища и станции противника Книги Пустоты v4 (гл. XVI) →
//  акторы-корабли в packs-src/bestiary/Корабли_противника/<раздел>.
//
//  Профиль книги ИТОГОВЫЙ: свойства с † уже в числах. Поэтому актор собирается
//  так: узлы и орудия кладутся предметами (узел компендиума, если нашёлся по
//  имени, иначе узел с именем из профиля без бонусов), а Корпус получает такие
//  характеристики, чтобы сумма «Корпус + узлы» дала ровно числа профиля. Бонус
//  узла тогда не прибавляется второй раз, а уничтоженный узел честно его снимает.
//  Орудия — по строкам профиля (дальность, урон, сила, крит, свойства, сектор).
//
//  Запуск: node tools/void-enemy-ships-from-book.mjs [--dry]
// ════════════════════════════════════════════════════════════════════════════

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";
import { parseShipProps } from "../module/constants/ship-components.mjs";
import { prepareShipDerived } from "../module/rules/ship.mjs";
import { WC_CODE, CREW_RATING_TABLE } from "../module/constants/ship.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "packs-src/bestiary/Корабли_противника");
const COMP = path.join(ROOT, "packs-src/ship-components");
const DRY = process.argv.includes("--dry");
export const SOURCE = "DoomBC — Книга Пустоты, Глава XVI: Противник";
const CHAR_KEYS = ["speed", "manoeuvrability", "detection", "voidShields", "armour", "turretRating"];

const strip = h => String(h ?? "").replace(/<img[^>]*>/g, "").replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ").trim();
const rowsOf = t => [...t.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => strip(c[1])));
const num = s => { const t = String(s ?? "").replace(/[−–]/g, "-").match(/[+-]?\d+/); return t ? Number(t[0]) : 0; };
const pair = s => { const [a, b] = String(s ?? "").split("/").map(x => num(x)); return { value: a, max: b || a }; };
const norm = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[«»"“”„.,()†]/g, " ").replace(/\s+/g, " ").trim();
const ruOf = name => String(name).split(" / ").pop();

/** Стабильный id из ключа (одинаковый при каждом запуске). */
export function stableId(key) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...createHash("sha256").update(key).digest()].slice(0, 16).map(b => abc[b % abc.length]).join("");
}

// ── Разбор профиля ──────────────────────────────────────────────────────────

/** Части страницы с отдельным профилем: у кракенов на одной странице четыре особи. */
function chunks(name, html) {
  const parts = html.split(/(?=<h4>)/);
  if (parts.filter(p => /<td[^>]*>(?:<strong>)?SPD(?:<\/strong>)?<\/td>/.test(p)).length < 2) return [{ name, html }];
  return parts.filter(p => p.startsWith("<h4>")).map(p => ({ name: strip(p.slice(4, p.indexOf("</h4>"))), html: p, group: name }));
}

export function parseProfile(name, html) {
  const tables = [...html.matchAll(/<table>([\s\S]*?)<\/table>/g)].map(m => rowsOf(m[1]));
  const statT = tables.find(t => t[1]?.[0] === "SPD");
  if (!statT) return null;
  const [head] = statT[0];
  const parts = head.split(/\t+|\s*\|\s*/).map(s => s.trim()).filter(Boolean);
  const hullName = parts.find(p => /^«.+»$/.test(p))?.slice(1, -1) ?? "";
  const [spd, mn, dt, arm, vs, tr, hdw] = statT[2];
  const crewT = tables.find(t => t[0]?.[0] === "SPC");
  const nodesT = tables.find(t => /ОБЯЗАТЕЛЬНЫЕ/.test(t[0]?.[0] ?? ""));
  // У кракенов орудия — в той же таблице, что и характеристики.
  const weapT = tables.find(t => /ОРУДИЙНЫЕ/.test(t[0]?.[0] ?? ""))
    ?? (i => i > 0 ? statT.slice(i) : undefined)(statT.findIndex(r => /ОРУДИЙНЫЕ/.test(r[0] ?? "")));
  const req = [], extra = [];
  let inExtra = false;
  for (const r of nodesT?.slice(1) ?? []) {
    if (/ДОПОЛНИТЕЛЬНЫЕ/.test(r[0])) { inExtra = true; continue; }
    if (inExtra) extra.push(...splitTop(r[0], ";"));
    else req.push({ slot: r[0], value: r[1] ?? "" });
  }
  // Таблица орудий в формате книги от 24.12: шапка WC/RNG/DMG/S/Crit/GR/Тип (у кракенов — без GR и Типа,
  // Свойства столбцом), затем на каждое орудие строка имени (имя … тип), строка чисел и строка «Свойства:».
  const weapons = [];
  const wr = weapT?.slice(1) ?? [];
  const hi = wr.findIndex(r => r.includes("RNG"));
  const hdr = hi >= 0 ? wr[hi] : [];
  const col = k => hdr.indexOf(k);
  const beast = /пустотный зверь/i.test(head);
  const dash = v => /^[—–-]?$/.test(String(v ?? "").trim()) ? "" : String(v).trim();
  // «Выберите два носовых орудия из списка…» (орки): на актор — первые N из списка
  // (книга перечисляет допустимую пару первой), остальные — в заметку для МИ.
  const choices = [];
  let pick = null;
  const NUM = { "два": 2, "две": 2, "три": 3, "четыре": 4 };
  for (let i = hi + 1; hi >= 0 && i < wr.length; i++) {
    const r = wr[i], stat = wr[i + 1];
    if (/^Выберите/.test(r[0] ?? "")) {
      const m = r[0].match(/^Выберите\s+(\d+|два|две|три|четыре)\s+носов/i);
      pick = m ? { n: Number(m[1]) || NUM[m[1].toLowerCase()], rule: r[0], taken: [], alts: [] } : null;
      if (pick) choices.push(pick);
      continue;
    }
    if (!r[0] || r[0] === "Свойства:" || !stat || /^Свойства/.test(stat[0] ?? "")) continue;
    const rng = stat[col("RNG")] ?? "";
    if (!/^[\d—–-]/.test(rng)) continue;   // строка чисел начинается с WC или с дальности
    const type = r.slice(1).filter(Boolean).pop() ?? "";
    const propsRow = wr[i + 2]?.[0] === "Свойства:" ? wr[i + 2].slice(1).join(", ").trim() : "";
    const hasGr = col("GR") >= 0;
    // У ангаров ячейки сливаются: GR (эскадрильи) — всегда последняя, Crit — только при полной строке.
    const full = stat.length >= hdr.length - (hasGr && col("Тип") >= 0 ? 1 : 0);
    const w = { name: r[0], wc: col("WC") >= 0 ? dash(stat[col("WC")]) : "", type: type || "Макроорудие", monster: beast,
      rng: dash(rng), dmg: dash(stat[col("DMG")]), s: dash(stat[col("S")]), crit: full ? dash(stat[col("Crit")]) : "",
      props: col("Свойства") >= 0 ? dash(stat[col("Свойства")]) : dash(propsRow), gr: hasGr ? dash(stat.at(-1)) : "" };
    i++;
    if (pick && w.wc !== "Н") pick = null;
    if (pick && pick.taken.length >= pick.n) { pick.alts.push(w.name); continue; }
    if (pick) pick.taken.push(w.name);
    weapons.push(w);
  }
  const crew = { spc: { value: 0, max: 0 }, power: { value: 0, max: 0 }, cp: { value: 100, max: 100 }, cm: { value: 100, max: 100 }, cr: "", wc: "", lc: { value: 0, max: 0 }, pc: { value: 0, max: 0 } };
  if (crewT) {
    const [spc, p, cp, cm, cr] = crewT[1];
    Object.assign(crew, { spc: pair(spc), power: pair(p), cp: pair(cp), cm: pair(cm), cr: cr ?? "" });
    const w = crewT[2] ?? [];
    Object.assign(crew, { wc: w[1] ?? "", lc: pair(w[3]), pc: pair(w[5]) });
  }
  const paras = [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => strip(m[1])).filter(Boolean);
  const turn = head.match(/T\s*(\d+)°/)?.[1];
  return { name: fixName(name), hullName, hullLine: head, hullClass: parts[0] ?? "", turn: turn ? `${turn}°` : "",
    hi: num(head.match(/HI:\s*(\d+)/)?.[1]),
    chars: { speed: num(spd), manoeuvrability: num(mn), detection: num(dt), armour: num(arm), voidShields: num(vs), turretRating: num(tr), hdw: num(hdw) },
    station: spd === "—", crew, req, extra, weapons,
    choices: choices.filter(c => c.alts.length).map(c => `${c.rule} На корабле: ${c.taken.join(", ")}; можно заменить на: ${c.alts.join(", ")}.`),
    props: paras.find(p => p.startsWith("Свойства:"))?.replace(/^Свойства:\s*/, "") ?? "", paras };
}
const fixName = n => n.replace(/’/g, "'").split("/").map(s => s.trim()).join(" / ");
function splitTop(s, sep) {
  const out = []; let depth = 0, cur = "";
  for (const ch of String(s)) {
    if (ch === "(") depth++; else if (ch === ")") depth--;
    if (ch === sep && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

/** Все профили главы с разделом (Хаос, Пираты…). Левиафаны — T 90° (решение Сергея). */
export function readProfiles(book) {
  const ch = book.entries.find(e => e.name.startsWith("Глава XVI"));
  const out = [];
  let section = "";
  for (const p of ch.pages) {
    if (!p.name.includes("/") && p.name !== ch.name) section = p.name;
    for (const c of chunks(p.name, p.html)) {
      const r = parseProfile(c.name, c.html);
      if (!r) continue;
      r.section = r.station ? "Станции" : section;
      if (/левиафан|кракен/i.test(r.hullLine + r.name)) r.turn = "90°";
      out.push(r);
    }
  }
  return out;
}

// ── Компендиум узлов ────────────────────────────────────────────────────────

const SLOT_KIND = { "Плазменный двигатель": "drive", "Генераторий": "drive", "Поле Геллера": "gellar", "Варп-двигатель": "warp",
  "Пустотные щиты": "voidShield", "Мостик": "bridge", "Система жизнеобеспечения": "lifeSustainer", "Жилые отсеки": "quarters",
  "Комплекс авгуров": "augur" };
const WTYPE = [[/торпед|трубящ|ракетн/i, "torpedo"], [/ангар|палуб|отсек/i, "bay"], [/лэнс/i, "lance"], [/нова/i, "nova"], [/особое/i, "other"]];

let INDEX = null;
export function compIndex() {
  if (INDEX) return INDEX;
  INDEX = { comps: [], hulls: [] };
  for (const f of fs.readdirSync(COMP, { recursive: true })) {
    if (!String(f).endsWith(".json") || String(f).endsWith("_Folder.json")) continue;
    const d = JSON.parse(fs.readFileSync(path.join(COMP, f), "utf8"));
    const e = { doc: d, ru: norm(ruOf(d.name)), en: norm(d.name.split(" / ")[0]) };
    if (d.type === "component") INDEX.comps.push(e); else if (d.type === "shipHull") INDEX.hulls.push(e);
  }
  return INDEX;
}

/** Размерный вариант узла (у мостиков, жизнеобеспечения и др. — свой для крупных корпусов). */
const bigHull = cls => /крейсер|линкор|линейн|гранд|станц|астероид|сфер/i.test(cls);
const sizeFits = (e, cls) => {
  const big = /cruisers|крейсер|линкор|гранд/i.test(e.doc.name), small = /транспорт|рейдер|фрегат/i.test(e.doc.name);
  if (!big && !small) return true;
  return bigHull(cls) ? big : small;
};

/** Узел компендиума по тексту профиля: все значимые слова текста есть в русском имени. */
export function findComp(text, kind, cls) {
  const words = norm(text.replace(/\s*\(.*$/, "")).split(" ").filter(w => (w.length > 1 || /\d/.test(w)) && !["образца", "класса", "нет"].includes(w));
  if (!words.length || /^нет/i.test(text.trim())) return null;
  const pool = compIndex().comps.filter(e => (!kind || e.doc.system.kind === kind) && words.every(w => /^\d+$/.test(w) ? e.ru.split(" ").includes(w) : e.ru.includes(w)));   // «4» — целым словом, не внутри «1.4»
  pool.sort((a, b) => a.ru.length - b.ru.length);
  return pool.find(e => sizeFits(e, cls)) ?? pool[0] ?? null;
}

// Имена книги v4, которые в компендиуме записаны иначе.
const ALIASES = [["одиночный массив", "одиночный комплекс"], ["множественный массив", "множественный комплекс"],
  ["тройной массив", "тройной блок"], ["сегментированный массив", "сегментированный блок"],
  ["m-1 r", "марк 1 r"], ["m-100", "марк-100"], ["m-201 b", "марк-201 b"]];

/** Узел по тексту: как есть, по известному синониму, по подсказке «(как …)». */
export function findNode(text, kind, cls) {
  const n = norm(text.replace(/\s*\(.*$/, ""));
  const al = ALIASES.find(([a]) => n.includes(a));
  const viaAlias = al && findComp(n.replace(al[0], al[1]), kind, cls);
  if (viaAlias) return viaAlias;
  const hit = findComp(text, kind, cls);
  if (hit && sizeFits(hit, cls)) return hit;
  const like = text.match(/\(как ([^;)]+)/)?.[1];
  return (like && findComp(like, kind, cls)) || hit;
}

export function findHull(name) {
  if (!name) return null;
  const n = norm(name);
  return compIndex().hulls.find(e => e.ru === n || e.ru.endsWith(` ${n}`)) ?? null;
}

// ── Сборка актора ───────────────────────────────────────────────────────────

const STATS = { compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: "14.365", systemId: "warhammer-dbc", systemVersion: "0.1.0", lastModifiedBy: null };
const blankComp = (kind, name) => ({ name, type: "component", img: "icons/svg/item-bag.svg", system: { kind, power: 0, space: 0, sp: 0, rarity: 0,
  quality: "common", hulls: "", aspects: "", description: "", notes: "", essential: kind !== "supplemental", external: false, damaged: false,
  lcBonus: 0, pcBonus: 0, modChar: "", modValue: 0, shipProps: [], bookSource: SOURCE } });

function propsOf(text) {
  const { shipProps, notes } = parseShipProps(String(text).replace(/†/g, "").replace(/[−–]/g, "-"));
  return { shipProps, notes };
}

/** «1d5 +1» → 6: наибольшее значение кубовой Силы; число — как есть. */
export const diceMax = v => {
  const m = String(v ?? "").replace(/\s+/g, "").match(/^(\d*)d(\d+)([+-]\d+)?$/i);
  return m ? (Number(m[1]) || 1) * Number(m[2]) + (Number(m[3]) || 0) : num(v);
};
/** GR — боезапас «60/60 (…)»; эскадрильи ангара («2 истрибил-бамбил …») и «—» — нет. */
const isAmmo = gr => /^\d+\s*\/\s*\d+/.test(String(gr ?? "").trim());

/** Число орудий из «Марс» (2) / (4, по 2 на борт). */
const countOf = name => Number(name.match(/\((\d+)/)?.[1]) || 1;
const cleanWeaponName = name => name.replace(/\s*\([^)]*\)\s*$/, "").replace(/[«»]/g, "").trim();

function weaponItems(w, actorId, idx, paras = []) {
  const n = countOf(w.name);
  const arcs = w.wc.split(/[,;]\s*|\s+(?:и|или)\s+/).map(t => WC_CODE[(t.match(/[А-Яа-яЁё]+/) ?? [""])[0].toUpperCase()]).filter(Boolean);
  const wType = WTYPE.find(([re]) => re.test(w.type))?.[1] ?? "macrobattery";
  const base = cleanWeaponName(w.name);
  const hit = findWeapon(base, wType);
  const { shipProps, notes } = propsOf(w.props === "—" ? "" : w.props);
  const out = [];
  for (let i = 0; i < n; i++) {
    const src = hit ? structuredClone(hit.doc) : blankComp("weapon", w.monster ? base : `${base} (${w.type})`);
    const s = src.system;
    s.weapon = { ...(s.weapon ?? {}), wType, strength: diceMax(w.s), damage: w.dmg.replace(/\s+/g, ""), crit: num(w.crit), range: num(w.rng),
      arc: w.monster ? "keel" : (arcs[(/\sили\s/.test(w.wc) ? idx + i : i) % Math.max(arcs.length, 1)] ?? ""), rangeMin: 0, noAmmo: !isAmmo(w.gr), gr: isAmmo(w.gr) ? num(w.gr) : 0, spent: 0 };
    s.shipProps = shipProps; s.aspects = w.props === "—" ? "" : w.props;
    s.notes = [w.monster ? "Бьёт в любой сектор обстрела (все стороны)." : "", notes.length ? `Свойства текстом: ${notes.join("; ")}.` : "", /d/i.test(w.s) ? `Сила случайна: ${w.s.replace(/\s+/g, "")} перед каждым выстрелом (Ненадёжные пушки); в поле — наибольшая.` : "",
      w.gr ? (isAmmo(w.gr) ? `GR: ${w.gr}.` : `Эскадрильи: ${w.gr}.`) : ""].filter(Boolean).join(" ");
    s.power = 0; s.space = 0; s.sp = 0; s.bookSource = SOURCE;
    // Особое свойство, описанное абзацем профиля («Опутывание: …») — в описание орудия.
    const rule = notes.map(n => paras.find(p => p.startsWith(`${n}:`))).filter(Boolean);
    if (rule.length) s.description = rule.map(p => `<p>${p}</p>`).join("");
    out.push(finishItem(src, actorId, `w${idx}-${i}`));
  }
  return out;
}

/** Орудие компендиума: все слова имени и тот же тип (wType). */
export function findWeapon(base, wType) {
  const words = norm(base).split(" ").filter(w => w.length > 1 || /\d/.test(w));
  if (!words.length) return null;
  const pool = compIndex().comps.filter(e => e.doc.system.kind === "weapon" && (e.doc.system.weapon?.wType ?? "macrobattery") === wType && words.every(w => e.ru.includes(w)));
  pool.sort((a, b) => a.ru.length - b.ru.length);
  return pool[0] ?? null;
}

function finishItem(src, actorId, key) {
  const _id = stableId(`${actorId}:${key}`);
  return { name: src.name, type: src.type, img: src.img ?? "icons/svg/item-bag.svg", system: src.system, effects: [], sort: 0,
    flags: src.flags ?? {}, _stats: STATS, _id, folder: null, ownership: { default: 0 }, _key: `!actors.items!${actorId}.${_id}` };
}

/** Узлы профиля → предметы; что не нашлось в компендиуме — узел с именем из книги. */
function nodeItems(r, actorId) {
  const items = [], unmatched = [];
  r.req.forEach((q, i) => {
    if (/^нет/i.test(q.value.trim())) return;
    const kind = SLOT_KIND[q.slot] ?? "supplemental";
    const multi = Number(q.value.match(/^(\d+)\s*×/)?.[1]) || 1;
    const text = q.value.replace(/^\d+\s*×\s*/, "");
    const hit = findNode(text, kind, r.hullClass);
    if (!hit) unmatched.push(`${q.slot}: ${q.value}`);
    for (let k = 0; k < multi; k++) {
      const src = hit ? structuredClone(hit.doc) : blankComp(kind, `${q.slot}: ${text}`);
      if (/\(External\)|\bExternal\b/.test(q.value)) src.system.external = true;
      items.push(finishItem(src, actorId, `n${i}-${k}`));
    }
  });
  r.extra.forEach((x, i) => {
    const name = x.replace(/\s*\(.*$/, "").trim();
    const multi = Number(x.match(/^[^(]*\((\d+)\s*;/)?.[1]) || 1;
    const hit = findNode(x, "", r.hullClass);
    if (!hit) unmatched.push(x);
    for (let k = 0; k < multi; k++) {
      const src = hit ? structuredClone(hit.doc) : blankComp("supplemental", name);
      if (!hit) src.system.notes = x;
      items.push(finishItem(src, actorId, `x${i}-${k}`));
    }
  });
  return { items, unmatched };
}

const SHIP_TYPE = [[/линкор|сфер|луна/i, "battleship"], [/гранд/i, "grandCruiser"], [/лёгкий крейсер|легкий крейсер/i, "lightCruiser"],
  [/крейсер|касмал|крузер|булыг/i, "cruiser"], [/фрегат|эсминец/i, "frigate"], [/рейдер/i, "raider"], [/транспорт/i, "transport"]];

/** Выучка «Ветеранский (50)» → подпись списка на листе (CREW_RATING_TABLE): чужую форма листа стирала. */
export const crewRating = raw => CREW_RATING_TABLE.find(r => r.skill === Number(String(raw).match(/\d+/)?.[0]))?.label ?? "";

/** Класс корпуса из шапки профиля → класс библиотеки корпусов («Крейсер» → «Крейсеры»); у станций хвост «HI: N» лишний. */
const HULL_CLASS = { "Фрегат": "Фрегаты", "Крейсер": "Крейсеры", "Лёгкий крейсер": "Лёгкие крейсеры", "Рейдер": "Рейдеры", "Транспорт": "Транспорты",
  "Линейный крейсер": "Линейные крейсеры", "Боевая сфера линкор": "Линкоры", "Баивая луна": "Линкоры" };
export const hullClassOf = raw => { const c = String(raw ?? "").replace(/\s*HI:.*$/, "").trim(); return HULL_CLASS[c] ?? c; };

/** Происхождение: по нему считается броня сторон (rules/ship-armour.mjs), поэтому станции орков и некронов названы. */
const originOf = r => (r.section !== "Станции" ? r.section : /некрон/i.test(r.name) ? "Станции (некроны)" : /^Ork /.test(r.name) ? "Станции (орки)" : r.section);

/** Торпеды к аппаратам профиля: полная крюйт-камера (в профиле не указана — один залп); у рак'голов абордажные (гл. XVI). */
function torpedoItem(r, weapons, actorId) {
  const tubes = weapons.filter(w => w.system.weapon?.wType === "torpedo");
  if (!tubes.length) return [];
  const quantity = tubes.reduce((n, w) => n + (Number(w.system.weapon.gr) || Number(w.system.weapon.strength) || 0), 0);
  const boarding = /рак.?гол/i.test(r.section);
  return [finishItem({ name: boarding ? "Абордажная торпеда" : "Плазменная торпеда", type: "torpedo",
    system: { warhead: boarding ? "boarding" : "plasma", navSystem: boarding ? "guided" : "standard", quantity, description: "", notes: "" } }, actorId, "torpedo")];
}

/** Актор-корабль по профилю. */
export function buildActor(r, folder) {
  const _id = shipId(r.name);
  const hullHit = findHull(r.hullName);
  const nodes = nodeItems(r, _id);
  const weapons = r.weapons.flatMap((w, i) => weaponItems(w, _id, i, r.paras));
  const hullSrc = hullHit ? structuredClone(hullHit.doc) : { name: `Корпус: ${ruOf(r.name)}`, type: "shipHull", img: "icons/svg/item-bag.svg",
    system: { hullClass: hullClassOf(r.hullClass), sp: 0, rarity: 0, quality: "common", aspects: "", description: "", notes: "", shipProps: [], bookSource: SOURCE } };
  const hs = hullSrc.system;
  hs.quality = "common"; hs.qualityCustom = false; hs.shipProps = [];   // свойства корпуса уже в числах профиля (†)
  hs.hull = { spaceMax: 0, powerGen: 0, turnArc: r.turn || "—", weaponCapacity: r.crew.wc, hullIntegrity: 0 };
  hs.chars = Object.fromEntries([...CHAR_KEYS, "hdw"].map(k => [k, 0]));
  const hullItem = finishItem(hullSrc, _id, "hull");
  const items = [hullItem, ...nodes.items, ...weapons, ...torpedoItem(r, weapons, _id)];

  // Сколько дают узлы — столько вычесть из Корпуса, чтобы итог совпал с профилем.
  const sys0 = { hullIntegrity: { value: r.hi }, supplies: { value: 6 }, history: {}, spirit: {} };   // целый корабль: не полуразрушен
  const asDocs = items.map(i => ({ type: i.type, name: i.name, system: structuredClone(i.system) }));
  prepareShipDerived(asDocs, sys0);
  let d = sys0.derived;
  const guns = weapons;
  const spread = (key, total) => {
    if (!guns.length || total <= 0) return;
    guns.forEach((g, i) => { g.system[key] = Math.floor(total / guns.length) + (i < total % guns.length ? 1 : 0); });
  };
  spread("power", r.crew.power.value - d.power.used);
  spread("space", r.crew.spc.value - d.space.used);
  if (guns.length) {
    const docs = items.map(i => ({ type: i.type, name: i.name, system: structuredClone(i.system) }));
    prepareShipDerived(docs, sys0);
    d = sys0.derived;
  }
  // Чудовище: Пасть и Щупальце — на килевых позициях (бьют во всех направлениях), по одной на орудие.
  if (r.weapons.some(w => w.monster)) hs.hull.weaponCapacity = `К${weapons.length}`;
  for (const k of CHAR_KEYS) hs.chars[k] = r.chars[k] - d.chars[k];
  hs.hull.hullIntegrity = r.hi - d.hullIntegrityMax;
  hs.hull.powerGen = Math.max(r.crew.power.max, d.power.used) - (d.power.generated);
  hs.hull.spaceMax = Math.max(r.crew.spc.max, d.space.used);
  // HDW считается от SPD; расхождение с профилем — Тяга корпуса (Thrust), она в числе книги.
  if (!r.station) {
    const sys1 = structuredClone(sys0);
    prepareShipDerived(items.map(i => ({ type: i.type, name: i.name, system: structuredClone(i.system) })), sys1);
    const gap = r.chars.hdw - sys1.derived.chars.hdw;
    if (gap) hs.shipProps = [{ key: "thrust", rating: gap }];
  }

  const notes = [
    `<p><strong>${r.hullLine}</strong></p>`,
    r.props ? `<p><strong>Свойства:</strong> ${r.props}</p>` : "",
    ...(r.choices ?? []).map(c => `<p><strong>Орудия на выбор:</strong> ${c}</p>`),
    ...r.paras.filter(p => /^[А-ЯЁA-Z][^:]{2,60}:/.test(p) && !p.startsWith("Свойства:")).map(p => `<p>${p}</p>`),
    nodes.unmatched.length ? `<p><em>Узлы без записи в компендиуме (только название, без бонусов; числа профиля уже итоговые):</em> ${nodes.unmatched.join("; ")}.</p>` : "",
    `<p>Источник: ${SOURCE}, «${ruOf(r.name)}».</p>`
  ].filter(Boolean).join("");
  const shipType = r.station ? "other" : (SHIP_TYPE.find(([re]) => re.test(r.hullClass))?.[1] ?? "other");
  return { name: r.name, type: "ship", img: "systems/warhammer-dbc/assets/actor-icons/ship.svg", folder,
    system: { shipType, shipRelation: "enemy", voidShieldsDown: false, origin: originOf(r), captain: "", influence: 0, spMax: d.sp.spent, passengersAboard: 0,
      supplies: { value: 6 }, defilement: 0, crewIsChaos: /хаос/i.test(r.section), gallerpoxInfected: false, distortions: [],
      hullIntegrity: { value: r.hi, max: r.hi }, crew: { population: r.crew.cp.value || 100, morale: r.crew.cm.value || 100, moraleMax: r.crew.cm.max || 100, rating: crewRating(r.crew.cr) },
      officers: [], history: { key: "", shipProps: [] }, spirit: { key: "", shipProps: [] }, notes },
    items, prototypeToken: token(r.name), _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {}, _stats: STATS, _key: `!actors!${_id}`,
    unmatched: nodes.unmatched, hdwBook: r.chars.hdw };
}

function token(name) {
  return { name, displayName: 30, actorLink: false, width: 1, height: 1,
    texture: { src: "systems/warhammer-dbc/assets/actor-icons/ship.svg", anchorX: 0.5, anchorY: 0.5, fit: "contain", scaleX: 1, scaleY: 1, tint: "#ffffff", alphaThreshold: 0.75 },
    lockRotation: false, rotation: 0, alpha: 1, disposition: -1, displayBars: 0, bar1: { attribute: null }, bar2: { attribute: null } };   // «hullIntegrity.value» сторож текстов принимает за рабочее слово
}

// ── Таблица Готовых эскадр (V4-6) ───────────────────────────────────────
// Корпус в таблице назван в любом падеже; основа слова → корпус в шапке профиля.
const SQUAD_HULLS = [["Иконобор", "Иконоборец"], ["Кобр", "Кобра"], ["Меч", "Меч"], ["Огненн\\S* шторм", "Огненный шторм"],
  ["Лунн", "Лунный"], ["Мул", "Мул"], ["Куп", "Купец"], ["Безбожник", "Безбожник"], ["Резн", "Резня"], ["Глади", "Гладий"]];

// Переименованные в книге 24.12 корабли сохраняют прежний _id: ссылки миров на актор бестиария не сиротеют.
const RENAMED_SHIPS = { "Rogue Trader's Ship / Судно вольного торговца": "Rogue Trader's Frigate / Фрегат вольного торговца" };
export const shipId = name => stableId(`enemy-ship:${RENAMED_SHIPS[name] ?? name}`);

/** Профиль, чей корпус — «hull» (модифицированный корпус не подходит). */
export function profileByHull(rows, hull) {
  const hits = rows.filter(r => r.hullLine.includes(`«${hull}»`));
  // Флотский корабль, а не судно вольного торговца на том же корпусе (в книге 24.12 у него убрали «модифицированный»).
  return hits.find(r => !/модифиц|вольного торговца/i.test(r.hullLine + r.name)) ?? hits[0] ?? null;
}

/**
 * В таблице эскадр книги: бросок 1d10 кнопкой и корабли ссылками на бестиарий —
 * МИ бросает в журнале и перетаскивает корабли на сцену. Повторный запуск ничего не меняет.
 */
export function linkSquadronTable(book, rows) {
  const ch = book.entries.find(e => e.name.startsWith("Глава XVI"));
  const page = ch.pages[0];
  const start = page.html.indexOf("<th colspan=\"2\">Таблица Готовых эскадр</th>");
  if (start < 0 || page.html.includes("@UUID[", start)) return false;
  const end = page.html.indexOf("</table>", start);
  let t = page.html.slice(start, end);
  t = t.replace("<th><strong>1d10</strong></th>", "<th><strong>[[/r 1d10 # Таблица Готовых эскадр]]</strong></th>");
  for (const [stem, hull] of SQUAD_HULLS) {
    const r = profileByHull(rows, hull);
    if (!r) throw new Error(`эскадры: нет профиля с корпусом «${hull}»`);
    const uuid = `Compendium.warhammer-dbc.bestiary.Actor.${shipId(r.name)}`;
    t = t.replace(new RegExp(`«(${stem}[^»]*)»`, "g"), (m) => `@UUID[${uuid}]{${m}}`);
  }
  page.html = page.html.slice(0, start) + t + page.html.slice(end);
  return true;
}

// ── Запись ──────────────────────────────────────────────────────────────────

function folderDoc(name, parent, id) {
  return { name, type: "Actor", folder: parent, sorting: "a", _id: id, description: "", sort: 0, color: null, flags: {}, _stats: STATS, _key: `!folders!${id}` };
}

function main() {
  const bookFile = path.join(ROOT, "packs-src/books/void.json");
  const book = JSON.parse(fs.readFileSync(bookFile, "utf8"));
  const rows = readProfiles(book);
  if (linkSquadronTable(book, rows) && !DRY) fs.writeFileSync(bookFile, JSON.stringify(book, null, 1) + "\n");
  const rootId = stableId("folder:enemy-ships");
  if (!DRY) {
    fs.rmSync(OUT, { recursive: true, force: true });   // папку целиком ведёт этот генератор
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, "_Folder.json"), JSON.stringify(folderDoc("Корабли противника", null, rootId), null, 2) + "\n");
  }
  let unmatched = 0;
  for (const r of rows) {
    const dirName = r.section.replace(/[^\p{L}\p{N}]+/gu, "_");
    const fid = stableId(`folder:enemy-ships:${r.section}`);
    const dir = path.join(OUT, dirName);
    if (!DRY && !fs.existsSync(dir)) {
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, "_Folder.json"), JSON.stringify(folderDoc(r.section, rootId, fid), null, 2) + "\n");
    }
    const a = buildActor(r, fid);
    unmatched += a.unmatched.length;
    const doc = { ...a }; delete doc.unmatched; delete doc.hdwBook;
    if (!DRY) fs.writeFileSync(path.join(dir, packFileName(a.name, a._id)), JSON.stringify(doc, null, 2) + "\n");
  }
  console.log(`${DRY ? "[--dry] " : ""}профилей: ${rows.length}; узлов без записи в компендиуме: ${unmatched}`);
}

if (process.argv[1]?.endsWith("void-enemy-ships-from-book.mjs")) main();
