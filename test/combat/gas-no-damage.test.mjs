// test/combat/gas-no-damage.test.mjs — газ без урона (справка Аудита spravka-gaz-0612, task-40f9/309e).
// Газовая Бомба (core стр. 188): Dmg «Нет», но «автоматически пробивает негерметичную броню» — Toxic
// без проверки пробития; герметичная броня не берётся; противогаз +30 (стр. 245) — сам, без окна теста.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { buildTargetEffectButtons, resolveWeaponPropsList } from "../../module/combat/weapon-properties.mjs";
import { gasProtectionBonus } from "../../module/rules/gas.mjs";

const { _applyWeaponPropEffect } = await import("../../module/hooks.mjs");
beforeEach(() => { resetCaptured(); });

const gear = (name, equipped = true) => ({ type: "gear", name, system: { equipped } });

describe("кнопки свойств газа без урона", () => {
  it("Toxic — без проверки пробития и с меткой газа; Concussive газом не помечен", () => {
    const html = buildTargetEffectButtons(resolveWeaponPropsList([{ key: "toxic", rating: 1 }, { key: "concussive", rating: 1 }]), { hit: true, gas: "breath" });
    const [toxic, conc] = html.split("<button").slice(1);
    expect(toxic).toMatch(/data-wp-on-breach="0"/);
    expect(toxic).toMatch(/data-wp-gas="breath"/);
    expect(conc).toMatch(/data-wp-gas=""/);
    const plain = buildTargetEffectButtons(resolveWeaponPropsList([{ key: "toxic", rating: 1 }]), { hit: true });
    expect(plain).toMatch(/data-wp-on-breach="1"/);
  });
});

describe("защита от вдыхаемого газа", () => {
  it("лучшая из надетых, не складываются; снятая не считается; Респираторный Блок по Качеству", () => {
    expect(gasProtectionBonus({ items: [gear("Filtration Plugs / Фильтрационные Затычки"), gear("Gas Mask / Противогаз")] })).toEqual({ value: 30, label: "Противогаз" });
    expect(gasProtectionBonus({ items: [gear("Filtration Plugs / Фильтрационные Затычки")] })?.value).toBe(20);
    expect(gasProtectionBonus({ items: [gear("Gas Mask / Противогаз", false)] })).toBeNull();
    expect(gasProtectionBonus({ items: [{ type: "implant", name: "Respirator Unit / Респираторный Блок", system: { installed: "torso", quality: "best" } }] })?.value).toBe(40);
  });
});

describe("Toxic газа по цели", () => {
  const target = ({ sealed = false, items = [] } = {}) => ({
    uuid: "Actor.t1", name: "Цель", isOwner: true, type: "character", items,
    system: { characteristics: { t: { total: 30 } }, sealedFullSuit: sealed, conditions: {} },
    getFlag: () => undefined, update: async c => { captured.updates.push(c); }
  });
  const btn = a => ({ wpForceActorUuid: a.uuid, wpLabel: "Токсичное", wpKey: "toxic", wpCondition: "poisoned",
    wpTestChar: "t", wpTestMod: "-10", wpOnBreach: "0", wpGas: "breath" });

  it("урон не применяли — тест всё равно бросается; противогаз +30 в Пороге", async () => {
    const a = target({ items: [gear("Gas Mask / Противогаз")] });
    globalThis.fromUuid = async () => a;
    await _applyWeaponPropEffect(btn(a), { messageId: "msg1" });
    expect(captured.rolls.length).toBeGreaterThan(0);
    expect(captured.chat.map(c => String(c.content)).join("")).toMatch(/Противогаз \+30[^>]*><label>Порог<\/label><b>50<\/b>/);   // T 30 − 10 + 30
  });

  it("герметичная броня — газ не берёт, без броска", async () => {
    const a = target({ sealed: true });
    globalThis.fromUuid = async () => a;
    await _applyWeaponPropEffect(btn(a), { messageId: "msg1" });
    expect(captured.rolls.length).toBe(0);
    expect(captured.chat.some(c => String(c.content).includes("Герметичная броня"))).toBe(true);
  });
});

describe("облако газа: свойства и попадание зоны", () => {
  it("aggregateAuto собирает свойства «при пробитии» (Toxic), не прочие", async () => {
    const { aggregateAuto } = await import("../../module/combat/weapon-properties.mjs");
    const wp = aggregateAuto(resolveWeaponPropsList([{ key: "blast", rating: 6 }, { key: "toxic", rating: 1 }, { key: "linger", rating: "1d10" }]));
    expect(wp.breachProps).toEqual([{ key: "toxic", rating: 1 }]);
  });
  it("вошедший в облако — карточка с кнопкой Toxic по нему, газом, без проверки пробития", async () => {
    const { postGasCloudCard } = await import("../../module/regions/linger-zone.mjs");
    await postGasCloudCard({ name: "Гвардеец", uuid: "Actor.g" }, "Газовая Бомба", [{ key: "toxic", rating: 1 }]);
    const html = String(captured.chat.at(-1)?.content ?? "");
    expect(html).toMatch(/data-wp-gas="breath"/);
    expect(html).toMatch(/data-wp-force-actor-uuid="Actor\.g"/);
    expect(html).toMatch(/data-wp-on-breach="0"/);
  });
});

// Аудит 06.12 пачка 1: Генератор Феромонов (core стр. 267) — «кто вдыхает… не используя никакие
// средства защиты от газов»; Бионические Лёгкие Good/Best.Q — «как Best.Q респиратор».
describe("защита от газа: Лёгкие и аура Генератора Феромонов", () => {
  const lungs = quality => ({ type: "implant", name: "Bionic Lungs / Бионические Лёгкие", system: { installed: "torso", quality } });
  it("Лёгкие Good/Best.Q +40, Comm.Q — нет", () => {
    expect(gasProtectionBonus({ items: [lungs("good")] })?.value).toBe(40);
    expect(gasProtectionBonus({ items: [lungs("common")] })).toBeNull();
  });
  it("«@gasGuard» — в противогазе аура не задевает, без него задевает; у Генератора он в иммунитете", async () => {
    const { targetIsAuraImmune, AURA_IMMUNE_GAS_GUARD } = await import("../../module/regions/auras.mjs");
    expect(targetIsAuraImmune({ items: [gear("Gas Mask / Противогаз")] }, [AURA_IMMUNE_GAS_GUARD])).toBe(true);
    expect(targetIsAuraImmune({ items: [gear("Gas Mask / Противогаз", false)] }, [AURA_IMMUNE_GAS_GUARD])).toBe(false);
    const { packDocByFileHint } = await import("../support/pack-doc.mjs");
    const gen = packDocByFileHint("packs-src/implants/Кибернетика/Pheromone_Generator___Генератор_Феромоно_rDCif1B4pNRM7VhL.json");
    expect(gen.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).find(e => e.kind === "aura").auraImmuneTraits).toBe(AURA_IMMUNE_GAS_GUARD);
  });
});
