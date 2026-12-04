// test/rules/psy-detect.test.mjs — засекание чужой психосилы (справка «Варп-зрение» п.2–3, 5, 6, 10а).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import {
  warpSightKind, psySenseDetects, warpSightPowerBoost, psyUnderstanding, psyDetectLine, hasWarpSense, sustainsWarpSightPower
} from "../../module/rules/psy-detect.mjs";
import { hasWarpSightNow } from "../../module/rules/predicates.mjs";
import { detectionFor } from "../../module/combat/psy-detect.mjs";

const NS = "warhammer-dbc";
const tech = (name, sustained, id = name) => ({ id, type: "techPower", name, system: { sustained } });
const trait = (name, flags = {}) => ({ type: "trait", name, flags: { [NS]: flags } });

describe("Варп-зрение: полное, размытое, нет", () => {
  it("Черта Warp Sight — полное; Runic Scan — размытое, даже с выданной им Чертой; Interrupt — полное", () => {
    expect(warpSightKind({ items: [trait("Warp Sight / Варп-Зрение")] }, hasWarpSightNow)).toBe("full");
    const scan = tech("Runic Scan / Руническое Сканирование", true, "scan1");
    expect(warpSightKind({ items: [scan, trait("Warp Sight / Варп-Зрение", { grantedByItem: "scan1" })] }, hasWarpSightNow)).toBe("blurred");
    expect(warpSightKind({ items: [tech("Runic Interrupt / Руническое Прерывание", true)] }, hasWarpSightNow)).toBe("full");
    expect(warpSightKind({ items: [tech("Runic Scan / Руническое Сканирование", false)] }, hasWarpSightNow)).toBe("");
  });
});

describe("Пси-чутьё по сохранённому броску", () => {
  const sense = { rv: 25, threshold: 50, deg: 3 };
  it("без Шёпота засекает с Успехами броска; Шёпот −10×X сдвигает Порог", () => {
    expect(psySenseDetects(sense)).toEqual({ detected: true, deg: 3, reroll: false });
    expect(psySenseDetects(sense, { whisperX: 2 })).toEqual({ detected: true, deg: 1, reroll: false });
    expect(psySenseDetects(sense, { whisperX: 3 }).detected).toBe(false);
  });
  it("Безопасный режим Шёпота — успех нужно перебросить; автоуспех засекает всегда", () => {
    expect(psySenseDetects(sense, { whisperX: 1, safe: true }).reroll).toBe(true);
    expect(psySenseDetects({ auto: true, deg: 2 }, { whisperX: 3 })).toEqual({ detected: true, deg: 2, reroll: false });
  });
  it("психосила Warp-Sight: успех +PR Успехов (и при пересчёте), провал — успех с ½PR", () => {
    expect(warpSightPowerBoost({ success: true, deg: 1 }, 4)).toEqual({ success: true, deg: 5 });
    expect(warpSightPowerBoost({ success: false, deg: 2 }, 5)).toEqual({ success: true, deg: 3 });
    expect(psySenseDetects({ rv: 25, threshold: 50, bonusDeg: 4 }).deg).toBe(7);
  });
});

describe("что понял засёкший", () => {
  const det = { items: [{ type: "psychicPower", name: "Smite / Кара" }] };
  it("знает силу — целиком; дисциплина в Фокусе — целиком; иначе — дисциплина; Белый Шум и Runic Scan — без природы", () => {
    expect(psyUnderstanding(det, { powerName: "Smite / Кара" })).toBe("full");
    expect(psyUnderstanding({ items: [] }, { powerName: "X", discipline: "telepathy", focusDisciplines: ["telepathy"] })).toBe("full");
    expect(psyUnderstanding({ items: [] }, { powerName: "X", discipline: "telepathy" })).toBe("discipline");
    expect(psyUnderstanding(det, { powerName: "Smite / Кара", whiteNoise: true })).toBe("noise");
    expect(psyUnderstanding(det, { powerName: "Smite / Кара", blurred: true })).toBe("blurred");
    expect(psyDetectLine("discipline", { casterName: "Б", disciplineLabel: "Телепатия" })).toMatch(/Телепатия.*Forbidden Lore/);
  });
});

describe("кто засекает манифестацию", () => {
  const ev = { powerName: "Smite / Кара", discipline: "telekinesis", whisperX: 0, safe: false, whiteNoise: false };
  const actor = (items, flags = {}) => ({ items, system: {}, flags: { [NS]: flags } });
  it("Варп-зрение — всегда; Пси-чутьё — по броску; без них — никто; Warp Sense без Пси-чутья — кнопка", () => {
    expect(detectionFor(actor([trait("Warp Sight / Варп-Зрение")]), ev)).toMatchObject({ how: "Варп-зрение", level: "discipline" });
    expect(detectionFor(actor([], { psySenseUntilNextTurn: { rv: 20, threshold: 40, deg: 3 } }), ev)).toMatchObject({ how: "Пси-чутьё", deg: 3 });
    expect(detectionFor(actor([]), ev)).toBeNull();
    expect(detectionFor(actor([{ type: "talent", name: "Warp Sense / Варп-Чутьё" }]), ev)).toEqual({ level: null, offerWarpSense: true });
    expect(hasWarpSense({ items: [{ type: "talent", name: "Warp Sense / Варп-Чутьё" }] })).toBe(true);
    expect(sustainsWarpSightPower({ items: [{ type: "psychicPower", name: "Warp Sight / Варп-Зрение", system: { isSustained: true } }] })).toBe(true);
  });
});

describe("Пси-капюшон засёкшего (п.4)", async () => {
  const { psyHoodMode } = await import("../../module/combat/psy-detect.mjs");
  it("псайкер — W×1 м; Руническое Прерывание — I м; прочие — нет", () => {
    expect(psyHoodMode({ items: [], system: { psyker: { rating: 3 }, characteristics: { wp: { total: 42 } } } })).toEqual({ mode: "psy", range: 42 });
    expect(psyHoodMode({ items: [tech("Runic Interrupt / Руническое Прерывание", true)], system: { characteristics: { int: { total: 50 } } } })).toEqual({ mode: "tech", range: 50 });
    expect(psyHoodMode({ items: [], system: {} })).toBeNull();
  });
});

describe("Око Мщения засекается Пси-чутьём 3+ (п.7)", async () => {
  const { announceWarpAnomaly } = await import("../../module/combat/psy-detect.mjs");
  it("Варп-зрение — всегда, Пси-чутьё — только с 3+ Успехами", async () => {
    const mk = (name, items, flags = {}) => ({ name, items, system: {}, flags: { [NS]: flags }, uuid: `Actor.${name}` });
    const src = mk("Стрелок", []);
    const seer = mk("Видящий", [trait("Warp Sight / Варп-Зрение")]);
    const weak = mk("Слабый", [], { psySenseUntilNextTurn: { deg: 2 } });
    const strong = mk("Сильный", [], { psySenseUntilNextTurn: { deg: 3 } });
    globalThis.canvas = { scene: { tokens: [src, seer, weak, strong].map(actor => ({ actor })) } };
    globalThis.ChatMessage = { create: async () => null, getSpeaker: () => ({}) };
    const prevUser = game.user, prevUsers = game.users, prevSocket = game.socket;
    try {
      game.user = { id: "gm", isGM: true };
      expect(await announceWarpAnomaly(src, { label: "x", minDeg: 3 })).toEqual(["Видящий", "Сильный"]);
      // спрятанный токен ГМа засекающим не считается
      globalThis.canvas.scene.tokens[1].hidden = true;
      expect(await announceWarpAnomaly(src, { label: "x", minDeg: 3 })).toEqual(["Сильный"]);
      // игрок сам не рассылает — запрос ГМу (автор шёпотов видел бы засаду, ревью 01.12)
      const emitted = [];
      game.user = { id: "u1", isGM: false }; game.users = { activeGM: { id: "gm" } }; game.socket = { emit: (_c, p) => emitted.push(p) };
      expect(await announceWarpAnomaly(src, { label: "x", minDeg: 3 })).toEqual([]);
      expect(emitted[0]).toMatchObject({ action: "psyDetect", kind: "anomaly", casterUuid: "Actor.Стрелок", minDeg: 3 });
    } finally { game.user = prevUser; game.users = prevUsers; game.socket = prevSocket; }
  });
});
