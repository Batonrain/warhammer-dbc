// Большой список, пачка 5 (Черты, 02.12.2026): чистые правила Элитных Черт — core стр. 114–164, 477.
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { poolAllowsTest } from "../../module/rules/resource-pools.mjs";
import { darkArtsPrCap, darkArtsDetectBonus } from "../../module/rules/warlock-talents.mjs";
import { psySenseDetects } from "../../module/rules/psy-detect.mjs";
import { massesBoostedCombat, masterOfMassesMagnitudeBoost } from "../../module/rules/hierophant-talents.mjs";
import { sharedInitiative } from "../../module/rules/kenetai-talents.mjs";
import { isBinaryCommandTarget } from "../../module/rules/binary-dominion.mjs";
import { isEnslavedBy } from "../../module/rules/blood-smith-talents.mjs";
import { doseFor, spendDose, lifeVirusHolds } from "../../module/rules/maester-talents.mjs";
import { actorImmuneToDiseaseEffects, actorImmuneToInfection } from "../../module/rules/disease-immunity.mjs";
import { bladesProfile } from "../../module/rules/mount.mjs";
import { feverPoisonProps } from "../../module/rules/plague-monk-talents.mjs";
import { warpGiftedCastOpts } from "../../module/rules/warp-gifted.mjs";
import { sophisticatedBonus } from "../../module/combat/single-combat.mjs";
import { momentumCardOptions } from "../../module/combat/momentum-card.mjs";

const NS = "warhammer-dbc";
const trait = (name, extra = {}) => ({ type: "trait", name, system: {}, flags: {}, ...extra });

describe("Клинки Судьбы и Отец Крови: на что можно тратить", () => {
  it("Клинки — рукопашная WS, но не Парирование и не «Успех вне теста»", () => {
    expect(poolAllowsTest("bladesOfFate", { char: "ws", attack: true })).toBe(true);
    expect(poolAllowsTest("bladesOfFate", { char: "ws", skill: "parry" })).toBe(false);
    expect(poolAllowsTest("bladesOfFate", { char: "bs", attack: true })).toBe(false);
    expect(poolAllowsTest("bladesOfFate", null)).toBe(false);
  });
  it("Отец Крови — только Командование; прочие пулы без ограничений", () => {
    expect(poolAllowsTest("bloodFather", { skill: "command" })).toBe(true);
    expect(poolAllowsTest("bloodFather", { skill: "charm" })).toBe(false);
    expect(poolAllowsTest("trophies", null)).toBe(true);
  });
});

describe("Тёмные Искусства", () => {
  const warlock = { system: { corruption: { value: 47 } }, items: [trait("Dark Arts / Тёмные Искусства")] };
  it("PR ≤ Cor.b, без Черты потолка нет", () => {
    expect(darkArtsPrCap(warlock)).toBe(4);
    expect(darkArtsPrCap({ ...warlock, items: [] })).toBe(null);
  });
  it("+40 к Пси-Чутью на его силы превращает провал в засечение", () => {
    expect(darkArtsDetectBonus(warlock)).toBe(40);
    const sense = { deg: 1, rv: 45, threshold: 45 };
    expect(psySenseDetects(sense, { whisperX: 3 }).detected).toBe(false);
    expect(psySenseDetects(sense, { whisperX: 3, bonus: 40 }).detected).toBe(true);
  });
});

describe("Владыка Масс", () => {
  it("+½F (окр.▲), не больше Магнитуды", () => {
    expect(masterOfMassesMagnitudeBoost(41, 30)).toBe(21);
    expect(masterOfMassesMagnitudeBoost(41, 10)).toBe(10);
  });
  it("цели рукопашной и выстрелы — по увеличенной Магнитуде", () => {
    expect(massesBoostedCombat({ value: 30, detached: 0, enemiesInMelee: 2 }, 21)).toEqual({ magnitude: 51, meleeTargets: 10, rangedShots: 4 });
  });
});

describe("Прочие Черты", () => {
  it("Общее Сознание: среднее, окр.▼", () => expect(sharedInitiative([12, 7, 10])).toBe(9));
  it("Глас Омниссии: команда доходит до носителей Имплантов Механикум", () => {
    const priest = { items: [trait("Mechanicum Implants / Импланты Механикум")] };
    const magos = { items: [trait("Voice of Omnissiah / Глас Омниссии")] };
    expect(isBinaryCommandTarget(priest)).toBe(false);
    expect(isBinaryCommandTarget(priest, magos)).toBe(true);
    expect(isBinaryCommandTarget({ items: [] }, magos)).toBe(false);
  });
  it("Кольцо Крови: порабощённый узнаётся по имени", () => {
    const smith = { flags: { [NS]: { enslavedDaemons: [] } }, getFlag: () => [{ name: "Bloodletter / Кровопускатель", wb: 4 }] };
    expect(isEnslavedBy({ getFlag: smith.getFlag }, { name: "Bloodletter / Другое" })).toBe(true);
    expect(isEnslavedBy({ getFlag: smith.getFlag }, { name: "Daemonette" })).toBe(false);
  });
  it("Горячечная Скорость: яд держится Cor.b Раундов", () => {
    const w = { flags: { [NS]: { feverPoison: { combatId: "c", until: 5 } } } };
    expect(feverPoisonProps(w, { combat: { id: "c", round: 4 } }).map(p => p.key)).toEqual(["toxic", "corrosive"]);
    expect(feverPoisonProps(w, { combat: { id: "c", round: 5 } })).toEqual([]);
    expect(feverPoisonProps(w, { combat: null })).toEqual([]);
  });
  it("Одарённый Варпом: Навык вместо Характеристики; мусор — W", () => {
    expect(warpGiftedCastOpts(2, "skill:forbiddenLore").castChar).toBe("skill:forbiddenLore");
    expect(warpGiftedCastOpts(2, "junk").castChar).toBe("wp");
  });
  it("Утончённый Бой: +1 Успех от двух врагов в контакте, только WS и A", () => {
    const a = { items: [trait("Sophisticated Combat / Утончённый Бой")] };
    const deps = n => ({ tokenOf: () => ({}), enemiesOf: () => Array(n).fill({}) });
    expect(sophisticatedBonus(a, { success: true, charKey: "ws" }, deps(2))).toBe(1);
    expect(sophisticatedBonus(a, { success: true, charKey: "ws" }, deps(1))).toBe(0);
    expect(sophisticatedBonus(a, { success: true, charKey: "s" }, deps(2))).toBe(0);
    expect(sophisticatedBonus(a, { success: false, charKey: "ag" }, deps(2))).toBe(0);
  });
  it("Лезвия: профиль из имени Черты, из описания скакуна, иначе плоское X", () => {
    expect(bladesProfile({ items: [trait("Blades (2d10+2 R, Pen 2, Tearing) / Лезвия")] })).toEqual({ damage: "2d10+2", type: "R", pen: 2, props: ["Tearing"] });
    expect(bladesProfile({ items: [trait("Blades (X) / Лезвия (X)")], system: { description: "Blades (1d10+4 E, Pen 0, Shocking), Hoverer" } }))
      .toEqual({ damage: "1d10+4", type: "E", pen: 0, props: ["Shocking"] });
    expect(bladesProfile({ items: [trait("Blades (5)")] }, 5)).toEqual({ damage: "5", type: "R", pen: 0, props: [] });
  });
});

describe("Вирус Жизни", () => {
  const patient = (ablative, flag = {}) => ({ items: [], system: { wounds: { ablative } }, flags: { [NS]: { lifeVirus: { by: "m", contribution: 7, expiresAt: 100, ...flag } } } });
  it("доза — только своему пациенту; безымянные (до учёта) — любому", () => {
    expect(doseFor(["a", "a"], "a", 2)).toBe("own");
    expect(doseFor(["a", "a"], "b", 2)).toBe("foreign");
    expect(doseFor(["a"], "b", 3)).toBe("own");
    expect(spendDose(["a", "b"], "b", 2, "own")).toEqual(["a"]);
    expect(spendDose(["a", "b"], "c", 2, "foreign")).toEqual(["b"]);
  });
  it("иммунитет к симптомам — пока есть Аблативные Раны, к заражению — нет", () => {
    const p = patient(3), spent = patient(0);
    const key = Object.keys(p.flags[NS])[0];
    expect(key).toBe("lifeVirus");
    expect(lifeVirusHolds(p, 10)).toBe(true);
    expect(lifeVirusHolds(p, 200)).toBe(false);
    expect(lifeVirusHolds(spent, 10)).toBe(false);
    expect(actorImmuneToDiseaseEffects(p)).toBe(true);
    expect(actorImmuneToDiseaseEffects(spent)).toBe(false);
    expect(actorImmuneToInfection(p)).toBe(false);
  });
});

describe("Момент на карточке теста", () => {
  it("без Черты пунктов нет", () => {
    expect(momentumCardOptions({ flags: { [NS]: { skillTest: { char: "ws", success: true, deg: 1 } } } }, { items: [], system: {} })).toEqual([]);
  });
});
