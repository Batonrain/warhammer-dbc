// Дары Одержимого: включить/выключить без удаления (макет одобрен Сергеем 25.12).
// Выключенный Дар остаётся на листе, бонусов не даёт, в предел активных не входит.
// В Проявлении в бою — полудействие и карточка; вне Проявления — бесплатно.
import "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured } from "../support/foundry-stub.mjs";
import { toggleGift, _groupGifts } from "../../module/sheets/tabs/possession.mjs";
import { giftNamesOf, ownedGiftNamesOf } from "../../module/rules/predicates.mjs";
import { isItemActive } from "../../module/apps/effects.mjs";

function gift(name, off = false) {
  const it = { id: name, name: `Gift: ${name} / Дар: ${name}`, type: "talent", system: {}, effects: [],
    flags: off ? { "warhammer-dbc": { giftOff: true } } : {} };
  it.update = async data => {
    for (const [k, v] of Object.entries(data)) {
      const key = k.replace("flags.warhammer-dbc.", "");
      it.flags["warhammer-dbc"] ??= {};
      if (key.startsWith("-=")) delete it.flags["warhammer-dbc"][key.slice(2)]; else it.flags["warhammer-dbc"][key] = v;
    }
  };
  it.updateEmbeddedDocuments = async () => {};
  return it;
}
function possessed(gifts, { manifested = false, ap = 2, cor = 20 } = {}) {
  const items = gifts;
  items.get = id => items.find(i => i.id === id) ?? null;
  const actor = { type: "character", name: "Одержимый", items, getFlag: () => undefined, flags: {},
    system: { possessed: true, possession: { manifested }, corruption: { value: cor }, actionPoints: { value: ap, max: 2 }, conditions: {} } };
  actor.update = async updates => {
    for (const [path, value] of Object.entries(updates)) {
      const keys = path.replace(/^system\./, "").split(".");
      let node = actor.system;
      for (const k of keys.slice(0, -1)) node = node[k] ??= {};
      node[keys.at(-1)] = value;
    }
  };
  return actor;
}

describe("Дары Одержимого: вкл/выкл", () => {
  beforeEach(() => { captured.chat.length = 0; captured.warnings = []; globalThis.game.combat = null; });
  afterEach(() => { globalThis.game.combat = null; });

  it("выключенный Дар на листе, но не активен и без бонусов", () => {
    const a = possessed([gift("Панцирь"), gift("Крылья", true)]);
    expect([...giftNamesOf(a)]).toEqual(["Панцирь"]);
    expect([...ownedGiftNamesOf(a)].sort()).toEqual(["Крылья", "Панцирь"]);
    expect(isItemActive(a.items[1])).toBe(false);
    expect(isItemActive(a.items[0])).toBe(true);
  });

  it("вне Проявления — бесплатно и без карточки", async () => {
    const a = possessed([gift("Панцирь")]);
    expect(await toggleGift(a, "Панцирь")).toBe(true);
    expect(giftNamesOf(a).size).toBe(0);
    expect(captured.chat.length).toBe(0);
    expect(await toggleGift(a, "Панцирь")).toBe(true);
    expect(giftNamesOf(a).has("Панцирь")).toBe(true);
  });

  it("предел активных: при Cor 20 — 3 Дара, четвёртый не включается", async () => {
    const a = possessed([gift("A"), gift("B"), gift("C"), gift("D", true)]);
    expect(await toggleGift(a, "D")).toBe(false);
    expect(captured.warnings.length).toBe(1);
    const grp = _groupGifts(giftNamesOf(a), ownedGiftNamesOf(a), 3).flatMap(g => g.gifts);
    expect(grp.every(g => !g.owned)).toBe(true); // A–D не из каталога — кнопок нет
  });

  it("каталог: owned/active/locked", () => {
    const flat = _groupGifts(new Set(["Аура Хаоса", "Панцирь"]), new Set(["Аура Хаоса", "Панцирь", "Завеса Тьмы"]), 2).flatMap(g => g.gifts);
    const by = n => flat.find(g => g.name === n);
    expect(by("Панцирь")).toMatchObject({ owned: true, active: true, locked: false });
    expect(by("Завеса Тьмы")).toMatchObject({ owned: true, active: false, locked: true });
  });

  it("в Проявлении в бою — полудействие и карточка", async () => {
    globalThis.game.combat = { started: true, id: "c1", round: 1 };
    const a = possessed([gift("Панцирь")], { manifested: true });
    expect(await toggleGift(a, "Панцирь")).toBe(true);
    expect(a.system.actionPoints.value).toBe(1);
    expect(captured.chat.length).toBe(1);
  });
});

// Ответ Сергея 26.12 (11А): у Клешни на листе — какая рука, кнопка смены.
describe("Клешня: подпись руки у Дара", () => {
  it("только у полученной Клешни; левая/правая по выбору", () => {
    const claw = (side, owned = true) => _groupGifts(new Set(), new Set(owned ? ["Клешня"] : []), 3, side)
      .flatMap(g => g.gifts).find(g => g.name === "Клешня").sideLabel;
    expect(claw("right")).toBe("правая рука");
    expect(claw("left")).toBe("левая рука");
    expect(claw("left", false)).toBe("");
  });
});
