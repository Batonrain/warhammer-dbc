// test/rules/armour-systems-2812.test.mjs
// Справка Аудита «Системы брони» 28.12.2026: Авточувства (ночное зрение, +10 зрение/слух, выключатель,
// снятый шлем), Анвилус (условие «Сопла на броне»), зрение токена в темноте. Настоящие документы пака.

import "../support/foundry-stub.mjs";

import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { abs } from "../../tools/packs.mjs";
import { lightPenaltyImmunityReason } from "../../module/rules/vision-penalty-immunity.mjs";
import { sensesOf } from "../../module/rules/perception.mjs";
import { hasRuleFlag } from "../../module/rules/flags.mjs";
import { collectTestMods } from "../../module/rules/roll-mods.mjs";
import { PREDICATES } from "../../module/rules/predicates.mjs";
import { nightVisionPatch, NIGHT_RANGE_M } from "../../module/combat/token-night-vision.mjs";

function findDoc(dir, prefix) {
  for (const e of fs.readdirSync(abs(dir), { withFileTypes: true, recursive: true })) {
    if (!e.isDirectory() && e.name.startsWith(prefix)) return JSON.parse(fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), "utf8"));
  }
  throw new Error(prefix);
}
const AUTOSENSES = findDoc("packs-src/armour-systems", "Autosenses___");

function actorWith(modDoc, { equipped = true, active = true, helmetOff = false, extra = [] } = {}) {
  const items = [];
  items.get = id => items.find(i => i.id === id) ?? null;
  const actor = { type: "character", items, system: { helmetOff, conditions: {}, characteristics: {} } };
  const mk = (id, doc, sys) => ({ id, name: doc.name, type: doc.type, parent: actor, flags: doc.flags ?? {}, effects: [],
    system: { ...doc.system, ...sys }, getFlag: (_s, k) => doc.flags?.["warhammer-dbc"]?.[k] });
  items.push(mk("arm", { name: "Mk VII / Аквила", type: "armor", system: { armorType: "power" } }, { equipped }));
  items.push(mk("mod", modDoc, { installedOn: "arm", active }));
  for (const [i, d] of extra.entries()) items.push(mk(`x${i}`, d, { installedOn: "arm" }));
  return actor;
}

describe("Авточувства (стр. 237)", () => {
  it("в паке включаемые и включены по умолчанию", () => {
    expect(AUTOSENSES.system.activatable).toBe(true);
    expect(AUTOSENSES.system.active).toBe(true);
  });
  it("надеты и включены — ночное зрение и иммунитет к Blinding", () => {
    const a = actorWith(AUTOSENSES);
    expect(lightPenaltyImmunityReason(a)).toBe("Авточувства");
    expect(sensesOf(a).darkSight).toBe(true);
    expect(hasRuleFlag(a, "weaponPropertyImmunity.blindingVisor")).toBe(true);
  });
  it("выключены, броня снята или снят шлем — ничего", () => {
    for (const opts of [{ active: false }, { equipped: false }, { helmetOff: true }]) {
      const a = actorWith(AUTOSENSES, opts);
      expect(lightPenaltyImmunityReason(a)).toBeNull();
      expect(sensesOf(a).darkSight).toBe(false);
    }
  });
  it("+10 только на Внимательность со Зрением или Слухом", () => {
    const a = actorWith(AUTOSENSES);
    const total = sense => collectTestMods(a, { kind: "skill", skill: "awareness", char: "per", ...(sense ? { sense } : {}) }).total;
    expect(total("sight")).toBe(10);
    expect(total("hearing")).toBe(10);
    expect(total("smell")).toBe(0);
    expect(total(null)).toBe(0);
  });
});

describe("Стабилизатор Анвилус: условие «Сопла на надетой броне»", () => {
  const THRUSTERS = { name: "Thrusters / Сопла", type: "armorMod", system: {} };
  it("hasArmourMod видит Сопла только на надетой броне", () => {
    expect(PREDICATES.hasArmourMod(actorWith(THRUSTERS), {}, ["Thrusters"])).toBe(true);
    expect(PREDICATES.hasArmourMod(actorWith(THRUSTERS, { equipped: false }), {}, ["Thrusters"])).toBe(false);
    // «Maneuvring Thrusters» — другая система, не Сопла.
    expect(PREDICATES.hasArmourMod(actorWith({ ...THRUSTERS, name: "Maneuvring Thrusters / Маневровые Двигатели" }), {}, ["Thrusters"])).toBe(false);
  });  it("Flyer — одна запись Сопел: (2) без Анвилуса, (4) с ним; у Анвилуса своей Черты нет (QA 28.12)", () => {
    const T = findDoc("packs-src/armor-mods", "Thrusters___");
    const A = findDoc("packs-src/armour-systems", "Anvilus_Stabilizer___");
    const flyers = T.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).filter(e => e.kind === "trait");
    expect(flyers.map(e => e.rating)).toEqual(["2", "4"]);
    expect(A.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).filter(e => e.kind === "trait")).toEqual([]);
    const without = actorWith(T), withA = actorWith(T, { extra: [A] });
    const [w2, w4] = flyers.map(e => e.when.predicates);
    expect([PREDICATES.lacksArmourMod(without, {}, w2.lacksArmourMod), PREDICATES.hasArmourMod(without, {}, w4.hasArmourMod)]).toEqual([true, false]);
    expect([PREDICATES.lacksArmourMod(withA, {}, w2.lacksArmourMod), PREDICATES.hasArmourMod(withA, {}, w4.hasArmourMod)]).toEqual([false, true]);
  });
});

describe("Зрение токена в темноте", () => {
  it("включает darkvision с прежней дальностью и запоминает прежнее", () => {
    const p = nightVisionPatch({ sight: { visionMode: "basic", range: 0 }, flags: {} }, true);
    expect(p["sight.visionMode"]).toBe("darkvision");
    expect(p["sight.range"]).toBe(NIGHT_RANGE_M);
    expect(p["flags.warhammer-dbc.nightVisionSight"]).toEqual({ visionMode: "basic", range: 0 });
    expect(nightVisionPatch({ sight: { visionMode: "basic", range: 60 }, flags: {} }, true)["sight.range"]).toBe(60);
  });
  it("возвращает прежнее, когда зрение пропало; ручную настройку не трогает", () => {
    const saved = { sight: { visionMode: "darkvision", range: 30 }, flags: { "warhammer-dbc": { nightVisionSight: { visionMode: "basic", range: 0 } } } };
    expect(nightVisionPatch(saved, false)).toEqual({ "sight.visionMode": "basic", "sight.range": 0, "flags.warhammer-dbc.-=nightVisionSight": null });
    expect(nightVisionPatch(saved, true)).toBeNull();
    expect(nightVisionPatch({ sight: { visionMode: "darkvision", range: 10 }, flags: {} }, true)).toBeNull();
    expect(nightVisionPatch({ sight: { visionMode: "basic" }, flags: {} }, false)).toBeNull();
  });
  it("прототип — с префиксом", () => {
    const p = nightVisionPatch({ sight: { visionMode: "basic", range: 0 }, flags: {} }, true, "prototypeToken.");
    expect(Object.keys(p)).toContain("prototypeToken.sight.visionMode");
  });
});

describe("Вторая очередь: Плот, Диагностор, Фаэтон", () => {
  it("Плот на надетой броне — плавучесть, без брони — нет", () => {
    const RAFT = findDoc("packs-src/armor-mods", "Raft___");
    expect(hasRuleFlag(actorWith(RAFT), "swim.buoyant")).toBe(true);
    expect(hasRuleFlag(actorWith(RAFT, { equipped: false }), "swim.buoyant")).toBe(false);
  });
  it("Диагностор и включённый Фаэтон — тепловое зрение, выключенный Фаэтон — нет", () => {
    const DIAG = findDoc("packs-src/armour-systems", "Diagnostor_Helmet___");
    const PHAE = findDoc("packs-src/armour-systems", "Phaeton_Targeter___");
    expect(sensesOf(actorWith(DIAG)).thermal).toBe(true);
    expect(sensesOf(actorWith(PHAE)).thermal).toBe(true);
    expect(sensesOf(actorWith(PHAE, { active: false })).thermal).toBe(false);
  });
  it("Диагностор: +10 Medicae сам, остальное галочками", () => {
    const DIAG = findDoc("packs-src/armour-systems", "Diagnostor_Helmet___");
    expect(collectTestMods(actorWith(DIAG), { kind: "skill", skill: "medicae", char: "int" }).total).toBe(10);
  });
});

describe("Режим Охотника (стр. 239)", () => {
  it("зрение −20 само, +40 «ищу существ» только галочкой", () => {
    const HUNT = findDoc("packs-src/armour-systems", "Hunter_Mode___");
    const a = actorWith(HUNT);
    expect(collectTestMods(a, { kind: "skill", skill: "awareness", char: "per", sense: "sight" }).total).toBe(-20);
    expect(collectTestMods(a, { kind: "skill", skill: "awareness", char: "per", sense: "hearing" }).total).toBe(0);
  });
});

describe("приёмка #612", () => {
  const HUNTER = findDoc("packs-src/armour-systems", "Hunter_Mode___");

  it("Режим Охотника: «ищу существ» (+40 к −20) есть в меню, когда выбрано Зрение, — окно пересобирает его на смену чувства", async () => {
    const { ownMods } = await import("../../module/sheets/roll-window/sources.mjs");
    const { resolveTest } = await import("../../module/rules/resolve-test.mjs");
    const a = actorWith(HUNTER);
    const own = sense => {
      const ctx = { kind: "skill", skill: "awareness", char: "per", ...(sense ? { sense } : {}) };
      return ownMods(a, ctx, resolveTest({ actor: a, ...ctx })).map(m => m.value);
    };
    expect(own("sight")).toContain(40);
    expect(own("")).not.toContain(40);
    const src = fs.readFileSync(abs("module/sheets/roll-window/test-window.mjs"), "utf8");
    expect(src).toMatch(/a = calc\.a\(form\);\s+paintOwn\(\);/);
    expect(src).toMatch(/JSON\.stringify\(\[a\.ctx\.socialFaction, a\.ctx\.sense\]\)/);
  });

  it("бесконечная дальность зрения токена возвращается бесконечной, а не нулём", () => {
    for (const range of [Infinity, null]) {
      const on = nightVisionPatch({ sight: { visionMode: "basic", range } }, true);
      expect(on["sight.range"]).toBeNull();
      const mark = on["flags.warhammer-dbc.nightVisionSight"];
      expect(mark.range).toBeNull();
      const off = nightVisionPatch({ sight: { visionMode: "darkvision", range: Infinity }, flags: { "warhammer-dbc": { nightVisionSight: mark } } }, false);
      expect(off["sight.range"]).toBeNull();
      expect(off["sight.visionMode"]).toBe("basic");
    }
    expect(nightVisionPatch({ sight: { visionMode: "basic", range: 0 } }, true)["sight.range"]).toBe(NIGHT_RANGE_M);
  });

  it("невесомость связанного актора — по активной сцене, где он стоит, а не по той, что смотрит МИ", () => {
    const prev = { scenes: game.scenes, canvas: globalThis.canvas };
    const env = g => ({ flags: { "warhammer-dbc": { env: { gravity: g } } }, getFlag: (_s, k) => (k === "env" ? { gravity: g } : undefined) });
    const live = { ...env(1), tokens: [{ actorLink: true, actorId: "a1" }] }, watched = { ...env(0), tokens: [] };
    try {
      game.scenes = Object.assign([live, watched], { active: live });
      globalThis.canvas = { scene: watched };
      const onLive = PREDICATES.weightlessScene({ id: "a1" }, {}, true);
      const elsewhere = PREDICATES.weightlessScene({ id: "a2" }, {}, true);
      // Актор активной сцены не взлетает от чужой; кого на активной нет — судим по открытой, как раньше.
      expect(onLive).toBe(false);
      expect(elsewhere).toBe(PREDICATES.weightlessScene({ token: { parent: watched } }, {}, true));
    } finally { Object.assign(game, { scenes: prev.scenes }); globalThis.canvas = prev.canvas; }
  });

  it("«Лазерная точка» и «Распознать Стойку» — тесты Зрения", () => {
    for (const f of ["laser-sight", "recognize-stance"])
      expect(fs.readFileSync(abs(`module/combat/${f}.mjs`), "utf8")).toMatch(/collectTestMods\(actor, \{[^}]*skill: "awareness"[^}]*sense: "sight"/);
  });
});
