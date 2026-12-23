// test/sheets/attack-dialog-z56a-situational.test.mjs
//
// wdbc-z56a: ситуативные штрафы боя (теснота/высота-скорость цели/нестабильная
// платформа) раньше в диалоге атаки не существовали вовсе — из-за этого Anti-Air,
// Gyro-Stabilized и Carbine ничего не гасили (aggregateAuto собирал флаги, но
// ничто их не читало). Здесь проверяется появление штрафов и их снятие/снижение
// нужными свойствами оружия. Бонус Уклонения цели от Карабина — отдельно, в
// test/combat/attack-carbine-dodge.test.mjs (там нужна карточка чата, не окно).

import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { atkMod } from "../support/attack-window.mjs";
import { actorFor, weaponFor, setTargets } from "../support/combat-fixtures.mjs";
import { showAttackDialog } from "../../module/sheets/attack-dialog.mjs";

/** Строка данных чекбокса «Низкая высота цели» и т.п. — с меткой и data-value. */
function html() { return captured.dialog?.content ?? ""; }

beforeEach(() => {
  resetCaptured();
  setTargets([]);
});

describe("Зенитное (Anti-Air) — высота и скорость цели", () => {
  it("без Зенитного: высота цели и «Цель бежит» — обычные штрафы, Высокая высота непроходима без галочки", () => {
    const weapon = weaponFor();
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Низкая высота цели")).toMatchObject({ value: -10, disabled: false });
    expect(atkMod("Высокая высота цели")).toMatchObject({ autofail: true, disabled: false });
    expect(atkMod("Цель бежит")).toMatchObject({ value: -20, disabled: false });
  });

  it("с Зенитным: оба штрафа высоты и штраф скорости цели сняты (иммунитет)", () => {
    const weapon = weaponFor({ weaponProps: [{ key: "antiAir" }] });
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Низкая высота цели")).toMatchObject({ value: 0, disabled: true });
    expect(atkMod("Высокая высота цели")).toMatchObject({ value: 0, disabled: true, autofail: false });
    expect(atkMod("Цель бежит")).toMatchObject({ value: 0, disabled: true });
  });

  it("Зенитное не трогает штраф скорости цели в рукопашной (+20, не −20)", () => {
    const weapon = weaponFor({ weaponClass: "melee", weaponProps: [{ key: "antiAir" }] });
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon);

    // Мелейный «Цель бежит» — бонус атакующему (+20), Зенитное — стрелковое
    // свойство, тут его вообще нет смысла применять, и логика бьёт только
    // по стрелковой ветке (!isMelee) — цифра должна остаться +20.
    expect(atkMod("Цель бежит")).toMatchObject({ value: 20, disabled: false });
  });
});

describe("Гиро-Стабилизированное — тяжёлое оружие и нестабильная платформа", () => {
  it("без Гиро-стаба: без Закрепления −30, на ходу ещё −10", () => {
    const weapon = weaponFor();
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Тяжёлое оружие: без Закрепления")).toMatchObject({ value: -30, disabled: false });
    expect(atkMod("Тяжёлое оружие: стрельба на ходу")).toMatchObject({ value: -10, disabled: false });
  });

  it("с Гиро-стабом: без Закрепления снижено до −10, на ходу снято целиком", () => {
    const weapon = weaponFor({ weaponProps: [{ key: "gyroStabilized" }] });
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Тяжёлое оружие: без Закрепления")).toMatchObject({ value: -10, disabled: false });
    expect(atkMod("Тяжёлое оружие: стрельба на ходу")).toMatchObject({ value: 0, disabled: true });
  });
});

describe("Полёт — высота ЦЕЛИ решает попадание/досягаемость (стр. 30, wdbc-x1nz.2)", () => {
  it("стрелковая: цель на Низкой высоте — авто-галочка −10, атакующий на земле", () => {
    const weapon = weaponFor();
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    const target = actorFor({ movement: { altitude: "low" } });
    setTargets([target]);
    showAttackDialog(actor, weapon);

    expect(atkMod("Низкая высота цели")).toMatchObject({ value: -10, disabled: false, checked: true });
  });

  it("стрелковая: цель на Высокой высоте — авто-галочка autofail, без Зенитного", () => {
    const weapon = weaponFor();
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    const target = actorFor({ movement: { altitude: "high" } });
    setTargets([target]);
    showAttackDialog(actor, weapon);

    expect(atkMod("Высокая высота цели")).toMatchObject({ autofail: true, disabled: false, checked: true });
  });

  it("стрелковая: цель на Низкой, атакующий ТОЖЕ на Низкой — галочка не ставится (бой на равной высоте)", () => {
    const weapon = weaponFor();
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none", movement: { altitude: "low" } });
    const target = actorFor({ movement: { altitude: "low" } });
    setTargets([target]);
    showAttackDialog(actor, weapon);

    const line = atkMod("Низкая высота цели");
    expect(line?.checked).toBe(false);
  });

  it("стрелковая: цель на земле (без altitude) — обе галочки высоты не ставятся", () => {
    const weapon = weaponFor();
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    const target = actorFor();
    setTargets([target]);
    showAttackDialog(actor, weapon);

    expect(atkMod("Низкая высота цели")?.checked).toBe(false);
    expect(atkMod("Высокая высота цели")?.checked).toBe(false);
  });

  it("рукопашная: цель на Низкой высоте — недосягаема (autofail), атакующий на земле", () => {
    const weapon = weaponFor({ weaponClass: "melee" });
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    const target = actorFor({ movement: { altitude: "low" } });
    setTargets([target]);
    showAttackDialog(actor, weapon);

    expect(atkMod("Цель в полёте (Низкая/Высокая) — рукопашная недосягаема"))
      .toMatchObject({ autofail: true, disabled: false, checked: true });
  });

  it("рукопашная: цель на Высокой высоте — недосягаема (autofail)", () => {
    const weapon = weaponFor({ weaponClass: "melee" });
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    const target = actorFor({ movement: { altitude: "high" } });
    setTargets([target]);
    showAttackDialog(actor, weapon);

    expect(atkMod("Цель в полёте (Низкая/Высокая) — рукопашная недосягаема"))
      .toMatchObject({ autofail: true, disabled: false, checked: true });
  });

  it("рукопашная: цель на Низкой, атакующий ТОЖЕ на Низкой — досягаема как обычно", () => {
    const weapon = weaponFor({ weaponClass: "melee" });
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none", movement: { altitude: "low" } });
    const target = actorFor({ movement: { altitude: "low" } });
    setTargets([target]);
    showAttackDialog(actor, weapon);

    expect(atkMod("Цель в полёте (Низкая/Высокая) — рукопашная недосягаема")?.checked).toBe(false);
  });

  it("рукопашная: цель на земле — блок не ставится (Приземная/наземная — без ограничений)", () => {
    const weapon = weaponFor({ weaponClass: "melee" });
    const actor  = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    const target = actorFor({ movement: { altitude: "ground" } });
    setTargets([target]);
    showAttackDialog(actor, weapon);

    expect(atkMod("Цель в полёте (Низкая/Высокая) — рукопашная недосягаема")?.checked).toBe(false);
  });
});

describe("Гиро-Стабилизированное — штраф стрельбы с седла (нестабильная платформа верхом)", () => {
  function mountedRider(speed, over = {}) {
    const a = actorFor({
      items: [], fatigue: { value: 0 }, aiming: "none",
      mount: { uuid: "Actor.bike", role: "rider", speed },
      ...over
    });
    a.update = async () => {};
    return a;
  }
  function fieldValue() {
    const m = html().match(/id="atk-mount-ranged"[^>]*value="(-?\d+)"/);
    return m ? Number(m[1]) : null;
  }

  beforeEach(() => {
    globalThis.game.actors = [{ uuid: "Actor.bike", type: "vehicle", system: {} }];
  });

  it("верхом, Натиск, без Гиро-стаба — штраф −30 как обычно", () => {
    const actor = mountedRider("charge");
    showAttackDialog(actor, weaponFor({ rof_single: 1 }));
    expect(fieldValue()).toBe(-30);
  });

  it("верхом, Натиск, с Гиро-стабом — штраф снят целиком (0)", () => {
    const actor = mountedRider("charge");
    showAttackDialog(actor, weaponFor({ rof_single: 1, weaponProps: [{ key: "gyroStabilized" }] }));
    expect(fieldValue()).toBe(0);
  });
});
