// module/rules/character/movement.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ДВИЖЕНИЕ ЛИСТА: итоговый Размер, SPD и его разбор по слагаемым, Полудвижение,
//  Бег, Натиск, Перевес инвентаря и штрафы выключенной брони (wdbc-neez).
//
//  Второй раздел, вынесенный из prepareCharacterDerived. Он самый связанный из
//  всех: принимает три накопителя, собранных проходами по предметам выше
//  (вклад Черт в Размер — отдельно тот, что двигает SPD, и тот, что не двигает,
//  — плюс прямую прибавку к скорости). Именно поэтому «один проход по
//  предметам» и «разбиение по разделам» тянут в разные стороны (wdbc-uvap):
//  единый проход эти накопители и создаёт.
// ════════════════════════════════════════════════════════════════════════════

import { calcMovement } from "../movement.mjs";
import { uselessCount } from "../useless-limbs.mjs";
import { isZeroedByLoss } from "../char-loss.mjs";
import { inventoryOverloadTier } from "../encumbrance.mjs";
import { disabledArmourOverloadTier, disabledArmourWeight } from "../../combat/armor-mods.mjs";
import { hasRuleFlag } from "../flags.mjs";
import { critSpdEffect } from "../crit-penalties.mjs";
import { SURE_TREAD, sureTreadMovementCap } from "../squat-traits.mjs";
import { flightSpeedOf } from "../flight-speed.mjs";
import { alacrityFlightSpd } from "../wild-psyker-talents.mjs";
import { hasSpeedTalent, speedTalentDistances } from "../speed-talents.mjs";
import { speedMultiplierTraitsOf, speedMultipliersFor } from "../speed-multipliers.mjs";
import { mechRollData } from "../mech-formula.mjs";
import { VAST_SIZE_FLAG, vastSizeBonus } from "../strange-invulnerability.mjs";
import { wearsActivePowerArmour, manifestedGift } from "../predicates.mjs";
import { quadrupedMultiplier } from "../quadruped.mjs";
import { amorphousSpd, AMORPHOUS_SPD_CAP, AMORPHOUS_SIZE_CAP, amorphousSizeShiftOf } from "../amorphous.mjs";
import { frameSizeShift } from "../tech-assassin.mjs";
import { coilsSpeedBonus } from "../electropriest.mjs";
import { frameSpeedMod } from "../frames.mjs";
import { heavyBodyLimitsRun, heavyBodyMovementCap, heavyBodyOf } from "../heavy-body.mjs";

// Высоты «в воздухе» — те же, что combat/movement-actions.mjs::IN_FLIGHT_ALTITUDES
// (отсюда тот модуль не импортируется: он тянет интерфейс и Foundry).
const IN_FLIGHT = new Set(["ground", "low", "high"]);

/**
 * @param {object} actor   актор — для предметов и флагов
 * @param {object} system  system актора, правится на месте
 * @param {object} deps
 * @param {object} deps.chars             готовые характеристики
 * @param {number} deps.agBonus           бонус Ловкости
 * @param {number} deps.traitSizeMod      вклад Черт в Размер (двигает SPD)
 * @param {number} deps.traitSizeModNoSpd вклад в Размер БЕЗ влияния на SPD
 * @param {number} deps.traitSpeedMod     прямая прибавка к SPD от Черт/имплантов
 */
export function prepareMovementDerived(actor, system, { chars, agBonus, traitSizeMod,
                                                        traitSizeModNoSpd, traitSpeedMod: walkSpeedMod }) {
  // Гипотермия (книга стр. 353): A.b вдвое меньше (окр. вверх) — и для SPD. Эффект Черты
  // делит Бонус в фазе final, уже после этого расчёта (combat/hypothermia.mjs), — делим здесь.
  const hasHypothermia = [...(actor?.items ?? [])].some(i => i?.flags?.["warhammer-dbc"]?.hypothermia);
  if (hasHypothermia) agBonus = Math.ceil((Number(agBonus) || 0) / 2);
  // ── Движение (авторасчёт) ─────────────────────────────────────────────
  // 0 = Человек; трейт Размера сдвигает SPD (прямой мод). Трейт «Size/Hulking»
  // выдаётся как embedded ActiveEffect с ключом system.sizeMod, фаза "initial"
  // (см. packs-src/traits) — на этом месте он уже применён (Foundry вызывает
  // applyActiveEffects("initial") ДО prepareDerivedData), поэтому traitSizeMod
  // (легаси-петля выше, которая нарочно пропускает migratedEffect-предметы,
  // чтобы не посчитать их дважды) складывается С этим значением, а не
  // затирает его — иначе SPD/Инициатива персонажа с расовым Размером считались
  // бы без него, при этом бейдж «Размер» на листе показывал бы верное число
  // (было найдено на живых данных: sizeMod=1, sizeTotal=0 у всех Астартес).
  let sizeMod = traitSizeMod + (Number(system.sizeMod) || 0);
  // system.sizeModNoSpd — ActiveEffect-ключ Конструктора (kind:"characteristic",
  // charKey:"sizeNoSpd", см. apps/mechanics.mjs) для источников Размера, что
  // намеренно НЕ двигают SPD. Складывается с тем, что уже мог записать
  // легаси-эффект тем же ключом (тот же приём, что traitSizeMod/sizeMod выше).
  const sizeModNoSpd = traitSizeModNoSpd + (Number(system.sizeModNoSpd) || 0);
  let size = (system.size ?? 0) + sizeMod;
  // Силовая Броня (стр. 233): «Увеличивает Размер персонажа до 1 (если он не
  // больше изначально)» — потолок СНИЗУ, а не надбавка: персонаж Размером 2+
  // (напр. Астартес) не уменьшается, Размером 0/−1 поднимается ровно до 1.
  // Входит в `size` (а не в sizeModNoSpd) — двигает SPD, как и вклад Черт
  // выше: громоздкий доспех увеличивает шаг не только на бумаге.
  if (wearsActivePowerArmour(actor)) size = Math.max(size, 1);
  system.sizeMod   = sizeMod;          // вклад Черт в Размер (двигает SPD)
  system.sizeModNoSpd = sizeModNoSpd;  // вклад в Размер БЕЗ влияния на SPD
  system.sizeTotal = size + sizeModNoSpd; // итоговый Размер (база + оба вклада)
  // Странная Неуязвимость, 7 «Необъятный» (wdbc-1rno.24): пока персонаж держит
  // пойманного Захватом, его Размер — на 1 выше Размера атакующего (флаг ставит
  // combat/grapple.mjs при автозахвате). Размер без SPD — как у Amorphous
  // («не влияет на его SPD»), поэтому только в итог, не в size для calcMovement.
  system.sizeTotal += vastSizeBonus(system.sizeTotal,
    actor?.flags?.["warhammer-dbc"]?.[VAST_SIZE_FLAG] ?? actor?.getFlag?.("warhammer-dbc", VAST_SIZE_FLAG),
    !!system.conditions?.grappling);
  // Аморфный: смена Размера раз в Ход (apps/amorphous-size.mjs) — только в итог, SPD не трогает.
  if (hasRuleFlag(actor, AMORPHOUS_SIZE_CAP)) system.sizeTotal += amorphousSizeShiftOf(actor);
  // Тех Ассасин: жало Скорпиона −1, одна голова (Модульная Автономия) −2 — только в итог, SPD не трогает.
  system.sizeTotal += frameSizeShift(actor);
  const stance  = system.meleeStance || "standard";

  let { spd, halfMove, move, charge, run } = calcMovement(agBonus, size);
  // Полёт (Черты Flyer (X) / Hoverer (X), core.json «Трейты»): «используя SPD X
  // вместо своей обычной скорости, игнорируя модификаторы Размера». Пока
  // персонаж в воздухе (высота не «не летит», combat/movement-actions.mjs),
  // база — X; X формулой (Гарпия: A.b×2) считается от текущих Бонусов
  // (rules/flight-speed.mjs). Надбавки ходьбы (Черты «+SPD пешком» вроде
  // Digitigrade, kind:"movement") к полёту не прибавляются — книга заменяет
  // скорость целиком; штрафы Перевеса/Piercing ниже действуют как обычно.
  // Дар Одержимого «Крылья» (DoomBC 129-132): «Flyer (A.b×2)» — пока демон
  // проявлен, тот же Flyer, только без предмета-Черты (combat/movement-actions.mjs
  // открывает ему полёт тем же гейтом). Из двух скоростей полёта берётся бóльшая.
  const wingsSpd = manifestedGift(actor, "Крылья") ? agBonus * 2 : null;
  const traitFlightSpd = IN_FLIGHT.has(system.movement?.altitude)
    ? alacrityFlightSpd(actor, flightSpeedOf(actor?.items ?? [], mechRollData(actor))) : null;
  const flightSpd = !IN_FLIGHT.has(system.movement?.altitude) ? null
    : (wingsSpd !== null && (traitFlightSpd === null || wingsSpd > traitFlightSpd)) ? wingsSpd : traitFlightSpd;
  if (flightSpd !== null) {
    spd = flightSpd;
    halfMove = spd;  move = spd * 2;  charge = spd * 3;  run = spd * 6;
  }
  // Снимок базового SPD (Ag.b + Размер, до модификаторов) — для breakdown
  // ниже (wdbc-zbiz), тем же приёмом, что charTotalTooltip у характеристик.
  const spdBase = spd;

  // Бонус к базовой скорости (SPD) от Черт/имплантов/талантов/психосил, плюс
  // system.movement.spdBonus — входное поле для kind:"movement" (Конструктор,
  // цель "SPD"), ставится ActiveEffect'ом в фазе "initial" (см. mechanics.mjs),
  // т.е. уже на месте к этому моменту расчёта.
  const spdBonus = flightSpd !== null ? 0 : (Number(system.movement.spdBonus) || 0);
  // Катушки Электрожреца без одежды: +заряд к SPD пешком (rules/electropriest.mjs).
  // Фрейм Ремесленника: −1 SPD всеми методами передвижения, полёт тоже (rules/frames.mjs).
  const traitSpeedMod = (flightSpd !== null ? 0 : walkSpeedMod + coilsSpeedBonus(actor)) + frameSpeedMod(actor);
  // Перевес выключенной силовой брони (стр. 233) — SPD −1 с тира 1 и выше;
  // остальные последствия каскада (штраф теста, только Полное действие на
  // движение, Беспомощность) — не расчёт, а игровое событие, выведены
  // read-only на лист (system.disabledArmourOverload) для ручного учёта,
  // не блокируются здесь. См. wdbc-rdd.
  const overload = disabledArmourOverloadTier(actor, disabledArmourWeight(actor));
  system.disabledArmourOverload = overload;
  const overloadSpdMod = overload?.spdMod || 0;
  // Перевес ОБЩЕГО инвентаря (стр. 27, wdbc-2l3x) — независимый источник от
  // перевеса выключенной силовой брони выше (может действовать одновременно,
  // не смешиваются): «носит больше Ношения, но меньше Подъёма» → SPD −1 и
  // −10 на движения/атаки (штраф теста подключён в combat/defense.mjs и
  // sheets/actor-sheet.mjs, не здесь — тут только вклад в SPD).
  const inventoryOverload = inventoryOverloadTier(actor);
  system.inventoryOverload = inventoryOverload;
  const inventoryOverloadSpdMod = inventoryOverload?.spdMod || 0;
  // Свойство оружия Piercing (wdbc-plsf): снаряд в ране торса/ноги — плоский
  // −1 SPD, пока не извлечён (не складывается за несколько таких ран —
  // книга не описывает накопление, см. combat/damage.mjs, где рана ставится).
  const pw = system.piercingWounds || {};
  const piercingSpdMod = (pw.body || pw.leftLeg || pw.rightLeg) ? -1 : 0;
  if (traitSpeedMod || spdBonus || overloadSpdMod || inventoryOverloadSpdMod || piercingSpdMod) {
    spd = Math.max(0.5, spd + traitSpeedMod + spdBonus + overloadSpdMod + inventoryOverloadSpdMod + piercingSpdMod);
    halfMove = spd;  move = spd * 2;  charge = spd * 3;  run = spd * 6;
  }

  // Четвероногий (X): «удваивает свой SPD» — весь итоговый SPD вместе с надбавками
  // (решение владельца 13.11.2026); рейтинг 1 в режиме «прямоходящий» не удваивает
  // (rules/quadruped.mjs). В полёте скорость целиком заменена Flyer/Hoverer — не множится.
  const quadMult = flightSpd !== null ? 1 : quadrupedMultiplier(actor);
  let quadExtra = 0;     // прибавка от множителя — строка разбора SPD (сумма слагаемых = halfMove)
  if (quadMult !== 1) {
    quadExtra = spd * (quadMult - 1);
    spd = spd * quadMult;
    halfMove = spd;  move = spd * 2;  charge = spd * 3;  run = spd * 6;
  }

  // Аморфный: «вдвое (окр. вверх) уменьшает SPD пешком» — после Четвероногого и
  // надбавок, до Стойки и Поваленного. В полёте SPD задан Flyer/Hoverer — не делится.
  let amorphousDelta = 0;
  if (flightSpd === null && hasRuleFlag(actor, AMORPHOUS_SPD_CAP)) {
    const halved = amorphousSpd(spd);
    amorphousDelta = halved - spd;
    spd = halved;
    halfMove = spd;  move = spd * 2;  charge = spd * 3;  run = spd * 6;
  }

  // Пружинящая стойка: SPD −2 для движения
  // springDelta — сколько Стойка реально сняла (с упором в 0,5 может быть меньше 2):
  // Отскок считает «+2» от настоящего SPD, а не от зажатого (combat/recoil-pool.mjs).
  let springDelta = 0;
  if (stance === "springing") {
    const spdMod = Math.max(0.5, spd - 2);
    springDelta = spdMod - spd;
    halfMove = spdMod;
    move     = spdMod * 2;
    charge   = spdMod * 3;
    run      = spdMod * 6;
  }

  // Повален (стр. 30-31, wdbc-r5o7.2): SPD вдвое — применяется к уже
  // посчитанным halfMove/move/charge/run (после Стойки и прочих модов
  // выше, а не к сырому spd — итог тот же за счёт линейности, но так
  // работает независимо от того, что ещё поменяло эти четыре числа).
  // «Нельзя Бег и Натиск» — отдельный запрет в combat/movement-actions.mjs
  // (declareCharge/declareRun), не про число.
  if (system.conditions?.prone) {
    halfMove = Math.max(0.5, halfMove / 2);
    move     = Math.max(0.5, move / 2);
    charge   = Math.max(0.5, charge / 2);
    run      = Math.max(0.5, run / 2);
  }

  // Потеря стоп/ног (стр. 30-31, wdbc-r5o7.5): «SPD уменьшена вдвое (окр.
  // вниз)» — округление именно вниз (Math.floor), а не обычное ÷2 Поваленного.
  // Округление вниз НЕ отменяет общий книжный пол «Минимум SPD — 0.5» (стр.
  // 28, тот же порог, что у Поваленного строками выше и у блока spd-модов
  // повыше): без Math.max(0.5, …) деление уже клампнутых Math.max(0.5,…)
  // чисел Поваленного могло уйти в 0 при том, что «Полное» тем же проходом
  // оставалось 1 и больше (wdbc-2gn, находка 2: Ag.b 3, Повален, одна стопа
  // → halfMove = floor(1.5/2) = 0 при move = floor(3/2) = 1 — Полудвижение
  // строго МЕНЬШЕ половины Полного, хотя книга такого не описывает, и
  // подсказка «Минимум SPD» такое расхождение не подсвечивала, потому что
  // expectedHalfMove ниже считался той же формулой без пола). Одна потерянная
  // стопа/нога уже даёт полный штраф — книга не говорит «за каждую», считаем
  // булево (есть хоть одна — эффект применён), не по счётчику count. Без
  // ОБЕИХ ног — «не может ходить» вообще, это сильнее деления и обнуляет
  // Движение целиком (см. lostLegsCount ниже); Уклонение при потере ног —
  // отдельно, combat/defense.mjs.
  //
  // wdbc-x1nz.2.91 («Раны и Урон», стр. 43): вдвое с округлением вниз режется
  // сам SPD (= Полушаг), а Полное/Натиск/Бег выводятся из него ×2/×3/×6 —
  // раньше floor брался от каждого производного числа отдельно, и при SPD 3
  // выходило 1/3/4/9 вместо книжных 1/2/3/6. К этому месту все четыре числа
  // уже согласованы (halfMove = текущий SPD после модов, Стойки, Поваленного),
  // поэтому новый SPD берём из halfMove. Пол 0.5 — тот же книжный минимум.
  // Бесполезная нога (wdbc-x1nz.2.99) — пока не вылечена, как потерянная.
  const uselessLegs   = uselessCount(system, "leg");
  const lostFeetOrLeg = !!(system.conditions?.lostFeet || system.conditions?.lostLegs) || uselessLegs > 0;
  const bothLegsLost  = (Number(system.conditions?.lostLegsCount) || 0) + uselessLegs >= 2;
  // Нулевая Ловкость от урона — «Парализован» (wdbc-x1nz.2.83): не двигается.
  const paralyzed     = isZeroedByLoss(system, "ag");
  if (bothLegsLost || paralyzed) {
    halfMove = 0; move = 0; charge = 0; run = 0;
  } else if (lostFeetOrLeg) {
    const halvedSpd = Math.max(0.5, Math.floor(halfMove / 2));
    halfMove = halvedSpd;
    move     = halvedSpd * 2;
    charge   = halvedSpd * 3;
    run      = halvedSpd * 6;
  }

  // Скорость после Критического Эффекта (core-14 п.8, rules/crit-penalties.mjs):
  // «SPD уменьшена вдвое (окр.▼)», «SPD уменьшается до 1», «уменьшает SPD на 1» —
  // тем же приёмом, что потеря ноги: режется SPD (= Полушаг), остальное ×2/×3/×6.
  if (halfMove > 0) {
    const cs = critSpdEffect(actor);
    let spd = halfMove;
    if (cs.one) spd = Math.min(spd, 1);
    if (cs.half) spd = Math.max(0.5, Math.floor(spd / 2));
    if (cs.minus) spd = Math.max(0.5, spd - cs.minus);
    if (spd !== halfMove) { halfMove = spd; move = spd * 2; charge = spd * 3; run = spd * 6; }
  }

  // Надёжная Поступь (Скват): «не может двигаться пешком более 3×SPD в Ход»
  // — Бег не длиннее Натиска (rules/squat-traits.mjs). После всех делений
  // выше: потолок только опускает, поднять урезанное Поваленным он не может.
  const sureTread = hasRuleFlag(actor, SURE_TREAD);
  if (sureTread) ({ halfMove, move, charge, run } = sureTreadMovementCap({ halfMove, move, charge, run }));

  // Текущий SPD (после Размера, Перевеса, Стойки, Поваленного, потери ног) — ДО множителей Черт ниже.
  // Разбор SPD и подсказки листа сверяются с ним, а не с Полудвижением, которое множитель может поднять.
  const spdNow = halfMove;
  // Множители дальности от Черт (rules/speed-multipliers.mjs): Почитатели Танца, Акробатическое
  // Мастерство, Разящее Представление задают дистанции Движения СВОИМИ множителями SPD. Лучший
  // множитель каждой дистанции против таблицы SPD×1/2/3/6; до Спринта и Запредельной Скорости,
  // чтобы Спринт удвоил уже умноженный Бег (Акробатическое Мастерство: ×28).
  const multTraits = sureTread ? [] : speedMultiplierTraitsOf(actor);
  if (multTraits.length) {
    const mult = speedMultipliersFor(actor);
    if (mult.half)   halfMove = Math.max(halfMove, spdNow * mult.half);
    if (mult.move)   move     = Math.max(move,     spdNow * mult.move);
    if (mult.charge) charge   = Math.max(charge,   spdNow * mult.charge);
    if (mult.run)    run      = Math.max(run,      spdNow * mult.run);
  }

  // Таланты Скорости (rules/speed-talents.mjs): Запредельная Скорость — Натиск
  // на дистанцию Бега; Спринт — Полное Движение на дистанцию Натиска и Бег на
  // двойную дистанцию (sprintRun; сам run не удваивается — «в отношении других
  // механик»). Надёжная Поступь Сквата («не более 3×SPD пешком») сильнее обоих.
  let sprintRun = 0;
  if (!sureTread) {
    ({ move, charge, sprintRun } = speedTalentDistances({ move, charge, run }, {
      preternatural: hasSpeedTalent(actor, "preternaturalSpeed"),
      sprint:        hasSpeedTalent(actor, "sprint")
    }));
  }
  // Тяжёлое тело (rules/heavy-body.mjs): Тело Из Плотеметалла — Натиск и Бег не дальше Полного
  // Движения (Расчленитель в режиме ближнего боя снимает); Громыхающий Гигант — не дальше SPD×3.
  const heavyBody = flightSpd === null && heavyBodyLimitsRun(actor);
  const heavyBodyDef = heavyBody ? heavyBodyOf(actor) : null;
  if (heavyBody) ({ halfMove, move, charge, run } = heavyBodyMovementCap({ halfMove, move, charge, run, spd: spdNow }, heavyBodyDef));
  // Гипотермия (стр. 353): движение за Ход не больше 2×SPD — от уже уменьшенного SPD
  // (QA 25.12: потолок, записанный в Черту при выдаче, брал SPD до деления).
  if (hasHypothermia) { charge = Math.min(charge, spdNow * 2); run = Math.min(run, spdNow * 2); sprintRun = Math.min(sprintRun, spdNow * 2); }

  system.movement.halfMove = halfMove;
  // Не в схеме (производное): текущий SPD без множителей Черт — для подсказок листа (нарративная
  // скорость, Карабканье), где Полудвижение с множителем дало бы завышенное число.
  system.movement.spdNow = spdNow;
  // Не в схеме (производное): поправка Пружинящей Стойки к SPD движения (0 или до −2).
  system.movement.springDelta = springDelta;
  system.movement.move     = move;
  system.movement.charge   = charge;
  system.movement.run      = run;
  // Не в схеме (производное, как spdBreakdown ниже): дальность Бега Спринтом.
  system.movement.sprintRun = sprintRun;
  // Откуда число (wdbc-zbiz): те же слагаемые, что складываются выше —
  // Черты/импланты, Конструктор (kind:"movement"), Перевес брони, Piercing,
  // Пружинящая Стойка. Полушаг = SPD×1, поэтому его breakdown суммируется в
  // halfMove без остатка (Полное/Натиск/Бег — те же слагаемые, ×2/3/6).
  const spdBreakdown = [flightSpd !== null
    ? { label: "Полёт", value: spdBase, note: "SPD X Черты Flyer/Hoverer, без Размера" }
    : { label: "База", value: spdBase, note: "Ag.b + Размер" }];
  if (traitSpeedMod)           spdBreakdown.push({ label: "Черты/импланты",              value: traitSpeedMod });
  if (spdBonus)                spdBreakdown.push({ label: "Механика (Конструктор)",      value: spdBonus });
  if (overloadSpdMod)          spdBreakdown.push({ label: "Перевес выключенной брони",   value: overloadSpdMod });
  if (inventoryOverloadSpdMod) spdBreakdown.push({ label: "Перевес инвентаря",           value: inventoryOverloadSpdMod });
  if (piercingSpdMod)          spdBreakdown.push({ label: "Piercing (снаряд в ране)",     value: piercingSpdMod });
  if (quadExtra)               spdBreakdown.push({ label: "Четвероногий (SPD ×2)",        value: quadExtra, note: "удваивает весь SPD вместе с надбавками" });
  if (amorphousDelta)          spdBreakdown.push({ label: "Аморфный (SPD ÷2, вверх)",      value: amorphousDelta });
  if (stance === "springing")  spdBreakdown.push({ label: "Пружинящая Стойка",           value: -2 });
  // Минимум SPD — 0.5 (стр. 28): сумма слагаемых может уйти в минус, порог
  // это ловит раньше breakdown. Повален не складывается, а делит пополам —
  // считаем ожидаемое ДО сравнения с halfMove, иначе halfMove≠sum срабатывал
  // бы всегда при Поваленном, даже без реального клампа по минимуму.
  const spdRawSum = spdBreakdown.reduce((s, b) => s + b.value, 0);
  let expectedHalfMove = spdRawSum;
  if (system.conditions?.prone) {
    spdBreakdown.push({ label: "Повален", value: null, halved: true });
    expectedHalfMove /= 2;
  }
  if (paralyzed) {
    spdBreakdown.push({ label: "Парализован (Ловкость 0)", value: null, immobile: true });
    expectedHalfMove = 0;
  } else if (bothLegsLost) {
    spdBreakdown.push({ label: uselessLegs ? "Обе ноги потеряны/бесполезны" : "Потеря обеих ног", value: null, immobile: true });
    expectedHalfMove = 0;
  } else if (lostFeetOrLeg) {
    spdBreakdown.push({ label: uselessLegs ? "Потеря стопы/ноги или нога бесполезна" : "Потеря стопы/ноги", value: null, halvedFloor: true });
    expectedHalfMove = Math.floor(expectedHalfMove / 2);
  }
  if (multTraits.length) {
    spdBreakdown.push({ label: `Множители Черт: ${multTraits.map(t => t.label).join(", ")}`, value: null, info: true, note: "дистанции Движения — SPD × множитель Черты" });
  }
  if (expectedHalfMove !== spdNow) spdBreakdown.push({ label: "Минимум SPD", value: null, floor: 0.5 });
  if (sureTread) spdBreakdown.push({ label: "Надёжная Поступь: Бег (пешком ≤3×SPD)", value: null, cap: run });
  if (heavyBody) spdBreakdown.push({ label: heavyBodyDef?.cap === "spd3" ? "Громыхающий Гигант: движение не больше SPD×3 в Ход" : "Тяжёлое тело: Натиск и Бег (не дальше Полного Движения)", value: null, cap: charge });
  system.movement.spdBreakdown = spdBreakdown;

}
