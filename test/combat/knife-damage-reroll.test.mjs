// test/combat/knife-damage-reroll.test.mjs
//
// Боец на Ножах: «может перебрасывать броски на урон от ножей» (rules/damage-reroll.mjs,
// combat/attack.mjs — opts.keptDamage) и Дикарь: переброс неудачной атаки раз в Ход.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor, setTargets, char } from "../support/combat-fixtures.mjs";
import { _executeAttackRoll } from "../../module/combat/attack.mjs";
import { damageRerollHits, damageRerollOpts } from "../../module/rules/damage-reroll.mjs";
import { savageRerollOffered, CAP_SAVAGE } from "../../module/rules/dual-wield-talents.mjs";
import { clearRuleSources, registerRuleSource, getRuleSources } from "../../module/rules/sources.mjs";

const saved = getRuleSources();
const grant = (...caps) => {
  clearRuleSources();
  registerRuleSource("test", () => caps.map(c => ({ id: c, label: c, when: {}, effects: [{ kind: "grantFlag", target: c }] })));
};
beforeEach(() => { resetCaptured(); setTargets([]); });
afterEach(() => { clearRuleSources(); for (const [k, fn] of saved) registerRuleSource(k, fn); });

const lastAttack = () => captured.chat.at(-1)?.flags?.["warhammer-dbc"]?.attack;
const hero = items => actorFor({ items, characteristics: { ws: char(45), bs: char(45), s: char(9), t: char(40), ag: char(35) } });

describe("Боец на Ножах: переброс урона", () => {
  it("карточка ножа хранит попадания; переброс бросает урон заново с тем же d100", async () => {
    grant("rogue.core.knifeFighter");
    const knife = weaponFor({ weaponClass: "melee", meleeCategory: "Нож", damage: "1d10", grips: "1р" });
    const a = hero([knife]);
    captured.dice = [40, 2];
    await _executeAttackRoll(a, knife, "ws", 45, "melee", null, {});
    const atk = lastAttack();
    expect(damageRerollHits(atk)).toEqual([{ index: 0, total: 2, many: false }]);
    captured.dice = [8];
    await _executeAttackRoll(a, knife, atk.charKey, atk.threshold, atk.rofMode, null, damageRerollOpts(atk, 0));
    const again = lastAttack();
    expect(again.rv).toBe(40);
    expect(captured.chat.at(-1).content).toContain('data-damage="8"');
    // Уже переброшенное второй раз не предлагается; перенос не лежит в сохранённых параметрах.
    expect(damageRerollHits(again)).toEqual([]);
    expect(again.opts.keptDamage).toBeUndefined();
  });

  it("другие попадания переносятся как были", () => {
    const atk = { rv: 10, opts: { rerolledDamage: [] }, damageHits: [{ total: 3 }, { total: 9 }] };
    const o = damageRerollOpts(atk, 0);
    expect(o.keptDamage).toEqual({ 1: { total: 9 } });
    expect(o.forcedRoll).toBe(10);
    expect(o.rerolledDamage).toEqual([0]);
  });

  it("полная переигровка (без переноса) снимает список переброшенных", async () => {
    grant("rogue.core.knifeFighter");
    const knife = weaponFor({ weaponClass: "melee", meleeCategory: "Нож", damage: "1d10", grips: "1р" });
    const a = hero([knife]);
    captured.dice = [4];
    await _executeAttackRoll(a, knife, "ws", 45, "melee", null, { forcedRoll: 40, skipAmmo: true, rerolledDamage: [0] });
    expect(damageRerollHits(lastAttack())).toHaveLength(1);
  });

  it("без Таланта и не ножом — попаданий для переброса нет", async () => {
    const knife = weaponFor({ weaponClass: "melee", meleeCategory: "Нож", damage: "1d10", grips: "1р" });
    captured.dice = [40, 2];
    await _executeAttackRoll(hero([knife]), knife, "ws", 45, "melee", null, {});
    expect(damageRerollHits(lastAttack())).toEqual([]);
    grant("rogue.core.knifeFighter");
    const sword = weaponFor({ weaponClass: "melee", meleeCategory: "Меч", damage: "1d10", grips: "1р" });
    captured.dice = [40, 2];
    await _executeAttackRoll(hero([sword]), sword, "ws", 45, "melee", null, {});
    expect(damageRerollHits(lastAttack())).toEqual([]);
  });
});

describe("Дикарь: переброс неудачной атаки парными когтями раз в Ход", () => {
  const claw = id => ({ id, name: "Когти", type: "weapon",
    system: { equipped: true, weaponClass: "melee", meleeCategory: "Когти", balance: 0, hands: 1, weaponProps: [], mods: [] } });
  const base = { isMelee: true, rv: 80, threshold: 45, rerolled: false, turnAvailable: true };
  it("промах когтем из пары — предложен; попадание, переброшенная карточка, использованный Ход, другое оружие — нет", () => {
    grant(CAP_SAVAGE);
    const c1 = claw("c1"), c2 = claw("c2"), sword = { ...claw("s"), system: { ...claw("s").system, meleeCategory: "Меч" } };
    const a = { system: {}, items: [c1, c2, sword] };
    expect(savageRerollOffered(a, { ...base, item: c1 })).toBe(true);
    expect(savageRerollOffered(a, { ...base, item: c1, rv: 30 })).toBe(false);
    expect(savageRerollOffered(a, { ...base, item: c1, rerolled: true })).toBe(false);
    expect(savageRerollOffered(a, { ...base, item: c1, turnAvailable: false })).toBe(false);
    expect(savageRerollOffered(a, { ...base, item: sword })).toBe(false);
  });
});
