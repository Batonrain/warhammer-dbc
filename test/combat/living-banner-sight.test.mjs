// Живой Стяг: соратник в поле зрения находится по TokenDocument (живая проверка pr-584).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { alliesSeeingDocs } from "../../module/combat/living-banner.mjs";

const grid = { size: 100, distance: 1 };
const doc = (id, x, y, sight = { range: 0, angle: 360 }) => ({ id, x, y, width: 1, height: 1, rotation: 0, elevation: 0, sight });

describe("Живой Стяг — кто видит Герольда", () => {
  it("соратник рядом видит, дальний — нет", () => {
    const herald = doc("h", 0, 0);
    const near = doc("a", 500, 0);
    const far = doc("b", 10000, 0);
    expect(alliesSeeingDocs(herald, [near, far], grid).map(d => d.id)).toEqual(["a"]);
  });
});

// Ответ Сергея 26.12 (9А): окно соратников — отметка и причина у каждого.
describe("Живой Стяг — строки окна соратников", () => {
  it("видящий отмечен «видит», дальний — без отметки; сам Герольд в список не идёт", async () => {
    const { bannerAllyChoices } = await import("../../module/combat/living-banner.mjs");
    const herald = doc("h", 0, 0);
    const rows = bannerAllyChoices(herald, [herald, doc("a", 500, 0), doc("b", 10000, 0)], grid);
    expect(rows.map(r => [r.doc.id, r.checked, r.reason])).toEqual([["a", true, "видит"], ["b", false, "не видит, не слышит"]]);
  });
  it("слышит, но не видит — отмечен «слышит»", async () => {
    const { bannerAllyChoices } = await import("../../module/combat/living-banner.mjs");
    const rows = bannerAllyChoices(doc("h", 0, 0), [doc("a", 500, 0)], grid, { sightBlocked: () => true });
    expect(rows[0]).toMatchObject({ checked: true, reason: "слышит" });
  });
});
