// test/rules/ship-ammo.test.mjs — ёмкость крюйт-камер (Книга Пустоты v4, гл. I/VIII).

import { describe, it, expect } from "vitest";
import { gunRoomMax, gunRoomState, salvoCost, deepGunRoomOf } from "../../module/rules/ship-ammo.mjs";

describe("ёмкость крюйт-камеры", () => {
  it("макробатарея — S × 15, Deep Gun Room (X) добавляет S × X", () => {
    expect(gunRoomMax({ wType: "macrobattery", strength: 3 })).toBe(45);
    expect(gunRoomMax({ wType: "macrobattery", strength: 3 }, 5)).toBe(60);
  });
  it("торпедный аппарат — по узлу, нова — 20 по умолчанию; Deep Gun Room (X) добавляет X", () => {
    expect(gunRoomMax({ wType: "torpedo", strength: 4, gr: 24 })).toBe(24);
    expect(gunRoomMax({ wType: "torpedo", strength: 4, gr: 24 }, 3)).toBe(27);
    expect(gunRoomMax({ wType: "nova" })).toBe(20);
  });
  it("лэнсы, ангары и орудия от двигателя боезапаса не тратят", () => {
    expect(gunRoomMax({ wType: "lance", strength: 2 })).toBe(0);
    expect(gunRoomMax({ wType: "bay", strength: 2 })).toBe(0);
    expect(gunRoomMax({ wType: "macrobattery", strength: 4, noAmmo: true }, 5)).toBe(0);
  });
});

describe("расход крюйт-камеры", () => {
  it("остаток = ёмкость − израсходовано; пустая камера помечена", () => {
    expect(gunRoomState({ wType: "macrobattery", strength: 3, spent: 12 })).toMatchObject({ tracked: true, max: 45, left: 33, empty: false });
    expect(gunRoomState({ wType: "nova", spent: 25 })).toMatchObject({ left: 0, spent: 20, empty: true });
  });
  it("торпедные аппараты и лэнсы на листе камерой не ведутся", () => {
    expect(gunRoomState({ wType: "torpedo", gr: 24 }).tracked).toBe(false);
    expect(gunRoomState({ wType: "lance", strength: 2 }).tracked).toBe(false);
  });
  it("макробатарея тратит S за залп, сокращённый залп — меньше, но не больше остатка; нова — 1", () => {
    expect(salvoCost({ wType: "macrobattery", strength: 3 }, 45)).toBe(3);
    expect(salvoCost({ wType: "macrobattery", strength: 3 }, 45, 2)).toBe(2);
    expect(salvoCost({ wType: "macrobattery", strength: 3 }, 2)).toBe(2);
    expect(salvoCost({ wType: "nova", strength: 1 }, 20)).toBe(1);
  });
  it("Deep Gun Room складывается по всем Свойствам корабля", () => {
    expect(deepGunRoomOf([[{ key: "deepGunRoom", rating: 5 }], [{ key: "aimer", rating: 10 }, { key: "deepGunRoom", rating: "2" }]])).toBe(7);
  });
});
