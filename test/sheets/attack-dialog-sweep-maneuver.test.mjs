// test/sheets/attack-dialog-sweep-maneuver.test.mjs
//
// Приём Широкий Взмах (стр. 14, wdbc-x1nz.2.66.1): «не может быть
// Избирательной атакой» — раньше выбор части тела оставался доступен при
// любом выбранном Приёме. Тот же механизм форсированного select #atk-aim,
// что у Оглушить (attack-dialog.mjs::forcedAimValue/aimLocked), только цель —
// «— Без прицела —» вместо «Голова».

import { describe, it, expect } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { atkField, atkOption } from "../support/attack-window.mjs";
import { actorFor, weaponFor } from "../support/combat-fixtures.mjs";
import { showAttackDialog } from "../../module/sheets/attack-dialog.mjs";

function attacker({ items = [], ...system } = {}) {
  const a = actorFor({ items, fatigue: { value: 0 }, aiming: "none", ...system });
  a.update = async () => {};
  return a;
}

describe("Приём Широкий Взмах: окно форсирует «без Избирательной атаки»", () => {
  it("окно открыто с предустановленным Приёмом «Широкий Взмах» — select #atk-aim задизейблен, «Без прицела» выбрана", () => {
    const sword = weaponFor({ weaponClass: "melee" }, { name: "Меч" });
    resetCaptured();
    showAttackDialog(attacker({ items: [sword] }), sword, { technique: "sweep" });
    expect(atkField("atk-aim")).toMatch(/^<select id="atk-aim" disabled>/);
    expect(atkOption("atk-aim", "")).toContain(" selected");
  });

  it("Обычная Атака — select #atk-aim обычный, не задизейблен", () => {
    const sword = weaponFor({ weaponClass: "melee" }, { name: "Меч" });
    resetCaptured();
    showAttackDialog(attacker({ items: [sword] }), sword);
    expect(atkField("atk-aim")).toMatch(/^<select id="atk-aim">/);
  });
});
