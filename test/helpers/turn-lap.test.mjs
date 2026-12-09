// test/helpers/turn-lap.test.mjs — замер этапов смены Хода (QA лист 7).
import { describe, it, expect } from "vitest";
import { makeTurnLap } from "../../module/helpers/turn-lap.mjs";

describe("замер начала Хода", () => {
  it("быстро — молчит; дольше порога — разбивка по этапам", () => {
    let t = 0; const logs = [];
    const lap = makeTurnLap({ now: () => t, log: m => logs.push(m), thresholdMs: 3000 });
    t = 100; lap("укрытия");
    t = 200; expect(lap("карточка", { report: true })).toBe(null);
    const lap2 = makeTurnLap({ now: () => t, log: m => logs.push(m), thresholdMs: 3000 });
    t = 5200; lap2("конец Хода прежнего");
    t = 5300; const msg = lap2("карточка", { report: true, who: "Хорист" });
    expect(msg).toMatch(/5100 мс до карточки/);
    expect(msg).toMatch(/конец Хода прежнего 5000 мс/);
    expect(logs).toEqual([msg]);
  });
});
