// test/rules/crit-penalties.test.mjs — временные штрафы Критических Эффектов (core-14 п.1–2).
import { describe, it, expect } from "vitest";
import { CRITICAL_TABLES } from "../../critical-tables.mjs";
import { parseCritPenalties, critPenaltyApplies, critPenaltyTotal, critPenaltiesAfterTurn } from "../../module/rules/crit-penalties.mjs";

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
  it("ровно 11 строк дают штраф (сверенный список)", () => {
    expect(hits.length).toBe(11);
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
