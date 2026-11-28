// test/apps/demon-weapon-forge.test.mjs
//
// core-8 п.3.2–3.5 (Демоническое оружие, стр. 429–431):
//  3.2 Связывание не больше Успехов Ритуала Создания;
//  3.3 резонанс сосуда — внутри одной природы только наибольший бонус;
//  3.4 провал Ритуала Создания — Отвращение Варпа по-настоящему, +10 за Провал;
//  3.5 демоническое оружие не тратит стандартные боеприпасы.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { beforeEach, describe, it, expect } from "vitest";
import { vesselResonanceTotal } from "../../module/constants/demon-weapon.mjs";
import { defileBinding } from "../../module/apps/veil.mjs";
import { rollWarpAversion } from "../../module/apps/ritual-cast.mjs";
import { ammoIsFree } from "../../module/rules/ammo-free.mjs";

beforeEach(() => { resetCaptured(); });
const on = (...keys) => k => keys.includes(k);

describe("резонанс сосуда", () => {
  it("оборванные жизни не складываются — берётся наибольший", () => {
    expect(vesselResonanceTotal(on("thousands", "hundreds"))).toBe(20);
  });
  it("разные природы складываются: Оружие Наследия + резонанс с Богом", () => {
    expect(vesselResonanceTotal(on("legacyFriend", "resonFriend"))).toBe(50);
  });
  it("строки без природы — каждая сама по себе", () => {
    expect(vesselResonanceTotal(on("melee", "primitive", "banished"))).toBe(30);
  });
});

describe("Связывание не больше Успехов", () => {
  it("5 при 3 Успехах — 3; без броска — как заказано", () => {
    expect(defileBinding(5, 3)).toBe(3);
    expect(defileBinding(2, 4)).toBe(2);
    expect(defileBinding(5, undefined)).toBe(5);
  });
});

describe("провал Ритуала Создания: Отвращение Варпа", () => {
  it("3 Провала → +20; 50+20 = 70 Насмешка с кнопкой Порчи Ритуалисту", async () => {
    captured.dice = [50];
    const res = await rollWarpAversion({ failures: 3, perFail: 10, actor: { uuid: "Actor.r", name: "Кузнец" } });
    expect(res.html).toContain("50 +20 = <b>70</b>");
    expect(res.html).toContain("Насмешка");
    expect(res.html).toContain('data-actor-uuid="Actor.r"');
  });
});

describe("боеприпасы", () => {
  it("демоническое оружие не тратит патроны, обычное — тратит", () => {
    expect(ammoIsFree({ system: { daemonWeapon: { bound: true } } }, null)).toBe(true);
    expect(ammoIsFree({ system: { daemonWeapon: { bound: false } } }, null)).toBe(false);
  });
});
