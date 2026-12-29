// module/rules/equip-shop.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Очки Снаряжения (стр. 24, «Стартовое Снаряжение»): помимо снаряжения от
//  Расы/Архетипа/Элитного архетипа, персонаж получает Inf.b Очков Снаряжения
//  и тратит их по фиксированной таблице книги. Чистые данные и математика —
//  сам расход (открыть Обозреватель компендиумов, создать предмет) живёт в
//  Мастере создания (module/apps/character-wizard.mjs), здесь только то, что
//  проверяется без запуска Foundry.
// ════════════════════════════════════════════════════════════════════════════

/**
 * Таблица трат — дословно книга. `kind` определяет, как Мастер создания
 * резолвит строку:
 *   "buy"     — N предметов заданной Редкости (или диапазона) из общих
 *               категорий снаряжения — бюджетный Обозреватель компендиумов.
 *   "quality" — поднять Качество уже полученных предметов на `steps` ступеней;
 *               `count` — скольким предметам сразу (обычно 1, у первой строки — 3).
 *   "special" — пометить оружие Редкостью не выше `maxAvailability` особым
 *               видом (`special`: "rune"|"legacy"|"daemonic").
 */
export const EQUIP_SHOP_ROWS = [
  { key: "r-1",   cost: 1, kind: "buy",     count: 50, maxAvailability: -1,
    label: "50 предметов Редкостью −1 и ниже" },
  { key: "r0",    cost: 1, kind: "buy",     count: 10, maxAvailability: 0,
    label: "10 предметов Редкостью 0" },
  { key: "r1",    cost: 1, kind: "buy",     count: 3,  maxAvailability: 1,
    label: "3 предмета Редкостью 1" },
  { key: "r2",    cost: 1, kind: "buy",     count: 1,  maxAvailability: 2,
    label: "1 предмет Редкостью 2" },
  { key: "r3",    cost: 2, kind: "buy",     count: 1,  maxAvailability: 3,
    label: "1 предмет Редкостью 3" },
  { key: "r4",    cost: 5, kind: "buy",     count: 1,  maxAvailability: 4,
    label: "1 предмет Редкостью 4" },
  { key: "q3x1",  cost: 1, kind: "quality", count: 3, steps: 1, maxAvailability: 1,
    label: "Увеличить Качество 3 предметов с Редкостью 1 и ниже на 1" },
  { key: "q1x2",  cost: 1, kind: "quality", count: 1, steps: 2, maxAvailability: 1,
    label: "Увеличить Качество предмета с Редкостью 1 и ниже на 2" },
  { key: "q1x1hi", cost: 1, kind: "quality", count: 1, steps: 1, minAvailability: 2, maxAvailability: 4,
    label: "Увеличить Качество предмета с Редкостью 2-4 на 1" },
  { key: "rune",     cost: 1, kind: "special", special: "rune",     maxAvailability: 2,
    label: "Сделать оружие Редкостью не более 2 Руническим" },
  { key: "legacy",   cost: 2, kind: "special", special: "legacy",   maxAvailability: 2,
    label: "Сделать оружие Редкостью не более 2 Оружием Наследия" },
  { key: "daemonic", cost: 4, kind: "special", special: "daemonic", maxAvailability: 2,
    label: "Сделать оружие Редкостью не более 2 Демоническим" }
];

export const EQUIP_SHOP_ROW_BY_KEY = Object.fromEntries(EQUIP_SHOP_ROWS.map(r => [r.key, r]));

/** Категории снаряжения, из которых можно покупать по строкам "buy" — любой физический предмет, не Таланты/Психосилы/Черты. */
// Химия — тоже физический предмет, ограничения в правилах нет (отчёт игроков 25.12).
export const EQUIP_SHOP_PACKS = ["weapons", "armor", "gear", "ammunition", "implants", "tools", "shields", "chemistry"];

/**
 * Значение `equipCategoryPack` у записи Конструктора «Снаряжение: выбор»,
 * означающее «любой физический предмет» — те же категории, что у магазина
 * Очков Снаряжения (EQUIP_SHOP_PACKS). Нужно, когда книга говорит просто
 * «снаряжение» (Стремление «Богатство»: +1 доп. снаряжение с R 4), а не
 * называет категорию.
 */
export const EQUIP_ANY_PACK = "physical";
export const EQUIP_ANY_LABEL = "Любой предмет снаряжения";

/** Имя возможности «−1 Inf.b в расчёте стартового снаряжения» (Стремление «Растраты»). */
export const EQUIP_POINTS_PENALTY_CAPABILITY = "creation.equipPointsPenalty";

/**
 * Inf.b, от которого считается пул: штраф Стремления «Растраты» (−1 Inf.b в
 * расчёте стартового снаряжения, стр. 22) — на сам Inf.b, а не на итог, поэтому
 * надбавки Расы и ГМа его не гасят. Ниже нуля Inf.b не уходит.
 */
export function equipPointsInfBonus(infBonus, penalty = 0) {
  return Math.max(0, (Number(infBonus) || 0) - Math.max(0, Number(penalty) || 0));
}

/**
 * Пул: Inf.b + любое число надбавок. Надбавки бывают двух видов и обе
 * законные: ручной бонус ГМа (стр. 24 щедрости не запрещает) и надбавка из
 * текста Расы — «+2 очка стартового снаряжения» у Сквата (wdbc-yobj); раньше
 * такая строка Расы была словами на экране и досчитывалась игроком руками.
 * Каждая надбавка не может уйти в минус отдельно — «штраф к очкам» книга не
 * описывает, а отрицательное число в поле ГМа было бы опечаткой.
 */
export function equipPointsTotal(infBonus, ...bonuses) {
  return Math.max(0, Number(infBonus) || 0)
    + bonuses.reduce((s, b) => s + Math.max(0, Number(b) || 0), 0);
}

/** Сколько ещё доступно после уже потраченного. Не может уйти в минус — это ошибка вызывающего, не пользователя. */
export function equipPointsLeft(total, spent) {
  return Math.max(0, (Number(total) || 0) - (Number(spent) || 0));
}

/** Можно ли купить строку с текущим остатком. */
export function canAffordRow(row, left) {
  return !!row && Number(left) >= Number(row.cost);
}

/** 3 модификации Редкостью не более 2 за каждый пожертвованный предмет (стр. 24, отдельно от таблицы очков). */
export const SACRIFICE_MOD_COUNT = 3;
export const SACRIFICE_MOD_MAX_AVAILABILITY = 2;

/**
 * Боеприпасы после завершения выбора снаряжения: 4 полных магазина или 20
 * стандартных — что больше. `magazineMax` — ёмкость магазина оружия
 * (system.magazineMax); для оружия без магазина (0/не задано) считаем от 0,
 * итог всё равно не меньше 20 благодаря max().
 */
export function startingAmmoQuantity(magazineMax) {
  const cap = Math.max(0, Number(magazineMax) || 0);
  return Math.max(4 * cap, 20);
}

/**
 * Из какого компендиума модификаций брать «3 модификации для брони или
 * оружия» за пожертвованный предмет (стр. 24). Броня и оружие дают свои;
 * кибернетика и импланты — null: книга позволяет взять модификации и для того,
 * и для другого, решает игрок, и Мастер его спрашивает.
 * @param {string} itemType  тип пожертвованного предмета
 * @returns {"armor-mods"|"weapon-mods"|null}
 */
export function sacrificeModPack(itemType) {
  if (itemType === "armor") return "armor-mods";
  if (itemType === "weapon") return "weapon-mods";
  return null;
}

/**
 * Стартовые боеприпасы (стр. 24): «4 полных магазина или 20 стандартных
 * боеприпасов для КАЖДОГО оружия, что больше». Каждому оружию с магазином —
 * свой комплект, независимо от того, что у персонажа уже лежит из боеприпасов
 * (купленное за Очки Снаряжения или выданное Архетипом — сверх, а не вместо).
 * Оружие одного типа складывается в одну стопку: два лазгана — 40 зарядов, а не
 * две отдельные пачки по 20.
 *
 * @param {{weaponType?:string, magazineMax?:number}[]} weapons оружие персонажа
 * @param {{key:string, weaponTypes?:string[], attackMod?:number, damageMod?:number,
 *          penetrationMod?:number, rangeMod?:number}[]} ammoLib боеприпасы компендиума
 * @returns {Map<string, number>} ключ боеприпаса → сколько выдать
 */
export function planStartingAmmo(weapons, ammoLib) {
  const out = new Map();
  for (const w of weapons ?? []) {
    if (!(Number(w?.magazineMax) > 0)) continue;
    // «Стандартный» боеприпас — без модификаторов профиля (не спецбоеприпас),
    // подходящий по типу оружия; первый совпавший, порядок компендиума.
    const std = (ammoLib ?? []).find(a =>
      (a.weaponTypes || []).includes(w.weaponType || "") &&
      !a.attackMod && !a.damageMod && !a.penetrationMod && !a.rangeMod);
    if (!std) continue;
    out.set(std.key, (out.get(std.key) || 0) + startingAmmoQuantity(w.magazineMax));
  }
  return out;
}
