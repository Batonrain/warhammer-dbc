// test/documents/token-ring.test.mjs
//
// Круглый токен из портрета. Foundry умеет рисовать токен кольцом: картинка
// обрезается по кругу и вписывается в клетку, вместо того чтобы лечь на сцену
// портретом во весь рост. Включается это полем prototypeToken.ring.enabled.
//
// Включаем в ПОДГОТОВКЕ данных, а не при создании актора: так кольцо получают
// и уже созданные персонажи, и все существа бестиария — без миграции и без
// правки паков. Тот же приём в системе pf2e: там кольцо тоже проставляется
// подготовкой, а не хранится у каждого актора.

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { WarhammerActor } from "../../module/documents/actor.mjs";

/** Актор без живого Foundry: нужен только прототип токена. */
const actorLike = (ring = {}) => {
  const a = Object.create(WarhammerActor.prototype);
  a.prototypeToken = { ring: { enabled: false, subject: { scale: 1, texture: null }, ...ring } };
  return a;
};

describe("кольцо токена", () => {
  it("включается при подготовке данных", () => {
    const actor = actorLike();

    actor.prepareBaseData();

    expect(actor.prototypeToken.ring.enabled).toBe(true);
  });

  // Картинку кольцу отдельно не задаём: без своей текстуры Foundry берёт
  // картинку самого токена, а она у нас равна портрету. Задать её значило бы
  // закрепить портрет в поле, которое ГМ потом не переопределит выбором токена.
  it("своей картинки кольцу не назначает", () => {
    const actor = actorLike();

    actor.prepareBaseData();

    expect(actor.prototypeToken.ring.subject.texture).toBe(null);
  });

  it("токену с рамкой Tokenizer не включается", () => {
    const actor = actorLike();
    actor.img = "x.Avatar.webp";
    actor.prototypeToken.texture = { src: "x.Token.webp" };

    actor.prepareBaseData();

    expect(actor.prototypeToken.ring.enabled).toBe(false);
  });

  // Ядро собирает токен из исходных данных прототипа: кольцо из подготовки туда
  // не попадает, и на сцену токен вставал без него.
  it("доходит до токена на сцене, явный выбор не перебивает", async () => {
    const proto = Object.getPrototypeOf(WarhammerActor.prototype);
    const saved = proto.getTokenDocument;
    proto.getTokenDocument = async data => data;
    try {
      const actor = actorLike();
      expect(await actor.getTokenDocument({ x: 5 })).toEqual({ x: 5, ring: { enabled: true } });
      expect(await actor.getTokenDocument({ ring: { enabled: false } })).toEqual({ ring: { enabled: false } });
    } finally {
      if (saved) proto.getTokenDocument = saved; else delete proto.getTokenDocument;
    }
  });
});
