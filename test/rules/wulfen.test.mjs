// test/rules/wulfen.test.mjs — Проклятье Вульфена (VI, М3В, Сергей 26.12).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { isWulfen, wulfenCurseActive, wulfenThresholdBestial, wulfenInsteadOfMutation, wulfenContagionTargets, WULFEN_GRANTS, WULFEN_TRAIT_ID, wulfenGrantData } from "../../module/rules/wulfen.mjs";
import { hasBlackCarapace } from "../../module/rules/predicates.mjs";
import { resolveTest } from "../../module/rules/resolve-test.mjs";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const carapace = { type: "implant", name: "19. Чёрный Панцирь / Black Carapace", flags: { "warhammer-dbc": { installed: true } } };
const wulfenTrait = { type: "trait", name: "Wulfen / Вульфен" };
let n = 0;
const wolf = (sys = {}, items = []) => ({ uuid: `Actor.w${n++}`, name: "Хрольф", type: "character", flags: {},
  system: { race: "astartes", geneSeed: { legion: "VI" }, alignment: "loyalist", patronGod: "", ...sys },
  items: Object.assign([...items], { contents: items }), getFlag: () => undefined });

describe("Проклятье Вульфена", () => {
  it("Лоялист-Волк: порог без мутации; подавлено Покровительством — обычный путь", () => {
    expect(wulfenThresholdBestial(wolf())).toBe(true);
    expect(wulfenThresholdBestial(wolf({ patronGod: "khorne" }))).toBe(false);
    expect(wulfenThresholdBestial(wolf({ geneSeed: { legion: "VII" } }))).toBe(false);
  });
  it("Хаосит-Волк: первая мутация — превращение, вторая — нет", () => {
    expect(wulfenInsteadOfMutation(wolf({ alignment: "heretic" }), 0)).toBe(true);
    expect(wulfenInsteadOfMutation(wolf({ alignment: "heretic" }), 1)).toBe(false);
    expect(wulfenInsteadOfMutation(wolf({ alignment: "heretic" }, [wulfenTrait]), 0)).toBe(false);
  });
  it("Вульфен — по Черте; проклятье уже не «активно»", () => {
    const w = wolf({}, [wulfenTrait]);
    expect(isWulfen(w)).toBe(true);
    expect(wulfenCurseActive(w)).toBe(false);
  });
  it("заражаются Волки рядом, кроме подавленных, Вульфенов и самого", () => {
    const w = wolf({}, [wulfenTrait]), a = wolf(), b = wolf({ patronGod: "nurgle" }), c = wolf({ geneSeed: { legion: "I" } });
    expect(wulfenContagionTargets(w, [w, a, b, c])).toEqual([a]);
  });
  it("Чёрный Панцирь у Вульфена не даёт связи с бронёй", () => {
    expect(hasBlackCarapace(wolf({}, [carapace]))).toBe(true);
    expect(hasBlackCarapace(wolf({}, [carapace, wulfenTrait]))).toBe(false);
  });
  it("−20 к речи у Вульфена, без спроса", () => {
    const mod = a => resolveTest({ actor: a, kind: "skill", skill: "charm", char: "fel" }).autoMods.find(m => m.ruleId === "legion.curse.wulfen.speech");
    expect(mod(wolf({}, [wulfenTrait]))?.value).toBe(-20);
    expect(mod(wolf())).toBeUndefined();
    expect(resolveTest({ actor: wolf({}, [wulfenTrait]), kind: "skill", skill: "awareness", char: "per" }).autoMods
      .some(m => m.ruleId === "legion.curse.wulfen.speech")).toBe(false);
  });
  it("Черты превращения есть в паке", () => {
    const files = readdirSync(new URL("../../packs-src/traits/", import.meta.url));
    for (const g of WULFEN_GRANTS) expect(files.some(f => f.includes(g.id)), g.label).toBe(true);
    // Перенесённый эффект Unnatural S прибавляет к S.b — поправка доходит и до него, не только до старого поля.
    const f = files.find(n => n.includes("rSU3EzCeVbGZU8mv"));
    const src = JSON.parse(readFileSync(new URL(`../../packs-src/traits/${f}`, import.meta.url), "utf8"));
    const d = wulfenGrantData(src, WULFEN_GRANTS.find(g => g.id === "rSU3EzCeVbGZU8mv"));
    expect(d.effects[0].system.changes[0].value).toBe(2);
    expect(d.system.effects.charBonusValue).toBe(2);
    expect(d.system.rating).toBe(2);
    expect(d._id).toBeUndefined();
    expect(files.some(f => f.includes(WULFEN_TRAIT_ID))).toBe(true);
    // Когти и Укус отмечены заранее (приёмка #612): без флага окно предлагало восемь пустых галочек.
    const claws = WULFEN_GRANTS.find(g => g.id === "izr4BASd4MVkw3Cm");
    const dnw = JSON.parse(readFileSync(new URL(`../../packs-src/traits/${files.find(n => n.includes(claws.id))}`, import.meta.url), "utf8"));
    const chosen = wulfenGrantData(dnw, claws).flags["warhammer-dbc"].integralChosen;
    const names = dnw.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).filter(e => chosen.includes(e.id)).map(e => e.equipSourceName);
    expect(names).toHaveLength(2);
    expect(names.join(" ")).toMatch(/Когти[\s\S]*Укус|Укус[\s\S]*Когти/);
    expect(wulfenGrantData(dnw, claws).flags["warhammer-dbc"].mechanics).toBeTruthy();
    expect(existsSync(new URL("../../packs-src/traits/", import.meta.url))).toBe(true);
  });
});
