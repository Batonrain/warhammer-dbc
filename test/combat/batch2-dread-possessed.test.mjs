// Большой список, пачка 2 (остаток): Превозмогание, Танковый Командир, Дары Одержимого.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { countEnduranceHit, enduranceReady, enduranceTurnEnd, enduranceOutcome, clearEndurance, ENDURANCE_TRACK, ENDURANCE_IMMUNE } from "../../module/combat/endurance.mjs";
import { tankCommanderFreeCommand } from "../../module/combat/ace-operator.mjs";
import { mentorChoices, mentorGroupGrant, mentorGroupRestore, manifestTraitPlan } from "../../module/rules/twin-spirit.mjs";
import { markUnregenerable, regenerableAmount, UNREGENERABLE_FLAG } from "../../module/rules/unregenerable.mjs";
import { isMassiveMawBite, mawNote } from "../../module/combat/possession-maw.mjs";
import { possessionWeaponGiftProps, possessionWeaponGiftDamage } from "../../module/rules/possession-weapon-gifts.mjs";

const NS = "warhammer-dbc";
const talent = (name, id = name) => ({ id, type: "talent", name, flags: {}, system: {} });
function doc(extra = {}) {
  const flags = { [NS]: {} };
  return {
    id: "p", uuid: "Actor.p", name: "Пилот", items: [], isOwner: true, system: {}, flags,
    getFlag: (_n, k) => flags[NS][k],
    async setFlag(_n, k, v) { flags[NS][k] = v; },
    async unsetFlag(_n, k) { delete flags[NS][k]; },
    ...extra
  };
}
const possessed = (gifts, system = {}) => doc({
  items: gifts.map(g => talent(g)),
  system: { possessed: true, possession: { manifested: true, demon: "katart" }, corruptionBonus: 5, ...system }
});
beforeEach(() => { resetCaptured(); globalThis.game.combat = { id: "c", round: 1, started: true }; });
afterEach(() => { globalThis.game.combat = undefined; });

describe("Превозмогание", () => {
  it("третье попадание открывает кнопку; конец Хода обнуляет и запоминает Здравомыслие", async () => {
    const a = doc({ items: [talent("Endurance / Превозмогание")], system: { sanity: { value: 40, max: 60 } } });
    await countEnduranceHit(a);
    a.system.sanity.value = 30;
    await countEnduranceHit(a);
    expect(enduranceReady(a)).toBe(false);
    await countEnduranceHit(a);
    expect(enduranceReady(a)).toBe(true);
    expect(a.getFlag(NS, ENDURANCE_TRACK).sanityAt).toBe(40);
    await a.setFlag(NS, ENDURANCE_IMMUNE, 2);
    await enduranceTurnEnd(a);
    expect(a.getFlag(NS, ENDURANCE_TRACK)).toEqual({ hits: 0, sanityAt: 30 });
    expect(a.getFlag(NS, ENDURANCE_IMMUNE)).toBe(1);
    await enduranceTurnEnd(a);
    expect(a.getFlag(NS, ENDURANCE_IMMUNE)).toBeUndefined();
    await clearEndurance({ combatants: [{ actor: a }] });
    expect(a.getFlag(NS, ENDURANCE_TRACK)).toBeUndefined();
  });
  it("без Таланта не считается", async () => {
    const a = doc();
    await countEnduranceHit(a);
    expect(a.getFlag(NS, ENDURANCE_TRACK)).toBeUndefined();
  });
  it("итог: потерянное назад, 2d10 сверху, не выше максимума", () => {
    expect(enduranceOutcome({ current: 30, sanityAt: 40, max: 60, roll: 11, ownTurn: true })).toEqual({ restored: 10, value: 51, turns: 2 });
    expect(enduranceOutcome({ current: 45, sanityAt: 40, max: 50, roll: 11 })).toEqual({ restored: 0, value: 50, turns: 1 });
  });
});

describe("Танковый Командир: свободная Короткая Команда", () => {
  const boss = doc({ uuid: "Actor.b", items: [talent("Tank Commander / Танковый Командир")] });
  const tank = { type: "vehicle", system: { stations: [{ role: "commander", uuid: "Actor.b" }, { role: "gunner", uuid: "Actor.g" }] } };
  it("только когда все получатели — экипаж", () => {
    const g = doc({ uuid: "Actor.g" }), x = doc({ uuid: "Actor.x" });
    expect(tankCommanderFreeCommand(boss, [boss, g], [tank])).toBe(true);
    expect(tankCommanderFreeCommand(boss, [g, x], [tank])).toBe(false);
    expect(tankCommanderFreeCommand(boss, [], [tank])).toBe(false);
    expect(tankCommanderFreeCommand(g, [x], [tank])).toBe(false);
  });
});

describe("Дары Одержимого", () => {
  it("Ментор: групповой Навык выдаётся и возвращается", () => {
    const demon = { items: [], system: { groupSkills: { forbiddenLore: [{ specialty: "Варп", specKey: "warp", rank: "trained" }] } } };
    const host = { items: [], system: { groupSkills: { forbiddenLore: [{ specialty: "Ксеносы", specKey: "xenos", rank: "knows" }] } } };
    const [g] = mentorChoices(host, demon).groups;
    expect(g).toMatchObject({ group: "forbiddenLore", specKey: "warp", rank: "trained", hostRank: null });
    const list = mentorGroupGrant(host.system.groupSkills.forbiddenLore, g);
    expect(list).toHaveLength(2);
    host.system.groupSkills.forbiddenLore = list;
    const back = mentorGroupRestore(host, [{ ...g, prevRank: g.hostRank }]);
    expect(back["system.groupSkills.forbiddenLore"].map(x => x.specKey)).toEqual(["xenos"]);
  });
  it("Звериные Ноги: Четвероногий, если руки не заняты оружием-Даром", () => {
    expect(manifestTraitPlan(possessed(["Beast Legs / Дар: Звериные Ноги"])).map(t => t.name)).toContain("Quadruped");
    expect(manifestTraitPlan(possessed(["Beast Legs / Дар: Звериные Ноги", "Pincer / Дар: Клешня"])).map(t => t.name)).not.toContain("Quadruped");
  });
  it("Регенерация: урон Sanctified не лечится", async () => {
    const a = possessed(["Regeneration / Дар: Регенерация"], { wounds: { value: 10, max: 10, critical: 0 } });
    await markUnregenerable(a, 4, { sanctified: true });
    a.system.wounds.value = 4; // 4 святого и 2 обычного
    expect(a.getFlag(NS, UNREGENERABLE_FLAG)).toBe(4);
    expect(regenerableAmount(a, 5, true)).toBe(2);
    expect(regenerableAmount(a, 5, false)).toBe(5);
    a.system.wounds.value = 8; // вылечен иначе — не меченого больше нет
    expect(regenerableAmount(a, 5, true)).toBe(0);
  });
  it("Огромная Пасть: кнопка только для укуса Дара", () => {
    const a = possessed(["Massive Maw / Дар: Огромная Пасть"]);
    const bite = { id: "w", flags: { [NS]: { grantedByItem: a.items[0].id } } };
    expect(isMassiveMawBite(a, bite)).toBe(true);
    expect(isMassiveMawBite(a, { id: "x", flags: {} })).toBe(false);
    expect(mawNote(a, { uuid: "Actor.t" })).toContain('data-target-uuid="Actor.t"');
  });
  it("Рука-Пушка: Reinforced, Wrist и усилители на вросшем оружии", () => {
    const a = possessed(["Gun Arm / Дар: Рука-Пушка", "Lightning Field / Дар: Молниевое Поле"]);
    const gun = { id: "g", type: "weapon", flags: { [NS]: { gunArmSource: "x" } } };
    expect(possessionWeaponGiftProps(a, gun).map(p => p.key)).toEqual(["reinforced", "wrist", "powerField"]);
    expect(possessionWeaponGiftDamage(a, gun)).toMatchObject({ dmg: 2, pen: 2, damageType: "energy" });
    expect(possessionWeaponGiftProps(a, { id: "o", type: "weapon", flags: {} })).toEqual([]);
  });
});
