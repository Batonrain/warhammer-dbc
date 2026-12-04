import { describe, it, expect } from "vitest";
import { possessionStep, possessionBarredRemaining, possessionBarKey, possessionInRange, POSSESSION_BAR_SECONDS }
  from "../../module/rules/possession-attack.mjs";
import { collapseOwnPowers, foreignPowersOn } from "../../module/rules/warp-effect-guard.mjs";
import { effectAppliesTo } from "../../module/rules/resolve-test.mjs";
import { possessionResistReroll } from "../../module/rules/psychic-resist-reroll.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const side = (success, deg, threshold = 40, unnatural = false) => ({ success, deg, threshold, unnatural });

describe("possessionStep — расширенный тест W vs W (wdbc-q267)", () => {
  it("копит чистые Успехи атакующего и вселяет на +5", () => {
    let r = possessionStep(0, side(true, 3), side(false, 1));
    expect(r.tally).toBe(4);
    expect(r.outcome).toBe("continue");
    r = possessionStep(r.tally, side(true, 1), side(true, 1, 30));
    expect(r.outcome).toBe("possessed");
  });

  it("жертва отбивается на −5", () => {
    const r = possessionStep(-2, side(false, 2), side(true, 1));
    expect(r.tally).toBe(-5);
    expect(r.outcome).toBe("repelled");
  });

  it("Unnatural W атакующего не спасает его «ничьей» при проигрыше", () => {
    const r = possessionStep(0, side(false, 1, 40, true), side(true, 2, 40, false));
    expect(r.delta).toBeLessThan(0);
  });

  it("Unnatural W жертвы по-прежнему даёт ей «ничью» по общему правилу", () => {
    const r = possessionStep(0, side(true, 2, 30), side(false, 1, 50, true));
    // ничья решается Пределом — у жертвы выше, она берёт 1
    expect(r.delta).toBe(-1);
  });
});

describe("Психический Обвал и область possession", () => {
  it("автопобеда жертвы: проигранный тест — её Успехи, минимум 1; выигранный не меняется", () => {
    expect(possessionStep(0, side(true, 5), side(true, 2), { autoWin: true }).delta).toBe(-2);
    expect(possessionStep(0, side(true, 5), side(false, 3), { autoWin: true }).delta).toBe(-1);
    expect(possessionStep(4, side(true, 6), side(false, 3), { autoWin: true }).outcome).toBe("continue");
    const won = possessionStep(0, side(false, 2), side(true, 3));
    expect(possessionStep(0, side(false, 2), side(true, 3), { autoWin: true }).delta).toBe(won.delta);
  });
  it("плата Обвала: свои силы на себе/своём оружии, не «Рана в Реальности»; чужие — нацеленные на персонажа", () => {
    const p = (id, sys = {}, flags = {}) => ({ id, uuid: `U.${id}`, type: "psychicPower", system: { isSustained: true, ...sys }, flags: { "warhammer-dbc": flags } });
    const me = { uuid: "Actor.me", items: [p("a"), p("b", { sustainedTargetUuid: "Actor.x" }), p("c", {}, { woundFree: true }),
      p("d", { sustainedTargetUuid: "Actor.me.Item.sword" }), p("e", { isSustained: false })] };
    expect(collapseOwnPowers(me, "woundFree").map(i => i.id)).toEqual(["a", "d"]);
    const foe = { uuid: "Actor.foe", items: [p("f", { sustainedTargetUuid: "Actor.me" }), p("g")] };
    expect(foreignPowersOn(me, [me, foe, foe]).map(i => i.id)).toEqual(["f"]);
  });
  it("область possession срабатывает только на тесте против Одержимости", () => {
    expect(effectAppliesTo("possession", { kind: "characteristic", char: "wp", possession: true })).toBe(true);
    expect(effectAppliesTo("possession", { kind: "characteristic", char: "wp" })).toBe(false);
  });
  it("Солипсизм и Непреклонный перебрасывают тест против Одержимости сами", () => {
    for (const n of ["Solipsism", "Strong Minded"]) {
      const doc = allPackDocuments("talents").find(({ doc }) => doc.name.startsWith(`${n} /`)).doc;
      const actor = { type: "character", system: {}, items: [{ ...doc, id: "t", system: { ...doc.system, purchased: true } }] };
      expect(possessionResistReroll(actor, { system: {}, items: [] })?.rolls, n).toBe(2);
    }
  });
});

describe("запрет 24 ч и дистанция", () => {
  it("считает остаток запрета только для отбившей цели", () => {
    const barred = { [possessionBarKey("Actor.v")]: 1000 };
    expect(possessionBarredRemaining(barred, "Actor.v", 1000 + 3600)).toBe(POSSESSION_BAR_SECONDS - 3600);
    expect(possessionBarredRemaining(barred, "Actor.v", 1000 + POSSESSION_BAR_SECONDS)).toBe(0);
    expect(possessionBarredRemaining(barred, "Actor.x", 0)).toBe(0);
  });
  it("ключ флага не содержит точек: uuid Actor.xxx не раскладывается во вложенный объект", () => {
    const key = possessionBarKey("Actor.abc123");
    expect(key).not.toContain(".");
    const barred = { [key]: 500 };
    expect(possessionBarredRemaining(barred, "Actor.abc123", 500 + 60)).toBe(POSSESSION_BAR_SECONDS - 60);
  });
  it("не далее W.b метров; без токенов не мешает", () => {
    expect(possessionInRange(5, 5)).toBe(true);
    expect(possessionInRange(5, 6)).toBe(false);
    expect(possessionInRange(5, null)).toBe(true);
  });
});
