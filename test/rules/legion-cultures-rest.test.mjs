// test/rules/legion-cultures-rest.test.mjs
//
// Остаток Легионов (сверка core, пачка 11, 11-core-e470, 04.12.2026): перебросы
// и бонусы Культур данными, переброс после провала у тестов без окна.

import "../support/foundry-stub.mjs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { resolveTest } from "../../module/rules/resolve-test.mjs";
import { cultureKeyOf } from "../../module/rules/legion-culture.mjs";
import { mountTestContext } from "../../module/rules/mount.mjs";
import { massDeathVeilSteps } from "../../module/rules/red-echo-veil.mjs";
import { LEGION_CULTURE_LIMIT } from "../../module/rules/legion-culture-keys.mjs";
import { legionCultureRerollSource } from "../../module/rules/legion-culture-reroll.mjs";

function marine(geneSeed) {
  const flags = {};
  const a = { system: { race: "astartes", geneSeed: { legion: "", chapter: "", cultureLegion: "", cultureChapter: "", ...geneSeed } },
    name: "Брат", uuid: "Actor.m", type: "character", flags,
    getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; } };
  a.items = Object.assign([], { contents: [] });
  return a;
}
const res = (actor, ctx) => resolveTest({ actor, ...ctx });
const rerollIds = (actor, ctx) => res(actor, ctx).rerolls.map(r => r.ruleId);
const modOf = (list, id) => list.find(m => m.ruleId === id);
const human = { system: { race: "human" }, items: [] };
const ork = { system: { race: "ork" }, items: [] };

describe("ключи Культур орденов", () => {
  it.each([
    [{ legion: "XIII", chapter: "nemesis" }, "XIII/nemesis"],
    [{ legion: "XIII", chapter: "whiteconsuls" }, "XIII/whiteconsuls"],
    [{ legion: "XIII", chapter: "aurora" }, "XIII/aurora"],
    [{ legion: "XV", chapter: "redecho" }, "XV/redecho"],
    [{ legion: "XVII", chapter: "prophetsofpath" }, "XVII/prophetsofpath"],
    [{ legion: "I", chapter: "consecrators" }, "I/consecrators"]
  ])("%o → %s", (gs, key) => expect(cultureKeyOf(marine(gs))).toBe(key));
});

describe("Немезис", () => {
  const a = () => marine({ legion: "XIII", chapter: "nemesis" });
  it("+10 против ментальной травмы — само", () => {
    expect(modOf(res(a(), { kind: "skill", char: "wp", mentalTrauma: true }).autoMods, "legion.culture.nemesis.trauma")?.value).toBe(10);
    expect(modOf(res(marine({ legion: "XIII" }), { kind: "skill", char: "wp", mentalTrauma: true }).autoMods, "legion.culture.nemesis.trauma")).toBeUndefined();
  });
  it("переброс — на Жару/Холод/вакуум/радиацию, не на обычный тест T", () => {
    for (const flag of ["heatTest", "coldTest", "vacuumTest", "radiationTest"]) {
      expect(rerollIds(a(), { kind: "skill", char: "t", [flag]: true })).toContain("legion.culture.nemesis.hazard");
    }
    expect(rerollIds(a(), { kind: "skill", char: "t" })).not.toContain("legion.culture.nemesis.hazard");
  });
});

describe("Белые Консулы", () => {
  const a = () => marine({ legion: "XIII", chapter: "whiteconsuls" });
  it("социальный тест: с человеком или без цели — переброс есть, с орком — нет", () => {
    expect(rerollIds(a(), { kind: "skill", skill: "command", char: "fel", targetActor: human })).toContain("legion.culture.whiteConsuls");
    expect(rerollIds(a(), { kind: "skill", skill: "charm", char: "fel" })).toContain("legion.culture.whiteConsuls");
    expect(rerollIds(a(), { kind: "skill", skill: "charm", char: "fel", targetActor: ork })).not.toContain("legion.culture.whiteConsuls");
    expect(rerollIds(a(), { kind: "skill", skill: "dodge", char: "ag", targetActor: human })).not.toContain("legion.culture.whiteConsuls");
  });
});

describe("Пророки Пути", () => {
  const a = () => marine({ legion: "XVII", chapter: "prophetsofpath" });
  const heretic = { system: { race: "human", alignment: "heretic" }, items: [] };
  const loyal = { system: { race: "human", alignment: "loyalist" }, items: [] };
  it("с Хаоситом: галочка +20 и переброс; с лоялистом и без цели — нет", () => {
    const r = res(a(), { kind: "skill", skill: "charm", char: "fel", targetActor: heretic });
    expect(modOf(r.mods, "legion.culture.prophetsOfPath")?.value).toBe(20);
    expect(r.rerolls.map(x => x.ruleId)).toContain("legion.culture.prophetsOfPath");
    expect(modOf(res(a(), { kind: "skill", skill: "charm", char: "fel", targetActor: loyal }).mods, "legion.culture.prophetsOfPath")).toBeUndefined();
    expect(rerollIds(a(), { kind: "skill", skill: "charm", char: "fel" })).not.toContain("legion.culture.prophetsOfPath");
  });
});

describe("Аврора", () => {
  const a = () => marine({ legion: "XIII", chapter: "aurora" });
  it("Operate (Surface) — да, Operate (Aeronautica) — нет", () => {
    expect(rerollIds(a(), { kind: "skill", group: "operate", specialty: "Surface", char: "ag" })).toContain("legion.culture.aurora.operate");
    expect(rerollIds(a(), { kind: "skill", group: "operate", specialty: "Aeronautica", char: "ag" })).not.toContain("legion.culture.aurora.operate");
  });
  it("атака и Избегание — переброс предлагается (машина/Раунд высадки решает игрок)", () => {
    expect(rerollIds(a(), { kind: "attack", isMelee: false })).toContain("legion.culture.aurora.combat");
    expect(rerollIds(a(), { kind: "skill", skill: "dodge", char: "ag" })).toContain("legion.culture.aurora.combat");
  });
});

describe("Красное Эхо и Освятители", () => {
  it("Красное Эхо: переброс психотеста и ритуала, раз за сцену", () => {
    const a = marine({ legion: "XV", chapter: "redecho" });
    const p = res(a, { kind: "power", power: { name: "Smite" }, char: "wp" }).rerolls.find(r => r.ruleId === "legion.culture.redEcho.reroll");
    expect(p?.limit).toBe(LEGION_CULTURE_LIMIT);
    expect(rerollIds(a, { kind: "skill", char: "wp", ritual: true })).toContain("legion.culture.redEcho.reroll");
  });
  it("Завеса от массовых смертей: массовая смерть и война, прочее — нет", () => {
    expect(massDeathVeilSteps({ factors: { massDeath: true, activeWar: true, warpStorm: true } })).toBe(2);
    expect(massDeathVeilSteps({ factors: { warpStorm: true } })).toBe(0);
  });
  it("+5 за ступень — само, в психотесте и ритуале; без массовых смертей строки нет", async () => {
    const { registerValueSource } = await import("../../module/rules/resolve-test.mjs");
    const a = marine({ legion: "XV", chapter: "redecho" });
    registerValueSource("massDeathVeil", () => 2);
    expect(modOf(res(a, { kind: "power", power: { name: "Smite" }, char: "wp" }).autoMods, "legion.culture.redEcho.veil")?.value).toBe(10);
    expect(modOf(res(a, { kind: "skill", char: "wp", ritual: true }).autoMods, "legion.culture.redEcho.veil")?.value).toBe(10);
    registerValueSource("massDeathVeil", () => null);
    expect(modOf(res(a, { kind: "skill", char: "wp", ritual: true }).autoMods, "legion.culture.redEcho.veil")).toBeUndefined();
  });
  it("Освятители: переброс ритуала без ограничителя", () => {
    const r = res(marine({ legion: "I", chapter: "consecrators" }), { kind: "skill", char: "wp", ritual: true }).rerolls
      .find(x => x.ruleId === "legion.culture.consecrators");
    expect(r).toBeTruthy();
    expect(r.limit ?? "").toBe("");
  });
});

describe("Бранители и Воины Богомолы", () => {
  it("Бранители: переброс атаки (из скрытности — выбор игрока)", () => {
    expect(rerollIds(marine({ legion: "XIX", chapter: "revilers" }), { kind: "attack", isMelee: true })).toContain("legion.culture.revilers.stealthAttack");
  });
  it("Богомолы: +10 на верховой тест, обычный тест — нет", () => {
    const a = marine({ legion: "V", chapter: "mantis" });
    const ctx = mountTestContext(a, { scope: "skill", key: "survival", char: "ag" });
    expect(ctx.mountTest).toBe(true);
    expect(modOf(resolveTest(ctx).autoMods, "legion.geneseed.mantisLymansEar")?.value).toBe(10);
    expect(modOf(res(a, { kind: "skill", skill: "survival", char: "ag" }).autoMods, "legion.geneseed.mantisLymansEar")).toBeUndefined();
  });
});

describe("переброс после провала у тестов без окна", () => {
  beforeEach(() => {
    globalThis.Roll = class { constructor(f) { this.formula = f; } async evaluate() { this.total = 7; return this; } };
  });
  it("Немезис: проваленный тест жары перебрасывается сам, переброс тратится", async () => {
    const { rerollOnFail } = await import("../../module/combat/fail-reroll.mjs");
    const a = marine({ legion: "XIII", chapter: "nemesis" });
    const rr = await rerollOnFail(a, { kind: "skill", char: "t", heatTest: true }, { threshold: 40, rv: 88 });
    expect(rr).toMatchObject({ rv: 7, success: true });
    expect(rr.note).toContain("88 → <b>7</b>");
    expect(legionCultureRerollSource(a)).toBe(null);
    expect(await rerollOnFail(a, { kind: "skill", char: "t", heatTest: true }, { threshold: 40, rv: 88 })).toBe(null);
  });
  it("«Несчастье» (keepWorst) и «обмен цифр» не перебрасывают Провал; своя область — раньше общей", async () => {
    const { failRerollFor } = await import("../../module/combat/fail-reroll.mjs");
    const rr = await import("../../module/rules/resolve-test.mjs");
    const spy = vi.spyOn(rr, "resolveTest");
    spy.mockReturnValueOnce({ rerolls: [{ who: "self", mode: "keepWorst", target: "all", label: "Несчастье" }, { who: "self", mode: "reverse", target: "all", label: "Обмен" }] });
    expect(failRerollFor(marine({}), { kind: "skill", char: "t", heatTest: true })).toBe(null);
    spy.mockReturnValueOnce({ rerolls: [{ who: "self", mode: "keepBest", target: "char:wp", label: "Когитор" }, { who: "self", mode: "keepBest", target: "ritual", label: "Освятители" }] });
    expect(failRerollFor(marine({}), { kind: "skill", char: "wp", ritual: true })?.label).toBe("Освятители");
    spy.mockRestore();
  });
  it("без Культуры — переброса нет; ритуал — только с согласия игрока", async () => {
    const { rerollOnFail } = await import("../../module/combat/fail-reroll.mjs");
    expect(await rerollOnFail(marine({ legion: "XIII" }), { kind: "skill", char: "t", heatTest: true }, { threshold: 40, rv: 88 })).toBe(null);
    const a = marine({ legion: "I", chapter: "consecrators" });
    const no = vi.fn().mockResolvedValue(false);
    expect(await rerollOnFail(a, { kind: "skill", char: "wp", ritual: true }, { threshold: 40, rv: 88, confirm: no })).toBe(null);
    expect(no).toHaveBeenCalledOnce();
    const yes = vi.fn().mockResolvedValue(true);
    expect((await rerollOnFail(a, { kind: "skill", char: "wp", ritual: true }, { threshold: 40, rv: 88, confirm: yes }))?.success).toBe(true);
  });
});

// ── Пачка 11б ──────────────────────────────────────────────────────────────
import { geneseedTraitGrants, markedByNurgle, destructionPlagueHit, crownByMove } from "../../module/rules/legion-geneseed.mjs";
import { crownOfSensationPatch, crownOfSensationOnWounds } from "../../module/combat/crown-of-sensation.mjs";
import { UNTIL_TURN_END_FLAG, untilTurnEndStep } from "../../module/rules/until-turn-end.mjs";

describe("Оккулоб VIII", () => {
  it("Dark Sight при «Применить Легион» — Повелителям Ночи и их орденам, прочим нет", () => {
    expect(geneseedTraitGrants(marine({ legion: "VIII" }))).toEqual(["Dark Sight"]);
    expect(geneseedTraitGrants(marine({ legion: "VIII", chapter: "brotherhoodnight" }))).toEqual(["Dark Sight"]);
    expect(geneseedTraitGrants(marine({ legion: "XIII" }))).toEqual([]);
  });
  it("галочки освещения — только в тесте Зрения", () => {
    const a = marine({ legion: "VIII" });
    const sight = res(a, { kind: "skill", skill: "awareness", char: "per", sense: "sight" }).mods.filter(m => m.ruleId === "legion.geneseed.occulobe");
    expect(sight.map(m => m.value)).toEqual([20, 10, -10]);
    expect(res(a, { kind: "skill", skill: "awareness", char: "per", sense: "hearing" }).mods.some(m => m.ruleId === "legion.geneseed.occulobe")).toBe(false);
  });
});

describe("Венец Чувственности (Насильники III)", () => {
  const violator = () => {
    const a = marine({ legion: "III", chapter: "violators" });
    a.system.characteristics = { ag: { bonus: 4 } };
    a.system.wounds = { value: 20 };
    a.flags["warhammer-dbc"] = {};
    a.getFlag = (_s, k) => a.flags["warhammer-dbc"][k];
    return a;
  };
  beforeEach(() => { globalThis.game = { ...globalThis.game, combat: null }; });
  it("движение: дальше A.b+1 м — да, ровно A.b+1 — нет", () => {
    expect(crownByMove(violator(), 5.5)).toBe(true);
    expect(crownByMove(violator(), 5)).toBe(false);
  });
  it("не Насильник — метки нет; Насильник в чужой Ход — до конца своего следующего", () => {
    expect(crownOfSensationPatch(marine({ legion: "III" }))).toBe(null);
    expect(crownOfSensationPatch(violator())).toEqual({ [`flags.warhammer-dbc.${UNTIL_TURN_END_FLAG}`]: { crownOfSensation: 1 } });
    expect(crownOfSensationPatch(violator(), { ownTurn: true })[`flags.warhammer-dbc.${UNTIL_TURN_END_FLAG}`].crownOfSensation).toBe(2);
  });
  const inCombatWith = a => { globalThis.game = { ...globalThis.game, combat: { started: true, combatant: null, combatants: [{ actor: a }] } }; };
  it("потеря Ран вне боя или не участником — метки нет (снять её было бы некому)", () => {
    const a = violator();
    expect(crownOfSensationOnWounds(a, { "system.wounds.value": 15 })).toBe(false);
    globalThis.game = { ...globalThis.game, combat: { started: true, combatants: [{ actor: { uuid: "Actor.other" } }] } };
    expect(crownOfSensationOnWounds(a, { "system.wounds.value": 15 })).toBe(false);
  });
  it("в бою: критический урон на 0 Ран — тоже непоглощённый урон", () => {
    const a = violator();
    a.system.wounds = { value: 0, critical: 2 };
    inCombatWith(a);
    expect(crownOfSensationOnWounds(a, { system: { wounds: { critical: 5 } } })).toBe(true);
    const b = violator();
    inCombatWith(b);
    expect(crownOfSensationOnWounds(b, { system: { wounds: { critical: 0 } } })).toBe(false);
  });
  it("в свой Ход уже горит «2» — повторной правки нет", () => {
    const a = violator();
    a.flags["warhammer-dbc"][UNTIL_TURN_END_FLAG] = { crownOfSensation: 2 };
    expect(crownOfSensationPatch(a, { ownTurn: true })).toBe(null);
    a.flags["warhammer-dbc"][UNTIL_TURN_END_FLAG] = { crownOfSensation: 1 };
    expect(crownOfSensationPatch(a, { ownTurn: true })).not.toBe(null);
  });
  it("потеря Ран кладёт метку в то же обновление; лечение — нет", () => {
    const a = violator();
    inCombatWith(a);
    const hurt = { "system.wounds.value": 15 };
    expect(crownOfSensationOnWounds(a, hurt)).toBe(true);
    expect(hurt.flags["warhammer-dbc"][UNTIL_TURN_END_FLAG].crownOfSensation).toBe(1);
    expect(crownOfSensationOnWounds(a, { "system.wounds.value": 25 })).toBe(false);
  });
  it("с меткой — переброс WS, A и рукопашной атаки; без метки и после срока — нет", () => {
    const a = violator();
    expect(rerollIds(a, { kind: "skill", skill: "parry", char: "ws" })).not.toContain("legion.culture.violators.crown");
    a.flags["warhammer-dbc"][UNTIL_TURN_END_FLAG] = { crownOfSensation: 1 };
    expect(rerollIds(a, { kind: "skill", skill: "parry", char: "ws" })).toContain("legion.culture.violators.crown");
    expect(rerollIds(a, { kind: "skill", skill: "dodge", char: "ag" })).toContain("legion.culture.violators.crown");
    expect(rerollIds(a, { kind: "attack", isMelee: true, weaponClass: "melee" })).toContain("legion.culture.violators.crown");
    expect(rerollIds(a, { kind: "skill", skill: "logic", char: "int" })).not.toContain("legion.culture.violators.crown");
    const { next } = untilTurnEndStep(a.flags["warhammer-dbc"][UNTIL_TURN_END_FLAG]);
    a.flags["warhammer-dbc"][UNTIL_TURN_END_FLAG] = next;
    expect(rerollIds(a, { kind: "skill", skill: "parry", char: "ws" })).not.toContain("legion.culture.violators.crown");
  });
});

describe("«Отмеченный» XIV", () => {
  it("Гвардия Смерти без Покровительства Нургла — да; с Нурглом и прочие — нет", () => {
    expect(markedByNurgle(marine({ legion: "XIV" }))).toBe(true);
    const nurgle = marine({ legion: "XIV" }); nurgle.system.patronGod = "nurgle";
    expect(markedByNurgle(nurgle)).toBe(false);
    expect(markedByNurgle(marine({ legion: "XIII" }))).toBe(false);
  });
  it("обычная болезнь — ровно 7, сверхъестественная — 1–7", () => {
    expect(destructionPlagueHit(7)).toBe(true);
    expect(destructionPlagueHit(3)).toBe(false);
    expect(destructionPlagueHit(3, { supernatural: true })).toBe(true);
    expect(destructionPlagueHit(8, { supernatural: true })).toBe(false);
  });
  it("попадание выдаёт Чуму Разрушения из пака включённой", async () => {
    globalThis.Roll = class { constructor(f) { this.formula = f; } async evaluate() { this.total = 7; return this; } };
    const { markedPlagueRoll } = await import("../../module/combat/disease-infection.mjs");
    const a = marine({ legion: "XIV" });
    a.isOwner = true;
    const created = [];
    a.createEmbeddedDocuments = async (_t, data) => { created.push(...data); return data.map(d => ({ ...d, effects: [] })); };
    const hit = await markedPlagueRoll(a, { id: "x", system: { diseaseType: "common" } },
      { plagueSource: { name: "Чума Разрушения", type: "disease", system: { active: false } } });
    expect(hit).toBe(true);
    expect(created[0]).toMatchObject({ name: "Чума Разрушения", system: { active: true } });
    expect(await markedPlagueRoll(marine({ legion: "XIII" }), { id: "x", system: {} })).toBe(null);
  });
});

describe("Бранители: урон по Врасплох", () => {
  it("возможность «урон по Врасплох — лучший из двух» есть у Бранителей и только у них", async () => {
    const { hasRuleFlag } = await import("../../module/rules/flags.mjs");
    expect(hasRuleFlag(marine({ legion: "XIX", chapter: "revilers" }), "damage.bestOfTwoVsSurprised")).toBe(true);
    expect(hasRuleFlag(marine({ legion: "XIX" }), "damage.bestOfTwoVsSurprised")).toBe(false);
  });
});

describe("Консорциум: Преимущество на работу с геносеменем (М3В, Сергей 26.12)", () => {
  const id = "legion.culture.consortium.geneseed";
  const a = () => marine({ legion: "III", chapter: "consortium" });
  it("Medicae и Forbidden Lore — переброс «лучший из двух» без лимита", () => {
    expect(rerollIds(a(), { kind: "skill", skill: "medicae", char: "int" })).toContain(id);
    expect(rerollIds(a(), { kind: "skill", skill: "forbiddenlore", char: "int" })).toContain(id);
    const r = res(a(), { kind: "skill", skill: "medicae", char: "int" }).rerolls.find(x => x.ruleId === id);
    expect(r.limit ?? null).toBe(null);
  });
  it("другие Навыки и другие Культуры — нет", () => {
    expect(rerollIds(a(), { kind: "skill", skill: "charm", char: "fel" })).not.toContain(id);
    expect(rerollIds(marine({ legion: "III" }), { kind: "skill", skill: "medicae", char: "int" })).not.toContain(id);
  });
});
