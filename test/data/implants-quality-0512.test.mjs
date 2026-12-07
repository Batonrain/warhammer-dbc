// test/data/implants-quality-0512.test.mjs
//
// Импланты 05.12 (ведомость «Намеренно за столом», §7.3а/7.3б — 41 имплант
// Бионики и Кибернетики, core стр. 263–275): числа по Качеству стали записями
// Конструктора с условием «Качество», заметка каждого импланта переписана в
// «Считает игра: … За столом: …».
//
// Что сторожится:
//  • новые области модификатора теста (жара/холод окружения, тест Регенерации,
//    удержать оружие против Обезоруживания) узнаются только в своём тесте;
//  • Клеть Старца Таксиарха ослабляет ЭМИ на 2, Best.Q — на 3, не на 5;
//  • иммунитет к фоновой радиации (Омнионный Щит) — в защите от радиации сцены;
//  • реальные импланты пака дают свои числа по Качеству и молчат на чужом;
//  • ни одна ссылка записи (Черта, Талант, щит, оружие, аура) не ведёт в пустоту.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { allPacksFiles } from "../support/pack-docs.mjs";
import { isItemActive } from "../../module/apps/effects.mjs";
import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";
import { rollModsFromRules, effectAppliesTo } from "../../module/rules/resolve-test.mjs";
import { haywireImplantReduction, CAGE_TAXIARCH_FLAG, CAGE_TAXIARCH_BEST_FLAG, CAGE_TAXIARCH_ACTIVE_FLAG } from "../../module/rules/haywire-reduction.mjs";
import { radProtectionOf, RAD_BACKGROUND_IMMUNE } from "../../module/rules/radiation-scene.mjs";
import { registerRuleSource, clearRuleSources } from "../../module/rules/sources.mjs";

const MECH = "packs-src/implants/Адептус_Механикус/Кибернетика_Механикум/Прочее";
const SKIT = "packs-src/implants/Адептус_Механикус/Кибернетика_Скитарии";
const CYB = "packs-src/implants/Кибернетика";
const ID = {
  fabrication: [MECH, "Vo4IBoqPiG8suDrB"], cage: [MECH, "jhdMKzOvC3HZWWLW"], omnion: [MECH, "Z50tJ5TNudQXimBF"],
  autosim: [SKIT, "63PVMwCsetizAj8v"], battery: [CYB, "eGFMQS9Mk9uq1oyL"], braces: [CYB, "8IlI1xRwgR31meCl"]
};
const doc = k => packDocById(...ID[k]);
const onActor = (k, quality) => {
  const d = doc(k);
  const flags = { ...d.flags, "warhammer-dbc": { ...(d.flags?.["warhammer-dbc"] ?? {}), installed: true } };
  return { id: k, name: d.name, type: d.type, system: { ...d.system, quality }, flags,
    getFlag: (scope, key) => flags?.[scope]?.[key] };
};
const actor = { system: { geneSeed: {}, bio: { age: 0 } }, items: [] };
const rulesOf = (k, quality) => rulesFromItemMechanics([onActor(k, quality)], isItemActive, actor);
/** Модификаторы: и считаемые сами (auto), и галочки — число сверяется независимо от подачи. */
const mods = (k, quality, ctx) => {
  const rules = rulesOf(k, quality);
  return [...rollModsFromRules(rules, ctx), ...rollModsFromRules(rules, ctx, { auto: true })].map(m => m.value);
};
const flagsOf = (k, quality) => rulesOf(k, quality).flatMap(r => r.effects ?? [])
  .filter(e => e?.kind === "grantFlag").map(e => e.target);

describe("новые области модификатора теста", () => {
  it("жара и холод окружения — только в своём тесте", () => {
    expect(effectAppliesTo("heat", { heatTest: true })).toBe(true);
    expect(effectAppliesTo("heat", { coldTest: true })).toBe(false);
    expect(effectAppliesTo("cold", { coldTest: true })).toBe(true);
    expect(effectAppliesTo("cold", { kind: "skill", char: "t" })).toBe(false);
  });
  it("тест Регенерации и удержание оружия против Обезоруживания", () => {
    expect(effectAppliesTo("regeneration", { kind: "skill", char: "t", regeneration: true })).toBe(true);
    expect(effectAppliesTo("regeneration", { kind: "skill", char: "t" })).toBe(false);
    expect(effectAppliesTo("disarmResist", { disarmResist: true })).toBe(true);
    expect(effectAppliesTo("disarmResist", { kind: "skill", char: "s" })).toBe(false);
  });
});

describe("Клеть Старца Таксиарха: ослабление ЭМИ", () => {
  it("−2, Best.Q −3 (заменяет, не складывается), без Клети — 0", () => {
    expect(haywireImplantReduction(k => k === CAGE_TAXIARCH_FLAG).amount).toBe(2);
    expect(haywireImplantReduction(k => k !== CAGE_TAXIARCH_ACTIVE_FLAG).amount).toBe(3);
    expect(haywireImplantReduction(() => false).amount).toBe(0);
    expect(haywireImplantReduction(undefined).amount).toBe(0);
  });
  it("имплант пака выдаёт базовую возможность на любом Качестве, Best-возможность — только на Best.Q", () => {
    expect(flagsOf("cage", "poor")).toContain(CAGE_TAXIARCH_FLAG);
    expect(flagsOf("cage", "good")).not.toContain(CAGE_TAXIARCH_BEST_FLAG);
    expect(flagsOf("cage", "best")).toEqual(expect.arrayContaining([CAGE_TAXIARCH_FLAG, CAGE_TAXIARCH_BEST_FLAG]));
  });
});

describe("Омнионный Щит: фоновая радиация", () => {
  beforeEach(() => {
    clearRuleSources();
    registerRuleSource("test", () => [{ id: "t", when: {}, effects: [{ kind: "grantFlag", target: RAD_BACKGROUND_IMMUNE }] }]);
  });
  afterEach(() => clearRuleSources());
  it("иммунитет к радиации сцены", () => {
    expect(radProtectionOf({ items: [] }, "")).toMatchObject({ immune: true, total: 0 });
  });
  it("имплант пака выдаёт эту возможность на любом Качестве", () => {
    expect(flagsOf("omnion", "poor")).toContain(RAD_BACKGROUND_IMMUNE);
  });
});

describe("импланты пака: числа по Качеству", () => {
  const craft = { kind: "skill", skill: "techUse", char: "int" };
  it("Модуль Фабрикации: Good.Q +5, Best.Q +10, Poor/Comm — ничего", () => {
    expect(mods("fabrication", "poor", craft)).toEqual([]);
    expect(mods("fabrication", "common", craft)).toEqual([]);
    expect(mods("fabrication", "good", craft)).toEqual([5]);
    expect(mods("fabrication", "best", craft)).toEqual([10]);
  });
  it("Внутренняя Батарея: +10 против жары, −10 против холода, обычный тест T — ничего", () => {
    expect(mods("battery", "common", { kind: "skill", char: "t", heatTest: true })).toEqual([10]);
    expect(mods("battery", "common", { kind: "skill", char: "t", coldTest: true })).toEqual([-10]);
    expect(mods("battery", "common", { kind: "skill", char: "t" })).toEqual([]);
  });
  it("Оружейные Зажимы: +20 удержать оружие; Poor.Q −10 к атаке — только на Poor.Q", () => {
    expect(mods("braces", "common", { kind: "skill", char: "s", disarmResist: true })).toEqual([20]);
    expect(mods("braces", "common", { kind: "attack", char: "ws" })).toEqual([]);
    expect(mods("braces", "poor", { kind: "attack", char: "ws" })).toEqual([-10]);
  });
  // Условие известно игре (тест жары, удержание оружия) — число считается само,
  // не неотмеченной галочкой (как Poor.Q-штрафы Механикум, wdbc-6rjtc.8);
  // «по условию стола» (другое оружие этой рукой) — галочка.
  it("известное игре условие — само, условие стола — галочкой", () => {
    const auto = (k, q, ctx) => rollModsFromRules(rulesOf(k, q), ctx, { auto: true }).map(m => m.value);
    const ask = (k, q, ctx) => rollModsFromRules(rulesOf(k, q), ctx).map(m => m.value);
    expect(auto("battery", "common", { kind: "skill", char: "t", heatTest: true })).toEqual([10]);
    expect(auto("braces", "common", { kind: "skill", char: "s", disarmResist: true })).toEqual([20]);
    expect(auto("autosim", "best", { kind: "skill", char: "t", regeneration: true })).toEqual([20]);
    expect(ask("braces", "poor", { kind: "attack", char: "ws" })).toEqual([-10]);
    expect(auto("braces", "poor", { kind: "attack", char: "ws" })).toEqual([]);
  });
  it("Благословенная Автосимулякра: +20 к тесту Регенерации только на Good/Best.Q", () => {
    const regen = { kind: "skill", char: "t", regeneration: true };
    expect(mods("autosim", "common", regen)).toEqual([]);
    expect(mods("autosim", "good", regen)).toEqual([20]);
    expect(mods("autosim", "best", { kind: "skill", char: "t" })).toEqual([]);
  });
});

describe("данные пачки: заметки и ссылки", () => {
  const files = allPacksFiles().filter(f => f.endsWith(".json"));
  const docs = files.map(f => ({ f, j: JSON.parse(fs.readFileSync(f, "utf8")) }));
  const ids = new Set(allPacksFiles({ includeFolders: true }).filter(f => f.endsWith(".json"))
    .map(f => JSON.parse(fs.readFileSync(f, "utf8"))._id));

  it("41 имплант пачки разделяет «Считает игра» и «За столом»", () => {
    const touched = docs.filter(d => d.f.split(path.sep).join("/").includes("/implants/")
      && /^(Считает игра:|За столом целиком)/.test(d.j.system?.notes ?? ""));
    expect(touched.length).toBeGreaterThanOrEqual(41);
    for (const d of touched) expect(d.j.system.notes, d.j.name).not.toMatch(/Значение\/эффект меняется по Качеству/);
  });

  it("ссылки записей Конструктора имплантов и служебных аур ведут в существующие документы", () => {
    const scope = docs.filter(d => /[\\/](implants|traits[\\/]Ауры_имплантов)[\\/]/.test(d.f));
    const walkEntries = es => (es ?? []).flatMap(e => e?.kind === "group" ? walkEntries(e.group?.entries) : [e]);
    let checked = 0;
    for (const d of scope) {
      for (const g of d.j.flags?.["warhammer-dbc"]?.mechanics ?? []) {
        for (const e of walkEntries(g.entries)) {
          for (const u of [e.sourceUuid, e.equipSourceUuid]) {
            const m = /^Compendium\.warhammer-dbc\.[\w-]+\.Item\.([A-Za-z0-9]{16})$/.exec(u || "");
            if (!u) continue;
            expect(m, `${d.j.name}: ${u}`).not.toBeNull();
            expect(ids.has(m[1]), `${d.j.name}: ${u}`).toBe(true);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it("новые документы — id ровно 16 символов, папки на месте", () => {
    const fresh = docs.filter(d => /Ауры_имплантов|Встроенные_в_импланты|Когти_Лезвия__имплант/.test(d.f));
    // 4 Черты аур, 4 щита Рефрактора, 3 варианта Когтей-Лезвий + книжные Когти (Comm.Q).
    expect(fresh.length).toBeGreaterThanOrEqual(12);
    expect(ids.has("ImplAuraFld0512a") && ids.has("ImplShldFld0512a")).toBe(true);
    for (const d of fresh) {
      expect(d.j._id, d.f).toMatch(/^[A-Za-z0-9]{16}$/);
      if (d.j.folder) expect(ids.has(d.j.folder), d.f).toBe(true);
    }
  });
});


// Разведка 05.12: книга (core стр. 263) — «каждый из мозгов вырабатывает 1⚙»; кнопка давала ⚡.
describe("Кортикальный Банк: мозги вырабатывают ⚙, не ⚡", () => {
  it("кнопка вкладки ТЕХ пополняет Когнитивность", async () => {
    const { implantMech } = await import("../../module/constants/implant-mechanics.mjs");
    const m = implantMech("Cortex Bank / Кортикальный Банк");
    expect(m.gen).toEqual([expect.objectContaining({ res: "cognition", amount: 1 })]);
    expect(m.note).not.toContain("⚡");
  });
});
