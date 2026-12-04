// module/combat/armor-field-shield.mjs
// ════════════════════════════════════════════════════════════════════════
//  ЩИТ «ЗАЩИТНОГО ПОЛЯ» ДРУКХАРИЙСКОЙ БРОНИ (wdbc-j8cn).
//
//  Психокостяной Тканый Костюм и Призрачная Броня в режиме «Защитное поле»
//  дают щит-купол 1–25/5 и 1–35/1 (constants/drukhari-armor-fields.mjs).
//  Своего конвейера щиту не нужно: примитив — встроенный Item типа
//  "forcefield", который читает combat/damage.mjs::_rollActiveShield. Ровно
//  так уже выдают щит Preservation (combat/preservation.mjs) и Щит Праздности
//  (combat/turn-state-shield.mjs). Здесь только СРОК ЖИЗНИ: щит есть, пока
//  броня надета и режим включён.
//
//  Метка на самом выданном предмете (flags.warhammer-dbc.armorFieldShield =
//  id брони), а не список на акторе — снять предмет значит снять метку,
//  рассинхрону взяться неоткуда (тот же приём, что rules/temp-grant.mjs).
//
//  Тем же сроком жизни живёт встроенный щит Терминаторской брони (стр. 235,
//  сверка Основной книги, пачка 3): Катафракт — «не перегружающийся
//  щит-купол 1-50», Индоминус, Тартарос и Эгида — «не перегружающийся
//  щит-дефлектор 1-35». Профиль — флаг брони integratedShield
//  { shieldType, ratingMax, overload, nature }; выключенная силовая броня
//  («все её системы выключаются», стр. 233) щита не даёт.
//
//  Перегрузка: книжное «при перегрузке режим недоступен минуту» — щит уходит
//  в «перегружен» обычным конвейером и НЕ пересоздаётся, пока режим включён:
//  игрок видит перегруженный щит в инвентаре и поднимает его штатной кнопкой
//  ремонта. Минутный таймер отдельно не ведётся.
// ════════════════════════════════════════════════════════════════════════

import { fieldModeEffects, fieldSuitFor } from "../constants/drukhari-armor-fields.mjs";

import { absorbedTerminatorArmour } from "../rules/superior-armour.mjs";

const NS = "warhammer-dbc";
export const ARMOR_FIELD_SHIELD_FLAG = "armorFieldShield";
export const INTEGRATED_SHIELD_FLAG = "integratedShield";

const TYPE_LABEL = { dome: "щит-купол", deflector: "щит-дефлектор", penetrating: "сквозной щит" };

/** Встроенный щит самой брони (Терминаторская): профиль или null. */
function integratedShieldOf(item) {
  const cfg = item?.getFlag?.(NS, INTEGRATED_SHIELD_FLAG) ?? item?.flags?.[NS]?.[INTEGRATED_SHIELD_FLAG];
  if (!cfg || !(Number(cfg.ratingMax) > 0)) return null;
  if (item.system?.armorType === "power" && item.system?.active === false) return null;
  return cfg;
}

/**
 * Какие щиты полей должны висеть на акторе: по одному на надетую броню с
 * включённым Защитным полем. Чистая функция.
 * @returns {Array<{armorId: string, name: string, ratingMax: number, overload: number, shieldType?: string, nature?: string}>}
 */
export function desiredArmorFieldShields(actor) {
  const out = [];
  for (const item of actor?.items ?? []) {
    if (item?.type !== "armor") continue;
    // Облитератор, поглотивший Терминаторскую броню, получает её встроенный щит (стр. 128).
    const absorbed = !item.system?.equipped && absorbedTerminatorArmour(item);
    if (!item.system?.equipped && !absorbed) continue;
    const own = integratedShieldOf(item);
    if (absorbed && !own) continue;
    if (own) {
      const type = own.shieldType || "dome";
      out.push({
        armorId: item.id,
        name: `Встроенный ${TYPE_LABEL[type] ?? "щит"} (${item.name})`,
        ratingMax: Number(own.ratingMax) || 0,
        overload: Number(own.overload) || 0,
        shieldType: type,
        nature: own.nature || "technological"
      });
      continue;
    }
    const sh = fieldModeEffects(item).shield;
    if (!sh) continue;
    const suit = fieldSuitFor(item);
    out.push({
      armorId: item.id,
      name: `Защитное поле (${suit?.label ?? item.name})`,
      ratingMax: Number(sh.ratingMax) || 0,
      overload: Number(sh.overload) || 0
    });
  }
  return out;
}

/** Встроенные щиты полей, что сейчас висят на акторе. */
export function armorFieldShieldItems(actor) {
  return [...(actor?.items ?? [])]
    .filter(i => i?.type === "forcefield" && i.getFlag?.(NS, ARMOR_FIELD_SHIELD_FLAG));
}

/**
 * План сверки: что создать и что снять. Чистая функция — сама запись в
 * syncArmorFieldShields ниже.
 */
export function armorFieldShieldPlan(actor) {
  const want = desiredArmorFieldShields(actor);
  const have = armorFieldShieldItems(actor);
  const wantIds = new Set(want.map(w => w.armorId));
  const haveIds = new Set(have.map(i => i.getFlag(NS, ARMOR_FIELD_SHIELD_FLAG)));
  return {
    create: want.filter(w => !haveIds.has(w.armorId)),
    remove: have.filter(i => !wantIds.has(i.getFlag(NS, ARMOR_FIELD_SHIELD_FLAG))).map(i => i.id)
  };
}

/** Приводит встроенные щиты полей в соответствие с надетой бронёй. */
export async function syncArmorFieldShields(actor) {
  if (!actor?.isOwner) return;
  const { create, remove } = armorFieldShieldPlan(actor);
  if (remove.length) await actor.deleteEmbeddedDocuments("Item", remove);
  if (!create.length) return;
  await actor.createEmbeddedDocuments("Item", create.map(w => ({
    name: w.name,
    type: "forcefield",
    img: "systems/warhammer-dbc/assets/item-icons/forcefield.svg",
    system: {
      shieldNature: w.nature || "technological", shieldType: w.shieldType || "dome",
      ratingMin: 1, ratingMax: w.ratingMax, overloadThreshold: w.overload,
      currentRating: w.ratingMax, isSpecialRating: false,
      equipped: true, status: "active", quality: "common", availability: 0, weight: 0
    },
    flags: { [NS]: { [ARMOR_FIELD_SHIELD_FLAG]: w.armorId } }
  })));
}
