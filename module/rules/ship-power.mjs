// module/rules/ship-power.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Распределение энергии, Запас мощности и Прочность щитов
//  (Книга Пустоты v4, гл. V «Распределение энергии», «Пустотные щиты»).
//  Чистые функции: лист/бой только читают итог из system.derived.
// ════════════════════════════════════════════════════════════════════════════

export const POWER_MODES = { even: "Ровно", engines: "Двигатели", shields: "Щиты", guns: "Орудия" };

/** Aimer выбранного орудия в режиме «Орудия». */
export const POWER_GUN_AIMER = 5;

/** Мутация Осквернения «Медленный и гниющий» в журнале искажений корабля. */
export function hasSlowRotting(system) {
  // Лист пишет её субмутацией: name «Касание богов», submut «Медленный и гниющий» (sheets/ship-sheet.mjs).
  return (system?.distortions || []).some(d => [d?.name, d?.submut].some(n => String(n || "").startsWith("Медленный и гниющий")));
}

/**
 * Свойства корабля от выбранного режима. Двигатели нельзя при «Медленном и
 * гниющем» — тогда режим считается «Ровно» (blocked — причина для подсказки).
 * На плазменных парах (бак пуст) Двигатели и Орудия выбрать тоже нельзя.
 * @returns {{mode:string, props:object[], blocked:string}}
 */
export function powerModeProps(mode, { hasShields = true, slowRotting = false, fumes = false } = {}) {
  if (fumes && (mode === "engines" || mode === "guns"))
    return { mode: "even", props: [], blocked: `На плазменных парах ${POWER_MODES[mode]} выбрать нельзя` };
  if (mode === "engines" && slowRotting) return { mode: "even", props: [], blocked: "Медленный и гниющий: Двигатели выбрать нельзя" };
  if (mode === "engines") return { mode, blocked: "", props: [{ key: "fast", rating: 1 },
    hasShields ? { key: "advancedShields", rating: -1 } : { key: "maneuverable", rating: -5 }] };
  if (mode === "shields") return { mode, blocked: "", props: [{ key: "advancedShields", rating: 1 }, { key: "fast", rating: -1 }] };
  if (mode === "guns") return { mode, blocked: "", props: [{ key: "fast", rating: -1 }] };
  return { mode: "even", props: [], blocked: "" };
}

/** Запас мощности (вариант правила): свободно ≥10% P.Gen — +1 SPD, ≥20% — +2. */
export function powerReserveSpeed(free, generated) {
  const gen = Number(generated) || 0;
  if (gen <= 0) return 0;
  const share = (Number(free) || 0) / gen;
  return share >= 0.2 ? 2 : share >= 0.1 ? 1 : 0;
}

/**
 * Сколько щитов поднято сейчас: полный VS или половина (с округлением вверх)
 * после схлопывания/опускания, минус уже погашенные попадания; 0 — пока щиты
 * схлопнуты или опущены.
 */
export function shieldsAvailable(base, { down = false, half = false, spent = 0 } = {}) {
  if (down) return 0;
  const cap = half ? Math.ceil((Number(base) || 0) / 2) : (Number(base) || 0);
  return Math.max(0, cap - (Number(spent) || 0));
}

/** Правка щитов цели после залпа: погашено absorbed попаданий; на нуле — схлопнулись. */
export function shieldsAfterAbsorb(system, base, absorbed) {
  const spent = (Number(system?.shieldsSpent) || 0) + Math.max(0, Number(absorbed) || 0);
  const left = shieldsAvailable(base, { half: !!system?.shieldsHalf, spent });
  return left > 0 ? { "system.shieldsSpent": spent } : { "system.shieldsSpent": 0, "system.voidShieldsDown": true };
}

/**
 * Начало СХ корабля: щиты поднимаются до полного VS, а если с прошлого СХ они
 * схлопнулись или были опущены — только до половины (полный VS — в следующий СХ).
 */
export function shieldsTurnStart(system) {
  return { "system.shieldsSpent": 0, "system.shieldsHalf": !!system?.voidShieldsDown, "system.voidShieldsDown": false };
}

/**
 * Щиты подняли вручную (галочка листа, кнопка HUD) или бой кончился — полный VS:
 * погашенные попадания и «поднята половина» не переходят дальше. null — сбрасывать нечего.
 */
export function shieldsReset(system) {
  return system?.voidShieldsDown || system?.shieldsHalf || Number(system?.shieldsSpent) > 0
    ? { "system.shieldsSpent": 0, "system.shieldsHalf": false, "system.voidShieldsDown": false } : null;
}

// ── Настройка мира: вариант правила «Запас мощности двигателя» ──────────────
export function registerShipPowerSettings() {
  game.settings.register("warhammer-dbc", "shipPowerReserve", {
    name: "Корабли: Запас мощности двигателя",
    hint: "Книга Пустоты, гл. V. Свободная энергия двигателя (P.Gen минус P узлов) от 10% даёт кораблю +1 SPD, от 20% — +2. Можно вместе с Распределением энергии.",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: () => { for (const a of game.actors ?? []) if (a.type === "ship") { a.prepareData(); a.sheet?.rendered && a.sheet.render(); } }
  });
}
export function shipPowerReserveOn() {
  try { return !!game.settings.get("warhammer-dbc", "shipPowerReserve"); } catch (e) { return false; }
}
