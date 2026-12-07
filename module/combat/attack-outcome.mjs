// module/combat/attack-outcome.mjs
//
// Фаза 6 конвейера (docs/architecture-plan.md, этап 2) — последствия попадания:
// сколько раз попали, куда, сколько Пробития и по какой формуле бросается урон.
//
// Здесь только правила книги и ни одной глобали Foundry: ни броска, ни чата, ни
// документов. Поэтому фаза проверяется тестом без заглушки
// (test/combat/attack-outcome.test.mjs), а _executeAttackRoll остаётся
// оркестратором — он бросает кубы и собирает карточку из этих чисел.

import { JOINT_AIM_LOCATIONS } from "../rules/joint-hits.mjs";
import { HEART_LOCATION } from "../rules/pact-traits.mjs";
import { HIT_LOCATIONS }                          from "../constants/combat.mjs";
import { reverseD100 }                            from "../rules/reroll-pick.mjs";
import { resolveCharFormula }                     from "../helpers/utils.mjs";
import { applyDamageDiceMods }                    from "./weapon-properties.mjs";
import { testOutcome }                            from "../rules/roll-outcome.mjs";

/**
 * Исход попадания атаки — всё, что решает «попал ли», кроме самого d100.
 *
 * Распыление (стр. 168): «Оно попадает автоматически» — броска НА ПОПАДАНИЕ у
 * Spray нет вовсе. Поток накрывает всех в конусе 30°, а отменяет попадание уже
 * сама цель тестом A+0 (кнопка «Тест на отмену» в карточке, wdbc-p06s) — до
 * этой функции огнемёт мог промазать обычным провалом BS, чего книга не знает.
 * Степень при этом ровно 1, как у Локуса Неизбежности: она нужна только счёту
 * попаданий очереди (hitCount ниже), а по книге поток бьёт каждую цель один
 * раз, независимо от того, что выпало на d100.
 *
 * Рукопашной это не касается: Spray — стрелковое свойство (cat: "ranged"),
 * и у гипотетического рукопашного профиля с ним броска не отменяем.
 *
 * @param {number}  rv                результат d100
 * @param {number}  threshold         порог теста
 * @param {boolean} [isMelee]
 * @param {object}  [wp]              свёрнутые свойства оружия (aggregateAuto)
 * @param {boolean} [forceHit]        авто-успех «минимум 1 Успех» (Беспомощная цель)
 * @param {boolean} [forceFail]       авто-провал независимо от броска (Длань
 *   Кхорна, wdbc-1rno: «стрелковые атаки этой рукой автоматически
 *   проваливаются» — d100 всё равно катается выше по конвейеру, но исход
 *   отсюда не берётся вовсе, той же формой, что и forceHit).
 * @param {number}  [fixedSuccessDeg] РОВНО столько Успехов (Локус Неизбежности)
 * @returns {{success: boolean, deg: number, auto: string}} auto — почему исход
 *   не от броска: "spray" | "fixed" | "forceFail" | "" (карточка печатает это игроку).
 */
export function attackHitOutcome({ rv, threshold, isMelee = false, wp = {},
                                   forceHit = false, forceFail = false, fixedSuccessDeg = null, crit = null } = {}) {
  if (fixedSuccessDeg != null) return { success: true, deg: fixedSuccessDeg, auto: "fixed" };
  if (forceFail)               return { success: false, deg: 1, auto: "forceFail" };
  if (!isMelee && wp?.spray)   return { success: true, deg: 1, auto: "spray" };
  return { ...testOutcome(rv, threshold, { autoSuccess: !!forceHit, crit }), auto: "" };
}

/** Подписи режимов стрельбы в карточке. */
const ROF_LABELS = {
  single:      "Одиночный",
  semi:        "Полуавтомат",
  full:        "Автоматический",
  suppression: "Подавление"
};

/** Куда смотрит Избирательная атака (стр. 35). Сторону конечности и место
 *  Сочленения выбирает атакующий (rules/joint-hits.mjs): «Рука»/«Нога» без
 *  стороны — правая, как у брони (damage.mjs::LOCATION_TO_ARMOR). */
const AIM_LOCATIONS = {
  torso: "Торс", leg: "Нога", arm: "Рука", legL: "Л. Нога", armL: "Л. Рука",
  head: "Голова", eye: "Глаз (Голова)",
  // Лицо (−30) у цели в шлеме Open (пачка Г п.13): голова, но AP шлема Open не действует.
  face: "Лицо (Голова)", heart: HEART_LOCATION, ...JOINT_AIM_LOCATIONS
};

/**
 * Число попаданий и подпись режима.
 *
 * Очередь (стр. 35): короткая (semi) — одно попадание за каждый НЕЧЁТНЫЙ Успех
 * (1, 3, 5…) до потолка RoF; длинная (full) — одно попадание за КАЖДЫЙ Успех,
 * тоже до потолка RoF (не половины). Рукопашная даёт одно попадание, если его
 * не умножили Стремительная, Молниеносная или Мульти-удар (стр. 169).
 *
 * Мульти-удар (X) считает ТОЙ ЖЕ формулой, что и Стремительная атака — доп.
 * попадание за каждый нечётный Успех после первого (3, 5, 7…) — но с потолком
 * в собственный рейтинг X. Раньше код прибавлял весь рейтинг сразу, независимо
 * от числа Успехов на попадание: оружие с Мульти-ударом(4) било вчетверо даже
 * на голом успехе (deg=1), хотя по книге на deg=1 доп. попаданий не бывает.
 *
 * @returns {{count: number, label: string}}
 */
export function hitCount({ hit, isMelee, rofMode, deg, wp, sys = {}, isSwift = false, isLightning = false, wsBonus = 0 }) {
  // Без режима огня (граната с RoF «–», Sahara task-8925) — это бросок, а не рукопашная.
  const label = isMelee ? "Рукопашная" : (ROF_LABELS[rofMode] ?? "Бросок");
  if (!hit) return { count: 0, label };

  if (isMelee) {
    let count = 1;
    // Быстрая (стр. 14): попадание за каждый НЕЧЁТНЫЙ Успех; Молниеносная —
    // за КАЖДЫЙ. Обе — до потолка WS.b атакующего (тексты обоих Талантов,
    // module/constants/combat.mjs). wsBonus 0 — данных нет, потолок не режем.
    if (isSwift)     count = Math.ceil(deg / 2);
    if (isLightning) count = deg;
    if ((isSwift || isLightning) && wsBonus > 0) count = Math.max(1, Math.min(count, wsBonus));
    if (wp.multiStrikeRating > 0)
      count = Math.max(count, Math.min(wp.multiStrikeRating, Math.ceil(deg / 2)));
    return { count, label };
  }

  let count = 0;
  switch (rofMode) {
    case "single":      count = 1; break;
    case "semi":        count = Math.min(Math.ceil(deg / 2), sys.rof_semi); break;
    case "full":        count = Math.min(deg, sys.rof_full); break;
    case "suppression": count = 0; break;
  }
  // Шторм (X) — попадания и потолок RoF умножаются на X; Спаренное/Квад — +1 при успехе.
  if (wp.extraHits === "storm")                          count *= (wp.stormRating || 2);
  // Спаренное: +1 — только когда оба броска залпа успешны (wp.twinBothHit, combat/attack.mjs);
  // пути без залпа (не задано) — как раньше.
  else if (wp.extraHits === "twinLinked" && count > 0 && wp.twinBothHit !== false && !wp.twinSeparate) count += 1;
  return { count, label };
}

/**
 * Число попаданий Психострельбы по её подтипу (стр. 290).
 *
 * Снаряд, Взрыв и Дыхание бьют один раз; Обстрел — как короткая очередь, по
 * одному попаданию за нечётный Успех; Шторм — как длинная, по одному за каждый.
 * Подтип живёт в system.shootSubtype, а тип силы при этом обычно «Атака»:
 * «Атака · Психический Шторм · Стрельба» — это её теги из книги, и привязывать
 * счёт к powerType нельзя, иначе Шторм считался бы одним попаданием.
 *
 * @returns {{count: number, label: string}} label пуст, если подтип не бьёт очередью
 */
export function psychicHitCount(shootSubtype, deg) {
  const d = Math.max(1, Number(deg) || 1);
  switch (shootSubtype) {
    case "barrage": return { count: Math.max(1, Math.ceil(d / 2)), label: "Психический Обстрел" };
    case "storm":   return { count: Math.max(1, d),                label: "Психический Шторм" };
    default:        return { count: 1, label: "" };
  }
}

/**
 * Место попадания: бросок читается задом наперёд (23 → 32). `shift` — сдвиг от
 * Таланта или Черты «сдвинуть место попадания» (±A.b).
 *
 * Избирательная атака место не бросает, а называет: там игрок уже выбрал куда.
 *
 * @returns {{locRoll: number, label: string}}
 */
export function hitLocation({ rv, hit, shift = 0, aimTarget = null }) {
  const reversed = reverseD100(Number(rv));   // 100 остаётся 100 — Левая Нога
  const locRoll  = Math.min(Math.max(reversed + (Number(shift) || 0), 1), 100);

  // Взрывное «под цель» (underfoot) часть тела не называет: взрыв накрывает
  // область, и место попадания каждому бросается обычным порядком.
  if (aimTarget?.value && aimTarget.value !== "underfoot")
    return { locRoll, label: AIM_LOCATIONS[aimTarget.value] ?? "Торс" };
  if (!hit)             return { locRoll, label: "Торс" };

  const loc = HIT_LOCATIONS.find(l => locRoll >= l.min && locRoll <= l.max);
  return { locRoll, label: loc?.label ?? "Торс" };
}

/**
 * Место конкретного попадания из очереди: у техники первое и второе идут в
 * названную часть, остальные в Корпус; у существа множественные (третье и
 * дальше) сходятся в Торс.
 */
export function locationForHit(index, { label, hitsCount, targetIsVehicle = false, vehiclePart = null, aimedCount = 2 }) {
  // aimedCount — сколько первых попаданий идут в выбранное место (2; Крещендо — ½A.b▲).
  const n = Math.max(2, Number(aimedCount) || 2);
  if (targetIsVehicle) return index < n ? vehiclePart : "Корпус";
  return (hitsCount > 1 && index >= n) ? "Торс" : label;
}

/**
 * Бонус Силы в рукопашной: Могучее ×2, Сдержанное — ноль (стр. 168).
 * `sbHalf` — хват, у которого S.b в расчёте урона считается как ½ (Обратный):
 * половина берётся от того, что иначе ушло бы в урон, и округляется вверх.
 */
export function meleeStrengthBonus({ sb, wp, sbHalf = false }) {
  let bonus = sb;
  if (wp.mightySB)    bonus = sb * 2;
  if (wp.containedSB) bonus = 0;
  return sbHalf ? Math.ceil(bonus / 2) : bonus;
}

/**
 * Пробитие атаки. `base` — Пробитие оружия со всеми плоскими прибавками
 * (боеприпас, модификации, выключение, качество): их сложение правилом не
 * является. Здесь — то, что правилом является:
 *
 *   Бритвенно острое — ×2 от трёх Степеней Успеха;
 *   Мельта           — ×2 в упор;
 *   Максимальный     — +2;
 *   полоса дальности и Психосиловое — после удвоений.
 */
export function attackPenetration({ base, wp, hit, deg, shortRange = false, maximal = false, band = null, forceBonus = 0 }) {
  let pen = base;
  if (wp.razorSharp && hit && deg >= 3) pen *= 2;
  if (wp.meltaShort && shortRange)      pen *= 2;
  if (maximal)                          pen += 2;
  if (wp.prismaAtMax)                   pen += 4;
  if (band?.pen)                        pen += Number(band.pen) || 0;
  return pen + forceBonus;
}

/**
 * Формула броска урона.
 *
 * Тип урона, попавший в поле формулы («1d10+4 R»), отбрасывается: иначе бросок
 * падает на букве. Дальше подставляются бонусы характеристик (S.b, W.b) и
 * применяются модификаторы кубов — Рвущее (лишний куб, оставить лучший) и
 * Проверенное (минимум на кубе).
 */
export function damageFormulaFor({ damage, flatBonus = 0, chars = {}, corruptionBonus = 0, wp, isMelee = false }) {
  // «1d5+X» (Укус): тип без пробела после «+» — отбрасываем вместе с плюсом.
  const rawDmg  = String(damage || "")
    .replace(/\s*\+\s*[REIXРЕИ]\s*$/i, "")
    .replace(/\s+[REIXРЕИ](?:\([^)]*\))?\s*$/i, "").trim();
  const baseDmg = rawDmg || (isMelee ? "" : "1d10");

  const formula = flatBonus !== 0
    ? (baseDmg ? `${baseDmg} + ${flatBonus}` : `${flatBonus}`)
    : (baseDmg || "0");

  return applyDamageDiceMods(resolveCharFormula(formula, chars, corruptionBonus), wp);
}

/**
 * Добавочные кубы урона: Меткое по Степеням Успеха на одиночном выстреле,
 * Рассеивание в упор, Максимальный режим, полоса дальности и боеприпас
 * (стр. 203: Фарос и Осирис — «+1 кубик урона»).
 *
 * Эти кубы не вызывают Экстремальный урон — их бросает отдельный Roll.
 */
export function bonusDamageDice({ wp, rofMode, hit, deg, shortRange = false, pointBlank = false, meleeShot = false, maximal = false, band = null, ammoDice = 0, aimed = false,
                                   confinedSpace = false, damageType = "", meleeTypeBonusDie = false }) {
  let dice = 0;
  // «При одиночных выстрелах С Прицеливанием» (стр. 166) — без Прицеливания
  // (aimed=false) Меткое не даёт этих кубов вовсе, только удвоение бонуса
  // Прицеливания к порогу (attack-dialog.mjs) — оно неприменимо без aimed.
  if (wp.accurate && rofMode === "single" && hit && aimed) {
    // Sniper Assassin/Снайпер-Убийца (wdbc-1rno.2, rules/unseen-talents.mjs):
    // «до 4-х доп. кубиков вместо обычных 2-х (на 3, 5, 7 и 9 Успехов)» —
    // тот же Accurate-порог, только продлённая лестница. wp.sniperAssassin
    // ставит attack.mjs (не пак-свойство — персональная надбавка Таланта).
    if (wp.sniperAssassin) {
      if (deg >= 9)      dice += 4;
      else if (deg >= 7) dice += 3;
      else if (deg >= 5) dice += 2;
      else if (deg >= 3) dice += 1;
    } else {
      if (deg >= 5)      dice += 2;
      else if (deg >= 3) dice += 1;
    }
  }
  // Разброс: +1d10 только для выстрелов в Упор и в рукопашной (+10 к попаданию — на
  // короткой и ближе, это галочка окна атаки).
  if (wp.scatter && (pointBlank || meleeShot)) dice += 1;
  // Воскблок (боеприпас, core стр. 171): «дополнительный кубик Scatter и на Короткой дистанции (как в Упор)».
  else if (wp.scatter && wp.waxblock && shortRange) dice += 1;
  if (maximal)                  dice += 1;
  if (wp.prismaAtMax)           dice += 1;
  // Quiet Elimination / Тихое Устранение (wdbc-1rno.3): «+1 куб урона»
  // отдельным броском — тот же приём, что у остальных строк этого блока
  // (не влияет на Экстремальный урон, см. заголовок функции).
  if (wp.quietEliminationBonus) dice += 1;
  if (band?.dice)               dice += Number(band.dice) || 0;
  // Тесное помещение (стр. 36, wdbc-x1nz.2.63): взрывы, наносящие X Dmg
  // (damageType "blast"), получают +1d10 урона. Радиус ×1.5 — отдельно, в
  // attack.mjs, там же, где известен реальный blastRating для шаблона.
  if (confinedSpace && wp.blastRating > 0 && damageType === "blast") dice += 1;
  // Молот/Топор по лежащей/у стены цели (core.json, «Типы Рукопашного
  // Оружия») — считает attack.mjs (нужны meleeCategory и статус цели), сюда
  // приходит уже готовым булевым флагом, тем же приёмом, что confinedSpace.
  if (meleeTypeBonusDie) dice += 1;
  return dice + (Number(ammoDice) || 0);
}
