// module/rules/predicates.mjs
//
// Реестр условий (`when`) для правил. Каждый предикат — чистая функция
// (actor, ctx, value) => boolean. Ни обращений к game/ui/canvas, ни бросков:
// иначе правило не проверить тестом без запуска Foundry, а ради этого всё и
// затевалось. Формат записи — docs/rules-format.md.

import { untilTurnEndHeld } from "./until-turn-end.mjs";
import { handsOccupied, maxHands } from "./hands.mjs";
import { momentumPoints } from "./momentum.mjs";
import { cultureKeyOf } from "./legion-culture.mjs";
import { isIncorporealNow, holdsCap } from "./incorporeal.mjs";
import { actorFactionKeys, anySameOrDescendant, isSameOrDescendant, getFactionIndex }
  from "./factions.mjs";
import { raceMatches } from "./race.mjs";
import { hasLodgedHorn } from "./lodged-horn.mjs";
import { hordeSizeFor } from "./horde-damage.mjs";
import { hasPathGrade } from "../constants/aeldari-paths.mjs";
import { anyTargetMatches, isPossessedActor } from "./talent-targets.mjs";
import { isSerpentine } from "./naga-traits.mjs";
import { readEnvForScene } from "../constants/scene-nexus.mjs";
import { baseAspects } from "./melee-base.mjs";
import { modulesOverLimit } from "./skitarii-modules.mjs";
import { underBalefulDirge } from "./baleful-dirge.mjs";
import { controlBlocksMental } from "./actor-control.mjs";

/** Значение условия к списку: строка считается списком из одного элемента. */
const list = v => (v == null ? [] : Array.isArray(v) ? v : [v]);

const norm = s => String(s ?? "").trim().toLowerCase();

/**
 * Имена Талантов и Черт в системе двуязычные: «Gene-Seed / Геносемя».
 * Сравниваем по любой половине; специализация в скобках на конце
 * («Resistance (Cold)») при сравнении отбрасывается.
 *
 * Тем же сравнением область `power:<имя>` находит психосилу
 * (rules/resolve-test.mjs): имена сил двуязычны ровно так же, и правило «у
 * астартес Порицание бьёт иначе» не должно зависеть от того, какой половиной
 * имени его записали.
 */
export function itemHasName(item, wanted) {
  const w = norm(wanted);
  if (!w) return false;
  return nameForms(item).includes(w);
}

/** Специализация в скобках на конце: «Resistance (Cold)» → «Resistance». */
const SPEC_TAIL = /\s*\([^)]*\)\s*$/;

/**
 * Все формы имени предмета, по которым он опознаётся: каждая половина
 * двуязычного имени, плюс та же половина без специализации в скобках.
 *
 * Разбор кэшируется НА САМОМ ПРЕДМЕТЕ (wdbc-uvap). Причина — не сама функция,
 * а число вызовов: 57 Талантов опознаются по литеральному имени (wdbc-iadw),
 * и каждый вопрос заново приводил имя каждого предмета к нижнему регистру,
 * резал по «/» и гонял регулярку. В профиле пересчёта листа (node --cpu-prof,
 * актор на 120 предметов) на это уходила треть всего времени.
 *
 * Ключ кэша — сам объект предмета, а годность проверяется по СЫРОМУ имени:
 * переименовали предмет — разбор пересчитывается тут же. Иначе правка имени в
 * компендиуме «применялась бы через раз», а это ровно тот класс молчаливых
 * поломок, против которого весь wdbc-iadw.
 *
 * WeakMap, а не поле на предмете: предмет бывает и живым документом Foundry
 * (чужое поле на нём — лишняя запись в данные), и сырым объектом из packs-src.
 */
const NAME_FORMS = new WeakMap();

function nameForms(item) {
  const raw = item?.name;
  // Предмет без имени (или вовсе без предмета) не совпадает ни с чем — и в
  // кэш его класть не за что.
  if (typeof raw !== "string" || !raw) return [];

  const hit = NAME_FORMS.get(item);
  if (hit && hit.raw === raw) return hit.forms;

  const forms = [];
  for (const part of norm(raw).split("/")) {
    const p = part.trim();
    if (p && !forms.includes(p)) forms.push(p);
    const bare = p.replace(SPEC_TAIL, "").trim();
    if (bare && !forms.includes(bare)) forms.push(bare);
  }
  NAME_FORMS.set(item, { raw, forms });
  return forms;
}

/**
 * Есть ли у актора Талант или Черта с каждым из перечисленных имён.
 *
 * Список означает «и», а не «или»: правило с двумя вариантами записывается
 * двумя правилами, а вот требование двух Талантов сразу иначе не выразить.
 *
 * Типы «talent», «trait» и «mutation» намеренно не разделяются — так же
 * ведёт себя разборщик требований талантов (constants/talent-requirements.mjs),
 * и правило не должно молча не сработать из-за того, что содержимое записано
 * Чертой. «mutation» добавлен для targetHasTrait (wdbc-1rno) — Дары Богов
 * записаны тем же типом предмета, что и общие Мутации (system.god), находки
 * вида «противник ПРОТИВ персонажа с Мутацией/Даром X» иначе не матчились бы.
 */
/** Имя Черты-метки Пустоты Парии (packs-src/traits/Трейты_рас, PariahVoidZone01). */
export const PARIAH_VOID_TRAIT = "In the Pariah's Void";

/**
 * Поле Haywire там, где стоит актор (BONE-Head Огрина, wdbc: сверка расы
 * Огрин). Два источника: Черта-метка ауры Дискорданта — книга: «электрические
 * устройства отключаются как в поле Haywire (7)» — и попадание оружием с
 * Haywire, чей бросок мощности пишется флагом актора (combat/bone-head.mjs,
 * затухает на 2 за Раунд). Берётся сильнейшее.
 */
export const DISCORDANT_FIELD_TRAIT = "In the Discordant's Field";
export const DISCORDANT_HAYWIRE_INTENSITY = 7;
export const HAYWIRE_FIELD_FLAG = "haywireField";

export function haywireFieldIntensity(actor) {
  const stored = Number(actor?.flags?.["warhammer-dbc"]?.[HAYWIRE_FIELD_FLAG]) || 0;
  const aura = actor && hasNamed(actor, DISCORDANT_FIELD_TRAIT) ? DISCORDANT_HAYWIRE_INTENSITY : 0;
  return Math.max(0, stored, aura);
}

export function isDaemonActor(actor) {
  if (!actor) return false;
  if (actor.type === "daemon" || actor.type === "demonPrince") return true;
  return hasNamed(actor, "Daemonic");
}

/**
 * «С другими персонажами, имеющими души»: другая Пария, машина (Черта
 * Machine/Robot) и техника (лист машины/корабля) души не имеют — социальный
 * штраф Парии против них не действует (предикат targetSoulless).
 */
const SOULLESS_TYPES = new Set(["vehicle", "ship", "starSystem", "planet", "formation"]);
const SOULLESS_TRAITS = /^(pariah|machine|robot)\b/i;
export function isSoullessActor(actor) {
  if (!actor) return false;
  if (SOULLESS_TYPES.has(actor.type)) return true;
  return [...(actor.items ?? [])].some(i => i?.type === "trait"
    && String(i.name ?? "").split("/").some(part => SOULLESS_TRAITS.test(part.trim())));
}

function hasNamed(actor, names) {
  const items = [...(actor?.items ?? [])];
  return list(names).every(name => items.some(
    i => (i?.type === "talent" || i?.type === "trait" || i?.type === "mutation") && itemHasName(i, name)));
}

/**
 * Итоговый Размер актора: базовый `system.size` плюс вклад Черт `system.sizeMod`.
 * Лист кладёт сумму в `system.sizeTotal` (documents/actor.mjs), но у подставного
 * актора в тесте её может не быть, поэтому считаем сами.
 *
 * Экспортирована: тем же способом читает Размер cor.sizeToHit/core.sizeStealth
 * (rules/resolve-test.mjs, valueFrom.targetSize/selfSize) — второй копии
 * формулы заводить не стали.
 */
export function sizeOf(actor) {
  const sys = actor?.system ?? {};
  if (sys.sizeTotal != null) return Number(sys.sizeTotal) || 0;
  return (Number(sys.size) || 0) + (Number(sys.sizeMod) || 0) + (Number(sys.sizeModNoSpd) || 0);
}

/**
 * Размер в таблице «попадание по цели / Скрытность» (стр. 30). У всех, кроме
 * Орды, это обычный sizeOf. Орда же по книге («Орды», Магнитуда) берёт Размер
 * по Магнитуде — «в расчёте атак по орде и тестов Stealth (но не SPD)»: толпа
 * в 60 Магнитуды — Размер 4 и +40 к попаданию по ней, чей бы рост ни был у
 * отдельных её членов. Борьба, Повалить, Парирование и прочее, что меряет
 * рост существ, читают sizeOf — туда Размер Орды книга не переносит.
 */
export function hitSizeOf(actor) {
  if (actor?.type === "horde") return hordeSizeFor(actor.system?.magnitude?.value);
  return sizeOf(actor);
}

// Силовая/аспектная броня — то же множество, что POWER_ARMOR_TYPES в
// combat/armor-mods.mjs; не импортируем оттуда, чтобы rules/ не тянуло
// зависимость на combat/ (предикаты обязаны жить без Foundry, а armor-mods.mjs
// уже завязан на живой актор).
const POWER_ARMOUR_TYPES = new Set(["power", "aspect"]);

/**
 * actor.items в живой игре — Foundry EmbeddedCollection (полифиллит .some()
 * сама), но в тестах иногда стоит настоящий `Map` «как в движке» (.get() +
 * итерируема, без .some()) — .values() достаёт сами предметы в обоих
 * случаях без развилки на тип. wdbc-x1nz.4: без этого .some() на чистом Map
 * падал TypeError при любом hasRuleFlag-вызове на таком акторе, не только у
 * силовой брони (ritual-cast.test.mjs, asWeapon).
 */
function itemsOf(actor) {
  return actor?.items?.values ? [...actor.items.values()] : (actor?.items ?? []);
}

function wearsPowerArmour(actor) {
  return itemsOf(actor).some(i =>
    i?.type === "armor" && i?.system?.equipped && POWER_ARMOUR_TYPES.has(i?.system?.armorType));
}

// Стр. 233, «Броня смертных»: эти три «не увеличивают Размер пользователя и не накладывают штраф на тонкие
// манипуляции» (Nimble по-прежнему теряется — книга его не снимает).
const LIGHT_POWER_ARMOURS = ["Light Power Armour", "Sabbat Power Armour", "Vrantine Armour"];
const isLightPowerArmour = item => LIGHT_POWER_ARMOURS.some(n => itemHasName(item, n));

/**
 * Надета включённая Силовая Броня (стр. 233, глава «СИЛОВАЯ БРОНЯ»,
 * wdbc-x1nz.4) — НЕ Аспектная (armorType "aspect"): та Аэльдарская и к этой
 * главе не относится (тот же вывод, что у «Вес» в rules/character.mjs,
 * комментарий про selfCarriedArmourWeight). «Включённая» — system.active
 * !== false (умолчание true — поле может отсутствовать у старых записей,
 * как и везде, где это поле читается, напр. rules/armour-penalty.mjs).
 * Используется только для Размера (rules/character/movement.mjs) — у
 * Nimble (core.nimble) своё, более широкое условие (targetKeepsNimbleInArmour
 * выше), которое включает и Аспектную броню и не смотрит на active: та
 * механика про саму ГРОМОЗДКОСТЬ доспеха, а не про его питание.
 */
export function wearsActivePowerArmour(actor) {
  return itemsOf(actor).some(i =>
    i?.type === "armor" && i?.system?.equipped && i?.system?.armorType === "power" &&
    i?.system?.active !== false && !isLightPowerArmour(i));
}

/**
 * Носит ли актор хоть один надетый предмет брони со свойством «Sealed /
 * Закрытая» (ARMOR_PROPERTIES.sealed, constants/items.mjs — «Защита от химии
 * на коже»). Свойства брони хранятся как плоский массив строк-ключей
 * (system.properties, в отличие от оружия — без рейтинга, см.
 * combat/armor-properties.mjs::resolveArmorProps), здесь читаются напрямую
 * без импорта того модуля — тот уже завязан на combat/, а предикаты обязаны
 * жить без Foundry (см. комментарий у wearsPowerArmour выше).
 */
function wearsSealedArmour(actor) {
  return (actor?.items ?? []).some(i =>
    i?.type === "armor" && i?.system?.equipped &&
    (i?.system?.properties ?? []).includes("sealed"));
}

// Терминаторская броня (dbc-10: Чемпион-Терминатор — «все преимущества работают
// только в Терминаторской броне»). Отдельного признака у брони нет, поэтому —
// по имени пяти книжных образцов (packs-src/armor/Астартес/Броня/Терминаторская:
// Мк I Сатурнин, Мк II Катафракт, Мк III Индомитус, Мк IV Тартарос, Эгида);
// «крупная База» (largeBase) для признака мала — её носит и Экзо-Костюм.
const TERMINATOR_ARMOUR_RE = /saturnyne|cataphractii|indom[ie]nus|tartaros|terminator aegis|терминатор|катафракт|тартарос|сатурнин|индомитус/i;

/** Надета ли Терминаторская броня (Мк I–IV, Эгида). */
export function wearsTerminatorArmour(actor) {
  return (actor?.items ?? []).some(i =>
    i?.type === "armor" && i?.system?.equipped
    && TERMINATOR_ARMOUR_RE.test(String(i.name ?? "")));
}

// Респиратор/Противогаз (wdbc-1rno, Sweet Mist/Сладкий Туман) — предметы
// gear в Головном слоте (system.gearCategory:"head"), НЕ armor и не несут
// свойства "sealed" (проверено по packs-src — оба JSON без system.properties
// вовсе, только testMod T+30 и текст "считается шлемом со свойством Sealed",
// не реальное поле). Название — единственный надёжный признак: gearCategory
// "head" сам по себе слишком широк (шлемы/наушники/визоры и т.п.).
const GAS_PROTECTION_NAMES = ["Respirator", "Gas Mask"];

/** Носит ли актор надетый Респиратор/Противогаз (иммунитет к вдыхаемому газу). */
export function wearsGasProtection(actor) {
  return (actor?.items ?? []).some(i =>
    i?.type === "gear" && i?.system?.equipped && GAS_PROTECTION_NAMES.some(n => itemHasName(i, n)));
}

// Обувь (Barefoot / Босоногий Ратлинга: «Когда Ратлинг не носит обувь…»).
// Отдельного слота «ноги» у снаряжения в системе нет, поэтому признак — то,
// что на листе действительно видно: надетая броня с AP на ноге (доспех с
// поножами/сапогами — Флак, Панцирь, Силовая) или надетые Маг-Сапоги
// (gear, «Мобильность»). Плащи и робы с AP на ногах тоже сойдут за обувь —
// грубость признака осознанная, см. отчёт по Ратлингу (вопрос владельцу).
const FOOTWEAR_GEAR_NAMES = ["Mag Boots"];

/** Обут ли актор: надетая броня, закрывающая ноги, или надетые сапоги-снаряжение. */
export function wearsFootwear(actor) {
  return (actor?.items ?? []).some(i => {
    if (!i?.system?.equipped) return false;
    if (i.type === "armor") return (Number(i.system.leftLeg) || 0) > 0 || (Number(i.system.rightLeg) || 0) > 0;
    if (i.type === "gear") return FOOTWEAR_GEAR_NAMES.some(n => itemHasName(i, n));
    return false;
  });
}

/**
 * Сус-ан Мембрана — орган Геносемени Гвардии Ворона/Призраков Смерти
 * (wdbc-l07y, дубль был в rules/death-save.mjs и apps/sus-an-heal.mjs).
 * Русская половина в паке несёт книжный номер («12. Сус-ан Мембрана /
 * Sus-an Membrane») — itemHasName сравнивает половины ЦЕЛИКОМ, поэтому номер
 * сломал бы совпадение по русской половине; проверяем обе половины
 * отдельно, а не одну надёжную (английскую) — старые фикстуры тестов и
 * возможные ручные записи без номера остаются рабочими.
 */
export function isSusAnMembraneItem(item) {
  return item?.type === "implant" &&
    (itemHasName(item, "Сус-ан Мембрана") || itemHasName(item, "Sus-an Membrane"));
}

/**
 * Оглушение ИЛИ Ступор (wdbc-r5o7.3) — не два отдельных условия, а один
 * читатель: книга прямо называет Ступор «Оглушённой целью для прочих
 * эффектов» (стр. 30-31), поэтому любой код, спрашивающий «Оглушён ли
 * актор», обязан спрашивать это, а не только conditions.stunned (иначе
 * список расходится с книгой при первой же новой проверке). Плоская
 * функция, не запись PREDICATES — оба читателя (action-economy.mjs,
 * attack-dialog.mjs) вне конвейера правил `when`/rollBonus.
 */
export function isStunnedOrDazed(actor) {
  const c = actor?.system?.conditions;
  return !!(c?.stunned || c?.dazed);
}

/**
 * В Захвате (Борьба, стр. 12, wdbc-x1nz.2.31): «только действия Борьбы или
 * не-Физические» — читатели, гейтящие ФИЗИЧЕСКИЕ действия (Движение,
 * обычная Атака вне combat/grapple.mjs), спрашивают именно это, а не
 * conditions.grappling напрямую — тем же приёмом, что isStunnedOrDazed.
 */
export function isGrappled(actor) {
  return !!actor?.system?.conditions?.grappling;
}

/**
 * Разум расфокусирован (стр. 12, wdbc-x1nz.2.32): «Ментальное действие...
 * не может быть проведено, когда разум персонажа расфокусирован (например
 * он пьян, галлюцинирует, или в Ярости)». Список — «или», как у
 * isStunnedOrDazed: любое из трёх достаточно. inRage — system.inRage
 * (МЕТКА, не system.conditions — см. constants/conditions.mjs), Опьянение —
 * новое Состояние conditions.intoxicated (та же книжная фраза, без
 * отдельной формулы длительности).
 */
export function isMentalActionBlocked(actor) {
  const c = actor?.system?.conditions;
  // Cold Fury / Холодная Ярость (стр. 62): «может совершать ментальные
  // действия, даже будучи в Ярости» — снимает только блок от Ярости, не от
  // галлюцинаций и опьянения.
  const rageBlocks = !!actor?.system?.inRage && !hasColdFury(actor);
  return !!(rageBlocks || c?.hallucinogenic || c?.intoxicated || controlBlocksMental(actor));
}

/**
 * Талант «Cold Fury / Холодная Ярость» (Берсерк, ключ berserker.core.coldFury) —
 * по имени ИЛИ по записи Конструктора: персонаж, купивший Талант до того, как
 * запись появилась в паке, ключа не несёт (rules/ability-by-key.mjs). Читает
 * rules/rage.mjs и isMentalActionBlocked выше.
 */
export function hasColdFury(actor) {
  return hasNamed(actor, "Cold Fury") || holdsCap(actor, "berserker.core.coldFury");
}

/**
 * Талант «Iron Wrath / Железный Гнев» (Дредноут) по имени. Ключ rage.noBsPenalty
 * снимает штраф BS вытеснением (item-rules.mjs::CAPABILITY_OVERRIDES), но
 * копия, взятая до записи в паке, ключа не несёт — её ловит имя (rageRules).
 */
export function hasIronWrath(actor) {
  return hasNamed(actor, "Iron Wrath");
}

/** Талант «Wounded Beast / Раненный Зверь» (Берсерк, ключ berserker.core.woundedBeast) — как hasColdFury. */
export function hasWoundedBeast(actor) {
  return hasNamed(actor, "Wounded Beast") || holdsCap(actor, "berserker.core.woundedBeast");
}

/**
 * Ослеплён — сам флаг ИЛИ производное от Потери глаз: «Без обоих глаз
 * персонаж Ослеплён» (стр. 30-31, wdbc-r5o7.4). Считается на лету, а не
 * отдельной проставленной галочкой — иначе два поля разъедутся при первой
 * же ручной правке conditions.lostEyesCount (тот же принцип, что
 * isStunnedOrDazed выше).
 */
export function isBlindedActor(actor) {
  const c = actor?.system?.conditions;
  return !!(c?.blinded || (Number(c?.lostEyesCount) || 0) >= 2) || voidBlindsDaemon(actor);
}

/**
 * Пустота Парии (core стр. 5): «Демоны в Истинной Форме, лишённые материальной
 * плоти, не могут видеть или чувствовать ничего в ауре Парии». Истинная Форма —
 * лист демона/Принца Демонов; одержимый носитель (Черта Daemonic) видит глазами
 * тела. Демон в ауре слеп, и альтернативные чувства не спасают («ни чувствовать»).
 * shortcut: строка «Ослеплён» тестов Навыков (conditions.blinded) ждёт hasCondition и демону в ауре не
 * ставится — слепота работает в окне атаки, Ландшафте, «Незримых» и восприятии; дописать, если демоны
 * начнут кидать Внимательность в ауре.
 */
export function voidBlindsDaemon(actor) {
  return isTrueFormDaemon(actor) && inPariahVoidTrait(actor);
}
export const isTrueFormDaemon = actor => actor?.type === "daemon" || actor?.type === "demonPrince";
/** В Пустоте Парии — по Черте-метке ауры (не hasRuleFlag: тот собирается движком правил, что спрашивает этот файл). */
export const inPariahVoidTrait = actor => !!actor && hasNamed(actor, PARIAH_VOID_TRAIT);

/**
 * Носит ли актор шлем: экипированная броня с AP головы и шлем не снят
 * (флаг «Шлем снят» силовой брони). Для Слепого Зрения — «когда он не носит
 * шлем» (решение владельца 17.10.2026: шлем = броня с защитой головы).
 */
export function helmetWorn(actor) {
  const s = actor?.system;
  if (s?.helmetlessActive) return false;
  let head = s?.gearHeadAP;
  if (head == null) {
    head = 0;
    for (const i of actor?.items ?? []) {
      if (i?.type === "armor" && i.system?.equipped) head = Math.max(head, Number(i.system?.head) || 0);
    }
  }
  return (Number(head) || 0) > 0;
}

/**
 * Слепое Зрение (Талант): Unnatural Senses (P.b), пока шлема нет. Только по
 * имени — этот предикат вызывается из отбора правил, спросить Возможности
 * отсюда нельзя (рекурсия).
 */
export function blindsightActive(actor) {
  const has = [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Blindsight"));
  return has && !helmetWorn(actor);
}

/** Хирургически установленный (не просто лежащий в инвентаре) имплант с этим именем. */
function hasInstalledImplant(actor, name) {
  return itemsOf(actor).some(i => i?.type === "implant" && itemHasName(i, name) &&
    i?.flags?.["warhammer-dbc"]?.installed && !i?.flags?.["warhammer-dbc"]?.disabled);
}

/** Категории имплантов-конечностей (constants/body-map.mjs: bionic — старые записи без подвида). */
const BIONIC_LIMB_CATEGORIES = new Set(["bionic", "bionic-arm", "bionic-leg"]);
/**
 * Типы брони, которые считаются металлической (Доктрина Лорентика, core стр. 373:
 * «конечности в металлической броне»): Панцирная и Силовая. Флак и Сетчатая —
 * ткань и синтетика, Аспектная — психопластик эльдар.
 * shortcut: признака «металл» у брони нет, «simple» (кольчуга, латы) сюда не входит; завести поле, если книга потребует.
 */
const METAL_ARMOUR_TYPES = new Set(["carapace", "power"]);

/** Установленная бионическая конечность или надетая металлическая броня (Доктрина Лорентика). */
export function hasBionicLimbOrMetalArmour(actor) {
  return itemsOf(actor).some(i => {
    if (i?.type === "implant") return BIONIC_LIMB_CATEGORIES.has(i.system?.category)
      && !!i.flags?.["warhammer-dbc"]?.installed && !i.flags?.["warhammer-dbc"]?.disabled;
    return i?.type === "armor" && !!i.system?.equipped && METAL_ARMOUR_TYPES.has(i.system?.armorType);
  });
}

/**
 * Имплант «Чёрный Панцирь / Black Carapace» хирургически установлен (не
 * просто лежит в инвентаре) и исправен. Снимает два штрафа силовой брони
 * (стр. 233): потерю Трейта Nimble (targetKeepsNimbleInArmour выше) и −10 на
 * тонкие манипуляции пальцами (wearsPowerArmourWithoutBlackCarapace ниже) —
 * общий читатель для обоих, вместо двух копий одной проверки.
 */
export function hasBlackCarapace(actor) {
  // Вульфен (Проклятье VI, rules/wulfen.mjs): «Чёрный Панцирь перестаёт давать связь с бронёй».
  return hasInstalledImplant(actor, "Black Carapace") && !hasNamed(actor, "Wulfen");
}

/**
 * Силовая Броня (стр. 233): «Накладывает штраф –10 на все тонкие манипуляции
 * пальцами. Черный Панцирь Космодесантников убирает этот штраф» — надета
 * (wearsPowerArmour, включает и Аспектную: громоздкость доспеха, не его
 * питание, не зависит от active) И нет установленного Чёрного Панциря.
 */
export function wearsPowerArmourWithoutBlackCarapace(actor) {
  return itemsOf(actor).some(i => i?.type === "armor" && i?.system?.equipped
    && POWER_ARMOUR_TYPES.has(i?.system?.armorType) && !isLightPowerArmour(i)) && !hasBlackCarapace(actor);
}

/**
 * Состоит ли актор в каждой из перечисленных фракций — считая нижестоящие.
 * Персонаж из III роты Несущих Слово подходит под условие «Хаос».
 *
 * Список означает «и», как у hasTalent/hasTrait: правило с альтернативами
 * пишется двумя правилами, а требование двух принадлежностей сразу иначе не
 * выразить.
 */
function inFactions(actor, wanted) {
  const mine = actorFactionKeys(actor);
  const byKey = getFactionIndex();
  return list(wanted).every(key => anySameOrDescendant(mine, key, byKey));
}

/**
 * Цели всех Талантов Ненависти актора разом (wdbc-1rno) — книга допускает
 * взять Ненависть несколько раз с разной специализацией («конкретный Бог,
 * конкретный орден»), targets суммируются. Опознаётся по имени Таланта
 * (itemHasName — любая половина двуязычного «Hatred / Ненависть»), не по
 * отдельному полю схемы: у Talent нет kind-метки «это Ненависть», только
 * имя и `system.targets`, выбранные игроком при получении (apps/target-
 * choice.mjs). «Цифровая Ненависть»/«Digital Hatred» и подобные другие
 * Таланты с тем же словом в имени НЕ совпадают — itemHasName сравнивает
 * половину имени целиком, а не подстроку.
 */
export function hatredTargetsOf(actor) {
  const out = [];
  for (const item of actor?.items ?? []) {
    if (item?.type !== "talent") continue;
    if (!itemHasName(item, "Hatred") && !itemHasName(item, "Ненависть")) continue;
    for (const t of item?.system?.targets ?? []) out.push(t);
  }
  // Гвозди Мясника (Берсерк Кхорна, Sahara 1-54b9): «Находясь в Ярости, он получает Талант Hatred (Все!)».
  // Ярость — system.inRage (сам файл rules/rage.mjs отсюда не импортируется: он импортирует этот).
  if (actor?.system?.inRage && (hasNamed(actor, "Butcher's Nails") || holdsCap(actor, "ability.butchersNails"))) {
    out.push({ kind: "all", ref: "", value: "", name: "Все!", img: "" });
  }
  // Метка Поработителя (Инзорцист): «Демоны … получают Талант Hatred против него» —
  // любой демон ненавидит носителя Метки (признак subjugator, rules/talent-targets.mjs).
  if (isDaemonActor(actor)) out.push({ kind: "feature", ref: "", value: "subjugator", name: "Поработитель (Метка)", img: "" });
  return out;
}

/**
 * Предметы-Таланты актора, подошедшие под условие по имени. Имя в условии
 * пишется литералом прямо в вызове itemHasName (а не массивом): именно так его
 * находит tools/capability-reachability.mjs, и Талант не числится «нечем
 * включить» (test/tools/capability-reachable-ratchet.test.mjs).
 */
function talentsWhere(actor, nameMatches) {
  return [...(actor?.items ?? [])].filter(i => i?.type === "talent" && nameMatches(i));
}

/**
 * Цели всех Талантов «Peer / Связи» актора (Sahara peer-ancient-warrior-…,
 * часть «а»): образец — hatredTargetsOf. Книга допускает несколько Связей с
 * разными группами, цели суммируются. Опознаётся по имени, как и Ненависть
 * (любая половина двуязычного имени, специализация в скобках отбрасывается).
 */
export function peerTargetsOf(actor) {
  return talentsWhere(actor, i => itemHasName(i, "Peer") || itemHasName(i, "Связи"))
    .flatMap(i => i.system?.targets ?? []);
}

/** Цели всех Талантов «Good Reputation / Хорошая Репутация» — то же, что peerTargetsOf. */
export function goodReputationTargetsOf(actor) {
  return talentsWhere(actor, i => itemHasName(i, "Good Reputation") || itemHasName(i, "Хорошая Репутация"))
    .flatMap(i => i.system?.targets ?? []);
}

/** Предел Уровня Таланта «Enemy / Враг» по книге: «Уровень: 1–3». */
export const ENEMY_MAX_LEVEL = 3;

/**
 * Уровень Врага: system.rating предмета (hasRating у записи пака) — НЕ верхний
 * «Уровень» листа Таланта, это system.tier (Ступень). Повторная покупка Врага
 * в пикере поднимает rating существующего предмета, не глядя на цели: сравнивает
 * имя и специализацию (rules/duplicate-grants.mjs::isSameTalent). Враг без
 * записанного Уровня (вручную созданный предмет) — первого; выше трёх книга
 * не знает, опечатка в поле не должна давать −100.
 */
export function enemyLevel(item) {
  const rating = Math.trunc(Number(item?.system?.rating) || 0);
  return Math.min(ENEMY_MAX_LEVEL, Math.max(1, rating));
}

/**
 * Таланты «Enemy / Враг» актора: у каждого свой Уровень и свои цели — Враг с
 * разными группами — разные предметы (у каждого свой rating). Уровень не сводится к целям, поэтому возвращаются пары, а
 * не плоский список, как у peerTargetsOf.
 *
 * @returns {{level: number, targets: object[]}[]}
 */
export function enemyTalentsOf(actor) {
  return talentsWhere(actor, i => itemHasName(i, "Enemy") || itemHasName(i, "Враг"))
    .map(item => ({ level: enemyLevel(item), targets: item.system?.targets ?? [] }));
}

/**
 * Предикаты, которым нужен КОНТЕКСТ БРОСКА, а не один актор: цель, оружие,
 * характеристика теста. Их нельзя спрашивать оттуда, где контекста нет —
 * например из записи Конструктора на предмете (rules/mech-when.mjs): она
 * вычисляется и вне броска, при выдаче и в предпросмотре, и тихий ответ «нет»
 * про несуществующую цель выключал бы механику молча.
 *
 * Список сверяется с кодом тестом (test/rules/when-predicates-bridge.test.mjs):
 * предикат, читающий ctx, обязан быть здесь.
 */
export const CTX_DEPENDENT_PREDICATES = new Set([
  "weaponClass", "attackMelee", "charNotIn", "charIn", "testSense",
  "targetHasTrait", "targetHasTalent", "targetIsDaemon", "targetLacksCondition", "targetHasCondition",
  "targetHasSize", "targetSizeMax", "targetKeepsNimbleInArmour", "targetHasFaction",
  "targetHasFieldPsyMod", "targetLacksSealedArmour", "avatarOfSlaughterOnBerserker", "hexMarkedPreyAllyBonus", "hasHatredTarget",
  "targetSerpentine",
  "legacyGuardianMarked", "targetPsykerOrDaemon", "targetSoulless", "targetIsAstartes", "targetIsPsyker",
  "targetHumanOrUnset", "targetIsHeretic",  // Культуры Легионов (пачка 11, 04.12.2026)
  "skillSpecialty",  // специализация группового Навыка в броске (66458029a)
  "targetWbMax"      // W.b цели не выше N (Величие: «W.b не выше ½PR»)
]);

/** Гравитация ниже этого значения (G) считается невесомостью/микро-гравитацией: ниже самой малой строки таблицы книги (0,2 G). */
export const WEIGHTLESS_BELOW_G = 0.2;

// Своя копия чтения Mechadendrite Use (rules/mechadendrites.mjs::mechadendriteTraining
// импортирует этот файл — обратный импорт замкнул бы круг).
function mechTrainingOf(actor) {
  const out = new Set();
  for (const i of actor?.items ?? []) {
    if (i?.type !== "talent" || !/mechadendrite use|использование мехадендритов/i.test(String(i.name ?? ""))) continue;
    const text = `${i.system?.specialization ?? ""},${/\(([^)]*)\)\s*$/.exec(String(i.name ?? ""))?.[1] ?? ""}`;
    for (const s of text.split(",").map(x => x.trim().toLowerCase())) {
      if (/^(weapon|оруж|боев)/.test(s)) out.add("weapon");
      if (/^(utility|утилит|служеб)/.test(s)) out.add("utility");
    }
  }
  return out;
}

export const PREDICATES = {
  race:    (actor, ctx, value) => list(value).includes(actor?.system?.race),
  subrace: (actor, ctx, value) => list(value).includes(actor?.system?.subrace),

  // Легион Геносемени (module/constants/legions.mjs, id — римская цифра, "VIII"
  // у Повелителей Ночи). Раса «astartes» одна на всех легионов, поэтому
  // легионные Таланты (папка пикера «Повелители Ночи») не выразить условием
  // `race` — нужен отдельный ключ (item-picker.mjs::talentGroupLock, wdbc-sauo).
  geneSeedLegion: (actor, ctx, value) => list(value).includes(actor?.system?.geneSeed?.legion),
  // Орден Геносемени: "V/destroyers" — легион/орден (мутации геносемени ордена бывают свои).
  geneSeedChapter: (actor, ctx, value) => {
    const gs = actor?.system?.geneSeed ?? {};
    return !!gs.chapter && list(value).includes(`${gs.legion}/${gs.chapter}`);
  },

  // Культура Легиона/Ордена (core-11 п.4, rules/legion-culture.mjs): может быть
  // чужого легиона (geneSeed.cultureLegion). Значение — "XII" (культура
  // легиона) или "I/vengeance" (своя культура ордена): `culture: ["I", "I/vengeance"]`.
  // Правило Культуры легиона орденам со своей Культурой не достаётся.
  culture: (actor, ctx, value) => {
    const key = cultureKeyOf(actor);
    return !!key && list(value).includes(key);
  },

  // Специализация группового Навыка в броске (ctx.group + ctx.specialty — их
  // кладёт бросок группового Навыка, sheets/actor-sheet.mjs). Значение —
  // { <группа>: ["рег.выражение", …] }: «Изначальная Истина» Несущих Слово
  // перебрасывает Forbidden Lore (Daemons/Heresy/Warp), а не любой Lore
  // (стр. 489, Аудит 29.11). Нет группы в значении или специализации — false.
  // W.b цели не выше N (Величие, стр. Мезмеризм: «только с персонажами… с W.b
  // не выше ½PR»). Цели в броске нет — условие не проверить, пропускаем (как
  // раньше: бонус был всегда); цель выбрана — сверяем.
  targetWbMax: (actor, ctx, value) => {
    const t = ctx?.targetActor;
    if (!t) return true;
    return (Number(t.system?.characteristics?.wp?.bonus) || 0) <= Number(value);
  },

  skillSpecialty: (actor, ctx, value) => {
    const group = String(ctx?.group ?? "").toLowerCase();
    const pats = value && typeof value === "object" ? value[group] : null;
    if (!Array.isArray(pats) || !ctx?.specialty) return false;
    return pats.some(p => new RegExp(p, "i").test(String(ctx.specialty)));
  },

  // Пси-Рейтинг не ниже указанного — общее условие книги (папки пикера
  // «Псайкер»/«Псайкана», wdbc-sauo), было в справочнике нереализованным
  // с самого этапа 1 плана.
  psyRatingMin: (actor, ctx, value) => (Number(actor?.system?.psyker?.rating) || 0) >= Number(value),

  sizeMax: (actor, ctx, value) => sizeOf(actor) <= Number(value),

  // База рукопашной атаки, которая ДЕРЖИТСЯ на акторе (system.meleeBase — как
  // Стойка; пустая — «Стандартная Атака»): `meleeBaseIs: ["charge"]`. Ключи —
  // MELEE_BASES (constants/combat.mjs). Видит только записанную Базу: выбор,
  // сделанный в окне атаки и ещё не записанный броском, правилу недоступен —
  // для порога самой атаки см. rules/berserker-talents.mjs::meleeBaseBonus.
  // Годится там, где Базу спрашивают вне окна: Состояние после Натиска, Черта
  // «пока держится Натиск», сторона цели (rules/hard-target.mjs).
  meleeBaseIs: (actor, ctx, value) => baseAspects(actor?.system?.meleeBase || "standard").some(part => list(value).includes(part))
    || list(value).includes(actor?.system?.meleeBase || "standard"),

  // В Ярости (system.inRage, тот же флаг, что читает weapon-properties.mjs
  // для weaponPropertyImmunityInRage) — простой тумблер, не полная механика
  // Ярости (wdbc-wyr3).
  inRage: (actor) => !!actor?.system?.inRage,

  // Обучен мехадендритам типа value ("utility"/"weapon") — Mechadendrite Use
  // (X). Бонусы утилитарных дендритов (wdbc-qbyvc) без обучения не действуют.
  mechadendriteTraining: (actor, ctx, value) => list(value).every(t => mechTrainingOf(actor).has(String(t))),

  // Носит ли надетую броню со свойством «Sealed / Закрытая» — шестой гейт
  // Механики (when.requireSealedArmour/negateSealedArmour, mech-when.mjs,
  // wdbc-1rno: «без гермодоспеха» у Миазм и подобных).
  wearsSealedArmour,

  // Носит ли Терминаторскую броню (dbc-10): when.predicates: { wearsTerminatorArmour: true }.
  wearsTerminatorArmour: (actor, ctx, value) => wearsTerminatorArmour(actor) === (value !== false),

  // Обут ли (Barefoot / Босоногий Ратлинга): `true` — обут, `false` — босиком.
  // Запись Конструктора ставит when.predicates: { wearsFootwear: false }.
  wearsFootwear: (actor, ctx, value) => wearsFootwear(actor) === (value !== false),

  // Есть свободная рука (rules/hands.mjs: занятых рук меньше, чем рук всего) — Сияющий Глаз «+10 Избегание,
  // пока рука пуста» (справка «Снаряжение» С-1). when.predicates: { freeHand: true }.
  // handsOccupied — сводка {used, free, …}, не число (QA 01.12: Сияющий Глаз не срабатывал никогда).
  freeHand: (actor, ctx, value) => ((Number(handsOccupied(actor)?.used) || 0) < maxHands(actor)) === (value !== false),

  // Уровень Ранения (documents/actor.mjs, rules/wound-tier.mjs): healthy/light/
  // heavy/dying, тот же ключ, что подписан в блоке РАНЫ на листе. Список — «в
  // списке», как у race/subrace/weaponClass: правило «Тяжело раненный или
  // хуже» пишется woundTier: ["heavy", "dying"].
  woundTier: (actor, ctx, value) => list(value).includes(actor?.system?.wounds?.tier),

  charMin: (actor, ctx, value) => Object.entries(value ?? {}).every(
    ([key, min]) => (Number(actor?.system?.characteristics?.[key]?.total) || 0) >= min),

  // Бонус характеристики не ниже указанного: charBonusMin: { s: 5 } — «S.b 5
  // и выше». НЕ заменяется на charMin: { s: 50 } (wdbc-vsma): Бонус — это не
  // «полное значение делить на десять», в него идут ступени Unnatural и
  // надбавки эффектов (rules/character.mjs: floor(total/10) + supernatural +
  // bonusFx + Черты и Пути). У Астартес с Unnatural Strength полное значение и
  // Бонус расходятся, и подмена одного другим врала бы именно там, где книга
  // говорит про Бонус чаще всего («требует S.b 5», «Бонус Силы меньше 7»).
  charBonusMin: (actor, ctx, value) => Object.entries(value ?? {}).every(
    ([key, min]) => (Number(actor?.system?.characteristics?.[key]?.bonus) || 0) >= min),

  // Градация Пути Азуриан (wdbc-4e60): «любой Путь Воина на уровне Следующий»
  // пишется pathGradeMin: { group: "Путь Воина", grade: "next" }, конкретный
  // Путь — key: "banshee". Сравнение «не ниже», как читается книжное «на
  // уровне X»: Мастер подходит там, где книга просит Следующего.
  //
  // Пути хранятся полем актора (system.paths), предметами не являются — и до
  // этого предиката ни одно правило не могло на них опереться вовсе.
  pathGradeMin: (actor, ctx, value) => hasPathGrade(actor?.system?.paths, value || {}),

  hasTalent: (actor, ctx, value) => hasNamed(actor, value),
  hasTrait:  (actor, ctx, value) => hasNamed(actor, value),
  // Модификация/система брони с этим именем стоит на надетой броне: `hasArmourMod: ["Thrusters"]`
  // (Стабилизатор Анвилус, стр. 238: «Flyer от Сопел 2 → 4» — без Сопел ему нечего усиливать).
  hasArmourMod: (actor, ctx, value) => list(value).some(name => [...(actor?.items ?? [])].some(i =>
    i?.type === "armorMod" && itemHasName(i, name) && !!actor.items.get?.(i.system?.installedOn)?.system?.equipped)),
  // Ни одной из этих модификаций на надетой броне: Сопла дают Flyer (2), только пока нет Анвилуса.
  lacksArmourMod: (actor, ctx, value) => !PREDICATES.hasArmourMod(actor, null, value),
  // «НЕТ ни одной из этих Черт/Талантов» (сверка главы I, Зверолюд): Символ
  // Власти Шамана снимает часть Отвращения к Порядку — записи Черты гейтятся
  // `when.predicates: { lacksTrait: "Symbol of Power" }`. Список — «ни одной
  // из», зеркально hasTrait (там список — «все»).
  lacksTrait: (actor, ctx, value) => !list(value).some(name => hasNamed(actor, name)),

  // Пустота Парии (rules/null-zones.mjs) — по Черте-метке, которую выдаёт
  // аура, а НЕ через hasRuleFlag: флаг собирается тем же движком правил, и
  // условие правила, спрашивающее флаг, зациклило бы сбор.
  inPariahVoid: (actor, ctx, value) => hasNamed(actor, PARIAH_VOID_TRAIT) === (value !== false),

  // В поле Дискорданта (Черта-метка ауры; rules/null-zones.mjs, task-be12).
  inDiscordantField: (actor, ctx, value) => hasNamed(actor, DISCORDANT_FIELD_TRAIT) === (value !== false),

  // Стоит в поле Haywire мощностью не ниже value (BONE-Head Огрина: 3+ —
  // автопровал тестов I). См. haywireFieldIntensity выше.
  haywireFieldMin: (actor, ctx, value) => haywireFieldIntensity(actor) >= Number(value),

  // Модулей Скитарии больше лимита ½ T.b (окр.▲) — «штраф –30 на все действия».
  // Таланты Skitarii Alpha (+1), Shifting Mantle (+2 про запас), Cyberdeacon
  // (кибернетика Механикум считается Модулем) — rules/skitarii-modules.mjs.
  // Под Мрачным Плачем поющего (rules/baleful-dirge.mjs).
  underBalefulDirge: (actor, ctx, value) => underBalefulDirge(actor) === (value !== false),

  skitariiModulesOverLimit: (actor, ctx, value) => modulesOverLimit(actor, {
    alpha: hasNamed(actor, "Skitarii Alpha"),
    mantle: hasNamed(actor, "Shifting Mantle"),
    cyberdeacon: hasNamed(actor, "Cyberdeacon")
  }) === (value !== false),

  // Демон — тип актора или Черта Daemonic («Демоны получают штраф −30…»).
  isDaemon: (actor, ctx, value) => isDaemonActor(actor) === (value !== false),

  // Цель броска — псайкер или демон (Пария: −60 вместо −30 к социальным).
  targetPsykerOrDaemon: (actor, ctx, value) => {
    const t = ctx?.targetActor;
    const hit = !!t && ((Number(t.system?.psyker?.rating) || 0) >= 1 || isDaemonActor(t));
    return hit === (value !== false);
  },

  // Цель — без души (другая Пария, машина, техника): социальный штраф Парии
  // «с персонажами, имеющими души» против неё не действует (task-1452).
  targetSoulless: (actor, ctx, value) => isSoullessActor(ctx?.targetActor) === (value !== false),

  // В ране актора торчит рог Чумоноса (Majestic Horns, 7, wdbc-1rno.10): метка
  // на акторе плюс неизвлечённое Проникающее в её локации — rules/lodged-horn.mjs.
  hasLodgedHorn: (actor, ctx, value) => hasLodgedHorn(actor) === (value !== false),

  // Цель броска — именно псайкер, БЕЗ демонов (Рога Кровожада: «Flame (3d10)
  // против псайкеров», wdbc-1rno.10). Признак тот же, что у листа (hud.mjs) и
  // rules/talent-targets.mjs: флаг system.isPsyker либо Пси-Рейтинг ≥ 1 —
  // NPC бестиария часто несёт только один из двух.
  targetIsPsyker: (actor, ctx, value) => {
    const t = ctx?.targetActor;
    const hit = !!t && (!!t.system?.isPsyker || (Number(t.system?.psyker?.rating) || 0) >= 1);
    return hit === (value !== false);
  },

  // Цель (или источник) теста — Космодесантник: раса с учётом Прошлого или
  // Черта «Astartes» — тот же признак, что rules/legacy-weapon.mjs::isAstartes.
  // Источник теста Морали (Страх) едет в том же ctx.targetActor
  // (rules/morale-test.mjs), поэтому «целью или источником которого»
  // (Angel Hunters, Йигори) — одно условие.
  targetIsAstartes: (actor, ctx, value) => {
    const t = ctx?.targetActor;
    const hit = !!t && (raceMatches(t.system, "astartes")
      || [...(t.items ?? [])].some(i => i?.type === "trait" && itemHasName(i, "Astartes")));
    return hit === (value !== false);
  },

  // Метка «до конца своего следующего Хода» без Состояния (rules/until-turn-end.mjs):
  // Венец Чувственности Насильников. Значение — ключ метки.
  untilTurnEnd: (actor, ctx, value) => untilTurnEndHeld(actor, String(value ?? "")),

  // Белые Консулы: «общение с или командование людьми». Переброс — выбор игрока
  // в окне, поэтому без цели он предлагается (игрок знает, с кем говорит); цель
  // выбрана — только человек (раса с учётом Прошлого, как targetIsAstartes).
  targetHumanOrUnset: (actor, ctx, value) => {
    const t = ctx?.targetActor;
    const hit = !t || raceMatches(t.system, "human");
    return hit === (value !== false);
  },

  // Пророки Пути: «с другими Хаоситами» — мировоззрение цели «Хаосит». Цели нет — нет.
  targetIsHeretic: (actor, ctx, value) => {
    const t = ctx?.targetActor;
    return (!!t && t.system?.alignment === "heretic") === (value !== false);
  },

  // Сцена актора в невесомости или микро-гравитации (окно «Окружающая Среда»,
  // гравитация < WEIGHTLESS_BELOW_G): Пустота в Венах Сквата (wdbc-9tpng) —
  // «для тестов ориентации и передвижения в невесомости или микро-гравитации».
  // Сцена — токена актора, иначе активная, если связанный актор стоит на ней (МИ может смотреть другую), иначе
  // текущая; нет сцены — не невесомость.
  weightlessScene: (actor, ctx, value) => {
    const live = globalThis.game?.scenes?.active;
    const onLive = !!actor?.id && [...(live?.tokens ?? [])].some(t => t.actorLink && t.actorId === actor.id);
    const scene = actor?.token?.parent ?? (onLive ? live : null) ?? globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;
    const g = scene ? Number(readEnvForScene(scene).gravity) : 1;
    return (Number.isFinite(g) && g < WEIGHTLESS_BELOW_G) === (value !== false);
  },

  weaponClass: (actor, ctx, value) => list(value).includes(ctx?.weapon?.system?.weaponClass),

  // Характеристика ТЕКУЩЕГО теста НЕ входит в список — «для всех тестов,
  // кроме T/Inf/Cor» (Отравление, Усталость, стр. 30-31/33): список — «не
  // любой из», как у targetLacksCondition, отрицание зашито в саму функцию
  // (готового «not» в `when` нет, см. комментарий там). ctx.char пуст у
  // теста без характеристики (напр. чистый Приём) — тогда список ничего не
  // исключает, правило действует.
  charNotIn: (actor, ctx, value) => !list(value).includes((ctx?.char || "").toLowerCase()),

  // Обратное charNotIn — характеристика теста ВХОДИТ в список. Нужен, когда
  // список короче через «входит», чем через «не входит» (Гангрена, стр.
  // 30-31, wdbc-r5o7.5: −20 именно на Int/Per/WP/Fel/Inf, а не «всё, кроме
  // WS/BS/S/T/Ag»). Тест без характеристики — список не включает пустую
  // строку, предикат не срабатывает (симметрично charNotIn).
  charIn: (actor, ctx, value) => list(value).includes((ctx?.char || "").toLowerCase()),

  // Актор цели лежит в ctx.targetActor, а не в ctx.target: в контексте броска
  // (rules/match-context.mjs) имя `target` занято флагом «бросок нацелен», и на
  // этапе 2 плана оба контекста сошлись в одном объекте.
  targetHasTrait: (actor, ctx, value) => hasNamed(ctx?.targetActor, value),

  // Цель броска — носитель Таланта/Черты (hasNamed ищет и то и другое):
  // Отверженный — силы на него бьют с −10 (rules/library/core.mjs).
  targetHasTalent: (actor, ctx, value) => !!ctx?.targetActor && hasNamed(ctx.targetActor, value),

  // Цель броска — демон (тип актора или Черта Daemonic): Отверженный штрафует
  // Сопротивление силам демонических псайкеров. В ctx.targetActor Сопротивления
  // лежит кастер (hooks.mjs, genericTest).
  targetIsDaemon: (actor, ctx, value) => !!ctx?.targetActor && isDaemonActor(ctx.targetActor) === (value !== false),

  // Противоположность targetHasTrait по состояниям, не по Чертам: «нет ни
  // одного из перечисленных состояний X» (ключи — CONDITIONS_DEF в
  // constants/conditions.mjs, напр. "stunned"/"helpless"). Список — не «и»,
  // как у hasTalent, а поэлементное «нет», иначе «Оглушён ИЛИ Беспомощен» было
  // бы не выразить одним условием. Нужна как есть, а не через отрицание в
  // данных — `when` в rules/collect.mjs требует ото ВСЕХ условий true разом
  // (AND), готового «not» нет, поэтому отрицание зашито в саму функцию.
  targetLacksCondition: (actor, ctx, value) =>
    list(value).every(key => !ctx?.targetActor?.system?.conditions?.[key]),

  // Пара к targetLacksCondition — но «или», не «и»: у САМОГО актора есть хотя
  // бы одно из перечисленных Состояний (wdbc-r5o7, module/rules/library/
  // conditions.mjs). Список — «Оглушён ИЛИ Ошеломлён» одним условием, как и
  // у targetHasCondition ниже.
  hasCondition: (actor, ctx, value) =>
    list(value).some(key => !!actor?.system?.conditions?.[key]),

  // Какое из пяти чувств проверяет этот тест Внимательности/Восприятия (необязательный
  // выбор в окне теста, ctx.sense: sight|hearing|touch|smell|taste). Без выбора ни одно
  // правило с testSense не срабатывает — тест остаётся «общим на все чувства».
  testSense: (actor, ctx, value) => !!ctx?.sense && list(value).includes(ctx.sense),

  // Ослеплён по-настоящему (wdbc-x1nz.2.89): свой флаг ИЛИ оба глаза потеряны
  // (isBlindedActor выше) — hasCondition одного ключа не видит второй путь.
  // `isBlinded: true` — Ослеплён, `false` — нет. Альтернативные чувства
  // (Sonar Sense/Unnatural Senses) здесь НЕ проверяются: их снимает
  // вытеснение (rules/library/conditions.mjs, conditions.blinded.altSenses),
  // иначе Возможность Конструктора пришлось бы спрашивать изнутри отбора
  // правил — рекурсия collectRules → предикат → collectRules.
  isBlinded: (actor, ctx, value) => isBlindedActor(actor) === (value !== false),

  // Слепое Зрение без шлема — альтернативные чувства (Talent Blindsight):
  // входит в anyOf правила conditions.blinded.altSenses.
  blindsightActive: (actor, ctx, value) => blindsightActive(actor) === (value !== false),

  // Дар Одержимого в Проявлении (manifestedGift ниже): `{ manifestedGift: "Варп-Зрение" }`.
  // Входит в anyOf conditions.blinded.altSenses — Варп-Зрение снимает штрафы Ослепления (живая проверка pr-584-ws-30).
  manifestedGift: (actor, ctx, value) => manifestedGift(actor, String(value ?? "")),

  // «Рядовой» (корбук стр. 4, system.rankAndFile): `true` — Рядовой, `false` —
  // чемпион. Гейт записей, которых у Рядовых по книге нет (Черты Человека).
  rankAndFile: (actor, ctx, value) => !!actor?.system?.rankAndFile === (value !== false),

  // Бионическая конечность или металлическая броня (Доктрина Лорентика, core стр. 373).
  // Долговечные записи с этим условием пересобирает syncGearGatedEffects (apps/mechanics.mjs).
  bionicOrMetalArmour: (actor, ctx, value) => hasBionicLimbOrMetalArmour(actor) === (value !== false),

  // То же самое, но про цель броска (ctx.targetActor) — «атаки по Поваленной
  // цели» и подобные правила со стороны атакующего.
  targetHasCondition: (actor, ctx, value) =>
    list(value).some(key => !!ctx?.targetActor?.system?.conditions?.[key]),

  // Ненулевой Размер — гейт core.sizeToHit/core.sizeStealth (rules/library/
  // core.mjs): без него строка с «(+0)» лезла бы в чек-лист на каждом броске
  // против обычного человека, а не только там, где Размер реально что-то даёт.
  hasSize:       (actor, ctx) => hitSizeOf(actor) !== 0,
  // Момент Гладиатора (rules/momentum.mjs): очков не меньше N — правило +5 за очко не лезет в чужие тесты.
  momentumMin:   (actor, ctx, value) => momentumPoints(actor) >= (Number(value) || 1),
  // Бестелесный (rules/incorporeal.mjs): состояние «на бестелесном плане» сейчас.
  incorporeal:   (actor, ctx, value) => isIncorporealNow(actor) === !!value,
  targetHasSize: (actor, ctx) => hitSizeOf(ctx?.targetActor) !== 0,
  // Атака рукопашная (true) или стрелковая (false) — по режиму самой атаки (ctx.isMelee), а не по классу оружия:
  // у винтовки есть рукопашный профиль (приклад, штык), и Верный/Выверенный Удар должны работать на нём
  // (Sahara pyromaniac-20, размерный штраф для рукопашного профиля стрелкового оружия).
  attackMelee: (actor, ctx, value) => !!ctx?.isMelee === !!value,
  // Размер ЦЕЛИ не больше порога (в той же «таблице попадания», что targetHasSize):
  // `targetSizeMax: -1` — «цель меньше Размера 0». Нужен Талантам В Яблочко/
  // Меткий Стрелок (Стрелок, Sahara 3-5fbf): они снимают часть штрафа за малый
  // Размер, поэтому срабатывают только там, где этот штраф вообще есть.
  targetSizeMax: (actor, ctx, value) => !!ctx?.targetActor && hitSizeOf(ctx.targetActor) <= Number(value),

  // «Позволяет сохранять Трейт Nimble в силовой броне» (имплант «Чёрный
  // Панцирь / Black Carapace», DoomBC — ГЕНОСЕМЯ) — без брони условие не
  // проверяется вовсе, Проворный сам по себе Чёрного Панциря не требует.
  targetKeepsNimbleInArmour: (actor, ctx) => {
    const t = ctx?.targetActor;
    if (!wearsPowerArmour(t)) return true;
    return hasBlackCarapace(t);
  },

  // Хирургически установленный и исправный имплант с этим именем: { hasInstalledImplant: "Preomnor" }.
  hasInstalledImplant: (actor, ctx, value) => list(value).every(name => hasInstalledImplant(actor, name)),

  // «Накладывает штраф –10 на все тонкие манипуляции пальцами. Черный
  // Панцирь Космодесантников убирает этот штраф» (стр. 233, та же глава, что
  // targetKeepsNimbleInArmour выше) — здесь про самого АКТОРА (тест Навыка он
  // совершает сам, не как цель чужого броска), поэтому `ctx.targetActor` не
  // при чём и отдельный предикат, а не переиспользование того.
  wearsPowerArmourWithoutBlackCarapace,

  // Цель без надетой герметичной брони (wdbc-1rno.11, Миазмы: «если он не
  // носит герметический доспех или скафандр… бонус +40 на попытки отследить
  // его по запаху») — тот же wearsSealedArmour, но про ЦЕЛЬ броска.
  targetLacksSealedArmour: (actor, ctx) => !!ctx?.targetActor && !wearsSealedArmour(ctx.targetActor),

  // Подавляющее поле друкхарийской брони цели (wdbc-j8cn): штраф чужим
  // психотестам лежит в system.fieldPsyMod (rules/character/armour.mjs) и
  // есть, только пока режим реально включён.
  targetHasFieldPsyMod: (actor, ctx) => (Number(ctx?.targetActor?.system?.fieldPsyMod) || 0) !== 0,

  // Принадлежность к фракции — своя и у цели. Обе считают нижестоящие: условие
  // «Хаос» подходит и роте в составе его легиона, обратное неверно.
  hasFaction: (actor, ctx, value) => inFactions(actor, value),

  // У социального теста цели-токена нет вовсе: фракцию собеседника игрок
  // выбирает в диалоге, и она приезжает в ctx.socialFaction одним ключом.
  // Поэтому смотрим сначала туда, и только потом на выделенного актора.
  targetHasFaction: (actor, ctx, value) => {
    const byKey = getFactionIndex();
    if (ctx?.socialFaction)
      return list(value).every(key => isSameOrDescendant(ctx.socialFaction, key, byKey));
    return inFactions(ctx?.targetActor, value);
  },

  // Ненависть (wdbc-1rno) — подходит ли ТЕКУЩАЯ цель броска (ctx.targetActor)
  // хоть под одну цель хоть одного Таланта Ненависти актора. В отличие от
  // остальных предикатов здесь нет `value`: набор целей не одинаков у всех
  // обладателей Таланта (игрок выбирает его сам), поэтому читается не
  // литерал из данных условия, а собственный `system.targets` предмета.
  hasHatredTarget: (actor, ctx) => anyTargetMatches(hatredTargetsOf(actor), ctx),

  // Безграничное Тщеславие Наги (rules/library/naga.mjs): цель броска —
  // змееподобное существо (Нага, Сслит, мутант со змеиной субмутацией).
  targetSerpentine: (actor, ctx) => isSerpentine(ctx?.targetActor),

  // Avatar of Slaughter/Аватар Резни (wdbc-sk8s): цель провалила тест W−10
  // против Берсерка → до конца боя −20 на все атаки и манёвры, направленные
  // НА Берсерка (так в книге; до сверки 03.11.2026 читалось наоборот — «не на
  // Берсерка»). Метка — на самом акторе (module/combat/avatar-of-slaughter.mjs),
  // читается здесь, а не через cross-actor источник (в отличие от Adjutant):
  // условие целиком про самого актора и то, кого он сейчас атакует. Нет
  // определённой цели (ctx.targetActor пуст) — штрафа нет: утверждать, что
  // бьют именно Берсерка, нечем.
  avatarOfSlaughterOnBerserker: (actor, ctx) => {
    const mark = actor?.getFlag?.("warhammer-dbc", "avatarOfSlaughterMark");
    if (!mark?.berserkerUuid) return false;
    return !!ctx?.targetActor?.uuid && ctx.targetActor.uuid === mark.berserkerUuid;
  },

  // Защитник/vigilant 8-8, Оружие Наследия, стрелковая ветка (wdbc-1rno.35,
  // стр. 428): «Цель, по которой стреляли из этого оружия, до начала её
  // следующего Хода получает штраф −30 на атаки по персонажу.» Метка — НА
  // САМОЙ ЦЕЛИ (тот же приём, что avatarOfSlaughterOnBerserker выше, но
  // направление обратное: штраф срабатывает, когда меченый атакует ИМЕННО
  // отметившего, не «любого кроме»). Гасится общим реестром turn-flags.mjs
  // на старте её же следующего Хода — сама метка живёт weaponId стрелка
  // (не нужен здесь, штраф безусловный, если совпал targetActor).
  legacyGuardianMarked: (actor, ctx) => {
    const mark = actor?.getFlag?.("warhammer-dbc", "legacyGuardianMark");
    if (!mark?.shooterUuid) return false;
    return ctx?.targetActor?.uuid === mark.shooterUuid;
  },

  // Hex-Marked Prey/Проклятая Метка (Талант, Шаман Зверолюдей, wdbc-xxb7):
  // «Пока метка активна, все зверолюди-союзники получают +15 на атаки
  // против этой цели.» Метка живёт на ЦЕЛИ (module/combat/
  // beastman-shaman.mjs::applyHexMarkedPrey), поэтому cross-actor чтение —
  // ctx.targetActor, не сам actor (в отличие от avatarOfSlaughterOnBerserker
  // выше, где метка на самом акторе). «Зверолюди-союзники» — раса
  // effectiveRace(actor.system)==="beastman" (rules/race.mjs): чистое поле
  // актора, доступное предикату без canvas/disposition.
  //
  // `value` (wdbc-w8z4, god-ответвления): необязательный фильтр по
  // Покровительству, под которым была наложена метка (mark.god). Общий
  // безусловный бонус пишет `when: { hexMarkedPreyAllyBonus: true }` —
  // булево/пустое значение god не фильтрует, ведёт себя как раньше. God-
  // специфичное правило (Кхорн: Proven(3), Нургл: Toxic(1) на попаданиях
  // союзников, rules/library/beastman-shaman.mjs) пишет god строкой:
  // `when: { hexMarkedPreyAllyBonus: "khorne" } }`.
  hexMarkedPreyAllyBonus: (actor, ctx, value) => {
    const mark = ctx?.targetActor?.getFlag?.("warhammer-dbc", "hexMarkedPrey");
    if (!mark) return false;
    if (!raceMatches(actor?.system, "beastman")) return false;
    if (typeof value === "string" && value) return mark.god === value;
    return true;
  }
};

/**
 * Элитный архетип у актора — тремя источниками: строка в шапке
 * (`system.eliteArchetype`), список дополнительных (`eliteArchetypesExtra`)
 * или предмет типа eliteArchetype. Архетип бывает и предметом (куплен
 * пикером), и строкой (вписан руками/со старого листа) — обе формы отпирают
 * одно и то же. Раньше жил копиями в character-context и item-picker.
 *
 * `name` принимает и одну половину («Феларх»), и полное двуязычное имя
 * («Felarch / Феларх»): совпадение любой половины искомого с любой половиной
 * источника достаточно — старые архетипы записаны только русской половиной,
 * новые полным именем, и обе формы встречаются с обеих сторон сверки
 * (wdbc-91o8). Служебный префикс [WIP] у имени при сверке отбрасывается.
 */
export function hasEliteArchetype(actor, name) {
  const wanted = String(name ?? "").split("/").map(s => s.trim()).filter(Boolean);
  if (!wanted.length) return false;
  const sys = actor?.system || {};
  const sources = [
    sys.eliteArchetype,
    ...(sys.eliteArchetypesExtra || []),
    ...[...(actor?.items ?? [])].filter(i => i?.type === "eliteArchetype").map(i => i?.name)
  ].map(n => ({ name: String(n ?? "").replace(/^\[WIP\]\s*/, "") }));
  return wanted.some(w => sources.some(src => itemHasName(src, w)));
}

/**
 * Одержимый (DoomBC_Core 129-132): ручной чекбокс Хаосита ЛИБО Элитный
 * архетип «Одержимый». Один предикат на вкладку листа и на гейт папки
 * «Таланты одержимых» в пикере — иначе вкладка открыта, а Дары не купить.
 */
export function isPossessed(actor) {
  const sys = actor?.system || {};
  return (sys.alignment === "heretic" && !!sys.possessed) || hasEliteArchetype(actor, "Одержимый");
}

/**
 * Может ли персонаж проявлять демона (авто-эффекты Проявления, rules/character.mjs):
 * ручной чекбокс «Одержимый» ЛИБО Элитный архетип «Одержимый». Покупка архетипа
 * флаг system.possessed не ставит, а вкладка Одержимого от неё открывается
 * (isPossessed), так что одного флага мало: Дар «Гигант» давал +10 к текущим Ранам
 * без +10 к максимуму (Sahara 20-10-caa0). Мировоззрение, в отличие от isPossessed,
 * не проверяется — Проявление «еретиком» не ограничено (DoomBC 129-132).
 */
export function canManifestPossession(actor) {
  return isPossessedActor(actor);
}

/**
 * Дары Одержимого (module/constants/possession.mjs::POSSESSION_GIFTS) —
 * предметы-таланты с двуязычным именем «Английское / Дар: Русское» (wdbc-rc5z).
 * Раньше этот префикс был договором между rules/character.mjs (точное
 * совпадение ВСЕЙ строки имени с «Дар: X» — не срабатывало на реальные
 * бигвальные записи пака) и sheets/tabs/possession.mjs (name.startsWith,
 * та же ошибка — реальное имя начинается с английской половины, не с
 * префикса), закреплён только комментариями в двух местах.
 */
export const GIFT_NAME_PREFIX = "Дар: ";

/** Флаг выключенного Дара (кнопка на вкладке «Одержимость»): Дар остаётся на листе, но не действует. */
export const GIFT_OFF_FLAG = "giftOff";

/** Имя Дара из имени предмета «… / Дар: X» или "". */
export function giftNameOfItem(i) {
  if (i?.type !== "talent") return "";
  for (const part of String(i?.name ?? "").split("/")) {
    const p = part.trim();
    if (p.startsWith(GIFT_NAME_PREFIX)) return p.slice(GIFT_NAME_PREFIX.length).trim();
  }
  return "";
}

/** Имена Даров на акторе — включая выключенные (каталог: «есть на листе»). */
export function ownedGiftNamesOf(actor) {
  return new Set([...(actor?.items ?? [])].map(giftNameOfItem).filter(Boolean));
}

/** Имена ВКЛЮЧЁННЫХ Даров: выключенный Дар не даёт бонусов и не входит в предел активных. */
export function giftNamesOf(actor) {
  const out = new Set();
  for (const i of actor?.items ?? []) {
    if (i?.flags?.["warhammer-dbc"]?.[GIFT_OFF_FLAG]) continue;
    const name = giftNameOfItem(i);
    if (name) out.add(name);
  }
  return out;
}

/**
 * Дар действует прямо сейчас: актор может проявлять демона, демон проявлен
 * (system.possession.manifested) и Дар есть среди его Талантов. Тот же гейт,
 * что у числовых Даров в rules/character.mjs, — для мест, которые читают Дар
 * не при пересчёте листа (окно атаки по Одержимому: «Завеса Тьмы»).
 */
export function manifestedGift(actor, giftName) {
  if (!canManifestPossession(actor) || !actor?.system?.possession?.manifested) return false;
  return giftNamesOf(actor).has(giftName);
}

/** Предмет — Дар Одержимого (имя «… / Дар: X»): действует только в Проявлении. */
export function isPossessionGiftItem(item) {
  return item?.type === "talent" && String(item?.name ?? "").includes(GIFT_NAME_PREFIX);
}

/**
 * Варп-Зрение сейчас (Разобрать 6plo6): Черта или Талант Warp Sight; Дар «Варп-Зрение» —
 * только пока демон проявлен (раньше код видел одни Черты, а Дар считал всегда).
 */
export function hasWarpSightNow(actor) {
  const named = [...(actor?.items ?? [])].some(i => (i?.type === "trait" || i?.type === "talent")
    && !isPossessionGiftItem(i) && (itemHasName(i, "Warp Sight") || itemHasName(i, "Варп-Зрение")));
  return named || manifestedGift(actor, "Варп-Зрение");
}
