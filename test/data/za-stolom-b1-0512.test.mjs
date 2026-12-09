// test/data/za-stolom-b1-0512.test.mjs
//
// Остаток «за столом», пачка Б1 (05.12.2026, разведка otvet-kod-zaglushki-0512.md):
// записи Конструктора данными и малые правки кода под них.
//
// Что сторожится:
//  • Прогулочное Поле: включённое тумблером ТЕХ — Good/Best.Q полный блок
//    фоновой радиации, Common −3, Poor.Q и выключенное — ничего;
//  • иммунитет ауры: «@radiation» (Рад Печь) — по защите радиации сцены;
//    броня в списке иммунитета (Латы Скитарии у Горнов) — только надетая;
//  • Автосимулякра подавляет лучевую болезнь, пока установлена;
//  • эффект Best.Q «на выбор» включает запись только у выбравшего;
//  • в паках у каждой записи с условием «выбран эффект Best.Q» подпись есть
//    в списке вариантов самого предмета (опечатка = запись не включится никогда);
//  • реальные предметы пака: Пугающий Голос — галочкой, Даташип — в Ландшафте,
//    Скапули Best.Q — переброс раз в Ход.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import fs from "node:fs";
import { isItemActive } from "../../module/apps/effects.mjs";
import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";
import { rollModsFromRules } from "../../module/rules/resolve-test.mjs";
import { radProtectionOf, excursionFieldRad, radiationSicknessSuppressor } from "../../module/rules/radiation-scene.mjs";
import { targetIsAuraImmune, AURA_IMMUNE_RADIATION } from "../../module/regions/auras.mjs";

const NS = "warhammer-dbc";
const implant = (name, quality, extraFlags = {}) => {
  const flags = { [NS]: { installed: true, ...extraFlags } };
  return { type: "implant", name, system: { quality }, flags, getFlag: (s, k) => flags?.[s]?.[k] };
};
const holder = items => ({ system: { geneSeed: {}, bio: { age: 0 } }, items });

describe("Прогулочное Поле и радиация сцены", () => {
  const field = (q, on = true) => implant("Excursion Field / Прогулочное Поле", q, on ? { techActive: true } : {});
  it("Good/Best.Q включённое — иммунитет; Common — −3; Poor.Q и выключенное — ничего", () => {
    expect(excursionFieldRad(holder([field("good")]))).toEqual({ immune: true, value: 0 });
    expect(excursionFieldRad(holder([field("best")]))).toEqual({ immune: true, value: 0 });
    expect(excursionFieldRad(holder([field("common")]))).toEqual({ immune: false, value: 3 });
    expect(excursionFieldRad(holder([field("poor")]))).toBeNull();
    expect(excursionFieldRad(holder([field("good", false)]))).toBeNull();
  });
  it("в защите от радиации сцены — строкой «Прогулочное Поле −3» или иммунитетом", () => {
    const c = radProtectionOf(holder([field("common")]), "");
    expect(c.immune).toBe(false);
    expect(c.total).toBe(3);
    expect(c.parts).toContain("Прогулочное Поле −3");
    expect(radProtectionOf(holder([field("best")]), "")).toMatchObject({ immune: true, parts: ["Прогулочное Поле"] });
  });
});

describe("иммунитет к ауре", () => {
  it("«@radiation» — защищённые от радиации сцены не задеваются", () => {
    const shielded = holder([implant("Excursion Field", "good", { techActive: true })]);
    expect(targetIsAuraImmune(shielded, [AURA_IMMUNE_RADIATION])).toBe(true);
    expect(targetIsAuraImmune(holder([]), [AURA_IMMUNE_RADIATION])).toBe(false);
  });
  it("броня даёт иммунитет только надетой", () => {
    const plate = equipped => ({ type: "armor", name: "Skitarii War Plate / Боевые Латы Скитарии", system: { equipped } });
    expect(targetIsAuraImmune(holder([plate(true)]), ["Mechanicum Implants", "Skitarii War Plate"])).toBe(true);
    expect(targetIsAuraImmune(holder([plate(false)]), ["Mechanicum Implants", "Skitarii War Plate"])).toBe(false);
  });
});

describe("Благословенная Автосимулякра: лучевая болезнь", () => {
  it("подавлена, пока имплант установлен", () => {
    expect(radiationSicknessSuppressor(holder([implant("Blessed Autosimulacra / Благословенная Автосимулякра", "common")]))).toMatch(/Autosimulacra/);
    const off = implant("Blessed Autosimulacra", "common");
    off.flags[NS].installed = false;
    expect(radiationSicknessSuppressor(holder([off]))).toBe("");
  });
});

// ── Реальные предметы пака ──────────────────────────────────────────────────
const onActor = (dir, id, quality, chosen = []) => {
  const d = packDocById(dir, id);
  const flags = { ...d.flags, [NS]: { ...(d.flags?.[NS] ?? {}), installed: true } };
  return { id, name: d.name, type: d.type, flags, getFlag: (s, k) => flags?.[s]?.[k],
    system: { ...d.system, ...(quality ? { quality } : {}), chosenEffects: chosen.map(label => ({ label, note: "" })) } };
};
const rules = item => rulesFromItemMechanics([item], isItemActive, holder([item]));
const allMods = (item, ctx) => {
  const r = rules(item);
  return [...rollModsFromRules(r, ctx), ...rollModsFromRules(r, ctx, { auto: true })].map(m => m.value);
};

describe("эффект Best.Q на выбор", () => {
  const ARM = ["packs-src/implants/Бионика", "cuCpjXLFOgszXG25"];
  it("Магнитный захват: +20 к Карабканью только у выбравшего его на Best.Q", () => {
    // +10 рядом — «тонкие манипуляции» Good/Best.Q (область «все»), не захват.
    expect(allMods(onActor(...ARM, "best", ["Магнитный захват"]), { climbing: true })).toContain(20);
    expect(allMods(onActor(...ARM, "best", ["Синтекожа"]), { climbing: true })).not.toContain(20);
    expect(allMods(onActor(...ARM, "good", ["Магнитный захват"]), { climbing: true })).not.toContain(20);
  });
  it("в паках: подпись условия «выбран эффект» есть в вариантах Best.Q предмета", () => {
    const bad = [];
    let checked = 0;
    // Варианты Best.Q есть только у Имплантов — их и обходим (весь packs-src — долго).
    for (const file of fs.readdirSync("packs-src/implants", { recursive: true }).map(p => `packs-src/implants/${p}`)) {
      if (!file.endsWith(".json") || file.endsWith("_Folder.json")) continue;
      const j = JSON.parse(fs.readFileSync(file, "utf8"));
      const labels = new Set((j.system?.bestQualityEffects ?? []).map(o => o.label));
      const walk = es => (es ?? []).forEach(e => {
        if (e?.kind === "group") return walk(e.group?.entries);
        for (const l of e?.when?.chosenEffect ?? []) { checked++; if (!labels.has(l)) bad.push(`${j.name}: «${l}»`); }
      });
      (j.flags?.[NS]?.mechanics ?? []).forEach(g => walk(g.entries));
    }
    expect(bad).toEqual([]);
    expect(checked).toBeGreaterThanOrEqual(4);
  });
});

describe("записи пака", () => {
  it("Пугающий Голос: −10 к социальному тесту — галочкой, не в бросках без окна", () => {
    const r = rules(onActor("packs-src/talents/Социальные", "JdRGAAT7mCyKD8Zq"));
    const social = r.flatMap(x => x.effects).find(e => e.value === -10);
    expect(social).toMatchObject({ kind: "rollBonus", askOnly: true });
  });
  it("Цепкий Даташип: +10 к тестам Трудного Ландшафта", () => {
    const dataspike = onActor("packs-src/implants/Адептус_Механикус/Кибернетика_Скитарии", "WVxzx9qJNq8oyVJx", "common");
    expect(allMods(dataspike, { terrain: true })).toEqual([10]);
  });
  it("Скапули Супериор: переброс Operate раз в Ход — только Best.Q", () => {
    const dir = "packs-src/implants/Адептус_Механикус/Кибернетика_Скитарии";
    const modes = q => rules(onActor(dir, "0bIW68NtcxjNjrzk", q)).flatMap(x => x.effects).filter(e => e.kind === "rollMode");
    expect(modes("good")).toEqual([]);
    expect(modes("best")).toHaveLength(1);
    expect(modes("best")[0].limit).toBeTruthy();
  });
});
