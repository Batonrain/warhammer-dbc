// module/constants/rituals.mjs
// ════════════════════════════════════════════════════════════════════════
//  Ритуалы — движок проведения (не фиксированные из книги). Ритуалист сам
//  выбирает Навык, через который идёт ритуал (из своих реальных Навыков),
//  складывает модификаторы (Призыв/Проклятья/Ассистенты/Нумерология/PR),
//  и проходит тест. При провале — Отвращение Варпа / Феномен / Прорыв.
// ════════════════════════════════════════════════════════════════════════

import { SKILLS_DEF, GROUP_SKILLS_DEF } from "./skills.mjs";
import { CHARACTERISTICS, SKILL_RANKS } from "./characteristics.mjs";

// Тип ритуала → вид «Цены Ошибки» по умолчанию.
export const RITUAL_TYPES = [
  { key: "summon",    label: "Призыв демона",       failure: "aversion" },
  { key: "dominion",  label: "Владычество/Подчинение", failure: "aversion" },
  { key: "binding",   label: "Связывание/Заточение", failure: "aversion" },
  { key: "exorcism",  label: "Экзорцизм/Изгнание",   failure: "phenomenon" },
  { key: "curse",     label: "Проклятье",            failure: "curse" },
  { key: "circle",    label: "Ритуальный круг",      failure: "none" },
  { key: "gate",      label: "Открытие врат/Завеса", failure: "aversion" },
  { key: "blessing",  label: "Тёмная молитва/Алхимия", failure: "phenomenon" },
  { key: "other",     label: "Прочее",               failure: "phenomenon" }
];
export const RITUAL_TYPES_MAP = Object.fromEntries(RITUAL_TYPES.map(t => [t.key, t]));

// ── Вид Цены Ошибки (core-8 п.1.1, решение Сергея 28.11.2026, вопрос 19) ──
// Отдельное поле предмета (system.failureKind): какую таблицу бросать при
// провале. Раньше вид выводился из движкового типа (RITUAL_TYPES.failure), и у
// 81 ритуала из 140 расходился с книгой — а менять сам тип нельзя: он же
// включает Модификаторы Призыва и токен демона. Пустое поле — «как раньше,
// по типу» (старые предметы в мирах).
//   custom — своя цена: никакой таблицы, в карточке только текст Цены Ошибки.
export const RITUAL_FAILURE_KINDS = [
  { key: "aversion",   label: "Отвращение Варпа" },
  { key: "phenomenon", label: "Психический Феномен" },
  { key: "peril",      label: "Варп-Прорыв" },
  { key: "curse",      label: "«Что Посеешь…» (проклятье на себя)" },
  { key: "none",       label: "Нет" },
  { key: "custom",     label: "Своя (только текст Цены Ошибки)" }
];
export const RITUAL_FAILURE_KINDS_MAP = Object.fromEntries(RITUAL_FAILURE_KINDS.map(k => [k.key, k]));

/**
 * Надбавка к Отвращению/Феномену «+N за каждый Провал после первого». 0 —
 * законное значение (Ритуал Переполнения: «вызывает Отвращение Варпа» без
 * надбавки), поэтому умолчание 5 только для пустого/нечислового.
 */
export function perFailMod(v) {
  if (v === undefined || v === null || v === "") return 5;
  const n = Number(v);
  return Number.isFinite(n) ? n : 5;
}

/** Вид Цены Ошибки ритуала: поле предмета, иначе — по движковому типу. */
export function ritualFailureKind(R) {
  const own = R?.failureKind;
  if (own && RITUAL_FAILURE_KINDS_MAP[own]) return own;
  return RITUAL_TYPES_MAP[R?.type]?.failure || "phenomenon";
}

// ── Типы предмета-Ритуала (стр. 393-425) ─────────────────────────────────
// КОНТЕНТНАЯ классификация: раздел книги, к которому ритуал относится. Не
// путать с RITUAL_TYPES выше — там движковый тип, определяющий ВИД Цены
// Ошибки при провале (Отвращение/Феномен/Проклятье). Предмет хранит только
// контентный; движковый подставляет пресет проведения.
export const RITUAL_ITEM_TYPES = [
  { key: "summon",       label: "Призыв" },
  { key: "circle",       label: "Круг" },
  { key: "exorcism",     label: "Экзорцизм" },
  { key: "curse",        label: "Проклятье" },
  { key: "darkPrayer",   label: "Тёмная молитва" },
  { key: "alchymantia",  label: "Алхимантия" },
  { key: "observation",  label: "Наблюдение" },
  { key: "connection",   label: "Связь" },
  { key: "travel",       label: "Путешествие" },
  { key: "control",      label: "Контроль" },
  { key: "witchWard",    label: "Ведьмограждение" },
  { key: "necromancy",   label: "Некромантия" },
  { key: "archetype",    label: "Архетипа" }
];
export const RITUAL_ITEM_TYPES_MAP = Object.fromEntries(RITUAL_ITEM_TYPES.map(t => [t.key, t]));

// Характеристика теста (Символизм → I, Вера → W, Геометрия → A и т.п.).
export const TEST_CHARS = [
  { key: "int", abbr: "I",  label: "Интеллект (символизм)" },
  { key: "wp",  abbr: "W",  label: "Сила Воли (вера)" },
  { key: "ag",  abbr: "A",  label: "Ловкость (геометрия)" },
  { key: "per", abbr: "P",  label: "Восприятие" },
  { key: "fel", abbr: "F",  label: "Товарищество" },
  { key: "inf", abbr: "Inf", label: "Влияние/Бесчестье" }
];

// Модификаторы Призыва демонов и Владычества (общая таблица).
export const RITUAL_SUMMON_MODS = [
  { key: "trueName",    label: "Знает Истинное Имя демона",                         value: 30 },
  { key: "mark",        label: "Имеет метку бога демона",                            value: 30 },
  { key: "sharesGoals", label: "Знает цели демона и разделяет их",                    value: 20 },
  { key: "patronage",   label: "Покровительство (но не метка) бога демона",           value: 20 },
  { key: "sympathy",    label: "Ритуал следует правилу симпатичности",                value: 10 },
  { key: "sacrifice",   label: "Запитан нужной жертвой, угодной демону",              value: 10 },
  { key: "artifact",    label: "Имеет артефакт, связанный с демоном",                 value: 10 },
  { key: "littleKnown", label: "Очень мало знает о призываемом демоне",               value: -10 },
  { key: "enemyMark",   label: "Покровительство/метка враждебного бога",              value: -20 },
  { key: "nothingKnown",label: "Ничего не знает о призываемом демоне",                value: -30 },
  { key: "recentEnemy", label: "Недавно призывал демонов враждебного бога",           value: -30 },
  { key: "falseKnow",   label: "Полностью ложные знания о демоне",                    value: -40 },
  { key: "failedBefore",label: "Уже проваливал вызов этого демона (он запомнил)",     value: -40 }
];

// Проклятья — Факторы Знакомства (выбор одного).
export const CURSE_FAMILIARITY = [
  { key: "never",    label: "Никогда не видел цель",                     value: -60 },
  { key: "fewTimes", label: "Видел цель только несколько раз",           value: -50 },
  { key: "talked",   label: "Общался с целью хотя бы раз",               value: -40 },
  { key: "dealings", label: "Вёл дела с целью несколько раз",            value: -30 },
  { key: "known",    label: "Знают друг друга",                          value: -20 },
  { key: "years",    label: "Знают друг друга много лет",                value: -10 },
  { key: "close",    label: "Очень близкие знакомые / заклятые враги",   value: 0 }
];

// Проклятья — Факторы Симпатии (несколько).
export const CURSE_SYMPATHY = [
  { key: "targetHome",   label: "Проводится в доме/базе цели",                       value: 30 },
  { key: "vitalOrgan",   label: "Фокус — глаз, сердце или конечность цели",           value: 30 },
  { key: "dearSacrifice",label: "Жертва — дорогой цели человек",                      value: 30 },
  { key: "meaningPlace", label: "Проводится в значимом для цели месте",               value: 20 },
  { key: "organ",        label: "Фокус — орган цели (палец, почка и т.п.)",           value: 20 },
  { key: "itemSacrifice",label: "Жертва — важный цели предмет",                       value: 20 },
  { key: "frequentPlace",label: "Проводится в часто посещаемом целью месте",          value: 10 },
  { key: "freshFocus",   label: "Фокус снят с тела цели не более суток назад",        value: 10 },
  { key: "wornItem",     label: "Жертва — предмет, что цель долго носила",            value: 10 }
];

// Нумерологические синергии (Исследования — памятка, бонус вводится вручную).
export const NUMEROLOGY = [
  { key: "numeric",   label: "Числовая Синергия (+20/5У)",      note: "Ритуал вдвое дольше; все тесты и броски можно перебрасывать." },
  { key: "geometric", label: "Геометрическая Синергия (+0/15У)", note: "Тест комбинируется с тем же тестом через A; при успехе Успехи ×1.5 (окр.▲)." },
  { key: "temporal",  label: "Темпоральная Синергия (−10/30У)", note: "До 20 дат с бонусом +5..+50 (годовщины/предначертанные)." },
  { key: "geomantic", label: "Геомантическая Синергия (−20/50У)", note: "До 5 мест с бонусом +5..+50 (чем выше — тем опаснее место)." }
];

// ── Отвращение Варпа (провал ритуалов призыва/манипуляции демонами) ──────
// total = 1d100 + модификатор (по +X за каждый Провал после первого, +PR-бонус).
// О Завесе в таблице книги (стр. 395) ни слова — прежние поля veil (сдвиг на
// +1…+4) сняты (core-8 п.1.2, решение Сергея 28.11.2026, вопрос 20). Кнопки
// строк — rules/ritual-consequences.mjs::aversionFx.
export const WARP_AVERSION = [
  { min: 1,   max: 50,  key: "ignore",     name: "Игнорирование",
    text: "Тишина и гладь Варпа отвечают призывам Ритуалиста. Попытка провалилась, но не привлекла гнева обитателей Эмпиреев." },
  { min: 51,  max: 80,  key: "mockery",    name: "Насмешка",
    text: "Вой демонического хохота наполняет воздух, худшие кошмары устремляются в разум Ритуалиста. Он получает 1d5 Порчи.", corruption: "1d5" },
  { min: 81,  max: 90,  key: "smitten",    name: "Сражён",
    text: "Сырые энергии Варпа поражают тело и душу: попадание 2d10 E, Pen 2, Warp Weapon (нельзя Избегать, игнорирует силовые щиты) + 1d10 Порчи.",
    damage: "2d10", corruption: "1d10" },
  { min: 91,  max: 100, key: "assault",    name: "Нападение",
    text: "Низший демон по выбору ГМа манифестируется в центре ритуала в Истинной Форме, уничтожая круги. Враждебен и иммунен к Владычеству. Если ритуал был на призыв — приходит именно тот демон." },
  { min: 101, max: 120, key: "possession", name: "Одержимость",
    text: "Случайный Герольд/Демон-Принц/Высший Демон манифестируется в Истинной Форме, нематериален (Incorporeal + Possession), игнорирует круги и атакует Ритуалиста Одержимостью. Не покидает помещение, кроме как в хосте." },
  { min: 121, max: 9999, key: "consumed",  name: "Поглощён",
    text: "Реальность разрывается и челюсти Варпа смыкаются на Ритуалисте — он необратимо уничтожен, душа разорвана на вечные муки. Из дыры вываливается 5d10 случайных низших демонов, иммунных к Владычеству и враждебных всему живому." }
];
export function lookupAversion(total) {
  return WARP_AVERSION.find(r => total >= r.min && total <= r.max) || WARP_AVERSION[0];
}

// Формы призыва (памятка длительности; за уровень Истончения — на ступень дольше).
export const SUMMON_FORMS = [
  { key: "trueForm", label: "Истинная Форма", dur: "1d10+2×W.b−Inf.b (мин. 2) Раундов",
    note: "Нестабильна; +1 уровень Завесы → Раунды>Минуты>Часы>Дни>Месяцы>∞. Чародейский сквозной щит 1-10." },
  { key: "vessel",   label: "Вселение (труп)", dur: "1d5+2×W.b−Inf.b (мин. 2) Дней",
    note: "Начинает с Ранами трупа; поглощает трупы для лечения. Плоть разрушается со временем." },
  { key: "host",     label: "Хост (живой)",   dur: "долговременно (атака Одержимости)",
    note: "Если W демона < W хоста — выброс через 1d10+2×W.b−Inf.b Раундов (Incorporeal 10−W.b мин)." }
];

// ── Доступные Навыки ритуалиста (ВСЕ — flat + групповые специализации) ───
// Ритуал сам диктует Навык; система знаний динамическая, поэтому не фильтруем.
export function buildRitualSkills(actor) {
  const out = [];
  const chars = actor?.system?.characteristics || {};
  const untr = (ck) => (chars[ck]?.total ?? 0) - 20;
  const rank = (r) => SKILL_RANKS[r ?? "untrained"]?.bonus ?? -20;

  for (const [key, def] of Object.entries(SKILLS_DEF)) {
    const sk = actor?.system?.skills?.[key];
    out.push({ value: `skill:${key}`, label: def.label,
      total: sk?.total ?? untr(def.char), char: def.char, rankBonus: rank(sk?.rank) });
  }
  for (const [gkey, gdef] of Object.entries(GROUP_SKILLS_DEF)) {
    const entries = Array.isArray(actor?.system?.groupSkills?.[gkey]) ? actor.system.groupSkills[gkey] : [];
    entries.forEach((e, idx) => {
      const spec = e.specialty || e.name || "—";
      out.push({ value: `group:${gkey}:${idx}`, label: `${gdef.label} (${spec})`,
        total: e.total ?? untr(e.char || gdef.char), char: e.char || gdef.char, rankBonus: rank(e.rank) });
    });
  }
  // Знания/оккультизм — вперёд, они чаще всего ведут ритуалы.
  const prio = /Запретные знания|Учёные знания|Ученые знания/;
  out.sort((a, b) => (prio.test(b.label) ? 1 : 0) - (prio.test(a.label) ? 1 : 0));
  return out;
}
export function ritualSkillOption(available, value) { return available.find(o => o.value === value) || null; }

// Синонимы специализаций (написание книги → написания у актёра). В данных
// специализация лежит то английской меткой пресета/предмета, то русской у
// актора, и сравнение строк напрямую не сходится.
const SPEC_SYN = {
  daemons: ["daemon", "демон"], heresy: ["heres", "ерес"], warp: ["warp", "варп"],
  psykers: ["psyker", "псайк"], occult: ["occult", "оккульт"],
  "imperial creed": ["creed", "имперск", "крид", "вер"]
};

/** Похожа ли строка навыка актора на специализацию из книги. */
export function specMatches(label, spec) {
  const l = (label || "").toLowerCase();
  const s = (spec || "").toLowerCase();
  if (l.includes(s)) return true;
  return (SPEC_SYN[s] || []).some(syn => l.includes(syn));
}

/** Значение навыка (skills.mjs value) под конкретный путь проведения (группа+спец или обычный). */
function resolveSkillValue(skills, scope, key, specialty) {
  if (scope === "group" && key) {
    const pref = `group:${key}:`;
    const match = skills.find(o => o.value.startsWith(pref) && specMatches(o.label, specialty));
    // Нужной специализации у актора может не быть — тогда любая из той же
    // группы ближе к правде, чем первый навык списка.
    return (match || skills.find(o => o.value.startsWith(pref)))?.value || "";
  } else if (key) {
    return skills.find(o => o.value === `skill:${key}`)?.value || "";
  }
  return "";
}

const sgnMod = n => (n >= 0 ? "+" : "") + n;

/** Подпись пути в дропдауне: «Запретные знания (Daemons) · I −20». */
function pathLabel(scope, key, specialty, char, mod) {
  const defs = scope === "group" ? GROUP_SKILLS_DEF : SKILLS_DEF;
  const base = defs[key]?.label || key || "—";
  const spec = scope === "group" && specialty ? ` (${specialty})` : "";
  return `${base}${spec} · ${charAbbr(char)} ${sgnMod(mod)}`;
}

/**
 * Все пути проведения предмета-ритуала (основной + `rollPaths`) → пункты
 * дропдауна диалога (module/sheets/ritual-cast-dialog.mjs): каждый со своим
 * значением навыка (под РЕАЛЬНЫЕ навыки актёра), характеристикой и
 * модификатором. Основной путь всегда первый и всегда есть (`key:"default"`),
 * даже если `rollPaths` пуст — тогда дропдаун диалог просто не показывает.
 */
export function ritualPathOptions(actor, item, buildSkills) {
  const s = item?.system || {};
  const skills = buildSkills(actor);
  const primary = {
    key: "default",
    label: pathLabel(s.testSkillScope, s.testSkillKey, s.testSpecialty, s.testChar || "int", Number(s.testMod) || 0),
    skillValue: resolveSkillValue(skills, s.testSkillScope, s.testSkillKey, s.testSpecialty),
    testChar: s.testChar || "int",
    gmMod: Number(s.testMod) || 0
  };
  const extra = (Array.isArray(s.rollPaths) ? s.rollPaths : []).map((p, i) => ({
    key: `alt:${i}`,
    label: p.label || pathLabel(p.scope, p.key, p.specialty, p.char || "int", Number(p.mod) || 0),
    skillValue: resolveSkillValue(skills, p.scope, p.key, p.specialty),
    testChar: p.char || "int",
    gmMod: Number(p.mod) || 0
  }));
  return [primary, ...extra];
}

/**
 * Путь проведения предмета-ритуала → поля формы броска (module/apps/
 * ritual-cast.mjs). Список навыков подаётся снаружи, поэтому функция чистая.
 * Всегда основной путь (`ritualPathOptions(...)[0]`) — выбор альтернативы
 * (`rollPaths`) диалог применяет поверх этого состояния сам.
 *
 * Движковый тип (`failureType`) и модификатор Отвращения за Провал —
 * собственные поля предмета (см. module/data/item/ritual.mjs), заполненные
 * из книги вместе с прозой — подставляются как есть, а не угадываются.
 * Пустой failureType (старый предмет до миграции) не трогает R.type.
 */
export function applyRitualItem(actor, item, buildSkills) {
  const s = item?.system || {};
  const [primary] = ritualPathOptions(actor, item, buildSkills);

  return {
    itemId: item?.id || "",
    name: item?.name || "",
    skillValue: primary.skillValue,
    testChar: primary.testChar,
    gmMod: primary.gmMod,
    ...(s.failureType ? { type: s.failureType } : {}),
    // Вид Цены Ошибки — всегда, даже пустой: консоль Завесы накладывает
    // предмет поверх прежнего состояния (Object.assign), и вид прошлого
    // ритуала не должен пережить смену предмета.
    failureKind: s.failureKind || "",
    aversionPerFail: perFailMod(s.aversionPerFail),
    extraMods: Array.isArray(s.extraMods) ? s.extraMods : [],
    // wdbc-1rno: Дары, дающие ГОТОВЫЙ ритуал на конкретного демона (Инфернальный
    // Оруженосец/Рыцарь Бога) — фиксируют его имя/Inf на предмете, не оставляют
    // игроку вписывать вручную (см. схему RitualData за причиной). noTest/
    // asMinion — булевы, попадают в R как есть, даже когда false (иначе
    // castRitual не отличит «не заполнено» от «явно снято» — но у обоих полей
    // единственный источник это же поле, второго пути их выставить нет).
    noTest: !!s.noTest,
    asMinion: !!s.asMinion,
    asWeapon: !!s.asWeapon,
    asMount: !!s.asMount,
    veilThinner: !!s.veilThinner,
    startDestabilize: !!s.startDestabilize,
    ...(s.demonName ? { demonName: s.demonName } : {}),
    ...(s.demonInf ? { demonInf: Number(s.demonInf) || 0 } : {}),
    ...(s.demonGod ? { demonGod: s.demonGod } : {})
  };
}

// Степени успеха d100 vs target.
export function ritualDegrees(roll, target) {
  if (roll <= target) return 1 + Math.floor((target - roll) / 10);
  return -(1 + Math.floor((roll - target) / 10));
}

export function charAbbr(key) { return CHARACTERISTICS[key]?.abbr || key; }
