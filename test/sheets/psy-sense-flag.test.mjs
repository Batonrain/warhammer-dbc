// test/sheets/psy-sense-flag.test.mjs — успешное Пси-чутьё запоминается до начала
// следующего Хода (справка Аудита «Варп-зрение» п.1; флаг читает маска Варп-зрения UI).
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { rollPsyniscience } from "../../module/sheets/tabs/psychic.mjs";
import { clearUnseenDetection, PSY_SENSE_FLAG } from "../../module/rules/unseen-attack.mjs";

const actor = () => {
  const flags = {};
  return { flags, items: [], system: { skills: { psyniscience: { rank: "trained", total: 50 } }, characteristics: {} },
    getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; }, unsetFlag: async (_s, k) => { delete flags[k]; } };
};

describe("Пси-чутьё: метка до следующего Хода", () => {
  it("успех — флаг с Успехами, броском и Порогом; начало Хода — снят", async () => {
    const a = actor();
    await rollPsyniscience(a, () => ({ success: true, deg: 2, rv: 30, threshold: 50 }));
    expect(PSY_SENSE_FLAG).toBe("psySenseUntilNextTurn");
    expect(a.flags[PSY_SENSE_FLAG]).toMatchObject({ deg: 2, rv: 30, threshold: 50, auto: false });
    await clearUnseenDetection(a);
    expect(a.flags[PSY_SENSE_FLAG]).toBeUndefined();
  });
  it("провал — метки нет", async () => {
    const a = actor();
    await rollPsyniscience(a, () => ({ success: false, deg: 1, rv: 80, threshold: 50 }));
    expect(a.flags[PSY_SENSE_FLAG]).toBeUndefined();
  });
});
