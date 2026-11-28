// test/rules/psyker-only.test.mjs
// Навыки только для псайкеров (core-12-m п.4): Psyniscience и Forbidden Lore
// (Warp, Daemons and Psykers) — только псайкер; пробудившийся получает доступ сразу.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { psykerOnlyBlock } from "../../module/rules/psyker-only.mjs";
import { setGroupEntryField } from "../../module/sheets/tabs/advance.mjs";

const who = (isPsyker = false) => ({ system: { isPsyker, psyker: { rating: 0 } } });

describe("только для псайкеров", () => {
  it("Психочутьё не-псайкеру — нельзя, псайкеру — можно", () => {
    expect(psykerOnlyBlock(who(), { skill: "psyniscience", rank: "knows" })).toMatch(/псайкер/);
    expect(psykerOnlyBlock(who(true), { skill: "psyniscience", rank: "knows" })).toBe("");
  });
  it("FL (Warp, Daemons and Psykers) — по признаку специализации", () => {
    expect(psykerOnlyBlock(who(), { group: "forbiddenLore", specKey: "warpDaemonsPsykers", rank: "knows" })).toMatch(/Варп, Демоны и Псайкеры/);
    expect(psykerOnlyBlock(who(), { group: "forbiddenLore", specKey: "heresy", rank: "knows" })).toBe("");
  });
  it("необученный ранг ставить можно всегда", () => {
    expect(psykerOnlyBlock(who(), { skill: "psyniscience", rank: "untrained" })).toBe("");
  });
  it("покупка ранга специализации не-псайкером отклоняется", async () => {
    const a = { ...who(), system: { ...who().system, groupSkills: { forbiddenLore: [{ specKey: "warpDaemonsPsykers", specialty: "Варп", rank: "untrained" }] } },
      update: async () => { throw new Error("не должно писать"); } };
    expect(await setGroupEntryField(a, "forbiddenLore", 0, "rank", "knows")).toBe(false);
  });
});
