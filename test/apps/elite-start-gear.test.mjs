// test/apps/elite-start-gear.test.mjs — снаряжение «только при старте с Архетипом» (core-13 п.3, вопрос 34).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { hasStartOnlyGear } from "../../module/apps/elite-buy.mjs";
import { planEliteGear } from "../../module/apps/gear-grant.mjs";

const dir = "packs-src/elite-archetypes/Космодесантник/";
const load = p => JSON.parse(fs.readFileSync(dir + fs.readdirSync(dir).find(f => f.startsWith(p)), "utf8"));

describe("только при старте", () => {
  it("Чемпион-Терминатор и Моритат помечены", () => {
    expect(hasStartOnlyGear(load("Terminator_Champion"))).toBe(true);
    expect(hasStartOnlyGear(load("Moritat"))).toBe(true);
    expect(load("Terminator_Champion").flags["warhammer-dbc"].mechanics.flatMap(g => g.entries)
      .find(e => e.id === "termgear1").startOnly).toBe(true);
  });
  it("старт отклонён — части текста «только при старте» не планируются", () => {
    const find = () => ({ pack: {}, id: "x" });
    const text = "Moritat Power Pack (только при старте с Архетипом), Bolt Pistol";
    const all = planEliteGear(text, { find });
    const cut = planEliteGear(text, { find, startDeclined: true });
    expect(all.grant.length).toBe(2);
    expect(cut.grant.map(g => g.spec.name)).toEqual(["Bolt Pistol"]);
  });
});
