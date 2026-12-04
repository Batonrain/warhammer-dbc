import { describe, it, expect } from "vitest";
import {
  psyVariantKind, psyVariantSpec, visibleSections, disabledOptions, validatePsyVariant,
  psyVariantSummary, psyVariantRow, carapaceAp, bioCannonProfiles, PSY_VARIANT_FLAG
} from "../../module/rules/psy-variant-specs.mjs";

const power = (name, flag) => ({ type: "psychicPower", name, uuid: "Item.x", flags: flag ? { "warhammer-dbc": { [PSY_VARIANT_FLAG]: flag } } : {} });

describe("окна выбора варианта психосил (6-core, книга стр. 308, 332, 348)", () => {
  it("силы узнаются по имени пака, прочие — нет", () => {
    expect(psyVariantKind(power("Bio-Cannon / Био-Пушка"))).toBe("bioCannon");
    expect(psyVariantKind(power("Flesh Mould / Лепка Плоти"))).toBe("fleshMould");
    expect(psyVariantKind(power("Living Carapace / Живой Панцирь"))).toBe("livingCarapace");
    expect(psyVariantKind(power("Mantle of the Daemon Prince / Мантия Демон-Принца"))).toBe("daemonMantle");
    expect(psyVariantKind(power("Fate Loom / Веретено Судьбы"))).toBe("fateLoom");
    expect(psyVariantKind(power("Living Sword / Живой Меч"))).toBe("");
    expect(psyVariantKind({ type: "weapon", name: "Bio-Cannon" })).toBe("");
  });

  it("Био-Пушка: профили по PR 7, Копьемёт и Хлыст — только из руки", () => {
    const pr = bioCannonProfiles(7);
    expect(pr.find(p => p.key === "lance").hint).toContain("70м");
    expect(pr.find(p => p.key === "acid").hint).toContain("17,5м");
    const spec = psyVariantSpec("bioCannon", { pr: 7 });
    expect(disabledOptions("bioCannon", spec, { profile: "lance" }).part).toEqual(new Set(["torso", "head"]));
    expect(validatePsyVariant("bioCannon", spec, { profile: "lance", part: "torso" }).ok).toBe(false);
    expect(validatePsyVariant("bioCannon", spec, { profile: "needle", part: "torso" }).ok).toBe(true);
    expect(psyVariantSummary("bioCannon", { profile: "needle", part: "arm" }, { pr: 7 })).toBe("Иглострел (рука)");
  });

  it("Лепка Плоти: разделы по режиму, тест Deceive +5×Успехи", () => {
    const spec = psyVariantSpec("fleshMould", { deg: 3 });
    expect(visibleSections(spec, { mode: "trait" }).map(s => s.id)).toEqual(["mode", "trait"]);
    expect(visibleSections(spec, { mode: "guise" }).map(s => s.id)).toEqual(["mode", "sample"]);
    expect(spec.sections.find(s => s.id === "sample").options[0].hint).toContain("+15");
    expect(validatePsyVariant("fleshMould", spec, { mode: "trait" }).ok).toBe(false);
    expect(validatePsyVariant("fleshMould", spec, { mode: "guise", sample: [] }).ok).toBe(true);
    expect(psyVariantSummary("fleshMould", { mode: "trait", trait: "flyer" })).toBe("Flyer (A.b)");
  });

  it("Живой Панцирь: очков = Успехам, 2 AP за очко, +1 ко всем выращенным", () => {
    const spec = psyVariantSpec("livingCarapace", { deg: 3 });
    expect(validatePsyVariant("livingCarapace", spec, { points: { head: 1, body: 1 } }).ok).toBe(false);
    expect(validatePsyVariant("livingCarapace", spec, { points: { head: 1, body: 1, plus: 1 } }).ok).toBe(true);
    expect(validatePsyVariant("livingCarapace", spec, { points: { plus: 3 } }).ok).toBe(false);
    expect(carapaceAp({ head: 1, body: 1, plus: 1 })).toEqual({ head: 3, body: 3, arms: 0, legs: 0 });
    expect(psyVariantSummary("livingCarapace", { points: { head: 1, body: 1, plus: 1 } })).toBe("Голова 3, Торс 3");
  });

  it("Мантия: ровно 2 набора, в Стойкости и Звериной Форме ровно по 3", () => {
    const spec = psyVariantSpec("daemonMantle", { pr: 7 });
    expect(spec.plate).toContain("Daemonic (4)");
    const ok = { sets: ["fortitude", "predator"], fortitude: ["naturalArmour", "regeneration", "sturdy"], claws: "tearing" };
    expect(validatePsyVariant("daemonMantle", spec, ok).ok).toBe(true);
    expect(validatePsyVariant("daemonMantle", spec, { ...ok, sets: ["fortitude"] }).ok).toBe(false);
    expect(validatePsyVariant("daemonMantle", spec, { ...ok, fortitude: ["sturdy"] }).ok).toBe(false);
    expect(disabledOptions("daemonMantle", spec, ok).fortitude).toEqual(new Set(["stuffOfNightmares", "unnaturalT"]));
    expect(psyVariantSummary("daemonMantle", ok)).toBe("Стойкость (Natural Armour (+3), Regeneration (+4), Sturdy) + Дары (Tearing)");
  });

  it("Веретено Судьбы: одна Характеристика, W и T в списке нет", () => {
    const spec = psyVariantSpec("fateLoom");
    const keys = spec.sections[0].options.map(o => o.key);
    expect(keys).not.toContain("wp");
    expect(keys).not.toContain("t");
    expect(validatePsyVariant("fateLoom", spec, {}).ok).toBe(false);
    expect(psyVariantSummary("fateLoom", { char: "ws" })).toBe("+20 к WS");
  });

  it("строка на листе: выбор из флага, у чужого kind — «не выбран»", () => {
    expect(psyVariantRow(power("Fate Loom / Веретено Судьбы", { kind: "fateLoom", picks: { char: "s" } })))
      .toMatchObject({ picked: true, text: "+20 к S" });
    expect(psyVariantRow(power("Fate Loom / Веретено Судьбы", { kind: "bioCannon", picks: {} }))).toMatchObject({ picked: false });
    expect(psyVariantRow(power("Living Sword / Живой Меч"))).toBeNull();
  });
});
