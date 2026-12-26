// Обход акторов по времени мира — не чаще раза в игровую минуту, dt пропущенных сдвигов не теряется.
import { describe, it, expect } from "vitest";
import { sweepEveryMinute } from "../../module/helpers/serial-queue.mjs";

describe("sweepEveryMinute", () => {
  it("внутри минуты пропускает, на новой минуте отдаёт сумму dt", () => {
    const gate = sweepEveryMinute();
    expect(gate(0, 0)).toBe(0);        // первый вызов — запуск
    expect(gate(2, 2)).toBeNull();
    expect(gate(58, 56)).toBeNull();
    expect(gate(61, 3)).toBe(61);      // 2 + 56 + 3
    expect(gate(3661, 3600)).toBe(3600); // прокрутка на час — сразу
  });
});
