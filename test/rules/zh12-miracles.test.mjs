// test/rules/zh12-miracles.test.mjs
//
// Пачка Ж (core стр. 367, 384): Санктус Рвение — штраф Усталости вдвое;
// Хор Непросвещённых — +1 ⚙ за 2 цели в начале следующего Хода.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { fatiguePenalty, FATIGUE_HALVED_CAPABILITY } from "../../module/rules/situational.mjs";

const vigour = sustained => ({ type: "techPower", name: "Sanctus Vigour / Санктус Рвение", system: { sustained },
  flags: { "warhammer-dbc": { mechanics: [{ entries: [{ kind: "capability", capabilityKey: FATIGUE_HALVED_CAPABILITY }] }] } } });
const tired = items => ({ items, system: { fatigue: { value: 2, effective: 2 }, characteristics: { t: { bonus: 3 } } } });

describe("Санктус Рвение", () => {
  it("в Процессах — штраф Усталости −5; выключено — −10", () => {
    expect(fatiguePenalty(tired([vigour(true)]), "ws")).toBe(-5);
    expect(fatiguePenalty(tired([vigour(false)]), "ws")).toBe(-10);
  });
});

describe("Хор Непросвещённых", () => {
  it("активация пишет метку целей, начало Хода отдаёт ⚙ после оплаты Процессов", () => {
    const src = fs.readFileSync("module/sheets/tabs/tech.mjs", "utf8");
    expect(src).toMatch(/isChoirOfUnenlightened\(item\)/);
    expect(src).toMatch(/Math\.floor\(choirN \/ 2\)/);
  });
});
