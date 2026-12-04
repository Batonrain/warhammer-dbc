// module/rules/fetish.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ФЕТИШИ (корбук, «VI. Мистика», стр. 435; core-9 п.2) — чистые функции.
//
//  Фетиш — предмет снаряжения (gear) из трупа чемпиона. Механика в флаге
//  предмета flags.warhammer-dbc.fetish = { key, charges, source }:
//    key     — какой Фетиш (FETISHES ниже);
//    charges — сколько Зарядов осталось («Фетиши имеют Заряды, которые
//              тратятся при использовании»);
//    source  — снимок умершего (snapshotFromActor): Фетиш работает по снимку,
//              а не по ссылке, и переживает удаление актора-трупа.
//  Кнопка — запись Конструктора kind:"script" на предмете, её код зовёт
//  useFetish(item) (combat/fetish.mjs). Первое нажатие без снимка снимает его
//  с отмеченного (T) трупа; дальше — активация с тратой Заряда.
//
//  «Персонаж может получать длительные эффекты только от одного Фетиша
//  одновременно»; «длительный эффект досрочно прекращается, если Фетиш снять с
//  персонажа» — длительные Фетиши включаются «до конца сцены» общим механизмом
//  activated (rules/item-activation.mjs), удаление предмета гасит его само.
// ════════════════════════════════════════════════════════════════════════════

import { expectedPhase } from "../constants/effect-keys.mjs";
import { actorPatronKey } from "./talent-targets.mjs";

export const FETISH_FLAG = "fetish";
/** Метка на трупе: из него уже сделан Фетиш («силу получает только первый»). */
export const FETISH_HARVESTED_FLAG = "fetishHarvested";
/** Метка на ActiveEffect, созданном активацией (снимается вместе с ней). */
export const FETISH_EFFECT_FLAG = "fetishEffect";
/** Источник временного Бесчестия Ока Богов (rules/temp-infamy.mjs). */
export const EYE_OF_GODS_SOURCE = "Око Богов";
/** Откат Целебного Сала на цели: момент worldTime, до которого нельзя снова. */
export const TALLOW_FLAG = "healingTallowUntil";
export const DAY = 86400;

/**
 * action — действие активации (½ — полудействие, full — полное, free — без
 * действия); lasting — эффект длится (до конца сцены) и один на персонажа.
 */
export const FETISHES = Object.freeze({
  ironLitany:    { label: "Железная Литания", charges: 8, action: "half" },
  eyeOfGods:     { label: "Око Богов",        charges: 3, action: "half" },
  signposts:     { label: "Указатели",        charges: 5, action: "full" },
  healingTallow: { label: "Целебное Сало",    charges: 4, action: "full" },
  anathemasBane: { label: "Рок Анафемы",      charges: 3, action: "half", lasting: true },
  heartOfPower:  { label: "Сердце Силы",      charges: 5, action: "half", lasting: true },
  blackTongue:   { label: "Чёрный Язык",      charges: 3, action: "free" },
  echoOfMastery: { label: "Эхо Мастерства",   charges: 6, action: "half", lasting: true },
  riftShard:     { label: "Осколок Разлома",  charges: 1, action: "half", lasting: true, psyker: true }
});

export const ACTION_LABELS = { half: "полудействие", full: "полное действие", free: "без действия" };

const CHAR_KEYS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];
const RANK_ORDER = ["untrained", "knows", "trained", "veteran", "expert"];
const rankIdx = r => Math.max(0, RANK_ORDER.indexOf(String(r || "untrained")));

const NS = "warhammer-dbc";

/** Данные Фетиша на предмете или null. */
export function fetishData(item) {
  const d = item?.flags?.[NS]?.[FETISH_FLAG];
  return d && FETISHES[d.key] ? d : null;
}

/**
 * Снимок умершего. Характеристики — total, Навыки — ранги обычных Навыков
 * (не групповых), психосилы — данные предметов (для Осколка Разлома).
 */
export function snapshotFromActor(actor) {
  const sys = actor?.system ?? {};
  const ch = sys.characteristics ?? {};
  const chars = Object.fromEntries(CHAR_KEYS.map(k => [k, Number(ch[k]?.total) || 0]));
  const skills = Object.fromEntries(Object.entries(sys.skills ?? {})
    .filter(([, s]) => rankIdx(s?.rank) > 0).map(([k, s]) => [k, s.rank]));
  const powers = [...(actor?.items ?? [])].filter(i => i?.type === "psychicPower")
    .map(i => { const o = typeof i.toObject === "function" ? i.toObject() : { ...i }; delete o._id; return o; });
  return {
    name: String(actor?.name || ""), uuid: String(actor?.uuid || ""),
    chars,
    infBonus: Number(ch.inf?.bonus) || Math.floor(chars.inf / 10),
    intBonus: Number(ch.int?.bonus) || Math.floor(chars.int / 10),
    cor: Number(sys.corruption?.value) || 0,
    skills, powers,
    // Покровитель — общим правилом (Демон: allegiance; персонаж: patronGod, только Хаосит).
    patron: actorPatronKey(actor)
  };
}

/** Три высшие Характеристики умершего (из всех десяти — книга ничего не исключает). */
export function topChars(source, n = 3) {
  return Object.entries(source?.chars ?? {}).sort((a, b) => b[1] - a[1]).slice(0, n);
}

/** Пять лучших Навыков умершего (по рангу). */
export function topSkills(source, n = 5) {
  return Object.entries(source?.skills ?? {}).sort((a, b) => rankIdx(b[1]) - rankIdx(a[1])).slice(0, n);
}

/**
 * Сердце Силы: «3 высшие Характеристики умершего: поднять свои до этих
 * значений до конца сцены». Разница кладётся в хранимую надбавку totalFx
 * (фаза initial, constants/effect-keys.mjs::expectedPhase) — так она доходит
 * до Бонуса, Навыков и брони, а не только до числа на листе.
 */
export function heartOfPowerChanges(source, own) {
  return topChars(source)
    .map(([k, v]) => [k, v - (Number(own?.characteristics?.[k]?.total) || 0)])
    .filter(([, diff]) => diff > 0)
    .map(([k, diff]) => ({ key: `system.characteristics.${k}.totalFx`, type: "add", value: diff, phase: "initial", priority: 0 }));
}

/**
 * Эхо Мастерства: «5 лучших Навыков умершего: поднять свои до того же ранга».
 * Ранг — хранимая строка, поэтому override в фазе initial и только там, где
 * у умершего выше.
 */
export function echoOfMasteryChanges(source, own) {
  return topSkills(source).filter(([k, r]) => rankIdx(r) > rankIdx(own?.skills?.[k]?.rank))
    .map(([k, r]) => ({ key: `system.skills.${k}.rank`, type: "override", value: r, phase: expectedPhase(`system.skills.${k}.rank`), priority: 0 }));
}

/** Око Богов: +½Inf.b умершего (окр.▲) Очков Бесчестия сверх максимума. */
export const eyeOfGodsAmount = source => Math.ceil((Number(source?.infBonus) || 0) / 2);

/** Целебное Сало: Порог теста цели — Cor+10 +Cor умершего. */
export const tallowThreshold = (targetCor, source) => (Number(targetCor) || 0) + 10 + (Number(source?.cor) || 0);

/** Целебное Сало: лечит Успехи Ран, за каждые 5 Успехов — один Крит. */
export function tallowHeal(deg) {
  const d = Math.max(0, Number(deg) || 0);
  return { wounds: d, crits: Math.floor(d / 5) };
}

/** Можно ли активировать: есть снимок, есть Заряды, у Осколка — псайкер. */
export function fetishUseGate(item, actor) {
  const d = fetishData(item);
  if (!d) return { ok: false, reason: "это не Фетиш" };
  if (!d.source) return { ok: false, reason: "нет снимка умершего", needsSource: true };
  if (!(Number(d.charges) > 0)) return { ok: false, reason: "Заряды кончились — Фетиш пуст" };
  if (FETISHES[d.key].psyker && !(Number(actor?.system?.psyker?.rating) > 0)) return { ok: false, reason: "Осколок Разлома действует только на псайкера" };
  return { ok: true };
}

/** Осколок Разлома: силы умершего, «кроме сил Высшего Колдовства и Божественных дисциплин». */
export const RIFT_EXCLUDED_DISCIPLINES = ["highSorcery", "slaanesh", "nurgle", "tzeentch", "khorne"];
export const riftShardPowers = source => (source?.powers ?? [])
  .filter(p => !RIFT_EXCLUDED_DISCIPLINES.includes(String(p?.system?.discipline || "")));
