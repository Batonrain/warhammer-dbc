// test/rules/daemonic-bypass.test.mjs
// Sahara daemonic-force-sanctified-warp-weapon п.3: что игнорирует +X к T.b от Daemonic (X).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { isDaemonicTrait, daemonicTbBonus, bypassesDaemonic } from "../../module/rules/daemonic-bypass.mjs";

const trait = (name, value, { disabled = false, effects = true, rating = 0 } = {}) => ({
  type: "trait", name, system: { rating },
  effects: effects ? [{ disabled, system: { changes: [{ key: "system.characteristics.t.bonusFx", value }] } }] : []
});
const weapon = (props = [], extra = {}) => ({ type: "weapon", name: "W", system: { weaponProps: props.map(key => ({ key })), daemonWeapon: {}, ...extra }, getFlag: () => undefined });

describe("Daemonic (X): прибавка к T.b", () => {
  it("опознаёт только саму Черту, не Ужас/Подключение/Вооружение", () => {
    expect(isDaemonicTrait({ type: "trait", name: "Daemonic / Демонический (X)" })).toBe(true);
    expect(isDaemonicTrait({ type: "trait", name: "Daemonic (+4) / Демонический" })).toBe(true);
    expect(isDaemonicTrait({ type: "trait", name: "Daemonic Dread (10 W) / Демонический Ужас" })).toBe(false);
    expect(isDaemonicTrait({ type: "trait", name: "Daemonic Armament / Демоническое Вооружение" })).toBe(false);
  });

  it("X берётся из эффекта Черты; выключенный эффект не считается", () => {
    expect(daemonicTbBonus({ items: [trait("Daemonic (+4) / Демонический", 4)] })).toBe(4);
    expect(daemonicTbBonus({ items: [trait("Daemonic (+4) / Демонический", 4, { disabled: true })] })).toBe(0);
    expect(daemonicTbBonus({ items: [trait("Daemonic / Демонический (X)", 0, { effects: false, rating: 3 })] })).toBe(3);
    expect(daemonicTbBonus({ items: [] })).toBe(0);
  });
});

describe("Daemonic (X): что обходит Трейт", () => {
  it("психосила, Освящённое, Варп-Оружие", () => {
    expect(bypassesDaemonic({ psychicPowerType: "attack" })).toBe(true);
    expect(bypassesDaemonic({ sanctified: true })).toBe(true);
    expect(bypassesDaemonic({ warpSoak: true })).toBe(true);
  });
  it("оружие с Force / Sanctified / Warp Weapon", () => {
    expect(bypassesDaemonic({ weapon: weapon(["force"]) })).toBe(true);
    expect(bypassesDaemonic({ weapon: weapon(["warpWeapon"]) })).toBe(true);
    expect(bypassesDaemonic({ weapon: weapon(["tearing"]) })).toBe(false);
  });
  it("Демоническое и Руническое оружие", () => {
    expect(bypassesDaemonic({ weapon: weapon([], { daemonWeapon: { bound: true } }) })).toBe(true);
    expect(bypassesDaemonic({ weapon: weapon([], { daemonWeapon: { runic: true } }) })).toBe(true);
  });
  it("естественное оружие — только если у атакующего тоже Daemonic", () => {
    const claws = { ...weapon(), getFlag: (s, k) => k === "integralAttack" };
    expect(bypassesDaemonic({ weapon: claws, attacker: { items: [trait("Daemonic (+2) / Демонический", 2)] } })).toBe(true);
    expect(bypassesDaemonic({ weapon: claws, attacker: { items: [] } })).toBe(false);
  });
  it("обычное оружие без атакующего — не обходит", () => {
    expect(bypassesDaemonic({})).toBe(false);
  });
});

// Sahara 590-r0: Daemonic Armament — оружие демона считается естественным для Daemonic.
describe("Daemonic Armament", () => {
  it("клинок демона с Чертой Armament обходит Daemonic цели; без Черты — нет", () => {
    const daemonic = { type: "trait", name: "Daemonic (2) / Демонический" };
    const armament = { type: "trait", name: "Daemonic Armament / Демоническое Вооружение" };
    const blade = { system: { weaponProps: [] }, getFlag: () => undefined };
    expect(bypassesDaemonic({ weapon: blade, attacker: { items: [daemonic, armament] } })).toBe(true);
    expect(bypassesDaemonic({ weapon: blade, attacker: { items: [daemonic] } })).toBe(false);
  });
});

// п.12: обход иммунитета к ядам, который даёт только Daemonic.
import { poisonImmunityOnlyDaemonic } from "../../module/rules/daemonic-bypass.mjs";
describe("Toxic по демону оружием-обходчиком", () => {
  const demon = { items: [{ type: "trait", name: "Daemonic (2) / Демонический" }] };
  it("иммунитет только от Daemonic — обходится", () => {
    expect(poisonImmunityOnlyDaemonic(demon, ["Daemonic / Демонический (X)"])).toBe(true);
  });
  it("есть другой источник (Нага) — не обходится", () => {
    expect(poisonImmunityOnlyDaemonic(demon, ["Daemonic / Демонический (X)", "Изуверская Физиология"])).toBe(false);
  });
  it("не демон — нечего обходить", () => {
    expect(poisonImmunityOnlyDaemonic({ items: [] }, ["Daemonic / Демонический (X)"])).toBe(false);
  });
});

// Возврат QA 30.11 (В-9): в игре сверялась ПОДПИСЬ записи («Иммунитет к ядам: …»),
// а не имя Черты — обход не срабатывал никогда. Теперь источник берётся по
// имени предмета (rules/flags.mjs::ruleFlagSources) — проверка на настоящей Черте пака.
import { ruleFlagSources } from "../../module/rules/flags.mjs";
import { packDocById, packDocByFileHint } from "../support/pack-doc.mjs";
describe("Toxic по демону: источник иммунитета — имя Черты, не подпись записи", () => {
  const trait = packDocById("packs-src/traits", "brwXUX5nKFR5tOjG");
  const asItem = d => ({ ...d, id: d._id, type: d.type, getFlag: (ns, k) => d.flags?.[ns]?.[k] });
  const demon = { type: "npc", items: [asItem(trait)], system: {}, getFlag: () => undefined };
  it("ruleFlagSources отдаёт имя Черты Daemonic, и обход срабатывает", () => {
    const src = ruleFlagSources(demon, "poison.immune");
    expect(src.some(s => /^Daemonic/i.test(s))).toBe(true);
    expect(poisonImmunityOnlyDaemonic(demon, src)).toBe(true);
  });
});
import fs from "node:fs";
describe("стыковка Toxic (hooks.mjs)", () => {
  it("обход сверяет источники, а не подписи", () => {
    const src = fs.readFileSync("module/hooks.mjs", "utf8");
    expect(src).toMatch(/poisonImmunityOnlyDaemonic\(actor, ruleFlagSources\(actor, "poison\.immune"\)\)/);
  });
});

// Возврат QA 01.12: доп. урон Toxic шёл, а Отравление не ложилось — второй
// иммунитет демона (запись Черты kind:"condition" «иммунитет: poisoned») в
// единой точке наложения. Обходчик Daemonic не замечает ТОЛЬКО иммунитеты Черты.
import { conditionApplyFields } from "../../module/sheets/tabs/conditions.mjs";
describe("Toxic по демону: иммунитет Черты к Состоянию Отравление", () => {
  const trait = packDocById("packs-src/traits", "brwXUX5nKFR5tOjG");
  const asItem = d => ({ ...d, id: d._id, type: d.type, getFlag: (ns, k) => d.flags?.[ns]?.[k] });
  const machine = { type: "trait", name: "Machine / Машина", flags: { "warhammer-dbc": { mechanics: [
    { id: "g", operator: "AND", entries: [{ id: "e", kind: "condition", condKey: "poisoned", condMode: "immunity" }] }] } } };
  const actorWith = items => ({ type: "npc", items, system: { conditions: {} }, getFlag: () => undefined });
  it("без обхода — Черта Daemonic гасит Отравление", () => {
    expect(conditionApplyFields("poisoned", null, actorWith([asItem(trait)]))).toEqual({});
  });
  it("обходчик — Отравление ложится", () => {
    expect(conditionApplyFields("poisoned", null, actorWith([asItem(trait)]), { ignoreImmunityFrom: isDaemonicTrait }))
      .toMatchObject({ "system.conditions.poisoned": true });
  });
  it("иммунитет не от Daemonic обходчик не снимает", () => {
    expect(conditionApplyFields("poisoned", null, actorWith([asItem(trait), machine]), { ignoreImmunityFrom: isDaemonicTrait }))
      .toEqual({});
  });
  it("hooks.mjs передаёт обход и в мгновенное, и в срочное наложение", () => {
    const src = fs.readFileSync("module/hooks.mjs", "utf8");
    expect(src).toMatch(/ds\.wpDaemonBypass === "1" \? isDaemonicTrait : null/);
    expect(src).toMatch(/conditionApplyFields\(cond, null, actor, \{ ignoreImmunityFrom \}\)/);
    expect(src).toMatch(/applyConditionWithDuration\(actor, cond, \{ value: n, unit: "rounds", ignoreImmunityFrom \}\)/);
  });
});

// Возврат QA 01.12: Черта Machine (X) — «иммунен к… болезней и ядов» (core, стр. 108),
// а в паке механики не было. Обходчики Daemonic (Sanctified/Force/Warp) Машину
// НЕ обходят: «игнорируют… иммунитеты от ЭТОГО Трейта» — только Daemonic.
import { hasRuleFlag } from "../../module/rules/flags.mjs";
import { isImmuneToCondition } from "../../module/rules/condition-guards.mjs";
describe("Machine (X): иммунитет к ядам в паке", () => {
  const asItem = d => ({ ...d, id: d._id, type: d.type, getFlag: (ns, k) => d.flags?.[ns]?.[k] });
  const machine = asItem(packDocById("packs-src/traits", "a9uOuJE4oCOisx8d"));
  const daemonic = asItem(packDocById("packs-src/traits", "brwXUX5nKFR5tOjG"));
  const actorWith = items => ({ type: "npc", items, system: { conditions: {} }, getFlag: () => undefined });
  it("возможность poison.immune и иммунитет к Отравлению", () => {
    const a = actorWith([machine]);
    expect(hasRuleFlag(a, "poison.immune")).toBe(true);
    expect(isImmuneToCondition(a, "poisoned")).toBe(true);
    expect(conditionApplyFields("poisoned", null, a)).toEqual({});
  });
  it("демон-машина: обходчик Daemonic не снимает иммунитет Машины", () => {
    const a = actorWith([daemonic, machine]);
    expect(poisonImmunityOnlyDaemonic(a, ruleFlagSources(a, "poison.immune"))).toBe(false);
    expect(conditionApplyFields("poisoned", null, a, { ignoreImmunityFrom: isDaemonicTrait })).toEqual({});
  });
  it("копии Machine в Бестиарии несут ту же группу", () => {
    for (const file of [
      "packs-src/bestiary/Друкхари/Ковен_Гемункулов/Wrack___Развалина__Варк__4ulLHlhjOWhbFUWU.json",
      "packs-src/bestiary/Скакуны/Serberys___Серберис_OqymqsIiGdxFObZP.json",
      "packs-src/bestiary/Существа_Элитных_архетипов/Tech_Thrall___Тех_Тралл_b8RACLioA7vvvdLf.json"]) {
      const actor = packDocByFileHint(file);
      const copy = actor.items.find(i => i.type === "trait" && /^Machine/.test(i.name));
      const a = actorWith([asItem(copy)]);
      expect(hasRuleFlag(a, "poison.immune"), actor.name).toBe(true);
      expect(isImmuneToCondition(a, "poisoned"), actor.name).toBe(true);
    }
  });
});
