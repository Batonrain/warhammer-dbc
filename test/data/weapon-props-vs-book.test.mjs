// test/data/weapon-props-vs-book.test.mjs
//
// Сторож аудита 25.12 (порция 4): свойства оружия и их числа — те, что в книжной таблице.
// Пара к damage-notation-vs-book: тот же разбор таблиц книг (test/support/book-weapon-rows.mjs),
// то же сопоставление «половина имени + тот же бросок урона». Ловит:
//   • свойство книги, которого нет у предмета (Когнис у орудий Механикус, Tearing у Гипериоса);
//   • другое число (Concussive Рёва 2 вместо −2);
//   • потерянное число (Linger без 1d5 — огонь на поле не держался);
//   • второе число (Arc без урона по второй цели).
// Обратное направление («в данных есть, в книге нет») не сторожится: там десятки осознанных
// добавок механики. Известные расхождения вне аудита — KNOWN ниже, с причиной; новое падает.

import { describe, it, expect } from "vitest";
import path from "node:path";
import fs from "node:fs";
import { PACK_SCAN_TIMEOUT, PACKS_SRC, allPacksFiles, packFileText } from "../support/pack-docs.mjs";
import { DMG_RE, normDice, nameKeys, parseCell } from "../support/book-weapon-rows.mjs";
import { WEAPON_PROPERTIES as defs } from "../../module/constants/weapon-properties.mjs";

/** Эльдар и Друхари — вне сверки (решение аудита 25.12: отдельная проходка). */
const SKIP_BOOKS = new Set(["aeldari.json", "aeldari-branches.json", "eldar-vehicles.json"]);

/**
 * Расхождения, которые аудит 25.12 не велел трогать. Строка уходит, когда предмет решён.
 *  • Primitive у «Когтей»/«Укуса» существ — ложное совпадение с безымянными Когтями книги Жаб-псайкеров.
 *  • Legion у Чумного Меча Чумоноса — это профиль Легионной версии, у демона его нет.
 *  • Друхари/Эльдар в чужих таблицах (Осколочное, Сюрикены, Гекатрийский Клинок, Поющее Копьё).
 *  • Остальное — числа и свойства вне списка аудита: отдельный разбор.
 */
const KNOWN = new Set([
  "[Герольд Пантеона] Когти (×4) — нет: Primitive",
  "[Герольд Нургла] Когти — нет: Primitive",
  "[Чумонос] Чумной Меч — нет: Legion",
  "[Повелитель Перемен] Когти (×2) — нет: Primitive",
  "[Кхимера] Укус — нет: Primitive",
  "[Марру] Когти — нет: Primitive",
  "[Марру] Укус — нет: Primitive",
  "[Тварь Ночи] Когти (Смертельное Естественное Оружие) — нет: Primitive",
  "Осколочная Винтовка (техн.) — нет: Hefty(R)",
  "[Реактивный Мотоцикл Разоритель] Осколочная Винтовка (техн.) — нет: Hefty(R)",
  "Поющее Копьё — нет: Force, Reinforced",
  "Сюрикен Катапульта Мстителей — нет: Razor Sharp",
  "Сюрикен Пушка — нет: Razor Sharp",
  "Сюрикен Катапульта (Tuelean) — нет: Razor Sharp",
  "Сюрикен Пистолет (Murehk) — нет: Razor Sharp",
  "Гекатрийский Клинок — нет: Precise, Razor Sharp",
  "Гекатрийский Клинок (Друкхари) — нет: Precise, Razor Sharp",
  "Нуль Жезл — нет: Reinforced, Concussive(0)",
  "Силовой Кистень — нет: Concussive(0)",
  "Силовая Булава — нет: Concussive(0)",
  "Проклятый Крозиус — нет: Concussive(0)",
  "Крозиус Арканум — нет: Concussive(0)",
  "Стаб Пушка (револьвер) — нет: Unreliable",
  "Гальванический Кастер — нет: Combi",
  "Импульсный Карабин (Тау) — нет: Combi(Auxiliary Grenade Launcher)",
  "Кристальный Кастер — нет: Shocking",
  "[Сибарит] Осколочный Пистолет — Toxic: книга 4, данные 2",
  "[Кровавая Невеста] Осколочный Пистолет — Toxic: книга 4, данные 2",
  "Осколочная Винтовка (техн.) — Toxic: книга 4, данные 2",
  "[Реактивный Мотоцикл Разоритель] Осколочная Винтовка (техн.) — Toxic: книга 4, данные 2",
  "Мельта Бомба (Астартес) — Blast: книга 3, данные 4",
  "Осколочный Пистолет — Toxic: книга 4, данные 2",
  "Осколочная Винтовка — Toxic: книга 4, данные 2",
  "Ручная Пушка Карнодон (револьвер) — Recoil: книга 5, данные 6",
  "Двуствольный Дробовик — Recoil: книга 6, данные 4",
  "Тяжёлый Дробовик — Recoil: книга 6, данные 4",
  "Обрез Двуствольного Дробовика — Recoil: книга 6, данные 4",
  "Осколочный Пистолет (Шлем Мучителя) — Toxic: книга 4, данные 2",
  // Числа (порция 5). Эльдар/Друхари в чужих таблицах — вне сверки.
  "Осколочная Винтовка (техн.) — числа: вес: книга 3кг, данные 0; доступность: книга 3, данные 0",
  "Поющее Копьё — числа: вес: книга 1.5кг, данные 0.9; доступность: книга 5, данные 3",
  "Ведьмин Клинок — числа: вес: книга 1.6кг, данные 0.8; доступность: книга 5, данные 3",
  "Сюрикен Катапульта Мстителей — числа: магазин: книга 120, данные 180; доступность: книга 4, данные 2",
  "Сюрикен Пушка — числа: магазин: книга 120, данные 240; доступность: книга 4, данные 2",
  "Сюрикен Катапульта (Tuelean) — числа: доступность: книга 3, данные -1",
  "Гекатрийский Клинок — числа: доступность: книга 3, данные -3",
  "Гекатрийский Клинок (Друкхари) — числа: доступность: книга 3, данные -3",
  "Осколочный Пистолет — числа: доступность: книга 3, данные 1",
  "Осколочная Винтовка — числа: доступность: книга 3, данные 0",
  "Осколочный Пистолет (Шлем Мучителя) — числа: вес: книга 1кг, данные 0; доступность: книга 3, данные 0",
  // Не ошибки (порция 6): 400 у Спаренного Тяжёлого Стаббера — версия Скорпиуса (Машины, стр. 76);
  // Мельта Бомба (Астартес) 5 кг по «3кг [5кг]»; Граната: Плазменная — из книги эльдар.
  // Стаб Карабин (Скитарии) — дубль, на разбор.
  // Перезарядка «(револьвер)» — ложное: револьверная версия стоит в «[…]» той же строки книги
  // («Rld 2 [4]»), а сторож «[…]» читает только как Легион.
  "Спаренный Тяжёлый Стаббер — числа: магазин: книга 200, данные 400",
  "Граната: Плазменная — числа: доступность: книга 1, данные -1",
  "Мельта Бомба (Астартес) — числа: вес: книга 3кг, данные 5",
  "Ручная Пушка Карнодон (револьвер) — числа: перезарядка: книга 1, данные 2",
  "Ручная Пушка (револьвер) — числа: перезарядка: книга 2, данные 4",
  "Стаб Пушка (револьвер) — числа: перезарядка: книга 2, данные 4",
  "Стаб Карабин (Скитарии) — числа: магазин: книга 15, данные 30; вес: книга 3кг, данные 2; доступность: книга -2, данные -1"
]);

const k0 = s => String(s).toLowerCase().replace(/[^a-z]/g, "");
const byEn = new Map(Object.values(defs).filter(d => d.en).map(d => [k0(d.en), d]));
const num = v => String(v ?? "").toLowerCase().replace(/[−–]/g, "-").replace(/\s+/g, "").replace(/^\+/, "");

/** «Tearing, Linger (1d5), Arc (7/2d10)» → Map(key → текст в скобках). */
function parseProps(text) {
  const out = new Map();
  for (const m of String(text).matchAll(/([A-Za-z][A-Za-z\- ]*[A-Za-z])\s*(?:\(((?:[^()]|\([^()]*\))*)\))?/g)) {
    const d = byEn.get(k0(m[1]));
    if (d) out.set(d.key, m[2] ?? "");
  }
  return out;
}

/** Строки оружейных таблиц книг: имя → [{книга, стр., броски, свойства основной и «[…]»-версии}]. */
function bookPropRows() {
  const rows = new Map();
  const dir = path.join(PACKS_SRC, "books");
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith(".json") && !SKIP_BOOKS.has(x))) {
    const data = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    for (const ch of data.entries ?? []) for (const p of ch.pages ?? []) {
      let pending = null;
      let hdr = [];
      for (const tr of String(p.html ?? "").match(/<tr[^>]*>.*?<\/tr>/gs) ?? []) {
        if (/<th/.test(tr)) { hdr = [...tr.matchAll(/<th[^>]*>(.*?)<\/th>/gs)].map(m => parseCell(m[1]).text.trim()); continue; }
        const cells = [...tr.matchAll(/<td([^>]*)>(.*?)<\/td>/gs)].map(m => parseCell(m[2]));
        if (cells.length === 1) { pending = cells[0].text.includes("/") ? cells[0].text : null; continue; }
        const di = cells.findIndex(c => /^\s*\d*d\d+/.test(c.text) && DMG_RE.test(c.text));
        const first = cells[0]?.text ?? "";
        if (cells.length < 3 || di < 0) continue;
        const name = first.includes("/") ? first : pending; pending = null;
        if (!name) continue;
        let best = null;
        for (const c of cells.slice(di + 1)) {
          const n = parseProps(c.text.split("[")[0]).size;
          if (n && (!best || n > best.n)) best = { n, text: c.text, lines: c.lines };
        }
        if (!best) best = { n: 0, text: cells.slice(di + 1).map(c => c.text).join(" | ") };
        const line = best.lines?.length > 1 && cells[di].lines.length > 1 ? best.lines[0] : best.text;
        const [base, leg] = line.split("[");
        const dmgLine = cells[di].lines.length ? cells[di].lines[0] : cells[di].text;
        const dice = dmgLine.split("[").map(x => x.match(DMG_RE)).filter(Boolean).map(x => normDice(x[1]));
        // Числа таблицы (порция 5): Clip, Rld, Wt, R — по заголовку, только если строка полная.
        const col = h => (hdr.length === cells.length && hdr.indexOf(h) >= 0) ? cells[hdr.indexOf(h)].text : null;
        const nums = { clip: col("Clip"), rld: col("Rld"), wt: col("Wt"), r: col("R") };
        for (const key of nameKeys(name)) {
          if (!rows.has(key)) rows.set(key, []);
          rows.get(key).push({ book: f.replace(".json", ""), page: p.pdfPage ?? p.page, dice, base, leg, nums });
        }
      }
    }
  }
  return rows;
}

/** Оружие паков: отдельные документы и встроенные в акторов, с именем владельца. */
function packWeapons() {
  const out = [];
  for (const full of allPacksFiles()) {
    if (path.relative(PACKS_SRC, full).replaceAll("\\", "/").startsWith("books/")) continue;
    const doc = JSON.parse(packFileText(full));
    if (doc.type === "weapon") out.push({ doc, parent: null });
    for (const it of doc.items ?? []) if (it.type === "weapon") out.push({ doc: it, parent: doc });
  }
  return out;
}

function mismatches() {
  const rows = bookPropRows();
  const found = [];
  for (const { doc, parent } of packWeapons()) {
    const s = doc.system ?? {};
    const dice = normDice(s.damage);
    const cand = [...new Set(nameKeys(doc.name).flatMap(k => rows.get(k) ?? []))].filter(r => r.dice.includes(dice));
    if (!cand.length) continue;
    const have = new Map((s.weaponProps ?? []).map(p => [p.key, p]));
    // Из нескольких строк-тёзок берётся ближайшая (меньше всего расхождений).
    const best = cand.map(r => {
      const legion = r.leg && r.dice.indexOf(dice) === 1 && r.dice[0] !== dice;
      const want = parseProps(legion ? r.leg : r.base);
      const miss = [], diff = [], second = [], numd = [];
      for (const [k, v] of want) {
        const h = have.get(k);
        if (!h) { miss.push(defs[k].en + (v ? `(${v})` : "")); continue; }
        if (!v || !defs[k].rating) continue;
        const [a, b2] = v.split("/");
        const hv = num(h.rating);
        if (hv === "") diff.push(`${defs[k].en}: книга ${v}, данные без числа`);
        else if (num(a) !== hv) diff.push(`${defs[k].en}: книга ${v}, данные ${h.rating}`);
        if (b2 && defs[k].rating2 && num(b2) !== num(h.rating2)) second.push(`${defs[k].en}: книга ${v}, данные ${h.rating}/${h.rating2 ?? "нет"}`);
      }
      // Числа (порция 5): магазин и перезарядка — у всех; вес и доступность — только у предметов
      // библиотеки (копии на существах и машинах их не несут).
      const pick = t => t == null ? null : (t.includes("[") ? (legion ? t.split("[")[1].split("]")[0] : t.split("[")[0]) : t).trim();
      const clip = pick(r.nums.clip), rld = pick(r.nums.rld), wt = pick(r.nums.wt), av = pick(r.nums.r);
      // «†» у пальцевого оружия — сноска «перезаряжается особо», в данных «–».
      const dash = v => String(v ?? "").replace(/[−–\-†]/g, "–").replace(/\s+/g, "");
      if (clip) {
        // «72×2» — два магазина: в данных бывает и 72, и 144.
        const m = clip.match(/^(\d+)(?:\s*×\s*(\d+))?/);
        const ok = /∞/.test(clip) ? [0] : m ? [Number(m[1]), Number(m[1]) * Number(m[2] ?? 1)] : null;
        if (ok && !ok.includes(Number(s.magazineMax) || 0)) numd.push(`магазин: книга ${clip}, данные ${s.magazineMax}`);
      }
      if (rld && dash(rld) !== dash(s.reload)) numd.push(`перезарядка: книга ${rld}, данные ${s.reload}`);
      if (!parent && wt && /\d/.test(wt)) {
        const want = Number(wt.match(/(\d+(?:[.,]\d+)?)/)[1].replace(",", "."));
        if (want !== Number(s.weight)) numd.push(`вес: книга ${wt}, данные ${s.weight}`);
      }
      if (!parent && av && /^[−–-]?\d+$/.test(av)) {
        const want = Number(av.replace(/[−–]/, "-"));
        if (want !== Number(s.availability)) numd.push(`доступность: книга ${av}, данные ${s.availability}`);
      }
      return { miss, diff, second, numd, score: miss.length + diff.length + second.length + numd.length };
    }).sort((a, b) => a.score - b.score)[0];
    const nm = `${parent ? "[" + parent.name.split("/").pop().trim() + "] " : ""}${doc.name.split("/").pop().trim()}`;
    if (best.miss.length) found.push(`${nm} — нет: ${best.miss.join(", ")}`);
    if (best.diff.length) found.push(`${nm} — ${best.diff.join("; ")}`);
    if (best.numd.length) found.push(`${nm} — числа: ${best.numd.join("; ")}`);
    if (best.second.length) found.push(`${nm} — второе число: ${best.second.join("; ")}`);
  }
  return found;
}

describe("свойства оружия — как в книжной таблице", () => {
  it("нет новых расхождений (известные — в KNOWN)", () => {
    const fresh = mismatches().filter(x => !KNOWN.has(x));
    expect(fresh).toEqual([]);
  }, PACK_SCAN_TIMEOUT);

  it("починенные аудитом 25.12 не вернулись (выборка)", () => {
    const all = mismatches().join("\n");
    for (const name of ["Химическая Пушка", "Пушка Инферно", "Молниевый Бластер", "Тазерная Пика", "Ракетная Установка Гипериос", "Рёв"]) {
      expect(all, name).not.toContain(name + " —");
    }
  }, PACK_SCAN_TIMEOUT);
});

describe("библиотека орудий техники: Graviton → свойство graviton", () => {
  it("Гравитонное Ружьё несёт graviton, не grav", async () => {
    globalThis.game ??= {};
    const { vehicleWeaponProfile } = await import("../../module/constants/vehicle-weapons-library.mjs");
    const keys = (vehicleWeaponProfile("Graviton Gun / Гравитонное Ружьё")?.weaponProps ?? vehicleWeaponProfile("Graviton Gun / Гравитонное Ружьё")?.system?.weaponProps ?? []).map(p => p.key);
    expect(keys).toContain("graviton");
    expect(keys).not.toContain("grav");
  });
});
