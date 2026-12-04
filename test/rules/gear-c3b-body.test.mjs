// test/rules/gear-c3b-body.test.mjs — снаряжение С-3б «тело и урон» (core стр. 243).
import { describe, it, expect } from "vitest";
import {
  cilicePartner, ciliceShare, ciliceReceived, thornHeartOf, thornHeartWeight, thornHeartReduce,
  falconGripFor, isSilverFangsBite, gravchuteMod, gravchuteFailHeight, choirOf, choirSoulGain, choirSouls
} from "../../module/rules/body-gear.mjs";
import { powerFieldChance } from "../../module/rules/weapon-mod-fumble.mjs";

const NS = "warhammer-dbc";
const item = (flags, quality = "common") => ({ name: Object.keys(flags)[0], system: { quality }, flags: { [NS]: flags } });
const who = (patron, items = [], uuid = Math.random().toString(36)) => ({ uuid, name: patron || "смертный",
  system: { alignment: patron ? "heretic" : "loyalist", patronGod: patron }, items });

describe("Власяницы Переноса", () => {
  it("урон уходит второму носителю пары; без пары — некуда", () => {
    const a = who("", [item({ cilice: true })]);
    const b = who("", [item({ cilice: true })]);
    expect(cilicePartner(a, [a, b])?.actor).toBe(b);
    expect(cilicePartner(a, [a])).toBe(null);
    // тот же персонаж под другим адресом (токен и шаблон в боковой панели) — не пара (ревью #24)
    const tok = { ...who("", [item({ cilice: true })], "Scene.s.Token.t.Actor.x"), id: "x" };
    const tpl = { ...who("", [item({ cilice: true })], "Actor.x"), id: "x" };
    expect(cilicePartner(tok, [tpl])).toBe(null);
    expect(cilicePartner(a, [a, b], { isAliveSouled: x => x !== b })).toBe(null);
  });
  it("метка пары: разные — не пара", () => {
    const a = who("", [item({ cilice: true, ciliceLink: "x" })]);
    const b = who("", [item({ cilice: true, ciliceLink: "y" })]);
    expect(cilicePartner(a, [b])).toBe(null);
  });
  it("Good/Best — только с отдающей на принимающую", () => {
    const send = who("", [item({ cilice: true, ciliceDirection: "send" }, "good")]);
    const recv = who("", [item({ cilice: true, ciliceDirection: "receive" }, "good")]);
    expect(cilicePartner(send, [recv])?.actor).toBe(recv);
    expect(cilicePartner(recv, [send])).toBe(null);
  });
  it("Poor — отдающему половина, второму полный; Best — принимающий −2×W.b", () => {
    expect(ciliceShare(9, item({ cilice: true }))).toEqual({ own: 0, partner: 9 });
    expect(ciliceShare(9, item({ cilice: true }, "poor"))).toEqual({ own: 5, partner: 9 });
    expect(ciliceReceived(9, item({ cilice: true }, "best"), 4)).toBe(1);
    expect(ciliceReceived(9, item({ cilice: true }, "good"), 4)).toBe(9);
  });
});

describe("Терновое Сердце", () => {
  it("у кхорнита не действует; Good — урон от Кхорнита дважды", () => {
    expect(thornHeartOf(who("khorne", [item({ thornHeart: true })]))).toBe(null);
    const heart = item({ thornHeart: true }, "good");
    expect(thornHeartWeight(heart, who("khorne"))).toBe(2);
    expect(thornHeartWeight(item({ thornHeart: true }), who("khorne"))).toBe(1);
  });
  it("слаанешит: k-й урон меньше на k, минимум 1; прочим — как есть", () => {
    const sl = who("slaanesh");
    expect(thornHeartReduce(5, 0, sl)).toBe(4);
    expect(thornHeartReduce(5, 2, sl)).toBe(2);
    expect(thornHeartReduce(2, 4, sl)).toBe(1);
    expect(thornHeartReduce(5, 3, who("nurgle"))).toBe(5);
  });
});

describe("Хватка Ястреба", () => {
  const actor = hand => who("", [item({ falconGrip: true, falconHand: hand })]);
  it("только оружие в руке с перстнями", () => {
    const w = { name: "Меч" };
    expect(falconGripFor(actor("left"), w, { handOf: () => "left" })).toBeTruthy();
    expect(falconGripFor(actor("left"), w, { handOf: () => "right" })).toBe(null);
    expect(falconGripFor(who("", [item({ falconGrip: true })]), w, { handOf: () => "right" })).toBeTruthy();
    // рука оружия не отмечена в HUD — считается правой (ревью #24)
    expect(falconGripFor(actor("right"), w, { handOf: () => null })).toBeTruthy();
    expect(falconGripFor(actor("left"), w, { handOf: () => null })).toBe(null);
  });
  it("Power Field Good/Best ломает на 1–40, Штормовое Поле сильнее", () => {
    expect(powerFieldChance({ falconField: true }, {})).toBe(40);
    expect(powerFieldChance({ falconField: true, stormField: true }, {})).toBe(100);
    expect(powerFieldChance({}, {})).toBe(75);
  });
});

describe("Клыки, Хор, Гравишют", () => {
  it("укус Серебряных Клыков узнаётся по имени оружия", () => {
    expect(isSilverFangsBite({ name: "Silver Fangs / Серебряные Клыки (укус)" })).toBe(true);
    expect(isSilverFangsBite({ name: "Укус" })).toBe(false);
  });
  it("Хор — только слаанешиту; Good — 2 осколка за жертву в Шоке/Подавлении/Горящую", () => {
    expect(choirOf(who("khorne", [item({ nightmareChoir: true })]))).toBe(null);
    expect(choirOf(who("slaanesh", [item({ nightmareChoir: true })]))).toBeTruthy();
    expect(choirSoulGain(item({ nightmareChoir: true }, "good"), { burning: true })).toBe(2);
    expect(choirSoulGain(item({ nightmareChoir: true }, "good"), {})).toBe(1);
    expect(choirSoulGain(item({ nightmareChoir: true }), { shocked: true })).toBe(1);
    expect(choirSouls(item({ nightmareChoir: true, choirSouls: 4 }))).toBe(4);
  });
  it("Гравишют: +30 (Good/Best +40), провал — высота = Провалы", () => {
    expect(gravchuteMod(item({ gravchute: true }))).toBe(30);
    expect(gravchuteMod(item({ gravchute: true }, "best"))).toBe(40);
    expect(gravchuteFailHeight(20, 3)).toBe(3);
    expect(gravchuteFailHeight(2, 5)).toBe(2);
  });
});
