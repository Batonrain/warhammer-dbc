// module/constants/vitals.mjs
// ════════════════════════════════════════════════════════════════════════
//  Жизненные потребности (корбук «Опасности», стр. 483): Голод / Жажда / Сон.
//  Хранятся как стадии 0-3 в system.vitals.{hunger,thirst,sleep}. Стадии несут
//  подпись и описание эффекта. Поле «pen» (авто-дебафф к Характеристикам) с
//  core-11 у всех стадий 0: в книге таких штрафов нет, есть тесты T по суткам,
//  урон в Характеристики и Усталость под замком — rules/vital-hazards.mjs,
//  combat/vital-hazards.mjs (вопрос 27, Сергей: «да»). vitalCharMods оставлен
//  нулевым — его читает расчёт листа, и любой будущий книжный штраф ляжет туда.
//
//  wdbc-jnqj: стадии двигаются САМИ по game.time.worldTime — рядом со
//  стадией хранится момент последнего удовлетворения (system.vitals.
//  {lastFed,lastDrank,lastSlept}, см. VITAL_TIME_FIELD). vitalNaturalStage()
//  переводит «сколько суток прошло» в стадию по порогам книги (Голод: ½T.b
//  суток без штрафов, дальше книга гоняет тест ЕЖЕДНЕВНО с штрафом −5 за
//  каждые 3 суток ГОЛОДАНИЯ — здесь это 2 дальнейшие стадии на той же
//  3-дневной каденции, книга отдельных стадий не называет. Жажда/Сон книга
//  вообще описывает эскалацией теста, а не 4 стадиями — пороги ниже держат ту
//  же логику, что уже была лестницей меток этого файла, а не новую цифру).
//  vitalEffectiveStage() — то, что видит лист и что уходит в vitalCharMods:
//  max(сохранённая стадия, естественная по времени) — ручное «−» или старое
//  сохранение НЕ откатывает автопрогресс, снять его может только кнопка
//  «Поесть/Попить/Поспать» (sheets/tabs/body.mjs::satisfyVital, обнуляет
//  стадию И метку времени разом — как в книге: штраф «нельзя снять, пока не
//  поест»).
// ════════════════════════════════════════════════════════════════════════

import { SECONDS_PER_DAY } from "./imperial-calendar.mjs";

export const VITALS = [
  {
    key: "hunger", label: "Голод", icon: "🍖", tone: "#e0a24a",
    scope: "all",   // кого бьёт провал теста — все Характеристики (rules/vital-hazards.mjs)
    action: "Поесть",
    stages: [
      { label: "Сыт",        fx: "Нет штрафов. Голодать без последствий можно ½ T.b (окр.▼) суток.", pen: 0 },
      { label: "Голоден",    fx: "1 Усталость (не снять, пока не поест); тест T+0 каждые сутки, провал — 1 урона во все Характеристики (не лечится, пока не поест).", pen: 0 },
      { label: "Истощён",    fx: "Тест T каждые сутки, −5 за каждые 3 дня голода; урон от голода восстанавливается 1 за 4 ч, медитация не помогает.", pen: 0 },
      { label: "Дистрофия",  fx: "Тест T−10 и хуже каждые сутки; урон во все Характеристики копится.", pen: 0 }
    ]
  },
  {
    key: "thirst", label: "Жажда", icon: "💧", tone: "#4ab0e0",
    scope: "sta",   // кого бьёт провал теста — S, T, Ag
    action: "Попить",
    stages: [
      { label: "Утолена",       fx: "Нет штрафов. Норма — 2 л/сутки (космодесантнику 4 л); последствия — после 2 норм недостачи (7 у космодесантника).", pen: 0 },
      { label: "Жажда",         fx: "1 Усталость (не снять, пока не напьётся); тест T+0, провал — 1d5+Провалы урона в S, T, A (не лечится, пока не напьётся).", pen: 0 },
      { label: "Обезвоживание", fx: "Тест T−10 за каждую ещё одну недостающую норму, провал — тот же урон.", pen: 0 },
      { label: "Критическая",   fx: "Тест T−20 и хуже; урон в S, T, A копится и не лечится, пока не напьётся.", pen: 0 }
    ]
  },
  {
    key: "sleep", label: "Сон", icon: "🌙", tone: "#9a7fe0",
    scope: "none",  // кого бьёт провал теста — W (Сила Воли)
    action: "Поспать",
    stages: [
      { label: "Отдохнул",         fx: "Нет штрафов. Норма — 8 ч сна (космодесантнику 3 ч). 6–7 ч — тест T+0 при пробуждении; меньше 6 ч Усталость не снимает.", pen: 0 },
      { label: "Недосып",          fx: "Бессонные сутки: 1 Усталость и тест T−10, провал — Провалы d5 урона в W (лечится, когда выспится 8 ч).", pen: 0 },
      { label: "Сильный недосып",  fx: "Ещё сутки без сна: 1 Усталость и тест T−20; галлюцинации, микросны.", pen: 0 },
      { label: "Истощение сна",    fx: "Тест T−30 и хуже за каждые сутки; урон в W копится, пока не выспится 8 ч.", pen: 0 }
    ]
  }
];
export const VITALS_MAP = Object.fromEntries(VITALS.map(v => [v.key, v]));
export const VITAL_MAX_STAGE = 3;

export function vitalStage(key, val) {
  const meta = VITALS_MAP[key]; if (!meta) return null;
  const s = Math.max(0, Math.min(VITAL_MAX_STAGE, Math.round(Number(val) || 0)));
  return { ...meta.stages[s], stage: s };
}

// Авто-дебафф к характеристикам от потребностей (отдельно от ручного charDamage).
// Возвращает { ws,bs,s,t,ag,int,per,wp,fel,inf } — величина ВЫЧИТАНИЯ (>=0).
const STA_KEYS = ["s", "t", "ag"];
const ALL_KEYS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];
export function vitalCharMods(vitals) {
  const out = {};
  for (const k of ALL_KEYS) out[k] = 0;
  const add = (keys, pen) => { for (const k of keys) out[k] += pen; };
  for (const meta of VITALS) {
    const st = vitalStage(meta.key, vitals?.[meta.key]);
    if (!st || !st.pen) continue;
    if (meta.scope === "all") add(ALL_KEYS, st.pen);
    else if (meta.scope === "sta") add(STA_KEYS, st.pen);
  }
  return out;
}

// ── Автопрогресс по времени (wdbc-jnqj) ────────────────────────────────────

/** Поле system.vitals.* с моментом (worldTime) последнего удовлетворения потребности. */
export const VITAL_TIME_FIELD = { hunger: "lastFed", thirst: "lastDrank", sleep: "lastSlept" };

// Пороги в СУТКАХ без удовлетворения для стадий 1/2/3. ctx = { tb, isAstartes, sleepGraceDays }.
function _hungerDayThresholds(ctx) {
  // Не меньше суток: при T.b 0-1 (или если вызывающий не смог дать T.b) порог
  // «0 суток» означал бы Голод 1-й стадии сразу после еды — со штрафом −10 ко
  // всем характеристикам у только что поевшего персонажа.
  const half = Math.max(1, Math.floor((Number(ctx?.tb) || 0) / 2));
  // ½T.b суток без еды → 1 (книга); дальше книга гоняет тест ЕЖЕДНЕВНО и копит
  // штраф −5 за каждые 3 суток ГОЛОДАНИЯ (не от сытости, а от входа в стадию
  // 1) — здесь эта же каденция отсчитана от half, чтобы при большом T.b
  // (half ≥ 3) пороги не схлопывались друг с другом.
  return [half, half + 3, half + 6];
}
function _thirstDayThresholds(ctx) {
  // Книга: штраф после 2-дневной нормы (7-дневной у космодесантника), дальше
  // тест повторяется за каждую ЕЩЁ одну норму — здесь это шаг в 1 сутки на стадию.
  const base = ctx?.isAstartes ? 7 : 2;
  return [base, base + 1, base + 2];
}
// Книга считает по бессонным суткам подряд. ctx.sleepGraceDays — сколько
// суток без сна проходит без штрафа (человеку сутки, Сквату с Крепким как
// Камень «до 3-х суток», rules/squat-traits.mjs::sleepGraceDays); дальше та
// же лестница с шагом в сутки.
function _sleepDayThresholds(ctx) {
  const grace = Math.max(1, Math.floor(Number(ctx?.sleepGraceDays) || 1));
  return [grace, grace + 1, grace + 2];
}

function _dayThresholds(key, ctx) {
  if (key === "hunger") return _hungerDayThresholds(ctx);
  if (key === "thirst") return _thirstDayThresholds(ctx);
  if (key === "sleep")  return _sleepDayThresholds(ctx);
  return null;
}

/** Стадия 0-3, которую диктует ТОЛЬКО прошедшее время (без учёта ручной/сохранённой стадии). */
export function vitalNaturalStage(key, lastSatisfiedWorldTime, worldTime, ctx = {}) {
  if (lastSatisfiedWorldTime == null) return 0; // ещё не инициализировано — без штрафа задним числом
  const thresholds = _dayThresholds(key, ctx);
  if (!thresholds) return 0;
  const elapsedDays = Math.max(0, (Number(worldTime) - Number(lastSatisfiedWorldTime)) / SECONDS_PER_DAY);
  let stage = 0;
  for (let i = 0; i < thresholds.length; i++) if (elapsedDays >= thresholds[i]) stage = i + 1;
  return Math.min(VITAL_MAX_STAGE, stage);
}

/**
 * Включены ли потребности по Календарю — настройка мира «vitalHazards»
 * (К-11.1, Сергей; нет настройки — включены, как в книге). Выключены — стадия
 * не растёт от прошедшего времени ни на листе, ни в штрафах.
 */
export function vitalsCalendarOn() {
  try { return globalThis.game?.settings?.get?.("warhammer-dbc", "vitalHazards") !== false; }
  catch { return true; }
}

/** Мировое время для расчёта стадии: при выключенном Календаре — момент последнего удовлетворения (рост 0). */
export function vitalStageTime(lastSatisfiedWorldTime, worldTime) {
  return vitalsCalendarOn() ? worldTime : lastSatisfiedWorldTime;
}

/** Эффективная стадия для листа/штрафов: max(сохранённая, естественная по времени). */
export function vitalEffectiveStage(key, storedStage, lastSatisfiedWorldTime, worldTime, ctx = {}) {
  const stored  = Math.max(0, Math.min(VITAL_MAX_STAGE, Math.round(Number(storedStage) || 0)));
  const natural = vitalNaturalStage(key, lastSatisfiedWorldTime, worldTime, ctx);
  return Math.max(stored, natural);
}
