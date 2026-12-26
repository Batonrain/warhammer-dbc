// tools/void-psykana-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Псайкана Книги Пустоты v4 (гл. XIV «Мистика») → психосилы в
//  packs-src/psychic-powers:
//   • «Корабельные психотехники» → КОРАБЕЛЬНЫЕ_ТЕХНИКИ (подтип «Корабельная
//     техника», Длительное действие, без цены в опыте — по книге их не учат);
//   • «Новые дисциплины» → РЕДКИЕ_ДИСЦИПЛИНЫ/Пустота и /Духовная_опека.
//  Со страницы — требования, действие, поддержание, психотест, дальность, тип,
//  урон атакующих сил; текст — в описание. Сила ищется по имени в своей папке,
//  _id и чужие поля (флаги, механика) не трогаются.
//
//  Запуск: node tools/void-psykana-from-book.mjs [--dry]
// ════════════════════════════════════════════════════════════════════════════

import { keepPage } from "./void-book-pages.mjs";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const PSY = path.join(ROOT, "packs-src/psychic-powers");
const DRY = process.argv.includes("--dry");
const SRC = "DoomBC — Книга Пустоты, Глава XIV: Мистика";
const RARE_FOLDER = "PrzEJLFDNO21hlCT";   // РЕДКИЕ ДИСЦИПЛИНЫ

export const GROUPS = [
  { key: "ship", dir: "КОРАБЕЛЬНЫЕ_ТЕХНИКИ", folderName: "КОРАБЕЛЬНЫЕ ТЕХНИКИ", parent: null },
  { key: "void", dir: "РЕДКИЕ_ДИСЦИПЛИНЫ/Пустота", folderName: "Пустота", parent: RARE_FOLDER, sorting: "m" },
  { key: "soulWard", dir: "РЕДКИЕ_ДИСЦИПЛИНЫ/Духовная_опека", folderName: "Духовная опека", parent: RARE_FOLDER, sorting: "m" }
];
const SHIP_DISC = { "Тауматургия": "thaumaturgy", "Телепатия": "telepathy", "Прорицание": "divination", "Пиромантия": "pyromancy", "Телекинез": "telekinesis", "Колдовство": "sorcery" };
const CHAR = { W: "wp", P: "per", I: "int", T: "t", S: "s", Fel: "fel" };
const ACTION = { "Полное Действие": "full", "Полное": "full", "Полудействие": "half", "Реакция": "reaction", "Свободное": "free" };
const SHOOT = { "Психический Снаряд": "projectile", "Психический Обстрел": "barrage", "Психический Взрыв": "blast", "Психическое Дыхание": "breath", "Психический Шторм": "storm" };
const TYPE = { "Концентрация": "concentration", "Касание": "touch", "Вливание": "infusion", "Аура": "aura", "Непрямое": "indirect" };
const DMG = { E: "energy", R: "rending", I: "impact", X: "explosive" };

const strip = h => String(h ?? "").replace(/<img[^>]*>/g, "").replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const paras = html => [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => m[1]);
const nameOf = h5 => strip(h5).replace("’", "'").split("/").map(s => s.trim()).join(" / ");

/** «W −30», «Psyniscience(P) +0», «W +0 vs W +0» → характеристика и модификатор. */
export function parseTest(t) {
  const m = String(t).replace(/[−–]/g, "-").match(/(?:Psyniscience\s*)?\(?\b(W|P|I|T|S|Fel)\)?\s*([+-]\s?\d+)?/);
  // Тест Навыка Psyniscience(P), а не голого Восприятия: ранг и запрет без изучения действуют (стр. 17).
  return { testChar: /Psyniscience/.test(String(t)) ? "psyniscience" : CHAR[m?.[1]] ?? "wp", testMod: Number((m?.[2] ?? "0").replace(/\s/g, "")) || 0 };
}

/** «1d5 +PR E урона, Pen 6+PR» → урон, тип, пробитие (для атакующих сил). */
export function parseDamage(text) {
  const m = String(text).replace(/[−–]/g, "-").match(/(\d+d\d+(?:\s*\+\s*(?:\d+\s*×\s*)?PR)?)(\s*\+\s*уровень Усталости цели)?\s+(E|R|I|X)\s+урона(?:,\s*Pen\s+(\d+(?:\s*\+\s*PR)?|PR))?/);
  if (!m) return null;
  return { damage: m[1].replace(/\s/g, "").replace("×", "*"), damageType: DMG[m[3]], penetration: (m[4] ?? "0").replace(/\s/g, ""), plusFatigue: !!m[2] };
}

function blocksOf(html) {
  return html.split(/<h5>/).slice(1).map(b => ({ name: nameOf(b.slice(0, b.indexOf("</h5>"))), body: b.slice(b.indexOf("</h5>") + 5) }));
}

/** Корабельные техники: дисциплина по разделу h4. */
export function readShipTechniques(page) {
  const out = [];
  for (const sec of page.split(/<h4>/).slice(1)) {
    const disc = SHIP_DISC[strip(sec.slice(0, sec.indexOf("</h4>")))];
    for (const b of blocksOf(sec)) {
      const [head, ...rest] = paras(b.body);
      const [req, test] = strip(head).split("|").map(s => s.replace(/^(Требования|Психотест)\s*:\s*/, "").trim());
      out.push({ group: "ship", name: b.name, discipline: disc, requirement: disc === "thaumaturgy" ? `Psyker, ${req}` : req,
        test, ...parseTest(test), body: rest });
    }
  }
  return out;
}

/** Силы новой дисциплины: шапка из 4 строк, дальше текст. */
export function readDisciplinePowers(html, discipline) {
  return blocksOf(html).map(b => {
    // Шапка — абзацы до строки «Тип:» включительно (иногда «Тип» слит с «Дальностью»).
    const all = paras(b.body);
    const nHead = all.findIndex(p => /Тип<\/strong>\s*:|Тип\s*:/.test(p)) + 1;
    const head = all.slice(0, nHead).map(strip).join(" ");
    const p0 = head.match(/^.*?(?=Действие\s*:)/)?.[0] ?? "";
    const p1 = head.match(/Действие\s*:.*?(?=Психотест\s*:)/)?.[0]?.trim() ?? "";
    const p2 = head.match(/Психотест\s*:.*?(?=Тип\s*:)/)?.[0]?.trim() ?? "";
    const p3 = head.match(/Тип\s*:.*$/)?.[0] ?? "";
    const rest = all.slice(nHead).map(strip);
    const cost = Number(p0.match(/(\d+)\s*xp/)?.[1]) || 0;
    const reqTail = p0.replace(/^.*Требования\s*:\s*/, "").trim();
    const prRequired = Number(reqTail.match(/PR\s*(\d+)\+/)?.[1]) || 1;
    const [, act = "", sus = "нет"] = p1.match(/Действие\s*:\s*(.+?)\s+Поддержание\s*:\s*(.+)$/) ?? [];
    const [, test = "", range = ""] = p2.match(/Психотест\s*:\s*(.+?)\s+Дальность\s*:\s*(.+)$/) ?? [];
    const types = p3.replace(/^Тип\s*:\s*/, "").split(",").map(s => s.trim());
    const shoot = types.map(t => SHOOT[t.replace(/\s*\(.*$/, "")]).find(Boolean) ?? "";
    const attack = types.includes("Атака");
    const extra = attack ? types.filter(t => TYPE[t] === "indirect").map(() => ({ type: "indirect", x: 0 })) : [];
    const rawBody = all.slice(nHead);
    const dmg = attack ? parseDamage(rest.join(" ")) : null;
    return { group: discipline, name: b.name, discipline, cost, prRequired,
      requirement: reqTail.replace(/^PR\s*\d+\+\s*,?\s*/, "").replace(/’/g, "'").trim(), action: ACTION[act.trim()] ?? "half",
      sustainable: sus.trim() !== "нет", sustainAction: ACTION[sus.trim()] ?? "free", test, ...parseTest(test),
      opposed: /vs/.test(test), range: range.replace(/\s+/g, " ").trim(), types,
      powerType: attack ? "attack" : (types.map(t => TYPE[t]).find(Boolean) ?? "other"), shootSubtype: shoot, extraTypes: extra,
      damage: dmg, body: rawBody };
  });
}

export function readAll(book) {
  const ch = book.entries.find(e => e.name.startsWith("Глава XIV"));
  const page = n => ch.pages.find(p => p.name === n).html;
  const nd = page("Новые дисциплины");
  const iV = nd.indexOf("<h4>Void/"), iS = nd.indexOf("<h4>Soul Ward/");
  return [...readShipTechniques(page("Корабельные психотехники")),
    ...readDisciplinePowers(nd.slice(iV, iS), "void"), ...readDisciplinePowers(nd.slice(iS), "soulWard")];
}

/** system силы по строке книги поверх прежнего. */
export function powerSystem(r, prev = {}) {
  const ship = r.group === "ship";
  const text = r.body.map(strip).join(" ");
  const head = ship ? `Корабельная техника · Психотест: ${r.test} · Треб.: ${r.requirement}.`
    : `${r.types.join(", ")}. Психотест: ${r.test}. Треб.: PR ${r.prRequired}+${r.requirement ? `, ${r.requirement}` : ""}.`;
  return { ...prev,
    description: r.body.map(p => `<p>${p}</p>`).join(""),
    notes: ship
      ? "Корабельная техника: изучать не нужно — доступна, когда выполнены требования (в хоре — у хормейстера). После манифестации псайкер получает 1d5−1 уровней Усталости. Эффект на корабли — МИ по тексту; в списке «Разобрать»."
      : r.damage ? `Урон — из карточки${r.damage.plusFatigue ? " (прибавку «+ уровень Усталости цели» — добавить руками)" : ""}; прочие эффекты по тексту применяет МИ/игрок; в списке «Разобрать».`
        : "Не автоматизировано: эффект по тексту силы применяет МИ/игрок; в списке «Разобрать».",
    cost: ship ? 0 : r.cost, discipline: r.discipline, subtype: ship ? "Корабельная техника" : "",
    powerType: ship ? "other" : r.powerType, shootSubtype: ship ? "" : r.shootSubtype, extraTypes: ship ? [] : r.extraTypes,
    requirement: r.requirement, prRequired: ship ? 1 : r.prRequired, testChar: r.testChar, testMod: r.testMod,
    action: ship ? "extended" : r.action, range: ship ? "Корабль" : r.range,
    sustainable: ship ? false : r.sustainable, sustainAction: ship ? "free" : r.sustainAction,
    ...(r.damage ? { damage: r.damage.damage, damageType: r.damage.damageType, penetration: r.damage.penetration } : { damage: "", damageType: "energy", penetration: "0" }),
    effect: `${head} ${text}`,
    bookSource: keepPage(`${SRC}, «${ship ? "Корабельные психотехники" : "Новые дисциплины"}»`, prev.bookSource) };
}

const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const newId = () => [...randomBytes(16)].map(b => abc[b % abc.length]).join("");
const STATS = { compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: "14.365", systemId: "warhammer-dbc", systemVersion: "0.1.0", lastModifiedBy: null };
export const readDir = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".json") && f !== "_Folder.json")
  .map(f => ({ file: path.join(dir, f), doc: JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) })) : [];
const iconOf = r => r.group === "ship" ? `systems/warhammer-dbc/assets/item-icons/psy-${r.discipline}.svg` : "systems/warhammer-dbc/assets/item-icons/psychicpower.svg";

function main() {
  const rows = readAll(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));
  let changed = 0, created = 0;
  for (const g of GROUPS) {
    const dir = path.join(PSY, g.dir);
    if (!DRY && !fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      const _id = newId();
      fs.writeFileSync(path.join(dir, "_Folder.json"), JSON.stringify({ name: g.folderName, type: "Item", folder: g.parent, sorting: g.sorting ?? "a",
        _id, description: "", sort: 0, color: null, flags: {}, _stats: STATS, _key: `!folders!${_id}` }, null, 2) + "\n");
    }
    const folder = fs.existsSync(path.join(dir, "_Folder.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "_Folder.json"), "utf8"))._id : "";
    const pack = readDir(dir);
    for (const r of rows.filter(x => x.group === g.key)) {
      const hit = pack.find(e => e.doc.name === r.name);
      const base = hit?.doc ?? (() => { const _id = newId(); return { name: r.name, type: "psychicPower", img: iconOf(r), folder,
        system: {}, _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {}, _stats: STATS, _key: `!items!${_id}` }; })();
      const doc = { ...base, system: powerSystem(r, base.system) };
      if (JSON.stringify(doc) === JSON.stringify(base)) continue;
      hit ? changed++ : created++;
      if (!DRY) fs.writeFileSync(hit?.file ?? path.join(dir, packFileName(r.name, doc._id)), JSON.stringify(doc, null, 2) + "\n");
    }
  }
  console.log(`${DRY ? "[--dry] " : ""}сил в книге: ${rows.length}; обновлено ${changed}, новых ${created}`);
}

if (process.argv[1]?.endsWith("void-psykana-from-book.mjs")) main();
