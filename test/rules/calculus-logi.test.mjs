// test/rules/calculus-logi.test.mjs
//
// Калькулюс Логи (Sahara 3-cc96, 596-r10): подсчёт токенов в поле зрения по
// отношению к персонажу; кнопка — запись kind:"script" Таланта через API mech2.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { countInSight, groupNames } from "../../module/rules/calculus-logi.mjs";

const grid = { size: 100, distance: 1 };
const tok = (id, x, { disposition = 1, hidden = false, name = id, rotation = 0, angle = 360, range = 0 } = {}) =>
  ({ id, name, x, y: 0, width: 1, height: 1, elevation: 0, disposition, hidden, rotation, sight: { range, angle } });

describe("countInSight", () => {
  const me = tok("me", 0, { range: 10 });
  it("делит на врагов, союзников и прочих; себя не считает", () => {
    const r = countInSight(me, [me, tok("a", 300), tok("e1", 500, { disposition: -1, name: "Культист" }),
      tok("e2", 600, { disposition: -1, name: "Культист" }), tok("n", 200, { disposition: 0 })], grid);
    expect(r.total).toBe(4);
    expect(r.ally.map(d => d.id)).toEqual(["a"]);
    expect(r.enemy.map(d => d.id)).toEqual(["e1", "e2"]);
    expect(r.neutral.map(d => d.id)).toEqual(["n"]);
    expect(groupNames(r.enemy)).toBe("Культист ×2");
  });
  it("дальше дальности зрения, скрытые ГМом и невидимые клиенту — не в счёт", () => {
    const r = countInSight(me, [tok("far", 1500, { disposition: -1 }), tok("hid", 300, { disposition: -1, hidden: true }),
      tok("wall", 400, { disposition: -1 })], grid, { visible: d => d.id !== "wall" });
    expect(r.total).toBe(0);
  });
  it("сектор обзора сужает подсчёт", () => {
    const narrow = tok("me2", 0, { range: 10, angle: 90, rotation: 0 });
    // rotation 0 — взгляд вниз (+y); цель справа (+x) вне сектора 90°.
    const r = countInSight(narrow, [tok("right", 500, { disposition: -1 })], grid);
    expect(r.total).toBe(0);
  });
});

const ROOT = path.resolve(import.meta.dirname, "../..");
describe("стыковка", () => {
  it("Талант несёт запись-скрипт, API mech2 отдаёт помощник", () => {
    const dir = path.join(ROOT, "packs-src/talents/Механикум");
    const file = fs.readdirSync(dir).find(f => f.startsWith("Calculus_Logi"));
    const j = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    const entries = j.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries);
    expect(entries.some(e => e.kind === "reroll" && e.skillKey === "logic")).toBe(true);
    expect(entries.find(e => e.kind === "script")?.code).toMatch(/calculusLogiCount\(actor\)/);
    const api = fs.readFileSync(path.join(ROOT, "module/combat/elite-api/mech2.mjs"), "utf8");
    expect(api).toMatch(/calculusLogiCount\n\};/);
  });
});
