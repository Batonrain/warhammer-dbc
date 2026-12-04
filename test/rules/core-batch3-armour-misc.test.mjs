// test/rules/core-batch3-armour-misc.test.mjs
//
// Сверка Основной книги, пачка 3: встроенный щит Терминаторской брони,
// дефлекторы одной природы, Герметизирующая Пена, сон в Жёсткой броне,
// Силовая Сбруя.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach } from "vitest";
import { desiredArmorFieldShields } from "../../module/combat/armor-field-shield.mjs";
import { _toggleShield } from "../../module/combat/shield.mjs";
import { foamSealantKeepsSeal, armourKeepsSealOnBreach } from "../../module/rules/void-air.mjs";
import { fatigueSleep, fatiguePeriodRest, wearsHardArmour } from "../../module/sheets/tabs/conditions.mjs";
import { armStrengthBonus, armStrengthBonusFor } from "../../module/rules/power-harness.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const NS = "warhammer-dbc";
const withFlags = (o, flags = {}) => ({ ...o, flags: { [NS]: flags }, getFlag(s, k) { return this.flags?.[s]?.[k]; } });

beforeEach(resetCaptured);

describe("Встроенный щит Терминаторской брони (стр. 235)", () => {
  const cataphract = (sys = {}) => withFlags({ id: "c1", name: "Мк II Катафракт", type: "armor",
    system: { equipped: true, armorType: "power", ...sys } },
    { integratedShield: { shieldType: "dome", ratingMax: 50, overload: 0, nature: "technological" } });

  it("надетая броня даёт не перегружающийся купол 1-50", () => {
    const want = desiredArmorFieldShields({ items: [cataphract()] });
    expect(want).toHaveLength(1);
    expect(want[0]).toMatchObject({ armorId: "c1", ratingMax: 50, overload: 0, shieldType: "dome" });
  });

  it("снятая или выключенная силовая броня щита не даёт", () => {
    expect(desiredArmorFieldShields({ items: [cataphract({ equipped: false })] })).toHaveLength(0);
    expect(desiredArmorFieldShields({ items: [cataphract({ active: false })] })).toHaveLength(0);
  });

  it("данные: Катафракт — купол 1-50, Индоминус/Тартарос/Эгида — дефлектор 1-35", () => {
    const dir = "packs-src/armor/Астартес/Броня/Терминаторская";
    const got = {};
    for (const f of readdirSync(dir).filter(f => f.endsWith(".json") && !f.startsWith("_"))) {
      const d = JSON.parse(readFileSync(join(dir, f), "utf8"));
      const sh = d.flags?.[NS]?.integratedShield;
      if (sh) got[d.name.split(" / ")[0]] = `${sh.shieldType} ${sh.ratingMax}/${sh.overload}`;
    }
    expect(got).toEqual({
      "Mk II Cataphractii": "dome 50/0",
      "Mk III Indominus": "deflector 35/0",
      "Mk IV Tartaros": "deflector 35/0",
      "Terminator Aegis": "deflector 35/0"
    });
  });
});

describe("Один щит каждой природы: дефлектор выключает прежний (вопрос 15)", () => {
  const ff = (id, type, overload) => {
    const it = { id, name: id, type: "forcefield",
      system: { shieldType: type, shieldNature: "technological", overloadThreshold: overload,
        ratingMax: 35, currentRating: type === "old" ? 35 : 0, status: "inactive", equipped: false },
      async update(d) { for (const [k, v] of Object.entries(d)) this.system[k.replace("system.", "")] = v; } };
    return it;
  };

  it("включение дефлектора выключает активный купол той же природы без перегрузки", async () => {
    const dome = ff("купол", "dome", 10);
    dome.system.status = "active"; dome.system.equipped = true; dome.system.currentRating = 35;
    const defl = ff("дефлектор", "deflector", 10);
    const actor = { name: "Носитель", items: { contents: [dome, defl] } };
    await _toggleShield(actor, defl);
    expect(dome.system.status).toBe("inactive");
    expect(defl.system.status).toBe("active");
  });

  it("два перегружаемых купола одной природы — по-прежнему взаимная перегрузка", async () => {
    const a = ff("купол А", "dome", 10);
    a.system.status = "active"; a.system.equipped = true;
    const b = ff("купол Б", "dome", 10);
    const actor = { name: "Носитель", items: { contents: [a, b] } };
    await _toggleShield(actor, b);
    expect(a.system.status).toBe("overloaded");
    expect(b.system.status).toBe("overloaded");
  });
});

describe("Герметизирующая Пена (стр. 231)", () => {
  const armour = flags => withFlags({ id: "pa", type: "armor", system: { breached: true, properties: ["sealed", "void"] } }, flags);

  it("встроенная Пена держит Sealed/Void после пробития", () => {
    expect(foamSealantKeepsSeal(armour({ builtinFoamSealant: true }), { items: [] })).toBe(true);
    expect(armourKeepsSealOnBreach(armour({}), { items: [] })).toBe(false);
  });

  it("мод Foam Sealant, поставленный на эту броню", () => {
    const mod = { type: "armorMod", name: "Foam Sealant / Герметизирующая Пена", system: { installedOn: "pa" } };
    expect(foamSealantKeepsSeal(armour({}), { items: [mod] })).toBe(true);
    expect(foamSealantKeepsSeal(armour({}), { items: [{ ...mod, system: { installedOn: "other" } }] })).toBe(false);
  });

  it("данные: вся силовая броня с «Встроены модификации … Foam Sealant» помечена", () => {
    const root = "packs-src/armor";
    const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
    const files = walk(root).filter(f => f.endsWith(".json"));
    const missing = files.filter(f => {
      const t = readFileSync(f, "utf8");
      return t.includes("Foam Sealant") && !JSON.parse(t).flags?.[NS]?.builtinFoamSealant;
    });
    expect(missing).toEqual([]);
  });
});

describe("Сон в Жёсткой броне (стр. 228)", () => {
  const sleeper = (fatigue, armourProps) => {
    const a = {
      name: "Десантник", updates: [],
      system: { fatigue: { value: fatigue, max: 0 }, conditions: {}, characteristics: { t: { bonus: 4 }, wp: { bonus: 4 } } },
      items: armourProps ? [{ type: "armor", system: { equipped: true, properties: armourProps } }] : [],
      async update(d) { this.updates.push(d); if (d["system.fatigue.value"] !== undefined) this.system.fatigue.value = d["system.fatigue.value"]; }
    };
    return a;
  };

  it("в жёсткой броне сон оставляет 1 Усталость", async () => {
    const a = sleeper(3, ["hard", "sealed"]);
    expect(wearsHardArmour(a)).toBe(true);
    await fatigueSleep(a);
    expect(a.system.fatigue.value).toBe(1);
    expect(captured.chat.at(-1).content).toContain("Жёсткой броне");
  });

  it("без жёсткой брони — всё снимается", async () => {
    const a = sleeper(3, ["soft"]);
    await fatigueSleep(a);
    expect(a.system.fatigue.value).toBe(0);
  });

  it("час отдыха не снимает последний уровень в жёсткой броне", async () => {
    const a = sleeper(1, ["hard"]);
    await fatiguePeriodRest(a);
    expect(a.system.fatigue.value).toBe(1);
    expect(a.updates).toHaveLength(0);
  });
});

describe("Силовая Сбруя (стр. 230)", () => {
  const harness = withFlags({ type: "armor", system: { equipped: true } }, { armStrengthUnnatural: 4 });
  const miu = { type: "implant", name: "Mind Impulse Unit (MIU) / МИУ" };

  it("+4 S.b рукам только с MIU", () => {
    expect(armStrengthBonus({ items: [harness, miu] })).toBe(4);
    expect(armStrengthBonus({ items: [harness] })).toBe(0);
  });

  it("только рукопашное оружие в руках, не естественное оружие", () => {
    const actor = { items: [harness, miu] };
    const sword = withFlags({ type: "weapon" }, {});
    const bite = withFlags({ type: "weapon" }, { integralAttack: true });
    expect(armStrengthBonusFor(actor, sword, { isMelee: true })).toBe(4);
    expect(armStrengthBonusFor(actor, sword, { isMelee: false })).toBe(0);
    expect(armStrengthBonusFor(actor, bite, { isMelee: true })).toBe(0);
    // Бросок метательного — тоже сила рук (s-b-s-3-core).
    expect(armStrengthBonusFor(actor, sword, { thrown: true })).toBe(4);
  });

  it("данные: Сбруя — не силовая броня, ноги не прикрывает", () => {
    const dir = "packs-src/armor/Имперское/Броня/Прочая";
    const f = readdirSync(dir).find(n => n.startsWith("Power_Harness"));
    const d = JSON.parse(readFileSync(join(dir, f), "utf8"));
    expect(d.system.armorType).toBe("simple");
    expect([d.system.leftLeg, d.system.rightLeg]).toEqual([0, 0]);
    expect(d.flags[NS].armStrengthUnnatural).toBe(4);
  });
});
