// module/migrations/ship-signed-props.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Книга Пустоты v4 (V2-3): десять «отрицательных» Свойств кораблей слиты в
//  Свойства со знаком — Slowed (X) стал Fast (−X), Clumsy — Maneuverable (−X)
//  и т.д.; Effective Distance (X; Y) стал Long Range (X; Y). Миграция
//  переписывает чипы shipProps у узлов и Корпусов мира и на кораблях, а также
//  опору «Обновить мир», чтобы окно не показывало ложный конфликт.
//  Идемпотентна: старых ключей после неё не остаётся.
// ════════════════════════════════════════════════════════════════════════════

import { WTYPE_OPTIONS } from "../constants/ship-properties.mjs";
import { deltaOwnedItems, unlinkedTokens } from "./unlinked-tokens.mjs";

const FLAG = "warhammer-dbc";
const BASELINE = `flags.${FLAG}.contentSync.baseline.shipProps`;

/** Старый ключ → новый; знак рейтинга меняется у всех, кроме effectiveDistance. */
export const SIGNED_PROPS = {
  slowed: "fast", clumsy: "maneuverable", lowSpirit: "highSpirit", fragileHull: "ruggedHull",
  paucity: "crowded", unseeing: "sensitive", weakArmor: "armored", weakFlesh: "temperedFlesh",
  weakSpirit: "enduringSpirit", effectiveDistance: "longRange"
};

const negate = r => {
  if (typeof r === "number") return -r;
  const t = String(r ?? "").trim();
  if (/^[+-]?\d+(\.\d+)?$/.test(t)) return -Number(t);
  return t ? (t.startsWith("-") ? t.slice(1) : `-${t}`) : r;
};

/** Один чип по-новому или он же — менять нечего. */
export function signedChip(p) {
  const key = SIGNED_PROPS[p?.key];
  if (!key) return p;
  if (p.key === "effectiveDistance") {
    const label = WTYPE_OPTIONS.find(o => o.value === p.rating2)?.label;
    return { ...p, key, ...(label ? { rating2: label } : {}) };
  }
  return { ...p, key, rating: negate(p.rating) };
}

/** Новый список или null — старых ключей нет. */
export function signedProps(props) {
  if (!Array.isArray(props) || !props.some(p => SIGNED_PROPS[p?.key])) return null;
  return props.map(signedChip);
}

/** Патч предмета (плоские пути) или null. Чистая функция. */
export function signedPropsPatch(item) {
  if (item?.type !== "component" && item?.type !== "shipHull") return null;
  const props = signedProps(item.system?.shipProps);
  const baseline = signedProps(item.flags?.[FLAG]?.contentSync?.baseline?.shipProps);
  if (!props && !baseline) return null;
  const patch = {};
  if (props) patch["system.shipProps"] = props;
  if (baseline) patch[BASELINE] = baseline;
  return patch;
}

async function migrateOneActor(actor, items = actor.items) {
  const updates = [];
  for (const item of items ?? []) {
    const patch = signedPropsPatch(item);
    if (patch) updates.push({ _id: item.id, ...patch });
  }
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
  return updates.length;
}

/** Предметы мира, акторы и несвязанные токены; сбой на одном — в консоль и дальше. */
export async function migrateShipSignedProps({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) { ui.notifications?.warn("Свойства кораблей со знаком: только для МИ."); return; }
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Свойства кораблей со знаком: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) {
    await guarded("предметы мира", async () => {
      let n = 0;
      for (const item of game.items ?? []) {
        const patch = signedPropsPatch(item);
        if (patch) { await item.update(patch); n++; }
      }
      return n;
    });
    for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateOneActor(actor));
  }
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) {
    await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOneActor(actor, deltaOwnedItems(tokenDoc)));
  }
  const msg = `Свойства кораблей переведены на знак (Книга Пустоты v4): ${fixed}${failed ? `; ${failed} пропущено — повторится при следующей загрузке мира` : ""}.`;
  console[failed ? "warn" : "log"]("Warhammer DBC |", msg);
  if (fixed || failed) ui.notifications?.[failed ? "warn" : "info"]("Warhammer DBC: " + msg);
  return { fixed, failed };
}
