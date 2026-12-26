// Все формулы Механики в packs-src разбираются (аудит 25.12, Демоническая Скорость).
//
// Рейтинг Черты «½Cor.b, окр.▼» mechFormulaTotalSafe молча считает нулём: Черта
// оставалась с рейтингом шаблона при любой Порче. Ловим такие записи заранее:
// не-числовой рейтинг Черты и строковое значение характеристики/движения/брони/
// навыка — это живая формула, она обязана разбираться. Кубовый рейтинг
// («Swarm (1d5)») бросается при выдаче и формулой не считается.
import { describe, it, expect } from "vitest";
import { allPacksFiles, packFileText, PACKS_SRC, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";
import { mechFormulaTotal } from "../../module/rules/mech-formula.mjs";
import { DICE_RATING } from "../../module/rules/trait-grant.mjs";
import path from "node:path";

const VALUE_KINDS = new Set(["characteristic", "movement", "armour", "skill"]);
const NUMBER = /^\s*-?\d+(\.\d+)?\s*$/;

function formulasOf(doc, out = []) {
  for (const g of doc?.flags?.["warhammer-dbc"]?.mechanics ?? []) for (const e of g.entries ?? []) {
    if (e.kind === "trait" && typeof e.rating === "string") out.push({ v: e.rating, where: `${doc.name}: ${e.sourceName ?? e.id}` });
    if (VALUE_KINDS.has(e.kind) && typeof e.value === "string") out.push({ v: e.value, where: `${doc.name}: ${e.kind} ${e.charKey ?? ""}` });
  }
  for (const it of doc?.items ?? []) formulasOf(it, out);
  return out;
}

describe("формулы Механики в паках", () => {
  it("каждая разбирается mechFormulaTotal", () => {
    const bad = [];
    for (const full of allPacksFiles()) {
      for (const { v, where } of formulasOf(JSON.parse(packFileText(full)))) {
        if (!v.trim() || NUMBER.test(v) || DICE_RATING.test(v)) continue;
        try { mechFormulaTotal(v, {}); } catch { bad.push(`«${v}» — ${where} (${path.relative(PACKS_SRC, full)})`); }
      }
    }
    expect(bad).toEqual([]);
  }, PACK_SCAN_TIMEOUT);
});
