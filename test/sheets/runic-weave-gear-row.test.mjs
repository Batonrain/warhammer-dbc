// test/sheets/runic-weave-gear-row.test.mjs — рунические вязи видны на вкладке
// «Снаряжение» (жалоба Сергея 30.12: «нет соответствующего поля»). Раньше
// предмет runicWeave лежал на акторе, но ни одна секция листа его не выводила.
// Handlebars в devDependencies нет — шаблон проверяется как текст, данные —
// настоящим контекстом листа (buildGetData), как в test/templates/gear-stored-checkbox.
import { describe, it, expect } from "vitest";
import fs   from "node:fs";
import path from "node:path";
import { sheetOf } from "../support/foundry-stub.mjs";
import { WarhammerCharacterSheet } from "../../module/sheets/actor-sheet.mjs";
import { buildGetData } from "../../module/sheets/sheet-helpers.mjs";

const SRC = fs.readFileSync(path.resolve(import.meta.dirname, "../../templates/actor/parts/tab-gear.hbs"), "utf8");

const ctxOf = items => {
  const sheet = sheetOf(WarhammerCharacterSheet, { items, characteristics: {}, skills: {}, groupSkills: {} });
  sheet.actor.items.contents = sheet.actor.items;
  for (const i of sheet.actor.items) i.parent = sheet.actor;
  return buildGetData(sheet.actor);
};
const item = (id, type, system = {}, name = id) => ({ id, name, type, system, flags: {}, effects: [], getFlag: () => undefined });

describe("секция «Рунические вязи» на вкладке Снаряжение", () => {
  it("шаблон выводит вязи с носителем, стороной, статусом и «на виду»", () => {
    const start = SRC.indexOf('data-cat="weaves"');
    expect(start).toBeGreaterThan(-1);
    const sec = SRC.slice(start, SRC.indexOf("</section>", start));
    expect(sec).toContain("{{#each gearRunicWeaves as |v|}}");
    for (const cls of ["weave-host-select", "weave-pos-select", "weave-active-toggle", "weave-status", "weave-exposed-cb"])
      expect(sec, cls).toContain(cls);
  });

  it("контекст: вязь на надетой броне действует, вторая снаружи перекрыта, ненанесённая — нет", () => {
    const ctx = ctxOf([
      item("arm", "armor", { armorType: "flak", equipped: true, body: 3 }, "Флак-броня"),
      item("w1", "runicWeave", { installedOnType: "carrier", installedOn: "arm", wornPosition: "inner" }, "Белый Шум"),
      item("w2", "runicWeave", { installedOnType: "carrier", installedOn: "arm", wornPosition: "outer" }, "Водная Гладь"),
      item("w3", "runicWeave", { installedOnType: "", installedOn: "" }, "Корона Терний")
    ]);
    const rows = Object.fromEntries(ctx.gearRunicWeaves.map(r => [r.id, r]));
    expect(ctx.gearRunicWeaves).toHaveLength(3);
    expect(rows.w1.hosts.map(h => h.id)).toEqual(["arm"]);
    expect(rows.w1.status).toMatchObject({ ok: true, key: "ok" });
    expect(rows.w2.status.key).toBe("overridden");
    expect(rows.w2.needsVisibility).toBe(true);
    expect(rows.w1.needsVisibility).toBe(false);
    expect(rows.w3).toMatchObject({ onItem: true, hostId: "" });
    expect(rows.w3.status.key).toBe("none");
  });

  it("без вязей секции нет (список пуст)", () => {
    expect(ctxOf([item("arm", "armor", { armorType: "flak" })]).gearRunicWeaves).toEqual([]);
  });
});
