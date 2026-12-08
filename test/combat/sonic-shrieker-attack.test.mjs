// QA 07.12: выстрел Звукового Крикуна окном атаки должен опустошить его магазин —
// по пустому магазину идёт перезарядка (combat/sonic-shrieker.mjs).
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor, setTargets } from "../support/combat-fixtures.mjs";
import { PACKS_SRC } from "../support/pack-docs.mjs";
import { _executeAttackRoll } from "../../module/combat/attack.mjs";

const dir = path.join(PACKS_SRC, "weapons/Имперское/Оружие_снаряжения");
const pack = JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir).find(f => f.startsWith("Sonic_Shrieker"))), "utf8"));

beforeEach(() => { resetCaptured(); setTargets([]); });

describe("Звуковой Крикун: выстрел окном атаки", () => {
  it("попадание тратит единственный заряд", async () => {
    const weapon = weaponFor(structuredClone(pack.system), { name: pack.name, flags: { "warhammer-dbc.integralAttack": { source: "x" } } });
    const actor = actorFor({ items: [weapon] });
    captured.dice = [20, 5, 5, 5, 5, 5];
    await _executeAttackRoll(actor, weapon, "bs", 45, "single", null, {});
    expect(weapon.system.magazineCur).toBe(0);
  });
});
