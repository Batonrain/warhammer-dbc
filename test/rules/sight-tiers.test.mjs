import { describe, it, expect } from "vitest";
import {
  infoScoreParts, infoTier, infoTierFromScore, warpTier, warpTierFromPR, haloSpec,
  techUseStep, mechanicumLoreStep
} from "../../module/rules/sight-tiers.mjs";

const actor = ({ type = "character", connected = false, tu = "untrained", tuGranted, fl, items = [], pr = 0 } = {}) => ({
  type,
  items,
  system: {
    noosphereConnected: connected,
    skills: { techUse: { rank: tu, ...(tuGranted ? { grantedRank: tuGranted } : {}) } },
    groupSkills: { forbiddenLore: fl ? [{ specialty: "Mechanicum", rank: fl }, { specialty: "Heresy", rank: "expert" }] : [] },
    psyker: { rating: pr }
  }
});
const powerArmour = { type: "armor", name: "Power Armour", system: { equipped: true, armorType: "power" } };
const bionic = { type: "cybernetic", name: "Bionic Arm", system: {} };

describe("Инфозрение: очки и ступени", () => {
  it("граница ступеней 0 / 1–2 / 3–5 / 6–8 / 9+", () => {
    expect([0, 1, 2, 3, 5, 6, 8, 9, 14].map(infoTierFromScore)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it("ступени навыков: изучен/+10/+20/+30 = 1/2/3/4, выданный ранг тоже считается", () => {
    expect(techUseStep(actor({ tu: "knows" }))).toBe(1);
    expect(techUseStep(actor({ tu: "expert" }))).toBe(4);
    expect(techUseStep(actor({ tu: "trained", tuGranted: "veteran" }))).toBe(3);
    expect(mechanicumLoreStep(actor({ fl: "trained" }))).toBe(2);   // Heresy +30 не в счёт
  });

  it("обычный человек без металла и подключения — нет ореола", () => {
    expect(infoTier(actor({ tu: "expert" }))).toBe(0);
  });

  it("машина / силовая броня / бионика без подключения — только I", () => {
    expect(infoTier(actor({ type: "vehicle" }))).toBe(1);
    expect(infoTier(actor({ items: [powerArmour, bionic] }))).toBe(1);
    // Навыки без подключения не светятся: в Ноосфере виден только металл.
    expect(infoScoreParts(actor({ tu: "expert", fl: "expert", items: [bionic] })).total).toBe(1);
  });

  it("Магос: подключён, Tech-Use +30, Lore +30, бионика — IV", () => {
    const p = infoScoreParts(actor({ connected: true, tu: "expert", fl: "expert", items: [bionic] }));
    expect(p.total).toBe(11);
    expect(infoTierFromScore(p.total)).toBe(4);
  });

  it("техножрец-новичок: подключён, Tech-Use изучен, бионика — II", () => {
    expect(infoTier(actor({ connected: true, tu: "knows", items: [bionic] }))).toBe(2);
  });

  it("подключённый персонаж никогда не тусклее машины", () => {
    expect(infoTier(actor({ connected: true }))).toBeGreaterThanOrEqual(infoTier(actor({ type: "vehicle" })));
  });
});

describe("Варп-зрение: ступени", () => {
  it("ПР 1–2 I, 3–4 II, 5–6 III, 7+ IV", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 10].map(warpTierFromPR)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it("демон не ниже III, Демон-Принц IV, Белый Шум — рябь", () => {
    expect(warpTier(actor({ type: "daemon" }))).toBe(3);
    expect(warpTier(actor({ type: "daemon", pr: 8 }))).toBe(4);
    expect(warpTier(actor({ type: "demonPrince" }))).toBe(4);
    expect(warpTier(actor({ pr: 5, items: [{ type: "runicWeave", name: "Белый Шум", system: {} }] }))).toBe("noise");
    expect(warpTier(actor({ pr: 3 }))).toBe(2);
  });
});

describe("вид ореола", () => {
  it("I–II одно кольцо без вращения, III два вращаются, IV три + фон", () => {
    expect(haloSpec(1)).toEqual({ rings: 1, animated: false, backGlow: false });
    expect(haloSpec(2)).toEqual({ rings: 1, animated: false, backGlow: false });
    expect(haloSpec(3)).toEqual({ rings: 2, animated: true, backGlow: false });
    expect(haloSpec(4)).toEqual({ rings: 3, animated: true, backGlow: true });
    expect(haloSpec(0).rings).toBe(0);
  });
});
