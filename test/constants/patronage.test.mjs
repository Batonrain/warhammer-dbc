import { describe, it, expect, vi, afterEach } from "vitest";
import {
  godRelationCat, skillGodOf, skillPatronCat, talentGodKeyOf, talentPatronCat,
  CHAR_STEREOTYPES, charStereotypesFor, charPatronCat, mixedCat, PRICING_MODES,
  worldAdvancePricingMode, effectivePricingMode, DEFAULT_PRICING_MODE, registerAdvancePricingSettings, refreshTalentGodIndex
} from "../../module/constants/patronage.mjs";
import { packDocuments, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";

describe("матрица отношений Богов", () => {
  it("Бог сам к себе — Союзный", () => {
    expect(godRelationCat("khorne", "khorne")).toBe("ally");
    expect(godRelationCat("slaanesh", "slaanesh")).toBe("ally");
  });
  it("крест-накрест враждебные пары", () => {
    expect(godRelationCat("khorne", "slaanesh")).toBe("enemy");
    expect(godRelationCat("slaanesh", "khorne")).toBe("enemy");
    expect(godRelationCat("nurgle", "tzeentch")).toBe("enemy");
    expect(godRelationCat("tzeentch", "nurgle")).toBe("enemy");
  });
  it("прочие пары Богов — Нейтральные", () => {
    expect(godRelationCat("khorne", "nurgle")).toBe("neutral");
    expect(godRelationCat("khorne", "tzeentch")).toBe("neutral");
    expect(godRelationCat("slaanesh", "nurgle")).toBe("neutral");
    expect(godRelationCat("slaanesh", "tzeentch")).toBe("neutral");
  });
  it("Неделимый (и пустое значение) всегда Нейтрален — даже сам к себе", () => {
    expect(godRelationCat("undivided", "undivided")).toBe("neutral");
    expect(godRelationCat("", "")).toBe("neutral");
    expect(godRelationCat("khorne", "undivided")).toBe("neutral");
    expect(godRelationCat("khorne", "")).toBe("neutral");
  });
});

describe("Бог Навыка", () => {
  it("прямой Бог по таблице книги", () => {
    expect(skillGodOf("dodge")).toBe("slaanesh");
    expect(skillGodOf("athletics")).toBe("khorne");
    expect(skillGodOf("awareness")).toBe("undivided");
  });
  it("исключение: Forbidden Lore (Heresy) — Нургл вместо Тзинча группы", () => {
    expect(skillGodOf("forbiddenLore")).toBe("tzeentch");
    expect(skillGodOf("forbiddenLore", "Heresy")).toBe("nurgle");
    expect(skillGodOf("forbiddenLore", "Daemons")).toBe("tzeentch");
  });
  it("skillPatronCat считает отношение Бог Навыка ↔ Бог персонажа", () => {
    expect(skillPatronCat("dodge", "", "slaanesh")).toBe("ally");
    expect(skillPatronCat("dodge", "", "khorne")).toBe("enemy");
    expect(skillPatronCat("dodge", "", "nurgle")).toBe("neutral");
  });
});

describe("Бог Таланта (из TALENT_LIBRARY)", () => {
  it("реальные записи библиотеки", () => {
    expect(talentGodKeyOf("Combat Formation / Боевое Построение")).toBe("tzeentch");
    expect(talentGodKeyOf("Combat Sense / Чувство Боя")).toBe("undivided");
    expect(talentGodKeyOf("Lightning Reflexes / Молниеносные Рефлексы")).toBe("slaanesh");
  });
  it("незнакомое имя (Элитный Архетип, руками заведённый ГМом) — Неделимый/Нейтрально", () => {
    expect(talentGodKeyOf("Такого таланта нет")).toBe("undivided");
  });
  // Цену считает подпись Бога из пака: английский ключ («khorne») словарь
  // подписей не узнаёт, и Талант своего Бога стоил как нейтральный (t dfnf).
  it("Бог каждого Таланта пака записан русской подписью", () => {
    const allowed = new Set(["", "Неделимый", "Кхорн", "Тзинч", "Нургл", "Слаанеш"]);
    const wrong = packDocuments("talents", "talent")
      .filter(({ doc }) => !allowed.has(doc.system.god ?? "")).map(({ doc }) => `${doc.name}: ${doc.system.god}`);
    expect(wrong).toEqual([]);
  }, PACK_SCAN_TIMEOUT);
  it("«Железный Гнев» последователю Кхорна — дружественный, Слаанеш — враждебный", async () => {
    const saved = globalThis.game;
    const index = packDocuments("talents", "talent").map(({ doc }) => ({ name: doc.name, system: doc.system }));
    globalThis.game = { ...saved, packs: { get: () => ({ getIndex: async () => index }) } };
    try {
      await refreshTalentGodIndex();
      expect(talentPatronCat("Iron Wrath / Железный Гнев", "khorne")).toBe("ally");
      expect(talentPatronCat("Iron Wrath / Железный Гнев", "slaanesh")).toBe("enemy");
    } finally {
      globalThis.game = { ...saved, packs: { get: () => null } };
      await refreshTalentGodIndex();
      globalThis.game = saved;
    }
  }, PACK_SCAN_TIMEOUT);
  it("talentPatronCat", () => {
    expect(talentPatronCat("Lightning Reflexes / Молниеносные Рефлексы", "slaanesh")).toBe("ally");
    expect(talentPatronCat("Lightning Reflexes / Молниеносные Рефлексы", "khorne")).toBe("enemy");
  });
});

describe("стереотипы Покровительства для Характеристик", () => {
  it("12 стереотипов, по 3 на Бога", () => {
    expect(CHAR_STEREOTYPES).toHaveLength(12);
    for (const god of ["slaanesh", "nurgle", "khorne", "tzeentch"]) {
      expect(charStereotypesFor(god)).toHaveLength(3);
    }
  });
  it("Неделимый — стереотипов нет (wdbc-yyxy: строка выбора должна скрываться)", () => {
    expect(charStereotypesFor("undivided")).toHaveLength(0);
    expect(charStereotypesFor("")).toHaveLength(0);
  });
  it("союзная и враждебные характеристики по книге (Танцор Клинка)", () => {
    expect(charPatronCat("ag", "slaanesh", "slaanesh-dancer")).toBe("ally");
    expect(charPatronCat("int", "slaanesh", "slaanesh-dancer")).toBe("enemy");
    expect(charPatronCat("t", "slaanesh", "slaanesh-dancer")).toBe("enemy");
    expect(charPatronCat("s", "slaanesh", "slaanesh-dancer")).toBe("neutral");
  });
  it("без Покровителя или без стереотипа — всегда Нейтрально", () => {
    expect(charPatronCat("ag", "", "")).toBe("neutral");
    expect(charPatronCat("ag", "slaanesh", "")).toBe("neutral");
  });
  it("стереотип чужого Бога не действует (защита от рассинхрона данных)", () => {
    expect(charPatronCat("ag", "khorne", "slaanesh-dancer")).toBe("neutral");
  });
});

describe("Смешанная система — таблица комбинаций", () => {
  it("все 9 комбинаций по книге", () => {
    expect(mixedCat("ally", "ally")).toBe("ally");
    expect(mixedCat("ally", "neutral")).toBe("ally");
    expect(mixedCat("ally", "enemy")).toBe("neutral");
    expect(mixedCat("neutral", "ally")).toBe("ally");
    expect(mixedCat("neutral", "neutral")).toBe("neutral");
    expect(mixedCat("neutral", "enemy")).toBe("enemy");
    expect(mixedCat("enemy", "ally")).toBe("neutral");
    expect(mixedCat("enemy", "neutral")).toBe("enemy");
    expect(mixedCat("enemy", "enemy")).toBe("enemy");
  });
});

describe("режим цены — мировой и per-actor", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("PRICING_MODES перечисляет три режима", () => {
    expect(Object.keys(PRICING_MODES).sort()).toEqual(["aptitude", "mixed", "patronage"]);
  });
  it("без game.settings — фолбэк на Склонности (прежнее единственное поведение)", () => {
    expect(worldAdvancePricingMode()).toBe("aptitude");
  });
  it("мировое умолчание — Покровительство, как в книге (решение 04.10.2026)", () => {
    expect(DEFAULT_PRICING_MODE).toBe("patronage");
    const register = vi.fn();
    vi.stubGlobal("game", { settings: { register } });
    registerAdvancePricingSettings();
    const [scope, key, cfg] = register.mock.calls[0];
    expect([scope, key]).toEqual(["warhammer-dbc", "advancePricingMode"]);
    expect(cfg.default).toBe("patronage");
    expect(Object.keys(cfg.choices)).toContain(cfg.default);
  });
  it("effectivePricingMode: personal-оверрайд важнее мирового", () => {
    const actor = { system: { pricingModeOverride: "patronage" } };
    expect(effectivePricingMode(actor)).toBe("patronage");
    expect(effectivePricingMode({ system: { pricingModeOverride: "" } })).toBe("aptitude");
  });
});

describe("кэш Талантов Элитных Архетипов (isEliteTalent)", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("по специализации самого предмета — без кэша", async () => {
    const { isEliteTalent } = await import("../../module/constants/patronage.mjs");
    expect(isEliteTalent("Любой", "Элитный архетип: Архимаг")).toBe(true);
    expect(isEliteTalent("Любой", "Melee")).toBe(false);
  });
  it("по имени из индекса пака, когда специализации у предмета нет", async () => {
    const { isEliteTalent, refreshTalentGodIndex } = await import("../../module/constants/patronage.mjs");
    const getIndex = vi.fn(async () => [
      { name: "Elite Only / Только Элитный", system: { god: "", specialization: "Элитный архетип: Тест" } },
      { name: "Plain / Обычный", system: { god: "", specialization: "" } }
    ]);
    vi.stubGlobal("game", { packs: { get: () => ({ getIndex }) } });
    await refreshTalentGodIndex();
    expect(getIndex).toHaveBeenCalledWith({ fields: ["system.god", "system.specialization"] });
    expect(isEliteTalent("Elite Only / Только Элитный")).toBe(true);
    expect(isEliteTalent("Plain / Обычный")).toBe(false);
  });
});
