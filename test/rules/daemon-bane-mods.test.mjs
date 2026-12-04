// test/rules/daemon-bane-mods.test.mjs — Эфирный Накопитель и Пентаграмматические Печати
// (справка «Моды оружия» И-7/И-8, core стр. 225).
import { describe, it, expect } from "vitest";
import { aethericDamageFormula, aethericDischargeUpdate, aethericBaneActive, aethericRechargeLeft, aethericReady,
  isChaosAligned, sealAppliesTo, sealNamesTarget, modsBaneTarget, sealNameBonus, AETHERIC_RECHARGE_SECONDS }
  from "../../module/rules/daemon-bane-mods.mjs";
import { bypassesDaemonic, bypassesStuffOfNightmares } from "../../module/rules/daemonic-bypass.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const acc = (system = {}) => ({ id: "m1", type: "weaponMod", name: "Эфирный Накопитель",
  system: { installedOn: "w1", effects: { aethericAccumulator: true }, charges: { value: 1, max: 1, reload: 0 },
    bane: { combatId: "", untilRound: 0, untilTime: 0 }, rechargeAt: 0, ...system } });
const seals = (seal, extra = {}) => ({ id: "m2", type: "weaponMod", name: "Печати",
  system: { installedOn: "w1", activatable: true, active: true, effects: { pentagrammicSeals: true }, seal, ...extra } });
const holderWith = (...mods) => {
  const a = { items: [] };
  const w = { id: "w1", type: "weapon", system: { weaponClass: "melee", weaponProps: [] }, parent: a, getFlag: () => undefined };
  a.items.push(w, ...mods);
  return { a, w };
};
const human = { type: "character", system: { race: "human" }, items: [] };
const psyker = { type: "character", system: { race: "human", isPsyker: true }, items: [] };
const daemon = { type: "daemon", id: "d1", name: "Ка'Банда", system: { allegiance: "khorne" }, items: [] };
const tokenDaemon = { type: "daemon", id: "tok", name: "Ка'Банда", token: { baseActor: { id: "d1" } }, system: { allegiance: "khorne" }, items: [] };
const nurgleCultist = { type: "character", system: { alignment: "heretic", patronGod: "nurgle" }, items: [] };

describe("Эфирный Накопитель", () => {
  it("1d10+5 обычной цели, 2d10+5 псайкеру и демону", () => {
    expect(aethericDamageFormula(human)).toBe("1d10+5");
    expect(aethericDamageFormula(psyker)).toBe("2d10+5");
    expect(aethericDamageFormula(daemon)).toBe("2d10+5");
    // Носитель Черты Daemonic — тоже демон.
    expect(aethericDamageFormula(human, { hasDaemonic: () => true })).toBe("2d10+5");
  });

  it("разряд: заряд 0, 12 Раундов этого боя, перезарядка через час", () => {
    const upd = aethericDischargeUpdate({ combatId: "c1", round: 3, worldTime: 1000 });
    expect(upd["system.charges.value"]).toBe(0);
    expect(upd["system.bane.untilRound"]).toBe(15);
    expect(upd["system.rechargeAt"]).toBe(1000 + AETHERIC_RECHARGE_SECONDS);
    const m = acc({ bane: { combatId: "c1", untilRound: 15, untilTime: 0 } });
    // Раунды 3…14 — двенадцать; 15-й уже нет.
    expect(aethericBaneActive(m, { combatId: "c1", round: 3 })).toBe(true);
    expect(aethericBaneActive(m, { combatId: "c1", round: 14 })).toBe(true);
    expect(aethericBaneActive(m, { combatId: "c1", round: 15 })).toBe(false);
    expect(aethericBaneActive(m, { combatId: "c2", round: 4 })).toBe(false);
  });

  it("вне боя — минута мирового времени", () => {
    const upd = aethericDischargeUpdate({ worldTime: 500 });
    const m = acc({ bane: { combatId: "", untilRound: 0, untilTime: upd["system.bane.untilTime"] } });
    expect(aethericBaneActive(m, { worldTime: 560 })).toBe(true);
    expect(aethericBaneActive(m, { worldTime: 561 })).toBe(false);
  });

  it("перезарядка раньше часа — нельзя; заряженный готов, пустой — нет", () => {
    const m = acc({ charges: { value: 0, max: 1, reload: 0 }, rechargeAt: 4600 });
    expect(aethericRechargeLeft(m, 1000)).toBe(3600);
    expect(aethericRechargeLeft(m, 4600)).toBe(0);
    expect(aethericReady(m)).toBe(false);
    expect(aethericReady(acc())).toBe(true);
  });

  it("Хаосит — Покровитель или еретик; прочим Порча", () => {
    expect(isChaosAligned(nurgleCultist)).toBe(true);
    expect(isChaosAligned(human)).toBe(false);
  });

  it("действующий разряд — оружие обходит Daemonic и Stuff of Nightmares", () => {
    const { w } = holderWith(acc({ bane: { combatId: "c1", untilRound: 10, untilTime: 0 } }));
    const now = { combatId: "c1", round: 5 };
    expect(bypassesDaemonic({ weapon: w, target: daemon, now })).toBe(true);
    expect(bypassesStuffOfNightmares({ weapon: w, target: daemon, now })).toBe(true);
    // Мутация: разряд истёк — обхода нет.
    expect(bypassesDaemonic({ weapon: w, target: daemon, now: { combatId: "c1", round: 10 } })).toBe(false);
  });
});

describe("Пентаграмматические Печати", () => {
  it("Бог: последователи этого Бога, не другого", () => {
    const m = seals({ god: "nurgle", name: "", actorId: "" });
    expect(sealAppliesTo(m, nurgleCultist)).toBe(true);
    expect(sealAppliesTo(m, daemon)).toBe(false);
    expect(sealNameBonus([m], nurgleCultist)).toBe(false);
  });

  it("Истинное Имя: демон по id актора (и токен от него) или по имени", () => {
    const byId = seals({ god: "", name: "Ка'Банда", actorId: "d1" });
    expect(sealNamesTarget(byId, daemon)).toBe(true);
    expect(sealNamesTarget(byId, tokenDaemon)).toBe(true);
    const byName = seals({ god: "", name: "ка'банда", actorId: "" });
    expect(sealNamesTarget(byName, daemon)).toBe(true);
    expect(sealNameBonus([byName], human)).toBe(false);
  });

  it("выключенные печати (не вписаны) не действуют", () => {
    const off = seals({ god: "nurgle", name: "", actorId: "" }, { active: false });
    expect(sealAppliesTo(off, nurgleCultist)).toBe(false);
    expect(modsBaneTarget([off], nurgleCultist)).toBe(false);
  });

  it("обход Daemonic через оружие — только по своей цели", () => {
    const { w } = holderWith(seals({ god: "khorne", name: "", actorId: "" }));
    expect(bypassesDaemonic({ weapon: w, target: daemon, now: {} })).toBe(true);
    expect(bypassesDaemonic({ weapon: w, target: nurgleCultist, now: {} })).toBe(false);
  });
});

describe("пак: моды несут свои поля", () => {
  const byEn = en => allPackDocuments("weapon-mods").find(({ doc }) => doc.name.split("/")[0].trim() === en)?.doc;
  it("Накопитель — заряд 1, Печати — включаемые", () => {
    const a = byEn("Aetheric Accumulator");
    expect(a.system.effects.aethericAccumulator).toBe(true);
    expect(a.system.charges).toMatchObject({ value: 1, max: 1 });
    const s = byEn("Pentagrammic Seals");
    expect(s.system.effects.pentagrammicSeals).toBe(true);
    expect(s.system.activatable).toBe(true);
  });
});
