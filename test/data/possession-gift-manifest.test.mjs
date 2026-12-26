// Остаток бага 2 (аудит 25.12): Дары Одержимого действуют только в Проявлении (книга стр. 129) —
// выдача Черт, атак и модификаторов тестов из Механики Дара обязана стоять за условием manifestedGift
// (testMod — возврат QA 25.12: +20 Акробатики Демонической Скорости висел галочкой и без Проявления).
import { describe, it, expect } from "vitest";
import { allPackDocuments } from "../support/pack-docs.mjs";

const GRANT_KINDS = new Set(["trait", "talent", "integralAttack", "equipment", "testMod"]);
const entriesOf = groups => (groups ?? []).flatMap(g => (g.entries ?? []).flatMap(e => (e.kind === "group" ? entriesOf([e.group]) : [e])));

describe("Дары Одержимого — выдача только в Проявлении", () => {
  it("каждая выдача Дара стоит за manifestedGift", () => {
    const gifts = allPackDocuments("talents").filter(({ doc }) => String(doc.name).includes("Дар:"));
    expect(gifts.length).toBeGreaterThan(20);
    const bad = [];
    for (const { doc } of gifts)
      for (const e of entriesOf(doc.flags?.["warhammer-dbc"]?.mechanics))
        if (GRANT_KINDS.has(e.kind) && !e.when?.predicates?.manifestedGift) bad.push(`${doc.name} · ${e.id}`);
    expect(bad).toEqual([]);
  });
});

// Возврат QA 25.12 (второй): в Проявлении +20 Акробатики стояло неотмеченной галочкой — книга не
// ставит условий, бонус обязан складываться сам (modAuto → autoMods, «учтено в Пороге»).
describe("Демоническая Скорость — +20 Акробатики само", () => {
  it("запись testMod без галочки", async () => {
    const { rulesFromItemMechanics } = await import("../../module/rules/item-rules.mjs");
    const { doc } = allPackDocuments("talents").find(({ doc }) => String(doc.name).includes("Демоническая Скорость"));
    const rule = rulesFromItemMechanics([{ ...doc, id: doc._id }]).find(r => r.effects?.[0]?.target === "skill:acrobatics");
    expect(rule.effects[0]).toMatchObject({ kind: "rollBonus", target: "skill:acrobatics", value: 20, auto: true });
  });
});
