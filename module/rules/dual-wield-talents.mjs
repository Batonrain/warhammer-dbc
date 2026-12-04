// module/rules/dual-wield-talents.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ВЕТКА «ДВА ОРУЖИЯ» ЗА ПРЕДЕЛАМИ ПАРНОГО ШТРАФА (wdbc-pb60).
//
//  module/rules/dual-wield.mjs считает ОДНО: сколько стоит бить двумя руками —
//  штраф −20, скидки к нему, одно действие на пару. Шесть Талантов ветки дают
//  не скидку, а своё правило в другом месте конвейера, и до этого модуля все
//  шесть стояли в реестре возможностей с пустым reader: игрок читал их текст и
//  держал эффект в голове.
//
//  Здесь только условия и числа — чистые функции без Foundry и без интерфейса.
//  Кто зовёт и куда подключено:
//
//   • Крестовой Блок — module/combat/defense.mjs: parryProfile суммирует бонусы
//     Парирования ОБОИХ оружий, _performParry прячет кнопку Контратаки.
//   • Мэн-Гош — module/combat/defense.mjs::_performParry (переброс теста
//     Парирования ножом, которым не били в прошлый Ход).
//   • Молотильщик — module/combat/attack.mjs + attack-card.mjs (примечание
//     защищающемуся: успешное Парирование сжигает Успехи и требует второго
//     теста — «неиспользованных Успехов защиты» система не хранит, обнулять
//     нечего, поэтому строка столу, а не расчёт).
//   • Дикарь — module/combat/attack.mjs (+2 Успеха к степени удачной атаки
//     парными когтями) и module/hooks.mjs (переброс одной неудачной в Ход).
//   • Винтовочная Гарда — module/combat/attack.mjs (цель НЕ получает +30/+10
//     на Уклонение от выстрела в рукопашной).
//   • Огонь из Всех Орудий — module/sheets/attack-dialog.mjs (свой выбор
//     режима огня второй руки, по умолчанию Одиночный) + module/combat/
//     attack.mjs и attack-card.mjs (кнопка теста Подавления цели, wdbc-pb60).
//   • Тирантикос (элитный, Чемпион-Терминатор; Sahara 10-2d10-2) —
//     module/sheets/attack/dialog.mjs решает по попаданию первой руки,
//     module/combat/attack.mjs кладёт +2d10 на первое попадание второй.
//     Его же скидка −10 к парному штрафу — в rules/dual-wield.mjs (REDUCTIONS).
//
//  ── Почему проверка «чем вооружён» живёт здесь, а не в каждом месте ────────
//  Все шесть требуют определённой ПАРЫ в руках («две рукопашные с Балансом
//  ≥0», «пара когтей», «рукопашное + винтовка»). Условие книги одно и то же по
//  форме, а мест применения шесть — если размазать проверку по местам, шестая
//  копия неминуемо разойдётся с первой. Руки читаются через rules/hands.mjs
//  (handHeldItems), а не по всему рюкзаку: книга говорит «вооружён», то есть
//  держит, а не носит с собой.
// ════════════════════════════════════════════════════════════════════════════

import { hasRuleFlag } from "./flags.mjs";
import { handHeldItems } from "./hands.mjs";
import { hitSizeOf, itemHasName } from "./predicates.mjs";
import { CAP_TYRANTHIKOS } from "./dual-wield.mjs";

export const CAP_CROSSBLOCK       = "dualWield.core.crossblock";
export const CAP_MAINE_GAUCHE     = "dualWield.core.maineGauche";
export const CAP_POUNDER          = "dualWield.core.pounder";
export const CAP_SAVAGE           = "dualWield.core.savage";
export const CAP_GUN_GUARD        = "dualWield.core.gunGuard";
export const CAP_ALL_GUNS_BLAZING = "dualWield.core.allGunsBlazing";

/** +2 Успеха к успешной атаке парными когтями (Дикарь). */
export const SAVAGE_EXTRA_HITS = 2;

/** На сколько ступеней Размера выше обычного можно Парировать с Крестовым Блоком. */
export const CROSSBLOCK_SIZE_STEPS = 1;

const cls  = w => String(w?.system?.weaponClass ?? "");
const cat  = w => String(w?.system?.meleeCategory ?? "").trim().toLowerCase();
const isMeleeCat = (w, name) => cls(w) === "melee" && cat(w) === String(name).toLowerCase();
const balanceOf  = w => Number.parseInt(w?.system?.balance ?? 0, 10) || 0;

/**
 * Димахер (Гладиатор): «может получать бонусы Талантов группы Два Оружия, даже
 * если вооружён только одним из требуемых Талантом оружий, но только для
 * требуемого оружия». Носителю каждой паре ниже хватает ОДНОГО подходящего
 * оружия в руках; бонус тогда идёт только этому оружию (вторая половина пары —
 * null, у Крестового Блока нечего суммировать — остаётся ступень Размера).
 */
export function dimacherusSolo(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Dimacherus"));
}

/** Пара из подходящих: две — как обычно, одна — только с Димахером (off = null, solo). */
function pairOf(actor, list) {
  if (list.length >= 2) return { main: list[0], off: list[1] };
  if (list.length === 1 && dimacherusSolo(actor)) return { main: list[0], off: null, solo: true };
  return null;
}

/**
 * Что персонаж держит в руках сейчас. Отдельной функцией, чтобы у всех шести
 * Талантов был один ответ на вопрос «вооружён чем» — и чтобы тестам было куда
 * подставить руки, не собирая актора целиком.
 */
export function heldWeapons(actor) {
  return handHeldItems(actor).filter(it => it?.type === "weapon");
}

/**
 * Крестовой Блок: «вооружённый двумя рукопашными оружиями с Балансом не ниже
 * 0». Баланс берётся сырой, БЕЗ модификаций — модификации знает только
 * defense.mjs (getModEffects), и он же уточняет ответ, если надо; условие
 * доступности Таланта книга формулирует по самому оружию.
 *
 * @returns {?{main:object, off:object}} пара, которой блокируем, или null
 */
export function crossblockPair(actor) {
  if (!hasRuleFlag(actor, CAP_CROSSBLOCK)) return null;
  return pairOf(actor, heldWeapons(actor).filter(w => cls(w) === "melee" && balanceOf(w) >= 0));
}

/**
 * Молотильщик: «вооружённый парой топоров, булав, молотов или их комбинацией».
 * Книга перечисляет три категории и разрешает смешивать — значит проверяется
 * принадлежность каждого из двух к набору, а не совпадение категорий.
 */
const POUNDER_CATEGORIES = ["топор", "булава", "молот"];

export function pounderPair(actor) {
  if (!hasRuleFlag(actor, CAP_POUNDER)) return null;
  return pairOf(actor, heldWeapons(actor).filter(w => cls(w) === "melee" && POUNDER_CATEGORIES.includes(cat(w))));
}

/**
 * Мэн-Гош: «вооружённый двумя оружиями, одно из которых нож, и НЕ использовав
 * этот нож для атаки в предыдущий Ход, персонаж может перебрасывать тесты на
 * Парирование этим ножом».
 *
 * Три условия, и все три обязательны: две руки заняты, парируем именно ножом,
 * и этим самым ножом не били в прошлый Ход. Список «чем бил» ведёт
 * rules/turn-flags.mjs — событие боя, а не свойство предмета.
 *
 * @param {object} actor
 * @param {object} parryWeapon оружие, которым сейчас парируют
 * @param {string[]} attackedIds id оружия, которым актор бил в прошлый Ход
 */
export function maineGaucheParryReroll(actor, parryWeapon, attackedIds = []) {
  if (!hasRuleFlag(actor, CAP_MAINE_GAUCHE)) return false;
  if (!isMeleeCat(parryWeapon, "Нож")) return false;
  if (heldWeapons(actor).length < 2 && !dimacherusSolo(actor)) return false;
  return !attackedIds.map(String).includes(String(parryWeapon.id));
}

/** Дикарь: «вооружённый парными когтями». */
export function savagePair(actor) {
  if (!hasRuleFlag(actor, CAP_SAVAGE)) return null;
  return pairOf(actor, heldWeapons(actor).filter(w => isMeleeCat(w, "Когти")));
}

/**
 * Надбавка Успехов к УДАЧНОЙ атаке когтями (Дикарь). Ноль во всех остальных
 * случаях — в том числе когда бьют не когтем из пары, а чем-то ещё: Талант
 * говорит «вооружённый парными когтями… при успешной атаке ИМИ».
 */
export function savageExtraHits(actor, weapon) {
  const pair = savagePair(actor);
  if (!pair || !weapon) return 0;
  const inPair = String(weapon.id) === String(pair.main?.id)
              || String(weapon.id) === String(pair.off?.id);
  return inPair ? SAVAGE_EXTRA_HITS : 0;
}

/** Ключ «раз в Ход» переброса Дикаря (rules/cooldown.mjs). */
export const SAVAGE_REROLL_TURN_FLAG = "savageReroll";

/**
 * Дикарь, первая половина: «может перебрасывать одну неудачную атаку ними в Ход».
 * Предложение переброса на карточке атаки: бьют когтем из пары, тест провален, карточка не переброшена,
 * в этом Ходу Талант ещё не использован. Очко не тратится.
 */
export function savageRerollOffered(actor, { item, isMelee, rv, threshold, rerolled, turnAvailable }) {
  if (!isMelee || rerolled || !turnAvailable) return false;
  if (!(Number(rv) > Number(threshold))) return false;
  return savageExtraHits(actor, item) > 0;
}

/**
 * Винтовочная Гарда: «вооружённый рукопашным оружием с Балансом не ниже −1 и
 * винтовкой, выстрелы из неё в рукопашной не получают бонуса +30 на
 * Избегание».
 *
 * Стреляющее оружие передаётся отдельно: бонус снимается только выстрелам ИЗ
 * той самой винтовки, а не любому выстрелу носителя Таланта. «Винтовка» в
 * данных — стрелковое оружие, не пистолет (тот же критерий, каким Карабин
 * отличается от Винтовки в module/combat/attack.mjs).
 */
export function gunGuardCancelsDodgeBonus(actor, firedWeapon) {
  if (!hasRuleFlag(actor, CAP_GUN_GUARD)) return false;
  if (!firedWeapon || cls(firedWeapon) === "melee" || cls(firedWeapon) === "pistol") return false;
  // Димахер: винтовки в руках хватает — бонус касается только её выстрелов.
  return dimacherusSolo(actor) || heldWeapons(actor).some(w => cls(w) === "melee" && balanceOf(w) >= -1);
}

/** Режимы стрельбы, которые книга считает «очередью» для этого Таланта. */
const BURST_ROF_MODES = new Set(["semi", "full"]);

/**
 * Огонь из Всех Орудий: «делая две атаки короткой/длинной очередью по одной
 * цели, та проходит тест на Подавление+0. Если обе атаки длинной очередью —
 * Подавление−20».
 *
 * До wdbc-pb60 условие не могло сработать в принципе: вторая рука в окне
 * атаки всегда стреляла Одиночным (module/sheets/attack-dialog.mjs жёстко
 * подставлял "single"). Теперь режим второй руки — отдельный выбор в окне,
 * и это правило читает оба режима, которые реально выбрал игрок.
 *
 * @param {object} actor
 * @param {string} mainRofMode режим стрельбы основной руки ("single"/"semi"/"full"/...)
 * @param {string} offRofMode  режим стрельбы неосновной руки
 * @returns {?number} модификатор теста Подавления цели (0 или −20), либо
 *   `null` — Талант не сработал (нет возможности, или хотя бы одна из атак
 *   не очередь): в этом случае обычный тест Подавления не проводится вовсе,
 *   это не то же самое, что модификатор 0.
 */
export function allGunsBlazingMod(actor, mainRofMode, offRofMode) {
  if (!hasRuleFlag(actor, CAP_ALL_GUNS_BLAZING)) return null;
  if (!BURST_ROF_MODES.has(mainRofMode) || !BURST_ROF_MODES.has(offRofMode)) return null;
  return (mainRofMode === "full" && offRofMode === "full") ? -20 : 0;
}

/** Кубы урона Тирантикоса и минимальный Размер цели под них. */
export const TYRANTHIKOS_BONUS_DICE = 2;
export const TYRANTHIKOS_MIN_SIZE   = 2;

/**
 * Тирантикос: «Если он вооружён двумя тяжёлыми оружиями, стреляет из обоих в
 * одну цель Размером 2 и более и попадает из обоих, цель получает +2d10 Dmg от
 * первого попадания второй атаки».
 *
 * Здесь всё, что известно ДО броска второй руки: Талант, обе тяжёлые, Размер
 * цели и попала ли первая рука. Последнее условие — «попала и вторая» — знает
 * только сам бросок (combat/attack.mjs кладёт кубы лишь при попадании), туда
 * и уходит ответ. «В одну цель» выполняется построением: обе руки окна атаки
 * бьют первую выбранную цель (game.user.targets[0]).
 *
 * Размер — hitSizeOf, а не sizeOf: у Орды «в расчёте атак по ней» книга
 * (стр. 30) считает Размер по Магнитуде, это расчёт атаки по ней.
 *
 * @param {object} actor
 * @param {object} main оружие основной руки
 * @param {object} off  оружие второй руки
 * @param {?object} target актор цели
 * @param {boolean} firstHit попала ли основная рука
 * @returns {number} сколько d10 добавить к первому попаданию второй руки (0 — нисколько)
 */
export function tyranthikosSecondAttackDice(actor, main, off, target, firstHit) {
  if (!firstHit || !target) return 0;
  if (cls(main) !== "heavy" || cls(off) !== "heavy") return 0;
  if (hitSizeOf(target) < TYRANTHIKOS_MIN_SIZE) return 0;
  if (!hasRuleFlag(actor, CAP_TYRANTHIKOS)) return 0;
  return TYRANTHIKOS_BONUS_DICE;
}

// ── Тирантикос: связь карточки второй руки с карточкой первой ────────────────
// Окно атаки решает про +2d10 один раз — до броска второй руки (выше). Но
// первую руку можно перебросить за Очко Судьбы / +10 / Огневую Точку уже ПОСЛЕ
// броска второй: переброс создаёт НОВУЮ карточку первой руки, а условие
// «попадает из обоих» к тому времени могло и появиться (промах стал попаданием),
// и пропасть (попадание стало промахом). Поэтому обе карточки пары несут общий
// dualPairId (опции атаки, они переезжают на карточку-перебросок сами), первая —
// dualHand "main", вторая — "off"; вторая ещё и tyranthikosEligible (всё, что
// книга требует кроме попадания первой). Попала ли первая рука СЕЙЧАС — берётся
// по самой свежей её карточке (firstHandHitNow), на каждом броске второй руки
// (combat/attack.mjs) и по кнопке «Пересчитать Тирантикос» на её карточке
// (module/hooks.mjs → recalcPlan).

export const DUAL_HAND_MAIN = "main";
export const DUAL_HAND_OFF  = "off";

/**
 * Попала ли основная рука пары в её последней карточке (переброс = новая карточка).
 * @param {Iterable<object>} messages сообщения чата (game.messages)
 * @param {string} pairId общий идентификатор пары рук
 * @returns {?boolean} null — карточки первой руки нет (чат почищен), решать нечем
 */
export function firstHandHitNow(messages, pairId) {
  if (!pairId) return null;
  let latest = null;
  for (const m of messages ?? []) {
    const atk = m?.flags?.["warhammer-dbc"]?.attack;
    if (atk?.opts?.dualPairId !== pairId || atk.opts.dualHand !== DUAL_HAND_MAIN) continue;
    // Равные метки времени (переброс в ту же миллисекунду) — побеждает более поздняя в порядке чата.
    if (!latest || (Number(m.timestamp) || 0) >= (Number(latest.timestamp) || 0)) latest = m;
  }
  return latest ? !!latest.flags["warhammer-dbc"].attack.hit : null;
}

/**
 * Сколько кубов Тирантикоса положить второй руке сейчас.
 * @param {object} p
 * @param {number} p.eligible  кубы, которые дала бы первая рука-попадание (окно атаки, TYRANTHIKOS_BONUS_DICE или 0)
 * @param {?boolean} p.firstHit попала ли первая рука сейчас (firstHandHitNow); null — неизвестно
 * @param {number} p.fallback  то, что окно решило при броске (если чат первой руки не найден)
 */
export function tyranthikosDiceNow({ eligible, firstHit, fallback = 0 }) {
  if (!(eligible > 0)) return Math.max(0, Number(fallback) || 0);
  if (firstHit == null) return Math.max(0, Number(fallback) || 0);
  return firstHit ? eligible : 0;
}

/**
 * Что делать по кнопке «Пересчитать Тирантикос» на карточке второй руки.
 * @returns {{change:boolean, dice:number}} change — карточку стоит перебросить заново
 *   (урон на ней пересчитается), dice — сколько кубов будет после пересчёта
 */
export function tyranthikosRecalcPlan({ eligible, applied, firstHit }) {
  const dice = tyranthikosDiceNow({ eligible, firstHit, fallback: applied });
  return { change: dice !== (Number(applied) || 0), dice };
}
