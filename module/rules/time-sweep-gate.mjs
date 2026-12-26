// module/rules/time-sweep-gate.mjs
// Дешёвая проверка перед обходом актора по времени мира (hooks.mjs, длинный такт):
// есть ли у него хоть один срок. Без неё каждый актор в игре проходил ruleFlags()
// (сбор правил со всех предметов, ~2,4 с на актора, замер QA 24.12), хотя сроков
// почти ни у кого нет. Аудит 25.12, риск 1.
//
// Ключи — литералами, чтобы этот модуль не тянул за собой боевые модули; сторож
// test/rules/time-sweep-gate.test.mjs сверяет их с настоящими константами шагов.

const NS = "warhammer-dbc";

/** Флаги актора, у которых есть срок по времени мира (шаги обхода в hooks.mjs). */
export const TIME_SWEEP_ACTOR_FLAGS = Object.freeze([
  "mimicWireSurgeryEndsAt",          // Доброволец Актёр: 16 ч извлечения мононити
  "maggotParasiteAbandonedDeadline", // Опарыш-Паразит: 7 ч покинутого тела
  "eyeOfChallenge",                  // Око Вызова: минута на вызов
  "destabilize",                     // Дестабилизация формы демона
  "castOutOfDeathDeadline",          // Изгнанный из Смерти
  "memoryThiefSkills",               // Вор Памяти
  "cogitorKnowledge",                // Знание Когитора на 9 часов
  "devourerOfKnowledgeThefts",       // Пожиратель Знаний
  "fleshmetalRegenAt",               // Укрепление Плотеметаллом
  "insorcistSeals",                  // Инзорцизм: призванный до summonedUntil
  "earthCurse"                       // Проклятье Земли (VI): месяцы вдали от Фенриса
]);

/** Флаги предмета со сроком: временная выдача, психосила со сроком, сутки Демонических Лат. */
export const TIME_SWEEP_ITEM_FLAGS = Object.freeze(["tempGrant", "psyTimed", "daemonPlateNext"]);

/** Возможности предмета, чей шаг идёт без метки (первый замер ставит его сам). */
export const TIME_SWEEP_ITEM_CAPABILITIES = Object.freeze(["mutation.warpEater", "armour.fleshmetalRegen"]);

const MONODEVOTANT_RE = /Monodevotant|Монозависим/i;

/** Есть ли у актора хоть что-то, что обход по времени мира должен проверить. */
export function needsTimeSweep(actor) {
  const af = actor?.flags?.[NS] ?? {};
  if (TIME_SWEEP_ACTOR_FLAGS.some(k => af[k] != null)) return true;
  // Проклятье Земли: первый такт сам ставит метку, поэтому Волк нужен и без неё (rules/earth-curse.mjs).
  if (actor?.system?.race === "astartes" && actor?.system?.geneSeed?.legion === "VI") return true;
  for (const i of actor?.items ?? []) {
    const f = i?.flags?.[NS];
    if (f && TIME_SWEEP_ITEM_FLAGS.some(k => f[k] != null && f[k] !== false)) return true;
    if (i?.type === "trait" && MONODEVOTANT_RE.test(String(i.name ?? ""))) return true;
    for (const g of f?.mechanics ?? [])
      if ((g?.entries ?? []).some(e => e?.kind === "capability" && TIME_SWEEP_ITEM_CAPABILITIES.includes(e.capabilityKey))) return true;
  }
  return false;
}
