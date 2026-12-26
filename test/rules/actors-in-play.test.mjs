// Аудит 25.12, порция 3, п.5: экипаж машины и скакун с несвязанным токеном видны атаке.
import { describe, it, expect, afterEach } from "vitest";
import { actorsInPlay } from "../../module/rules/psy-casters.mjs";
import { unlinkedSceneTwin } from "../../module/sheets/tabs/mount-panel.mjs";

const prev = { game: globalThis.game, canvas: globalThis.canvas };
afterEach(() => { globalThis.game = prev.game; globalThis.canvas = prev.canvas; });

describe("actorsInPlay", () => {
  it("акторы мира + несвязанные токены сцены, без дублей связанных", () => {
    const world = { uuid: "Actor.w" }, tokenActor = { uuid: "Scene.s.Token.t.Actor.v" };
    globalThis.game = { actors: [world] };
    globalThis.canvas = { scene: { tokens: [{ actorLink: false, actor: tokenActor }, { actorLink: true, actor: world }] } };
    expect(actorsInPlay()).toEqual([world, tokenActor]);
  });
});

describe("unlinkedSceneTwin", () => {
  it("скакун из списка мира при несвязанном токене на сцене — предупредить", () => {
    const mount = { id: "m1", isToken: false };
    expect(unlinkedSceneTwin(mount, [{ actorLink: false, actorId: "m1" }])).toBe(true);
    expect(unlinkedSceneTwin(mount, [{ actorLink: true, actorId: "m1" }])).toBe(false);
    expect(unlinkedSceneTwin({ id: "m1", isToken: true }, [{ actorLink: false, actorId: "m1" }])).toBe(false);
  });
});

// Порция 3, п.6: чистки и сроки не пропускают несвязанные токены — обход идёт по actorsInPlay.
import fs from "node:fs";
import path from "node:path";
describe("обходы акторов идут по actorsInPlay", () => {
  it.each(["combat/purity-of-battle.mjs", "combat/blood-flame.mjs", "combat/legacy-weapon-killer.mjs", "combat/sundering.mjs",
    "combat/limb-loss.mjs", "rules/wrapped-in-chaos.mjs", "apps/wrapped-in-chaos.mjs", "combat/psychic-choir.mjs"])("%s", f => {
    const src = fs.readFileSync(path.resolve(import.meta.dirname, "../../module", f), "utf8");
    expect(src).not.toMatch(/ of (globalThis\.)?game\??\.actors \?\? \[\]\)/);
  });
});

// Дополнение аудита: конец сцены и сроки — по всем сценам (worldAndTokenActors), не только по открытой;
// верхом, Хор и поддержание — по actorsInPlay.
describe("обходы врагов-токенов: кто каким списком", () => {
  const src = f => fs.readFileSync(path.resolve(import.meta.dirname, "../../module", f), "utf8");
  it.each(["combat/blood-flame.mjs", "combat/legacy-weapon-killer.mjs", "combat/sundering.mjs", "combat/resplendent-raiment.mjs",
    "combat/limb-loss.mjs", "apps/wrapped-in-chaos.mjs"])("%s — все сцены", f => {
    expect(src(f)).toMatch(/of worldAndTokenActors\(\)\)/);
  });
  it("game-session: сброс лимитов и восполнение Судьбы — все сцены", () => {
    expect(src("apps/game-session.mjs")).not.toMatch(/for \(const actor of game\.actors\)/);
  });
  it.each([["combat/damage.mjs", "unrulyRiders(actor, actorsInPlay())"], ["combat/mount.mjs", "const riders  = actorsInPlay();"],
    ["rules/situational.mjs", "const world = actorsInPlay();"], ["sheets/tabs/psychic.mjs", "choirBlocksManifest(actor, actorsInPlay())"]])("%s", (f, s) => {
    expect(src(f)).toContain(s);
  });
});
