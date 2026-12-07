// Разведка п.2: общий сдвиг Календаря кнопкой (helpers/world-clock.mjs).
import { describe, it, expect, afterEach } from "vitest";
import { advanceWorldClock, clockLabel, SHIFT_SECONDS } from "../../module/helpers/world-clock.mjs";

const saved = globalThis.game;
afterEach(() => { globalThis.game = saved; });

describe("advanceWorldClock", () => {
  it("ГМ двигает Календарь сам", async () => {
    let moved = 0;
    globalThis.game = { user: { isGM: true }, time: { advance: async s => { moved += s; } } };
    expect(await advanceWorldClock(SHIFT_SECONDS)).toBe("Календарь сдвинут на 8 ч.");
    expect(moved).toBe(8 * 3600);
  });
  it("игрок времени не двигает — просит ГМа", async () => {
    let moved = 0;
    globalThis.game = { user: { isGM: false }, time: { advance: async s => { moved += s; } } };
    expect(await advanceWorldClock(300)).toBe("Время двигает ГМ — сдвиньте Календарь на 5 мин.");
    expect(moved).toBe(0);
  });
  it("подпись: часы, минуты, вместе", () => {
    expect(clockLabel(3600)).toBe("1 ч");
    expect(clockLabel(5400)).toBe("1 ч 30 мин");
    expect(clockLabel(45)).toBe("45 с");
  });
});
