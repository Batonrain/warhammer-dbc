// module/rules/ship.mjs
// ════════════════════════════════════════════════════════════════════════════
//  АГРЕГАЦИЯ КОРАБЛЯ — бюджеты Энергии/Пространства/Очков и эфф. характеристики.
//  Узлы — вложенные Предметы типа "component"; Корпус — отдельный тип
//  "shipHull" (задаёт SPC/P.Gen/HI/характеристики/поворот/WC), выбирается
//  пикером в шапке листа (sheets/hull-picker.mjs), а не узлом среди прочих —
//  на корабле он всегда один (apps/ship-hull.mjs). Вызывается из
//  documents/actor.mjs (_prepareShipData) — сам вынесенный из монолита
//  prepareDerivedData (wdbc-yo4n).
// ════════════════════════════════════════════════════════════════════════════

import { shipQualityMods, clampQuality } from "../constants/ship-quality.mjs";
import { parseWeaponCapacity, SHIP_WEAPON_ARCS, WC_ORDER } from "../constants/ship.mjs";
import { SHIP_PROPERTIES } from "../constants/ship-properties.mjs";
import { armourBySide, shipFaction } from "./ship-armour.mjs";
import { crewPenalties } from "./ship-crew.mjs";
import { environmentMods } from "./ship-phenomena.mjs";
import { hdwLoadMod } from "./ship-travel.mjs";
import { plasmaTankMax, plasmaFumes, unpoweredByFumes, crewEaters, monthlyConsumption } from "./ship-supplies.mjs";
import { powerModeProps, hasSlowRotting, powerReserveSpeed, shieldsAvailable, POWER_GUN_AIMER } from "./ship-power.mjs";
import { crossedThresholds, DAEMON_SHIP_DP, SHIP_DEFILEMENT_THRESHOLDS } from "../constants/ship-corruption.mjs";

/**
 * Производные данные корабля. Мутирует system.derived, а также
 * system.qualityMods узлов/Корпуса (нужны листу узла/Корпуса для отображения).
 *
 * @param {object[]} items  предметы актора (this.items)
 * @param {object}   system system актора (мутируется)
 */
export function prepareShipDerived(items, system, { powerReserve = false, environment = null } = {}) {
  const comps = items.filter(i => i.type === "component");
  const hullItem = items.find(i => i.type === "shipHull") || null;
  let powerUsed = 0, powerExtra = 0, spaceUsed = 0, spSpent = 0;
  let moraleMaxBonus = 0, crewMaxBonus = 0, shipAimer = 0;
  let lcBonus = 0, pcBonus = 0;
  // Агрегаты свойств: модификаторы потерь экипажа, обороны, ремонта, DP, скрытности.
  let cmLossMod = 0, cpLossMod = 0, boardingDef = 0, repairHiBonus = 0;
  let dpReduce = 0, dpFloor = 0, dpExtra = 0, silentRun = 0, augurVs = 0;
  let suppliesBonus = 0, harvest = 0;
  // Ship-wide боевые директивы (wdbc-qhwb): не про один выстрел, а про весь
  // корабль целиком — таран, урон определённых типов узлов, орбитальный удар.
  const ramDice = [];
  const devastatingByType = {};
  let orbitalStrike = 0, advShields = 0;
  const mods = { speed: 0, manoeuvrability: 0, detection: 0, voidShields: 0, armour: 0, turretRating: 0, hdw: 0, hullIntegrity: 0 };
  // Armored (±X; сторона) — только своей стороне брони, не общему ARM.
  const sideMods = { prow: 0, sides: 0, stern: 0, dorsal: 0, keel: 0 };

  // Применение авто-свойств узла (Aspects) к производным значениям корабля.
  const applyAuto = (props, isWeapon) => {
    for (const p of (Array.isArray(props) ? props : [])) {
      const a = SHIP_PROPERTIES[p.key]?.auto;
      if (!a) continue;
      const r = Number(p.rating) || 0;
      if (a.charKey === "armour" && sideMods[p.side] !== undefined) { sideMods[p.side] += (a.per || 0) * r; continue; }
      if (a.charKey && mods[a.charKey] !== undefined) mods[a.charKey] += (a.per || 0) * r;
      if (a.powerGenPer) powerExtra      += a.powerGenPer * r;
      if (a.hiPer)       mods.hullIntegrity += a.hiPer * r;
      if (a.moralePer)   moraleMaxBonus  += a.moralePer * r;
      if (a.crewPer)     crewMaxBonus    += a.crewPer * r;
      if (a.aimer && !isWeapon) shipAimer += r; // на не-орудии Aimer — всем орудиям
      if (a.cmLossPer)      cmLossMod     += a.cmLossPer * r;
      if (a.cpLossPer)      cpLossMod     += a.cpLossPer * r;
      if (a.boardingDefPer) boardingDef   += a.boardingDefPer * r;
      if (a.repairHiPer)    repairHiBonus += a.repairHiPer * r;
      if (a.dpReducePer)    dpReduce      += a.dpReducePer * r;
      if (a.dpFloor)        dpFloor        = Math.max(dpFloor, Number(p.rating2) || 0);
      if (a.dpExtraPer)     dpExtra       += a.dpExtraPer * r;
      if (a.silentRunPer)   silentRun     += a.silentRunPer * r;
      if (a.augurVsPer)     augurVs       += a.augurVsPer * (Number(p.rating2) || 0);
      // Запас провианта (Книга Пустоты v4): склады на 6 ± X месяцев, Свойства складываются.
      if (a.suppliesPer)    suppliesBonus += a.suppliesPer * r;
      // Урожай (Harvest X): Грузов провизии в месяц; применяется только у рабочих узлов.
      if (a.harvestPer)     harvest       += a.harvestPer * r;
      // Смертельный Таран: X — формула кубика (rating), не число; копим строки,
      // катаются отдельно при резолве тарана (_resolveRam).
      if (a.ramDicePer && p.rating) ramDice.push(String(p.rating));
      // Разрушительное: +X к урону ВСЕХ узлов типа Y (rating2 — код wType).
      if (a.devastatingPer && p.rating2) devastatingByType[p.rating2] = (devastatingByType[p.rating2] || 0) + r;
      // Орбитальный Удар: бонус BS по планетарным целям, источник — любой узел
      // (сканер/мостик), не обязательно оружие.
      if (a.orbitalStrikePer) orbitalStrike += r;
      // Книга Пустоты v4 (V2-2): Грузоподъёмность/Пассажировместимость узла,
      // Продвинутые щиты (только при работающих щитах — см. ниже), составные
      // Свойства (Loadz uv Boyz даёт Tempered Flesh (+1)).
      if (a.lcPer)        lcBonus   += a.lcPer * r;
      if (a.pcPer)        pcBonus   += a.pcPer * r;
      if (a.advShieldsPer) advShields += a.advShieldsPer * r;
      if (a.grants)       applyAuto(a.grants, isWeapon);
    }
  };

  // Корпус — не узел (не в comps): свои SP/качество и авто-свойства считаем отдельно.
  if (hullItem) {
    const hs = hullItem.system;
    const qm = shipQualityMods(hs);
    hs.qualityMods = qm;                                  // для листа Корпуса
    spSpent += (Number(hs.sp) || 0) + qm.sp;
    applyAuto(hs.shipProps, false);
  }

  // Предыстория и машинный дух (Книга Пустоты v4) действуют как Свойства Корпуса.
  applyAuto(system.history?.shipProps, false);
  applyAuto(system.spirit?.shipProps, false);

  // Плазменный бак (гл. VIII «Плазма»): пустой — «на плазменных парах»: SPD и HDW 1, MN −10,
  // энергия не вырабатывается, узлы-потребители Обесточены, бонусы узлов отключены (минусы остаются).
  const plasmaMax = plasmaTankMax(system.shipType, hullItem?.system.hullClass);
  const plasmaNow = system.plasma?.value == null ? plasmaMax : Math.min(Number(system.plasma.value) || 0, plasmaMax);
  const fumes = !!hullItem && (Number(hullItem.system.chars?.speed) || 0) > 0 && plasmaFumes(plasmaNow);

  for (const it of comps) {
    const s = it.system;
    // Признак для листа: узел обесточен пустым баком (не хранится, считается заново).
    s.unpowered = unpoweredByFumes(fumes, s.kind, s.power);
    // Качество узла меняет энергию, пространство, цену и профиль орудия.
    const qm = shipQualityMods(s);
    s.qualityMods = qm;                                   // для листа узла
    spSpent += (Number(s.sp) || 0) + qm.sp;
    lcBonus += Number(s.lcBonus) || 0;   // грузоподъёмность от грузовых узлов
    pcBonus += Number(s.pcBonus) || 0;   // пассажировместимость от пассажирских узлов
    // Узел не работает, если помечен damaged ИЛИ его статус не «невредим»
    // (обесточен/повреждён/уничтожен — таблица повреждений).
    const dmg = !!s.damaged || (s.status && s.status !== "intact");
    const p   = clampQuality(s.power, qm.power);  // >0 потребляет, <0 вырабатывает
    if (!dmg && !fumes) { if (p > 0) powerUsed += p; else powerExtra += -p; }
    // Внешние узлы — снаружи корпуса, пространства не занимают.
    if (!s.external) spaceUsed += clampQuality(s.space, qm.space);
    if (!dmg && fumes) {
      if (s.modChar && mods[s.modChar] !== undefined && Number(s.modValue) < 0) mods[s.modChar] += Number(s.modValue);
    } else if (!dmg) {
      if (s.modChar && mods[s.modChar] !== undefined) mods[s.modChar] += Number(s.modValue) || 0;
      applyAuto(s.shipProps, s.kind === "weapon");
    }
  }

  // Распределение энергии (гл. V): режим действует как Свойства корабля.
  const slowRotting = hasSlowRotting(system);
  const hasShields = (Number(hullItem?.system.chars?.voidShields) || 0) + mods.voidShields > 0;
  const power = powerModeProps(system.powerMode, { hasShields, slowRotting, fumes });
  applyAuto(power.props, false);
  const powerGun = power.mode === "guns" ? comps.find(c => c.id === system.powerGun && c.system.kind === "weapon") : null;

  const hb = hullItem?.system.hull  || {};
  const hc = hullItem?.system.chars || {};
  const powerGen = fumes ? 0 : (Number(hb.powerGen) || 0) + powerExtra;
  const spaceMax = Number(hb.spaceMax) || 0;
  // Бюджет Очков Корабля задаётся вручную (поле «Очки Корабля (макс.)» в Записях).
  const spBudget = Number(system.spMax) || 0;
  // Запас мощности (вариант правила, настройка мира); «Медленный и гниющий» SPD не поднимает.
  if (powerReserve && !slowRotting) mods.speed += powerReserveSpeed(powerGen - powerUsed, powerGen);
  // Экипаж (гл. VI) и полуразрушенность (гл. V): HI 0 или CP ≤ 20 — MN −10, DT −10, SPD вдвое.
  const crew = crewPenalties(system.crew?.population, system.crew?.morale);
  // Полуразрушен по Прочности, только если её ведут (записан максимум): у корабля,
  // собранного до V5-11, текущая Прочность могла остаться 0 по умолчанию.
  const hiMax = (Number(hb.hullIntegrity) || 0) + mods.hullIntegrity;
  const hiTracked = hiMax > 0 && (Number(system.hullIntegrity?.max) || 0) > 0;
  const crippled = (hiTracked && (Number(system.hullIntegrity?.value) || 0) <= 0) || crew.crippled;
  mods.manoeuvrability += crew.mn + (crippled ? -10 : 0);
  mods.detection       += crew.dt + (crippled ? -10 : 0);
  // Феномены и буксировка (гл. VIII): штраф авгурам, Maneuverable (−30) с целью на буксире.
  const env = environmentMods(environment);
  mods.detection += env.dt;
  mods.manoeuvrability += env.mn;
  silentRun += env.silentRun;
  if (fumes) mods.manoeuvrability -= 10;
  const halveSpd = v => [crippled, crew.spdHalf].reduce((s, on) => (on ? Math.ceil(s / 2) : s), v);
  const cv = (k) => (Number(hc[k]) || 0) + mods[k];
  // Продвинутые щиты без работающего узла щитов не действуют.
  if (advShields && cv("voidShields") > 0) mods.voidShields += Math.max(advShields, -cv("voidShields"));

  // ── Грузы и пассажиры ──
  // Базовая LC = полный SPC корабля; узлы добавляют LC. Базовая PC = 1 за каждую
  // полную десятку SPC; пассажирские узлы добавляют PC.
  // LC у груза — объём ОДНОЙ единицы; занятый трюм = объём × количество.
  // Груз для обслуживания корабля (shipSupply) трюм не занимает.
  const cargoItems = items.filter(i => i.type === "cargo");
  let lcUsed = 0, lcSupply = 0, cargoValue = 0, cargoUnits = 0;
  for (const c of cargoItems) {
    const vol = (Number(c.system.lc) || 0) * (Number(c.system.quantity) || 0);
    cargoUnits += Number(c.system.quantity) || 0;
    cargoValue += (Number(c.system.price) || 0) * (Number(c.system.quantity) || 0);
    if (c.system.shipSupply) lcSupply += vol; else lcUsed += vol;
  }
  const lcBase   = spaceMax;
  const lcMax    = lcBase + lcBonus;
  const pcBase   = Math.floor(spaceMax / 10);
  const pcMax    = pcBase + pcBonus;
  const pcAboard = Number(system.passengersAboard) || 0;
  // Каждое занятое БАЗОВОЕ место пассажира даёт Weak Spirit (1): чужаки на
  // борту давят на мораль. Места от пассажирских узлов этого не делают.
  const pcWeakSpirit = Math.min(pcAboard, pcBase);

  // ── Запасы путешествия ──
  // Базово хватает на полгода; Travel Supplies (±X) меняет срок на X месяцев.
  const supMax  = Math.max(0, 6 + suppliesBonus);
  const supNow  = Math.min(Number(system.supplies?.value ?? supMax) || 0, supMax);

  // ── Осквернение (DP) ──
  // ── Орудийная оснащённость (WC): слоты по позициям и их занятость ──
  const wcMax  = parseWeaponCapacity(hb.weaponCapacity || "");
  const wcUsed = { prow: 0, dorsal: 0, port: 0, star: 0, keel: 0 };
  let wcUnassigned = 0;
  for (const it of comps) {
    if (it.system.kind !== "weapon") continue;
    if (it.system.weapon?.wType === "bay") continue;   // ангар — не орудие
    const a = it.system.weapon?.arc;
    if (wcUsed[a] !== undefined) wcUsed[a]++; else wcUnassigned++;
  }
  const wcPositions = WC_ORDER
    .map(k => ({ key: k, label: SHIP_WEAPON_ARCS[k], used: wcUsed[k], max: wcMax[k], over: wcUsed[k] > wcMax[k] }))
    .filter(p => p.max > 0 || p.used > 0);
  const wcOver = wcPositions.some(p => p.over) || (wcUnassigned > 0);

  const dp        = Number(system.defilement) || 0;
  const crossed   = crossedThresholds(dp);
  const isDaemon  = dp >= DAEMON_SHIP_DP;
  // Weak Spirit (5) за каждый пересечённый порог — если экипаж не хаоситы.
  const weakSpiritDp = system.crewIsChaos ? 0 : crossed.length;
  const nextThr   = SHIP_DEFILEMENT_THRESHOLDS.find(t => dp < t.dp);

  system.derived = {
    hasHull:  !!hullItem,
    hullName: hullItem?.name || "",
    power: { generated: powerGen, used: powerUsed, free: powerGen - powerUsed, fumes },
    space: { max: spaceMax, used: spaceUsed, free: spaceMax - spaceUsed },
    sp:    { budget: spBudget, spent: spSpent, free: spBudget - spSpent },
    chars: {
      speed: fumes ? 1 : halveSpd(cv("speed")), manoeuvrability: cv("manoeuvrability"), detection: cv("detection"),
      // Поднятые сейчас щиты: половина после схлопывания, минус погашенные попадания.
      voidShields: shieldsAvailable(cv("voidShields"), { down: !!system.voidShieldsDown, half: !!system.shieldsHalf, spent: system.shieldsSpent }),
      armour: cv("armour"), turretRating: cv("turretRating"),
      // Крейсерский ход (Книга Пустоты v4, гл. VIII): ⌈SPD/2⌉ + 3 + Thrust. Число из
      // таблицы Корпуса уже включает его Thrust, поэтому само в расчёт не идёт.
      // Станция (SPD 0, Книга Пустоты v4, гл. XVI) не ходит — HDW у неё нет.
      hdw: fumes ? 1 : hullItem && cv("speed") > 0 ? Math.ceil(cv("speed") / 2) + 3 + mods.hdw : 0
    },
    plasma: { value: plasmaNow, max: plasmaMax, fumes, pct: Math.round((plasmaNow / plasmaMax) * 100) },
    armourSides: armourBySide(cv("armour"), { faction: shipFaction([system.origin, ...items.filter(i => i.type === "faction").map(i => i.name)]), shipType: system.shipType, mods: sideMods }),
    voidShieldsBase: cv("voidShields"),
    voidShieldsDown: !!system.voidShieldsDown,
    powerMode: power.mode, powerBlocked: power.blocked,
    powerGun: powerGun?.id || "", powerGunAimer: powerGun ? POWER_GUN_AIMER : 0,
    hullIntegrityMax: (Number(hb.hullIntegrity) || 0) + mods.hullIntegrity,
    // Полуразрушен: Прочность на нуле. Перегруз: не сходится любой из бюджетов.
    crippled, environment: env,
    // Штрафы экипажа к тестам (BS Стрельбы, Command, задачи команды) — подставляются в диалоги.
    crew,
    overBudget: (powerGen - powerUsed < 0) || (spaceMax - spaceUsed < 0) || (spBudget - spSpent < 0),
    turnArc:        hb.turnArc || "—",
    weaponCapacity: hb.weaponCapacity || "—",
    wc: { positions: wcPositions, over: wcOver, unassigned: wcUnassigned },
    componentCount: comps.length,
    moraleMaxBonus, crewMaxBonus, aimer: shipAimer,
    lc: {
      base: lcBase, bonus: lcBonus, max: lcMax, used: lcUsed, free: lcMax - lcUsed,
      supply: lcSupply, over: lcUsed > lcMax,
      hdwMod: hdwLoadMod(lcUsed, lcMax),   // Таблица Загрузки (гл. VIII): к HDW в перелёте
      pct: lcMax > 0 ? Math.min(100, Math.round((lcUsed / lcMax) * 100)) : 0,
      value: cargoValue, units: cargoUnits, entries: cargoItems.length
    },
    pc: {
      base: pcBase, bonus: pcBonus, max: pcMax, aboard: pcAboard, free: pcMax - pcAboard,
      over: pcAboard > pcMax, weakSpirit: pcWeakSpirit,
      pct: pcMax > 0 ? Math.min(100, Math.round((pcAboard / pcMax) * 100)) : 0
    },
    supplies: {
      value: supNow, max: supMax, custom: suppliesBonus !== 0,
      pct: supMax > 0 ? Math.min(100, Math.round((supNow / supMax) * 100)) : 0,
      low: supNow <= 1, empty: supNow <= 0,
      // Провиант (гл. VIII): Расход — Грузов в месяц на 5 000 едоков; склады меряются месяцами Расхода полного экипажа.
      fullConsumption: monthlyConsumption(crewEaters(hb.crew, 100, pcAboard)),
      consumption: monthlyConsumption(crewEaters(hb.crew, system.crew?.population, pcAboard)),
      harvest
    },
    // Итоговые модификаторы потерь экипажа: DP и пассажиры добавляют Weak Spirit.
    crewMods: {
      cmLoss: cmLossMod + (weakSpiritDp * 5) + pcWeakSpirit,
      cpLoss: cpLossMod, boardingDef, repairHiBonus, silentRun, augurVs
    },
    dpMods: { reduce: dpReduce, floor: dpFloor, extra: dpExtra },
    // Ship-wide боевые директивы (wdbc-qhwb) — см. комментарий у объявления выше.
    ramDice, devastatingByType, orbitalStrike,
    defilement: {
      value: dp, crossed: crossed.length, levels: crossed.map(t => t.name),
      weakSpirit: weakSpiritDp, isDaemon, nextDp: nextThr?.dp || null
    }
  };
}
