// module/combat/weapon-properties.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  ДВИЖОК АВТОМАТИЗАЦИИ ОСОБЫХ СВОЙСТВ ОРУЖИЯ
//  Читает system.weaponProps[] оружия, сопоставляет с реестром WEAPON_PROPERTIES
//  и предоставляет помощники для диалога атаки, броска, урона и защиты.
// ─────────────────────────────────────────────────────────────────────────────

import { FIRE_DANCE_BURN_MOD } from "../rules/fire-dance.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { hasAbility } from "../rules/ability-by-key.mjs";
import { esc } from "../helpers/utils.mjs";
import { mechFormulaTotalSafe } from "../rules/mech-formula.mjs";
import { isEndlessLinger, lingerModeOf } from "../regions/linger-special.mjs";

/**
 * Иммунитет к свойству оружия (wdbc-plsf): capability
 * `weaponPropertyImmunity.<key>`, где key — ключ свойства из WEAPON_PROPERTIES
 * (corrosive/crippling/piercing/haywire — совпадает с targetEffect.kind; для
 * flame/toxic/shocking/snare — ключ САМОГО свойства, не накладываемого им
 * состояния: см. data-wp-key на кнопках эффектов и damage.mjs).
 *
 * Второй, условный вариант — `weaponPropertyImmunityInRage.<key>` — даёт
 * иммунитет ТОЛЬКО пока актор в Ярости (system.inRage, простой тумблер —
 * полная механика Ярости не реализована). Отдельное пространство имён, а не
 * общий `when`-гейт Конструктора: Дар Кхорна «Purity of Wrath» — единственный
 * известный на 30.08.2026 источник такого условного иммунитета, заводить
 * ради него новый универсальный тип условия Конструктора избыточно.
 *
 * deflagrate/melta (wdbc-nquc, Керамит) — третий случай использования этой же
 * функции: ключи не гасят побочный эффект попадания (как восемь выше) и не
 * весь урон целиком (как blast/spray), а числовую надбавку самого свойства —
 * доп. кубик Выгорания и удвоение Пробития Мельты в упор. Оба запекаются
 * прямо в бросок атаки, поэтому читаются в combat/attack.mjs, а не в
 * combat/damage.mjs::applyDamageToActor, где проверяются остальные ключи
 * этого пространства имён.
 */
const LEGACY_IMMUNITY_TRAITS = { haywire: ["Warp Talon Suit", "Fleshmetal Body", "Broken Chains"] };

export function hasWeaponPropertyImmunity(actor, propKey) {
  if (hasRuleFlag(actor, `weaponPropertyImmunity.${propKey}`)) return true;
  // Черты Элитных Архетипов, чей ключ лёг в старые файлы пака: копия, взятая
  // до этого, опознаётся по имени (приёмка #581).
  if ((LEGACY_IMMUNITY_TRAITS[propKey] ?? []).some(name => hasAbility(actor, "", name, "trait"))) return true;
  if (actor?.system?.inRage && hasRuleFlag(actor, `weaponPropertyImmunityInRage.${propKey}`)) return true;
  return false;
}

/** Разрешает массив записей {key,rating,rating2} в список с .def из реестра. */
export function resolveWeaponPropsList(list) {
  return (list ?? [])
    .map(p => ({ ...p, def: WEAPON_PROPERTIES[p.key] }))
    .filter(p => p.def);
}

/** Разрешает system.weaponProps[] оружия (без учёта модификаций). */
export function resolveWeaponProps(item) {
  return resolveWeaponPropsList(item?.system?.weaponProps);
}

/**
 * Резолвит rating/rating2 свойства оружия, когда это формула-строка с «PR»
 * (wdbc-lui3): у психосил рейтинг часто завязан на эПР — «Blast (2×PR)»,
 * «Devastating (2×PR)», «Linger (PR)» — а не на константу, как у обычного
 * оружия. У обычного оружия rating всегда уже число — Number(rating)||0 тогда
 * не меняет поведение.
 *
 * wdbc-kifa — три дальнейших книжных случая, найденных при переносе
 * weaponProps (wdbc-lui3), которых чистая PR-формула не покрывала:
 *
 * 1. «СУ» (Степень(и) Успеха психотеста, книжное «Успехи» — Devastating Rain:
 *    «Blast((PR+Успехи)×3)») — известна только после броска (deg в
 *    psychic.mjs::executePsychotest), подставляется здесь ЛОКАЛЬНО, до общего
 *    парсера: это разовое боевое число, а не общий концепт формул Конструктора
 *    (mech-formula.mjs), поэтому не заведено там как ключ. БЕЗ \b: кириллица
 *    не входит в \w, поэтому «\bСУ\b» не сработал бы вовсе —
 *    "(PR+СУ)".replace(/\bСУ\b/, …) не матчится ни разу (буквы по обе стороны
 *    от «С»/«У» тоже вне \w, границы слова между ними нет).
 * 2. Cor.b (Infernal Gaze: «Felling(Cor.b)») — не текстовая замена, а
 *    настоящий rollData для общего парсера mech-formula.mjs: тот уже умеет
 *    «X.b» → короткий ключ → подстановка (mechRollData(actor) даёт «cor»).
 *    ЛОКАЛЬНО «PR» больше не подставляется — вместо этого rollData.pr несёт
 *    prValue и резолвится тем же встроенным путём, что и «cor» (mech-formula.
 *    mjs уже знает короткий ключ «pr»), не отдельным regex-ом, как раньше.
 * 3. Дайс-формула вместо числа (Flame «2d10», Arc «7/2d10+PR» и т.п.) —
 *    mechFormulaTotalSafe такое не разбирает («d» вне SAFE_REST) и раньше
 *    молча схлопывала в 0 — не просто недостающая фича, а тихая порча данных
 *    для ЛЮБОГО будущего дайс-рейтинга психосилы. buildTargetEffectButtons/
 *    hooks.mjs::_applyWeaponPropEffect кормят такой rating прямо в
 *    `new Roll(dmgFormula)` (см. `te.damageFromRating`), а не в arithmetic-
 *    парсер — значит дайс-паттерн нужно вернуть КАК СТРОКУ, до прогона через
 *    mechFormulaTotalSafe, не после. Оставшийся внутри строки «PR» (Arc
 *    «7/2d10+PR», Toxic/Haywire override, wdbc-cy4z) подставляется текстовой
 *    заменой \bPR\b — тем же приёмом, что и основная формула урона психосилы
 *    (psychic.mjs::executePsychotest, `atk.damage.replace(/\bPR\b/gi, ...)`),
 *    а не через rollData: `new Roll()` в buildTargetEffectButtons/hooks.mjs не
 *    получает rollData вовсе, «PR» без подстановки долетает до `StringTerm` и
 *    падает исключением `Unresolved StringTerm PR` при `.evaluate()` — не
 *    тихо занижается, а рвёт бросок целиком (был живым багом у 3 уже
 *    занесённых психосил Дуги — Lightning Bolt/Chain Lightning/Storm Knight,
 *    см. wdbc-wv8u: код того тикета чинил только parseInt→Roll, но не эту
 *    подстановку, поэтому дайс-Дуга с «PR» в рейтинге оставалась битой).
 *    Раньше здесь же был отдельный баг Arc-обработчика в hooks.mjs
 *    (`parseInt(ds.arcDamage)` вместо `new Roll`, обрезал «7/2d10+PR» до «7»)
 *    — он уже почтен в wdbc-wv8u, PR-подстановка выше закрывает тикет
 *    полностью.
 * 4. «Х» (wdbc-ufns, Vortex of Doom: «Х = ½Успехи(окр.▲)», используется СРАЗУ
 *    в damage/penetration/Blast-rating/Linger-rating одного и того же
 *    предмета) — item-defined derived value, НЕ встроенный концепт вроде
 *    PR/СУ. Считается ОДИН раз психикой (resolvePropRating от
 *    sys.xFormula — формула тем же языком, «ceil(СУ/2)»), затем передаётся
 *    сюда явно через options.x и подставляется бор бесхвостовой заменой
 *    (тем же приёмом, что «СУ» — кириллица не входит в \w, \b не сработал бы,
 *    см. п.1) во ВСЕ формулы этого предмета (rating/rating2/pen), прежде чем
 *    те сами резолвятся. Опционален (undefined → не подставляется вовсе) —
 *    ни один другой предмет пока «Х» не задаёт, коллизии с книжной «X»-
 *    нотацией рейтинга в desc/reminder текстах нет: это два разных пути
 *    (resolvePropRating формулы данных vs. статичный текст подсказки).
 */
export function resolvePropRating(rating, prValue, { deg, rollData, x } = {}) {
  if (typeof rating !== "string") return Number(rating) || 0;
  let withSuccesses = deg != null ? rating.replace(/СУ/gi, String(deg)) : rating;
  if (x != null) withSuccesses = withSuccesses.replace(/Х/gi, String(x));
  if (/\d+d\d+/i.test(withSuccesses)) return withSuccesses.replace(/\bPR\b/gi, String(prValue ?? 0));
  return mechFormulaTotalSafe(withSuccesses, { ...rollData, pr: prValue });
}

/**
 * Уровень (раунды) состояния от числа Провалов цели. mode — значение
 * data-wp-level-per-dop: "odd" — по одному за каждый НЕЧЁТНЫЙ Провал
 * (1, 3, 5…, Blinding по книге), иначе — по одному за каждый Провал.
 */
export function levelFromDoP(mode, deg) {
  const d = Math.max(0, Number(deg) || 0);
  return mode === "odd" ? Math.ceil(d / 2) : d;
}

/** Рейтинг — кубик («1d5», «2d10»), а не число. */
export function isDiceRating(r) {
  return typeof r === "string" && /^\s*\d*d\d+\s*$/i.test(r);
}

/**
 * Рейтинг Linger — формула от стрелка («Cor.b» у Чёрного Дыма, стр. 439):
 * строка, не число, не кубик и не «?». Считается при размещении зоны
 * (resolveLingerRounds с данными стрелка), до того держится строкой.
 */
function isFormulaLinger(r) {
  return typeof r === "string" && r.trim() !== "" && !isDiceRating(r) && !isEndlessLinger(r)
    && !Number.isFinite(Number(r));
}

/**
 * У оружия есть зона «Остаётся»: число раундов больше нуля, кубик длительности,
 * «?» (бессрочная зона Вихревой и нанитов) или формула от стрелка (Cor.b).
 */
export function hasLinger(wp) {
  const r = wp?.lingerRating;
  return isDiceRating(r) || isEndlessLinger(r) || isFormulaLinger(r) || Number(r) > 0;
}

/**
 * Длительность зоны «Остаётся» в раундах. Число отдаётся как есть, кубик
 * («1d5») бросается ОДИН раз при размещении зоны — `roll(formula)` отдаёт
 * итог броска (в hooks.mjs он же пишет бросок в чат, чтобы игрок видел, сколько
 * раундов выпало). Формула («Cor.b») считается по `rollData` стрелка
 * (mechRollData). Пусто, 0 и мусор — 0, то есть зоны нет. «?» сюда не
 * приходит: бессрочную зону hooks.mjs ставит без счёта раундов.
 */
export async function resolveLingerRounds(spec, roll, rollData = {}) {
  if (isDiceRating(spec)) return Math.max(0, Math.trunc(Number(await roll(String(spec).trim())) || 0));
  if (isFormulaLinger(spec)) return Math.max(0, Math.trunc(Number(mechFormulaTotalSafe(String(spec).trim(), rollData)) || 0));
  return Math.max(0, Math.trunc(Number(spec) || 0));
}

/** Резолвит rating/rating2 у всего списка свойств (см. resolvePropRating). */
export function resolvePropRatings(list, prValue, extra = {}) {
  return (list ?? []).map(p => ({
    ...p,
    rating:  resolvePropRating(p.rating, prValue, extra),
    rating2: resolvePropRating(p.rating2, prValue, extra)
  }));
}

/**
 * Отсекает записи weaponProps[], у которых требуемое число Успехов
 * (p.requiredSuccesses — голое число, не формула) больше, чем реально выпало
 * на ЭТОМ психотесте (wdbc-zlx7 — Neural Storm «3+ Успеха — Shocking/Haywire»,
 * Fire Barrage/Bolt/Storm «N+ Успехов — поджигает»): без этого свойство
 * срабатывало бы на КАЖДОЕ попадание, что сильнее книжного оригинала.
 *
 * Вызывается psychic.mjs::executePsychotest СРАЗУ после resolvePropRatings,
 * ДО aggregateAuto/buildTargetEffectButtons — отфильтрованная запись не
 * долетает ни до одного потребителя, как будто её не было в weaponProps
 * вовсе. Для обычного оружия (module/combat/attack.mjs) НЕ подключено: там
 * aggregateAuto строит диалог атаки ДО броска, Успехи попадания ещё не
 * известны — гейтить нечем на этом шаге (не тот же код-путь, что у психосил
 * с их единственным психотестом сразу за исход И урон).
 *
 * requiredSuccessesScalesSize (Force Bolt: «требование удваивается за каждый
 * уровень Размера цели >0») — ЗДЕСЬ не читается: конкретная цель ещё не
 * выбрана (кнопки эффектов строятся ДО «выберите токен цели»), базовый порог
 * (Размер 0) — это единственное, что можно проверить на этом шаге. Реальную
 * проверку с учётом Размера КОНКРЕТНОЙ цели делает hooks.mjs::
 * _applyWeaponPropEffect в момент клика, когда актор цели уже известен —
 * см. data-wp-required-successes(-size) в buildTargetEffectButtons ниже.
 */
export function filterPropsBySuccesses(props, deg) {
  const d = Number(deg) || 0;
  return (props ?? []).filter(p => !p.requiredSuccesses || d >= Number(p.requiredSuccesses));
}

/**
 * Сворачивает все директивы auto.* свойств в один плоский объект,
 * который потребляют диалог атаки и бросок.
 */
export function aggregateAuto(props) {
  const a = {
    attackMod: 0, noAim: false, noCalledShot: false, calledShotMod: 0,
    accurate: false, tearing: false, provenRating: 0, extremeThreshold: 10, extremeProp: false,
    razorSharp: false, meltaShort: false, mightySB: false, containedSB: false,
    fellingRating: 0, primitive: false, flexible: false, defensive: false,
    duelingParry: false, stepByStep: false, impulse: false, prismaRating: 0, throughShot: false, changeRating: 0,
    powerField: false, reinforced: false, reliabilityScore: 0, recharge: false,
    extraHits: null, multiStrikeRating: 0, stormRating: 0, ammoMult: 1, scatter: false,
    maximal: false, ignoreShield: false, ignoreHandShield: false, ignoreCover: false, lance: false, taintedCorB: false,
    spray: false, forcePR: false, deflagrate: false, deflagrateRating: 0,
    warpSoak: false, sanctified: false,
    // Незримое (wdbc-1rno.2) — гейт Уклонения/Парирования читает
    // combat/attack.mjs (нужен защищающийся актор, здесь только флаг).
    unseen: false,
    // Радиационная разновидность (wdbc-1rno.2) — вместе с unseen выше,
    // отдельный альт-канал засечения (rules/unseen-attack.mjs::isUnseenDetected).
    radiationSourced: false,
    // Частичное Незримое (Телекинетический Клинок): −20 к Избеганиям незасекшего.
    unseenPartial: false,
    // Свойства, автоматизированные позже (стр. 166-170): раньше были только
    // текстовыми напоминаниями и на расчёты не влияли.
    resonant: false,
    ordnance: false, otherAttacksMod: 0, doubleDamageRoll: false,
    devastatingRating: 0, wreckerRating: 0, hefty: false, heftyType: "",
    recoilRating: 0, carbine: false, antiAir: false, gyroStabilized: false,
    independent: false, wrist: false, digital: false, crunch: false, cheapShot: false,
    smokeRating: 0, lingerRating: 0, lingerDrift: 0, lingerMode: "", revolver: false,
    // Свойства «при пробитии брони» (Toxic, Rad…) {key, rating} — облако газа без урона несёт их в зону.
    breachProps: [],
    combi: false, cognis: false, arcing: false, arcRating: 0, arcDamage: 0,
    // Электродуга Best.Q (wdbc-3hgd0): Пробитие дуг (null — обычное, = Y) и
    // цепная дуга «дуги сами несут Arc (X/Y)»; Электропроводящее оружие.
    arcPen: null, arcChainRating: 0, arcChainDamage: 0, conductive: false,
    shrinkTemplate: 0, difficultTerrain: 0,
    // Свойства, дающие Орде дополнительные попадания (rules/horde-damage.mjs).
    blastRating: 0, flame: false,
    // Corrosive/Crippling/Piercing/Haywire (wdbc-plsf) — применяются в
    // combat/damage.mjs (applyDamageToActor), не в диалоге атаки/броске.
    // haywire (bool) отдельно от haywireRating: Haywire(0) — валидный рейтинг
    // («привязан к цели», книга стр. 168), 0 не должен читаться как «нет
    // свойства», в отличие от Corrosive/Crippling, где рейтинг 0 бессмыслен.
    corrosiveRating: 0, cripplingRating: 0, piercing: false, haywire: false, haywireRating: 0,
    // haywireDamage2 (wdbc-cy4z) — нестандартный урон Машине на тир «ЭМИ
    // Шторм» (Death of Machines: rating2 «2d10+5»), вместо дефолтного
    // «1d5+1» — см. damage.mjs::_applyHaywire. Пусто → дефолт как раньше.
    haywireDamage2: "",
    // Monofilament: «+2 Экстремальный урон или Крит. эффект» — в этом движке
    // extremeLevel сразу и то, и другое (rollExtremeDamage, combat/attack.mjs).
    extremeLevelBonus: 0,
    // Длинная Винтовка (стр. 40, wdbc-x1nz.2.57) — нет отдельного weaponClass,
    // только это булево свойство; Тяжёлое оружие гейтится своим weaponClass
    // напрямую (canFireInMelee, attack-dialog.mjs), сюда не заходит.
    noMeleeFire: false
  };

  for (const p of props) {
    const au = p.def.auto;
    if (!au) continue;
    const r = p.rating || 0;
    if ([].concat(au.targetEffect ?? []).some(te => te?.onBreach)) a.breachProps.push({ key: p.def.key, rating: p.rating ?? 0 });

    if (au.attackMod)     a.attackMod += au.attackMod;
    if (au.noAim)         a.noAim = true;
    if (au.noCalledShot)  a.noCalledShot = true;
    if (au.noMeleeFire)   a.noMeleeFire = true;
    if (au.calledShotMod) a.calledShotMod += au.calledShotMod;
    if (au.accurate)      a.accurate = true;
    if (au.tearing)       a.tearing = true;
    if (au.proven)        a.provenRating = Math.max(a.provenRating, r);
    if (au.extreme)     { a.extremeThreshold = Math.min(a.extremeThreshold, r || 10); a.extremeProp = true; }
    if (au.razorSharp)    a.razorSharp = true;
    if (au.meltaShort)    a.meltaShort = true;
    if (au.mightySB)      a.mightySB = true;
    if (au.containedSB)   a.containedSB = true;
    if (au.felling)       a.fellingRating += r;
    if (au.primitive)     a.primitive = true;
    if (au.flexible)      a.flexible = true;
    if (au.defensive)     a.defensive = true;
    if (au.powerField)    a.powerField = true;
    if (au.duelingParry)  a.duelingParry = true;
    if (au.stepByStep)    a.stepByStep = true;
    if (au.impulse)       a.impulse = true;
    if (au.prisma)        a.prismaRating = Math.max(a.prismaRating, r);
    if (au.throughShot)   a.throughShot = true;
    if (au.change)        a.changeRating = Math.max(a.changeRating, r);
    if (au.reinforced)    a.reinforced = true;
    if (typeof au.reliability === "number") a.reliabilityScore += au.reliability;
    if (au.recharge)      a.recharge = true;
    if (au.extraHits) {
      a.extraHits = au.extraHits;
      if (au.extraHits === "multiStrike") a.multiStrikeRating = Math.max(a.multiStrikeRating, r);
      if (au.extraHits === "storm")       a.stormRating = Math.max(a.stormRating, r);
    }
    if (au.ammoMult === null)            a.ammoMult *= Math.max(1, r || 1);
    else if (typeof au.ammoMult === "number") a.ammoMult *= au.ammoMult;
    if (au.scatter)       a.scatter = true;
    if (au.maximal)       a.maximal = true;
    if (au.ignoreShield)  a.ignoreShield = true;
    if (au.ignoreCover)   a.ignoreCover = true;
    if (au.ignoreHandShield) a.ignoreHandShield = true;
    if (au.lance)         a.lance = true;
    if (au.taintedCorB)   a.taintedCorB = true;
    if (au.spray)         a.spray = true;
    if (au.unseen)        a.unseen = true;
    if (au.radiationSourced) a.radiationSourced = true;
    if (au.unseenPartial) a.unseenPartial = true;
    if (au.blast)         a.blastRating = Math.max(a.blastRating, r);
    if (au.flame)         a.flame = true;
    if (au.corrosive)     a.corrosiveRating = Math.max(a.corrosiveRating, r);
    if (au.crippling)     a.cripplingRating = Math.max(a.cripplingRating, r);
    if (au.piercing)      a.piercing = true;
    if (au.haywire) {
      a.haywire = true;
      a.haywireRating = Math.max(a.haywireRating, r);
      if (p.rating2) a.haywireDamage2 = String(p.rating2);
    }
    if (au.extremeLevelBonus) a.extremeLevelBonus = Math.max(a.extremeLevelBonus, au.extremeLevelBonus);
    if (au.forcePR)       a.forcePR = true;
    if (au.deflagrate) { a.deflagrate = true; a.deflagrateRating = Math.max(a.deflagrateRating, r); }
    if (au.warpSoak)      a.warpSoak = true;
    if (au.sanctified)    a.sanctified = true;
    // ── Свойства с числовыми/флаговыми эффектами (стр. 166-170) ──
    if (au.resonant)         a.resonant = true;
    if (au.ordnance)         a.ordnance = true;
    if (au.otherAttacksMod)  a.otherAttacksMod += au.otherAttacksMod;
    if (au.doubleDamageRoll) a.doubleDamageRoll = true;
    if (au.devastating !== undefined) a.devastatingRating = Math.max(a.devastatingRating, r);
    if (au.wrecker !== undefined)     a.wreckerRating    = Math.max(a.wreckerRating, r);
    if (au.recoil !== undefined)      a.recoilRating     = Math.max(a.recoilRating, r);
    if (au.smoke !== undefined)       a.smokeRating      = Math.max(a.smokeRating, r);
    if (au.linger !== undefined) {
      // Linger (1d5) — длительность зоны кубиком (Дары Одержимого «Демоническое
      // Дыхание»/«Демоническая Артиллерия»). Кубик остаётся строкой до самого
      // размещения зоны (resolveLingerRounds в hooks.mjs бросает его там);
      // Math.max со строкой «1d5» дал бы NaN и молча убил бы зону.
      // «?» (Вихревая, наниты — зона до собственного конца) сильнее всего;
      // формула от стрелка («Cor.b», Чёрный Дым) держится строкой до размещения.
      if (isEndlessLinger(r)) a.lingerRating = String(r).trim();
      else if (isEndlessLinger(a.lingerRating)) { /* бессрочную не перебить */ }
      else if (isDiceRating(r) || isFormulaLinger(r)) a.lingerRating = String(r).trim();
      else if (typeof a.lingerRating !== "string") a.lingerRating = Math.max(a.lingerRating, Number(r) || 0);
      // Y кубиком («1d10» Вихревой, «1d5» нанитов) — бросается на каждое смещение.
      const r2 = p.rating2;
      if (isDiceRating(r2)) a.lingerDrift = String(r2).trim();
      else if (typeof a.lingerDrift !== "string") a.lingerDrift = Math.max(a.lingerDrift, Number(r2) || 0);
      const mode = lingerModeOf(p);
      if (mode) a.lingerMode = mode;
    }
    if (au.arc !== undefined) {
      a.arcRating = Math.max(a.arcRating, r);
      // wdbc-wv8u: rating2 может теперь быть дайс-строкой («2d10+PR» —
      // resolvePropRating отдаёт такие как есть, не резолвит числом) —
      // Math.max(a.arcDamage, "2d10") молча дал бы NaN (Number("2d10")).
      // Формула — hooks.mjs::wh-arc-btn теперь бросает её через Roll(),
      // как есть; голое число ведёт себя как раньше (Math.max нескольких
      // Arc-записей, хотя больше одной на предмет на практике не бывает).
      a.arcDamage = (typeof p.rating2 === "string" && /\d+d\d+/i.test(p.rating2))
        ? p.rating2
        : Math.max(a.arcDamage, p.rating2 || 0);
    }
    if (au.arcPen !== undefined) a.arcPen = Math.max(a.arcPen ?? 0, r);
    if (au.arcChain !== undefined) {
      a.arcChainRating = Math.max(a.arcChainRating, r);
      a.arcChainDamage = (typeof p.rating2 === "string" && /\d+d\d+/i.test(p.rating2))
        ? p.rating2 : Math.max(Number(a.arcChainDamage) || 0, p.rating2 || 0);
    }
    if (au.conductive) a.conductive = true;
    if (au.hefty) { a.hefty = true; if (typeof au.hefty === "string") a.heftyType = au.hefty; }
    if (au.carbine)        a.carbine = true;
    if (au.antiAir)        a.antiAir = true;
    if (au.gyroStabilized) a.gyroStabilized = true;
    if (au.independent)    a.independent = true;
    if (au.wrist)          a.wrist = true;
    if (au.digital)        a.digital = true;
    if (au.crunch)         a.crunch = true;
    if (au.cheapShot)      a.cheapShot = true;
    if (au.revolver)       a.revolver = true;
    if (au.combi)          a.combi = true;
    if (au.cognis)         a.cognis = true;
    if (au.arcing)         a.arcing = true;
    if (au.shrinkTemplate) a.shrinkTemplate = Math.max(a.shrinkTemplate, au.shrinkTemplate);
    if (au.difficultTerrain) a.difficultTerrain = Math.min(a.difficultTerrain, au.difficultTerrain);
    // Hefty/Ogrynized снимают Primitive при рукопашном применении.
    if (au.hefty) a.primitive = false;
  }
  return a;
}

/**
 * Преобразует формулу урона с учётом Рвущего и Проверенного.
 * Tearing  → +1 куб, оставить наибольшие N (khN).
 * Proven X → каждый куб не ниже X (minX).
 * Mighty/Contained обрабатываются вызывающей стороной (изменение S.b).
 */
export function applyDamageDiceMods(formula, auto) {
  let f = String(formula || "");
  const m = f.match(/(\d+)d(\d+)/);
  if (!m) return f;
  // extraDropLowest — ещё кубики «бросить лишний, отбросить наименьший» поверх
  // Рвущего (Легионер-Виртуоз, rules/legionnaire-virtuoso.mjs): складываются
  // с ним, kh по-прежнему держит исходное число n.
  const extraDrop = Math.max(0, parseInt(auto.extraDropLowest, 10) || 0);
  if (!auto.tearing && !extraDrop && !(auto.provenRating > 0) && !auto.doubleDice) return f;

  const n     = parseInt(m[1], 10);
  const faces = parseInt(m[2], 10);
  const dropN = (auto.tearing ? 1 : 0) + extraDrop;
  let dice  = n + dropN;
  // Backstab/Удар в Спину (wdbc-1rno.2, rules/unseen-talents.mjs): «удваивает
  // базовые кубики урона» — считается ПОСЛЕ Рвущего (если оба разом), keep-
  // highest от Рвущего (kh) при этом продолжает откидывать ровно один кубик
  // из удвоенного пула, не из исходного — книга не разбирает такое сочетание
  // отдельно, это самое естественное прочтение порядка операций.
  if (auto.doubleDice) dice *= 2;
  let term = `${dice}d${faces}`;
  if (auto.provenRating > 0) term += `min${Math.min(auto.provenRating, faces)}`;
  if (dropN > 0)             term += `kh${n}`;
  return f.replace(/\d+d\d+/, term);
}

/**
 * Клин Распыления (стр. 168): «Оно заклинивает на броске 9 первого кубика на
 * урон, 8-9, если оно Unreliable или хуже, и не заклинивает, если Reliable
 * или лучше». У Spray нет броска на попадание (см. attack-outcome.mjs::
 * attackHitOutcome), поэтому и общий порог по d100 (jamThreshold ниже) к нему
 * неприменим — клин ищется на кубике урона уже после попадания.
 *
 * Названные грани буквальны: 9 (и 8 у Ненадёжного), но НЕ 10. Книга там, где
 * имеет в виду «и выше», пишет диапазон до десятки прямо — Выгорание
 * срабатывает «на 7-10», Экстремальный урон «на X+». Здесь диапазон назван
 * «9» и «8-9», значит выпавшая десятка оружие не заклинивает. Найдено живой
 * проверкой (wdbc-8n2c): первая версия сравнивала через `>=` и клинила на 10.
 *
 * @param {object} auto  свёрнутые свойства оружия (aggregateAuto)
 * @returns {number|null} минимальная грань d10, с которой клинит; null — не клинит
 */
export function sprayJamFace(auto) {
  const s = auto?.reliabilityScore || 0;
  if (s >=  1) return null;   // Надёжное и лучше — не клинит
  if (s <= -1) return 8;      // Ненадёжное и хуже — 8-9
  return 9;                   // обычное — только 9
}

/** Клинит ли Распыление на этой грани первого кубика урона (9 или 8-9, не 10). */
export function sprayJams(face, auto) {
  const from = sprayJamFace(auto);
  const f = Number(face);
  return from !== null && Number.isFinite(f) && f >= from && f <= 9;
}

/**
 * Порог заклинивания по числовой Надёжности (стр. 41, wdbc-x1nz.2.61).
 * null → клина нет вовсе (Очень Надёжное, +2 и выше). Обычное стрелковое
 * (Надёжность 0, ни одного свойства) клинит на стандартном пределе
 * Критического Провала 96+ — раньше здесь ошибочно стоял null («клин не
 * моделируется»), из-за чего 2/3 стрелкового оружия пака не могли заклинить
 * вообще.
 */
export function jamThreshold(auto) {
  const s = auto.reliabilityScore || 0;
  if (s >=  2) return null;   // Очень надёжное — никогда
  if (s ===  1) return 100;   // Надёжное — только 100
  if (s ===  0) return 96;    // обычное — стандартный предел Крит. Провала
  if (s === -1) return 91;    // Ненадёжное — 91+
  return 81;                  // Очень ненадёжное и хуже — 81+
}

/**
 * Можно ли прямо сейчас «Расклинить» это оружие (wdbc-vwfk) — заблокировано,
 * только пока идёт бой И текущий Раунд ≤ jamLockedRound (ставит Reformation
 * Song/Разрушение на стрелковом — «не расклинивается 1 раунд»). Вне боя
 * блокировки нет: раунд посчитать не от чего, тем же допущением, что и
 * round/battle-троттлинг в rules/cooldown.mjs::liveValue.
 */
export function canClearJam(item) {
  const lockedUntil = Number(item?.system?.jamLockedRound) || 0;
  if (!lockedUntil) return true;
  if (!game.combat) return true;
  return game.combat.round > lockedUntil;
}

// ─── Отображение в чате ───────────────────────────────────────────────────────

/** Подставляет рейтинги X/Y в текст напоминания. */
function fillRating(text, p) {
  let t = String(text || "");
  if (p.def.rating)  t = t.replace(/\bX\b/g, String(p.rating ?? 0));
  if (p.def.rating2) t = t.replace(/\bY\b/g, String(p.rating2 ?? 0));
  return t;
}

/**
 * Подпись Надёжного с фактическим порогом клина: режимы Настройки Мощности,
 * качество и Таланты двигают Надёжность, а текст свойства о них не знает.
 * jamAt — результат jamThreshold(wp): число (клин с N) или null (не клинит).
 */
function reliableNote(p, jamAt, overheats = false) {
  if (p.def.key !== "reliable") return null;
  // Оружие с Перегревом по порогу не клинит, а бьёт по стрелку
  // (combat/overheats.mjs) — «заклинивает» о нём врёт (Sahara task-e6d5).
  if (overheats) {
    if (jamAt === null) return "Надёжное: не перегревается";
    if (jamAt === undefined || jamAt >= 100) return "Надёжное: Перегрев только на 100";
    return `Надёжное: Перегрев на ${jamAt}+`;
  }
  if (jamAt === undefined) return null;
  if (jamAt === null) return "Надёжное: не заклинивает";
  if (jamAt >= 100) return null;
  return `Надёжное: заклинивает на ${jamAt}+`;
}

/**
 * Убирает из списка для показа Примитивное, которое расчёт уже снял
 * (Безоружный Мастер, качество Высшее): иначе карточка велит удваивать броню.
 */
export function visibleWeaponProps(props, wp) {
  if (wp?.primitive) return props;
  return props.filter(p => !p.def.auto?.primitive);
}

/** Блок «Свойства оружия» для сообщения о броске. */
export function buildPropertyChatBlock(props, { jamAt } = {}) {
  if (!props.length) return "";
  const overheats = props.some(p => p.def.key === "overheats");
  const lines = props.map(p => {
    const txt = reliableNote(p, jamAt, overheats) ?? fillRating(p.def.reminder || p.def.label, p);
    return `<div class="roll-wprop">${txt}</div>`;
  }).join("");
  // Свёрнуто по умолчанию: напоминалки по свойствам занимают половину карточки,
  // а нужны не каждый бросок. В заголовке — перечень свойств одной строкой.
  const names = props.map(p => fillRating(p.def.label, p)).join(", ");
  return `
    <details class="roll-collapsible roll-note-collapsible">
      <summary class="roll-section-head"><span class="roll-sum-title">Свойства оружия</span><span class="roll-sum-hint">${names}</span></summary>
      ${lines}
    </details>`;
}

// ─── Эффекты на цель (кнопки в чате) ───────────────────────────────────────────

/**
 * Кнопки «Применить эффект к цели» для свойств с auto.targetEffect.
 * Эффекты «при пробитии брони» (Toxic/Rad/…, te.onBreach) кнопку получают
 * всегда — цель и итог урона здесь ещё неизвестны; пробитие проверяет
 * hooks.mjs::_applyWeaponPropEffect (wdbc-x1nz.2.79).
 * Возвращает HTML или "".
 *
 * ammoName (wdbc-utaw) — имя заряженного боеприпаса ЭТОГО выстрела (если
 * есть), несётся на каждой кнопке атрибутом data-wp-ammo-name. Список props
 * не хранит, какая запись пришла от оружия, а какая от боеприпаса (слиты
 * mergeExtraProps ещё в attack.mjs) — поэтому атрибут одинаков на всех
 * кнопках этого выстрела, не только на кнопках «от боеприпаса». Единственный
 * потребитель на 04.09.2026: Гиперрост (module/rules/hyper-growth.mjs)
 * отличает свой тик яда от чужого Toxic именно по имени боеприпаса в
 * hooks.mjs::_applyWeaponPropEffect.
 *
 * forceActor (wdbc-z5mn) — цель эффекта уже известна на 100% (Встречная
 * атака, module/combat/counter-attack.mjs: «целью» Shocking становится
 * атакующий, не защищающийся) — тот же приём, что data-force-target у кнопки
 * урона (hooks.mjs, wh-apply-dmg-btn): кнопка несёт data-wp-force-actor-uuid,
 * и _applyWeaponPropEffect резолвит актора по uuid вместо requireControlledActor,
 * не спрашивая игрока выцелить токен на сцене заново.
 */
export function buildTargetEffectButtons(props, { hit, ammoName = "", forceActor = null, deg = null, damageType = "", hitLocation = "", poisoner = false, poisonBestOfTwo = false, trueRot = false, pyromaniac = false, pyromaniacAttackerUuid = "", igniter = "", fireDance = false, unarmed = false, unseen = false, daemonBypass = false, psy = null, gas = "" } = {}) {
  if (!hit) return "";
  const btns = [];

  for (const p of props) {
    // Свойство может нести больше одного независимого эффекта на цель (Вибро —
    // отдельно T-тест на урон и S-тест на отброс) — targetEffect тогда массив,
    // иначе как раньше, один объект.
    const teRaw  = p.def.auto?.targetEffect;
    const teList = Array.isArray(teRaw) ? teRaw : (teRaw ? [teRaw] : []);

    for (const te of teList) {
      const r       = p.rating || 0;
      const testMod = (te.testMod ?? 0) + (te.testPerRating ? te.testPerRating * r : 0);

      // Особые «зональные» эффекты без per-target теста — выводим как заметку
      if (te.kind && te.kind !== "grav") {
        btns.push(`<div class="roll-wprop-note">${fillRating(p.def.reminder || p.def.label, p)}</div>`);
        continue;
      }
      // Кнопка нужна, если есть состояние, «зональный» kind (grav), кубик урона
      // или урон вида «рейтинг×mult + add + Провалы» (provalyDamage) — иначе
      // эффекту нечего накладывать, и показывать нечего.
      if (!te.condition && te.kind !== "grav" && !te.damage && !te.damageFromRating && !te.provalyDamage) continue;

      const label = p.def.label + (te.labelSuffix ? ` (${te.labelSuffix})` : "");
      const data = [
        `data-wp-label="${label}"`,
        // Ключ свойства (не состояния) — иммунитет проверяется в
        // _applyWeaponPropEffect по нему (wdbc-plsf), а не по te.condition.
        `data-wp-key="${p.def.key}"`,
        // Считается другим свойством для иммунитета (Monofilament → Snare,
        // книга) — _applyWeaponPropEffect проверяет weaponPropertyImmunity и
        // по этому ключу тоже, не только по data-wp-key.
        `data-wp-immunity-alias="${p.def.immunityAlias ?? ""}"`,
        `data-wp-kind="${te.kind ?? ""}"`,
        `data-wp-condition="${te.condition ?? ""}"`,
        `data-wp-test-char="${te.testChar ?? ""}"`,
        `data-wp-test-mod="${testMod}"`,
        `data-wp-level-per-dop="${te.levelPerDoP === "odd" ? "odd" : te.levelPerDoP ? 1 : 0}"`,
        `data-wp-rounds="${te.rounds ? 1 : 0}"`,
        `data-wp-fixed-rounds="${te.fixedRounds ?? 0}"`,
        `data-wp-damage="${te.damageFromRating ? (p.rating || "") : (te.damageFromRating2 ? (p.rating2 || te.damage || "") : (te.damage ?? ""))}"`,
        `data-wp-rating="${r}"`,
        `data-wp-provaly="${te.provalyDamage ? 1 : 0}"`,
        `data-wp-provaly-mult="${te.provalyDamage?.mult ?? 1}"`,
        `data-wp-provaly-add="${te.provalyDamage?.add ?? 0}"`,
        `data-wp-min-dop="${te.conditionMinDoP ?? 1}"`,
        `data-wp-vehicle-flat="${te.vehicleFlatDamage ? 1 : 0}"`,
        `data-wp-armor-pen="${te.armorPenDamage ? 1 : 0}"`,
        // «При пробитии брони» (Rad/Toxic/…, wdbc-x1nz.2.79) — проверяется
        // в hooks.mjs::_applyWeaponPropEffect по итогу применения урона.
        // Газ без урона (Газовая Бомба, стр. 188: «автоматически пробивает негерметичную броню»; Кадило, облако
        // «Остаётся») — пробитие не проверяется, взамен герметичная броня и противогаз (hooks.mjs, rules/gas.mjs).
        `data-wp-on-breach="${te.onBreach && !gas ? 1 : 0}"`,
        `data-wp-gas="${te.onBreach ? gas : ""}"`,
        // Rad (X): урон из рейтинга уходит в T, а не в Раны, и копится «за
        // бой» (combat/radiation.mjs::applyRadHit, wdbc-x1nz.10).
        `data-wp-radiation="${te.radiation ? 1 : 0}"`,
        `data-wp-ammo-name="${ammoName}"`,
        // Отравитель (Талант Медика, medic.core.poisoner): Избирательное попадание
        // ядом — цель перебрасывает успешные тесты против яда, урон яда бросается
        // дважды (лучший). Флаг ставит attack.mjs; касается только яда.
        `data-wp-poisoner="${poisoner && te.condition === "poisoned" ? 1 : 0}"`,
        // Гнилостное Просвещение / Истинная Гниль (Чумной Монах, rules/plague-monk-talents.mjs):
        // урон трупного яда дважды (лучший); 2d10 вместо 1d10 и мимо иммунитета демонов/машин.
        `data-wp-best-of-two="${poisonBestOfTwo && te.condition === "poisoned" ? 1 : 0}"`,
        `data-wp-true-rot="${trueRot && te.condition === "poisoned" ? 1 : 0}"`,
        // Пироман (Талант Огнемётчика, rules/flamer-talents.mjs): цель перебрасывает УСПЕШНЫЙ тест против
        // загорания от Spray+Flame, а в укрытии ещё и получает −20 (hooks.mjs::_applyWeaponPropEffect).
        `data-wp-pyromaniac="${pyromaniac && te.condition === "burning" ? 1 : 0}"`,
        // −20 в укрытии — только ВРАГАМ стрелка (по расположению токенов), поэтому кнопке нужен сам стрелок.
        `data-wp-pyromaniac-attacker="${pyromaniac && te.condition === "burning" ? pyromaniacAttackerUuid : ""}"`,
        // Поджигатель (Талант Оружейника, rules/gunsmith-talents.mjs): зона Избирательного выстрела Фосфорным
        // оружием — head/torso/arm/leg. Нужна только Ослеплению (голова: мимо визоров) и Горению (торс/рука/нога).
        `data-wp-igniter="${te.condition === "burning" || te.condition === "blinded" ? igniter : ""}"`,
        // Вид урона и место атаки — для Крит. Эффекта, если доп. урон свойства
        // уведёт цель в минус (wdbc-x1nz.2.85).
        `data-wp-dmg-type="${damageType}"`,
        `data-wp-hit-location="${hitLocation}"`,
        // Скользить за Ударами (core-12 п.10): двойной тест Concussive — безоружная, не Незримая атака.
        `data-wp-unarmed="${unarmed ? 1 : 0}"`,
        `data-wp-unseen="${unseen ? 1 : 0}"`,
        `data-wp-force-actor-uuid="${forceActor?.uuid ?? ""}"`,
        // Оружие/сила обходит иммунитеты Daemonic (rules/daemonic-bypass.mjs) — для Toxic по демону.
        `data-wp-daemon-bypass="${daemonBypass ? 1 : 0}"`,
        // wdbc-zlx7: базовый порог Успехов уже отфильтрован ВЫШЕ этой функции
        // (filterPropsBySuccesses, psychic.mjs) — сюда доезжают только записи,
        // прошедшие порог для Размера 0. requiredSuccessesScalesSize (Force
        // Bolt: порог ×2 за каждый уровень Размера цели >0) требует знать
        // РЕАЛЬНОГО кликнутого actor — тот известен только в
        // hooks.mjs::_applyWeaponPropEffect, не здесь (кнопка строится ДО
        // выбора токена цели), поэтому base-порог и deg едут на кнопке, а
        // сама проверка — там.
        `data-wp-required-successes="${p.requiredSuccesses ?? 0}"`,
        `data-wp-required-successes-size="${p.requiredSuccessesScalesSize ? 1 : 0}"`,
        `data-wp-deg="${deg ?? 0}"`,
        // «Хвост» психосилы (rules/psy-tails.mjs): иммунитеты и пленники поддержания.
        ...(psy ? [`data-wp-psy-tail="${psy.tail}"`, `data-wp-psy-item-uuid="${esc(psy.itemUuid ?? "")}"`, `data-wp-psy-pr="${Number(psy.pr) || 0}"`] : [])
      ].join(" ");

      const testStr = te.testChar
        ? ` (тест ${te.testChar.toUpperCase()}${testMod >= 0 ? "+" : ""}${testMod})`
        : "";
      btns.push(
        `<button class="wh-wprop-apply-btn" type="button" ${data}>
          ${label}${testStr}
        </button>`
      );
      // Танец Пламени (rules/fire-dance.mjs): одна выбранная цель — тест против
      // загорания с −20, а первый тест Паники от Горения с −40. Вторая кнопка
      // Горения, нажимается один раз на карточку (hooks.mjs::_applyWeaponPropEffect).
      if (fireDance && te.condition === "burning" && te.testChar) {
        const fdMod = testMod + FIRE_DANCE_BURN_MOD;
        const fdData = data.replace(`data-wp-test-mod="${testMod}"`, `data-wp-test-mod="${fdMod}"`)
          + ` data-wp-fire-dance="1"`;
        btns.push(
          `<button class="wh-wprop-apply-btn" type="button" ${fdData}>
          🔥 Танец Пламени: ${label} (тест ${te.testChar.toUpperCase()}${fdMod >= 0 ? "+" : ""}${fdMod}, одна цель)
        </button>`
        );
      }
    }
  }

  if (!btns.length) return "";
  const hint = forceActor ? `→ ${esc(forceActor.name ?? "")}` : "— выберите токен цели";
  return `
    <div class="roll-wprop-effects">
      <div class="roll-section-head">Эффекты свойств <span class="roll-head-hint">${hint}</span></div>
      ${btns.join("")}
    </div>`;
}
