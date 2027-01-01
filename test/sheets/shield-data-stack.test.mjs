// test/sheets/shield-data-stack.test.mjs
//
// «Бой» показывает все включённые щиты, сильнейший сверху (фидбек Сергея
// 01.01.2027, макет одобрен «Верстай»). Щиты разной природы держатся вместе
// (стр. 240: один активный на природу), а удар может пропустить сильнейший —
// Освящённое оружие идёт сквозь Чародейский Амулет в Конверсионное Поле
// (combat/damage.mjs::_rollActiveShield). Раньше лист показывал только первый.

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { buildShieldData } from "../../module/sheets/sheet-helpers.mjs";

const ff = (id, name, sys) => ({ id, name, type: "forcefield", flags: {},
  system: { equipped: true, status: "active", overloadThreshold: 10, ...sys } });
const actorWith = (...items) => ({ items: { contents: items } });

describe("buildShieldData: стопка активных щитов", () => {
  const amulet = ff("a", "Призматический Амулет", { shieldNature: "warp", shieldType: "penetrating", currentRating: 60 });
  const field  = ff("f", "Конверсионное Поле", { shieldNature: "technological", shieldType: "dome", currentRating: 50 });
  const spare  = ff("s", "Рефрактор", { status: "inactive", equipped: false, currentRating: 0 });

  it("оба включённых щита, сильнейший первым, с природой", () => {
    const d = buildShieldData(actorWith(field, amulet, spare));
    expect(d.activeShields.map(s => s.id)).toEqual(["a", "f"]);
    expect(d.activeShields.map(s => s.natureLabel)).toEqual(["Чародейский", "Технологический"]);
    expect(d.activeShields[1].overloadMax).toBe(10);
    expect(d.activeShield.id).toBe("a");
    expect(d.inactiveShields.map(s => s.id)).toEqual(["s"]);
  });

  it("ни одного включённого — пустая стопка", () => {
    const d = buildShieldData(actorWith(spare));
    expect(d.activeShields).toEqual([]);
    expect(d.activeShield).toBeNull();
  });
});
