// test/data/larraman-organ.test.mjs
//
// Орган Ларрамана (core-11 п.3, Основная книга, «Геносемя» стр. 485): «Он
// бросает на Кровотечение d20 вместо d10 у людей. Позволяет затянуть
// Кровотечение тестом T+0 в начале Хода». Ровно это делает уже готовая
// Возможность newMen.bleeding (rules/new-men.mjs) — имплант её выдаёт.

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const DIR = "packs-src/implants/Импланты_Астартес";
const file = fs.readdirSync(DIR).find(f => f.includes("Larraman"));
const item = JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8"));

describe("Орган Ларрамана", () => {
  it("книга в тексте предмета говорит про d20 и T+0", () => {
    expect(item.system.effect).toContain("d20 вместо d10");
    expect(item.system.effect).toContain("T+0 в начале Хода");
  });

  it("Механика выдаёт Возможность newMen.bleeding", () => {
    const keys = (item.flags["warhammer-dbc"].mechanics ?? []).flatMap(g => g.entries)
      .filter(e => e.kind === "capability").map(e => e.capabilityKey);
    expect(keys).toEqual(["newMen.bleeding"]);
  });
});
