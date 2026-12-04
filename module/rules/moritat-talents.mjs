// module/rules/moritat-talents.mjs
// ════════════════════════════════════════════════════════════════════════
//  Таланты Моритата — чистая логика (Foundry-сторона — combat/moritat-talents.mjs).
//
//  Belt Feed / Ленточное Питание — пул «beltFeed» (ранец до 200 припасов) и
//    метка BELT_FED_FLAG на оружии, подключённом к ленте: кнопка набивает его
//    магазин из ранца без Перезарядки (лента подаёт патроны сама).
//  Lightning Fingers / Молниеносные Пальцы — пистолеты (и винтовки Огневой
//    Мощи) выхватываются Quick Draw и из неудобной разгрузки
//    (constants/rig.mjs::inAwkwardRigLocation).
//  Fly-By / Пролётом — метка FLY_BY_FLAG «<бой>:<раунд>|<id оружия,…>»:
//    после оплаты полного действия каждое экипированное стрелковое оружие
//    может сделать один бесплатный Одиночный Выстрел этого Раунда
//    (combat/free-shot.mjs, вид "flyBy").
// ════════════════════════════════════════════════════════════════════════

import { hasItemNamed } from "./req-atom.mjs";

export const BELT_FEED_POOL = "beltFeed";
export const BELT_FED_FLAG = "beltFed";
export const FLY_BY_FLAG = "flyByPending";

const RANGED = new Set(["pistol", "basic", "heavy"]);

/** Стрелковое оружие с магазином (лента подаёт только патроны, не заряды батарей и не метательное). */
export function beltFeedEligible(item) {
  const s = item?.system ?? {};
  return item?.type === "weapon" && RANGED.has(s.weaponClass) && (Number(s.magazineMax) || 0) > 0;
}

/**
 * Сколько патронов лента подаст в магазин: недостающее до полного, не больше,
 * чем в ранце.
 */
export function beltFeedTransfer(item, poolValue) {
  const s = item?.system ?? {};
  const need = Math.max(0, (Number(s.magazineMax) || 0) - (Number(s.magazineCur) || 0));
  return Math.max(0, Math.min(need, Number(poolValue) || 0));
}

/** Винтовка, которую Огневая Мощь велит считать пистолетом. */
export function outgunRifle(actor, item) {
  return item?.system?.weaponClass === "basic" && hasItemNamed(actor, "Outgun", ["talent"]);
}

/** Молниеносные Пальцы: неудобная разгрузка не мешает Quick Draw этого оружия. */
export function lightningFingersIgnoresRig(actor, item) {
  if (item?.type !== "weapon" || !hasItemNamed(actor, "Lightning Fingers", ["talent"])) return false;
  return item.system?.weaponClass === "pistol" || outgunRifle(actor, item);
}

/** Ключ Раунда для Пролётом: «<бой>:<раунд>», вне боя — "". */
export function flyByRoundKey(combat) {
  return combat?.started && combat?.id ? `${combat.id}:${combat.round}` : "";
}

/** Разбор метки Пролётом. */
export function parseFlyBy(str) {
  const s = String(str ?? "");
  if (!s) return null;
  const [round, ids = ""] = s.split("|");
  return { round, used: ids ? ids.split(",") : [] };
}

/** Почему выстрел Пролётом из этого оружия сейчас нельзя ("" — можно). */
export function flyByBlockReason(flag, itemId, roundKey) {
  const f = parseFlyBy(flag);
  if (!f || f.round !== roundKey) return "Пролётом: манёвр не объявлен в этом Раунде";
  if (f.used.includes(itemId)) return "Пролётом: из этого оружия уже выстрелили";
  return "";
}

/** Метка после выстрела из оружия. */
export function flyByAfterShot(flag, itemId) {
  const f = parseFlyBy(flag) ?? { round: "", used: [] };
  return `${f.round}|${[...new Set([...f.used, itemId])].join(",")}`;
}

// ── Chain Shot / Цепной Выстрел (Черта Моритата; 595-r5) ────────────────────
// Книга: «Если к кабелям присоединён пистолет, может потратить Очко Бесчестия,
// чтобы сделать из него до BS.b Одиночных Выстрелов по целям в секторе
// обстрела 45°, но Надёжность оружия понижается на 1 на этот Ход, и на первом
// же промахе или клине он должен прекратить стрельбу (успешные Избегания цели
// не считаются промахами). После Цепного Выстрела пистолет должен остыть и не
// может использоваться до конца следующего Хода. Может активировать для двух
// пистолетов одновременно… промах или Клин из одного не обрывает цепочку из
// другого.» Ленточное Питание: оружие на ленте тоже годится.
//
// Метка CHAIN_SHOT_FLAG = { round: "<бой>:<раунд>", combatId, roundNo,
// shots: {<id оружия>: осталось}, cool: {<id>: последний Раунд остывания} }.
// «До конца следующего Хода» — до конца следующего Раунда боя. Сектор 45° —
// за столом (цели выцеливает игрок).

export const CHAIN_SHOT_FLAG = "chainShot";

/** Годится ли оружие для Цепного Выстрела: пистолет или оружие на ленте ранца. */
export function chainShotEligible(item) {
  return item?.type === "weapon" && !!item.system?.equipped
    && (item.system?.weaponClass === "pistol" || !!item.getFlag?.("warhammer-dbc", BELT_FED_FLAG));
}

/** Новая метка: по BS.b выстрелов на каждое оружие (до двух), остывание до конца следующего Раунда. */
export function chainShotStart(prev, { weaponIds = [], bsBonus = 0, combatId = "", round = 0 } = {}) {
  const ids = [...new Set(weaponIds)].slice(0, 2);
  const n = Math.max(0, Number(bsBonus) || 0);
  const cool = { ...(prev?.combatId === combatId ? prev?.cool ?? {} : {}) };
  for (const id of ids) cool[id] = (Number(round) || 0) + 1;
  return { round: combatId ? `${combatId}:${round}` : "", combatId, roundNo: Number(round) || 0,
    shots: Object.fromEntries(ids.map(id => [id, n])), cool };
}

/** Почему выстрел цепочки из этого оружия нельзя ("" — можно). */
export function chainShotBlockReason(state, itemId, roundKey) {
  if (!state || state.round !== roundKey) return "Цепной Выстрел: не активирован в этом Раунде";
  if (!(itemId in (state.shots ?? {}))) return "Цепной Выстрел: это оружие не в цепочке";
  if ((Number(state.shots[itemId]) || 0) <= 0) return "Цепной Выстрел: цепочка этого оружия окончена (выстрелы, промах или клин)";
  return "";
}

/** После выстрела цепочки: промах или клин обрывают цепочку ЭТОГО оружия, иначе −1 выстрел. */
export function chainShotAfterShot(state, itemId, { stop = false } = {}) {
  if (!state?.shots || !(itemId in state.shots)) return state;
  const left = stop ? 0 : Math.max(0, (Number(state.shots[itemId]) || 0) - 1);
  return { ...state, shots: { ...state.shots, [itemId]: left } };
}

/** Надёжность −1 на Ход цепочки — у оружия, что в ней участвует. */
export function chainShotReliabilityPenalty(state, itemId, roundKey) {
  return state && roundKey && state.round === roundKey && itemId in (state.shots ?? {}) ? 1 : 0;
}

/**
 * Остывание: обычной атакой оружием цепочки нельзя до конца следующего Раунда
 * (выстрелы самой цепочки в её Раунде — можно, их проверяет chainShotBlockReason).
 */
export function chainShotCooldownReason(state, itemId, { combatId = "", round = 0, chainShot = false } = {}) {
  if (!state?.cool || !combatId || state.combatId !== combatId) return "";
  const until = Number(state.cool[itemId]);
  if (!Number.isFinite(until) || (Number(round) || 0) > until) return "";
  if (chainShot && state.roundNo === (Number(round) || 0)) return "";
  return "Цепной Выстрел: оружие остывает до конца следующего Раунда";
}
