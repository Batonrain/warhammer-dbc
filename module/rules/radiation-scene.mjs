// module/rules/radiation-scene.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Радиация сцены (корбук, «Радиация», стр. 484, wdbc-c5vf0). «Персонаж,
//  проводящий время в зоне с повышенным радиационным фоном, через определённые
//  периоды времени получает 1 урона в Т от радиации… Каждый раз, когда
//  персонаж накапливает 10, 20, 30 и т.д. урона в Т от радиации, он должен
//  пройти тест Т+0, при Провале получая лучевую болезнь».
//
//  Интенсивность сцены 1-10 (окно «Окружающая Среда») задаёт частоту; защита
//  снижает эффективную интенсивность, эффекты складываются, а иммунитет
//  отменяет радиацию вовсе. Чистая часть: защита актора, частота, число тиков.
//  Часы и урон — combat/radiation-scene.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { hasRuleFlag } from "./flags.mjs";
import { itemHasName } from "./predicates.mjs";
import { itemIs } from "./item-marker.mjs";
import { isImplantActive } from "./item-gates.mjs";
import { SECONDS_PER_ROUND } from "./condition-duration.mjs";
import { legionRadiation } from "../constants/legions.mjs";

/** Флаг актора: укрытие, в котором он сейчас (ГМ ставит в окне «Окружение»). */
export const RAD_SHELTER_FLAG = "radShelter";
/** Флаг актора: { at: момент последнего тика, seen: до какого момента облучался }. */
export const RAD_CLOCK_FLAG = "radClock";
/** Флаг актора: накопленная доза от радиации сцены (тиков урона). */
export const RAD_DOSE_FLAG = "radDose";

/** Крепкий как Камень (Скват): «защита против радиации –3» (rules/squat-traits.mjs). */
const HARD_AS_STONE = "trait.hardAsStone";
// Омнионный Щит (импланты 05.12): «иммунитет к фоновой радиации» — на всех
// Качествах (Poor.Q защищает только от фона, свойство Rad гасит отдельная
// запись иммунитета к Состоянию «Радиация» на Comm/Good/Best).
export const RAD_BACKGROUND_IMMUNE = "radiation.backgroundImmune";

/** Возможность импланта «Меланохром»: «Работающий Меланохром (геносемя) −1» (таблица защиты, стр. 484). */
export const MELANOCHROME_KEY = "implant.melanochrome";
/** Возможность Таланта «Чёрная Мантия» (Геносемя): усиленный режим Меланохрома. */
export const BLACK_MANTLE_KEY = "geneseed.core.blackMantle";
/** Флаг на самом Таланте: усиленный режим включён (переключает игрок, apps/black-mantle.mjs). */
export const BLACK_MANTLE_ON_FLAG = "blackMantleOn";

const SYSTEM = "warhammer-dbc";

/** Укрытия из таблицы защиты книги: ключ → { label, protect } (immune — иммунитет). */
export const RAD_SHELTERS = {
  "":          { label: "Под открытым небом",           protect: 0 },
  tin:         { label: "Жестяное здание",              protect: 1 },
  rockcrete:   { label: "Рокритовое здание",            protect: 2 },
  bunker:      { label: "Бункер или пещера",            protect: 3 },
  radbunker:   { label: "Радиационный бункер",          immune: true }
};

/** Тиков в сутки не нужно — интервал тика по эффективной интенсивности 1-10, секунды. */
export const RAD_INTERVAL_SECONDS = {
  1: 8 * 3600, 2: 4 * 3600, 3: 2 * 3600, 4: 3600, 5: 1800,
  6: 900, 7: 300, 8: 60, 9: SECONDS_PER_ROUND, 10: SECONDS_PER_ROUND / 5
};

/** Запас прочности цикла: больше тиков за один сдвиг Календаря не считается. */
export const RAD_MAX_TICKS = 100;

const items = actor => [...(actor?.items ?? [])];
const hasTraitNamed = (actor, name) => items(actor).some(i => i?.type === "trait" && itemHasName(i, name));

/**
 * Защита от радиации надетой брони: лучшая из надетых вещей, а не сумма —
 * строки таблицы книги описывают РАЗНЫЕ виды защиты (броня, Черта, здание),
 * между собой они складываются.
 * Терминаторская — иммунитет, силовая −3, пустотная −2, закрытая −1.
 * @returns {{immune:boolean, value:number, label:string}}
 */
export function armourRadProtection(actor) {
  let best = { immune: false, value: 0, label: "" };
  for (const i of items(actor)) {
    if (i?.type !== "armor" || !i?.system?.equipped) continue;
    const props = i.system.properties ?? [];
    if (/terminator|терминатор/i.test(String(i.name))) return { immune: true, value: 0, label: "Терминаторская броня" };
    let value = 0, label = "";
    if (i.system.armorType === "power") { value = 3; label = "Силовая броня"; }
    else if (props.includes("void"))    { value = 2; label = "Пустотная броня"; }
    else if (props.includes("sealed"))  { value = 1; label = "Закрытая броня"; }
    if (value > best.value) best = { immune: false, value, label };
  }
  return best;
}

/** Включён ли на Таланте «Чёрная Мантия» усиленный режим (флаг на самом предмете). */
function blackMantleSwitchedOn(actor) {
  return items(actor).some(i => itemIs(i, "talent", BLACK_MANTLE_KEY, "Black Mantle")
    && !!(i.getFlag?.(SYSTEM, BLACK_MANTLE_ON_FLAG) ?? i.flags?.[SYSTEM]?.[BLACK_MANTLE_ON_FLAG]));
}

/**
 * Доступен ли актору Талант «Чёрная Мантия»: XIX легиону (Гвардия Ворона и все её
 * ордены, в т.ч. Кархародоны) — нет (решение владельца 30.10.2026). Меланохром там
 * защиты не даёт, усиливать нечего; Талант не включается и не действует, даже если
 * флаг режима остался на нём. Поле rad.blackMantle:false — constants/legions.mjs.
 */
export function blackMantleAvailable(actor) {
  return legionRadiation(actor?.system?.geneSeed?.legion, actor?.system?.geneSeed?.chapter).blackMantle !== false;
}

/**
 * Режим Меланохрома: null — импланта нет (или не установлен), "base" — обычный
 * (защита −1), "enhanced" — усиленный Чёрной Мантией (защита −2 вместо −1 и
 * −1 к урону Rad). Усиливать можно только работающий Меланохром, поэтому режим
 * без импланта не существует, сколько бы раз ни щёлкнули тумблер на Таланте.
 *
 * У XIX легиона Мантия недоступна (blackMantleAvailable): режим там всегда "base",
 * а «Меланохром не даёт защиты от радиации» гасится в radProtectionOf строкой защиты.
 *
 * НЕ моделируется таблица возрастов Псевдо-Астартес (стр. 486): «31–35 лет:
 * Меланохром и Мукраноид не работают» — это ВОЗРАСТ АСПИРАНТА ПРИ ИМПЛАНТАЦИИ
 * взрослого человека (эффекты складываются с ростом возраста), а не нынешний
 * bio.age; поля «возраст имплантации» в схеме нет — отдельный тикет.
 */
export function melanochromeMode(actor) {
  // Копия импланта без записи (до «Обновить мир») — по имени, но только установленная.
  if (!hasRuleFlag(actor, MELANOCHROME_KEY)
    && !items(actor).some(i => i?.type === "implant" && itemHasName(i, "Melanochrome") && isImplantActive(i))) return null;
  return blackMantleSwitchedOn(actor) && blackMantleAvailable(actor) ? "enhanced" : "base";
}

/**
 * Прогулочное Поле (core, Кибернетика Механикум): включённое тумблером ТЕХ
 * (flags.techActive) — «фоновая радиация −3»; Poor.Q «без защиты от радиации»,
 * Good/Best.Q — «полный блок фоновой радиации». Только носитель: аура 5 м для
 * соседей — за столом.
 * @returns {{immune:boolean, value:number}|null} null — поля нет, выключено или Poor.Q
 */
export function excursionFieldRad(actor) {
  const field = items(actor).find(i => i?.type === "implant" && itemHasName(i, "Excursion Field")
    && isImplantActive(i) && i.flags?.["warhammer-dbc"]?.techActive);
  const q = field?.system?.quality || "common";
  if (!field || q === "poor") return null;
  return q === "good" || q === "best" ? { immune: true, value: 0 } : { immune: false, value: 3 };
}

/**
 * Благословенная Автосимулякра (core стр. 270): «подавляет эффект лучевой
 * болезни … пока этот имплант установлен и работает» — урон T болезни не идёт.
 * @returns {string} имя импланта-подавителя или ""
 */
export function radiationSicknessSuppressor(actor) {
  return items(actor).find(i => i?.type === "implant" && itemHasName(i, "Blessed Autosimulacra") && isImplantActive(i))?.name ?? "";
}

/** Установлен ли работающий Мукраноид (по имени: записи Конструктора на нём нет, возможности под него не заводились). */
function mucranoidInstalled(actor) {
  return items(actor).some(i => i?.type === "implant" && itemHasName(i, "Mucranoid") && isImplantActive(i));
}

/**
 * Урон Rad(X) по существу с усиленным Меланохромом: «уменьшает любой урон в T
 * от радиации на 1 до минимума в 1». Нулевой урон остаётся нулевым — минимум 1
 * ограничивает уменьшение, а не создаёт урон из ничего. Тики фона Радиации
 * сцены (ровно 1) эту функцию не проходят.
 */
export function radDamageAfterMelanochrome(actor, amount) {
  const x = Number(amount) || 0;
  if (x <= 0 || melanochromeMode(actor) !== "enhanced") return x;
  return Math.max(1, x - 1);
}

/**
 * Полная защита актора: броня + Черты + укрытие.
 * @returns {{immune:boolean, total:number, parts:string[]}}
 */
export function radProtectionOf(actor, shelterKey = "") {
  const parts = [];
  let total = 0;
  const armour = armourRadProtection(actor);
  if (armour.immune) return { immune: true, total: 0, parts: [armour.label] };
  if (hasTraitNamed(actor, "Stuff of Nightmares")) return { immune: true, total: 0, parts: ["Существо из Кошмаров"] };
  if (hasRuleFlag(actor, RAD_BACKGROUND_IMMUNE)) return { immune: true, total: 0, parts: ["Омнионный Щит"] };
  const excursion = excursionFieldRad(actor);
  if (excursion?.immune) return { immune: true, total: 0, parts: ["Прогулочное Поле"] };
  if (excursion?.value) { total += excursion.value; parts.push(`Прогулочное Поле −${excursion.value}`); }
  const shelter = RAD_SHELTERS[shelterKey] ?? RAD_SHELTERS[""];
  if (shelter.immune) return { immune: true, total: 0, parts: [shelter.label] };
  if (armour.value) { total += armour.value; parts.push(`${armour.label} −${armour.value}`); }
  if (hasTraitNamed(actor, "Machine")) { total += 1; parts.push("Машина −1"); }
  if (hasRuleFlag(actor, HARD_AS_STONE)) { total += 3; parts.push("Крепкий как Камень −3"); }
  // Меланохром — отдельная строка таблицы книги, складывается с бронёй и укрытием.
  // Усиленный режим Чёрной Мантии ЗАМЕНЯЕТ −1 на −2 (итог −2, не −3).
  const melanochrome = melanochromeMode(actor);
  const legionRad = legionRadiation(actor?.system?.geneSeed?.legion, actor?.system?.geneSeed?.chapter);
  // XIX легион: Чёрная Мантия недоступна (решение владельца 30.10.2026), мода "enhanced" там не бывает —
  // см. melanochromeMode; ниже у него только базовая ветка с нулём.
  if (melanochrome === "enhanced") { total += 2; parts.push("Меланохром, усиленный режим −2"); }
  else if (melanochrome === "base") {
    // XIX легион: «Меланохром … Не дает защиты от радиации». Строка остаётся в
    // списке, чтобы игрок видел причину нуля, а не искал пропавший −1.
    if (legionRad.melanochromeProtects === false) parts.push("Меланохром: геносемя легиона защиты не даёт");
    else { total += 1; parts.push("Меланохром −1"); }
  }
  // Саламандры и их ордены: Мукраноид — «+1 защиты от радиации». Нужен работающий
  // (установленный) имплант; от Меланохрома не зависит.
  if (legionRad.mucranoidProtect && mucranoidInstalled(actor)) {
    total += legionRad.mucranoidProtect;
    parts.push(`Мукраноид −${legionRad.mucranoidProtect}`);
  }
  if (shelter.protect) { total += shelter.protect; parts.push(`${shelter.label} −${shelter.protect}`); }
  return { immune: false, total, parts };
}

/** Эффективная интенсивность 0-10: сцена минус защита (0 — радиации нет). */
export function effectiveRadiation(sceneLevel, protection) {
  if (protection?.immune) return 0;
  return Math.max(0, Math.min(10, (Number(sceneLevel) || 0) - (Number(protection?.total) || 0)));
}

/** Интервал тика, секунды (null — радиации нет). */
export function radIntervalSeconds(effective) {
  return RAD_INTERVAL_SECONDS[Math.round(Number(effective) || 0)] ?? null;
}

/**
 * Сколько тиков набежало к моменту `to` и куда сдвинуть отсчёт.
 * Первый облучённый отрезок только заводит отсчёт (тика сразу нет): тот же
 * приём «первый период отсчитывается от начала», что у лечения. Отсчёт
 * протух (актора не облучало дольше окна `seen`) — начинается заново.
 * @param {{at:number, seen:number}|null} clock  прежний флаг
 * @returns {{ticks:number, clock:{at:number, seen:number}}}
 */
export function radiationTicks(clock, { from, to, interval }) {
  const fresh = !clock || !Number.isFinite(clock.at) || Number(clock.seen) < Number(from);
  const at = fresh ? Number(from) : Number(clock.at);
  const raw = Math.floor((Number(to) - at) / interval);
  const ticks = Math.max(0, Math.min(RAD_MAX_TICKS, raw));
  // Сверх страховочного потолка отсчёт не копится: лишние тики пропадают.
  const newAt = raw > RAD_MAX_TICKS ? Number(to) : at + ticks * interval;
  return { ticks, clock: { at: newAt, seen: Number(to) } };
}

/** Сколько отметок «10, 20, 30…» дозы пройдено при росте от dose до dose+ticks — столько тестов T+0. */
export function doseCrossings(dose, ticks) {
  const d = Math.max(0, Number(dose) || 0);
  return Math.floor((d + Math.max(0, Number(ticks) || 0)) / 10) - Math.floor(d / 10);
}
