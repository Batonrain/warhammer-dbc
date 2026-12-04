// Мстительный Дух Ревенанта (595-r9): провал атаки по Ненавистной → 1 Успех за Месть.
import { describe, it, expect } from "vitest";
import { vengeanceFailReason, hasVengefulSpirit, isHatedTarget } from "../../module/rules/revenant.mjs";

describe("Месть: Провал → Успех", () => {
  const ok = { spirit: true, hit: false, hated: true, pool: 2 };
  it("провал по Ненавистной с Очком Мести — можно", () => expect(vengeanceFailReason(ok)).toBe(""));
  it("попала, не Ненавистная, нет Очков, уже заменено, нет Духа — нельзя", () => {
    expect(vengeanceFailReason({ ...ok, hit: true })).toMatch(/попала/);
    expect(vengeanceFailReason({ ...ok, hated: false })).toMatch(/Ненавистная/);
    expect(vengeanceFailReason({ ...ok, pool: 0 })).toMatch(/Мести/);
    expect(vengeanceFailReason({ ...ok, used: true })).toMatch(/заменён/);
    expect(vengeanceFailReason({ ...ok, spirit: false })).toMatch(/Духа/);
  });
  it("Дух по Черте; Ненависть «Все!» делает любую цель Ненавистной", () => {
    const rev = { items: [{ type: "trait", name: "Vengeful Spirit / Мстительный Дух" },
      { type: "talent", name: "Hatred / Ненависть", system: { targets: [{ kind: "all", ref: "", value: "", name: "Все!" }] } }] };
    expect(hasVengefulSpirit(rev)).toBe(true);
    expect(isHatedTarget(rev, { type: "character", items: [], system: {} })).toBe(true);
    expect(isHatedTarget({ items: [] }, { type: "character", items: [], system: {} })).toBe(false);
  });
});

// Грозная Форма Стадии 3 (core стр. 162, допы 20:40): −10 к атакам по Ревенанту
// сами; Избирательная и удвоение от Заклятого Врага — галочками.
import { dreadFormBlurs, dreadFormAttackRules } from "../../module/rules/revenant.mjs";
import { resolveTest } from "../../module/rules/resolve-test.mjs";
describe("Грозная Форма: размытие", () => {
  const talent = (n, activated = false) => ({ type: "talent", name: `Revenant Pact Stage ${n} / Стадия Пакта ${n} (Ревенант)`,
    flags: activated ? { "warhammer-dbc": { activated: { at: 0 } } } : {} });
  const revenant = (items) => ({ name: "Ревенант", items, system: {} });
  it("только при включённой Грозной Форме и взятой Стадии 3", () => {
    expect(dreadFormBlurs(revenant([talent(2, true), talent(3)]))).toBe(true);
    expect(dreadFormBlurs(revenant([talent(2, false), talent(3)]))).toBe(false);
    expect(dreadFormBlurs(revenant([talent(2, true)]))).toBe(false);
  });
  it("атака по нему: −10 само, три галочки; не атака — ничего", () => {
    const target = revenant([talent(2, true), talent(3)]);
    const shooter = { name: "Стрелок", items: [], system: { characteristics: {}, conditions: {} } };
    const rules = dreadFormAttackRules(shooter, { kind: "attack", targetActor: target });
    expect(rules.filter(r => r.effects[0].auto).map(r => r.effects[0].value)).toEqual([-10]);
    expect(rules.filter(r => !r.effects[0].auto).map(r => r.effects[0].value)).toEqual([-10, -10, -20]);
    expect(dreadFormAttackRules(shooter, { kind: "skill", targetActor: target })).toEqual([]);
    const { autoMods } = resolveTest({ actor: shooter, kind: "attack", isMelee: false, targetActor: target });
    expect(autoMods.find(m => m.ruleId === "revenant.dreadForm.blur")?.value).toBe(-10);
  });
});

// Большой список, 3б: Заклятые Враги, Оружие Отмщения, таблица Духа.
import { revenantStage, spiritWb, isSwornEnemy, revenantOwnRules, vengeanceLegacyUnstoppable } from "../../module/rules/revenant.mjs";
import { weaponTrainingPenalty } from "../../module/rules/weapon-training.mjs";
describe("Пакт Ревенанта: Заклятый Враг и Оружие Отмщения", () => {
  const stageItem = (n, on = false) => ({ type: "talent", name: `Revenant Pact Stage ${n} / Стадия Пакта ${n} (Ревенант)`,
    flags: on ? { "warhammer-dbc": { activated: { at: 0 } } } : {} });
  const weapon = { type: "weapon", flags: { "warhammer-dbc": { vengeanceWeapon: true } }, system: { weaponClass: "melee", legacy: { active: true } } };
  const enemy = { uuid: "Actor.e", items: [], system: {} };
  const rev = (...items) => ({ uuid: "Actor.r", system: {}, flags: { "warhammer-dbc": { swornEnemies: [{ uuid: "Actor.e", name: "Враг" }] } },
    items: [{ type: "trait", name: "Vengeance Weapon / Оружие Отмщения" }, ...items] });
  it("Стадия, W.b Духа, Заклятый Враг", () => {
    expect(revenantStage(rev(stageItem(1), stageItem(4)))).toBe(4);
    expect([0, 1, 5].map(spiritWb)).toEqual([3, 3, 5]);
    expect(isSwornEnemy(rev(), enemy)).toBe(true);
    expect(isSwornEnemy(rev(), { uuid: "Actor.x" })).toBe(false);
  });
  it("Оружие Отмщения +10 само; Грозная Форма — Преимущество по Заклятому", () => {
    const rules = revenantOwnRules(rev(stageItem(2, true)), { kind: "attack", weapon, targetActor: enemy });
    expect(rules.map(r => r.id)).toEqual(["revenant.vengeanceWeapon", "revenant.dreadForm.advantage"]);
    expect(revenantOwnRules(rev(stageItem(2)), { kind: "attack", weapon: {}, targetActor: enemy })).toEqual([]);
  });
  it("Стадия 5: Наследие не тратит патроны; до неё — тратит", () => {
    expect(vengeanceLegacyUnstoppable(rev(stageItem(5)), weapon)).toBe(true);
    expect(vengeanceLegacyUnstoppable(rev(stageItem(4)), weapon)).toBe(false);
  });
  it("владение Оружием Отмщения без Таланта", () => {
    expect(weaponTrainingPenalty({ actor: rev(), weaponType: "exotic", weaponClass: "melee", pactWeapon: true }).total).toBe(0);
  });
});
