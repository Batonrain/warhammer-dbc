// test/combat/baleful-dirge-hearers.test.mjs
//
// Разведка п.5 «видит или слышит»: карточка Мрачного Плача сама называет, кто
// слышит певца в 30 м (combat/perception-scene.mjs::tokensThatHear) —
// глухой и стоящий дальше не попадают.

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { useBalefulDirge } from "../../module/combat/baleful-dirge.mjs";

const DIRGE = { type: "talent", name: "Baleful Dirge / Мрачный Плач", system: {} };

const actor = (name, { items = [], deaf = false } = {}) => ({
  id: name, uuid: `Actor.${name}`, name, type: "character", items,
  system: { conditions: deaf ? { deafened: true } : {} },
  setFlag: async () => {}, getFlag: () => undefined
});
const token = (a, x) => {
  const document = { id: `tok-${a.id}`, x, y: 0, width: 1, height: 1, elevation: 0, actor: a };
  return { actor: a, document };
};

let saved;
beforeEach(() => { resetCaptured(); saved = globalThis.canvas; });
afterEach(() => { globalThis.canvas = saved; });

describe("Мрачный Плач — кто слышит", () => {
  it("в 30 м слышат, глухой и дальний — нет, сам певец не в списке", async () => {
    const singer = actor("Певец", { items: [DIRGE] });
    const sTok = token(singer, 0);
    singer.getActiveTokens = () => [sTok];
    const near = token(actor("Рядом"), 1000);          // 10 м
    const deaf = token(actor("Глухой", { deaf: true }), 500);
    const far = token(actor("Далеко"), 4000);           // 40 м
    globalThis.canvas = { ready: true, scene: { grid: { size: 100, distance: 1 } }, tokens: { placeables: [sTok, near, deaf, far] } };
    await useBalefulDirge(singer);
    const html = captured.chat[0].content;
    expect(html).toContain("Слышат сейчас: Рядом.");
    expect(html).not.toContain("Глухой");
    expect(html).not.toContain("Далеко");
  });

  it("спрятанный ГМом токен не называется; имя — токена, а не актора", async () => {
    const singer = actor("Певец", { items: [DIRGE] });
    const sTok = token(singer, 0);
    singer.getActiveTokens = () => [sTok];
    const hidden = token(actor("Культист-предатель"), 500);
    hidden.document.hidden = true;
    const masked = token(actor("Настоящее Имя"), 600);
    masked.document.name = "Тёмная фигура";
    globalThis.canvas = { ready: true, scene: { grid: { size: 100, distance: 1 } }, tokens: { placeables: [sTok, hidden, masked] } };
    await useBalefulDirge(singer);
    const html = captured.chat[0].content;
    expect(html).toContain("Слышат сейчас: Тёмная фигура.");
    expect(html).not.toContain("Культист");
    expect(html).not.toContain("Настоящее Имя");
  });

  it("без сцены — строки нет, карточка как раньше", async () => {
    const singer = actor("Певец", { items: [DIRGE] });
    singer.getActiveTokens = () => [];
    globalThis.canvas = {};
    await useBalefulDirge(singer);
    expect(captured.chat[0].content).not.toContain("Слышат сейчас");
  });
});
