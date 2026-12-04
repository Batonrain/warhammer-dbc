// test/rules/wall-pass.test.mjs
//
// Группа «Стены» (справка Аудита; решение Сергея 01.12): проход и зрение
// сквозь стены сцены; освящённые/психические преграды не проходятся.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { wallPassSource, seeThroughRange, sacredWallOnPath, WALL_PASS_ACTION, SACRED_WALL_FLAG, SEE_THROUGH_MODE }
  from "../../module/rules/wall-pass.mjs";

const item = (type, name, system = {}) => ({ type, name, system });
const actor = (items = [], flags = {}) => ({ items, flags: { "warhammer-dbc": flags }, getFlag: (s, k) => flags[k] });
const incorporealTrait = item("trait", "Incorporeal / Бестелесный");
incorporealTrait.flags = { "warhammer-dbc": { mechanics: [{ entries: [{ kind: "capability", capabilityKey: "plane.incorporeal" }] }] } };

describe("кто проходит сквозь стены", () => {
  it("Бестелесный — да; Фаза выключила — нет", () => {
    expect(wallPassSource(actor([incorporealTrait]))).toBe("Бестелесность");
    expect(wallPassSource(actor([incorporealTrait], { planeToggled: true }))).toBe("");
  });
  it("Ключ от Всех Дверей — только пока поддерживается", () => {
    expect(wallPassSource(actor([item("psychicPower", "Key To All Doors / Ключ от Всех Дверей", { isSustained: true })]))).toBe("Ключ от Всех Дверей");
    expect(wallPassSource(actor([item("psychicPower", "Key To All Doors / Ключ от Всех Дверей")]))).toBe("");
  });
  it("Псалом Открытых Врат — пока действует (isItemActive)", () => {
    const psalm = item("techPower", "Psalm of the Opened Gates / Псалом Открытых Врат");
    expect(wallPassSource(actor([psalm]))).toBe("");
    expect(wallPassSource(actor([psalm]), () => true)).toBe("Псалом Открытых Врат");
  });
  it("обычный персонаж — нет", () => {
    expect(wallPassSource(actor([item("trait", "Flyer / Летун")]))).toBe("");
  });
});

describe("зрение сквозь стены", () => {
  it("Взор сквозь Преграды (X) — X; Сонар — 30; Душевидец — 10; берётся наибольшая", () => {
    expect(seeThroughRange(actor([item("trait", "Sight Beyond Barriers / Взор сквозь Преграды (X)", { rating: 45 })]))).toBe(45);
    expect(seeThroughRange(actor([item("trait", "Sonar Sense / Сонарное Чувство")]))).toBe(30);
    expect(seeThroughRange(actor([item("mutation", "Soul-Seer / Душевидец")]))).toBe(10);
    expect(seeThroughRange(actor([item("mutation", "Soul-Seer / Душевидец"), item("trait", "Sonar Sense / Сонарное Чувство")]))).toBe(30);
    expect(seeThroughRange(actor([]))).toBe(0);
  });
  it("Истинное Зрение — PR×10, только пока поддерживается", () => {
    expect(seeThroughRange(actor([item("psychicPower", "True Sight / Истинное Зрение", { isSustained: true, sustainedEpr: 4 })]))).toBe(40);
    expect(seeThroughRange(actor([item("psychicPower", "True Sight / Истинное Зрение", { sustainedEpr: 4 })]))).toBe(0);
  });
});

describe("освящённая преграда на пути", () => {
  const walls = [{ id: "w1", c: [100, 0, 100, 200], sacred: true }, { id: "w2", c: [300, 0, 300, 200], sacred: false }];
  it("путь через освящённую стену — найдена; через обычную — нет", () => {
    expect(sacredWallOnPath([{ x: 50, y: 100 }, { x: 150, y: 100 }], walls)?.id).toBe("w1");
    expect(sacredWallOnPath([{ x: 250, y: 100 }, { x: 350, y: 100 }], walls)).toBeNull();
    expect(sacredWallOnPath([{ x: 50, y: 300 }, { x: 150, y: 300 }], walls)).toBeNull();
  });
  it("ключи способа движения, пометки стены и режима зрения — подключены в игре", () => {
    const src = fs.readFileSync("module/combat/wall-pass.mjs", "utf8");
    expect(src).toMatch(/actions\[WALL_PASS_ACTION\] = \{/);
    expect(src).toMatch(/walls: null/);
    expect(src).toMatch(/CONFIG\.Canvas\.detectionModes\[SEE_THROUGH_MODE\]/);
    expect(src).toMatch(/SACRED_WALL_FLAG/);
    expect([WALL_PASS_ACTION, SACRED_WALL_FLAG, SEE_THROUGH_MODE].every(Boolean)).toBe(true);
  });
});

// ── Возврат координатора 01.12 (книга стр. 108, 301, 377, 433) ──────────────
import { wallPassInfo, barrierOnPath, wallsCrossed, cutWallPlan, WARP_WALL_FLAG } from "../../module/rules/wall-pass.mjs";
import { psyTimedState } from "../../module/rules/psy-duration.mjs";
import { isTempGrantExpired } from "../../module/rules/temp-grant.mjs";

describe("у каждого источника свои преграды и свой след", () => {
  const key = actor([item("psychicPower", "Key To All Doors / Ключ от Всех Дверей", { isSustained: true })]);
  const psalm = actor([item("techPower", "Psalm of the Opened Gates / Псалом Открытых Врат")]);
  it("Ключ — останавливает освящённая преграда, оставляет дыру", () => {
    expect(wallPassInfo(key)).toMatchObject({ blockedBy: SACRED_WALL_FLAG, leaves: "hole" });
  });
  it("Бестелесный — только Золотая Стена, следа нет", () => {
    expect(wallPassInfo(actor([incorporealTrait]))).toMatchObject({ blockedBy: WARP_WALL_FLAG, leaves: null });
  });
  it("Псалом — ничем не останавливается, оставляет дверь", () => {
    expect(wallPassInfo(psalm, () => true)).toMatchObject({ blockedBy: null, leaves: "door" });
  });
  it("преграда на пути — только с пометкой своего источника", () => {
    const walls = [{ id: "s", c: [100, 0, 100, 200], flags: { [SACRED_WALL_FLAG]: true } }];
    const path = [{ x: 50, y: 100 }, { x: 150, y: 100 }];
    expect(barrierOnPath(path, walls, SACRED_WALL_FLAG)?.id).toBe("s");
    expect(barrierOnPath(path, walls, WARP_WALL_FLAG)).toBeNull();
    expect(barrierOnPath(path, walls, null)).toBeNull();
  });
});

describe("проём в стене", () => {
  it("точка пересечения пути и стены", () => {
    const [hit] = wallsCrossed([{ x: 0, y: 50 }, { x: 200, y: 50 }], [{ id: "w", c: [100, 0, 100, 400] }]);
    expect(hit.point).toEqual({ x: 100, y: 50 });
  });
  it("разрез: два остатка и проём шириной с токен по центру прохода", () => {
    const plan = cutWallPlan([100, 0, 100, 400], { x: 100, y: 200 }, 100);
    expect(plan.pieces).toEqual([[100, 0, 100, 150], [100, 250, 100, 400]]);
    expect(plan.gap).toEqual([100, 150, 100, 250]);
  });
  it("стена короче проёма — остатков нет", () => {
    expect(cutWallPlan([0, 0, 50, 0], { x: 25, y: 0 }, 100).pieces).toEqual([]);
  });
});

describe("Псалом Открытых Врат — до конца Хода (стр. 377)", () => {
  it("в бою гаснет с наступлением следующего Хода, а не в начале следующего Хода жреца", () => {
    const st = psyTimedState({ amount: 1, unit: "turnEnd" }, { combat: { id: "c", round: 2, turn: 1 } });
    expect(isTempGrantExpired(st, { combat: { id: "c", round: 2, turn: 1 } })).toBe(false);
    expect(isTempGrantExpired(st, { combat: { id: "c", round: 2, turn: 2 } })).toBe(true);
    expect(isTempGrantExpired(st, { combat: { id: "c", round: 3, turn: 0 } })).toBe(true);
  });
  it("вне боя — до первого прохода сквозь стены, но не дольше минуты (замечание QA 01.12)", () => {
    const st = psyTimedState({ amount: 1, unit: "turnEnd" }, { worldTime: 100 });
    expect(st).toMatchObject({ unit: "worldTime", untilMove: true, expiresAt: 160 });
    expect(isTempGrantExpired(st, { worldTime: 130 })).toBe(false);
    expect(isTempGrantExpired(st, { worldTime: 161 })).toBe(true);
  });
  it("открытая дверь в Золотой Стене — проход, не преграда", () => {
    const path = [{ x: 0, y: 50 }, { x: 200, y: 50 }];
    const gold = { id: "g", c: [100, 0, 100, 100], flags: { [WARP_WALL_FLAG]: true } };
    expect(barrierOnPath(path, [gold], WARP_WALL_FLAG)?.id).toBe("g");
    expect(barrierOnPath(path, [{ ...gold, door: 1, open: true }], WARP_WALL_FLAG)).toBeNull();
    expect(barrierOnPath(path, [{ ...gold, door: 1, open: false }], WARP_WALL_FLAG)?.id).toBe("g");
  });
  it("в паке срок «turnEnd»", () => {
    const dir = "packs-src/tech-powers/ТЕХНОЧУДЕСА/КИБЕРТЕУРГИЯ/Киберпсалмы";
    const f = fs.readdirSync(dir).find(x => x.startsWith("Psalm_of_the_Opened"));
    expect(JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")).system).toMatchObject({ activeDuration: "1", activeUnit: "turnEnd" });
  });
});

describe("Взор сквозь Преграды — живой рейтинг (ревью 01.12)", () => {
  it("рейтинг формулой «perv» (Глаза Хаоса) — дальность = P, а не число в паке", () => {
    const trait = item("trait", "Sight Beyond Barriers / Взор сквозь Преграды (X)", { rating: 10 });
    trait.flags = { "warhammer-dbc": { ratingFormula: "perv" } };
    const a = { ...actor([trait]), system: { characteristics: { per: { total: 40, value: 40, bonus: 4 } } } };
    expect(seeThroughRange(a)).toBe(40);
  });
});

describe("проём после прохода — хук moveToken v14 (ревью 01.12, 2-й круг)", () => {
  it("четвёртый аргумент — User: сравнение по user.id; режем только пройденное", () => {
    const src = fs.readFileSync("module/combat/wall-pass.mjs", "utf8");
    expect(src).toMatch(/function onMoveToken\(tokenDoc, movement, _operation, user\)/);
    expect(src).toMatch(/user\?\.id !== game\.user\?\.id/);
    expect(src).toMatch(/pathSegments\(tokenDoc, movement, \{ passedOnly: true \}\)/);
  });
});
