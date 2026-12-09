// module/rules/tech-zone-weapons.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Оружие в незримом шаблоне Техночуда (пачка Ж, стр. 376–392):
//   • Благословение Смазывания — «повышает Предел Критического Провала на 5 и
//     Предел Заклинивания / Перегрева на 10, до максимума в 100»;
//   • Проклятье Заклинивания — «снижает Предел Критического Провала (и
//     Заклинивания / Перегрева для стрелкового) на 20».
//  Задетому шаблон кладёт копию-Черту с меткой techZoneWeapon {crit, jam}
//  (regions/tech-zone.mjs); здесь — чтение: сдвиг порога клина (combat/attack.mjs)
//  и правило critRangeMod (источник «techZoneWeapons», sources.mjs). Модуль чистый.
//  Не моделируется: «не действует на Демоническое Оружие и Оружие Наследия»,
//  «только высокотехнологичное» — сдвиг ложится на все атаки задетого (решает ГМ).
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

/**
 * Суммарный сдвиг Пределов от шаблонов на акторе: { crit, jam, quell } (+ — реже,
 * − — чаще); quell — Усмирение Анимуса: стрелковое «как Заклинило».
 */
export function techZoneWeaponShift(actor) {
  let crit = 0, jam = 0, quell = false;
  for (const i of actor?.items ?? []) {
    const w = i?.flags?.[NS]?.techZoneWeapon;
    if (!w) continue;
    crit += Number(w.crit) || 0;
    jam  += Number(w.jam) || 0;
    quell = quell || !!w.quell;
  }
  return { crit, jam, quell };
}

/**
 * Усмирение Анимуса (стр. 376–392): «Высокотехнологичное стрелковое оружие (не
 * гранаты) внутри шаблона не может стрелять, как если бы его Заклинило…
 * после первой же атаки оружие снова отключается». Какие предметы глушить:
 * стрелковое не метательное, не примитивное, ещё не заклинившее.
 */
export function quelledWeapons(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.type === "weapon" && !i.system?.jammed
    && isQuellable(i));
}

/** Подпадает ли оружие под Усмирение (стрелковое, не метательное, не примитивное). */
export function isQuellable(item) {
  const s = item?.system ?? {};
  const cls = String(s.weaponClass ?? "");
  if (!cls || cls === "melee" || cls === "thrown") return false;
  return !(s.properties ?? s.weaponProps ?? []).some(p => (p?.key ?? p) === "primitive");
}

/** Порог клина со сдвигом: null — не клинит и не начинает; потолок 100, пол 1. */
export function shiftedJamAt(jamAt, jam) {
  if (jamAt == null || !jam) return jamAt;
  return Math.max(1, Math.min(100, jamAt + jam));
}

/**
 * Правило диапазона Крит. Провала атаки: Предел +N — диапазон уже на N (но
 * 100 остаётся Провалом: «до максимума в 100»), −N — шире на N.
 */
export function techZoneWeaponRules(actor, ctx = {}) {
  if (ctx?.kind && ctx.kind !== "attack") return [];
  const { crit } = techZoneWeaponShift(actor);
  if (!crit) return [];
  const value = crit > 0 ? -Math.min(crit, 4) : -crit;
  return [{ id: "techZone.weapons", label: "Шаблон Техночуда: Предел Крит. Провала", when: {},
    effects: [{ kind: "critRangeMod", target: "attack", side: "failure", value }] }];
}
