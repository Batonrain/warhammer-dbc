// Возвышенная Икона (core стр. 262) — rules/exalted-icon.mjs.
import { describe, it, expect } from "vitest";
import {
  exaltedIconGod, exaltedIconGiftGod, exaltedIconRules, slaaneshIconSoak, nurgleIconHealNeeded, nurgleIconHealCap,
  khorneIconMeleeBonus, tzeentchFlameEligible, tzeentchFlameBearers, exaltedIconGiftOf, setExaltedIconGiftResolver
} from "../../module/rules/exalted-icon.mjs";

const NS = "warhammer-dbc";
const icon = (god = "", held = true) => ({ flags: { [NS]: { exaltedIcon: true, heldHand: held ? "right" : "", ...(god ? { exaltedIconGod: god } : {}) } } });
const who = (uuid, patron, items = [], extra = {}) => ({ uuid, items, system: { allegiance: patron, ...extra } });
const info = (uuid, o = {}) => ({ uuid, squadId: "", commandedBy: "", ...o });

describe("Возвышенная Икона: Бог иконы", () => {
  it("посвящение на предмете, иначе Покровитель несущего; Неделимый — нет", () => {
    expect(exaltedIconGod(icon("nurgle"), who("a", "khorne"))).toBe("nurgle");
    expect(exaltedIconGod(icon(), who("a", "slaanesh"))).toBe("slaanesh");
    expect(exaltedIconGod(icon(), who("a", "undivided"))).toBe("");
  });
});

describe("Возвышенная Икона: кто получает дар", () => {
  const bearer = who("B", "khorne", [icon("khorne")]);
  const bInfo = info("B");
  it("сам несущий", () => {
    expect(exaltedIconGiftGod({ actor: bearer, info: bInfo }, [{ actor: bearer, info: bInfo, sees: false }])).toBe("khorne");
  });
  it("единоверец в поле зрения и Присутствии — да; не видит — нет; иной Бог — нет", () => {
    const r = who("R", "khorne");
    const rInfo = info("R", { commandedBy: "B" });
    expect(exaltedIconGiftGod({ actor: r, info: rInfo }, [{ actor: bearer, info: bInfo, sees: true }])).toBe("khorne");
    expect(exaltedIconGiftGod({ actor: r, info: rInfo }, [{ actor: bearer, info: bInfo, sees: false }])).toBe("");
    expect(exaltedIconGiftGod({ actor: who("R", "nurgle"), info: rInfo }, [{ actor: bearer, info: bInfo, sees: true }])).toBe("");
    expect(exaltedIconGiftGod({ actor: r, info: info("R") }, [{ actor: bearer, info: bInfo, sees: true }])).toBe("");
  });
  it("Присутствие командира-единоверца — без поля зрения", () => {
    const cmd = who("C", "khorne");
    const r = who("R", "khorne");
    const b = { actor: bearer, info: info("B", { commandedBy: "C" }), sees: false, commander: { actor: cmd, info: info("C") } };
    expect(exaltedIconGiftGod({ actor: r, info: info("R", { commandedBy: "C" }) }, [b])).toBe("khorne");
    b.commander.actor = who("C", "tzeentch");
    expect(exaltedIconGiftGod({ actor: r, info: info("R", { commandedBy: "C" }) }, [b])).toBe("");
  });
  it("икона не в руке или несущий не единоверец Бога иконы — дара нет", () => {
    const loose = who("B", "khorne", [icon("khorne", false)]);
    expect(exaltedIconGiftGod({ actor: loose, info: bInfo }, [{ actor: loose, info: bInfo }])).toBe("");
    const wrong = who("B", "nurgle", [icon("khorne")]);
    expect(exaltedIconGiftGod({ actor: wrong, info: bInfo }, [{ actor: wrong, info: bInfo }])).toBe("");
  });
});

describe("Возвышенная Икона: дары", () => {
  it("перебросы: Слаанеш W, Нургл T, Кхорн S; у Тзинча — нет", () => {
    expect(exaltedIconRules("slaanesh")[0].effects[0]).toMatchObject({ kind: "rollMode", target: "basedon:wp", mode: "keepBest", rolls: 2 });
    expect(exaltedIconRules("slaanesh")[0].label).toMatch(/кроме сопротивления командованию и соблазнам/);
    expect(exaltedIconRules("nurgle")[0].effects[0].target).toBe("basedon:t");
    expect(exaltedIconRules("khorne")[0].effects[0].target).toBe("basedon:s");
    expect(exaltedIconRules("tzeentch")).toEqual([]);
    expect(exaltedIconRules("")).toEqual([]);
  });
  it("Слаанеш: −1 непоглощённого, не ниже 1", () => {
    expect([0, 1, 2, 7].map(slaaneshIconSoak)).toEqual([0, 1, 1, 6]);
  });
  it("Нургл: лечится только ниже половины максимума (окр.▼)", () => {
    expect(nurgleIconHealCap({ system: { wounds: { max: 15 } } })).toBe(7);
    expect(nurgleIconHealNeeded({ system: { wounds: { value: 6, max: 15 } } })).toBe(true);
    expect(nurgleIconHealNeeded({ system: { wounds: { value: 7, max: 15 } } })).toBe(false);
  });
  it("Кхорн: +1 рукопашной только в Ярости", () => {
    expect(khorneIconMeleeBonus("khorne", { system: { inRage: true } }, true)).toBe(1);
    expect(khorneIconMeleeBonus("khorne", { system: { inRage: false } }, true)).toBe(0);
    expect(khorneIconMeleeBonus("khorne", { system: { inRage: true } }, false)).toBe(0);
    expect(khorneIconMeleeBonus("nurgle", { system: { inRage: true } }, true)).toBe(0);
  });
  // М2А (Сергей 26.12): одно пламя за бой на группу; несёт тот, кого выбрал командир (по умолчанию он сам).
  it("Тзинч: пламя у выбранного командиром, по умолчанию у командира; израсходовано — ни у кого", () => {
    const C = { uuid: "C" }, R = { uuid: "R" };
    expect(tzeentchFlameEligible("tzeentch", C, { commanderUuid: "C" })).toBe(true);
    expect(tzeentchFlameEligible("tzeentch", R, { commanderUuid: "C" })).toBe(false);
    expect(tzeentchFlameEligible("tzeentch", R, { commanderUuid: "C", bearerUuid: "R" })).toBe(true);
    expect(tzeentchFlameEligible("tzeentch", C, { commanderUuid: "C", bearerUuid: "R" })).toBe(false);
    expect(tzeentchFlameEligible("tzeentch", R, { commanderUuid: "C", bearerUuid: "R", firstAvailable: false })).toBe(false);
    expect(tzeentchFlameEligible("tzeentch", R, { commanderUuid: "" })).toBe(false);
    expect(tzeentchFlameEligible("khorne", C, { commanderUuid: "C" })).toBe(false);
  });
  it("Тзинч: в окне выбора — командир и его чемпионы (Рядовые нет), отмечен выбранный", () => {
    const cmd = { uuid: "C", name: "Колдун", img: "c.png", system: {} };
    const subs = [{ uuid: "R1", name: "Ракс", system: { rankAndFile: false } }, { uuid: "P", name: "Культист", system: { rankAndFile: true } }];
    expect(tzeentchFlameBearers(cmd, subs, "R1")).toEqual([
      { uuid: "C", name: "Колдун", img: "c.png", role: "командир", checked: false },
      { uuid: "R1", name: "Ракс", img: "", role: "чемпион", checked: true }
    ]);
    expect(tzeentchFlameBearers(cmd, subs, "")[0].checked).toBe(true);
    expect(tzeentchFlameBearers(cmd, subs, "ушёл")[0].checked).toBe(true);
  });
  it("решатель дара: без него — пусто, ошибка решателя не роняет", () => {
    expect(exaltedIconGiftOf({})).toBe("");
    setExaltedIconGiftResolver(() => "khorne");
    expect(exaltedIconGiftOf({})).toBe("khorne");
    setExaltedIconGiftResolver(() => { throw new Error("x"); });
    expect(exaltedIconGiftOf({})).toBe("");
    setExaltedIconGiftResolver(null);
  });
});
