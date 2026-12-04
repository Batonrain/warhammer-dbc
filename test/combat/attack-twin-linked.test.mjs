// test/combat/attack-twin-linked.test.mjs
//
// Сверка core, пачка 2: Twin-Linked (05-01) — «Оно может удвоить расход
// боеприпасов, чтобы сделать 2 броска атаки и выбрать один из них. Если обе
// атаки успешны, выбранная наносит +1 попадание». Решение Сергея 27.11.2026:
// строго по книге, галочка «Спаренный залп» в окне атаки (по умолчанию да).

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor, setTargets } from "../support/combat-fixtures.mjs";
import { _executeAttackRoll } from "../../module/combat/attack.mjs";

const card = () => captured.chat.at(-1)?.content ?? "";
const applyButtons = () => (card().match(/class="wh-apply-dmg-btn/g) ?? []).length;

beforeEach(() => { resetCaptured(); setTargets([]); globalThis.game.actors = []; });
afterEach(() => { delete globalThis.game.actors; });

function twin() {
  const weapon = weaponFor({ damage: "1d10+5", weaponProps: [{ key: "twinLinked" }], magazineCur: 24 });
  const actor = actorFor({ items: [weapon] });
  return { weapon, actor };
}

describe("Спаренное: залп из двух бросков", () => {
  it("оба броска успешны — +1 попадание, расход ×2", async () => {
    const { weapon, actor } = twin();
    captured.dice = [20, 30, 5, 5, 5, 5, 5, 5];
    await _executeAttackRoll(actor, weapon, "bs", 45, "single", null, {});
    expect(card()).toContain("Спаренный залп: второй бросок");
    expect(card()).toContain("оба успешны: +1 попадание");
    expect(applyButtons()).toBe(2);
    expect(weapon.system.magazineCur).toBe(22);
  });

  it("успешен только один бросок — попадание одно", async () => {
    const { weapon, actor } = twin();
    captured.dice = [80, 30, 5, 5, 5, 5, 5, 5];
    await _executeAttackRoll(actor, weapon, "bs", 45, "single", null, {});
    expect(card()).toContain("+1 попадание только при двух успехах");
    expect(applyButtons()).toBe(1);
  });

  it("без залпа — один бросок, одинарный расход, без бонуса", async () => {
    const { weapon, actor } = twin();
    captured.dice = [20, 5, 5, 5, 5, 5];
    await _executeAttackRoll(actor, weapon, "bs", 45, "single", null, { twinVolley: false });
    expect(card()).not.toContain("Спаренный залп: второй бросок");
    expect(applyButtons()).toBe(1);
    expect(weapon.system.magazineCur).toBe(23);
  });
});

// Стр. 170, второй абзац: в Упор по Оглушённой/Беспомощной цели обе атаки
// наносят попадания как две отдельные — попадания складываются, без «+1».
describe("Спаренное в Упор по беспомощной цели", () => {
  it("полуочередь, оба броска успешны — попадания обоих бросков", async () => {
    const weapon = weaponFor({ damage: "1d10+5", weaponProps: [{ key: "twinLinked" }], magazineCur: 24, rof_semi: 3 });
    const actor = actorFor({ items: [weapon] });
    setTargets([{ id: "t", name: "Цель", type: "character", system: { conditions: { stunned: true } } }]);
    // 15 и 16 против 45 — по 4 Успеха, по 2 попадания полуочереди каждый.
    captured.dice = [15, 16, 5, 5, 5, 5, 5, 5, 5, 5];
    await _executeAttackRoll(actor, weapon, "bs", 45, "semi", null, { pointBlank: true });
    expect(card()).toContain("две отдельные атаки");
    expect(applyButtons()).toBe(4);
  });
  it("та же цель не в Упор — обычный залп: лучший + 1", async () => {
    const weapon = weaponFor({ damage: "1d10+5", weaponProps: [{ key: "twinLinked" }], magazineCur: 24, rof_semi: 3 });
    const actor = actorFor({ items: [weapon] });
    setTargets([{ id: "t", name: "Цель", type: "character", system: { conditions: { stunned: true } } }]);
    captured.dice = [15, 16, 5, 5, 5, 5, 5, 5, 5, 5];
    await _executeAttackRoll(actor, weapon, "bs", 45, "semi", null, {});
    expect(card()).toContain("оба успешны: +1 попадание");
    expect(applyButtons()).toBe(3);
  });
});
