// module/rules/noosphere-scan.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Ноосферное Сканирование (core стр. 368; справка Аудита 29.11): «Раз в Раунд,
//  при активации зашифрованного Техночуда на той же местности … персонаж может
//  пройти тест Tech-Use(P)+0». Кто может — «любой подключённый к Ноосфере
//  персонаж». Чистые правила: характеристика, метка «раз в Раунд», отказ.
//  Бросок — sheets/tabs/tech.mjs::rollTechScan и combat/unseen-attack.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

/** Tech-Use(P): Сканирование идёт от Восприятия. */
export const NOOSCAN_CHAR = "per";

/**
 * Итог Tech-Use(P): навык на листе считается от Интеллекта, поэтому берём его
 * прибавку за ранг (итог − Int) и кладём на Восприятие (ревью 01.12).
 */
export function nooscanSkillTotal(actor) {
  const ch = actor?.system?.characteristics ?? {};
  const per = Number(ch.per?.total) || 0;
  const int = Number(ch.int?.total) || 0;
  const t = actor?.system?.skills?.techUse?.total;
  const rank = Number.isFinite(Number(t)) && t !== null && t !== undefined ? Number(t) - int : -20;
  return per + rank;
}

/** Метка актора: в каком Раунде какого боя уже сканировал. */
export const NOOSCAN_ROUND_FLAG = "nooscanRound";

/** Ключ Раунда боя для метки. */
export const nooscanRoundKey = combat => `${combat?.id ?? ""}:${Number(combat?.round) || 0}`;

/**
 * Почему сканировать нельзя ("" — можно). combat — активный бой или null:
 * вне боя «раз в Раунд» не ограничивает.
 */
export function nooscanBlockReason(actor, combat) {
  if (!actor?.system?.noosphereConnected) return "вы не подключены к Ноосфере (тумблер на вкладке ТЕХ).";
  if (combat && actor.getFlag?.("warhammer-dbc", NOOSCAN_ROUND_FLAG) === nooscanRoundKey(combat)) {
    return "Ноосферное Сканирование уже было в этом Раунде.";
  }
  return "";
}

// ════════════════════════════════════════════════════════════════════════════
//  Часть 2 справки (п.4, 6–8): засечение КОНКРЕТНОГО чуда — кнопка «📡 Засечь»
//  в карточке активации (combat/nooscan-detect.mjs). Здесь — только арифметика
//  и опознание предметов, без Foundry.
// ════════════════════════════════════════════════════════════════════════════


const NOOSCAN_DEG_FLAG = "nooscanDeg";

/**
 * Успехи действующего Сканирования (метка nooscanDeg, rules/unseen-attack.mjs).
 * Метку засечения Незримых атак ставит и Шестое Чувство — её не читаем.
 */
export function nooscanDetectedDeg(actor) {
  const n = Number(actor?.getFlag?.("warhammer-dbc", NOOSCAN_DEG_FLAG));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Засечено ли чудо. Обычно хватает Успеха (1); Инфо Шёпот X (стр. 384): «нужно
 * набрать на Х Успехов больше (обычно Х+1)»; Цифровой Призрак (стр. 148):
 * Успехи Stealth(P) Малагры «вычитаются из Успехов Сканирования».
 */
export function nooscanResolve({ success = false, deg = 0, whisper = 0, ghost = 0 } = {}) {
  const needed = 1 + Math.max(0, Number(whisper) || 0);
  const effective = success ? Math.max(0, (Number(deg) || 0) - Math.max(0, Number(ghost) || 0)) : 0;
  return { detected: effective >= needed, effective, needed };
}

const techPowerNamed = (actor, ...names) =>
  [...(actor?.items ?? [])].filter(i => i?.type === "techPower" && names.some(n => itemHasName(i, n)));

/** Инфо Бдение в Процессах: Преимущество на Сканирование и понимание засечённого. */
export const hasActiveInfoVigil = actor =>
  techPowerNamed(actor, "Info Vigil", "Инфо Бдение").some(i => !!i.system?.sustained);

/** Инфо Парирование — Реакция на засечённое чужое чудо (знает чудо — значит, на листе). */
export const hasInfoParry = actor => techPowerNamed(actor, "Info Parry", "Инфо Парирование").length > 0;

/** Инфо Пиявка — Пассивное: срабатывает при успешном Парировании. */
export const hasInfoLeech = actor => techPowerNamed(actor, "Info Leech", "Инфо Пиявка").length > 0;

/** Инфо Шёпот: X ⚙ перед другим чудом — его засечь труднее на X Успехов. */
export const isInfoWhisper = item => itemHasName(item, "Info Whisper") || itemHasName(item, "Инфо Шепот");

/** Метка актора: Шёпот активирован, X ждёт следующего чуда. */
export const INFO_WHISPER_FLAG = "infoWhisperPending";

/** Вокс Печать: «всегда в открытом канале и автоматически засекается». */
export const isOpenChannelMiracle = item => itemHasName(item, "Vox Seal") || itemHasName(item, "Вокс Печать");

/** Знает ли засекающий это чудо сам (то же Техночудо на листе) — тогда понимает его. */
export function knowsMiracle(actor, name) {
  const forms = String(name ?? "").split("/").map(s => s.trim()).filter(Boolean);
  return [...(actor?.items ?? [])].some(i => i?.type === "techPower" && forms.some(f => itemHasName(i, f)));
}

/** Инфо Пиявка: «цель теряет 1, он восстанавливает 1; на 5+ Успехов — 2 вместо 1». */
export const infoLeechAmount = margin => (Number(margin) || 0) >= 5 ? 2 : 1;

/** Правило Инфо Бдения для реестра (rules/sources.mjs): Преимущество — только тестам Сканирования. */
export function infoVigilRules(actor) {
  if (!hasActiveInfoVigil(actor)) return [];
  return [{
    id: "tech.infoVigil.advantage", label: "Инфо Бдение", when: {},
    effects: [{ kind: "rollMode", target: "nooscan", mode: "keepBest", rolls: 2, label: "Инфо Бдение" }]
  }];
}
