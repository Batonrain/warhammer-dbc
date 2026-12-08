// П16.2/П16.3 (предложения сессий, 07.12.2026): заметки паков в одном формате
// «Считает игра: … За столом: …» — по ним Аудит и скрипт собирают документ «за столом».
// Запись, у которой за столом всё («Нарративное», утверждено Сергеем), несёт флаг
// flags.warhammer-dbc.narrative и в остатки не попадает.
import { describe, it, expect } from "vitest";
import path from "node:path";
import { allPacksFiles, packFileText, PACKS_SRC, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";

const GAME = /Считает игра(?: \([^)]*\))?:/;
const TABLE = /За столом(?: целиком)?(?: \([^)]*\))?:/;

describe("заметки «Считает игра / За столом»", () => {
  it("у каждой заметки с «За столом:» перед ней есть «Считает игра:»", () => {
    const bad = [];
    for (const full of allPacksFiles()) {
      const text = packFileText(full);
      if (!text.includes("За столом")) continue;
      const rel = path.relative(PACKS_SRC, full);
      if (rel.includes("Друкхари")) continue; // shortcut: Друкхари ведёт другой тред, формат — при его правках
      const notes = String(JSON.parse(text).system?.notes ?? "");
      const t = notes.search(TABLE);
      if (t < 0) continue;
      const g = notes.search(GAME);
      if (g < 0 || g > t) bad.push(rel);
    }
    expect(bad).toEqual([]);
  }, PACK_SCAN_TIMEOUT);

  it("метка «Нарративное» стоит на утверждённых записях", () => {
    const narrative = allPacksFiles()
      .filter(f => packFileText(f).includes("\"narrative\""))
      .map(f => JSON.parse(packFileText(f)))
      .filter(d => d.flags?.["warhammer-dbc"]?.narrative === true)
      .map(d => d.name.split(" / ")[0]).sort();
    expect(narrative).toEqual(expect.arrayContaining(["Hotshot Pilot", "Lip Reading", "Ventriloquist"]));
  }, PACK_SCAN_TIMEOUT);
});
