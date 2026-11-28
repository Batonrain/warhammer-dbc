// test/combat/core-batch3-armour-shields.test.mjs
//
// Сверка Основной книги, пачка 3 «Сверхброня терминаторов и правила щитов»:
//   • щит бросается после Поглощения и только на непоглощённый урон (стр. 240);
//   • купол и сквозной щит не срабатывают в Борьбе;
//   • Варп-Оружие обходит только технологичные щиты Poor.Q (стр. 204);
//   • Корона Красной Бронзы / Призматический Амулет / Мерцающие Робы /
//     Руническая Перчатка — свои условия (rules/shield-gates.mjs);
//   • Сверхброня: Pen ≤ второго профиля → урон ×½ (окр.▲) до поглощения, без
//     Экстремального Урона; сочленения и визор без неё (rules/superior-armour.mjs);
//   • Омывание: без AP ручного щита, силовые поля работают.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach } from "vitest";
import { applyDamageToActor } from "../../module/combat/damage.mjs";
import { shieldGateOpen, psyShieldProfile, handShieldCovers } from "../../module/rules/shield-gates.mjs";
import { superiorArmourAt, superiorArmourApplies, superiorArmourDamage, superiorArmourExcluded } from "../../module/rules/superior-armour.mjs";
import { WEAPON_PROPERTIES } from "../../module/constants/weapon-properties.mjs";

function shield({ rating = 99, type = "dome", nature = "technological", quality = "common", flags = {} } = {}) {
  return {
    id: "sh1", name: "Щит", type: "forcefield",
    system: { equipped: true, status: "active", currentRating: rating, overloadThreshold: 0,
      shieldType: type, shieldNature: nature, quality },
    flags: { "warhammer-dbc": flags },
    getFlag(scope, key) { return this.flags?.[scope]?.[key]; },
    async update() {}
  };
}

function actorWith({ items = [], body = 0, head = 0, arm = 0, tb = 0, wb = 0, wounds = 20, system = {}, absorptionExtra = {} } = {}) {
  return {
    id: "a1", name: "Цель", type: "character",
    system: {
      absorption: { body: body + tb, head: head + tb, rightArm: arm + tb, leftArm: arm + tb,
        toughnessBonus: tb, propFlags: {}, ...absorptionExtra },
      characteristics: { wp: { bonus: wb } },
      wounds: { value: wounds, critical: 0, max: wounds },
      ...system
    },
    items: Object.assign([...items], { contents: items }),
    async updateEmbeddedDocuments() {},
    async update(data) {
      if (data["system.wounds.value"] !== undefined) this.system.wounds.value = data["system.wounds.value"];
      if (data["system.wounds.critical"] !== undefined) this.system.wounds.critical = data["system.wounds.critical"];
    }
  };
}

const hit = (over = {}) => ({ rawDamage: 15, penetration: 0, damageType: "impact", hitLocation: "Торс",
  attackerName: "Враг", weaponName: "Оружие", ...over });

beforeEach(resetCaptured);

describe("Щит после Поглощения (стр. 240, вопрос 13)", () => {
  it("урон поглощён бронёй целиком — щит не бросается и не перегружается", async () => {
    const a = actorWith({ items: [shield()], body: 10, tb: 5 });
    await applyDamageToActor(a, hit({ rawDamage: 12 }));
    expect(captured.rolls).not.toContain("1d100");
    expect(a.system.wounds.value).toBe(20);
  });

  it("непоглощённый урон есть — щит бросается и гасит попадание", async () => {
    const a = actorWith({ items: [shield()], body: 5, tb: 0 });
    captured.dice = [10];
    await applyDamageToActor(a, hit({ rawDamage: 15 }));
    expect(captured.rolls).toContain("1d100");
    expect(a.system.wounds.value).toBe(20);
  });

  it("Экстремальный минимум — «вредоносный эффект»: щит бросается и при полном поглощении", async () => {
    const a = actorWith({ items: [shield()], body: 20 });
    captured.dice = [10];
    await applyDamageToActor(a, hit({ rawDamage: 5, hasExtreme: true }));
    expect(captured.rolls).toContain("1d100");
    expect(a.system.wounds.value).toBe(20);
  });
});

describe("Борьба, Варп-Оружие, условия предметов", () => {
  it("в Борьбе купол и сквозной не участвуют, дефлектор — да", () => {
    const a = actorWith();
    expect(shieldGateOpen(shield({ type: "dome" }), a, { grappleAttack: true })).toBe(false);
    expect(shieldGateOpen(shield({ type: "penetrating" }), a, { grappleAttack: true })).toBe(false);
    expect(shieldGateOpen(shield({ type: "deflector" }), a, { grappleAttack: true })).toBe(true);
    expect(shieldGateOpen(shield({ type: "dome" }), a, {})).toBe(true);
  });

  it("урон приёма Борьбы проходит сквозь купол", async () => {
    const a = actorWith({ items: [shield({ type: "dome" })] });
    captured.dice = [1];
    await applyDamageToActor(a, hit({ grappleAttack: true, melee: true }));
    expect(captured.rolls).not.toContain("1d100");
    expect(a.system.wounds.value).toBe(5);
  });

  it("Варп-Оружие: технологичный Poor.Q не работает, Common — работает", async () => {
    const poor = actorWith({ items: [shield({ quality: "poor" })] });
    captured.dice = [1];
    await applyDamageToActor(poor, hit({ warpSoak: true }));
    expect(poor.system.wounds.value).toBe(5);

    resetCaptured();
    const common = actorWith({ items: [shield({ quality: "common" })] });
    captured.dice = [1];
    await applyDamageToActor(common, hit({ warpSoak: true }));
    expect(common.system.wounds.value).toBe(20);
  });

  it("свойства Варп-Оружие и Омывание больше не обходят силовые щиты", () => {
    expect(WEAPON_PROPERTIES.warpWeapon.auto.ignoreShield).toBeUndefined();
    expect(WEAPON_PROPERTIES.flush.auto.ignoreShield).toBeUndefined();
    expect(WEAPON_PROPERTIES.spray.auto.ignoreShield).toBeUndefined();
    expect(WEAPON_PROPERTIES.flush.auto.ignoreHandShield).toBe(true);
    expect(WEAPON_PROPERTIES.spray.auto.ignoreHandShield).toBe(true);
  });

  it("Корона Красной Бронзы: только Кхорн и только против варпа/психосил", () => {
    const crown = shield({ type: "deflector", nature: "warp", flags: { shieldPatron: "khorne", shieldOnlyVsWarp: true } });
    const khornate = actorWith({ system: { alignment: "heretic", patronGod: "khorne" } });
    const tzeentch = actorWith({ system: { alignment: "heretic", patronGod: "tzeentch" } });
    expect(shieldGateOpen(crown, tzeentch, { warpWeapon: true })).toBe(false);
    expect(shieldGateOpen(crown, khornate, {})).toBe(false);
    expect(shieldGateOpen(crown, khornate, { warpWeapon: true })).toBe(true);
    expect(shieldGateOpen(crown, khornate, { psychicPower: true })).toBe(true);
  });

  it("Призматический Амулет: только под Тзинчем", () => {
    const amulet = shield({ type: "penetrating", nature: "warp", flags: { shieldPatron: "tzeentch" } });
    expect(shieldGateOpen(amulet, actorWith({ system: { alignment: "heretic", patronGod: "tzeentch" } }), {})).toBe(true);
    expect(shieldGateOpen(amulet, actorWith({ system: { alignment: "loyal", patronGod: "tzeentch" } }), {})).toBe(false);
  });

  it("Мерцающие Робы: 1-PR×9 (не выше 81), перегрузка PR×2; без PR щита нет", () => {
    const robes = shield({ type: "penetrating", nature: "warp", flags: { shieldPsyRating: { mult: 9, cap: 81, overloadMult: 2 } } });
    expect(psyShieldProfile(robes, actorWith({ system: { psyker: { rating: 5 } } }))).toEqual({ rating: 45, overload: 10 });
    expect(psyShieldProfile(robes, actorWith({ system: { psyker: { rating: 10 } } }))).toEqual({ rating: 81, overload: 20 });
    expect(shieldGateOpen(robes, actorWith(), {})).toBe(false);
  });

  it("Мерцающие Робы в бою: бросок против рейтинга от PR, а не нулевого currentRating", async () => {
    const robes = shield({ rating: 0, type: "penetrating", nature: "warp", flags: { shieldPsyRating: { mult: 9, cap: 81, overloadMult: 2 } } });
    const a = actorWith({ items: [robes], system: { psyker: { rating: 5 } } });
    captured.dice = [40]; // > 10 (перегрузка), ≤ 45
    await applyDamageToActor(a, hit());
    expect(a.system.wounds.value).toBe(20);
  });

  it("Руническая Перчатка: только основная рука", () => {
    const g = shield({ type: "deflector", nature: "warp", flags: { shieldHand: "main" } });
    const right = actorWith();
    const left = actorWith({ system: { mainHand: "left" } });
    expect(handShieldCovers(g, right, "П. Рука")).toBe(true);
    expect(handShieldCovers(g, right, "Торс")).toBe(false);
    expect(handShieldCovers(g, right, "Л. Рука")).toBe(false);
    expect(handShieldCovers(g, left, "Л. Рука")).toBe(true);
  });
});

describe("Сверхброня (стр. 235)", () => {
  const termi = (over = {}) => ({
    id: "ta", name: "Мк IV Тартарос", type: "armor",
    system: { equipped: true, body: 14, head: 14, rightArm: 14, leftArm: 14, rightLeg: 14, leftLeg: 14,
      apSecond: { head: 3, body: 5, arms: 4, legs: 4, kind: "super" }, ...over }
  });

  it("рейтинг по зоне, сочленения и визор исключены", () => {
    const a = actorWith({ items: [termi()] });
    expect(superiorArmourAt(a, "body", "Торс").rating).toBe(5);
    expect(superiorArmourAt(a, "rightArm", "П. Рука").rating).toBe(4);
    expect(superiorArmourAt(a, "head", "Голова").rating).toBe(3);
    expect(superiorArmourExcluded("Сочленение / Шея")).toBe(true);
    expect(superiorArmourAt(a, "head", "Глаз (Голова)").rating).toBe(0);
    expect(superiorArmourAt(a, "rightArm", "Сочленение / П. Рука").rating).toBe(0);
  });

  it("Pen ≤ профиля — вдвое с округлением вверх; Pen выше — без изменений", () => {
    expect(superiorArmourApplies(5, 5)).toBe(true);
    expect(superiorArmourApplies(5, 6)).toBe(false);
    expect(superiorArmourDamage(25)).toBe(13);
  });

  it("в конвейере: 31 урона Pen 4 в Торс терминатора (AP 14−4, T.b 8) — 16 − 18 = 0, без Экстремального минимума", async () => {
    const a = actorWith({ items: [termi()], body: 14, tb: 8 });
    await applyDamageToActor(a, hit({ rawDamage: 31, penetration: 4, hasExtreme: true }));
    expect(a.system.wounds.value).toBe(20);
  });

  it("без сверхброни тот же удар проходит: 31 − 18 = 13", async () => {
    const a = actorWith({ items: [termi({ apSecond: {} })], body: 14, tb: 8 });
    await applyDamageToActor(a, hit({ rawDamage: 31, penetration: 4 }));
    expect(a.system.wounds.value).toBe(7);
  });

  it("Pen выше профиля (6 > 5) — урон не уменьшается", async () => {
    const a = actorWith({ items: [termi()], body: 14, tb: 8 });
    await applyDamageToActor(a, hit({ rawDamage: 40, penetration: 6 }));
    // AP 14 − 6 = 8, + T.b 8 = 16 поглощения; 40 − 16 = 24 → Раны 0 и 4 Критического
    expect(a.system.wounds.value).toBe(0);
    expect(a.system.wounds.critical).toBe(4);
  });
});

describe("Омывание и ручной щит", () => {
  it("ignoreHandShield убирает AP ручного щита этой локации", async () => {
    const a = actorWith({ body: 8, tb: 0, absorptionExtra: { shieldSourceLoc: { body: true }, noShield: { body: 2 } } });
    await applyDamageToActor(a, hit({ rawDamage: 10, ignoreHandShield: true }));
    expect(a.system.wounds.value).toBe(12); // 10 − 2
  });

  it("без Омывания AP щита учитывается", async () => {
    const a = actorWith({ body: 8, tb: 0, absorptionExtra: { shieldSourceLoc: { body: true }, noShield: { body: 2 } } });
    await applyDamageToActor(a, hit({ rawDamage: 10 }));
    expect(a.system.wounds.value).toBe(18);
  });
});
