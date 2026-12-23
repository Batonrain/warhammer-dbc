// test/helpers/bi-name.test.mjs
import { describe, it, expect } from "vitest";
import { splitBiName, mainName, shortSpecialty } from "../../module/helpers/bi-name.mjs";

describe("splitBiName", () => {
  it("главное имя русское, в каком бы порядке ни записали", () => {
    expect(splitBiName("Iron Arm / Железная рука")).toEqual({ main: "Железная рука", alt: "Iron Arm" });
    expect(splitBiName("Железная рука / Iron Arm")).toEqual({ main: "Железная рука", alt: "Iron Arm" });
  });

  it("хвост со специализацией и рейтингом остаётся при русском имени", () => {
    expect(splitBiName("Weapon Training / Владение оружием (Bolt / Болт)"))
      .toEqual({ main: "Владение оружием (Bolt / Болт)", alt: "Weapon Training" });
  });

  it("два русских слова через черту — не перевод, делить нельзя", () => {
    expect(splitBiName("Кулак / Пинок")).toEqual({ main: "Кулак / Пинок", alt: "" });
    expect(splitBiName("Mk IV / Maximus").alt).toBe("");
    expect(splitBiName(undefined)).toEqual({ main: "", alt: "" });
  });
});

describe("shortSpecialty", () => {
  it("оставляет русское имя специализации, остальное не трогает", () => {
    expect(shortSpecialty("High Gothic — Высокий Готик")).toBe("Высокий Готик");
    expect(shortSpecialty("Варп")).toBe("Варп");
    expect(shortSpecialty(undefined)).toBe("");
  });
});

describe("mainName", () => {
  it("снимает номер из имени архетипа", () => {
    expect(mainName("2. Chaos Sorcerer / 2. Чародей Хаоса")).toBe("Чародей Хаоса");
  });
});
