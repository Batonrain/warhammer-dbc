// test/rules/heavy-body.test.mjs
//
// Тяжёлое тело (module/rules/heavy-body.mjs): Тело Из Плотеметалла
// (Облитератор) и Громыхающий Гигант (Секутор) — без Бега и Прыжков, Натиск
// не дальше Полного Движения, Облитератор не носит брони; Расчленитель снимает
// ограничение Бега и Натиска. Черты — настоящие документы packs-src.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import {
  heavyBodyOf, heavyBodyLimitsRun, heavyBodyMovementCap, heavyBodyMoveBan, heavyBodyArmourBan, heavyBodyTurnCap
} from "../../module/rules/heavy-body.mjs";
import { pathBudget, pathLimitMessage } from "../../module/rules/movement-path.mjs";
import { pathCeilingOf } from "../../module/combat/path-limit.mjs";
import { prepareMovementDerived } from "../../module/rules/character/movement.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";
import { ACTIVATED_FLAG } from "../../module/rules/item-activation.mjs";
import fs from "node:fs";
import path from "node:path";

const NS = "warhammer-dbc";
const FLESHMETAL = packDocById("packs-src/traits/Элитные_архетипы/Облитератор", "IN7kanX4lipRnZ9J");
const LUMBERING = (() => {
  const dir = path.resolve(import.meta.dirname, "../../packs-src/traits/Элитные_архетипы/Секутор");
  const f = fs.readdirSync(dir).find(n => n.startsWith("Lumbering_Giant"));
  return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
})();

let seq = 0;
const itemOf = (doc, flags = {}) => {
  const fl = { ...(doc.flags ?? {}), [NS]: { ...(doc.flags?.[NS] ?? {}), ...flags } };
  return { id: `i${++seq}`, type: doc.type, name: doc.name, system: { ...(doc.system ?? {}) }, flags: fl,
    getFlag: (s, k) => fl[s]?.[k] };
};
const actorOf = items => ({ items });

describe("Черта тяжёлого тела", () => {
  it("опознаёт Облитератора и Секутора, Талант Fleshmetal — нет", () => {
    expect(heavyBodyOf(actorOf([itemOf(FLESHMETAL)]))?.label).toBe("Тело Из Плотеметалла");
    expect(heavyBodyOf(actorOf([itemOf(LUMBERING)]))?.label).toBe("Громыхающий Гигант");
    expect(heavyBodyOf(actorOf([itemOf({ type: "talent", name: "Fleshmetal / Плотеметалл" })]))).toBeNull();
  });

  it("Облитератор: Натиск и Бег урезаны до Полного Движения", () => {
    expect(heavyBodyMovementCap({ halfMove: 4, move: 8, charge: 12, run: 24 }, heavyBodyOf(actorOf([itemOf(FLESHMETAL)]))))
      .toEqual({ halfMove: 4, move: 8, charge: 8, run: 8 });
  });

  // Книга, стр. 114: Гигант «не может совершать Бег, Прыжки или движение на
  // более SPD×3 в Ход» — Натиск (SPD×3) разрешён целиком.
  it("Громыхающий Гигант: Натиск SPD×3 не урезан, ничего сверх SPD×3", () => {
    const giant = heavyBodyOf(actorOf([itemOf(LUMBERING)]));
    expect(heavyBodyMovementCap({ halfMove: 4, move: 8, charge: 12, run: 24 }, giant))
      .toEqual({ halfMove: 4, move: 8, charge: 12, run: 12 });
    // Запредельная Скорость подняла бы Натиск до Бега — у Гиганта всё равно SPD×3.
    expect(heavyBodyMovementCap({ halfMove: 4, move: 8, charge: 24, run: 24 }, giant).charge).toBe(12);
  });

  it("Гигант с множителем Черты: потолок — настоящий SPD×3, а не Полудвижение×3 (аудит 24)", () => {
    const giant = heavyBodyOf(actorOf([itemOf(LUMBERING)]));
    // Почитатели Танца: Полудвижение уже SPD×2 = 8 при SPD 4.
    expect(heavyBodyMovementCap({ halfMove: 8, move: 16, charge: 24, run: 48, spd: 4 }, giant).run).toBe(12);
    expect(heavyBodyTurnCap({ items: [itemOf(LUMBERING)], system: { movement: { halfMove: 8, spdNow: 4 } } })).toBe(12);
  });

  it("Громыхающий Гигант: сумма движения за Ход не больше SPD×3", () => {
    const mk = items => ({ items, system: { movement: { halfMove: 4 } } });
    const giant = mk([itemOf(LUMBERING)]);
    expect(heavyBodyTurnCap(giant)).toBe(12);
    // Полудвижение + Натиск объявлены (16 м), но путь за Ход — не больше 12.
    const allowance = { total: 16, entries: [{ kind: "half", meters: 4 }, { kind: "charge", meters: 12 }] };
    const b = pathBudget({ allowance, ceiling: heavyBodyTurnCap(giant) });
    expect(b.limit).toBe(12);
    expect(b.capped).toBe(true);
    expect(pathLimitMessage("Секутор", { ...b, used: 12, step: 2, remaining: 0, ceilingLabel: "Громыхающий Гигант: всего" }))
      .toContain("Громыхающий Гигант");
    // Облитератору и обычному персонажу общий потолок за Ход не ставится.
    expect(heavyBodyTurnCap(mk([itemOf(FLESHMETAL)]))).toBeNull();
    expect(heavyBodyTurnCap(mk([]))).toBeNull();
    // Лимит пути токена берёт этот потолок (и в полёте — «любыми способами»).
    expect(pathCeilingOf(giant)).toEqual({ ceiling: 12, label: "Громыхающий Гигант: всего" });
    expect(pathCeilingOf({ ...giant, system: { movement: { halfMove: 4, altitude: "high" } } }).ceiling).toBe(12);
    expect(pathCeilingOf(mk([])).ceiling).toBe(Infinity);
  });

  it("Бег и Прыжок запрещены; Расчленитель снимает запрет Бега, но не Прыжков", () => {
    const obl = actorOf([itemOf(FLESHMETAL)]);
    expect(heavyBodyMoveBan(obl, "run")).toContain("Бег");
    expect(heavyBodyMoveBan(obl, "jump")).toContain("Прыжки");
    const mut = itemOf({ type: "talent", name: "Mutilator / Расчленитель" }, { [ACTIVATED_FLAG]: { label: "Расчленитель" } });
    const raging = actorOf([itemOf(FLESHMETAL), mut]);
    expect(heavyBodyLimitsRun(raging)).toBe(false);
    expect(heavyBodyMoveBan(raging, "run")).toBe("");
    expect(heavyBodyMoveBan(raging, "jump")).toContain("Прыжки");
    expect(heavyBodyMoveBan(actorOf([itemOf(LUMBERING)]), "run")).toContain("Громыхающий Гигант");
    expect(heavyBodyMoveBan(actorOf([]), "run")).toBe("");
  });

  it("Облитератор не надевает броню, кроме поглощённой Самоперековыванием; Секутор — надевает", () => {
    const armour = itemOf({ type: "armor", name: "Броня" });
    const absorbed = itemOf({ type: "armor", name: "Броня" }, { livingArsenal: true });
    expect(heavyBodyArmourBan(actorOf([itemOf(FLESHMETAL)]), armour)).toContain("броню носить нельзя");
    expect(heavyBodyArmourBan(actorOf([itemOf(FLESHMETAL)]), absorbed)).toBe("");
    expect(heavyBodyArmourBan(actorOf([itemOf(LUMBERING)]), armour)).toBe("");
  });

  it("лист: у Облитератора Натиск и Бег равны Полному Движению", () => {
    const run = items => {
      const system = new ACTOR_DATA_MODELS.character({}).toObject();
      const a = { items, system, flags: {}, getFlag: () => undefined };
      prepareMovementDerived(a, system, { chars: system.characteristics, agBonus: 4, traitSizeMod: 0, traitSizeModNoSpd: 0, traitSpeedMod: 0 });
      return system.movement;
    };
    const plain = run([]);
    expect(plain.charge).toBeGreaterThan(plain.move);
    const obl = run([itemOf(FLESHMETAL)]);
    expect(obl.charge).toBe(obl.move);
    expect(obl.run).toBe(obl.move);
    const giant = run([itemOf(LUMBERING)]);
    expect(giant.charge).toBe(giant.halfMove * 3);
    expect(giant.charge).toBeGreaterThan(giant.move);
  });
});

// 596-r1: Облитератор не берёт обычное оружие и инструменты — только ассимилированное и встроенное.
import { heavyBodyGearBan } from "../../module/rules/heavy-body.mjs";
describe("Тело Из Плотеметалла: оружие и инструменты", () => {
  const obl = { items: [{ type: "trait", name: "Fleshmetal Body / Тело Из Плотеметалла" }] };
  const w = (flags = {}, type = "weapon") => ({ type, name: "Болтер", flags: { "warhammer-dbc": flags } });
  it("обычное оружие и инструмент — запрет; ассимилированное и встроенное — можно", () => {
    expect(heavyBodyGearBan(obl, w())).toContain("ассимилированное");
    expect(heavyBodyGearBan(obl, w({}, "tool"))).toContain("инструмент");
    expect(heavyBodyGearBan(obl, w({ livingArsenal: true }))).toBe("");
    expect(heavyBodyGearBan(obl, w({ integralAttack: true }))).toBe("");
  });
  it("без Черты — без ограничений", () => {
    expect(heavyBodyGearBan({ items: [] }, w())).toBe("");
  });
});
