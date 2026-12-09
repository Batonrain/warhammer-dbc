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

describe("Демонические Свойства: таблицы выбирает создатель (п.3.1)", async () => {
  const { generateDemonProperties } = await import("../../module/apps/demon-weapon-forge.mjs");
  const { demonTableChoiceError, demonPropertyRow } = await import("../../module/constants/demon-weapon.mjs");
  const seq = vals => { const q = [...vals]; return async () => q.shift(); };

  it("правило выбора: только Неделимый и Бог демона, хотя бы одно по Богу", () => {
    expect(demonTableChoiceError(["undivided", "khorne"], "khorne")).toBe("");
    expect(demonTableChoiceError(["undivided", "undivided"], "khorne")).toMatch(/хотя бы одно/);
    expect(demonTableChoiceError(["nurgle"], "khorne")).toMatch(/только/);
    expect(demonTableChoiceError(["undivided"], "undivided")).toBe("");
  });

  it("броски по выбранным таблицам, повтор перебрасывается, сдвиг ±Inf применяется к одному", async () => {
    const r1 = demonPropertyRow("undivided", 10).name;
    const props = await generateDemonProperties({
      count: 2, god: "khorne", demonInf: 15,
      chooseTables: async () => ["khorne", "undivided"],
      chooseAdjust: async () => ({ index: 1, adj: 15 }),
      rollFn: seq([50, 10])
    });
    expect(props.map(p => p.god)).toEqual(["khorne", "undivided"]);
    expect(props[1]).toMatchObject({ roll: 10, adj: 15, total: 25 });
    expect(props[1].name).toBe(demonPropertyRow("undivided", 10, 15).name);
    expect(r1).toBeTruthy();
  });

  it("повтор свойства перебрасывается", async () => {
    const props = await generateDemonProperties({
      count: 2, god: "undivided", chooseTables: async () => ["undivided", "undivided"],
      chooseAdjust: async () => null, rollFn: seq([10, 10, 90])
    });
    expect(props[0].name).not.toBe(props[1].name);
    expect(props[1].roll).toBe(90);
  });

  it("отмена выбора таблиц — ничего не создаётся", async () => {
    expect(await generateDemonProperties({ count: 1, god: "khorne", chooseTables: async () => null })).toBeNull();
  });
});

describe("правки по ревью Кузницы Душ", async () => {
  const { defileRitualFor } = await import("../../module/apps/veil.mjs");
  it("Особенность (толкование): экзотика −20 и ксено −30 → −30; Высокотехнологичное отдельно", () => {
    expect(vesselResonanceTotal(on("exotic", "xeno"))).toBe(-30);
    expect(vesselResonanceTotal(on("hitech", "xeno"))).toBe(-40);
  });
  it("Легенда — одно наибольшее на природу, и штраф той же природы тоже (стр. 431, справка core-9)", () => {
    expect(vesselResonanceTotal(on("resonFriend", "resonEnemy"))).toBe(20);
    expect(vesselResonanceTotal(on("underTen", "neverBlood"))).toBe(-20);
  });
  it("Дизайн — всё складывается (стр. 431: «Все эти бонусы складываются»)", () => {
    expect(vesselResonanceTotal(on("dedEnemy", "dedEmperor"))).toBe(-50);
    expect(vesselResonanceTotal(on("remainsFr", "remainsEn", "trueName"))).toBe(20);
  });
  it("итог ритуала — только для своего сосуда", () => {
    expect(defileRitualFor({ uuid: "A", dos: 1 }, "B")).toBeNull();
    expect(defileRitualFor({ uuid: "A", dos: 1 }, "A")).toEqual({ uuid: "A", dos: 1 });
    expect(defileRitualFor(null, "A")).toBeNull();
  });
});
