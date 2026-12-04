// test/combat/tech-miracle-fx.test.mjs — разовые эффекты Техночудес (пачка Ж).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { techMiracleHeal, isCompensationTarget } from "../../module/combat/tech-miracle-fx.mjs";

const item = name => ({ name, type: "techPower" });
describe("лечение Техночудес", () => {
  it("Санктус Обновление: Рана за нечётный Успех — 1→1, 2→1, 3→2, 5→3", () => {
    expect([1, 2, 3, 5].map(deg => techMiracleHeal(item("Sanctus Renewal / Санктус Обновление"), { deg }).amount)).toEqual([1, 1, 2, 3]);
  });
  it("Просангвина — I.b; Компенсация — Успехи, только машинам; Псалм — не больше I.b", () => {
    expect(techMiracleHeal(item("Prosanguine / Просангвина"), { deg: 3, ib: 4 })).toEqual({ who: "self", amount: 4 });
    expect(techMiracleHeal(item("Prayer of Compensation"), { deg: 3 })).toEqual({ who: "target", amount: 3, machineOnly: true });
    expect(techMiracleHeal(item("Psalm of Miraculous Healing"), { deg: 7, ib: 5 }).amount).toBe(5);
    expect(techMiracleHeal(item("EFM Speed"), { deg: 3 })).toBe(null);
  });
  it("цель Компенсации — с Machine, Mechanicum Implants или Латами Скитарии", () => {
    expect(isCompensationTarget({ items: [{ name: "Mechanicum Implants / Импланты Механикум" }] })).toBe(true);
    expect(isCompensationTarget({ items: [{ name: "Lasgun" }] })).toBe(false);
  });
});

import { vigilantEyeLine } from "../../module/combat/tech-miracle-fx.mjs";
describe("Псалом Бдительного Ока", () => {
  it("Раны, AP по локациям и щит цели", () => {
    // Форма настоящего актора: итоговый AP — system.absorption.armorOnly; system.armor — ручное поле (0).
    const t = { name: "Цель", system: { wounds: { value: 7, max: 12 }, armor: { head: 0, body: 0 },
      absorption: { armorOnly: { head: 4, body: 6 } } },
      items: [{ type: "forcefield", name: "Refractor", system: { shieldType: "dome", currentRating: 30 } },
        { type: "implant", name: "Рефрактор Механикум", system: { shield: { enabled: true, shieldType: "deflector", currentRating: 20 } } }] };
    const line = vigilantEyeLine(t);
    expect(line).toMatch(/Раны 7\/12/);
    expect(line).toMatch(/Торс 6/);
    expect(line).toMatch(/Refractor \(dome 30\)/);
    expect(line).toMatch(/Рефрактор Механикум \(deflector 20\)/);
    expect(vigilantEyeLine(null)).toMatch(/цель не выбрана/);
  });
});

import { checkTargetWrite } from "../../module/combat/gm-relay.mjs";
describe("лечение Техночудом чужой цели через ГМа (ревью пачки Ж)", () => {
  it("op techHeal: Раны 1…20, без лишних полей", () => {
    expect(checkTargetWrite({ kind: "techHeal", amount: 3 }, { initiatorOwned: true }).ok).toBe(true);
    expect(checkTargetWrite({ kind: "techHeal", amount: 0 }, { initiatorOwned: true }).ok).toBe(false);
    expect(checkTargetWrite({ kind: "techHeal", amount: 3, extra: 1 }, { initiatorOwned: true }).ok).toBe(false);
    expect(checkTargetWrite({ kind: "techHeal", amount: 3 }, { initiatorOwned: false }).ok).toBe(false);
  });
});
