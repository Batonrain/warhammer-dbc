// test/rules/disease-core-rest.test.mjs — остаток болезней Основной книги
// (стр. 470–472, 29.11.2026): «покровительство Нургла (и орки) игнорируют»,
// Оолитическая Почка против обычных болезней, Проклятие Гнили (+T.b к C(Tx),
// снимает иммунитет), криты от болезни, Штамм Фидаэ (Завеса, молитва).
import { describe, it, expect } from "vitest";
import { diseaseIgnoredBy, diseaseToxicBonus } from "../../module/rules/disease-immunity.mjs";
import { prayerCureThreshold, cureStep } from "../../module/rules/disease-course.mjs";
import { packDocById } from "../support/pack-doc.mjs";

const WARP = "packs-src/diseases/Варп_болезни";
const COMMON = "packs-src/diseases/Обычные_болезни";
const disease = (system, active = true) => ({ type: "disease", system: { active, ...system } });
const actor = (system = {}, items = []) => ({ system, items });

describe("кого болезнь не трогает", () => {
  it("покровитель Нургла игнорирует болезнь с immunePatron nurgle", () => {
    const d = disease({ immunePatron: "nurgle" });
    expect(diseaseIgnoredBy(d, actor({ patronGod: "nurgle" }))).toBe(true);
    expect(diseaseIgnoredBy(d, actor({ patronGod: "khorne" }))).toBe(false);
  });
  it("орк (Черта Ork) игнорирует Трескающиеся Кости", () => {
    const d = disease({ immuneTraits: "Ork" });
    expect(diseaseIgnoredBy(d, actor({}, [{ type: "trait", name: "Ork / Орк" }]))).toBe(true);
    expect(diseaseIgnoredBy(d, actor({}, []))).toBe(false);
  });
  it("Астартес не страдает от обычных болезней, пока на нём нет Проклятия Гнили", () => {
    const common = disease({ diseaseType: "common" });
    const curse = disease({ diseaseType: "common", losesCommonImmunity: true });
    expect(diseaseIgnoredBy(common, actor({ race: "astartes" }))).toBe(true);
    expect(diseaseIgnoredBy(common, actor({ race: "astartes" }, [curse]))).toBe(false);
    expect(diseaseIgnoredBy(curse, actor({ race: "astartes" }, [curse]))).toBe(false);
    expect(diseaseIgnoredBy(common, actor({ race: "human" }))).toBe(false);
    expect(diseaseIgnoredBy(disease({ diseaseType: "warp" }), actor({ race: "astartes" }))).toBe(false);
  });
});

describe("Проклятие Гнили", () => {
  it("C(Tx) урон по больному +T.b; погашенная болезнь — нет", () => {
    const curse = disease({ toxicPlusTb: true });
    const a = actor({ characteristics: { t: { bonus: 4 } } }, [curse]);
    expect(diseaseToxicBonus(a, () => true)).toBe(4);
    expect(diseaseToxicBonus(a, () => false)).toBe(0);
  });
  it("пак: снимает иммунитет, +T.b, утренний крит C во все части тела с ростом", () => {
    const s = packDocById(COMMON, "zH0XsBb4WDBekFKx").system;
    expect(s).toMatchObject({ losesCommonImmunity: true, toxicPlusTb: true });
    expect(s.periodicTests[0]).toMatchObject({ morning: true, char: "t", formula: "1d5", keys: "t",
      critType: "chemical", critFormula: "1d5+{dof}+{count}", critAll: true, critGrow: true });
  });
});

describe("Воспалённый Саван", () => {
  it("раз в сутки T+0, провал — крит I 1d5+Провалы в торс, без урона в Характеристики", () => {
    const t = packDocById(WARP, "D2XrdTem11GaPFbq").system.periodicTests[0];
    expect(t).toMatchObject({ everyHours: 24, char: "t", keys: "", critType: "impact", critFormula: "1d5+{dof}", critAll: false, critSkipPatron: "nurgle" });
  });
});

describe("Штамм Фидаэ", () => {
  it("пак: −10 за ступень Завесы, смерть при I 0, лечение молитвой раз в сутки", () => {
    const s = packDocById(WARP, "t1pSkG8nhsf3O1XF").system;
    expect(s.periodicTests[0].modPerVeil).toBe(-10);
    expect(s).toMatchObject({ deathChar: "int", cureMode: "prayer", cureEveryHours: 24 });
  });
  it("молитва — лучший из Forbidden Lore (Heresy)(W) и Scholastic Lore (Imperial Cult)(W)", () => {
    const ch = { wp: { total: 40 }, int: { total: 30 } };
    const believer = actor({ characteristics: ch, groupSkills: { scholasticLore: [{ specialty: "Imperial Cult", total: 40 }] } });
    expect(prayerCureThreshold(believer).value).toBe(50);   // W 40 + (40 − I 30)
    const heretic = actor({ characteristics: ch, groupSkills: { forbiddenLore: [{ specialty: "Heresy", total: 50 }] } });
    expect(prayerCureThreshold(heretic)).toMatchObject({ value: 60, label: "Forbidden Lore (Heresy)(W)" });
    expect(prayerCureThreshold(actor({ characteristics: ch })).value).toBe(20);  // Scholastic не изучен: W−20
  });
  it("успех молитвы излечивает (банк 1)", () => {
    expect(cureStep({ cureMode: "prayer", cureBank: 1 }, { success: true, deg: 1 }, 0).cured).toBe(true);
    expect(cureStep({ cureMode: "prayer", cureBank: 1 }, { success: false, deg: 2 }, 0).cured).toBe(false);
  });
});

describe("«Покровительство Нургла игнорирует все эффекты» — в паках", () => {
  it.each([["hfck3ePSodX4RmUD", ""], ["632Di7Jtzjrw7vwD", ""], ["sE6WQTWSblQPvPeC", "Ork"], ["QxvPT1POm8Kp2moG", ""], ["llDq83pk2B0wIGBY", ""], ["hLsBC3JxPLjmAZNq", "Ork"]])(
    "%s", (id, traits) => {
      expect(packDocById(WARP, id).system).toMatchObject({ immunePatron: "nurgle", immuneTraits: traits });
    });
});

// Хрупкая Кома (Книга Болезней стр. 28): кома 7 недель, потеря иммунитета при T ≤ 10, медитация.
import { diseaseImmunityLost, actorImmuneToDiseaseEffects } from "../../module/rules/disease-immunity.mjs";
describe("Хрупкая Кома", () => {
  it("пак: 7 недель комы → 2d10 W, иммунитет теряется при T ≤ 10, медитация 3 ч", () => {
    expect(packDocById(WARP, "QxvPT1POm8Kp2moG").system).toMatchObject({ comaRecoverWeeks: 7, comaRecoverFormula: "2d10", immunityLossAtT: 10, meditationHours: 3 });
  });
  const coma = disease({ immunityLossAtT: 10 });
  const mark = { type: "mutation", name: "Mark of Nurgle", flags: { "warhammer-dbc": { mechanics: [{ operator: "AND", entries: [{ kind: "capability", capabilityKey: "defence.diseaseEffectsImmune" }] }] } } };
  const son = { type: "trait", name: "Stuff of Nightmares / Существо из Кошмаров" };
  const a = (t, items) => ({ system: { characteristics: { t: { total: t } } }, items: [coma, ...items] });
  it("T 10 и ниже — Метка Нургла не спасает, Stuff of Nightmares спасает", () => {
    expect(diseaseImmunityLost(a(10, []))).toBe(true);
    expect(diseaseImmunityLost(a(11, []))).toBe(false);
    expect(actorImmuneToDiseaseEffects(a(25, [mark]))).toBe(true);
    expect(actorImmuneToDiseaseEffects(a(10, [mark]))).toBe(false);
    expect(actorImmuneToDiseaseEffects(a(10, [son]))).toBe(true);
  });
  it("T 10 и ниже — покровитель Нургл перестаёт игнорировать другие болезни", () => {
    const rot = disease({ immunePatron: "nurgle" });
    const pat = t => ({ system: { patronGod: "nurgle", characteristics: { t: { total: t } } }, items: [coma, rot] });
    expect(diseaseIgnoredBy(rot, pat(30))).toBe(true);
    expect(diseaseIgnoredBy(rot, pat(9))).toBe(false);
  });
});
