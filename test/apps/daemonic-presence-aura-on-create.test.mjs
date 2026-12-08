// QA 07.12 (wdbc-65aj0): Кровопускатель из бестиария — у Черты «Daemonic Presence (10/10)»
// запись kind:aura есть, а флага ауры нет: вложенные при создании актора предметы
// createItem не проходят. createActor-хук ставит флаг сам.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PACKS_SRC } from "../support/pack-docs.mjs";

const { syncAurasOnActorCreated } = await import("../../warhammer-dbc.mjs");

const dir = path.join(PACKS_SRC, "bestiary/Демоны_Хаоса/Кхорн");
const bloodletter = JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir).find(f => f.startsWith("Bloodletter"))), "utf8"));
const NS = "warhammer-dbc";

function actorFromPack() {
  const actor = new Actor();
  actor.system = structuredClone(bloodletter.system);
  actor.items = bloodletter.items.map(src => {
    const it = structuredClone(src);
    it.parent = actor;
    it.getFlag = (s, k) => it.flags?.[s]?.[k];
    it.setFlag = async (s, k, v) => { (it.flags[s] ??= {})[k] = v; };
    it.unsetFlag = async (s, k) => { delete it.flags?.[s]?.[k]; };
    return it;
  });
  return actor;
}
const presence = a => a.items.find(i => i.name.startsWith("Daemonic Presence"));

describe("Демоническое Присутствие: аура у существа из бестиария", () => {
  it("в паке флага ауры нет — после создания актора он есть: радиус 10, враги", async () => {
    globalThis.game.user = { id: "gm" };
    const a = actorFromPack();
    expect(presence(a).flags[NS].aura).toBeUndefined();
    await syncAurasOnActorCreated(a, {}, "gm");
    expect(presence(a).flags[NS].aura).toMatchObject({ managed: true, radius: 10, affects: "enemies" });
    expect(presence(a).flags[NS].aura.grant).toHaveLength(1);
  });

  it("создал другой клиент — этот не пишет", async () => {
    globalThis.game.user = { id: "pl" };
    const a = actorFromPack();
    await syncAurasOnActorCreated(a, {}, "gm");
    expect(presence(a).flags[NS].aura).toBeUndefined();
  });
});
