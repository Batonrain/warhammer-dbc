// test/regions/tech-zone.test.mjs — незримый шаблон Техночуда (пачка Ж).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { techZoneConfig, techZoneEntries, techZoneAffects, techZoneCloneData } from "../../module/regions/tech-zone.mjs";

const NS = "warhammer-dbc";
const rust = { name: "Maledict of Rust / Проклятье Ржавчины", img: "x.svg", flags: { [NS]: { techZone: {
  who: "highTechArmour", label: "Проклятье Ржавчины",
  entries: [{ id: "a", kind: "absorption", absorptionTarget: "vsType:impact", absorptionValue: "ceil(int/2)", op: "subtract" }] } } } };
const armour = (props = []) => ({ type: "armor", system: { equipped: true, body: 6, properties: props } });

describe("шаблон Техночуда", () => {
  it("конфигурация есть только с записями", () => {
    expect(techZoneConfig(rust)?.who).toBe("highTechArmour");
    expect(techZoneConfig({ flags: { [NS]: { techZone: { entries: [] } } } })).toBe(null);
  });
  it("«int» в формуле — I.b техножреца числом, а не задетого", () => {
    const [e] = techZoneEntries(rust.flags[NS].techZone.entries, 5);
    expect(e.absorptionValue).toBe("ceil(5/2)");
    expect(rust.flags[NS].techZone.entries[0].absorptionValue).toBe("ceil(int/2)");
  });
  it("задевает только высокотехнологичную броню", () => {
    expect(techZoneAffects({ items: [armour()] }, "highTechArmour")).toBe(true);
    expect(techZoneAffects({ items: [armour(["primitive"])] }, "highTechArmour")).toBe(false);
    expect(techZoneAffects({ items: [] }, "highTechArmour")).toBe(false);
    expect(techZoneAffects({ type: "vehicle", items: [] }, "vehicle")).toBe(true);
  });
  it("шаблон оружия без записей: конфигурация есть, копия несёт сдвиг Пределов", () => {
    const lube = { name: "Blessing of Lubrication", flags: { [NS]: { techZone: { who: "all", entries: [], weapon: { crit: 5, jam: 10 } } } } };
    expect(techZoneConfig(lube)).not.toBe(null);
    expect(techZoneCloneData(lube, "R", 3).flags[NS].techZoneWeapon).toEqual({ crit: 5, jam: 10, quell: false });
  });
  it("копия задетому — Черта с записями и меткой источника", () => {
    const d = techZoneCloneData(rust, "Scene.s.Region.r", 4);
    expect(d.type).toBe("trait");
    expect(d.flags[NS].techZoneSource).toBe("Scene.s.Region.r");
    expect(d.flags[NS].mechanics[0].entries[0].absorptionValue).toBe("ceil(4/2)");
  });
});


describe("шаблон Техночуда: копии чужой сцены не снимаются", () => {
  it("ownZoneSource — только Region этой сцены", async () => {
    const { ownZoneSource } = await import("../../module/regions/tech-zone.mjs");
    const scene = { uuid: "Scene.A1", id: "A1" };
    expect(ownZoneSource("Scene.A1.Region.r1", scene)).toBe(true);
    expect(ownZoneSource("Scene.B2.Region.r1", scene)).toBe(false);
    expect(ownZoneSource("Scene.A10.Region.r1", scene)).toBe(false);
    expect(ownZoneSource("", scene)).toBe(false);
  });
});

describe("шаблон Техночуда: игрок ставит через ГМа", () => {
  it("placeTechZone отдаёт \"relayed\", лист пишет «передан Мастеру», а не «размещён»", async () => {
    const fs = await import("node:fs");
    expect(fs.readFileSync("module/regions/tech-zone.mjs", "utf8")).toMatch(/return "relayed";/);
    expect(fs.readFileSync("module/sheets/tabs/tech.mjs", "utf8")).toMatch(/region === "relayed" \?[^\n]*передан Мастеру/);
  });
});

describe("шаблон Техночуда: актор ушёл со сцены (ревью 01.12)", () => {
  it("strandedZoneHolders — с копией этой сцены и без токена на ней", async () => {
    const { strandedZoneHolders } = await import("../../module/regions/tech-zone.mjs");
    const scene = { uuid: "Scene.A1", id: "A1" };
    const copy = src => ({ flags: { "warhammer-dbc": { techZoneSource: src } } });
    const gone = { uuid: "Actor.g", items: [copy("Scene.A1.Region.r")] };
    const here = { uuid: "Actor.h", items: [copy("Scene.A1.Region.r")] };
    const other = { uuid: "Actor.o", items: [copy("Scene.B2.Region.r")] };
    expect(strandedZoneHolders([gone, here, other], [here], scene)).toEqual([gone]);
  });
});
