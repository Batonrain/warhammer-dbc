// dbc-114 (14.11.2026), пачка 9: Черты-«правила стола» (кнопка-памятка) и Черты, ждущие подсистему. Фикстуры — настоящие JSON из packs-src.
import "../support/foundry-stub.mjs";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { CAPABILITIES } from "../../module/constants/capabilities.mjs";

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const q = path.join(d, e.name);
  return e.isDirectory() ? walk(q) : (e.name.endsWith(".json") && !e.name.startsWith("_") ? [q] : []);
});
const docs = walk(path.resolve("packs-src/traits")).map(f => JSON.parse(fs.readFileSync(f, "utf8")));
// Пачка 9: Черты, у которых по решению владельца механики нет вовсе («Правило стола, механики нет»);
// пачка 11: остальные памятки — механика ждёт задачу Sahara (проверяет trait-capabilities-all-read.test.mjs).
const withReminder = docs.filter(d => /Правило стола, механики нет/.test(d.system?.notes ?? "")
  && JSON.stringify(d.flags?.["warhammer-dbc"]?.mechanics ?? []).includes("Памятка"));

describe("кнопки-памятки у Черт — правил стола", () => {
  // 35 на 14.11.2026; 19.11.2026 пять из них получили записи Конструктора
  // (Тень Отмщения, Избранник Тьмы, Репутация Тирана, Ни Владыка Ни Слуга,
  // Киберобъятья — test/tools/elite-traits-batch.test.mjs) и заметку «Частично».
  // Ещё четыре (Высшая Алчность, Гоняющийся за Мечтой, Несмертная Клятва,
  // Мстительный) 19.11.2026 выдают своё расстройство при получении — test/rules/pact-disorder.test.mjs.
  // 21.11.2026 пачки элитных архетипов заменили памятки механикой: Трудовидец
  // (combat/lacrimallus.mjs), Рука Изобилия, Ритуал Лепки Плоти, Защита Пакта ×4, Инзорцизм,
  // Метка Поработителя, Печать Имени, Общее Сознание, Всеведающий и др.
  // Ещё 21.11.2026 — Соглашение Доблести (combat/valourous-accord.mjs).
  it("их 13 (сверка с решением владельца 14.11.2026, минус подключённые 19–21.11.2026)", () => {
    expect(withReminder).toHaveLength(13);
  });
  it("код каждой кнопки — исполнимое тело async-функции и пишет benefit Черты в чат", () => {
    for (const d of withReminder) {
      const s = d.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).find(e => e.kind === "script" && /Памятка/.test(e.label));
      expect(s.code, d.name).toContain("ChatMessage.create");
      expect(s.code, d.name).toContain("item.system?.benefit");
      expect(() => new Function("item", "actor", "ChatMessage", `return (async function(){${s.code}})`), d.name).not.toThrow();
    }
  });
});

describe("Черты, ждущие подсистему", () => {
  const waiting = Object.entries(CAPABILITIES).filter(([k, v]) => k.startsWith("trait.") && /^ЖДЁТ ПОДСИСТЕМУ/.test(v.reader));
  // 22 на 14.11.2026; 19.11.2026 Глас Омниссии и Фрейм Ассасина получили
  // записи Конструктора и читателя «ЧАСТИЧНО»; 20.11.2026 — Кортекс Малагры
  // (множитель Успехов, successMul); 20.11.2026 Живой Стяг и Повелитель Червей
  // получили свои кнопки (combat/living-banner.mjs, combat/worm-master.mjs).
  // 21.11.2026 пачки элитных архетипов (mech1, mech2, cults, psykers, astartes) дали
  // механику Чертам Механикум, Иерофанта, Герольда и др.
  // 02.12.2026 Рунный Выстрел (Питати) получил механику.
  it("3 Черты, у каждой в читателе номер задачи Sahara", () => {
    expect(waiting).toHaveLength(3);
    for (const [k, v] of waiting) expect(v.reader, k).toMatch(/task-[0-9a-f]{4}/);
  });
});
