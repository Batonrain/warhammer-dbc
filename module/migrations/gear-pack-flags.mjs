// module/migrations/gear-pack-flags.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Снаряжение С-3/С-3б, инструменты, боеприпасы (01.12.2026): автоматика у УЖЕ
//  выданных персонажам копий.
//
//  ЧТО СЛУЧИЛОСЬ. Часть автоматики снаряжения лежит во flags предмета (метки
//  coldfireHeart, thornHeart, nullRod, targetCorruptionDmg…), а «Обновить мир»
//  (apps/content-sync.mjs) сверяет только system, Механику и эффекты — флаги до
//  листов не доехали бы, и текст заметки («сам») врал бы. Тот же класс, что
//  migrations/tech-pack-flags.mjs у Техночудес (ревью тред #24, находка 6).
//
//  ЧТО ДЕЛАЕТ. Каждому предмету актора типов gear/tool/ammo/weapon — недостающие
//  флаги из списка FLAG_KEYS по одноимённому документу компендиума (gear, tools,
//  ammunition, weapons). ИДЕМПОТЕНТНА: уже проставленное не трогает.
// ════════════════════════════════════════════════════════════════════════════

import { unlinkedTokens } from "./unlinked-tokens.mjs";

const NS = "warhammer-dbc";
const PACKS = { gear: "gear", tool: "tools", ammo: "ammunition", weapon: "weapons" };
export const GEAR_FLAG_KEYS = [
  // С-3 (тред #23)
  "attackedMods", "powerAura", "beguilingGem", "crownOfProspero", "lostHopeBell",
  // С-3б (тред #24)
  "cruelSun", "signum", "coldfireHeart", "leadCage", "sparkOfHatred", "vortexPendant", "goldenEye",
  "namtharThorn", "nightmarescope", "cilice", "thornHeart", "falconGrip", "falconHand", "nightmareChoir",
  "bloodskullHeart", "silverFangs", "demolitionVest", "gravchute",
  // Инструменты и боеприпасы, оружие снаряжения
  "tortureTools", "nullRod", "stummer", "targetCorruptionDmg", "requiresRage",
  // Инструменты раздел 2 (тред #25, version 2)
  "extinguisher", "extinguisherCharge", "crystalSpire", "tizcanAnchor", "deprivationChamber", "apothecarion", "chaosIcon",
  // Боеприпасы раздел 2 (тред #25)
  "ammoHit", "shooterRad", "unstableMaximal", "korvidari", "waxblock", "promethiumVeil", "ionized", "superfluid",
  // Инструменты и боеприпасы р.2, хвост (тред #26, version 3)
  "tempormortis", "exaltedIcon", "chaosThrone", "forceRodItem", "fluorinated", "chempack"
];
const enOf = name => String(name ?? "").split("/")[0].trim().toLowerCase();

/**
 * Снаряжение со встроенной атакой (Механика kind:"integralAttack"), которому пак раньше давал ЕЩЁ и
 * парное оружие через linkedWeapon (возврат QA тред #24): два одинаковых оружия, а расход парного
 * «Взрыва» удалял само Сердце. Метки — флаги автоматики из пака. Импланты (Когти-Лезвия, Даташип,
 * Когти Птераксии, Звуковой Крикун — возврат QA 07.12) — без меток: встроенная атака по Качеству есть у всех.
 */
export const INTEGRAL_NOT_TWIN_FLAGS = ["bloodskullHeart", "demolitionVest", "silverFangs"];

/** Выдана ли этому предмету его встроенная атака (оружие с меткой integralAttack от него самого). */
export const hasOwnIntegralAttack = (item, items) => [...(items ?? [])].some(i => i?.type === "weapon"
  && i.flags?.[NS]?.integralAttack && i.flags[NS].grantedByItem === item?.id);

/**
 * Нужно ли этой копии снять пару: id парного оружия или null. Чистая функция. Копии, взятой ДО появления
 * встроенной атаки, пара остаётся: это её единственное оружие («Обновить мир» встроенную не выдаёт).
 */
export function staleTwinOf(item, items = []) {
  const f = item?.flags?.[NS] ?? {};
  if (item.type !== "implant" && !INTEGRAL_NOT_TWIN_FLAGS.some(k => f[k])) return null;
  if (!item.system?.linkedWeapon && !f.twinId) return null;
  if (!hasOwnIntegralAttack(item, items)) return null;
  return f.twinId || "";
}

/** Снять пару: сначала развязать метки (иначе удаление пары по хуку deleteItem унесло бы и сам предмет). */
async function dropStaleTwin(actor, item) {
  const twinId = staleTwinOf(item, actor.items);
  if (twinId === null) return 0;
  const twin = twinId ? actor.items.get(twinId) : null;
  await item.update({ "system.linkedWeapon": "", [`flags.${NS}.-=twinId`]: null });
  if (twin) {
    await twin.update({ [`flags.${NS}.-=twinOf`]: null });
    await actor.deleteEmbeddedDocuments("Item", [twin.id]);
  }
  return 1;
}

/** Правка одной копии по образцу из пака, или null — нечего добавить. Чистая функция. */
export function gearPackFlagPatch(item, packDoc) {
  if (!item || !packDoc || !PACKS[item.type] || packDoc.type !== item.type) return null;
  const upd = {};
  for (const k of GEAR_FLAG_KEYS) {
    const want = packDoc.flags?.[NS]?.[k];
    if (want !== undefined && item.flags?.[NS]?.[k] === undefined) upd[`flags.${NS}.${k}`] = structuredClone(want);
  }
  return Object.keys(upd).length ? upd : null;
}

async function migrateOneActor(actor, byType) {
  let n = 0;
  for (const item of actor.items ?? []) {
    const upd = gearPackFlagPatch(item, byType.get(item.type)?.get(enOf(item.name)));
    if (!upd) continue;
    await item.update(upd);
    n++;
  }
  // После флагов: метка Сердца/Жилета/Клыков могла приехать только что.
  for (const item of [...(actor.items ?? [])]) n += await dropStaleTwin(actor, item);
  return n;
}

export async function migrateGearPackFlags({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) return { fixed: 0, failed: 0 };
  const byType = new Map();
  for (const [type, id] of Object.entries(PACKS)) {
    const pack = game.packs?.get(`${NS}.${id}`);
    if (!pack) continue;
    // Только документы с нужными флагами: тысячи оружия без меток в карту не идут.
    const docs = (await pack.getDocuments()).filter(d => GEAR_FLAG_KEYS.some(k => d.flags?.[NS]?.[k] !== undefined));
    byType.set(type, new Map(docs.map(d => [enOf(d.name), d])));
  }
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Автоматика снаряжения: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateOneActor(actor, byType));
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOneActor(actor, byType));
  if (fixed || failed) console[failed ? "warn" : "log"]("Warhammer DBC |", `Автоматика снаряжения: дополнено у ${fixed} копий${failed ? `, ${failed} пропущено` : ""}.`);
  return { fixed, failed };
}
