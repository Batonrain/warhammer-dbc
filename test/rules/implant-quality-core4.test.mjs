// Сверка Основной книги, пачка 4 «Импланты»: надбавка зависит от Качества.
// Книга, стр. 259–262:
//  • Кортикальный Имплант — «Good.Q: дает Трейт Unnatural I (+2) и +20 на тесты
//    Logic и Знаний»; обычный ничего не даёт;
//  • Бионическое Сердце — «Good.Q: … +1 к T.b в расчете поглощения урона
//    торсом» (не +1 к T);
//  • Синтемышцы — Unnatural S (2); «Good.Q: увеличивает Трейт до Unnatural S
//    (4), но … уменьшая его А на –10. Best.Q: … без штрафа к А»;
//  • Реконфигурация Суставов — «+10 к А … –10 к S и –5 к Т. Poor.Q: –15 S, –10
//    T. Good.Q: –5 S, –3 T. Best.Q: Нет штрафов».
// Страж на данные пака: какие записи Конструктора живут при каком Качестве.
import { describe, it, expect } from "vitest";
import { entryWhenOk } from "../../module/rules/mech-when.mjs";
import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";
import { packDocuments } from "../support/pack-docs.mjs";

const docs = packDocuments("implants", "implant").map(({ doc }) => doc);
const byEn = en => docs.find(d => d.name.startsWith(`${en} /`));
const actor = { system: { characteristics: {} }, items: [] };

/** Живые записи «Характеристика» предмета при Качестве q: «s.total-10». */
function charEntries(doc, q) {
  const item = { ...doc, system: { ...doc.system, quality: q } };
  const out = [];
  for (const g of doc.flags["warhammer-dbc"].mechanics)
    for (const e of g.entries)
      if (e.kind === "characteristic" && entryWhenOk(actor, e, item))
        out.push(`${e.charKey}.${e.field}${e.op === "subtract" ? "-" : "+"}${e.value}`);
  return out.sort();
}

describe("Качество имплантов по книге", () => {
  it("Кортикальный Имплант: Unnatural I (+2) только у Good.Q и Best.Q", () => {
    const d = byEn("Cortical Implant");
    expect(d.effects ?? []).toEqual([]);
    expect(charEntries(d, "common")).toEqual([]);
    expect(charEntries(d, "poor")).toEqual([]);
    expect(charEntries(d, "good")).toEqual(["int.bonus+2"]);
    expect(charEntries(d, "best")).toEqual(["int.bonus+2"]);
  });

  it("Бионическое Сердце: не трогает T, у Good.Q даёт +1 T.b торсом", () => {
    const d = byEn("Bionic Heart");
    expect(d.effects ?? []).toEqual([]);
    expect(d.system.effects.charValueBonuses).toEqual([]);
    const caps = q => rulesFromItemMechanics([{ ...d, id: "h", system: { ...d.system, quality: q } }], () => true, actor)
      .flatMap(r => (r.effects || []).filter(e => e.kind === "grantFlag").map(e => e.target));
    expect(caps("common")).not.toContain("soak.bodyTbPlusOne");
    expect(caps("good")).toContain("soak.bodyTbPlusOne");
    expect(caps("best")).toContain("soak.bodyTbPlusOne");
  });

  it("Синтемышцы: S (2) обычные, S (4) и −10 A у Good.Q, без штрафа у Best.Q", () => {
    const d = byEn("Synthmuscle");
    expect(charEntries(d, "common")).toEqual(["s.bonus+2"]);
    expect(charEntries(d, "good")).toEqual(["ag.total-10", "s.bonus+2", "s.bonus+2"]);
    expect(charEntries(d, "best")).toEqual(["s.bonus+2", "s.bonus+2"]);
  });

  it("Реконфигурация Суставов: +10 A и штрафы S/T по Качеству", () => {
    const d = byEn("Joint Reconfiguration");
    expect(charEntries(d, "poor")).toEqual(["ag.total+10", "s.total-15", "t.total-10"]);
    expect(charEntries(d, "common")).toEqual(["ag.total+10", "s.total-10", "t.total-5"]);
    expect(charEntries(d, "good")).toEqual(["ag.total+10", "s.total-5", "t.total-3"]);
    expect(charEntries(d, "best")).toEqual(["ag.total+10"]);
  });
});
