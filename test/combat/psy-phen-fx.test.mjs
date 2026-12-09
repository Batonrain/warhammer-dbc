// test/combat/psy-phen-fx.test.mjs
//
// Эффекты Феноменов и Прорывов кнопками (книга стр. 292, core-5 п.6). Раньше —
// только текст в карточке. Демонический дар игнорирует негативные эффекты
// СОБСТВЕННЫХ Феноменов (не Прорывов): кнопки на самого псайкера у Феномена
// ему не показываются.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { phenFxFor, phenFxHtml, runPhenFx, NO_MANIFEST_FLAG, noManifestBlocks } from "../../module/combat/psy-phen-fx.mjs";

beforeEach(() => { resetCaptured(); globalThis.game.time = { worldTime: 1000 }; });

const psyker = () => {
  const flags = {};
  const a = { name: "Псайкер", uuid: "Actor.p", items: [], getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; },
    system: { corruption: { value: 10 }, characteristics: { wp: { total: 40 } }, psyker: { rating: 4 } },
    update: async d => { for (const [k, v] of Object.entries(d)) if (k === "system.corruption.value") a.system.corruption.value = v; } };
  return a;
};

describe("phenFxFor — что делает строка таблицы", () => {
  it("Прорывы и Феномены из справки Аудита", () => {
    expect(phenFxFor("Демоническая Маска").map(f => f.kind)).toContain("cor");
    expect(phenFxFor("Тень Варпа")[0]).toMatchObject({ kind: "cor", formula: "1d5", who: "selected" });
    expect(phenFxFor("Бормотание", { peril: true })[0]).toMatchObject({ kind: "cond", key: "stunned", formula: "1d5" });
    expect(phenFxFor("Варп-Ожог", { peril: true })[0]).toMatchObject({ kind: "cond", key: "stunned" });
    expect(phenFxFor("Ударная Волна", { peril: true })[0]).toMatchObject({ kind: "cond", key: "unconscious", formula: "1d5" });
    expect(phenFxFor("Фурии").map(f => f.kind).sort()).toEqual(["damage", "fear"]);
    expect(phenFxFor("Утечка Времени", { peril: true })[0]).toMatchObject({ kind: "charDmg", keys: ["t", "int"] });
    expect(phenFxFor("Шёпот Варпа", { peril: true }).map(f => f.kind).sort()).toEqual(["charDmg", "cor"]);
    expect(phenFxFor("Призраки Варпа")[0]).toMatchObject({ kind: "fear", rating: 1 });
    expect(phenFxFor("Разрыв Завесы", { peril: true })[0]).toMatchObject({ kind: "fear", rating: 2 });
    expect(phenFxFor("Варп-Безумие").map(f => f.kind).sort()).toEqual(["cor", "rage"]);
    expect(phenFxFor("Духовное Иссушение", { peril: true }).map(f => f.kind).sort()).toEqual(["cor", "noManifest"]);
    expect(phenFxFor("Аннигиляция", { peril: true })[0]).toMatchObject({ kind: "test" });
    expect(phenFxFor("Тёмное Предвестие")).toEqual([]);
  });
  it("Демонический дар: у Феномена кнопок на себя нет, у Прорыва — есть", () => {
    expect(phenFxFor("Демоническая Маска", { daemonicNature: true })).toEqual([]);
    expect(phenFxFor("Фурии", { daemonicNature: true }).map(f => f.kind)).toEqual([]);
    expect(phenFxFor("Тень Варпа", { daemonicNature: true })).toHaveLength(1);           // на других — остаётся
    expect(phenFxFor("Варп-Ожог", { peril: true, daemonicNature: true })).toHaveLength(1);
  });
  it("кнопки в карточке", () => {
    const html = phenFxHtml(phenFxFor("Фурии"), "Actor.p");
    expect(html).toContain("wh-psyfx-btn");
    expect(html).toContain("Тест Страха (2)");
  });
});

describe("runPhenFx", () => {
  it("Порча на псайкера: +1d5", async () => {
    const p = psyker();
    captured.dice = [3];
    await runPhenFx({ kind: "cor", formula: "1d5", who: "self" }, p, []);
    expect(p.system.corruption.value).toBe(13);
  });
  it("запрет манифестации на час", async () => {
    const p = psyker();
    await runPhenFx({ kind: "noManifest", seconds: 3600, who: "self" }, p, []);
    expect(noManifestBlocks(p, 1000 + 1800)).toBe(true);
    expect(noManifestBlocks(p, 1000 + 3600)).toBe(false);
    expect(p.getFlag("warhammer-dbc", NO_MANIFEST_FLAG)).toBe(4600);
  });
  it("Аннигиляция: тест W−30+5×бPR", async () => {
    const p = psyker();                         // 40 − 30 + 20 = 30
    captured.dice = [25];
    await runPhenFx({ kind: "test", char: "wp", mod: -30, perBpr: 5, label: "Аннигиляция", who: "self" }, p, []);
    expect(captured.chat.at(-1).content).toContain("Успех");
  });
});
