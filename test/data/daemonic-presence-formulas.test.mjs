// QA 07.12: у копий Daemonic Presence внутри существ (бестиарий и др.) запись ауры хранила числа
// (радиус «10», рейтинг пусто) — смена рейтинга Черты ГМом ауру не меняла, а ступень Ужаса
// бралась по умолчанию, не по X. Как у мастера в паке Черт: радиус «rating2», рейтинг «rating».
import { describe, it, expect } from "vitest";
import path from "node:path";
import { allPacksFiles, packFileText, PACKS_SRC, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";

const walk = a => (a || []).flatMap(e => e.entries ? walk(e.entries) : e.group?.entries ? walk(e.group.entries) : [e]);

describe("Daemonic Presence: аура по рейтингам самой Черты", () => {
  it("каждая копия Черты в паках — радиус rating2, рейтинг rating", () => {
    const bad = [];
    let seen = 0;
    for (const full of allPacksFiles()) {
      const text = packFileText(full);
      if (!text.includes("Daemonic Presence")) continue;
      const j = JSON.parse(text);
      for (const it of [j, ...(j.items ?? [])].filter(i => /^Daemonic Presence/.test(String(i?.name ?? "")))) {
        for (const e of walk(it.flags?.["warhammer-dbc"]?.mechanics).filter(e => e.kind === "aura")) {
          seen++;
          if (e.auraRadius !== "rating2" || e.rating !== "rating") bad.push(`${path.relative(PACKS_SRC, full)} :: ${it.name}`);
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(bad).toEqual([]);
  }, PACK_SCAN_TIMEOUT);
});
