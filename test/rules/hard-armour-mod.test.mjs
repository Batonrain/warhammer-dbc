// test/rules/hard-armour-mod.test.mjs
//
// 597-r2 (Разобрать 30.11): «Пернатое/Шипованное» (core стр. 222) — «+5 на
// попадание профилями булавы/молота/кистеня по противникам в жёсткой броне».
// Нужен признак «цель в Жёсткой броне» (свойство брони hard) и поле мода.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { wearsHardArmour, vsHardArmourAttackMod } from "../../module/rules/hard-armour.mjs";
import { packDocuments } from "../support/pack-docs.mjs";

const armour = (props, equipped = true) => ({ type: "armor", system: { equipped, properties: props } });

describe("цель в Жёсткой броне", () => {
  it("надетая броня со свойством hard — да; снятая или мягкая — нет", () => {
    expect(wearsHardArmour({ items: [armour(["hard"])] })).toBe(true);
    expect(wearsHardArmour({ items: [armour(["hard"], false)] })).toBe(false);
    expect(wearsHardArmour({ items: [armour(["cloak"])] })).toBe(false);
    expect(wearsHardArmour(null)).toBe(false);
  });
  it("сумма бонусов модов по жёсткой броне", () => {
    const mods = [{ system: { effects: { vsHardArmourAttackMod: 5 } } }, { system: { effects: {} } }];
    expect(vsHardArmourAttackMod(mods)).toBe(5);
  });
  it("Пернатое/Шипованное в паке несёт +5", () => {
    const d = packDocuments("weapon-mods", "weaponMod").map(x => x.doc).find(x => x.name.startsWith("Пернатое/Шипованное"));
    expect(d.system.effects.vsHardArmourAttackMod).toBe(5);
  });
  it("окно атаки показывает строку по цели в Жёсткой броне", () => {
    expect(fs.readFileSync("module/sheets/attack/mods.mjs", "utf8")).toMatch(/vsHardArmourAttackMod\(getInstalledMods\(actor, weapon\)\)/);
  });
});
