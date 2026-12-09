// Большой список, пачка 3: остатки Талантов Элитных Архетипов (корбук, стр. 114).
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import "../support/foundry-stub.mjs";
import { socialDouble, lordReaperDouble, slayerDouble, shadowStalkerDice, warSageRules } from "../../module/rules/veteran-doubles.mjs";
import { lerneanUnbound, lerneanIgnoresArmourPenalty } from "../../module/rules/lernean.mjs";
import { outnumberWeight } from "../../module/rules/possession-talents.mjs";
import { meleeShotClass } from "../../module/rules/secutor-talents.mjs";
import { magnetoCocoonGrounded } from "../../module/rules/malagra-talents.mjs";
import { cyberShepherdCommandBonus } from "../../module/rules/lacrimallus-talents.mjs";
import { motiveSightRules, motiveSightApplies } from "../../module/rules/electropriest.mjs";
import { potenceBalance } from "../../module/rules/bronenosets-talents.mjs";
import { weaponHandsRequired } from "../../module/rules/hands.mjs";
import { overtureDeg } from "../../module/rules/battle-music.mjs";
import { zealousRaging, deferMagnitudeLoss, applyDeferredMagnitude, ZEALOUS_DEFERRED } from "../../module/combat/zealous-masses.mjs";

const NS = "warhammer-dbc";
const talent = (name, system = {}) => ({ id: name, type: "talent", name, flags: {}, system });
const actor = (names = [], system = {}, extra = {}) => ({ items: names.map(n => talent(n)), system, flags: {}, effects: [], ...extra });

describe("Ветеран: дубль при обращении", () => {
  const rev = label => ({ mode: "reverse", label });
  it("Прозелит: Успехи ×2, Провал → 1 Успех; не дубль и не обращение — ничего", () => {
    expect(socialDouble(rev("Прозелит: с Имперцами"), 22, { success: true })).toEqual({ autoSuccess: false, mul: 2 });
    expect(socialDouble(rev("Строитель Мостов: с Хаоситами"), 88, { success: false })).toEqual({ autoSuccess: true, mul: 1 });
    expect(socialDouble(rev("Прозелит: с Имперцами"), 23, { success: true })).toBe(null);
    expect(socialDouble({ mode: "keepBest", label: "Прозелит: с Имперцами" }, 22, { success: true })).toBe(null);
  });
  it("атаки", () => {
    expect(lordReaperDouble(rev("Лорд Жнец: против рядовых"), 33)).toBe(true);
    expect(slayerDouble(rev("Лорд Жнец: против рядовых"), 33)).toBe(false);
    expect(slayerDouble(rev("Убийца Чемпионов: против отмеченного"), 44)).toBe(true);
  });
  it("Крадущийся в Тенях: только включённый и из скрытности", () => {
    // Кнопка Таланта включает его флагом activated (apps/item-activation.mjs::activateItemUntil), не полем system.
    const on = { items: [{ ...talent("Shadow Stalker / Крадущийся в Тенях"), flags: { "warhammer-dbc": { activated: { combatId: "" } } } }] };
    const off = { items: [talent("Shadow Stalker / Крадущийся в Тенях")] };
    expect(shadowStalkerDice(on, 11, { fromStealth: true })).toBe(2);
    expect(shadowStalkerDice(on, 11)).toBe(0);
    expect(shadowStalkerDice(on, 12, { fromStealth: true })).toBe(0);
    expect(shadowStalkerDice(off, 11, { fromStealth: true })).toBe(0);
  });
  it("Боевой Мудрец: галочка на каждый уровень Знаний", () => {
    const a = actor(["War Sage / Боевой Мудрец"], { groupSkills: { forbiddenLore: [{ rank: "knows" }, { rank: "veteran" }], commonLore: [{ rank: "untrained" }] } });
    expect(warSageRules(a, { evasion: true }).map(r => r.effects[0].value)).toEqual([3, 9]);
    expect(warSageRules(a, { kind: "attack" })).toEqual([]);
  });
});

describe("Чемпион-Терминатор", () => {
  it("Юстаэринец: вес 2, винтовка — пистолет, тяжёлое — винтовка", () => {
    const a = actor(["Justaerin / Юстаэринец"]);
    expect(outnumberWeight(a)).toBe(2);
    expect(meleeShotClass(a, { system: { weaponClass: "basic" } }).cls).toBe("pistol");
    expect(meleeShotClass(a, { system: { weaponClass: "heavy" } })).toMatchObject({ cls: "basic", noMeleeFire: false, label: "Юстаэринец" });
    expect(meleeShotClass(actor(), { system: { weaponClass: "heavy" } }).noMeleeFire).toBe(true);
  });
  it("Лернеец: свободен, если все связывающие меньше", () => {
    const a = actor(["Lernean / Лернеец"], { size: 1 });
    const small = { actor: { system: { size: 0 } } }, big = { actor: { system: { size: 1 } } };
    expect(lerneanUnbound(a, [small])).toBe(true);
    expect(lerneanUnbound(a, [small, big])).toBe(false);
    expect(lerneanUnbound(a, [])).toBe(false);
    expect(lerneanIgnoresArmourPenalty(a, "stealth", -20)).toBe(true);
    expect(lerneanIgnoresArmourPenalty(a, "stealth", 10)).toBe(false);
  });
});

describe("Механикум", () => {
  it("Магнитоморфоз: кокон заземлён, пока не в полёте", () => {
    const e = [{ flags: { [NS]: { magnetoCocoon: true } } }];
    expect(magnetoCocoonGrounded(actor([], {}, { effects: e }))).toBe(true);
    expect(magnetoCocoonGrounded(actor([], { movement: { altitude: "low" } }, { effects: e }))).toBe(false);
    expect(magnetoCocoonGrounded(actor())).toBe(false);
  });
  it("Кибер-Пастырь: разница Tech-Use и Command, может быть отрицательной", () => {
    const a = actor(["Cyber-Shepherd / Кибер-Пастырь"], { skills: { techUse: { total: 40 }, command: { total: 55 } } });
    expect(cyberShepherdCommandBonus(a, { targetActor: { type: "horde", name: "Тех-траллы", items: [] } })).toBe(-15);
    expect(cyberShepherdCommandBonus(a, { targetActor: { type: "horde", name: "Культисты", items: [] } })).toBe(null);
  });
  it("Мотивное Зрение: малый Размер снят, по демону — нет", () => {
    const a = actor(["Motive Sight / Мотивное Зрение"]);
    const t = { type: "npc", items: [], system: { size: -2 } };
    expect(motiveSightRules(a, { targetActor: t })[0]?.overrides).toEqual(["core.sizeToHit"]);
    expect(motiveSightApplies(a, { type: "daemon", items: [], system: {} })).toBe(false);
  });
});

describe("Могущество: одноручное в двуручном хвате", () => {
  const weapon = { type: "weapon", flags: {}, getFlag: (_n, k) => k === "hudGrip" ? "2р" : undefined, system: { weaponClass: "melee", grips: "1р, 2р", weaponProps: [] } };
  it("одна рука, Баланс −2 лишь когда вторая занята", () => {
    const a = actor(["Potence / Могущество"]);
    expect(weaponHandsRequired(weapon, a)).toBe(1);
    expect(weaponHandsRequired(weapon, actor())).toBe(2);
    expect(potenceBalance(a, weapon, "2р")).toBe(-2);
    expect(potenceBalance(a, weapon, "2р", { freeHand: true })).toBe(null);
  });
});

describe("Увертюра", () => {
  it("слышат в радиусе", () => {
    const who = { flags: { [NS]: { hearingMusic: { deg: 7, combatId: "c", untilRound: 2, radius: 40 } } } };
    const now = { combat: { id: "c", round: 2 } };
    expect(overtureDeg([{ actor: who, distance: 30 }], now)).toBe(7);
    expect(overtureDeg([{ actor: who, distance: 41 }], now)).toBe(0);
    expect(overtureDeg([], now)).toBe(0);
  });
});

describe("Фанатичные Толпы", () => {
  beforeEach(() => { globalThis.game.combat = { id: "c", started: true, round: 1 }; });
  afterEach(() => { globalThis.game.combat = undefined; });
  it("урон откладывается и применяется в конце Хода", async () => {
    const flags = { [NS]: { zealousRage: "c" } };
    const h = {
      type: "horde", name: "Орда", uuid: "Actor.h", items: [], flags, system: { magnitude: { value: 30, start: 30 }, psychDamage: 0 }, updates: [],
      getFlag: (_n, k) => flags[NS][k], async setFlag(_n, k, v) { flags[NS][k] = v; }, async unsetFlag(_n, k) { delete flags[NS][k]; },
      async update(u) { this.updates.push(u); if ("system.magnitude.value" in u) this.system.magnitude.value = u["system.magnitude.value"]; }
    };
    expect(zealousRaging(h)).toBe(true);
    await deferMagnitudeLoss(h, 3);
    await deferMagnitudeLoss(h, 2, { psychological: true });
    expect(h.system.magnitude.value).toBe(30);
    expect(await applyDeferredMagnitude(h)).toBe(5);
    expect(h.system.magnitude.value).toBe(25);
    expect(h.updates[0]["system.psychDamage"]).toBe(2);
    expect(flags[NS][ZEALOUS_DEFERRED]).toBeUndefined();
  });
});
