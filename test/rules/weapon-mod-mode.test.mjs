// test/rules/weapon-mod-mode.test.mjs — режимы модов оружия (справка «Моды оружия» И-6, core стр. 171, 207).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { addDamageDice, modeDamage, modePen, modRange, modHalvesDamage, modModeApplies, rofLockReason, modToggleGate,
  chargesAfterHit, affordableBalanceTiers, modBalance, modReloadApCost, aetherConduitDice, sustainedPowersOn, depulsorParryPenalty }
  from "../../module/rules/weapon-mod-mode.mjs";
import { getModEffects } from "../../module/combat/weapon-mods.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const actorWith = (...mods) => ({ id: "a", items: Object.assign([...mods], { filter: f => mods.filter(f), get: id => mods.find(m => m.id === id) }),
  getFlag: () => undefined });
const mod = (system, name = "Мод") => ({ id: name, type: "weaponMod", name, system: { installedOn: "w1", requiresWorn: [], ...system } });
const lasgun = { id: "w1", system: { damage: "1d10+3", damageType: "energy", damageSubtype: "laser", penetration: 2, range: 60, rof_full: 0, weaponProps: [] } };

describe("урон, Пробитие, дальность режима", () => {
  it("+1d10: к d10 формулы — число кубиков, к иной — отдельно", () => {
    expect(addDamageDice("1d10+3", 1)).toBe("2d10+3");
    expect(addDamageDice("1d5", 1)).toBe("1d5+1d10");
    expect(addDamageDice("2d10", 0)).toBe("2d10");
  });
  it("Термальный: 1 Dmg, Pen 0; Распыление: −1 кубик, ½Pen ▼; Вспышка по Рою ещё +1d10", () => {
    expect(modeDamage("2d10+4", { damageSet: "1" })).toBe("1");
    expect(modeDamage("2d10+4", { damageDiceMod: -1 })).toBe("1d10+4");
    expect(modeDamage("1d10+3", { damageDiceMod: 1, swarmBonusDice: 1 }, { swarm: true })).toBe("3d10+3");
    expect(modeDamage("1d10+3", { damageDiceMod: 1, swarmBonusDice: 1 }, { swarm: false })).toBe("2d10+3");
    expect(modePen(12, { penMult: 0.5 })).toBe(6);
    expect(modePen(13, { penMult: 0.5 })).toBe(6);
    expect(modePen(5, { penMult: 0 })).toBe(0);
    expect(modePen(5, { penMult: 1 })).toBe(5);
  });
  it("дальность: «Rng 10 м» задаёт, Бласт −50%", () => {
    expect(modRange(20, { rangeSet: 10, rangeMult: 2 })).toBe(10);
    expect(modRange(60, { rangeMult: 0.5, rangeMod: 0 })).toBe(30);
    expect(modRange(60, {})).toBe(60);
  });
  it("Инфракрасное: вдвое только на Дальней/Экстремальной", () => {
    const fx = { halfDamageBands: ["long", "extreme"] };
    expect(modHalvesDamage(fx, "long")).toBe(true);
    expect(modHalvesDamage(fx, "extreme")).toBe(true);
    expect(modHalvesDamage(fx, "combat")).toBe(false);
    expect(modHalvesDamage(fx, "")).toBe(false);
  });
});

describe("условия режима", () => {
  it("одиночные / Закрепление / Ход без движения; не переданное — не проверяется", () => {
    expect(modModeApplies({ rofOnly: "single" }, { rofMode: "semi" })).toBe(false);
    expect(modModeApplies({ rofOnly: "single" }, { rofMode: "single" })).toBe(true);
    expect(modModeApplies({ rofOnly: "single" }, {})).toBe(true);
    expect(modModeApplies({ requiresBraced: true }, { braced: false })).toBe(false);
    expect(modModeApplies({ requiresBraced: true }, { braced: true })).toBe(true);
    expect(modModeApplies({ requiresStill: true }, { moved: true })).toBe(false);
    expect(modModeApplies({ requiresStill: true }, { moved: false })).toBe(true);
  });
  it("Вторичные Триггеры: очередь запрещена, одиночный — можно", () => {
    const m = mod({ effects: { rofOnly: "single", rofLock: true } }, "Вторичные Триггеры");
    expect(rofLockReason([m], "full")).toMatch(/одиночными/);
    expect(rofLockReason([m], "single")).toBe("");
    expect(rofLockReason([mod({ effects: { rofOnly: "single" } })], "full")).toBe("");
  });
  it("переключение: Угловой Ствол — полудействие в обе стороны; пустой бак — смена за Rld", () => {
    expect(modToggleGate({ system: { toggleApCost: 1 } }, true)).toEqual({ cost: 1, refill: false });
    expect(modToggleGate({ system: { toggleApCost: 1 } }, false)).toEqual({ cost: 1, refill: false });
    expect(modToggleGate({ system: { charges: { value: 0, max: 1, reload: 2 } } }, true)).toEqual({ cost: 4, refill: true });
    expect(modToggleGate({ system: { charges: { value: 1, max: 1, reload: 2 } } }, true)).toEqual({ cost: 0, refill: false });
    expect(modToggleGate({ system: {} }, true, 2)).toEqual({ cost: 2, refill: false });
  });
});

describe("getModEffects: включаемый мод и Морозное Поле", () => {
  it("выключенный режим молчит, включённый действует", () => {
    const blast = { activatable: true, effects: { rangeMult: 0.5, damageDiceMod: 1, damageMod: 1, penMod: 2, wearPerAttack: 1 } };
    const off = getModEffects(actorWith(mod({ ...blast, active: false }, "Бласт")), lasgun);
    expect(off).toMatchObject({ rangeMult: 1, damageDiceMod: 0, damageMod: 0, wearLock: false });
    const on = getModEffects(actorWith(mod({ ...blast, active: true }, "Бласт")), lasgun);
    expect(on).toMatchObject({ rangeMult: 0.5, damageDiceMod: 1, damageMod: 1, penMod: 2, wearLock: true });
    expect(on.modeAfterAttack).toEqual([{ id: "Бласт", name: "Бласт", wear: 1, charge: 0 }]);
  });
  it("износ режима снижает Надёжность и при выключенном режиме", () => {
    const fx = getModEffects(actorWith(mod({ activatable: true, active: false, wear: 2, effects: {} }, "Бласт")), lasgun);
    expect(fx.reliabilityMod).toBe(-2);
  });
  it("Скорострельный: RoF 6 только при Закреплении; Коллиматоры — одиночным и без движения", () => {
    const burst = mod({ activatable: true, active: true, effects: { rofFullSet: 6, requiresBraced: true } });
    expect(getModEffects(actorWith(burst), lasgun, { shot: { braced: true } }).rofFullSet).toBe(6);
    expect(getModEffects(actorWith(burst), lasgun, { shot: { braced: false } }).rofFullSet).toBe(0);
    const coll = mod({ activatable: true, active: true, effects: { addProps: [{ key: "twinLinked" }], rofOnly: "single", requiresStill: true } });
    expect(getModEffects(actorWith(coll), lasgun, { shot: { rofMode: "single", moved: false } }).addProps).toHaveLength(1);
    expect(getModEffects(actorWith(coll), lasgun, { shot: { rofMode: "single", moved: true } }).addProps).toHaveLength(0);
    expect(getModEffects(actorWith(coll), lasgun, { shot: { rofMode: "semi", moved: false } }).addProps).toHaveLength(0);
  });
  it("Морозное Поле: включённым — R и Corrosive (3); выключенным — +2/+2/Reinforced", () => {
    const frost = mod({ effects: { powerFieldStabilizer: true, addProps: [{ key: "corrosive", rating: 3 }] },
      offEffects: { damageMod: 2, penMod: 2, addProps: [{ key: "reinforced" }] } }, "Морозное Поле");
    const sword = { id: "w1", system: { damageType: "energy", weaponProps: [{ key: "powerField" }] } };
    const on = getModEffects(actorWith(frost), sword);
    expect(on).toMatchObject({ powerFieldStabilizer: true, damageMod: 0, penMod: 0 });
    expect(on.addProps.map(p => p.key)).toEqual(["corrosive"]);
    const off = getModEffects(actorWith(frost), sword, { weaponOff: true });
    expect(off).toMatchObject({ powerFieldStabilizer: false, damageMod: 2, penMod: 2 });
    expect(off.addProps.map(p => p.key)).toEqual(["reinforced"]);
  });
});

describe("пак: режимы модов И-6", () => {
  const byName = n => allPackDocuments("weapon-mods").find(d => d.doc.name.startsWith(n))?.doc;
  it("12 модов несут свои числа", () => {
    for (const n of ["Blast Module", "Dispersion Module", "Ignition Module", "Flash Module", "Thermal Module", "Infrared",
      "Secondary Triggers", "Angled Barrel", "Exhaust Brake", "Rapid-Fire Module", "Collimators"])
      expect(byName(n)?.system?.activatable, n).toBe(true);
    expect(byName("Frost Field").system.activatable ?? false).toBe(false);
    expect(byName("Frost Field").system.offEffects).toMatchObject({ damageMod: 2, penMod: 2 });
    expect(byName("Blast Module").system.effects).toMatchObject({ rangeMult: 0.5, damageDiceMod: 1, damageMod: 1, penMod: 2, wearPerAttack: 1, twinLinkedNoHit: true });
    expect(byName("Dispersion Module").system.effects).toMatchObject({ rangeSet: 10, damageDiceMod: -1, penMult: 0.5 });
    expect(byName("Flash Module").system.charges).toMatchObject({ value: 1, max: 1, reload: 2 });
    expect(byName("Thermal Module").system.effects).toMatchObject({ damageSet: "1", penMult: 0, noAmmoUse: true });
    expect(byName("Rapid-Fire Module").system.effects).toMatchObject({ rofFullSet: 6, requiresBraced: true });
  });
});

describe("заряды модов (И-7, core стр. 207)", () => {
  const prom = (value) => mod({ charges: { value, max: 12, reload: 0.5 }, effects: { damageMod: -5, chargePerHit: 1 },
    chargedEffects: { damageMod: 0, damageDiceMod: 1, addProps: [{ key: "flame" }] } }, "Прометеево Поле");
  it("Прометеево Поле: с зарядами −5, +1 кубик и Flame; без зарядов — только −5", () => {
    const sword = { id: "w1", system: { damage: "1d10+5", weaponProps: [] } };
    const full = getModEffects(actorWith(prom(12)), sword);
    expect(full).toMatchObject({ damageMod: -5, damageDiceMod: 1 });
    expect(full.addProps.map(p => p.key)).toEqual(["flame"]);
    const empty = getModEffects(actorWith(prom(0)), sword);
    expect(empty).toMatchObject({ damageMod: -5, damageDiceMod: 0 });
    expect(empty.addProps).toHaveLength(0);
  });
  it("попадание тратит заряд; пустой — не трогается", () => {
    expect(chargesAfterHit([prom(12), prom(0)])).toEqual([{ id: "Прометеево Поле", value: 11 }]);
    expect(chargesAfterHit([mod({ charges: { value: 5, max: 5 }, effects: {} })])).toEqual([]);
  });
  it("Подавитель Инерции: уровни по зарядам, Баланс «до»", () => {
    const inertia = v => mod({ charges: { value: v, max: 5, reload: 2 }, effects: { balanceTiers: [{ charges: 1, balance: 0 }, { charges: 3, balance: 1 }] } });
    expect(affordableBalanceTiers(inertia(5))).toEqual([{ charges: 1, balance: 0 }, { charges: 3, balance: 1 }]);
    expect(affordableBalanceTiers(inertia(2))).toEqual([{ charges: 1, balance: 0 }]);
    expect(affordableBalanceTiers(inertia(0))).toEqual([]);
    expect(modBalance(-2, { balanceFloor: 0 })).toBe(0);
    expect(modBalance(2, { balanceFloor: 1 })).toBe(2);
    expect(modBalance(-1, { balanceFloor: null })).toBe(-1);
    const on = mod({ activatable: true, active: true, chosenBalance: 1, charges: { value: 2, max: 5 },
      effects: { balanceTiers: [{ charges: 1, balance: 0 }] } });
    expect(getModEffects(actorWith(on), lasgun).balanceFloor).toBe(1);
    expect(getModEffects(actorWith({ ...on, system: { ...on.system, active: false } }), lasgun).balanceFloor).toBeNull();
    // включение пустой батареей не «меняет бак» сама — платят зарядами
    expect(modToggleGate(inertia(0), true).refill).toBe(false);
  });
  it("перезарядка мода: Rld ½ — 1 ОД, Rld 2 — 4 ОД", () => {
    expect(modReloadApCost({ system: { charges: { reload: 0.5 } } })).toBe(1);
    expect(modReloadApCost({ system: { charges: { reload: 2 } } })).toBe(4);
  });
  it("пак: Прометеево Поле, Ядовитый Желоб, Подавитель Инерции", () => {
    const byName = n => allPackDocuments("weapon-mods").find(d => d.doc.name.startsWith(n))?.doc;
    expect(byName("Promethean Field").system).toMatchObject({ charges: { value: 12, max: 12, reload: 0.5 }, chargedEffects: { damageDiceMod: 1 } });
    expect(byName("Promethean Field").system.effects).toMatchObject({ damageMod: -5, chargePerHit: 1 });
    expect(byName("Venom Channel").system.effects.addProps).toEqual([]);
    expect(byName("Venom Channel").system.chargedEffects.addProps[0].key).toBe("toxic");
    expect(byName("Inertial Suppressor").system).toMatchObject({ activatable: true, charges: { max: 5, reload: 2 } });
    expect(byName("Inertial Suppressor").system.effects.untilNextTurn).toBe(true);
  });
});

describe("условия по цели (И-8, core стр. 171, 207)", () => {
  it("Эфиропроводящее Поле: 3+ поддерживаемых — +1 кубик, 7+ — +2", () => {
    expect(aetherConduitDice(2)).toBe(0);
    expect(aetherConduitDice(3)).toBe(1);
    expect(aetherConduitDice(7)).toBe(2);
    const pw = (s, tgt = "") => ({ type: "psychicPower", system: { isSustained: s, sustainedTargetUuid: tgt } });
    // своя на себе — считается; своя на союзнике — нет (ревью 01.12); чужая на цели — считается
    const target = { uuid: "Actor.t", items: [pw(true), pw(true, "Actor.ally"), pw(false), { type: "talent", system: {} }] };
    const ally = { uuid: "Actor.ally", items: [] };
    const caster = { uuid: "Actor.c", items: [pw(true, "Actor.t"), pw(true, "Actor.t"), pw(true)] };
    expect(sustainedPowersOn(target, [target, ally, caster])).toBe(3);
    expect(sustainedPowersOn(ally, [target, ally, caster])).toBe(1);
    expect(sustainedPowersOn(null, [caster])).toBe(0);
  });
  it("Депульсор Поле: −10 обычному оружию, −20 силовому, безоружному — 0", () => {
    expect(depulsorParryPenalty({ powerField: false })).toBe(-10);
    expect(depulsorParryPenalty({ powerField: true })).toBe(-20);
    expect(depulsorParryPenalty(null)).toBe(0);
  });
  it("пак: числа модов И-8", () => {
    const fx = n => allPackDocuments("weapon-mods").find(d => d.doc.name.startsWith(n))?.doc.system.effects;
    expect(fx("Aether-Conductive Field").aetherConduit).toBe(true);
    expect(fx("Depulsor Field").depulsorField).toBe(true);
    expect(fx("Voltaic Charger")).toMatchObject({ vsMachineDice: 1 });
    expect(fx("Vector Recoil").closeEvadeCost).toBe(2);
    expect(fx("Removed Anti-Flash Shield")).toMatchObject({ evasionMod: -20, selfBlinding: 2 });
    expect(fx("Calibrated Emitters").extremeFlame).toBe(true);
  });
});

describe("Трещотка, Лаз-Трекер, Окулюс (остаток И-7/И-8, core стр. 171, 223)", async () => {
  const { rattleModOn, rattleTriggers, lasTrackerDefenceReroll, calledShotRelief, RATTLE_HIT } = await import("../../module/rules/weapon-mod-mode.mjs");
  it("Трещотка: заряженная — срабатывает от Парирования оружием, не щитом", () => {
    const r = mod({ effects: { rattle: true }, charges: { value: 2, max: 5 } }, "Трещотка");
    const owner = actorWith(r);
    expect(rattleModOn(owner, "w1")).toBe(r);
    expect(rattleModOn(actorWith(mod({ effects: { rattle: true }, charges: { value: 0, max: 5 } }, "Т")), "w1")).toBe(null);
    expect(rattleTriggers({ parried: true, isMelee: true, hasParryWeapon: true })).toBe(true);
    expect(rattleTriggers({ parried: true, isMelee: true, hasParryWeapon: true, parryIsShield: true })).toBe(false);
    expect(rattleTriggers({ parried: false, isMelee: true, hasParryWeapon: true })).toBe(false);
    expect(RATTLE_HIT).toMatchObject({ damage: "3d10dl1", damageType: "rending", penetration: 2 });
  });
  it("Лаз-Трекер: только с Прицеливанием; Размер 2+ — Помеха", () => {
    expect(lasTrackerDefenceReroll({ lasTracker: true, aimed: true, targetSize: 0 })).toBe("rerollSuccess");
    expect(lasTrackerDefenceReroll({ lasTracker: true, aimed: true, targetSize: 2 })).toBe("keepWorst");
    expect(lasTrackerDefenceReroll({ lasTracker: true, aimed: false, targetSize: 2 })).toBe("");
    expect(lasTrackerDefenceReroll({ lasTracker: false, aimed: true })).toBe("");
  });
  it("Окулюс: −10 к штрафу, −20 по цели в укрытии, не в плюс", () => {
    expect(calledShotRelief({ reduce: 10, reduceCover: 20, aimPenalty: -20 })).toBe(10);
    expect(calledShotRelief({ reduce: 10, reduceCover: 20, aimPenalty: -20, inCover: true })).toBe(20);
    expect(calledShotRelief({ reduce: 10, reduceCover: 20, aimPenalty: -15, inCover: true })).toBe(15);
    expect(calledShotRelief({ reduce: 10, aimPenalty: 0 })).toBe(0);
  });
  it("getModEffects собирает Лаз-Трекер и Окулюс", () => {
    const a = actorWith(mod({ effects: { lasTracker: true, calledShotReduce: 10, calledShotReduceCover: 20 } }));
    const fx = getModEffects(a, lasgun);
    expect(fx.lasTracker).toBe(true);
    expect(fx.calledShotReduceCover).toBe(20);
  });
});
