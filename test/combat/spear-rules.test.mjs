// test/combat/spear-rules.test.mjs
//
// Копьё (core.json, «Типы Рукопашного Оружия»): «В Одноручном хвате копьё
// получает только –1 Dmg вместо –4, но штраф к Балансу увеличивается с –1 до
// –2, а в Обратном хвате оно не получает штрафа к S.b. При Натиске верхом …
// или Верховой Атаке копьё получает +1d10 Dmg».

import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor, setTargets, char } from "../support/combat-fixtures.mjs";
import { _executeAttackRoll } from "../../module/combat/attack.mjs";
import { dropDamageDice } from "../../module/combat/attack-weapon.mjs";
import { gripEffects } from "../../module/constants/combat.mjs";

const card = () => captured.chat.at(-1)?.content ?? "";
const meleeActor = (items, extra = {}) =>
  actorFor({ items, characteristics: { ws: char(45), bs: char(45), s: char(9), t: char(40), ag: char(35) }, ...extra });

beforeEach(() => { resetCaptured(); setTargets([]); });

describe("Копьё: хваты", () => {
  it("1р вторичный: Баланс −2 и −1 Dmg за единственный кубик; у прочего оружия — −1 и −4", () => {
    const spear = gripEffects("1р", true, { spear: true });
    const sword = gripEffects("1р", true);
    expect(spear.balMod).toBe(-2);
    expect(spear.diceDropLone).toBe(1);
    expect(sword.balMod).toBe(-1);
    expect(sword.diceDropLone).toBe(4);
    expect(dropDamageDice("1d10+3", spear.diceDrop, spear.diceDropLone)).toBe("1d10+3-1");
  });

  it("Обратный хват: у копья нет ½S.b", () => {
    expect(gripEffects("Об", false, { spear: true }).sbHalf).toBe(false);
    expect(gripEffects("Об", false).sbHalf).toBe(true);
  });

  it("атака копьём во вторичном 1р — −1 Dmg вместо −4", async () => {
    const weapon = weaponFor({ weaponClass: "melee", meleeCategory: "Копьё", damage: "1d10" });
    const actor  = meleeActor([weapon]);
    setTargets([actorFor()]);
    captured.dice = [10, 5];
    await _executeAttackRoll(actor, weapon, "ws", 45, "melee", null, { gripDiceDrop: 1, gripDiceDropLone: 1 });
    expect(card()).toContain('data-damage="4"');
  });
});

describe("Копьё: +1d10 при Верховой Атаке и Натиске верхом", () => {
  it("Верховая Атака — +1d10", async () => {
    const weapon = weaponFor({ weaponClass: "melee", meleeCategory: "Копьё", damage: "1d10" });
    const actor  = meleeActor([weapon]);
    setTargets([actorFor()]);
    captured.dice = [10, 5, 7];
    await _executeAttackRoll(actor, weapon, "ws", 45, "melee", null, { baseKey: "mounted" });
    expect(card()).toContain('data-damage="12"');
  });

  it("пеший Натиск — без бонуса", async () => {
    const weapon = weaponFor({ weaponClass: "melee", meleeCategory: "Копьё", damage: "1d10" });
    const actor  = meleeActor([weapon]);
    setTargets([actorFor()]);
    captured.dice = [10, 5, 7];
    await _executeAttackRoll(actor, weapon, "ws", 45, "melee", null, { baseKey: "charge" });
    expect(card()).toContain('data-damage="5"');
  });
});

describe("Упор Копья/Глефы в Частоколе", () => {
  it("+1d10 и T.b цели вместо своего S.b, если выше", async () => {
    const weapon = weaponFor({ weaponClass: "melee", meleeCategory: "Глефа", damage: "1d10" });
    const actor  = meleeActor([weapon]);
    setTargets([actorFor({ characteristics: { ws: char(30), bs: char(30), s: char(30), t: char(50), ag: char(30) } })]);
    captured.dice = [10, 5, 7];
    await _executeAttackRoll(actor, weapon, "ws", 45, "melee", null, { braceCharge: true });
    expect(card()).toContain('data-damage="17"'); // 5 + 7 + T.b 5
  });

  it("без галочки — обычный урон", async () => {
    const weapon = weaponFor({ weaponClass: "melee", meleeCategory: "Глефа", damage: "1d10" });
    const actor  = meleeActor([weapon]);
    setTargets([actorFor({ characteristics: { ws: char(30), bs: char(30), s: char(30), t: char(50), ag: char(30) } })]);
    captured.dice = [10, 5];
    await _executeAttackRoll(actor, weapon, "ws", 45, "melee", null, {});
    expect(card()).toContain('data-damage="5"');
  });
});

// Sahara 1-2: текст подсказки копья в «1р» — те же числа, что расчёт (стр. 40: Баланс −2).
import { gripEffects as gripFx2 } from "../../module/constants/combat.mjs";
describe("Копьё одной рукой: подсказка и расчёт совпадают", () => {
  it("Баланс −2 и в числе, и в тексте", () => {
    const g = gripFx2("1р", true, { spear: true });
    expect(g.balMod).toBe(-2);
    expect(g.note).toContain("Баланс −2");
    expect(g.note).not.toContain("Баланс −1");
  });
});
