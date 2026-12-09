// test/combat/autosensor.test.mjs
// Автосенсор (мод щита): с Авточувствами или Бионическим Глазом поднятый к голове
// щит носителя не слепит (пачка Б2, 05.12).

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { shieldRaisedToHead } from "../../module/combat/hand-shield.mjs";
import { packDocById } from "../support/pack-doc.mjs";

const NS = "warhammer-dbc";
const withFlags = (o, flags = {}) => ({ ...o, flags: { [NS]: flags }, getFlag: (s, k) => (s === NS ? flags[k] : undefined) });
const shield = withFlags({ id: "sh", type: "weapon", name: "Боевой Щит",
  system: { equipped: true, shieldAP: 4, shieldZones: "Т, (Г)", weaponClass: "melee", meleeCategory: "Щит" } },
{ shieldRaised: true, heldHand: "left" });
const sensorDoc = packDocById("packs-src/weapon-mods/Щиты", "VFxkAZH1ihEESE8M");
const sensor = withFlags({ ...sensorDoc, id: "m1", system: { ...sensorDoc.system, installedOn: "sh" } });
const eye = withFlags({ id: "e1", type: "implant", name: "Bionic Eye / Бионический Глаз", system: { quality: "common" } }, { installed: true });
const actor = items => ({ system: {}, items });

describe("Автосенсор на щите", () => {
  it("мод в паке требует Авточувства или Бионический Глаз", () => {
    expect(sensorDoc.system.requiresWorn).toEqual(["Autosenses", "Bionic Eye"]);
  });
  it("поднятый щит слепит; с Автосенсором и Бионическим Глазом — нет; Автосенсор без глаза — слепит", () => {
    expect(shieldRaisedToHead(actor([shield]))).toBe(true);
    expect(shieldRaisedToHead(actor([shield, sensor, eye]))).toBe(false);
    expect(shieldRaisedToHead(actor([shield, sensor]))).toBe(true);
  });
});
