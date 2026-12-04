// test/rules/crit-penalties.test.mjs — временные штрафы Критических Эффектов (core-14 п.1–2).
import { describe, it, expect } from "vitest";
import { CRITICAL_TABLES } from "../../critical-tables.mjs";
import { parseCritPenalties, critPenaltyApplies, critPenaltyTotal, critPenaltiesAfterTurn, critSpdEffect, CRIT_STATE_SCOPES, critStateActive } from "../../module/rules/crit-penalties.mjs";

const allRows = () => {
  const out = [];
  const walk = (o, path) => {
    if (Array.isArray(o) && o.length === 2 && typeof o[1] === "string") return out.push({ path, text: o[1] });
    if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, `${path}/${k}`);
  };
  walk(CRITICAL_TABLES, "");
  return out;
};

describe("разбор по всей таблице", () => {
  const hits = allRows().map(r => ({ ...r, p: parseCritPenalties(r.text) })).filter(r => r.p.length);
  it("ровно 11 строк дают штраф к тестам и 13 — к скорости (сверенный список)", () => {
    const tests = hits.filter(r => r.p.some(p => !String(p.scope).startsWith("spd") && !CRIT_STATE_SCOPES.includes(p.scope)));
    const spd = hits.filter(r => r.p.some(p => String(p.scope).startsWith("spd")));
    expect(tests.length).toBe(11);
    expect(spd.map(r => r.path).sort()).toEqual(["/blast/leg/3", "/chemical/leg/3", "/chemical/torso/1", "/energy/leg/2",
      "/energy/leg/3", "/energy/leg/4", "/energy/leg/5", "/impact/head/6", "/impact/leg/1", "/impact/leg/4",
      "/impact/leg/5", "/rending/leg/3", "/rending/leg/5"]);
  });
  it("скорость: часы кубиком, «до медпомощи», «SPD до 1», Усталость за Бег у chemical/leg/4", () => {
    const row = p => hits.find(r => r.path === p).p.find(x => String(x.scope).startsWith("spd"));
    expect(row("/impact/head/6")).toMatchObject({ scope: "spdHalf", hoursFormula: "1d10" });
    expect(row("/rending/leg/3")).toMatchObject({ scope: "spdHalf", untilHealed: true, firstAidClears: true });
    expect(row("/impact/leg/4")).toMatchObject({ scope: "spdOne", untilHealed: true });
    expect(row("/chemical/leg/3")).toMatchObject({ formula: "1d5", runFatigue: true });
    expect(row("/energy/leg/2").runFatigue).toBeUndefined();
  });
  it("impact/head/2: −10 к P и I на 1d5", () => {
    const p = parseCritPenalties("Цель получает штраф –10 на все тесты P и I на 1d5 раундов.")[0];
    expect(p).toMatchObject({ scope: ["per", "int"], value: -10, formula: "1d5" });
  });
  it("chemical/arm/4: −20 этой рукой на 1 час, снимается Первой Помощью", () => {
    const p = parseCritPenalties("штраф –20 на все тесты с использованием этой руки на 1 час, или пока не получит Первую Помощь.")[0];
    expect(p).toMatchObject({ scope: "arm", value: -20, hours: 1, firstAidClears: true });
  });
});

describe("кого задевает", () => {
  it("энергия по голове: все тесты, кроме T", () => {
    expect(critPenaltyApplies({ scope: "allExceptT" }, { char: "ag" })).toBe(true);
    expect(critPenaltyApplies({ scope: "allExceptT" }, { char: "t" })).toBe(false);
  });
  it("рука: только атака оружием в этой руке", () => {
    const p = { scope: "arm", side: "right" };
    expect(critPenaltyApplies(p, { kind: "attack" }, "right")).toBe(true);
    expect(critPenaltyApplies(p, { kind: "attack" }, "left")).toBe(false);
    expect(critPenaltyApplies(p, { kind: "skill", char: "ws" }, "right")).toBe(false);
  });
  it("сумма по действующим записям; срок по часам истёк — не считается", () => {
    const a = { flags: { "warhammer-dbc": { critPenalties: [
      { scope: ["per"], value: -10, turnsLeft: 2 }, { scope: "all", value: -5, until: 100 }] } } };
    expect(critPenaltyTotal(a, { char: "per" }, null, 50)).toBe(-15);
    expect(critPenaltyTotal(a, { char: "per" }, null, 150)).toBe(-10);
  });
});

describe("срок в Ходах", () => {
  it("конец Хода: −1, на нуле снимается; по часам не трогает", () => {
    expect(critPenaltiesAfterTurn([{ turnsLeft: 2 }, { turnsLeft: 1 }, { until: 9 }]))
      .toEqual([{ turnsLeft: 1 }, { until: 9 }]);
    expect(critPenaltiesAfterTurn([{ until: 9 }])).toBe(null);
  });
});

// ── core-14 п.3–7: прочие кнопки крита — сверенный список строк таблицы ──────
import { parseCritHalfAction, parseCritNoRun, parseCritBlindTest, parseCritSenseLoss, parseCritSplash } from "../../module/rules/crit-penalties.mjs";

describe("прочие исходы крита по всей таблице", () => {
  const hitsOf = fn => allRows().map(r => [r.path, fn(r.text)]).filter(h => h[1]);
  it("«только Полудействие»: 7 строк, у blast/leg/2 — 1d5 Ходов", () => {
    const h = hitsOf(parseCritHalfAction);
    expect(h.map(x => x[0]).sort()).toEqual(["/blast/head/0", "/blast/leg/1", "/blast/torso/5", "/energy/arm/4",
      "/energy/torso/0", "/energy/torso/3", "/impact/torso/0"]);
    expect(Object.fromEntries(h)["/blast/leg/1"]).toBe("1d5");
  });
  it("запрет Бега и Натиска: energy/leg/1 на 2 Раунда, chemical/leg/2 — тестом T+0 с Усталостью на 3+ Провала", () => {
    const h = Object.fromEntries(hitsOf(parseCritNoRun));
    expect(Object.keys(h).sort()).toEqual(["/chemical/leg/1", "/energy/leg/0"]);
    expect(h["/energy/leg/0"]).toEqual({ turns: 2, test: null });
    expect(h["/chemical/leg/1"].test).toEqual({ char: "t", mod: 0, fatigueDof: 3 });
  });
  it("тест T+10 на Ослепление — одна строка; «зрения и слуха» — blast/head/2 на 1 Раунд", () => {
    expect(hitsOf(parseCritBlindTest).map(x => x[0])).toEqual(["/chemical/head/1"]);
    expect(hitsOf(parseCritSenseLoss)).toEqual([["/blast/head/1", 1]]);
  });
  it("брызги A+0: три строки, у «поблизости» радиус по решению ГМа", () => {
    const h = Object.fromEntries(hitsOf(parseCritSplash));
    expect(h["/impact/head/8"]).toEqual({ radius: "4", gmRadius: false });
    expect(h["/rending/head/9"]).toEqual({ radius: "4", gmRadius: true });
    expect(h["/blast/torso/9"]).toEqual({ radius: "1d10", gmRadius: false });
  });
});

describe("скорость после крита (core-14 п.8)", () => {
  const a = list => ({ flags: { "warhammer-dbc": { critPenalties: list } } });
  it("«до медпомощи» держится без срока и не тикает Ходами; «вдвое» дважды — не четверть", () => {
    const list = [{ scope: "spdHalf", untilHealed: true, turnsLeft: 0, until: 0 }, { scope: "spdHalf", turnsLeft: 2 }];
    expect(critSpdEffect(a(list), 0)).toMatchObject({ half: true, one: false, minus: 0 });
    const next = critPenaltiesAfterTurn(list);
    expect(next.find(p => p.untilHealed)).toBeTruthy();
    expect(critPenaltyApplies(list[0], { char: "ag" })).toBe(false);   // в Порог тестов не идёт
  });
});

// Ревью core-14: срок в Раундах — до конца Хода наложившего; «этой рукой» без назначенной руки.
import { critPenaltiesApplierSweep } from "../../module/rules/crit-penalties.mjs";
describe("срок по Ходу наложившего", () => {
  it("1 Раунд, крит в Ход атакующего (Раунд 3) — снят в конце его Хода в Раунде 4, не раньше", () => {
    const list = [{ id: "a", turnsLeft: 1, appliedBy: "atk", appliedRound: 3 }, { id: "b", turnsLeft: 2 }];
    expect(critPenaltiesApplierSweep(list, { endedId: "atk", round: 3 })).toBeNull();
    expect(critPenaltiesApplierSweep(list, { endedId: "other", round: 4 })).toBeNull();
    expect(critPenaltiesApplierSweep(list, { endedId: "atk", round: 4 }).map(p => p.id)).toEqual(["b"]);
  });
  it("Ход носителя записи с наложившим не трогает", () => {
    expect(critPenaltiesAfterTurn([{ id: "a", turnsLeft: 1, appliedBy: "atk", appliedRound: 3 }])).toBeNull();
  });
  it("«этой рукой»: оружие без назначенной руки и Парирование — тоже", () => {
    const p = { scope: "arm", side: "right" };
    expect(critPenaltyApplies(p, { kind: "attack" }, null)).toBe(true);
    // Настоящий сбор Парирования (combat/defense.mjs): { kind:"skill", skill:"parry", char:"ws" }, без оружия.
    expect(critPenaltyApplies(p, { kind: "skill", skill: "parry", char: "ws" }, null)).toBe(true);
    expect(critPenaltyApplies(p, { kind: "skill", skill: "dodge", char: "ag" }, null)).toBe(false);
  });
});

import "../support/foundry-stub.mjs";
import { collectTestMods } from "../../module/rules/roll-mods.mjs";
describe("Порог теста", () => {
  it("штраф крита к P попадает в сбор модификаторов теста P и не попадает в тест A", () => {
    const actor = { type: "character", name: "Раненый", items: [], effects: [],
      system: { characteristics: { per: { total: 40 }, ag: { total: 40 } }, conditions: {}, fatigue: { value: 0 } },
      flags: { "warhammer-dbc": { critPenalties: [{ scope: ["per"], value: -20, turnsLeft: 2 }] } },
      getFlag(ns, k) { return this.flags[ns]?.[k]; } };
    expect(collectTestMods(actor, { kind: "skill", char: "per" }).total).toBe(-20);
    expect(collectTestMods(actor, { kind: "skill", char: "ag" }).total).toBe(0);
  });
});

describe("состояния крита (Разобрать core-14)", () => {
  const hitsOf = scope => allRows().filter(r => parseCritPenalties(r.text).some(p => p.scope === scope)).map(r => r.path);
  it("по строке на каждое: chemical/head/3, chemical/torso/3, chemical/leg/3", () => {
    expect(hitsOf("mute")).toEqual(["/chemical/head/2"]);
    expect(hitsOf("noAim")).toEqual(["/chemical/torso/2"]);
    expect(hitsOf("allDifficult")).toEqual(["/chemical/leg/2"]);
  });
  it("к Порогу тестов не прибавляются; срок читается", () => {
    expect(critPenaltyApplies({ scope: "noAim" }, { char: "bs", kind: "attack" })).toBe(false);
    const a = { flags: { "warhammer-dbc": { critPenalties: [{ scope: "noAim", turnsLeft: 2 }] } } };
    expect(critStateActive(a, "noAim", 0)).toBe(true);
    expect(critStateActive(a, "mute", 0)).toBe(false);
  });
});

describe("перелом: «до лечения» сохраняется в записи (QA прогон 30)", () => {
  it("impact/leg/5 несёт careOnly — панель пишет «до лечения»", () => {
    const p = parseCritPenalties("Удар ломает ногу. Цель Оглушена на 1 Раунд, ее SPD уменьшается до 1, пока перелом не будет вылечен, и ее сбивает с ног.")[0];
    expect(p).toMatchObject({ scope: "spdOne", untilHealed: true, careOnly: true, firstAidClears: false });
  });
});
