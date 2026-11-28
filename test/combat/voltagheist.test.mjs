// test/combat/voltagheist.test.mjs
//
// Вольтагейст Щит / Капелла в живом конвейере урона (core-7 п.6):
// рейтинг купола — по I техножреца на момент броска, успешное отражение
// стоит ⚡ с тестом Компенсатора и даёт заряд Воздаяния (только Щит);
// первое отражение Капеллы бесплатно. Числа — test/rules/voltagheist.test.mjs.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { applyDamageToActor } from "../../module/combat/damage.mjs";
import { syncVoltagheistShield, placeChapelShield } from "../../module/combat/voltagheist.mjs";

const NS = "warhammer-dbc";

function flagged(obj) {
  obj.flags ??= {};
  obj.getFlag = (ns, k) => obj.flags[ns]?.[k];
  obj.setFlag = async (ns, k, v) => { (obj.flags[ns] ??= {})[k] = v; };
  obj.unsetFlag = async (ns, k) => { delete obj.flags[ns]?.[k]; };
  return obj;
}

function vgShield(mark) {
  return flagged({
    id: "vg1", type: "forcefield", name: "Вольтагейст Щит (купол)",
    system: { equipped: true, status: "active", currentRating: 0, overloadThreshold: 0, shieldType: "dome", shieldNature: "technological" },
    flags: { [NS]: { voltagheistShield: mark } },
    async update() {}
  });
}

function makeActor({ name = "Техножрец", int = 45, energy = 3, items = [] } = {}) {
  const actor = flagged({
    id: name, uuid: `Actor.${name}`, name, type: "character",
    system: {
      absorption: { body: 0, toughnessBonus: 0, propFlags: {}, wornOnly: {} },
      characteristics: { t: { total: 40, bonus: 4 }, int: { total: int, bonus: Math.floor(int / 10) }, wp: { bonus: 4 } },
      energy: { value: energy, max: 10 },
      fatigue: { value: 0, max: 10 },
      wounds: { value: 20, critical: 0, max: 20 }
    },
    items: Object.assign([...items], { contents: items }),
    async update(data) {
      for (const [k, v] of Object.entries(data)) {
        const parts = k.split(".");
        if (parts[0] !== "system") continue;
        let o = actor.system;
        for (const p of parts.slice(1, -1)) o = (o[p] ??= {});
        o[parts.at(-1)] = v;
      }
    },
    async updateEmbeddedDocuments() { return []; }
  });
  return actor;
}

const damage = () => ({ rawDamage: 15, penetration: 0, damageType: "energy", hitLocation: "Торс", attackerName: "Враг", weaponName: "Лазган" });

/** Попадание с ответом в окне Вольтагейст (книга: выбор на каждое попадание). Окна нет — просто применяет. */
async function hitWith(actor, answer) {
  captured.dialog = null;
  const p = applyDamageToActor(actor, damage());
  for (let i = 0; i < 100 && !captured.dialog?.buttons; i++) await new Promise(r => setTimeout(r, 0));
  if (captured.dialog?.buttons) await captured.press(answer);
  await p;
}

beforeEach(resetCaptured);
afterEach(() => { globalThis.fromUuidSync = () => null; });

describe("Вольтагейст Щит в конвейере урона", () => {
  it("рейтинг ½I+10 = 33 (I 45): бросок 30 блокирует, тратит 1 ⚡ после Компенсатора, +1 заряд", async () => {
    const actor = makeActor({ items: [vgShield({ kind: "shield" })] });
    // Щит 30 ≤ 33; Компенсатор (0): T40, бросок 50 — провал, цена 1 ⚡.
    captured.dice = [30, 50];
    await hitWith(actor, "apply");
    expect(actor.system.wounds.value).toBe(20);
    expect(actor.system.energy.value).toBe(2);
    expect(actor.flags[NS].voltagheistCharges).toBe(1);
  });

  it("бросок 34 > 33 — не сработал: урон проходит, ⚡ и заряды не трогаются", async () => {
    const actor = makeActor({ items: [vgShield({ kind: "shield" })] });
    captured.dice = [34];
    await hitWith(actor, "apply");
    expect(actor.system.wounds.value).toBeLessThan(20);
    expect(actor.system.energy.value).toBe(3);
    expect(actor.flags[NS]?.voltagheistCharges).toBeUndefined();
  });

  it("нет ⚡ — отражение оплачивается Усталостью", async () => {
    const actor = makeActor({ energy: 0, items: [vgShield({ kind: "shield" })] });
    captured.dice = [30, 50];
    await hitWith(actor, "apply");
    expect(actor.system.wounds.value).toBe(20);
    expect(actor.system.fatigue.value).toBe(1);
  });
});

describe("Вольтагейст Капелла в конвейере урона", () => {
  it("первое отражение бесплатно, второе — 1 ⚡ с техножреца, зарядов не даёт", async () => {
    const priest = makeActor({ name: "Жрец" });
    const shield = vgShield({ kind: "chapel", casterUuid: priest.uuid, freeBlock: true });
    const ally = makeActor({ name: "Союзник", int: 20, energy: 0, items: [shield] });
    globalThis.fromUuidSync = (u) => (u === priest.uuid ? priest : null);

    captured.dice = [30];            // рейтинг по I ЖРЕЦА (33), не союзника (20)
    await hitWith(ally, "apply");
    expect(ally.system.wounds.value).toBe(20);
    expect(priest.system.energy.value).toBe(3);
    expect(shield.flags[NS].voltagheistShield.freeBlock).toBe(false);

    captured.dice = [30, 50];
    await hitWith(ally, "apply");
    expect(priest.system.energy.value).toBe(2);
    expect(priest.flags[NS]?.voltagheistCharges).toBeUndefined();
  });
});

describe("syncVoltagheistShield", () => {
  it("Щит в Процессах — выдаёт не перегружающийся купол; снят — убирает", async () => {
    const miracle = { type: "techPower", name: "Voltagheist Shield / Вольтагейст Щит", system: { sustained: true } };
    const actor = makeActor({ items: [miracle] });
    const created = [];
    actor.createEmbeddedDocuments = async (_t, docs) => { created.push(...docs); actor.items.push(...docs.map(d => ({ ...d, id: "new" }))); actor.items.contents = actor.items; return docs; };
    let deleted = [];
    actor.deleteEmbeddedDocuments = async (_t, ids) => { deleted = ids; };

    await syncVoltagheistShield(actor);
    expect(created).toHaveLength(1);
    expect(created[0].system).toMatchObject({ shieldType: "dome", overloadThreshold: 0, currentRating: 33, status: "active" });

    await syncVoltagheistShield(actor);           // второй не кладётся
    expect(created).toHaveLength(1);

    miracle.system.sustained = false;
    await syncVoltagheistShield(actor);
    expect(deleted).toEqual(["new"]);
  });
});

describe("Капелла: выдача и срок", () => {
  it("вне боя — после первого (бесплатного) отражения щит снимается", async () => {
    const priest = makeActor({ name: "Жрец" });
    const shield = vgShield({ kind: "chapel", casterUuid: priest.uuid, freeBlock: true, oneShot: true, expiresAt: 1e9 });
    let deleted = false;
    shield.delete = async () => { deleted = true; };
    const ally = makeActor({ name: "Союзник", items: [shield] });
    globalThis.fromUuidSync = (u) => (u === priest.uuid ? priest : null);
    captured.dice = [30];
    await hitWith(ally, "apply");
    expect(ally.system.wounds.value).toBe(20);
    expect(deleted).toBe(true);
  });

  it("истёкшая Капелла (бой удалён) не бросается — урон проходит", async () => {
    const priest = makeActor({ name: "Жрец" });
    const shield = vgShield({ kind: "chapel", casterUuid: priest.uuid, freeBlock: true, combatId: "старый-бой" });
    const ally = makeActor({ name: "Союзник", items: [shield] });
    globalThis.fromUuidSync = (u) => (u === priest.uuid ? priest : null);
    captured.dice = [1];
    await hitWith(ally, "apply");
    expect(ally.system.wounds.value).toBeLessThan(20);
  });

  it("placeChapelShield: купол по I жреца, вне боя — oneShot", async () => {
    const priest = makeActor({ name: "Жрец", int: 50 });
    const ally = makeActor({ name: "Союзник" });
    const created = [];
    ally.createEmbeddedDocuments = async (_t, docs) => { created.push(...docs); return docs; };
    ally.deleteEmbeddedDocuments = async () => [];
    await placeChapelShield(ally, priest);
    expect(created[0].system.currentRating).toBe(35);
    expect(created[0].flags[NS].voltagheistShield).toMatchObject({ kind: "chapel", casterUuid: priest.uuid, freeBlock: true, oneShot: true });
  });
});

describe("Вольтагейст: выбор на каждое попадание (стр. 367)", () => {
  it("«Не применять» — щит не бросается, урон проходит, ⚡ на месте", async () => {
    const actor = makeActor({ items: [vgShield({ kind: "shield" })] });
    captured.dice = [1];
    await hitWith(actor, "skip");
    expect(actor.system.wounds.value).toBeLessThan(20);
    expect(actor.system.energy.value).toBe(3);
  });

  it("«С Ризой» — рейтинг I (45): бросок 40 блокирует, цена 2 ⚡ (Компенсатор +1)", async () => {
    const vest = { type: "techPower", name: "Voltagheist Vestments / Вольтагейст Риза", system: {} };
    const actor = makeActor({ energy: 5, items: [vgShield({ kind: "shield" }), vest] });
    captured.dice = [40, 99];          // щит 40 ≤ 45; Компенсатор (1): T40−10, 99 — провал
    await hitWith(actor, "vestments");
    expect(actor.system.wounds.value).toBe(20);
    expect(actor.system.energy.value).toBe(3);
  });

  it("без выбора Ризы рейтинг обычный: 40 > 33 — щит не сработал", async () => {
    const vest = { type: "techPower", name: "Voltagheist Vestments / Вольтагейст Риза", system: {} };
    const actor = makeActor({ energy: 5, items: [vgShield({ kind: "shield" }), vest] });
    captured.dice = [40];
    await hitWith(actor, "apply");
    expect(actor.system.wounds.value).toBeLessThan(20);
    expect(captured.dialog.buttons.map(b => b.action)).toEqual(["apply", "vestments", "skip"]);
  });
});
