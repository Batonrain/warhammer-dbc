// test/rules/outcast-aptitude.test.mjs
//
// Путь Изгоя (Книга Аэльдари, pdf 33): «Покуда персонаж следует этому пути, он
// получает дополнительную Склонность. Когда он перестает следовать этом пути и
// теряет дополнительную склонность – он не ведет пересчет опыта, независимо от
// обычных правил».

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { aptitudeRefund, charImpCost, recalcAllAdvanceCosts, setAptitudes, skillCumCost } from "../../module/sheets/tabs/advance.mjs";
import { activatePathListeners } from "../../module/sheets/tabs/paths.mjs";
import { OUTCAST_FLAG } from "../../module/rules/outcast-aptitude.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../../module/constants/skills.mjs";

const NS = "warhammer-dbc";
const PATH_APT = "ws";
const talent = (id, aptitudes) => ({ id, name: id, type: "talent", system: { tier: 1, aptitudes, purchased: true, cost: 0, specialization: "" } });

function actor(system = {}, items = []) {
  const a = {
    system: { aptitudes: ["offence"], characteristics: {}, skills: {}, groupSkills: {}, paths: [{ key: "outcast", grade: "novice" }], ...system },
    flags: {}, items, writes: [],
    getFlag: (ns, k) => a.flags[ns]?.[k],
    update: async data => {
      a.writes.push(data);
      for (const [path, value] of Object.entries(data)) {
        const keys = path.split("."), last = keys.pop();
        keys.reduce((o, k) => (o[k] ??= {}), a)[last] = value;
      }
    },
    updateEmbeddedDocuments: async (_t, docs) => { for (const d of docs) items.find(i => i.id === d._id).system.cost = d["system.cost"]; }
  };
  return a;
}
const costs = a => ({
  ws: a.system.characteristics.ws.cost, parry: a.system.skills.parry.cost,
  lore: a.system.groupSkills.forbiddenLore[0].cost, talent: a.items[0].system.cost
});

/** Изгой со Склонностью Пути: Рукопашная, Парирование, запись Навыка и Талант зависят от неё. */
async function outcast() {
  const a = actor({
    characteristics: { ws: { improvement: "average", grantedImp: "none" } },
    skills: { parry: { rank: "trained", grantedRank: "untrained" } },
    groupSkills: { forbiddenLore: [{ specialty: "Св. Клинки", rank: "knows", char: "ws", grantedRank: "untrained" }] }
  }, [talent("Мечник", ["ws", "offence"])]);
  await setAptitudes(a, ["ws", "offence"], PATH_APT);
  return a;
}

describe("Путь Изгоя: Склонность Пути", () => {
  it("пока персонаж на Пути, она удешевляет купленное как обычная", async () => {
    const a = await outcast();
    expect(a.flags[NS][OUTCAST_FLAG].key).toBe(PATH_APT);
    const plain = actor();
    expect(a.system.characteristics.ws.cost).toBeLessThan(charImpCost(plain, "ws", "average", "none"));
  });

  it("сошёл с Пути — цены купленного прежние, и обещанный возврат ноль", async () => {
    const a = await outcast();
    const before = costs(a);
    expect(aptitudeRefund(a, ["offence"])).toBe(0);
    await setAptitudes(a, ["offence"]);
    expect(a.system.aptitudes).toEqual(["offence"]);
    expect(a.flags[NS][OUTCAST_FLAG].key).toBe("");
    expect(costs(a)).toEqual(before);
  });

  it("следующий полный пересчёт (бог, привязка) их тоже не поднимает", async () => {
    const a = await outcast();
    const before = costs(a);
    await setAptitudes(a, ["offence"]);
    await recalcAllAdvanceCosts(a);
    expect(costs(a)).toEqual(before);
  });

  it("новые ступени — по обычной цене без Склонности Пути", async () => {
    const a = await outcast();
    await setAptitudes(a, ["offence"]);
    const plain = actor();
    const step = who => charImpCost(who, "ws", "trained", "none") - charImpCost(who, "ws", "average", "none");
    expect(step(a)).toBe(step(plain));
    const parry = who => skillCumCost(who, SKILLS_DEF.parry, "veteran", null, "untrained", null, "", "parry")
      - skillCumCost(who, SKILLS_DEF.parry, "trained", null, "untrained", null, "", "parry");
    expect(parry(a)).toBe(parry(plain));
    const lore = (who, spec) => skillCumCost(who, GROUP_SKILLS_DEF.forbiddenLore, "knows", "ws", "untrained", "forbiddenLore", spec);
    expect(lore(a, "Другая запись")).toBe(lore(plain, "Другая запись"));
  });

  it("сменил заодно обычную Склонность — пересчитывается только она", async () => {
    const a = await outcast();
    const promised = aptitudeRefund(a, ["defence"]);
    const before = Object.values(costs(a)).reduce((s, n) => s + n, 0);
    await setAptitudes(a, ["defence"]);
    expect(before - Object.values(costs(a)).reduce((s, n) => s + n, 0)).toBe(promised);
    // Рукопашная: было ws + offence, осталась своя ws от Пути — нейтральная цена.
    expect(a.system.characteristics.ws.cost).toBe(charImpCost(actor({ aptitudes: ["ws"] }), "ws", "average", "none"));
  });

  it("Склонность Пути сменили на другую, не сходя с него, — обычный пересчёт", async () => {
    const a = await outcast();
    await setAptitudes(a, ["bs", "offence"], "bs");
    expect(a.flags[NS][OUTCAST_FLAG]).toEqual({ key: "bs", kept: [] });
    expect(a.system.characteristics.ws.cost).toBe(charImpCost(actor(), "ws", "average", "none"));
  });

  it("обычная Склонность снимается с пересчётом, как и раньше, и без лишнего флага", async () => {
    const a = actor({ aptitudes: ["ws", "offence"], characteristics: { ws: { improvement: "average", grantedImp: "none" } } });
    await setAptitudes(a, ["offence"]);
    expect(a.system.characteristics.ws.cost).toBe(charImpCost(actor(), "ws", "average", "none"));
    expect(a.writes[0]).toEqual({ "system.aptitudes": ["offence"] });
  });
});

describe("вкладка Путей", () => {
  /** Подставной jQuery: запоминает обработчики по селектору. */
  function bind(a) {
    const on = {};
    const html = { find: sel => ({ click: fn => { on[sel] = fn; }, on: (_ev, fn) => { on[sel] = fn; }, each: () => {} }) };
    foundry.utils.deepClone = v => structuredClone(v);
    activatePathListeners(html, a);
    return on;
  }
  const click = index => ({ preventDefault() {}, currentTarget: { dataset: { index: String(index) } } });

  it("убрали Путь Изгоя — Склонность Пути уходит сама, цены прежние", async () => {
    const a = await outcast();
    const before = costs(a);
    await bind(a)[".path-remove"](click(0));
    expect(a.system.paths).toEqual([]);
    expect(a.system.aptitudes).toEqual(["offence"]);
    expect(costs(a)).toEqual(before);
  });

  it("убрали другой Путь — Склонности на месте", async () => {
    const a = await outcast();
    a.system.paths.push({ key: "dreamer", grade: "novice" });
    await bind(a)[".path-remove"](click(1));
    expect(a.system.aptitudes).toEqual(["ws", "offence"]);
  });
});

it("строка книги на месте", () => {
  expect(fs.readFileSync("packs-src/books/aeldari.json", "utf8")).toMatch(/теряет дополнительную склонность – он не ведет пересчет опыта, независимо от обычных правил/);
});
