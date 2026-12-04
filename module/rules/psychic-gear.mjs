// module/rules/psychic-gear.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психическое снаряжение (core стр. 243; справка Аудита «Снаряжение» С-3б) —
//  чистые решения; бросок, кнопки и карточки — combat/psychic-gear.mjs.
//
//  Сердце Холодного Пламени (флаг coldfireHeart): «раз за бой или сцену после
//    броска на Феномен заменить результат на «Могильный Холод» (даже если выпал
//    Прорыв)» (Good/Best — до 3 раз за сцену, Poor — 1 Усталость); носитель с
//    Покровительством Тзинча — «каждый раз, когда другой псайкер в 50м
//    манифестирует психосилу, этот псайкер должен пройти тест на W+0, или эPR
//    этой силы уменьшается на количество Провалов, аннулируя её, если эPR
//    опускается до нуля». Не приживается у Нургла — у нурглита не действует.
//  Свинцовая Клеть (флаг leadCage): психофокус Good.Q с резонансом
//    (rules/psy-focus.mjs); «манифестирует через Свинцовую Клеть как
//    психофокус — игнорирует эффекты, что дают бонусы на его тесты Феноменов,
//    кроме +10 от поддержания, бонусов от усиления и от природы силы».
//  Искра Ненависти (флаг sparkOfHatred, включаемая): Пиромантия из Искры —
//    Flame → Flame (2d10), против псайкеров Flame (3d10); 1 непоглощаемый E в
//    голову за применение (Good — тест Cor+10 избегает, Best — урона нет).
//  Вихревая Подвеска, Золотой Глаз, Шип Намтар, Кошмароскоп — кнопки предметов.
// ════════════════════════════════════════════════════════════════════════════

import { actorPatronKey } from "./talent-targets.mjs";

const NS = "warhammer-dbc";
const flagOf = (i, k) => !!i?.flags?.[NS]?.[k];
const findItem = (actor, key, isActive) => [...(actor?.items ?? [])].find(i => flagOf(i, key) && isActive(i)) ?? null;

// ── Сердце Холодного Пламени ───────────────────────────────────────────────
export const COLDFIRE_RADIUS = 50;
export const GRAVE_CHILL = "Могильный Холод";

/** Сердце носителя (не нурглита) или null. */
export function coldfireHeartOf(actor, isActive = () => true) {
  if (actorPatronKey(actor) === "nurgle") return null;
  return findItem(actor, "coldfireHeart", isActive);
}

/** Сколько замен Феномена за бой/сцену: 1, Good/Best — 3. */
export function coldfireReplaceMax(item) {
  return ["good", "best"].includes(item?.system?.quality) ? 3 : 1;
}

/**
 * Носители-тзинчиты в 50 м от манифестирующего (сам он не в счёт).
 * sources — [{ actor, distance }].
 */
export function coldfireDisruptors(caster, sources = [], isActive = () => true) {
  return sources.filter(s => s?.actor && s.actor !== caster && Number(s.distance) <= COLDFIRE_RADIUS
    && actorPatronKey(s.actor) === "tzeentch" && coldfireHeartOf(s.actor, isActive));
}

/** эPR после провала W+0 на failures Провалов; 0 — сила аннулирована. */
export function coldfireEpr(ePR, failures) {
  return Math.max(0, (Number(ePR) || 0) - Math.max(0, Number(failures) || 0));
}

// ── Свинцовая Клеть ────────────────────────────────────────────────────────
/** Манифестация через Клеть как психофокус: Путь с тестом Психофокуса и Клеть — выбранный фокус. */
export function leadCageFocused(focusItem, path) {
  return !!path?.focusTest && flagOf(focusItem, "leadCage");
}

/** Бонус Феномена с учётом Клети: положительные «посторонние» бонусы не действуют. */
export function leadCagePhen(value, caged) {
  const v = Number(value) || 0;
  return caged && v > 0 ? 0 : v;
}

// ── Искра Ненависти ────────────────────────────────────────────────────────
/** Включённая Искра у псайкера для силы Пиромантии (null — нет). */
export function sparkFor(actor, power, isActive = () => true) {
  if (String(power?.system?.discipline ?? "") !== "pyromancy") return null;
  return findItem(actor, "sparkOfHatred", isActive);
}

/** Свойства атаки с улучшенным Flame: 2d10, против псайкера 3d10. Без Flame — как были. */
export function sparkFlameProps(props = [], { psykerTarget = false } = {}) {
  return (props ?? []).map(p => p?.key === "flame" ? { ...p, rating: psykerTarget ? "3d10" : "2d10" } : p);
}

/** Цена применения: "none" (Best), "test" (Good — Cor+10 избегает), "hit" (1 E в голову). */
export function sparkCost(item) {
  const q = item?.system?.quality;
  return q === "best" ? "none" : q === "good" ? "test" : "hit";
}

// ── Вихревая Подвеска ──────────────────────────────────────────────────────
/** Тест и дальность по Качеству: W−20 на ½W м; Good — W−15 на W м; Best — W−10 на W м. */
export function vortexPlan(item, wpTotal) {
  const q = item?.system?.quality;
  const mod = q === "best" ? -10 : q === "good" ? -15 : -20;
  const w = Number(wpTotal) || 0;
  const radius = ["good", "best"].includes(q) ? w : Math.floor(w / 2);
  return { mod, radius };
}

// ── Шип Намтар ─────────────────────────────────────────────────────────────
/** Урон в Т: цели и самому себе (self — укол в себя). */
export function namtharDamage(item, { self = false } = {}) {
  const q = item?.system?.quality;
  const die = q === "poor" ? "1d10" : "1d5";
  if (self) {
    const own = q === "good" ? "1d5+1" : q === "best" ? "1d5" : q === "poor" ? "2d10" : "2d5";
    return { target: null, self: own };
  }
  const own = q === "good" ? "1" : q === "best" ? "" : die;
  return { target: die, self: own };
}

/**
 * Патч снятия «счётчиков» (флаги usageLimits и троттлинг кнопок Механики mechScript-*)
 * у документа: { key: null } для удаления через «-=».
 */
export function cooldownClearPatch(doc) {
  const f = doc?.flags?.[NS] ?? {};
  const patch = {};
  if (f.usageLimits && Object.keys(f.usageLimits).length) patch[`flags.${NS}.-=usageLimits`] = null;
  for (const k of Object.keys(f)) if (k.startsWith("mechScript-")) patch[`flags.${NS}.-=${k}`] = null;
  return patch;
}

// ── Кошмароскоп ────────────────────────────────────────────────────────────
export const NIGHTMARESCOPE_FLAG = "nightmarescopeMarks";

/** Модификатор теста активации: Scrutiny(P)+0, Good +5, Best +10. */
export function nightmarescopeMod(item) {
  const q = item?.system?.quality;
  return q === "best" ? 10 : q === "good" ? 5 : 0;
}

/**
 * Метки носителя — СПИСОК [{ uuid, value }]. Не объект с ключом-uuid: точка в «Actor.xxx» в пути
 * actor.update раскладывалась вложенно ({Actor:{xxx:9}}), и штраф не находился (возврат QA тред #24).
 * Читает и старую плоскую форму { [uuid]: value }.
 */
export function nightmarescopeMarkValue(marks, uuid) {
  if (!uuid || !marks) return 0;
  if (Array.isArray(marks)) return Number(marks.find(m => m?.uuid === uuid)?.value) || 0;
  return Number(marks[uuid]) || 0;
}

/** Метки после новой разгадки: эта жертва — новое значение, остальные как были. */
export function nightmarescopeMarksAdd(marks, uuid, value) {
  const list = Array.isArray(marks) ? marks.filter(m => m?.uuid && m.uuid !== uuid) : [];
  return [...list, { uuid, value: Number(value) || 0 }];
}

/**
 * Штраф жертве на сопротивление социальным тестам и психосилам на разум ОТ носителя.
 * marksOfHolder — флаг носителя [{ uuid, value }].
 */
export function nightmarescopeRules(victim, opponent, marksOfHolder) {
  const v = nightmarescopeMarkValue(marksOfHolder, victim?.uuid);
  if (!v || !opponent) return [];
  const label = `Кошмароскоп (${opponent.name ?? ""}): −${v} против его соц. воздействий и сил на разум`;
  // Сила на разум — сама; социальный тест — галочкой: «тесты сопротивления», а область social
  // ловит и собственные попытки жертвы уговорить носителя (ревью #24).
  return [{ id: "gear.nightmarescope", label, when: {}, effects: [
    { kind: "rollBonus", target: "psychicMind", value: -v, auto: true, label },
    { kind: "rollBonus", target: "social", value: -v, label: `${label} (если это сопротивление)` }] }];
}
