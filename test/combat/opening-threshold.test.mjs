// test/combat/opening-threshold.test.mjs
//
// Порог в списке оружия на вкладке «Бой» и Порог настоящего броска (jcah).
//
// Было: список складывал характеристику, Бонус оружия и Качество своей
// формулой, а окно атаки добавляло Легион, Огринов, Тренировку, неосновную
// руку. Кулак Астартес стоял в списке с 62, а бросался против 52. Сам штраф
// «мала скоба» кулаку тоже не положен: он про рукоять и спусковой крючок.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured, fakeForm } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor, char, setTargets } from "../support/combat-fixtures.mjs";
import { showAttackDialog } from "../../module/sheets/attack-dialog.mjs";
import { openingThreshold } from "../../module/combat/attack-threshold.mjs";
import { clearRuleSources, registerRuleSource, getRuleSources } from "../../module/rules/sources.mjs";

const saved = getRuleSources();
/** Космодесантник (или Огрин), обученный всему оружию: в пороге остаётся только сложение. */
const built = (...flags) => {
  clearRuleSources();
  registerRuleSource("test", () => [{ id: "test.body", when: {},
    effects: [...flags, "weapon.trained.allRanged", "weapon.trained.allMelee"].map(target => ({ kind: "grantFlag", target })) }]);
};

beforeEach(() => { resetCaptured(); setTargets([]); });
afterEach(() => {
  clearRuleSources();
  for (const [key, fn] of saved) registerRuleSource(key, fn);
});

const INTEGRAL = { flags: { "warhammer-dbc.integralAttack": true } };
const fist   = () => weaponFor({ weaponClass: "melee", weaponType: "primitive", meleeCategory: "Кулаки" }, { name: "Удар кулаком", ...INTEGRAL });
const pistol = (over = {}) => weaponFor({ weaponClass: "pistol", weaponType: "bolt", ...over }, { name: "Болт-пистолет" });
const sword  = (over = {}) => weaponFor({ weaponClass: "melee", weaponType: "primitive", meleeCategory: "Меч", ...over }, { name: "Меч" });
const LEGION = { weaponProps: [{ key: "legion" }] };

/** Порог, против которого бросок уйдёт на самом деле, — с карточки. */
async function rolled(actor, item) {
  actor.update = async () => {};
  const melee = item.system.weaponClass === "melee";
  const bonus = item.system.rof_single ? "10" : "0", value = item.system.rof_single ? "single" : "semi";
  const p = showAttackDialog(actor, item);
  captured.dice = [90, 5];   // промах без Клина; 5 — слом оружия у Огрина
  await captured.press("roll", fakeForm({
    "#atk-char": melee ? "ws" : "bs", "#atk-modifier": "0", "#atk-aim": "",
    "input[name='atk-stance']:checked": { value: actor.system.meleeStance ?? "standard" },
    "input[name='atk-rof']:checked": melee ? { value: "melee", dataset: { bonus: "0" } } : { value, dataset: { bonus } }
  }));
  await p;
  return Number(captured.chat.at(-1).content.match(/<label>Порог<\/label><b>(-?\d+)<\/b>/)[1]);
}

/** WS 45 и BS 50 разведены, чтобы перепутанная характеристика была видна. */
const hero = (item, over = {}) => actorFor({ items: [item], aiming: "none",
  characteristics: { ws: char(45), bs: char(50), s: char(80), t: char(40), ag: char(35) }, ...over });

describe("кулак Астартес", () => {
  it("без штрафа «мала скоба»: и в списке, и в броске", async () => {
    built("weapons.legion");
    const item = fist(), actor = hero(item);
    expect(openingThreshold(actor, item)).toBe(55);   // WS 45 + Стандартная База 10
    expect(await rolled(actor, item)).toBe(55);
  });

  it("обычный меч штраф получает, легионный нет", () => {
    built("weapons.legion");
    expect(openingThreshold(hero(sword()), sword())).toBe(45);
    expect(openingThreshold(hero(sword(LEGION)), sword(LEGION))).toBe(55);
  });

  it("своя стрелковая атака телом (плевок) тоже не «оружие не по руке»", () => {
    built("weapons.legion");
    const spit = weaponFor({ weaponClass: "pistol", weaponType: "bolt" }, { name: "Плевок", ...INTEGRAL });
    expect(openingThreshold(hero(spit), spit)).toBe(60);   // BS 50 + одиночный 10
  });
});

describe("список «Бой» и бросок называют один Порог", () => {
  const cases = {
    "болт-пистолет без Легиона у Астартес": ["weapons.legion", () => pistol()],
    "болт-пистолет Легиона у Астартес":     ["weapons.legion", () => pistol(LEGION)],
    "меч без Легиона у Астартес":           ["weapons.legion", () => sword()],
    "легионный болт-пистолет у человека":   ["", () => pistol(LEGION)],
    "человеческий пистолет у Огрина":       ["weapons.ogryn", () => pistol()],
    "меч у Огрина":                         ["weapons.ogryn", () => sword()],
    "Бонус оружия":                         ["", () => sword({ attackBonus: 5 })],
    "Булава":                               ["", () => sword({ meleeCategory: "Булава" })],
    "Крюк":                                 ["", () => sword({ meleeCategory: "Крюк" })],
    "Шаг За Шагом (Поющий Меч)":            ["", () => sword({ weaponProps: [{ key: "stepByStep" }] })],
    "оружие без одиночного режима":         ["", () => pistol({ rof_single: 0, rof_semi: 3 })],
    "метательный нож":                      ["", () => weaponFor({ weaponClass: "thrown", weaponType: "primitive" }, { name: "Нож" })]
  };
  for (const [name, [flag, make]] of Object.entries(cases)) it(name, async () => {
    built(...(flag ? [flag] : []));
    const item = make(), actor = hero(item);
    expect(openingThreshold(actor, item)).toBe(await rolled(actor, item));
  });

  it("необученный: −20 видно уже в списке", async () => {
    clearRuleSources();
    const item = pistol(), actor = hero(item);
    expect(openingThreshold(actor, item)).toBe(40);        // BS 50 + одиночный 10 − 20
    expect(await rolled(actor, item)).toBe(40);
  });

  it("Стойка входит в Порог рукопашного", async () => {
    built();
    const item = sword(), actor = hero(item, { meleeStance: "aggressive" });
    expect(openingThreshold(actor, item)).toBe(65);
    expect(await rolled(actor, item)).toBe(65);
  });
});
