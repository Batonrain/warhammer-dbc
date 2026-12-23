// test/data/player-visible-text.test.mjs
//
// СТОРОЖ: заметки разработчиков не попадают туда, где их прочтёт игрок.
//
// У предмета рядом лежат два текста: правило (benefit, description, effect) и
// рабочий журнал проекта (system.notes — что автоматизировано, где в коде, какая
// задача). Журнал дважды просочился на лист: «Социум» клеил notes к тексту
// правила, а панель «Возможности сейчас» показывала подписи реестра вида
// «Реализовано (wdbc-…): module/combat/…». Проверяется всё, что показывается
// как есть: подписи реестра, поля компендиумов кроме журнала, вкладка «Социум»
// и лист предмета.

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CAPABILITIES } from "../../module/constants/capabilities.mjs";
import { socialContext } from "../../module/sheets/tabs/social.mjs";
import { allPacksFiles, packFileText, PACKS_SRC, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");

// Слова, которых в книге не бывает: они описывают код, а не правило. Регистр
// важен там, где без него ловятся id и английские слова («Reconstructor»).
const DEV_SPEAK = [
  /[Рр]еализован/, /РЕАЛИЗОВАН/, /[Сс]моделирован/, /СМОДЕЛИРОВАН/, /[Мм]еханизировано/, /МЕХАНИЗИРОВАН/,
  // «Автоматизированная система перезарядки» и «механизированная пехота» — книга, не журнал.
  /[Аа]втоматизировано/, /[Нн]е автоматизирован/, /АВТОМАТИЗИРОВАН/,
  /[Рр]ешени\S+ владельца/, /ЧАСТИЧНО/, /НЕ сделано/, /Конструктор/,
  /Sahara/, /wdbc-/, /dbc-/, /task-[a-z0-9]{4}/, /\(\d{1,3}-(?=\d*[a-z])[a-z0-9]{4}\)/, /[Кк]одом не /, /\.mjs/, /\.hbs/, /::/, /\bkind\s*:/, /\bcapability\b/, /\b(?:system|flags)\.[a-z]/, /\b[a-z]{3,}[A-Z]\w*\.[a-z*]/, /\((?:armor|weapon)Mod\b/
];

/** Первое рабочее слово в тексте; "" — чисто. */
function devSpeak(text) {
  // Ссылка @UUID[Compendium.warhammer-dbc.…]{Имя} показывается именем.
  const shown = String(text ?? "").replace(/@UUID\[[^\]]*\]/g, "");
  return DEV_SPEAK.map(re => re.exec(shown)?.[0]).find(Boolean) ?? "";
}

describe("сторож сам узнаёт рабочие слова", () => {
  it.each([
    "Реализовано (wdbc-plsf): module/combat/attack.mjs::hit", "Смоделировано частично", "решение владельца 12.10",
    "см. Sahara 3-ac78", "НЕ автоматизировано: перемещение", "kind:\"aura\""
  ])("%s", text => expect(devSpeak(text)).not.toBe(""));

  it("книжный текст и ссылка на компендиум — не рабочие слова", () => {
    expect(devSpeak("Получает @UUID[Compendium.warhammer-dbc.traits.Item.abc]{Flyer (4)} и +10 на тесты W")).toBe("");
  });
});

describe("подписи возможностей (панель «Возможности сейчас», лист предмета, Обозреватель)", () => {
  it("ни в одной нет рабочих слов", () => {
    const dirty = Object.entries(CAPABILITIES)
      .filter(([, cap]) => devSpeak(cap.label))
      .map(([key, cap]) => `${key}: «${devSpeak(cap.label)}» — ${cap.label.slice(0, 80)}`);
    expect(dirty).toEqual([]);
  });
});

describe("словари module/constants (подсказки Состояний, Стоек, свойств)", () => {
  const SHOWN = new Set(["label", "desc", "shortDesc", "note", "reminder", "hint"]);
  const DIR = path.join(ROOT, "module/constants");

  function* shownStrings(value, at, seen) {
    if (!value || typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === "string") { if (SHOWN.has(k)) yield [`${at}.${k}`, v]; }
      else yield* shownStrings(v, `${at}.${k}`, seen);
    }
  }

  it("рабочих слов нет", async () => {
    const dirty = [];
    let total = 0;
    for (const file of fs.readdirSync(DIR).filter(f => f.endsWith(".mjs"))) {
      const seen = new Set();
      for (const [name, value] of Object.entries(await import(pathToFileURL(path.join(DIR, file)).href))) {
        for (const [at, text] of shownStrings(value, name, seen)) {
          total++;
          const word = devSpeak(text);
          if (word) dirty.push(`${file} → ${at}: «${word}»`);
        }
      }
    }
    expect(total).toBeGreaterThan(1000);   // словари нашлись, а не прочлись пустыми
    expect(dirty).toEqual([]);
  });
});

describe("тексты компендиумов", () => {
  // Журнал (notes, gmNotes) и машинные поля: код, ключи, служебные записи
  // модулей. Всё остальное когда-нибудь показывается игроку как есть.
  const SKIP = new Set(["notes", "gmNotes", "kind", "code", "script", "id", "_id", "_key", "_stats", "key", "capabilityKey", "requiresCapability", "img", "autoanimations"]);

  function* visibleStrings(value, at = "") {
    if (typeof value === "string") yield [at, value];
    else if (Array.isArray(value)) for (const v of value) yield* visibleStrings(v, `${at}[]`);
    else if (value && typeof value === "object")
      for (const [k, v] of Object.entries(value)) if (!SKIP.has(k)) yield* visibleStrings(v, at ? `${at}.${k}` : k);
  }

  it("рабочие слова — только в журнале (system.notes)", () => {
    const dirty = [];
    for (const file of allPacksFiles()) {
      const rel = path.relative(PACKS_SRC, file).replaceAll("\\", "/");
      if (rel.startsWith("books/")) continue;   // страницы книги — сам источник
      for (const [at, text] of visibleStrings(JSON.parse(packFileText(file)))) {
        const word = devSpeak(text);
        if (word) dirty.push(`${rel} → ${at}: «${word}»`);
      }
    }
    expect(dirty).toEqual([]);
  }, PACK_SCAN_TIMEOUT);
});

describe("вкладка «Социум»", () => {
  const actor = items => ({ uuid: "Actor.a", items, effects: [], system: {} });
  const row = system => socialContext(actor([{
    id: "t1", name: "Peer / Связи", type: "talent", effects: [], system
  }])).socialTalents[0];

  it("текст правила есть, журнала в нём нет", () => {
    const shown = row({ benefit: "+10 на Очарование с группой.", notes: "Реализовано (wdbc-xxxx): module/rules/peer.mjs" }).summary;
    expect(shown).toBe("+10 на Очарование с группой.");
  });

  // Половина социальных Талантов не называет Навык в самом правиле («ко всем
  // социальным взаимодействиям»): по журналу строка находится, но не читается.
  it("отбор по журналу остаётся: «Связи» не пропадают со вкладки", () => {
    const found = row({ benefit: "+10 ко всем социальным взаимодействиям с группой.", notes: "+10 на Очарование, Торговлю." });
    expect(found?.reasons).toContain("Очарование");
    expect(found?.summary).toBe("+10 ко всем социальным взаимодействиям с группой.");
  });
});

describe("лист предмета", () => {
  const html = fs.readFileSync(path.join(ROOT, "templates/item/item-sheet.hbs"), "utf8");

  /** Условия {{#if …}}, внутри которых стоит место шаблона. */
  function openIfs(at) {
    const open = [];
    for (const m of html.slice(0, at).matchAll(/\{\{(?:#if ([^}]+)|(\/if))\}\}/g)) m[2] ? open.pop() : open.push(m[1]);
    return open;
  }

  // Игроку поле «Заметки» не показывается вовсе: ни кнопка вкладки, ни сама вкладка.
  it("«Записи» — только у Мастера", () => {
    const places = [...html.matchAll(/data-tab="notes"|name="system\.notes"/g)];
    expect(places).toHaveLength(3);   // кнопка, вкладка, поле
    for (const m of places) expect(openIfs(m.index)).toContain("isGM");
  });
});
