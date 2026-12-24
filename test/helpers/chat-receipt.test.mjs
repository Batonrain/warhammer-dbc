// Разбор карточки чата для вида «Чек» (module/helpers/chat-receipt.mjs).
// Чистые функции: DOM в проекте не эмулируется, раскладка узлов проверяется в игре.
import { describe, it, expect } from "vitest";
import {
  clockText, darkTone, firstSentence, receiptKind, seenBy, shortTitle, splitOutcome, stripPictograms
} from "../../module/helpers/chat-receipt.mjs";

describe("stripPictograms: эмодзи уходят, знаки со смыслом остаются", () => {
  it("снимает эмодзи с пробелом и вариантным селектором", () => {
    expect(stripPictograms("⚠️ Психический Феномен")).toBe("Психический Феномен");
    expect(stripPictograms("🎲 Кубик→Успехи: 4→6")).toBe("Кубик→Успехи: 4→6");
    expect(stripPictograms("😵 Без сознания (от 🩸 Обескровливания)")).toBe("Без сознания (от Обескровливания)");
  });
  it("не трогает стрелки, галочки и обычный текст", () => {
    for (const s of ["Душитель ↔ Жертва", "✓ да", "✖ нет", "⬆ Вперёд", "↗", "Раны 12 → 8", "№ 5, ×2, −10"]) {
      expect(stripPictograms(s)).toBe(s);
    }
  });
});

describe("shortTitle: заголовок без повтора имени", () => {
  it("имя листа тоже уходит, когда токен назван иначе; значок в начале снимается", () => {
    expect(shortTitle("✦ Успех — Культист", "Культист 3", "Культист")).toBe("Успех");
  });
  it("снимает имя говорящего с любого края", () => {
    expect(shortTitle("Тест Страха — Кемет", "Кемет")).toBe("Тест Страха");
    expect(shortTitle("Кемет — Выход из Боя", "Кемет")).toBe("Выход из Боя");
  });
  it("чужое имя остаётся: это цель или участник", () => {
    expect(shortTitle("Финт — Берсерк", "Кемет")).toBe("Финт — Берсерк");
  });
  it("код характеристики перед её названием не нужен", () => {
    expect(shortTitle("WP — Воля", "Кемет")).toBe("Воля");
  });
  it("из двойного имени книги остаётся русское", () => {
    expect(shortTitle("Force Staff / Психосиловой Посох", "Кемет")).toBe("Психосиловой Посох");
    expect(shortTitle("Техночудо: Bulwark Imperative / Императив Оплота", "")).toBe("Техночудо: Императив Оплота");
    expect(shortTitle("Загнать → Bloodletter / Кровопускатель", "")).toBe("Загнать → Кровопускатель");
  });
  it("двойное имя с русской половиной впереди тоже сокращается", () => {
    expect(shortTitle("Эгида / Aegis", "")).toBe("Эгида");
  });
  it("дробь из русских слов не режется", () => {
    expect(shortTitle("Установка бионики/кибернетики — Кемет", "Кемет")).toBe("Установка бионики/кибернетики");
  });
  it("заголовок, равный имени, не пропадает", () => {
    expect(shortTitle("Кемет", "Кемет")).toBe("Кемет");
  });
});

describe("splitOutcome: исход слева, степени справа, остальное строкой ниже", () => {
  it("обычный исход", () => {
    expect(splitOutcome("Попадание — 6 степеней")).toEqual({ word: "Попадание", deg: "6 степеней", rest: "" });
    expect(splitOutcome("Успех — 1 степень")).toEqual({ word: "Успех", deg: "1 степень", rest: "" });
  });
  it("хвост в скобках и хвост предложением", () => {
    expect(splitOutcome("Попадание — 9 степеней (8 попаданий)"))
      .toEqual({ word: "Попадание", deg: "9 степеней", rest: "8 попаданий" });
    expect(splitOutcome("Провал — 3 степени. Попадание проходит."))
      .toEqual({ word: "Провал", deg: "3 степени", rest: "Попадание проходит." });
  });
  it("степени в скобках", () => {
    expect(splitOutcome("Провал (1 степень) — толпа не подхватила речь"))
      .toEqual({ word: "Провал", deg: "1 степень", rest: "толпа не подхватила речь" });
  });
  it("скобка внутри хвоста не рвётся", () => {
    expect(splitOutcome("Успех — 3 степени (Бонус Характеристики (4); Очко)").rest)
      .toBe("Бонус Характеристики (4); Очко");
  });
  it("исход без степеней не делится", () => {
    expect(splitOutcome("Манифестация сорвана")).toBeNull();
    expect(splitOutcome("Бросок 5 ≤ Рейтинг 6 — попадание аннулировано")).toBeNull();
  });
});

describe("receiptKind: вид задаёт цвет шапки", () => {
  it("психосила с уроном и без Феномена узнаётся по строке mPR", () => {
    const has = s => s === ".wh-apply-dmg-btn";
    expect(receiptKind({ title: "Вытягивание Жизни", text: "Режим: Обычный mPR 4 → эPR 5", has })).toBe("psy");
    expect(receiptKind({ title: "Психосиловой Посох", text: "Psy Focus: +5 резонанс", has })).toBe("attack");
  });
  const kind = o => receiptKind({ title: "", flags: {}, has: () => false, ...o });
  it("атака узнаётся по флагу и промахом тоже", () => {
    expect(kind({ title: "Болт Пистолет", flags: { attack: { hit: false } } })).toBe("attack");
  });
  it("старая карточка атаки без флага узнаётся по кнопке урона", () => {
    expect(kind({ title: "Болтер", has: s => s === ".wh-apply-dmg-btn" })).toBe("attack");
  });
  it("урон, защита, психосила", () => {
    expect(kind({ title: "Урон → Кемет" })).toBe("damage");
    expect(kind({ title: "Парирование — Кемет" })).toBe("defense");
    expect(kind({ title: "Эгида", flags: { psyManifest: {} } })).toBe("psy");
    expect(kind({ title: "Эгида", has: s => s.includes(".psy-phenomenon") })).toBe("psy");
  });
  it("у психосилы с кнопкой урона остаётся цвет психосилы", () => {
    expect(kind({ title: "Снаряд Рока", flags: { psyManifest: {} }, has: s => s === ".wh-apply-dmg-btn" })).toBe("psy");
  });
  it("прочее — тест", () => expect(kind({ title: "Воля" })).toBe("test"));
});

describe("seenBy: словами, кто видит сообщение", () => {
  const users = { gm: { name: "Gamemaster", isGM: true }, a: { name: "Аня" }, b: { name: "Боря" } };
  const get = id => users[id];
  it("открытое сообщение без подписи", () => expect(seenBy({ whisper: [], blind: false }, get)).toBe(""));
  it("только Мастерам", () => expect(seenBy({ whisper: ["gm"], blind: false }, get)).toBe("Видит только Мастер"));
  it("игрокам поимённо", () =>
    expect(seenBy({ whisper: ["a", "b"], blind: false }, get)).toBe("Видят только Аня, Боря"));
  it("игроку и Мастеру", () => expect(seenBy({ whisper: ["a", "gm"], blind: false }, get)).toBe("Видят только Аня и Мастер"));
  it("одному игроку", () => expect(seenBy({ whisper: ["a"], blind: false }, get)).toBe("Видит только Аня"));
  it("слепой", () => expect(seenBy({ whisper: ["gm"], blind: true }, get)).toBe("Слепой бросок, результат у Мастера"));
});

describe("firstSentence: заголовок свёрнутого текста", () => {
  it("первое предложение, если оно короткое", () => {
    expect(firstSentence("Удар отрывает руку от тела. Цель должна пройти тест T+0.")).toBe("Удар отрывает руку от тела.");
  });
  it("точка сокращения не конец предложения", () => {
    expect(firstSentence("Пройти тест (стр. 34) или умереть. Дальше текст.")).toBe("Пройти тест (стр. 34) или умереть.");
  });
  it("длинное предложение режется по слову", () => {
    const s = firstSentence("слово ".repeat(40).trim(), 60);
    expect(s.length).toBeLessThanOrEqual(61);
    expect(s.endsWith("слово…")).toBe(true);
  });
});

describe("clockText", () => {
  it("часы и минуты с ведущим нулём", () => expect(clockText(new Date(2026, 11, 24, 9, 5).getTime())).toBe("09:05"));
  it("без отметки времени пусто", () => expect(clockText(undefined)).toBe(""));
});

describe("darkTone: цвета, вписанные под прежний светлый фон", () => {
  it.each([
    ["rgb(90, 74, 48)", "mid"], ["rgb(58, 122, 58)", "plus"], ["rgb(154, 0, 0)", "minus"],
    ["rgb(170, 51, 51)", "minus"], ["rgb(122, 16, 16)", "minus"], ["rgb(192, 112, 0)", "warn"]
  ])("%s → %s", (color, tone) => expect(darkTone(color)).toBe(tone));
  it("светлые цвета и пустое значение не трогает", () => {
    expect(darkTone("rgb(255, 184, 107)")).toBe("");
    expect(darkTone("")).toBe("");
    expect(darkTone("var(--wh-red)")).toBe("");
  });
});

describe("splitOutcome: восклицание после степеней", () => {
  it("не остаётся в начале следующей строки", () => {
    expect(splitOutcome("Уклонение успешно — 1 степень! Атака промахивается.").rest).toBe("Атака промахивается.");
  });
});
