// test/rules/talent-req-spec-list.test.mjs
//
// Запятая в скобке группового Навыка — это «и» (t cb6j): книга так перечисляет
// специализации, которые нужны ВСЕ («Персонаж получает навык Trade (Armourer,
// Engineer, Weaponsmith)+10»), а варианты пишет словом «или» («Trade (Engineer
// или Chymist)»). Разборщик искал список одной специализацией, и требование не
// выполнялось никогда. Строки требований — из паков, не пересказ.

import { describe, it, expect } from "vitest";
import { checkRequirement, parseRequirement } from "../../module/constants/talent-requirements.mjs";
import { packDocuments } from "../support/pack-docs.mjs";

const REQ = Object.fromEntries(packDocuments("talents", "talent").map(({ doc }) => [doc.name.split(" / ")[0], doc.system.requirement]));

// Запись листа: ключ каталога и русская подпись — как их кладёт список специализаций.
const spec = (specKey, specialty, rank = "knows") => ({ specKey, specialty, rank });
const COMBO = rank => spec("warpDaemonsPsykers", "Варп, Демоны и Псайкеры", rank);
const actor = (groupSkills, { chars = {}, corruption = 0, skills = {} } = {}) => ({
  items: [],
  system: { characteristics: Object.fromEntries(Object.entries(chars).map(([k, total]) => [k, { total }])),
    corruption: { value: corruption }, skills, groupSkills }
});

describe("два Ремесла в одной скобке нужны оба", () => {
  const TRADE = {
    cook: ["cook", "Повар"], chymist: ["chymist", "Химик"],
    weaponsmith: ["weaponsmith", "Оружейник"], scrimshawer: ["scrimshawer", "Резчик"]
  };
  it.each([
    ["Infernal Shells", "weaponsmith", "scrimshawer"],
    ["Taster", "cook", "chymist"],
    ["Boon of Omnissiah", "chymist", "weaponsmith"]
  ])("%s", (talent, a, b) => {
    const state = (...keys) => checkRequirement(actor({ trade: keys.map(k => spec(...TRADE[k])) }), REQ[talent]).state;
    expect(state()).toBe("fail");
    expect(state(a)).toBe("fail");
    expect(state(b)).toBe("fail");
    expect(state(a, b)).toBe("ok");
  });

  it("записи без ключа каталога (вписаны руками) засчитываются по названию", () => {
    const byHand = (...names) => checkRequirement(
      actor({ trade: names.map(specialty => ({ specialty, rank: "knows" })) }), REQ["Infernal Shells"]).state;
    expect(byHand("Weaponsmith", "Scrimshawer")).toBe("ok");
    expect(byHand("Weaponsmith")).toBe("fail");
  });

  it("в подсказке названо только недостающее Ремесло", () => {
    const res = checkRequirement(actor({ trade: [spec("weaponsmith", "Оружейник")] }), REQ["Infernal Shells"]);
    expect(res.unmet).toEqual(["Trade (Scrimshawer)"]);
  });
});

describe("Талант со списком специализаций: Two Weapon Wielder (Melee, Ranged)", () => {
  const TWO = "Two Weapon Wielder / Два Оружия";
  const twoWeapon = (...specializations) => ({
    ...actor({}, { chars: { ag: 40, ws: 40, bs: 40 } }),
    items: specializations.map((specialization, i) => ({ id: `t${i}`, type: "talent", name: TWO, system: { specialization } }))
  });

  it.each(["Gun Guard", "Sidearm", "Justaerin"])("%s просит обе специализации", talent => {
    const state = (...specs) => checkRequirement(twoWeapon(...specs), REQ[talent]).state;
    expect(state()).toBe("fail");
    expect(state("Melee")).toBe("fail");
    expect(state("Ranged")).toBe("fail");
    expect(state("Melee", "Ranged")).toBe("ok");
    expect(state("Melee, Ranged")).toBe("ok");
  });

  it("в подсказке названа только недостающая специализация", () => {
    expect(checkRequirement(twoWeapon("Melee"), REQ.Justaerin).unmet).toEqual(["Two Weapon Wielder (Ranged)"]);
  });
});

describe("Призыв Духов Стада: Forbidden Lore (Daemons, Warp)+20", () => {
  const shaman = forbiddenLore => actor(
    { forbiddenLore, scholasticLore: [spec("occult", "Оккультизм", "veteran")] },
    { chars: { wp: 50 }, corruption: 45, skills: { command: { rank: "veteran" } } });
  const state = lore => checkRequirement(shaman(lore), REQ["Summon Herd Spirits"]).state;

  it("закрывается объединённым навыком «Варп, Демоны и Псайкеры» на +20", () => {
    expect(state([COMBO("veteran")])).toBe("ok");
    expect(state([COMBO("trained")])).toBe("fail");
  });

  it("закрывается двумя отдельными, и продвижение +20 спрашивается у каждой", () => {
    const [d, w] = [["daemons", "Демоны"], ["warp", "Варп"]];
    expect(state([spec(...d, "veteran"), spec(...w, "veteran")])).toBe("ok");
    expect(state([spec(...d, "veteran"), spec(...w, "trained")])).toBe("fail");
    expect(state([spec(...d, "veteran")])).toBe("fail");
  });
});

describe("Зеркальная Душа: книжное «(W,D,P)» — Варп, Демоны и Псайкеры", () => {
  const state = lore => checkRequirement(actor({ forbiddenLore: lore }, { chars: { int: 60 } }), REQ["Mirror Soul"]).state;
  const three = rank => [spec("warp", "Варп", rank), spec("daemons", "Демоны", rank), spec("psykers", "Псайкеры", rank)];

  it("объединённый навык или все три на +30", () => {
    expect(state([COMBO("expert")])).toBe("ok");
    expect(state(three("expert"))).toBe("ok");
    expect(state([COMBO("veteran")])).toBe("fail");
    expect(state(three("expert").slice(0, 2))).toBe("fail");
  });

  it("чужие Запретные Знания не подходят («P» — не Пираты)", () => {
    expect(state([spec("pirates", "Пираты", "expert"), spec("underworld", "Преступный мир", "expert")])).toBe("fail");
  });
});

describe("прежние формы не задеты", () => {
  it("«(A или B)» — по-прежнему один пункт с вариантами", () => {
    const parts = parseRequirement("Trade (Engineer или Chymist)");
    expect(parts).toHaveLength(1);
    expect(parts[0].alts.map(a => a.specialty)).toEqual(["Engineer", "Chymist"]);
    expect(checkRequirement(actor({ trade: [spec("chymist", "Химик")] }), "Trade (Engineer или Chymist)").state).toBe("ok");
  });

  it("одна специализация — один пункт с прежней подписью", () => {
    expect(parseRequirement("Trade (Voidfarer)+10")).toMatchObject([
      { raw: "Trade (Voidfarer)+10", alts: [{ kind: "groupSkill", group: "trade", specialty: "Voidfarer", bonus: 10 }] }
    ]);
  });
});
