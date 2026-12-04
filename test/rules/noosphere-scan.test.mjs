// test/rules/noosphere-scan.test.mjs
//
// Справка Аудита «Ноосферное Сканирование» (core стр. 368): «Раз в Раунд …
// персонаж может пройти тест Tech-Use(P)+0» — от Восприятия, только
// подключённым к Ноосфере, раз в Раунд в бою.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { NOOSCAN_CHAR, nooscanRoundKey, nooscanBlockReason } from "../../module/rules/noosphere-scan.mjs";

describe("Ноосферное Сканирование", () => {
  it("тест от Восприятия", () => {
    expect(NOOSCAN_CHAR).toBe("per");
  });
  it("не подключён — отказ; уже сканировал в этом Раунде боя — отказ; вне боя — можно", () => {
    const a = (connected, flag) => ({ system: { noosphereConnected: connected }, getFlag: () => flag });
    const combat = { id: "c1", round: 3, started: true };
    expect(nooscanBlockReason(a(false), combat)).toMatch(/не подключ/);
    expect(nooscanBlockReason(a(true, nooscanRoundKey(combat)), combat)).toMatch(/в этом Раунде/);
    expect(nooscanBlockReason(a(true, nooscanRoundKey({ id: "c1", round: 2 })), combat)).toBe("");
    expect(nooscanBlockReason(a(true, nooscanRoundKey(combat)), null)).toBe("");
  });
  it("лист и реактивный детект бросают от Восприятия; подпись на листе по книге", () => {
    expect(fs.readFileSync("module/sheets/tabs/tech.mjs", "utf8")).toMatch(/nooscanBlockReason\(actor/);
    expect(fs.readFileSync("module/combat/unseen-attack.mjs", "utf8")).toMatch(/techUse:\s*\{[^}]*char: "per"/);
    expect(fs.readFileSync("module/constants/tech.mjs", "utf8")).not.toMatch(/понять, кто подключён к Ноосфере \(полудействие\)/);
  });
});

import { nooscanSkillTotal } from "../../module/rules/noosphere-scan.mjs";
describe("Ноосферное Сканирование: порог от Восприятия (ревью 01.12)", () => {
  it("Int 50, Per 30, Технология Обучен (итог 50 от Int) — порог 30", () => {
    const a = { system: { characteristics: { int: { total: 50 }, per: { total: 30 } }, skills: { techUse: { total: 50 } } } };
    expect(nooscanSkillTotal(a)).toBe(30);
  });
  it("+10 от ранга сохраняется, нет навыка — Per−20", () => {
    expect(nooscanSkillTotal({ system: { characteristics: { int: { total: 40 }, per: { total: 35 } }, skills: { techUse: { total: 50 } } } })).toBe(45);
    expect(nooscanSkillTotal({ system: { characteristics: { int: { total: 40 }, per: { total: 35 } }, skills: {} } })).toBe(15);
  });
});

// ── Часть 2 (справка п.4, 6–8): Успехи, Инфо Шёпот, Цифровой Призрак, Инфо Бдение,
//    Инфо Парирование / Пиявка, Вокс Печать (core стр. 368, 384, 148).
import {
  nooscanDetectedDeg, nooscanResolve, hasActiveInfoVigil, infoVigilRules, hasInfoParry, hasInfoLeech,
  isInfoWhisper, isOpenChannelMiracle, knowsMiracle, infoLeechAmount, INFO_WHISPER_FLAG
} from "../../module/rules/noosphere-scan.mjs";

const tp = (name, extra = {}) => ({ type: "techPower", name, system: { sustained: false, ...extra } });

describe("Ноосферное Сканирование: Успехи и засечение конкретного чуда", () => {
  it("метка хранит Успехи; старое true — 1 Успех; нет метки — 0", () => {
    const a = v => ({ getFlag: () => v });
    expect(nooscanDetectedDeg(a(3))).toBe(3);
    expect(nooscanDetectedDeg(a(true))).toBe(1);
    expect(nooscanDetectedDeg(a(undefined))).toBe(0);
  });
  it("обычно хватает 1 Успеха; Инфо Шёпот X — нужно X+1; Цифровой Призрак вычитает Успехи", () => {
    expect(nooscanResolve({ success: true, deg: 1 })).toMatchObject({ detected: true, needed: 1, effective: 1 });
    expect(nooscanResolve({ success: true, deg: 2, whisper: 2 })).toMatchObject({ detected: false, needed: 3 });
    expect(nooscanResolve({ success: true, deg: 3, whisper: 2 })).toMatchObject({ detected: true });
    expect(nooscanResolve({ success: true, deg: 3, ghost: 2 })).toMatchObject({ detected: true, effective: 1 });
    expect(nooscanResolve({ success: true, deg: 2, ghost: 2 })).toMatchObject({ detected: false, effective: 0 });
    expect(nooscanResolve({ success: false, deg: 4 })).toMatchObject({ detected: false, effective: 0 });
  });
  it("Инфо Бдение — только пока в Процессах; даёт Преимущество только Сканированию", () => {
    expect(hasActiveInfoVigil({ items: [tp("Info Vigil / Инфо Бдение", { sustained: true })] })).toBe(true);
    expect(hasActiveInfoVigil({ items: [tp("Info Vigil / Инфо Бдение")] })).toBe(false);
    expect(infoVigilRules({ items: [tp("Info Vigil / Инфо Бдение")] })).toEqual([]);
    const [rule] = infoVigilRules({ items: [tp("Info Vigil / Инфо Бдение", { sustained: true })] });
    expect(rule.effects[0]).toMatchObject({ kind: "rollMode", target: "nooscan", mode: "keepBest", rolls: 2 });
  });
  it("Парирование и Пиявка — Техночудеса на листе; Шёпот и Вокс Печать — по имени", () => {
    expect(hasInfoParry({ items: [tp("Info Parry / Инфо Парирование")] })).toBe(true);
    expect(hasInfoParry({ items: [{ type: "talent", name: "Info Parry / Инфо Парирование" }] })).toBe(false);
    expect(hasInfoLeech({ items: [tp("Info Leech / Инфо Пиявка")] })).toBe(true);
    expect(isInfoWhisper(tp("Info Whisper / Инфо Шепот"))).toBe(true);
    expect(isOpenChannelMiracle(tp("Vox Seal / Вокс Печать"))).toBe(true);
    expect(isOpenChannelMiracle(tp("Vox Warding / Вокс Ограждение"))).toBe(false);
    expect(INFO_WHISPER_FLAG).toBeTruthy();
  });
  it("знает чудо — то же Техночудо есть на листе (по любой половине имени)", () => {
    const a = { items: [tp("Numerica Curse / Проклятие Нумерики")] };
    expect(knowsMiracle(a, "Numerica Curse / Проклятие Нумерики")).toBe(true);
    expect(knowsMiracle(a, "Numerica Curse")).toBe(true);
    expect(knowsMiracle(a, "Info Vigil / Инфо Бдение")).toBe(false);
  });
  it("Инфо Пиявка: 1 ⚙, на 5+ Успехов — 2", () => {
    expect(infoLeechAmount(1)).toBe(1);
    expect(infoLeechAmount(4)).toBe(1);
    expect(infoLeechAmount(5)).toBe(2);
  });
});

describe("Шестое Чувство не засекает чужие чудеса (ревью 01.12 п.6)", () => {
  it("Успехи Сканирования — своя метка nooscanDeg, метка засечения атак её не заменяет", () => {
    const flags = { unseenDetectedUntilNextTurn: 1 };
    expect(nooscanDetectedDeg({ getFlag: (s, k) => flags[k] })).toBe(0);
    flags.nooscanDeg = 2;
    expect(nooscanDetectedDeg({ getFlag: (s, k) => flags[k] })).toBe(2);
  });
});
