// Портрет и токен: Tokenizer одной правкой пишет X.Avatar.webp и X.Token.webp,
// и токен с рамкой не должен затираться портретом.
import { describe, it, expect } from "vitest";
import { tokenSrcForPortrait, wantsTokenRing } from "../../module/documents/token-art.mjs";

describe("картинка токена при смене портрета", () => {
  it("заданную той же правкой не трогает (Tokenizer)", () => {
    expect(tokenSrcForPortrait({ oldImg: "a.webp", newImg: "x.Avatar.webp?1", tokenSrc: "a.webp",
      explicit: "x.Token.webp?1" })).toBeUndefined();
  });
  it("токен-портрет идёт за портретом, метка времени не мешает", () => {
    expect(tokenSrcForPortrait({ oldImg: "a.webp?1", newImg: "b.webp", tokenSrc: "a.webp?2" })).toBe("b.webp");
  });
  it("свою картинку токена смена портрета не затирает", () => {
    expect(tokenSrcForPortrait({ oldImg: "a.webp", newImg: "b.webp", tokenSrc: "x.Token.webp" })).toBeUndefined();
  });
});

describe("кому нужно кольцо", () => {
  it("токену-портрету — да, токену с рамкой — нет", () => {
    expect(wantsTokenRing({ type: "character", img: "a.webp?1", tokenSrc: "a.webp" })).toBe(true);
    expect(wantsTokenRing({ type: "character", img: "x.Avatar.webp", tokenSrc: "x.Token.webp" })).toBe(false);
  });
  it("кораблю, технике и звёздной системе — нет", () => {
    for (const type of ["ship", "vehicle", "starSystem"])
      expect(wantsTokenRing({ type, img: "a.svg", tokenSrc: "a.svg" })).toBe(false);
  });
});
