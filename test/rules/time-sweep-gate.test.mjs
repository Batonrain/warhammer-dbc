// Риск 1 аудита 25.12: обход по времени мира пропускает актора без единого срока.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { needsTimeSweep, TIME_SWEEP_ACTOR_FLAGS, TIME_SWEEP_ITEM_FLAGS, TIME_SWEEP_ITEM_CAPABILITIES } from "../../module/rules/time-sweep-gate.mjs";
import { MIMIC_WIRE_SURGERY_FLAG } from "../../module/rules/volunteer-actor.mjs";
import { ABANDONED_HOST_DEATH_FLAG } from "../../module/rules/maggot-parasite.mjs";
import { EYE_OF_CHALLENGE_FLAG } from "../../module/combat/eye-of-challenge.mjs";
import { DESTABILIZE_FLAG } from "../../module/combat/demon-destabilize.mjs";
import { CAST_OUT_OF_DEATH_FLAG } from "../../module/rules/cast-out-of-death.mjs";
import { DEVOURER_THEFTS_FLAG } from "../../module/rules/devourer-of-knowledge.mjs";
import { FLESHMETAL_FLAG, FLESHMETAL_CAPABILITY } from "../../module/rules/fleshmetal-regen.mjs";
import { MEMORY_THIEF_FLAG } from "../../module/rules/omophagea.mjs";
import { COGITOR_KNOWLEDGE_FLAG } from "../../module/apps/omophagea.mjs";
import { SEALS_FLAG } from "../../module/rules/insorcist-talents.mjs";
import { PSY_TIMED_FLAG } from "../../module/rules/psy-duration.mjs";
import { WARP_EATER_FLAG } from "../../module/rules/warp-eater.mjs";
import { EARTH_CURSE_FLAG } from "../../module/rules/earth-curse.mjs";

const NS = "warhammer-dbc";
const bare = (flags = {}, items = []) => ({ flags: { [NS]: flags }, items });
const src = p => readFileSync(new URL(`../../module/${p}`, import.meta.url), "utf8");

describe("сторож: ключи совпадают с настоящими константами шагов", () => {
  it("флаги актора", () => {
    expect([...TIME_SWEEP_ACTOR_FLAGS].sort()).toEqual([MIMIC_WIRE_SURGERY_FLAG, ABANDONED_HOST_DEATH_FLAG, EYE_OF_CHALLENGE_FLAG,
      DESTABILIZE_FLAG, CAST_OUT_OF_DEATH_FLAG, MEMORY_THIEF_FLAG, COGITOR_KNOWLEDGE_FLAG, DEVOURER_THEFTS_FLAG, FLESHMETAL_FLAG, SEALS_FLAG, EARTH_CURSE_FLAG].sort());
  });
  it("флаги и возможности предметов", () => {
    expect(TIME_SWEEP_ITEM_FLAGS).toContain(PSY_TIMED_FLAG);
    expect(src("combat/actor-control-sync.mjs")).toMatch(/const PLATE_NEXT = "daemonPlateNext"/);
    expect(src("rules/temp-grant.mjs")).toContain("flags.warhammer-dbc.tempGrant");
    expect([...TIME_SWEEP_ITEM_CAPABILITIES].sort()).toEqual([WARP_EATER_FLAG, FLESHMETAL_CAPABILITY].sort());
  });
  it("обход в hooks.mjs зовёт проверку до ruleFlags", () => {
    const h = src("hooks.mjs");
    const gate = h.indexOf("if (!needsTimeSweep(actor))");
    expect(gate).toBeGreaterThan(0);
    expect(gate).toBeLessThan(h.indexOf("const flags = ruleFlags(actor);", gate));
  });
});

describe("needsTimeSweep", () => {
  it("актор без сроков — мимо", () => {
    expect(needsTimeSweep(bare())).toBe(false);
    expect(needsTimeSweep(bare({ other: 1 }, [{ type: "weapon", name: "Нож", flags: {} }]))).toBe(false);
  });
  it.each(TIME_SWEEP_ACTOR_FLAGS)("флаг актора %s", k => expect(needsTimeSweep(bare({ [k]: 5 }))).toBe(true));
  it.each(TIME_SWEEP_ITEM_FLAGS)("флаг предмета %s", k => expect(needsTimeSweep(bare({}, [{ flags: { [NS]: { [k]: { at: 1 } } } }]))).toBe(true));
  it("Монозависимый — по Черте", () => expect(needsTimeSweep(bare({}, [{ type: "trait", name: "Monodevotant / Монозависимый" }]))).toBe(true));
  it.each(TIME_SWEEP_ITEM_CAPABILITIES)("возможность %s без метки", key => expect(needsTimeSweep(bare({}, [{
    flags: { [NS]: { mechanics: [{ entries: [{ kind: "capability", capabilityKey: key }] }] } } }]))).toBe(true));
});
