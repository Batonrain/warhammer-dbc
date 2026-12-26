// Аудит 25.12, баг 9: копии Черт у существ Бестиария несли только имя — Механики библиотечной
// Черты (Надёжный, Не От Мира Сего, Рой, Аморфный) у них не было, и правило не срабатывало
// (Грокс не получал +30 против сбивания, Медуза — иммунитет к Страху). Скопировано скриптом;
// сторож держит эти четыре Черты. Остальные копии без Механики — отдельный разбор Аудита.
import { describe, it, expect } from "vitest";
import { allPackDocuments } from "../support/pack-docs.mjs";

const NS = "warhammer-dbc";
const GUARDED = ["Sturdy / Надёжный", "From Beyond / Не От Мира Сего", "Swarm / Рой", "Amorphous / Аморфный"];

describe("Черты Бестиария несут Механику библиотеки", () => {
  const lib = new Map(allPackDocuments("traits").map(({ doc }) => [doc.name, doc]));

  it("у библиотечных Черт из списка Механика есть", () => {
    for (const name of GUARDED) expect(lib.get(name)?.flags?.[NS]?.mechanics?.length, name).toBeGreaterThan(0);
  });

  it("каждая копия этих Черт у существа совпадает с библиотекой по Механике", () => {
    const copies = allPackDocuments("bestiary").flatMap(({ doc }) => (doc.items ?? [])
      .filter(i => i.type === "trait" && GUARDED.includes(i.name)).map(i => ({ who: doc.name, it: i })));
    expect(copies.length).toBeGreaterThanOrEqual(18);
    for (const { who, it } of copies) {
      expect(it.flags?.[NS]?.mechanics, `${who} :: ${it.name}`).toEqual(lib.get(it.name).flags[NS].mechanics);
    }
  });
});

// Порция 3, п.8: остаток — восемь копий у названных существ (Зверь у прочих не трогаем:
// у Фурии, Призрака и др. под этим именем другое правило).
const PAIRS = [
  ["Grox / Грокс", "Bestial / Зверь"], ["Horse / Лошадь", "Bestial / Зверь"], ["Pounder / Молотильщик", "Bestial / Зверь"],
  ["Clawed Fiend / Когтистый Дьявол", "Nerves of Steel / Стальные Нервы"], ["Valet / Лакей", "Sycophant / Подхалим"],
  ["Night Fiend / Тварь Ночи", "The Thirst / Жажда"], ["Kriegsteed / Кригскакун", "Jaded / Пресыщенный"],
  ["Marru / Марру", "Limited Lift / Ограниченная Подъёмная Сила"]
];
describe("остаток бага 9: копии у названных существ", () => {
  const lib = new Map([...allPackDocuments("traits"), ...allPackDocuments("talents")].map(({ doc }) => [doc.name, doc]));
  const beasts = new Map(allPackDocuments("bestiary").map(({ doc }) => [doc.name, doc]));
  it.each(PAIRS)("%s :: %s", (who, name) => {
    const copy = (beasts.get(who)?.items ?? []).find(i => i.name === name);
    expect(copy, `${who} без ${name}`).toBeTruthy();
    expect(copy.flags?.[NS]?.mechanics).toEqual(lib.get(name).flags[NS].mechanics);
  });
});

// Аудит 25.12, баг 1 (до «Долга»): копии Черт и Талантов у демонов и зверей — по английской
// половине имени («From Beyond», «Swarm (1d5)», «Ambidextrous / …»). Друкхари и Эльдар не трогаем.
const EN_TRAITS = ["Warp Instability", "From Beyond", "Mockery of Life", "Blood for the Blood God", "Alluring Presence", "Sturdy", "Swarm", "Phase"];
const EN_TALENTS = ["Ambidextrous", "Paranoia", "Combat Formation", "Unshakeable Will", "Nerves of Steel", "Trick Shooter", "Meditation",
  "Strong Minded", "Sentry", "Combat Sense", "Divine Protection", "Hardy", "Blade Dancer", "Neural Triggers", "Shield of Contempt",
  "Disturbing Voice", "Solipsism", "Bastion of Iron Will"];
const enHalf = n => String(n ?? "").split(" / ")[0].replace(/\s*\([^)]*\)\s*$/, "").trim();
describe("баг 1: Черты и Таланты демонов и зверей по английскому имени", () => {
  const want = new Set([...EN_TRAITS.map(n => `trait|${n}`), ...EN_TALENTS.map(n => `talent|${n}`)]);
  const copies = allPackDocuments("bestiary").filter(({ file }) => !/Друкхари|Эльдар/.test(file))
    .flatMap(({ doc }) => (doc.items ?? []).filter(i => want.has(`${i.type}|${enHalf(i.name)}`)).map(i => ({ who: doc.name, it: i })));
  it("найдены все копии из списка Аудита", () => expect(copies.length).toBeGreaterThanOrEqual(160));
  it("у каждой копии есть Механика", () => {
    for (const { who, it } of copies) expect(it.flags?.[NS]?.mechanics?.length, `${who} :: ${it.name}`).toBeGreaterThan(0);
  });
});
