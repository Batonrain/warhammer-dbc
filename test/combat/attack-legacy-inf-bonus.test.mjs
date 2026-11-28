// test/combat/attack-legacy-inf-bonus.test.mjs
//
// core-8 п.2.1–2.2 (книга стр. 426–427): бонус Оружия Наследия «+½Inf.b(окр.▲) к
// Dmg и Pen» считает каждая атака от ТЕКУЩЕГО Бесчестия, а не профиль, записанный
// при Возвышении. «Перебор» — полный Inf.b, его буст за Очко Бесчестия — 2×Inf.b.
// Записанный раньше бонус снимает миграция (legacyUnbakeUpdate).

import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor, setTargets, char } from "../support/combat-fixtures.mjs";
import { _executeAttackRoll } from "../../module/combat/attack.mjs";
import { legacyAttackBonus, legacyDeadlyTrapDamageDelta, LEGACY_EXCESS_BOOST_FLAG }
  from "../../module/rules/legacy-weapon.mjs";
import { legacyUnbakeUpdate } from "../../module/migrations/legacy-dynamic-bonus.mjs";

const card = () => captured.chat.at(-1)?.content ?? "";
const damages = () => [...card().matchAll(/data-damage="(\d+)"/g)].map(m => Number(m[1]));
const penetration = () => Number(card().match(/data-penetration="(-?\d+)"/)?.[1]);

const owner = (infBonus, items = [], flags = {}) => {
  const a = actorFor({ items, characteristics: { ws: char(45), bs: char(45), s: char(30), t: char(40), ag: char(35),
    inf: { total: infBonus * 10, bonus: infBonus } } });
  a.getFlag = (scope, key) => flags[key];
  return a;
};
const bolter = (legacy = { active: true, mutations: [] }) =>
  weaponFor({ damage: "1d10", penetration: 4, legacy });

beforeEach(() => { resetCaptured(); setTargets([]); });

describe("атака оружием Наследия", () => {
  async function shoot(weapon, actor) {
    captured.dice = [10, 5]; // попадание; урон d10 = 5
    await _executeAttackRoll(actor, weapon, "bs", 45, "single", null, {});
  }

  it("Inf 40 (Inf.b 4) → +2 к урону и Pen", async () => {
    const w = bolter();
    await shoot(w, owner(4, [w]));
    expect(damages()).toEqual([7]);
    expect(penetration()).toBe(6);
  });

  it("Inf вырос до 50 (Inf.b 5) — бонус вырос до +3 без повторного Возвышения", async () => {
    const w = bolter();
    await shoot(w, owner(5, [w]));
    expect(damages()).toEqual([8]);
    expect(penetration()).toBe(7);
  });

  it("обычное оружие — без бонуса", async () => {
    const w = bolter({ active: false, mutations: [] });
    await shoot(w, owner(5, [w]));
    expect(damages()).toEqual([5]);
    expect(penetration()).toBe(4);
  });

  it("«Перебор» — полный Inf.b, а с бустом за Очко Бесчестия — 2×Inf.b", async () => {
    const w = bolter({ active: true, mutations: [{ name: "Перебор" }] });
    w.id = "w1";
    await shoot(w, owner(5, [w]));
    expect(damages()).toEqual([10]);
    resetCaptured();
    const boosted = owner(5, [w], { [LEGACY_EXCESS_BOOST_FLAG]: { weaponId: "w1", turnsLeft: 2 } });
    await shoot(w, boosted);
    expect(damages()).toEqual([15]);
  });
});

describe("legacyAttackBonus и Смертельная Ловушка", () => {
  it("½Inf.b окр.▲ только у активного Наследия", () => {
    const a = owner(5);
    expect(legacyAttackBonus(a, bolter())).toBe(3);
    expect(legacyAttackBonus(a, bolter({ active: false }))).toBe(0);
  });
  it("Смертельная Ловушка: разница до 2×Inf.b от бонуса ЭТОГО оружия", () => {
    const a = owner(5);
    expect(legacyDeadlyTrapDamageDelta(a, bolter())).toBe(10 - 3);
    expect(legacyDeadlyTrapDamageDelta(a, bolter({ active: true, mutations: [{ name: "Перебор" }] }))).toBe(10 - 5);
  });
});

describe("миграция: снять записанный в профиль бонус", () => {
  it("урон и Pen минус legacy.bonus, bonus в 0", () => {
    const w = weaponFor({ damage: "1d10+8", penetration: 7, legacy: { active: true, bonus: 3 } });
    expect(legacyUnbakeUpdate(w)).toEqual({ "system.damage": "1d10+5", "system.penetration": 4, "system.legacy.bonus": 0 });
  });
  it("бонус целиком уходит: «2d10+3» → «2d10»; минус в формуле переживает", () => {
    expect(legacyUnbakeUpdate(weaponFor({ damage: "2d10+3", penetration: 3, legacy: { active: true, bonus: 3 } }))["system.damage"]).toBe("2d10");
    expect(legacyUnbakeUpdate(weaponFor({ damage: "1d10+1", penetration: 3, legacy: { active: true, bonus: 3 } }))["system.damage"]).toBe("1d10-2");
  });
  it("повторный прогон и неактивное Наследие — ничего", () => {
    expect(legacyUnbakeUpdate(weaponFor({ damage: "1d10+5", legacy: { active: true, bonus: 0 } }))).toBeNull();
    expect(legacyUnbakeUpdate(weaponFor({ damage: "1d10+5", legacy: { active: false, bonus: 3 } }))).toBeNull();
  });
});

describe("Возвышение (applyLegacy) больше не пишет бонус в профиль", () => {
  it("урон и Pen прежние, legacy.bonus 0, Reinforced и Качество — как раньше", async () => {
    const { applyLegacy } = await import("../../module/apps/legacy-weapon.mjs");
    const w = weaponFor({ damage: "1d10+5", penetration: 4, quality: "common", legacy: { active: false } });
    w.actor = owner(5, [w]);
    await applyLegacy(w);
    expect(w.system.damage).toBe("1d10+5");
    expect(w.system.penetration).toBe(4);
    expect(w.system.legacy).toMatchObject({ active: true, bonus: 0, preDamage: "1d10+5", prePen: 4 });
    expect(w.system.quality).toBe("good");
  });
});

describe("буст Перебора гаснет через ½Inf.b Ходов", () => {
  it("тик на старте Хода уменьшает счётчик и снимает флаг на нуле", async () => {
    const { tickLegacyExcessBoost } = await import("../../module/rules/legacy-weapon.mjs");
    const flags = { [LEGACY_EXCESS_BOOST_FLAG]: { weaponId: "w1", turnsLeft: 2 } };
    const a = { getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; },
      unsetFlag: async (_s, k) => { delete flags[k]; } };
    await tickLegacyExcessBoost(a);
    expect(flags[LEGACY_EXCESS_BOOST_FLAG].turnsLeft).toBe(1);
    await tickLegacyExcessBoost(a);
    expect(flags[LEGACY_EXCESS_BOOST_FLAG]).toBeUndefined();
  });
});
