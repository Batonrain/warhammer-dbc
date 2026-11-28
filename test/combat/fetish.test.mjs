// test/combat/fetish.test.mjs
//
// core-9 п.2 (стр. 435): кнопка Фетиша — снимок с трупа, трата Заряда,
// длительный эффект до конца сцены, один длительный Фетиш на персонажа.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { useFetish, clearFetishEffects, onFetishDeleted } from "../../module/combat/fetish.mjs";
import { tempInfamyAmount } from "../../module/rules/temp-infamy.mjs";

const NS = "warhammer-dbc";
const ch = t => ({ total: t, bonus: Math.floor(t / 10) });

function doc(base) {
  base.flags ??= {};
  base.getFlag = (s, k) => base.flags?.[s]?.[k];
  base.setFlag = async (s, k, v) => { (base.flags[s] ??= {})[k] = structuredClone(v); };
  base.unsetFlag = async (s, k) => { delete base.flags?.[s]?.[k]; };
  // updateOrRelay (владелец пишет сам): «flags.warhammer-dbc.ключ» → flags.
  base.update ??= async d => { for (const [k, v] of Object.entries(d)) { const m = /^flags\.([^.]+)\.(.+)$/.exec(k); if (m) (base.flags[m[1]] ??= {})[m[2]] = v; } };
  return base;
}
function fetish(key, extra = {}) {
  const it = doc({ id: "f-" + key, uuid: "Item.f-" + key, name: key, type: "gear", img: "", effects: [],
    flags: { [NS]: { fetish: { key, charges: 3, ...extra } } } });
  it.createEmbeddedDocuments = async (_t, data) => { for (const d of data) it.effects.push({ id: "e" + it.effects.length, ...d }); return data; };
  it.deleteEmbeddedDocuments = async (_t, ids) => { it.effects = it.effects.filter(e => !ids.includes(e.id)); };
  return it;
}
function owner(items) {
  const a = doc({ id: "a", uuid: "Actor.a", name: "Колдун", type: "character", isOwner: true, items,
    system: { characteristics: { s: ch(30), ws: ch(30), t: ch(30) }, skills: {}, alignment: "heretic" } });
  for (const i of items) { i.parent = a; i.actor = a; }
  return a;
}
const source = { name: "Чемпион", uuid: "Actor.c", chars: { s: 60, ws: 55, t: 50, inf: 37 }, infBonus: 3, intBonus: 4, cor: 40, skills: {}, powers: [], patron: "khorne" };

beforeEach(() => { resetCaptured(); globalThis.game.user = { targets: new Set() }; globalThis.game.combat = undefined; });

describe("Фетиш: снимок с трупа", () => {
  it("без снимка: отмеченный труп даёт снимок и полные Заряды; труп помечается", async () => {
    const f = fetish("heartOfPower", { charges: 0 });
    owner([f]);
    const corpse = doc({ uuid: "Actor.c", name: "Чемпион", isOwner: true, system: { characteristics: { inf: ch(40), int: ch(40) }, skills: {} }, items: [] });
    globalThis.game.user = { targets: new Set([{ actor: corpse }]) };
    await useFetish(f);
    expect(f.flags[NS].fetish.charges).toBe(5);
    expect(f.flags[NS].fetish.source.name).toBe("Чемпион");
    expect(corpse.flags[NS].fetishHarvested).toBe("Item.f-heartOfPower");
  });
  it("из уже использованного трупа Фетиш силы не получает", async () => {
    const f = fetish("heartOfPower");
    owner([f]);
    const corpse = doc({ uuid: "Actor.c", name: "Чемпион", isOwner: true, system: {}, items: [], flags: { [NS]: { fetishHarvested: "Item.other" } } });
    globalThis.game.user = { targets: new Set([{ actor: corpse }]) };
    expect(await useFetish(f)).toBeTruthy();
    expect(f.flags[NS].fetish.source).toBeUndefined();
  });
});

describe("Фетиш: активация", () => {
  it("Сердце Силы: Заряд −1, эффект на предмете, включён до конца сцены", async () => {
    const f = fetish("heartOfPower", { source });
    owner([f]);
    await useFetish(f);
    expect(f.flags[NS].fetish.charges).toBe(2);
    expect(f.effects[0].system.changes.map(c => c.key)).toEqual([
      "system.characteristics.s.totalFx", "system.characteristics.ws.totalFx", "system.characteristics.t.totalFx"]);
    expect(f.flags[NS].activated).toBeTruthy();
    await clearFetishEffects(f);
    expect(f.effects).toEqual([]);
  });
  it("второй длительный Фетиш снимает эффект первого", async () => {
    const a = fetish("heartOfPower", { source });
    const b = fetish("anathemasBane", { source });
    owner([a, b]);
    await useFetish(a);
    await useFetish(b);
    expect(a.flags[NS].activated).toBeUndefined();
    expect(a.effects).toEqual([]);
    expect(b.flags[NS].activated).toBeTruthy();
  });
  it("Заряды кончились — отказ без траты", async () => {
    const f = fetish("heartOfPower", { source, charges: 0 });
    owner([f]);
    expect(await useFetish(f)).toBeTruthy();
    expect(f.effects).toEqual([]);
  });
  it("Око Богов: ½Inf.b — сначала в пул до максимума, сверх — временно; повтор и снятие отнимают только излишек", async () => {
    const f = fetish("eyeOfGods", { source });          // infBonus 3 → +2
    const a = owner([f]);
    a.system.alignment = "heretic";
    a.system.characteristics.inf = ch(30);             // максимум 3
    a.system.fate = { value: 2 };
    a.update = async d => { if ("system.fate.value" in d) a.system.fate.value = d["system.fate.value"]; };
    await useFetish(f);
    expect(a.system.fate.value).toBe(3);               // +1 в пул
    expect(tempInfamyAmount(a)).toBe(1);               // +1 сверх максимума
    await useFetish(f);                                // прежний излишек 1 снят, снова +2: пул полон → 2 сверх
    expect(a.system.fate.value).toBe(3);
    expect(tempInfamyAmount(a)).toBe(2);
    await onFetishDeleted(f);
    expect(tempInfamyAmount(a)).toBe(0);
    expect(a.system.fate.value).toBe(3);               // в пределах максимума — остаются
  });
  it("Око Богов не стирает чужой временный запас Бесчестия", async () => {
    const f = fetish("eyeOfGods", { source });
    const a = owner([f]);
    a.system.alignment = "heretic"; a.system.characteristics.inf = ch(30); a.system.fate = { value: 3 };
    a.update = async d => { if ("system.fate.value" in d) a.system.fate.value = d["system.fate.value"]; };
    a.flags["warhammer-dbc"] = { tempInfamy: { amount: 1, source: "Глас Божий" } };
    await useFetish(f);
    expect(tempInfamyAmount(a)).toBe(3);
    await onFetishDeleted(f);
    expect(tempInfamyAmount(a)).toBe(1);
  });
  it("Железная Литания: Успехи ремонта = I.b умершего", async () => {
    const f = fetish("ironLitany", { source });
    owner([f]);
    await useFetish(f);
    expect(captured.chat.at(-1).content).toContain("<b>4</b> Успехами");
  });
});

import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";
import fs from "node:fs";

describe("Рок Анафемы в паке: Felling (4) против Космодесантников, пока Фетиш включён", () => {
  const file = fs.readdirSync("packs-src/gear/Мистическое").find(f => f.includes("Рок_Анафемы"));
  const doc = JSON.parse(fs.readFileSync(`packs-src/gear/Мистическое/${file}`, "utf8"));
  it("выключен — правила нет; включён — grantWeaponProp felling 4 с условием targetIsAstartes", () => {
    const item = { ...doc, id: doc._id, system: { ...doc.system } };
    expect(rulesFromItemMechanics([item]).some(r => r.effects?.[0]?.kind === "grantWeaponProp")).toBe(false);
    item.flags = structuredClone(doc.flags);
    item.flags["warhammer-dbc"].activated = { combatId: "", at: 0 };
    const rule = rulesFromItemMechanics([item]).find(r => r.effects?.[0]?.kind === "grantWeaponProp");
    expect(rule.when).toEqual({ targetIsAstartes: true });
    expect(rule.effects[0]).toMatchObject({ propKey: "felling", rating: 4 });
  });
});
