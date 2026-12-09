// test/rules/disease-symptoms.test.mjs — Мемовирус, Вирус Облитератора, Ходячая
// Оспа (Основная книга стр. 471–472, 29.11.2026).
import { describe, it, expect } from "vitest";
import { weeksSinceInfection, obliteratorStage, memovirusSocialPenalty, techUseAtLeast, diseaseSymptomRules }
  from "../../module/rules/disease-symptoms.mjs";
import { packDocById } from "../support/pack-doc.mjs";

const W = 7 * 86400;
const WARP = "packs-src/diseases/Варп_болезни";

describe("Мемовирус", () => {
  const memo = packDocById(WARP, "Al39b0YgVSG3BX94");
  it("пак: автоуспех «вспомнить», W−20 перед новым знанием, −5/неделю до −20", () => {
    expect(memo.system).toMatchObject({ recallAuto: true, curiosityMod: -20, socialPerWeek: 5, socialMax: 20 });
  });
  it("штраф к социальным растёт по неделям и замирает на −20", () => {
    const s = { ...memo.system, infectedAt: 1 };
    expect([0, 1, 3, 4, 10].map(w => memovirusSocialPenalty(s, 1 + w * W))).toEqual([-0, -5, -15, -20, -20]);
  });
  it("правила: галочки автоуспеха, W−20 и заранее отмеченный социальный штраф", () => {
    const item = { id: "m", name: "Мемовирус", system: { ...memo.system, infectedAt: 1 } };
    const rules = diseaseSymptomRules(item, 1 + 2 * W);
    const fx = rules.flatMap(r => r.effects);
    expect(fx.find(e => e.kind === "autoSuccess")).toMatchObject({ target: "all" });
    // askOnly: только галочкой в окне — ритуал и тесты без окна −20 не получают (ревью).
    expect(fx.find(e => e.target === "basedon:wp")).toMatchObject({ kind: "rollBonus", value: -20, askOnly: true });
    expect(fx.find(e => e.target === "social")).toMatchObject({ value: -10, preChecked: true });
    expect(fx.some(e => e.auto)).toBe(false);
  });
});

describe("Вирус Облитератора", () => {
  const ob = packDocById(WARP, "eRRdHU3JTwiI1jDu");
  it("пак: вирус, лечение Medicae−60 только первые 14 суток", () => {
    expect(ob.system).toMatchObject({ obliteratorVirus: true, cureMode: "bank", cureMod: -60, cureWindowDays: 14 });
  });
  it("стадия — полные недели с заражения (инкубация — 0), не выше 6", () => {
    const s = { obliteratorVirus: true, infectedAt: 1 };
    expect([0, 1, 2, 6, 9].map(w => obliteratorStage(s, 1 + w * W))).toEqual([0, 1, 2, 6, 6]);
    expect(obliteratorStage({ infectedAt: 1 }, 1 + 3 * W)).toBe(0);
    expect(weeksSinceInfection({ infectedAt: 0 }, 5 * W)).toBe(0);
  });
  it("стадия 1+: BS +10 и удержать оружие +20; со 2-й и приросшим оружием — не обезоружить", () => {
    const item = { id: "o", name: "Вирус", system: { obliteratorVirus: true, infectedAt: 1 } };
    expect(diseaseSymptomRules(item, 1)).toEqual([]);
    const fx1 = diseaseSymptomRules(item, 1 + W, { anyFused: true })[0].effects;
    expect(fx1.map(e => e.target)).toEqual(["basedon:bs", "disarmresist"]);
    const fx2 = diseaseSymptomRules(item, 1 + 2 * W, { anyFused: true })[0].effects;
    expect(fx2.at(-1)).toEqual({ kind: "grantFlag", target: "combat.cannotBeDisarmed" });
  });
  it("Tech-Use+0 — «Знает», +10 — «Тренированное»", () => {
    const a = rank => ({ system: { skills: { techUse: { rank } } } });
    expect(techUseAtLeast(a("knows"), "knows")).toBe(true);
    expect(techUseAtLeast(a("knows"), "trained")).toBe(false);
    expect(techUseAtLeast(a("veteran"), "trained")).toBe(true);
    expect(techUseAtLeast({ system: {} }, "knows")).toBe(false);
  });
});

describe("Ходячая Оспа", () => {
  it("пак: тест W+0 сразу после заражения; успех — 1 Рана в начале Хода; провал — Оглушён 3, Черта Оспоходца", () => {
    expect(packDocById(WARP, "jcp0sZgxO8OIyCdE").system.onInfect)
      .toEqual({ char: "wp", mod: 0, successTurnWounds: 1, failStunRounds: 3, failTraitId: "PoxwalkerTrait01" });
  });
  it("Черта Оспоходца: Unnatural S 2, T 4, Regeneration 1, SoN, +10 Ран, A −10, без Бега", () => {
    const t = packDocById("packs-src/traits", "PoxwalkerTrait01");
    const es = t.flags["warhammer-dbc"].mechanics[0].entries;
    expect(es.filter(e => e.kind === "trait").map(e => [e.sourceUuid.split(".").at(-1), e.rating]))
      .toEqual([["rSU3EzCeVbGZU8mv", "2"], ["jY9DymS8AVjRrTsp", "4"], ["6cf11ucGdzYt6ndt", "1"], ["njhMytZB06EWtsQA", ""]]);
    expect(es.find(e => e.kind === "wounds").woundsValue).toBe("10");
    expect(es.find(e => e.kind === "characteristic")).toMatchObject({ charKey: "ag", value: -10 });
    expect(es.find(e => e.kind === "capability").capabilityKey).toBe("movement.noRun");
  });
});
