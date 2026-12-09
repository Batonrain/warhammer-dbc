// Аудит 06.12, пачка 5: запись Конструктора «Автопровал» (testMod autoFail / autoFailAsk).
// Скапули Супериор Poor/Comm.Q — автопровал Scrutiny сам; Громыхающий Гигант (core стр. 146) —
// «все тесты Stealth для бесшумного передвижения»: только галочкой, тихий Stealth на месте не трогаем.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";
import { rollModsFromRules, autoFailFromRules } from "../../module/rules/resolve-test.mjs";
import { autoFailChecked } from "../../module/rules/roll-mods.mjs";
import { resolveKindOutcome } from "../../module/rules/kind-outcome.mjs";
import { packDocByFileHint } from "../support/pack-doc.mjs";

const SCAPULI = "packs-src/implants/Адептус_Механикус/Кибернетика_Скитарии/Scapuli_Superior___Скапули_Супериор_0bIW68NtcxjNjrzk.json";
const GIANT = "packs-src/traits/Элитные_архетипы/Секутор/Lumbering_Giant___Громыхающий_Гигант_N4cmYUjXmhCbC3Mm.json";
const withQuality = (doc, quality) => ({ ...doc, id: doc._id, system: { ...doc.system, quality } });
const ctx = skill => ({ kind: "skill", char: "per", skill });

describe("Автопровал из Конструктора", () => {
  it("Скапули Poor/Comm.Q — автопровал Scrutiny сам; Good.Q — нет", () => {
    const doc = packDocByFileHint(SCAPULI);
    for (const q of ["poor", "common"]) {
      const fails = autoFailFromRules(rulesFromItemMechanics([withQuality(doc, q)]), ctx("scrutiny"));
      expect(fails.map(f => f.label)).toEqual(["Скапули Супериор (Poor/Comm.Q): автопровал Scrutiny"]);
    }
    expect(autoFailFromRules(rulesFromItemMechanics([withQuality(doc, "good")]), ctx("scrutiny"))).toEqual([]);
    expect(autoFailFromRules(rulesFromItemMechanics([withQuality(doc, "poor")]), ctx("awareness"))).toEqual([]);
  });

  it("Громыхающий Гигант — не сам, а галочка «автопровал» в окне Stealth", () => {
    const rules = rulesFromItemMechanics([withQuality(packDocByFileHint(GIANT), "common")]);
    expect(autoFailFromRules(rules, ctx("stealth"))).toEqual([]);
    const mods = rollModsFromRules(rules, ctx("stealth"));
    const mod = mods.find(m => m.autoFail);
    expect(mod?.label).toMatch(/бесшумного/);
    expect(autoFailChecked(mods, [])).toEqual([]);
    expect(autoFailChecked(mods, [mod.ruleId])).toHaveLength(1);
  });

  it("отмеченная галочка проваливает тест с карточкой «Автопровал»", async () => {
    const a = { system: { race: "human", characteristics: {}, conditions: {} }, items: [], getFlag: () => undefined, setFlag: async () => {} };
    const autoFail = [{ ruleId: "r", label: "Громыхающий Гигант", degrees: 1 }];
    const o = await resolveKindOutcome(a, { baseEff: 60, rv: 20, autoFail, ctx: { actor: a, ...ctx("stealth") } });
    expect(o.success).toBe(false);
    expect(o.critLine).toContain("Автопровал: Громыхающий Гигант");
    const free = await resolveKindOutcome(a, { baseEff: 60, rv: 20, ctx: { actor: a, ...ctx("stealth") } });
    expect(free.success).toBe(true);
  });
});
