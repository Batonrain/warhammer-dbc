// module/rules/ship-supplies.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Припасы корабля (Книга Пустоты v4, гл. VIII «Припасы», «Долгое странствие»):
//  плазма (туны), провиант (Расходы), боезапас (Грузы → заряды), пополнение.
//  Пищевые склады меряются месяцами Расхода при полном экипаже
//  (system.supplies.value, предел 6 + Travel Supplies).
// ════════════════════════════════════════════════════════════════════════════

const HEAVY = new Set(["battlecruiser", "grandCruiser", "battleship"]);

const HEAVY_CLASSES = new Set(["Гранд-крейсеры", "Линейные крейсеры", "Линкоры"]);

/** Тяжёлый корабль: по классу Корпуса, без Корпуса — по полю «Тип» (QA V5-15). */
export const isHeavyShip = (shipType, hullClass = "") => (hullClass ? HEAVY_CLASSES.has(hullClass) : HEAVY.has(shipType));

/** Плазменный бак: 3 000 тунов, у линкоров, линейных и гранд-крейсеров — 6 000. 1 Груз = 100 тунов. */
export const plasmaTankMax = (shipType, hullClass = "") => (isHeavyShip(shipType, hullClass) ? 6000 : 3000);
export const PLASMA_PER_CARGO = 100;

/** Расход плазмы в тунах (тяжёлые корпуса — вдвое). */
export function plasmaUse(kind, amount = 1, shipType = "") {
  const k = HEAVY.has(shipType) ? 2 : 1;
  const a = Number(amount) || 0;
  const base = {
    travel: a,                       // за VL
    hardTransit: Math.ceil(a * 1.5), // за VL (окр. ▲)
    warp: 15 + a,                    // a — дней в варпе
    combat: Math.ceil(a / 10) * 3,   // a — СХ боя, 3 за каждые 10
    allAhead: 2,
    overload: a,                     // a — СХ на Перегрузке
    idle: a                          // a — суток на орбите или Тихим ходом
  }[kind];
  return (base ?? 0) * k;
}

/** На плазменных парах остатки энергии идут только сюда: двигатель, мостик, жизнеобеспечение, авгуры (бонусы всё равно сняты). */
export const FUMES_POWERED = new Set(["hull", "drive", "bridge", "lifeSustainer", "augur"]);

/** Узел-потребитель Обесточен пустым баком. */
export const unpoweredByFumes = (fumes, kind, power) => !!fumes && !FUMES_POWERED.has(kind) && (Number(power) || 0) > 0;

/** «На плазменных парах»: SPD и HDW 1, MN −10. */
export function plasmaFumes(value) {
  return (Number(value) || 0) <= 0;
}

/** Едоки: экипаж корпуса × CP/100 + 100 за каждого пассажира-PC. */
export function crewEaters(hullCrew, cp, pcAboard = 0) {
  return Math.round((Number(hullCrew) || 0) * (Number(cp ?? 100) || 0) / 100) + 100 * (Number(pcAboard) || 0);
}

/** Месячный Расход в Грузах: 1 на каждые 5 000 едоков (окр. ▲); впроголодь — половина (окр. ▲). */
export function monthlyConsumption(eaters, halfRations = false) {
  const full = Math.ceil((Number(eaters) || 0) / 5000);
  return halfRations ? Math.ceil(full / 2) : full;
}

/**
 * Месяц пути: еда со складов, потом из трюма; урожай пополняет запасы.
 * @param {object} s
 * @param {number} s.storesCargo   — на пищевых складах, в Грузах
 * @param {number} s.storesMax     — вместимость складов, в Грузах
 * @param {number} s.holdCargo     — провизия в трюме, в Грузах
 * @param {number} s.consumption   — Расход за месяц (уже с учётом впроголодь)
 * @param {number} s.harvest       — урожай за месяц (Harvest X рабочих узлов)
 * @param {boolean} s.halfRations, s.distillery, s.noFood (Убертас: расход 0)
 */
export function provisionsMonth({ storesCargo = 0, storesMax = 0, holdCargo = 0, consumption = 0, harvest = 0,
  halfRations = false, distillery = false, noFood = false } = {}) {
  let stores = Number(storesCargo) || 0, hold = Number(holdCargo) || 0;
  const need = noFood ? 0 : Number(consumption) || 0;
  const fromStores = Math.min(stores, need);
  stores -= fromStores;
  const fromHold = Math.min(hold, need - fromStores);
  hold -= fromHold;
  const short = need - fromStores - fromHold;
  // Урожай — на склады, излишек в трюм.
  const h = Number(harvest) || 0;
  const toStores = Math.min(h, Math.max(0, storesMax - stores));
  stores += toStores; hold += h - toStores;
  // Склады пустели — злосчастье месяца (кроме Голода, он наступает сам).
  const mishap = fromHold > 0 || short > 0 || halfRations;
  return {
    storesCargo: stores, holdCargo: hold, famine: short > 0,
    cmLoss: halfRations ? (distillery ? 1 : 2) : 0,
    mishap
  };
}

/** Голод: каждый день CP −1, CM −2. */
export const famineDaily = days => ({ cp: Number(days) || 0, cm: 2 * (Number(days) || 0) });

/** Злосчастья долгого странствия (МИ выбирает одно в месяц; Голод не выбирают). */
export const VOYAGE_MISHAPS = {
  disease: "Болезнь: тест Medicae(I) (сложность — МИ); провал — CP и CM −1d5.",
  scurvy: "Цинга: если склады пусты, CP −1d5.",
  weariedSpirit: "Утомлённый машинный дух: МИ выбирает узел; тест Tech-Use(I) (+20 в первый месяц без верфи, −10 за каждый следующий), провал — узел Повреждён."
};
/** Модификатор Tech-Use для Утомлённого машинного духа на N-м месяце без верфи. */
export const weariedSpiritMod = months => 20 - 10 * Math.max(0, (Number(months) || 1) - 1);

/** Таблица Боезапаса: что даёт 1 Груз. */
export function ammoPerCargo(wType) {
  if (wType === "torpedo") return { amount: 4, unit: "торпеды" };
  if (wType === "nova") return { amount: 5, unit: "фугасных снарядов" };
  if (wType === "lance") return null;   // питается от двигателя
  return { amount: 50, unit: "зарядов" };
}
/** Заряд плазменного орудия — 2 туна. */
export const PLASMA_PER_CHARGE = 2;

/** Таблица Редкости припасов. */
export const SUPPLY_RARITY = {
  provisionsPoor: { r: -3, cmMonthly: -1 }, provisionsCommon: { r: -1, cmMonthly: 0 },
  provisionsGood: { r: 0, cmMonthly: 1 }, provisionsBest: { r: 1, cmMonthly: 2 },
  plasma: { r: 0 }, mines: { r: 0 }, squadron: { r: 2 }
};
/** Базовые снаряды: R орудия −2. */
export const shellRarity = weaponR => (Number(weaponR) || 0) - 2;

/** Таблица Порта снабжения: [снаряды и мины, плазма, провизия, эскадрильи]; null — «Нет». */
export const SUPPLY_PORTS = {
  forge:      { label: "Мир-кузня, адская кузня", mods: [20, 20, 0, 10] },
  fleetBase:  { label: "База Флота, мир-крепость, рыцарский мир, военная зона", mods: [20, 10, 0, 20] },
  shipyard:   { label: "Крупная судоверфь, мир-улей, промышленный мир", mods: [10, 10, 0, 10] },
  civilised:  { label: "Цивилизованный мир, мир-храм, вассальный мир, кардинальский мир", mods: [0, 0, 10, null] },
  agri:       { label: "Агромир", mods: [-10, 0, 20, null] },
  mining:     { label: "Добывающий мир, станция в глубоком космосе, мир-каменоломня", mods: [0, 10, -10, null] },
  pirate:     { label: "Пиратская станция", mods: [0, 0, -10, null] },
  daemon:     { label: "Демонический мир", mods: [0, 0, -10, null] },
  pleasure:   { label: "Мир удовольствий, мир-кладбище, штрафная колония", mods: [-10, -10, 0, null] },
  frontier:   { label: "Колония или фронтир, захолустная система, пограничный мир, исследовательская станция", mods: [-20, -10, 0, null] },
  feral:      { label: "Дикий или феодальный мир, изолированный мир", mods: [null, null, 0, null] }
};
const PORT_COL = { shells: 0, mines: 0, plasma: 1, provisions: 2, squadron: 3 };

/** Модификатор порта к закупке; null — здесь не купить. */
export function supplyPortMod(port, kind) {
  const row = SUPPLY_PORTS[port];
  if (!row) return 0;
  return row.mods[PORT_COL[kind] ?? 2];
}

/** Трофеи: с уничтоженного корабля 1d5 Грузов (с Системами сбора трофеев — вдвое). */
export const salvageCargoFormula = (salvageSystems = false) => (salvageSystems ? "1d5 * 2" : "1d5");

// ── Перевозки (гл. VIII «Повреждение», «Пассажиры») ─────────────────────────
/** Потеря HI: на 51–00 гибнет 1 LC груза вне грузовых узлов. */
export const cargoLostOnHullHit = d100 => (Number(d100) || 0) >= 51;
/** Каждый Критический эффект, кроме 3, 4 и 7: на 76–00 гибнет ещё 1 LC. */
export const cargoLostOnCrit = (critIndex, d100) => ![3, 4, 7].includes(Number(critIndex)) && (Number(d100) || 0) >= 76;
/** Падение CP: на 76–00 гибнут пассажиры на 1 PC. */
export const passengersLostOnCrewLoss = d100 => (Number(d100) || 0) >= 76;
/** Тест на воровство груза: грузовые узлы дают +20. */
export const theftTestMod = hasCargoNodes => (hasCargoNodes ? 20 : 0);
