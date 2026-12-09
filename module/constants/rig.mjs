// ════════════════════════════════════════════════════════════════════════
//  Разгрузки: размеры предметов, слоты, проверка вместимости.
//  Модель — слотовая (как в первоисточнике): у разгрузки набор именованных
//  слотов фикс-размера (rig.slots / rig.magLocks). Предмет занимает слот,
//  если его «отпечаток» (WxH) помещается в слот. Размещение хранится на акторе
//  во флаге warhammer-dbc.stowage = { <itemId>: <location> }, где location:
//    "<slotId>"        — конкретный слот разгрузки,
//    "bp:<rigItemId>"  — в контейнере-рюкзаке.
//  Разгрузкой (isRig/rig) может быть gear (Ремень, Рюкзак) ИЛИ armor —
//  у силовой брони (стр. 27) 12 магнитных замков и пояс лежат на самом
//  предмете брони, а не на отдельном снаряжении.
// ════════════════════════════════════════════════════════════════════════

import { ITEM_TYPES } from "./items.mjs";
import { fullyArmedWeight } from "../combat/fully-armed.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { lightningFingersIgnoresRig } from "../rules/moritat-talents.mjs";

// Что можно разместить на разгрузке (броня носится, не стоуится; моды — часть оружия/брони).
export const STOWABLE_TYPES = ["weapon", "ammo", "gear", "tool", "drug", "forcefield"];

// Размер по классу оружия (первоисточник, таблица размеров).
const WEAPON_SIZE = {
  pistol: "2x1", basic: "4x1", heavy: "5x2", launcher: "5x2",
  thrown: "2x1", melee: "4x1", stationary: "5x2"
};

// «Отпечаток» предмета "WxH". У снаряжения/инструментов — своё поле itemSize;
// иначе выводим по типу/классу.
export function itemSizeStr(item) {
  const s = item?.system || {};
  if (s.itemSize) return String(s.itemSize).toLowerCase().replace(/\s/g, "");
  // Интегральные атаки (Кулак/Пинок/Удар головой…, выданные Конструктором —
  // apps/mechanics.mjs buildIntegralAttackData) — часть тела, а не физический
  // предмет: разгрузку не занимают, даже если сам источник (weaponClass=melee)
  // по умолчанию занял бы 4x1 (wdbc-e2lt).
  if (item?.flags?.["warhammer-dbc"]?.integralAttack) return "0";
  switch (item?.type) {
    // Граната — отдельный случай класса "thrown": книга (стр. 243, таблица
    // «Размеры предметов») даёт ей 1×1, тогда как остальной «thrown»
    // (бомбы, метательные ножи/топоры и т.п.) остаётся на общих 2×1.
    case "weapon":     return s.weaponType === "grenade" ? "1x1" : (WEAPON_SIZE[s.weaponClass] || "4x1");
    case "ammo":       return "1x1";
    case "forcefield": return "3x3";
    default:           return "1x1"; // gear/tool/drug без явного размера
  }
}

// Предмет с itemSize "0" физически не занимает места в Разгрузке (вживлённая
// модификация брони, интегральная атака) — исключается из «Не размещено» и из
// списка вариантов для укладки в слот, а не просто «помещается в любой слот».
export function hasNoStowageFootprint(item) {
  return itemSizeStr(item) === "0";
}

export function parseSize(str) {
  const norm = String(str || "1x1").toLowerCase().replace(/\s/g, "");
  if (norm === "0") return { w: 0, h: 0 };
  const m = norm.match(/(\d+)\s*[x×]\s*(\d+)/);
  return m ? { w: +m[1], h: +m[2] } : { w: 1, h: 1 };
}

// Помещается ли предмет в слот (учитываем поворот на 90°).
export function fits(itemSize, slotSize) {
  const i = parseSize(itemSize), s = parseSize(slotSize);
  return (i.w <= s.w && i.h <= s.h) || (i.h <= s.w && i.w <= s.h);
}

// Флаг предмета-разгрузки, где лежит выбранный вариант каждого слота:
// { "<slotId>": "<variantKey>" }. Хранится на самой разгрузке, а не на акторе:
// переставили Ремень другому персонажу — кобуры остались ножнами.
export const RIG_VARIANT_FLAG = "rigVariants";

/**
 * Варианты одного слота: сам слот как он описан плюс его замены (e.variants).
 * Ремень, Бандольер и подобные разрешают заменить слот на другой — ножны,
 * неудобную петлю, ряд патронных петель, — и от замены меняется размер слота
 * и удобство, поэтому вариант выбирается, а не описывается словами в тексте.
 */
export function slotVariants(entry) {
  // Слот без замен наследует своё собственное неудобство (голени/пояс сзади/
  // ранец силовой брони — стр. 27): entry.awkward может быть true
  // ("неудобный") или "veryAwkward" ("очень неудобный"), не только false.
  const base = { key: "", label: entry.note || entry.size, size: entry.size, awkward: entry.awkward || false };
  const rest = (entry.variants || []).map((v, i) => ({
    key:     v.key || `v${i}`,
    label:   v.label || v.size,
    size:    v.size || entry.size,
    awkward: v.awkward === "veryAwkward" ? "veryAwkward" : !!v.awkward
  }));
  return [base, ...rest];
}

// Разворачивает конфиг разгрузки в плоский список слотов (с уникальными id).
// Учитывает выбранный вариант слота: у него свой размер и своё удобство.
export function expandSlots(rigItem) {
  const r = rigItem?.system?.rig || {};
  const chosen = rigItem?.flags?.["warhammer-dbc"]?.[RIG_VARIANT_FLAG] || {};
  const out = [];
  const push = (e, ei, c, isMag) => {
    const id       = `${rigItem.id}:${isMag ? "m" : "s"}:${ei}:${c}`;
    const variants = slotVariants(e);
    const picked   = variants.find(v => v.key === (chosen[id] || "")) || variants[0];
    out.push({
      id, size: picked.size, note: e.note || "", isMag,
      awkward: picked.awkward,
      variantKey: picked.key,
      // Список для выпадающего выбора — пустой, если замен у слота нет.
      variants: variants.length > 1
        ? variants.map(v => ({ ...v, selected: v.key === picked.key })) : []
    });
  };
  (r.slots || []).forEach((e, ei) => {
    for (let c = 0; c < (e.count || 1); c++) push(e, ei, c, false);
  });
  (r.magLocks || []).forEach((e, ei) => {
    for (let c = 0; c < (e.count || 1); c++) push(e, ei, c, true);
  });
  return out;
}

// Разгрузка-контейнер (рюкзак): занимает спину и не имеет размерных слотов —
// вмещает произвольные предметы, но доставание = полное действие.
export function isContainerRig(rigItem) {
  const r = rigItem?.system?.rig || {};
  return !!r.backSlot && !(r.slots?.length) && !(r.magLocks?.length);
}

export const RIG_COMFORT_HINT = {
  normal:      "",
  awkward:     "Неудобная: не даёт пользоваться Quick Draw.",
  veryAwkward: "Очень неудобная: не даёт Quick Draw и перемещаться в Ход снятия/укладки."
};

const NS = "warhammer-dbc";
const FLAG = "stowage";

/**
 * Take Everything / Забирай Всё (Пират, корбук глава I). [книга] «Он может
 * нести на себе до своего веса ношения предметов, независимо от разгрузки,
 * считая все на удобных разгрузках». Возможность выдаёт запись Конструктора
 * на Черте; окно Разгрузки (apps/rig-manager.mjs) передаёт её сюда в
 * rigManagerData: неудобство слотов снимается, неразмещённое помечается как
 * «несётся как на удобной разгрузке». Предел — вес Ношения, его и так
 * считает общий Перевес (combat/encumbrance.mjs).
 */
export const TAKE_EVERYTHING_FLAG = "trait.takeEverything";

/**
 * Лежит ли предмет в НЕУДОБНОЙ разгрузке или слоте — оттуда Quick Draw
 * (Быстрое Выхватывание) не действует (RIG_COMFORT_HINT.awkward). Предмет,
 * не размещённый в Разгрузке вовсе, не штрафуется — слоты система не
 * навязывает. Забирай Всё (Пират) неудобство снимает.
 */
export function inAwkwardRigLocation(actor, item) {
  const loc = (actor?.getFlag?.(NS, FLAG) || {})[item?.id];
  if (!loc || hasRuleFlag(actor, TAKE_EVERYTHING_FLAG)) return false;
  // Молниеносные Пальцы (Моритат, rules/moritat-talents.mjs): пистолеты — без штрафа неудобной разгрузки.
  if (lightningFingersIgnoresRig(actor, item)) return false;
  const isBackpack = loc.startsWith("bp:");
  const rig = actor.items?.get?.(isBackpack ? loc.slice(3) : loc.split(":")[0]);
  if (!rig) return false;
  if ((rig.system?.rig?.comfort || "normal") !== "normal") return true;
  if (isBackpack) return false;
  return !!expandSlots(rig).find(sl => sl.id === loc)?.awkward;
}

/**
 * «Очень неудобное» место (core-12-m п.11.3, стр. 27): «не даёт… перемещаться в
 * Ход снятия/укладки». Разгрузка целиком «очень неудобная» или такой слот.
 */
export function inVeryAwkwardRigLocation(actor, item) {
  const loc = (actor?.getFlag?.(NS, FLAG) || {})[item?.id];
  if (!loc || hasRuleFlag(actor, TAKE_EVERYTHING_FLAG)) return false;
  const isBackpack = loc.startsWith("bp:");
  const rig = actor.items?.get?.(isBackpack ? loc.slice(3) : loc.split(":")[0]);
  if (!rig) return false;
  if ((rig.system?.rig?.comfort || "normal") === "veryAwkward") return true;
  if (isBackpack) return false;
  return expandSlots(rig).find(sl => sl.id === loc)?.awkward === "veryAwkward";
}

/** Метка Хода «доставал/укладывал из очень неудобного места» — перемещаться нельзя. */
export const RIG_NO_MOVE_FLAG = "rigNoMoveTurn";

/** Действует ли метка в этот Ход (бой, Раунд и Ход совпадают). */
export function rigNoMoveActive(actor, combat = globalThis.game?.combat) {
  const m = actor?.getFlag?.(NS, RIG_NO_MOVE_FLAG);
  if (!m || !combat?.started) return false;
  return m.combatId === combat.id && m.round === combat.round && m.turn === combat.turn;
}

// Мелочь, надетая прямо на другой предмет (визор на шлеме, крепление на
// броне) — system.wornOn у gear указывает на существующий предмет-носитель
// (оружие/броню того же актора). Пока носитель на месте, вещь не нужно
// класть в разгрузку — она физически закреплена на нём, а не лежит в кармане.
export function wornOnHost(item, items) {
  const hostId = item?.system?.wornOn;
  if (!hostId) return null;
  const host = items?.get?.(hostId);
  return (host && (host.type === "armor" || host.type === "weapon")) ? host : null;
}

// Валидна ли локация (слот существующей разгрузки или её рюкзак).
export function isValidStowLoc(loc, rigs) {
  if (!loc) return false;
  if (loc.startsWith("bp:")) return rigs.some(r => r.id === loc.slice(3));
  const rigId = loc.split(":")[0];
  return rigs.some(r => r.id === rigId);
}

/**
 * Данные окна Разгрузки — вынесено из RigManager.getData(), чтобы работать
 * и проверяться без Foundry (актору достаточно .items с .filter/.get и
 * .getFlag/.name).
 *
 * Кандидаты слота (opts) и рюкзака (addable) включают ЛЮБОЙ подходящий
 * предмет, а не только неразмещённый: раньше вещь, уже лежащую в другом
 * слоте, нельзя было переложить в один шаг — сперва «Убрать», потом
 * заново «Положить». _assign переносит предмет между локациями атомарно
 * (флаг у него один, ключ — id предмета), но список выбора отсекал этот
 * путь фильтром !_isValidLoc, оставляя лишь неразмещённые вещи. Слот
 * текущего occ по-прежнему исключён явно — своим же содержимым его не
 * «заменить».
 */
export function rigManagerData(actor, { takeEverything = false } = {}) {
  const stow = actor.getFlag(NS, FLAG) || {};
  const items = actor.items;

  const stowable = items.filter(i => STOWABLE_TYPES.includes(i.type) && !wornOnHost(i, items) &&
    !hasNoStowageFootprint(i));
  // Разгрузка бывает не только снаряжением (Ремень) — у силовой брони (стр. 27)
  // свои 12 магнитных замков на самом предмете брони.
  const rigs = items.filter(i => (i.type === "gear" || i.type === "armor") && i.system?.isRig);

  const locOf = (id) => stow[id];

  // Fully Armed / Во Всеоружии (wdbc-1rno): не-тяжёлое стрелковое оружие с
  // Custom Grip весит вдвое меньше в расчёте Разгрузки — только для актора,
  // владеющего самой Чертой (module/combat/fully-armed.mjs).
  const wt = (i) => fullyArmedWeight(actor, i, Number(i.system?.weight) || 0);
  const wsum = (arr) => Math.round(arr.reduce((a, i) => a + wt(i), 0) * 100) / 100;

  const rigViews = rigs.map(rig => {
    // Забирай Всё (Пират): «всё как на удобных разгрузках» — неудобство
    // разгрузки для него не действует (см. TAKE_EVERYTHING_FLAG).
    const comfort = takeEverything ? "normal" : (rig.system?.rig?.comfort || "normal");
    const comfortHint = RIG_COMFORT_HINT[comfort] || "";
    const canQuickDraw = comfort === "normal";        // неудобные не дают Quick Draw
    const backSlot = !!rig.system?.rig?.backSlot;
    if (isContainerRig(rig)) {
      const loc = `bp:${rig.id}`;
      const inBp = stowable.filter(i => locOf(i.id) === loc);
      const contents = inBp.map(i => ({ id: i.id, name: i.name, size: itemSizeStr(i), weight: wt(i) }));
      const addable = stowable
        .filter(i => i.id !== rig.id && locOf(i.id) !== loc)
        .map(i => ({ id: i.id, name: i.name, size: itemSizeStr(i) }));
      return { id: rig.id, name: rig.name, type: rig.type, container: true, comfortHint, canQuickDraw, backSlot,
        contents, addable, count: contents.length, weight: wsum(inBp) };
    }
    const inRig = [];
    const slots = expandSlots(rig).map(sl => {
      const occId = Object.keys(stow).find(iid => stow[iid] === sl.id);
      const occ = occId ? items.get(occId) : null;
      if (occ) inRig.push(occ);
      // Свободные И уже размещённые в другом месте предметы, что влезают в
      // слот. Считаются и для занятого слота: заменить лежащее (или
      // переложить сюда вещь из другого слота) должно быть можно одним
      // выбором, не убирая предмет заранее.
      const opts = stowable
        .filter(i => i.id !== rig.id && i.id !== occ?.id && fits(itemSizeStr(i), sl.size))
        .map(i => ({ id: i.id, name: i.name, size: itemSizeStr(i) }));
      return { id: sl.id, size: sl.size, note: sl.note, isMag: sl.isMag,
        awkward: sl.awkward, variants: sl.variants,
        item: occ ? { id: occ.id, name: occ.name, weight: wt(occ) } : null, opts };
    });
    return { id: rig.id, name: rig.name, type: rig.type, container: false, comfortHint, canQuickDraw, backSlot,
      slots, count: inRig.length, total: slots.length, weight: wsum(inRig),
      isMagAny: slots.some(s => s.isMag) };
  });

  // Не размещено: стоуимые предметы без валидной локации.
  const unassigned = stowable
    .filter(i => !isValidStowLoc(locOf(i.id), rigs))
    .map(i => ({ id: i.id, name: i.name, type: ITEM_TYPES[i.type] || i.type, size: itemSizeStr(i), weight: wt(i) }))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));

  // Спину можно занять только одной разгрузкой — предупреждаем при конфликте.
  const backCount = rigs.filter(r => r.system?.rig?.backSlot).length;

  return {
    actorName: actor.name, hasRigs: rigViews.length > 0, rigs: rigViews, unassigned,
    backConflict: backCount > 1,
    takeEverything: !!takeEverything,
    unassignedWeight: wsum(stowable.filter(i => !isValidStowLoc(locOf(i.id), rigs)))
  };
}
