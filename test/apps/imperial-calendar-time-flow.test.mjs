// Авто-течение времени (module/apps/imperial-calendar.mjs): worldTime в ядре целый,
// поэтому дробные секунды копятся между тактами, а двигает время один главный ГМ.
import "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { _timeFlowTick } from "../../module/apps/imperial-calendar.mjs";

let flow, worldTime;
const origGet = game.settings.get;

/** Реальный час тактами по 2 с; возвращает, сколько прошло игрового времени. */
async function realHour() {
  await _timeFlowTick();                      // первый такт только засекает момент
  for (let i = 0; i < 1800; i++) { vi.advanceTimersByTime(2000); await _timeFlowTick(); }
  return worldTime;
}

beforeEach(async () => {
  vi.useFakeTimers();
  worldTime = 0;
  game.user = { id: "gm-1", isGM: true };
  game.users = { activeGM: { id: "gm-1" } };
  game.combats = [];
  // Округление ядра: BaseWorldTime — целое NumberField.
  game.time = { advance: async s => { worldTime = Math.round(worldTime + s); } };
  game.settings.get = (scope, key) => key === "timeFlow" ? flow : origGet(scope, key);
  flow = { running: false, speed: 1 };
  await _timeFlowTick();                      // сброс после прошлого теста
});
afterEach(() => { vi.useRealTimers(); game.settings.get = origGet; });

describe("авто-течение времени", () => {
  it.each([0.01, 0.1, 0.3, 1, 1.3, 2])("скорость %s: за реальный час проходит час × скорость", async speed => {
    flow = { running: true, speed };
    expect(Math.abs(await realHour() - 3600 * speed)).toBeLessThanOrEqual(1);
  });

  it("второй МИ время не двигает", async () => {
    flow = { running: true, speed: 1 };
    game.user = { id: "gm-2", isGM: true };
    expect(await realHour()).toBe(0);
  });

  it("в начатом бою часы стоят, после боя идут дальше без скачка", async () => {
    flow = { running: true, speed: 1 };
    game.combats = [{ started: true }];
    expect(await realHour()).toBe(0);
    game.combats = [{ started: false }];
    await _timeFlowTick();                    // засекает момент
    vi.advanceTimersByTime(10000); await _timeFlowTick();
    expect(worldTime).toBe(10);
  });
});
