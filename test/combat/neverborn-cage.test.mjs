// Клеть Нерождённых (core стр. 251; Аудит 06.12 пачка 4): плод-граната призывает своего демона
// враждебным в Истинной Форме на 1d5+3 Ходов; ритуал отращивания — урон в W по Качеству, 8+ — Одержимость.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { throwCageFruit, regrowCageFruit } from "../../module/combat/neverborn-cage.mjs";
import { cageState, cageRitualDamage, CAGE_FLAG } from "../../module/rules/neverborn-cage.mjs";
import { destabilizeFormSpec } from "../../module/rules/demon-destabilize.mjs";
import { packDocByFileHint } from "../support/pack-doc.mjs";

const NS = "warhammer-dbc";
function cage({ equipped = true, quality = "common", flag = null } = {}) {
  const flags = flag ? { [CAGE_FLAG]: flag } : {};
  const actor = {
    uuid: "Actor.c", name: "Культист", items: [], type: "character",
    system: { characteristics: { wp: { total: 40 } }, charLoss: {} },
    update: async () => {}
  };
  return { actor, system: { equipped, quality }, flags: { [NS]: flags },
    setFlag: async (s, k, v) => { flags[k] = v; } };
}
let emitted;
beforeEach(() => {
  resetCaptured(); emitted = [];
  globalThis.game.socket = { emit: (_s, p) => emitted.push(p) };
  globalThis.game.users = { activeGM: { id: "gm" } };
});
afterEach(() => { delete foundry.applications.api.DialogV2.prompt; });

describe("Клеть Нерождённых", () => {
  it("новая Клеть — три плода; ритуал по Качеству", () => {
    expect(cageState(cage()).ripe).toEqual([true, true, true]);
    expect(cageRitualDamage("poor")).toBe("1d10+5");
    expect(cageRitualDamage("best")).toBe("3");
    expect(destabilizeFormSpec("cage")).toMatchObject({ die: "1d5+3", fixed: true });
    expect(destabilizeFormSpec("cage").veilFor(4)).toBe(0);
  });
  it("бросок: спрашивает демона, срывает плод и зовёт демона враждебным со сроком Клети", async () => {
    const it = cage({ flag: { demons: ["", "", ""], ripe: [false, false, true] } });
    foundry.applications.api.DialogV2.prompt = async () => "Bloodletter";
    expect(await throwCageFruit(it)).toBe(true);
    expect(cageState(it)).toEqual({ demons: ["", "", "Bloodletter"], ripe: [false, false, false] });
    expect(emitted[0]).toMatchObject({ action: "summonDemon", name: "Bloodletter", hostile: true, startDestabilize: "cage" });
    expect(await throwCageFruit(it)).toBe("cancel");
  });
  it("снятая Клеть плодов не даёт", async () => {
    expect(await throwCageFruit(cage({ equipped: false }))).toBe("cancel");
    expect(emitted).toEqual([]);
  });
  it("ритуал: плод отрос, урон в W; 8+ — предупреждение об Одержимости", async () => {
    const it = cage({ flag: { demons: ["Nurgling", "", ""], ripe: [false, true, true] } });
    captured.nextRoll = 9;
    expect(await regrowCageFruit(it)).toBe(true);
    expect(cageState(it).ripe[0]).toBe(true);
    expect(captured.rolls).toContain("1d10+3");
    const html = captured.chat.map(c => String(c.content)).join("");
    expect(html).toContain("Атаку Одержимостью");
    expect(html).toContain("«Nurgling»");
    expect(await regrowCageFruit(it)).toBe("cancel");
  });
  it("в паке — две кнопки Клети", () => {
    const doc = packDocByFileHint("packs-src/gear/Мистическое/Cage_of_Neverborn___Клеть_Нерожденных_SRMxFVfkzBBY0nyY.json");
    const codes = doc.flags[NS].mechanics.flatMap(g => g.entries).map(e => e.code);
    expect(codes).toEqual(["return await throwCageFruit(item);", "return await regrowCageFruit(item);"]);
  });
});
