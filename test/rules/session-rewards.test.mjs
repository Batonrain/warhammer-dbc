// test/rules/session-rewards.test.mjs
//
// Экран итогов Сессии (wdbc-ce8e): опыт по книжной таблице, персонально, плюс
// необязательные Порча и Бесчестие.
//
// Проверяется чистая часть — сложение и разбор ввода. Диалог и запись в актора
// сюда не входят: их проверяют живьём, а арифметику должно быть можно
// проверить без запущенной игры.

import { describe, it, expect } from "vitest";
import { partyXp, actorXp, actorRefund, parseRewardAmount, buildRewardRows,
  infamyGain, permanentInfamy, INFAMY_PATH, sessionXpWithFastLearner }
  from "../../module/rules/session-rewards.mjs";
import { XP_CATEGORIES, PARTY_KEYS, EACH_KEYS, REFUND_KEYS, outsideBookRange }
  from "../../module/constants/session-rewards.mjs";

describe("книжная таблица разобрана", () => {
  it("категории есть, и они разделены на партийные и личные", () => {
    expect(XP_CATEGORIES.length).toBeGreaterThanOrEqual(6);
    expect(PARTY_KEYS).toContain("hardship");
    expect(EACH_KEYS).toContain("roleplay");
    // Каждая категория — либо общая, либо личная, третьего нет.
    expect(PARTY_KEYS.length + EACH_KEYS.length).toBe(XP_CATEGORIES.length);
  });

  it("у «Преодоления Трудностей» все пять книжных ступеней", () => {
    const hardship = XP_CATEGORIES.find(c => c.key === "hardship");
    expect(hardship.steps.map(s => s.value)).toEqual([0, 100, 250, 500, 750, 1000]);
  });

  it("у каждой категории есть пояснение книги", () => {
    for (const c of XP_CATEGORIES) expect(c.hint, c.key).toBeTruthy();
  });
});

describe("вилки книги вводятся числом (сверка «Опыт», 04.10.2026)", () => {
  const cat = key => XP_CATEGORIES.find(c => c.key === key);

  it("вилки совпадают с корбуком", () => {
    expect(cat("unknown").range).toEqual({ from: 50, to: 250 });
    expect(cat("creative").range).toEqual({ from: 25, to: 100 });
    expect(cat("roleplay").range).toEqual({ from: 10, to: 50 });
    expect(cat("finale").range).toEqual({ from: 250, to: 750 });
    // «На Ошибках»: 50–250, а за «умер» за сессию — до 500.
    expect(cat("mistakes").range).toEqual({ from: 50, to: 500 });
  });

  it("«Преодоление Трудностей» остаётся списком — у книги дискретные ступени", () => {
    expect(cat("hardship").range).toBeUndefined();
    expect(cat("hardship").steps.length).toBe(6);
  });

  it("подсказки не повторяют значение: иначе выбор показывал бы чужую подпись", () => {
    for (const c of XP_CATEGORIES) {
      const values = (c.suggest ?? []).map(s => s.value);
      expect(new Set(values).size, c.key).toBe(values.length);
    }
  });

  it("любое число принимается, вне вилки — только помечается", () => {
    const unknown = cat("unknown");
    expect(partyXp({ unknown: 100 })).toBe(100);
    expect(outsideBookRange(unknown, 100)).toBe(false);
    expect(outsideBookRange(unknown, 300)).toBe(true);
    expect(outsideBookRange(unknown, 10)).toBe(true);
    // Ноль — «не выдавать», а не нарушение вилки.
    expect(outsideBookRange(unknown, 0)).toBe(false);
    expect(partyXp({ unknown: 300 })).toBe(300);
  });

  it("у возмещения вилки нет — не помечается никогда", () => {
    expect(outsideBookRange(cat("organic"), 5000)).toBe(false);
  });
});

describe("возмещение («Органичное Продвижение»)", () => {
  it("личная категория, входит в сумму персонажа", () => {
    expect(EACH_KEYS).toContain("organic");
    expect(actorXp({ hardship: 500 }, { organic: 120 })).toBe(620);
  });

  it("выделяется отдельно: «Ловит на Лету» на возврат не действует", () => {
    expect(REFUND_KEYS).toEqual(["organic"]);
    expect(actorRefund({ organic: 120, roleplay: 50 })).toBe(120);
    expect(actorRefund({ roleplay: 50 })).toBe(0);
  });

  it("число, вписанное руками, заменяет расчёт — и возмещения отдельно нет", () => {
    expect(actorRefund({ organic: 120 }, 999)).toBe(0);
  });

  it("строка итога несёт возмещение", () => {
    const [row] = buildRewardRows([{ id: "a1", name: "Первый" }],
      { party: { hardship: 100 }, personal: { a1: { organic: 80 } } });
    expect(row.xp).toBe(180);
    expect(row.refund).toBe(80);
  });
});

describe("опыт складывается", () => {
  it("партийная часть — сумма общих категорий", () => {
    expect(partyXp({ hardship: 500, unknown: 150, finale: 0 })).toBe(650);
  });

  it("личные категории идут только своему персонажу", () => {
    const party = { hardship: 500 };
    expect(actorXp(party, { roleplay: 50 })).toBe(550);
    expect(actorXp(party, {})).toBe(500);
  });

  it("вписанное руками число заменяет расчёт целиком", () => {
    expect(actorXp({ hardship: 500 }, { roleplay: 50 }, 999)).toBe(999);
  });

  it("пустая строка в поле «руками» расчёт не отменяет", () => {
    // Иначе стоило бы очистить поле — и персонаж молча получил бы ноль.
    expect(actorXp({ hardship: 500 }, {}, "")).toBe(500);
  });

  it("минус в категории не вычитает из общей суммы", () => {
    expect(partyXp({ hardship: 500, unknown: -1000 })).toBe(500);
  });
});

describe("Порча и Бесчестие: число или бросок", () => {
  it("число — плоское начисление", () => {
    expect(parseRewardAmount("3")).toEqual({ kind: "flat", value: 3 });
    expect(parseRewardAmount(" -2 ")).toEqual({ kind: "flat", value: -2 });
  });

  it("формула — бросок", () => {
    expect(parseRewardAmount("1d5")).toEqual({ kind: "roll", formula: "1d5" });
    expect(parseRewardAmount("1d10+2")).toEqual({ kind: "roll", formula: "1d10+2" });
  });

  it("русская «д» и «к» принимаются как d", () => {
    // За столом их набирают, не переключая раскладку.
    expect(parseRewardAmount("1д5")).toEqual({ kind: "roll", formula: "1d5" });
    expect(parseRewardAmount("1к10")).toEqual({ kind: "roll", formula: "1d10" });
  });

  it("пустое поле — не начислять, и это не ноль", () => {
    expect(parseRewardAmount("")).toBeNull();
    expect(parseRewardAmount("   ")).toBeNull();
    expect(parseRewardAmount(undefined)).toBeNull();
    // А осознанный ноль — начисление на ноль, оно попадёт в журнал.
    expect(parseRewardAmount("0")).toEqual({ kind: "flat", value: 0 });
  });

  it("опечатка не превращается молча в ноль", () => {
    expect(parseRewardAmount("много")).toBeNull();
    expect(parseRewardAmount("1д")).toBeNull();
  });
});

describe("Бесчестие наградой — характеристика, а не пул очков", () => {
  const withInf = (total, base = total) =>
    ({ system: { characteristics: { inf: { total, base } } } });

  it("пишется в базу характеристики, а не в пул Очков Бесчестия", () => {
    // Пул (system.fate.value / system.dp.ip) конец сессии всё равно восполняет
    // до максимума — награда туда не пережила бы до следующей игры.
    expect(INFAMY_PATH).toBe("system.characteristics.inf.base");
  });

  // core-10 п.1 (вопрос 24, Сергей — «убрать»): книга, стр. 437 — «Бесчестие… может
  // превышать 100», таблица уровней идёт до «150+». Потолка у награды нет.
  it("прибавка не обрезается: +15 при Inf 95 — целиком (станет 110)", () => {
    expect(infamyGain(withInf(95), 15)).toBe(15);
    expect(infamyGain(withInf(140), 20)).toBe(20);
  });

  it("вычитание проходит как есть", () => {
    expect(infamyGain(withInf(100), -10)).toBe(-10);
  });

  it("у актора без характеристик прибавка целиком", () => {
    expect(infamyGain({}, 5)).toBe(5);
  });
});

describe("постоянное Бесчестие — без временных слагаемых (wdbc-xlh1; нужно покупке за опыт, core-10 п.2)", () => {
  /** Итог характеристики с разложением на постоянное и временное. */
  const inf = (fields) => ({ system: { characteristics: { inf: fields } } });

  it("наркотик, ручной Мод. к Итогу и Голод/Жажда в постоянное не входят", () => {
    expect(permanentInfamy(inf({ total: 100, drugMod: 10 }))).toBe(90);
    expect(permanentInfamy(inf({ total: 80, charDamage: -20 }))).toBe(100);
    expect(permanentInfamy(inf({ total: 95, vitalMod: 5 }))).toBe(100);
    expect(permanentInfamy(inf({ total: 40 }))).toBe(40);
  });
});

describe("итоговые строки на персонажа", () => {
  const actors = [{ id: "a1", name: "Первый" }, { id: "a2", name: "Второй" }];

  it("общая часть у всех, личная — у своего", () => {
    const rows = buildRewardRows(actors, {
      party: { hardship: 500 },
      personal: { a1: { roleplay: 50 }, a2: { creative: 100 } }
    });
    expect(rows.map(r => r.xp)).toEqual([550, 600]);
  });

  it("Порча броском и Бесчестие числом уживаются в одной строке", () => {
    const [row] = buildRewardRows([actors[0]], {
      party: { hardship: 100 },
      corruption: { a1: "1d5" },
      infamy: { a1: "1" }
    });
    expect(row.corruption).toEqual({ kind: "roll", formula: "1d5" });
    expect(row.infamy).toEqual({ kind: "flat", value: 1 });
  });

  it("у кого поля пустые — тому ничего, кроме опыта", () => {
    const [row] = buildRewardRows([actors[0]], { party: { hardship: 100 } });
    expect(row.corruption).toBeNull();
    expect(row.infamy).toBeNull();
    expect(row.xp).toBe(100);
  });
});

// ════════════════════════════════════════════════════════════════════════════
//  «Ловит на Лету» и опыт за сессию (wdbc-045)
//
//  Книга даёт Черте «+X% к стартовому опыту и опыту ЗА СЕССИЮ». Процент читал
//  только promptStatAdd (окно ручной выдачи), а раздача переехала в «Итоги
//  Сессии» — и Черта перестала работать ровно на том пути, ради которого она
//  и существует: персонаж молча получал на пятую часть меньше обещанного.
// ════════════════════════════════════════════════════════════════════════════

describe("«Ловит на Лету» в опыте за сессию", () => {
  const hero = pct => ({ system: { fastLearnerBonus: pct } });

  it("без Черты опыт не меняется", () => {
    expect(sessionXpWithFastLearner(hero(0), 750)).toBe(750);
    expect(sessionXpWithFastLearner({}, 750)).toBe(750);
  });

  it("+20% к опыту за сессию", () => {
    expect(sessionXpWithFastLearner(hero(20), 750)).toBe(900);
  });

  it("округление вверх — то же, что в окне ручной выдачи", () => {
    expect(sessionXpWithFastLearner(hero(10), 355)).toBe(391);   // 390.5 → 391
  });

  it("нечего умножать — нечего и прибавлять", () => {
    expect(sessionXpWithFastLearner(hero(50), 0)).toBe(0);
  });
});

// core-12-m п.7.3: Превосходящий Миньон получает треть опыта Хозяина.
import { minionXpShare, superiorMinionOf } from "../../module/rules/session-rewards.mjs";
describe("Превосходящий Миньон: треть опыта", () => {
  it("треть вниз", () => {
    expect(minionXpShare(300)).toBe(100);
    expect(minionXpShare(250)).toBe(83);
    expect(minionXpShare(0)).toBe(0);
  });
  it("свой Превосходящий — найден; чужой и обычный — нет", () => {
    const master = { uuid: "Actor.m" };
    const sup = { system: { masterUuid: "Actor.m", minionTier: "superior" } };
    const low = { system: { masterUuid: "Actor.m", minionTier: "lesser" } };
    const alien = { system: { masterUuid: "Actor.x", minionTier: "superior" } };
    const isSup = a => a.system.minionTier === "superior";
    expect(superiorMinionOf(master, [low, alien, sup], isSup)).toBe(sup);
    expect(superiorMinionOf(master, [low, alien], isSup)).toBeNull();
  });
});
