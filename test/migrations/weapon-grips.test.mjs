// Аудит 31: миграция хватов/профилей идёт сама при каждой загрузке мира
// (warhammer-dbc.mjs) — проверяем разбор канон-текста и что ручные правки ГМа
// она не затирает, а свои прошлые авто-значения обновляет.
import { describe, it, expect } from "vitest";
import { parseWeaponSpecial, weaponPatch } from "../../module/migrations/weapon-grips.mjs";

// Пример из шапки модуля (корбук, стр. 39, 207-221).
const SPECIAL = "Топор; Хват 2р [1р, Бл, 1р+Кл]; Досягаемость 4. Молот: 2d10+6 E, Concussive (1), Imprecise, Power Field. Посох (2–4): 1d10-2 I(Cr), Imprecise, Primitive.";

const weapon = ({ grips = "", profiles = [], profileLabel = "", flags = {} } = {}) => ({
  id: "w1", name: "Силовая секира",
  system: { weaponClass: "melee", special: SPECIAL, damage: "2d10+6", grips, profiles, profileLabel },
  getFlag: (_ns, key) => flags[key]
});

describe("parseWeaponSpecial", () => {
  it("хват, базовый ярлык и альт-профили из канон-текста", () => {
    const p = parseWeaponSpecial(SPECIAL);
    expect(p.grips).toBe("2р (1р, Бл, 1р+Кл)");
    expect(p.baseLabel).toBe("Топор");
    expect(p.profiles.map(x => [x.label, x.range, x.damage, x.damageType])).toEqual([
      ["Молот", "", "2d10+6", "energy"],
      ["Посох", "2-4", "1d10-2", "impact"]
    ]);
    expect(p.profiles[0].weaponProps.map(w => w.key)).toContain("concussive");
  });
});

describe("weaponPatch: неразрушающе", () => {
  it("пустое оружие заполняется и метится авто", () => {
    const p = weaponPatch(weapon(), false);
    expect(p["system.grips"]).toBe("2р (1р, Бл, 1р+Кл)");
    expect(p["flags.warhammer-dbc.gripsAuto"]).toBe(true);
    expect(p["system.profiles"]).toHaveLength(2);
    expect(p["system.profileLabel"]).toBe("Топор");
  });

  it("ручные хват и профили ГМа не трогаются", () => {
    const manual = [{ label: "Свой", damage: "1d10" }];
    expect(weaponPatch(weapon({ grips: "1р", profiles: manual, profileLabel: "Мой" }), false)).toBeNull();
  });

  it("свои прошлые авто-значения обновляются до канона", () => {
    const p = weaponPatch(weapon({ grips: "1р", profiles: [{ label: "старый" }], profileLabel: "старый",
      flags: { gripsAuto: true, profilesAuto: true } }), false);
    expect(p["system.grips"]).toBe("2р (1р, Бл, 1р+Кл)");
    expect(p["system.profiles"]).toHaveLength(2);
    expect(p["system.profileLabel"]).toBe("Топор");
  });

  it("force переписывает и ручное", () => {
    const p = weaponPatch(weapon({ grips: "1р", profiles: [{ label: "Свой" }], profileLabel: "Мой" }), true);
    expect(p["system.grips"]).toBe("2р (1р, Бл, 1р+Кл)");
    expect(p["system.profileLabel"]).toBe("Топор");
  });

  it("не рукопашное — мимо", () => {
    expect(weaponPatch({ id: "g", system: { weaponClass: "basic" } }, true)).toBeNull();
  });
});
