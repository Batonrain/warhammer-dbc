// test/data/navigator-houses-vs-book.test.mjs — субраса «Навигатор»: выдачи и Дома (Книга Пустоты v4, гл. X).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const race = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/races/Субрасы/Navigator___Навигатор_SrlLbmeavUm79sU0.json"), "utf8"));
const mech = race.flags["warhammer-dbc"].mechanics;
const leaves = groups => groups.flatMap(g => g.entries.flatMap(e => e.kind === "group" ? leaves([e.group]) : [e]));
const idsIn = pack => new Set(fs.readdirSync(path.join(ROOT, "packs-src", pack), { recursive: true })
  .filter(f => f.endsWith(".json")).map(f => f.slice(-21, -5)));

describe("субраса Навигатор", () => {
  it("выдаёт по книге: Ген, Лоцман, Навигация (Варп), Психочутьё, Немигающий взор", () => {
    const main = mech[0].entries;
    expect(main.map(e => e.sourceName || e.equipSourceName || e.skillKey)).toEqual(expect.arrayContaining([
      "Navigator's Gen / Ген Навигатора", "Lodesman / Лоцман", "navigation", "psyniscience", "The Lidless Stare / Немигающий взор"]));
  });
  it("при создании — выбор одного из четырёх Домов", () => {
    const or = mech.find(g => g.operator === "OR");
    expect(or.entries.map(e => e.label)).toEqual(["Странствующий дом", "Властвующий дом", "Таящийся дом", "Опальный дом"]);
    const disgr = or.entries[3].group.entries;
    expect(disgr.find(e => e.kind === "corruption").corruptionValue).toBe("1d5");
    expect(disgr.find(e => e.kind === "equipment").equipBudgetValue).toBe(2);
  });
  it("все ссылки ведут на существующие документы паков", () => {
    const talents = idsIn("talents"), powers = idsIn("psychic-powers"), muts = idsIn("mutations/Мутации_навигаторов");
    const bad = leaves(mech).flatMap(e => [
      ...(e.kind === "talent" && !talents.has(e.sourceUuid.split(".").pop()) ? [e.sourceName] : []),
      ...(e.kind === "equipment" && e.equipMode === "direct" && !powers.has(e.equipSourceUuid.split(".").pop()) ? [e.equipSourceName] : []),
      ...(e.equipChoiceIds ?? []).filter(id => !muts.has(id))
    ]);
    expect(bad).toEqual([]);
  });
});
