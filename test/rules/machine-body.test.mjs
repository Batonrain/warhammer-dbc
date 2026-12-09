// test/rules/machine-body.test.mjs
//
// Черта Machine (X), core стр. 108: «не нуждается в воздухе…, иммунен к эффектам
// вакуума, удушья, экстремальной температуры, болезней и ядов (а также
// стимуляторов и лекарств)». Яды — 1f39181bc; здесь остальное, на настоящей
// Черте из пака и её копиях в Бестиарии.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { packDocById, packDocByFileHint } from "../support/pack-doc.mjs";
import { hasRuleFlag } from "../../module/rules/flags.mjs";
import { bodyDrugImmunity } from "../../module/rules/body-drug-immunity.mjs";
import { diseaseCreateBlocked } from "../../module/rules/new-men.mjs";

const asItem = d => ({ ...d, id: d._id, type: d.type, getFlag: (ns, k) => d.flags?.[ns]?.[k] });
const actorWith = items => ({ type: "npc", items, system: { conditions: {} }, getFlag: () => undefined });
const CAPS = ["immunity.disease", "env.vacuumImmune", "env.noBreath", "env.temperatureImmune", "immunity.stimulantsMedicine"];

describe("Machine (X): иммунитеты тела", () => {
  const machine = asItem(packDocById("packs-src/traits", "a9uOuJE4oCOisx8d"));

  it("вакуум, удушье, температура, болезни, стимуляторы и лекарства", () => {
    const a = actorWith([machine]);
    for (const cap of CAPS) expect(hasRuleFlag(a, cap), cap).toBe(true);
    expect(hasRuleFlag(actorWith([]), "immunity.disease")).toBe(false);
  });

  it("новая болезнь на Машину не ложится", () => {
    expect(diseaseCreateBlocked(actorWith([machine]), "disease")).toBe(true);
    expect(diseaseCreateBlocked(actorWith([]), "disease")).toBe(false);
  });

  it("Медицина и Наркотики не действуют, Эликсир и прочим — действуют", () => {
    const a = actorWith([machine]);
    expect(bodyDrugImmunity(a, { drugCategory: "medicine" })).toMatch(/Машина/);
    expect(bodyDrugImmunity(a, { drugCategory: "narcotic" })).toMatch(/Машина/);
    expect(bodyDrugImmunity(a, { drugCategory: "elixir" })).toBe("");
    expect(bodyDrugImmunity(actorWith([]), { drugCategory: "medicine" })).toBe("");
  });

  it("копии Machine в Бестиарии несут ту же группу", () => {
    for (const file of [
      "packs-src/bestiary/Друкхари/Ковен_Гемункулов/Wrack___Развалина__Варк__4ulLHlhjOWhbFUWU.json",
      "packs-src/bestiary/Скакуны/Serberys___Серберис_OqymqsIiGdxFObZP.json",
      "packs-src/bestiary/Существа_Элитных_архетипов/Tech_Thrall___Тех_Тралл_b8RACLioA7vvvdLf.json"]) {
      const actor = packDocByFileHint(file);
      const copy = actor.items.find(i => i.type === "trait" && /^Machine/.test(i.name));
      const a = actorWith([asItem(copy)]);
      for (const cap of CAPS) expect(hasRuleFlag(a, cap), `${file} ${cap}`).toBe(true);
    }
  });

  it("applyDrug спрашивает иммунитет тела", () => {
    const src = fs.readFileSync("module/sheets/tabs/drugs.mjs", "utf8");
    expect(src).toMatch(/bodyDrugImmunity\(actor, sys\)/);
  });
});
