// module/rules/runic-weave.mjs
// ════════════════════════════════════════════════════════════════════════════
//  РУНИЧЕСКИЕ ВЯЗИ (корбук стр. 433-434, книга «VI. МИСТИКА»).
//  На один предмет (броню/оружие) можно нанести не более двух вязей — одну
//  изнутри, одну снаружи. Действует только ОДНА: та, что ближе к телу
//  (внутренняя перекрывает внешнюю). Если нанесена только одна — активна она,
//  независимо от стороны.
// ════════════════════════════════════════════════════════════════════════════

const POSITION_RANK = { inner: 0, outer: 1, "": 1 };

/**
 * Из списка вязей, нанесённых на ОДИН И ТОТ ЖЕ предмет (уже отфильтрованных
 * по installedOn), возвращает id действующей — та, что ближе к телу
 * (wornPosition:"inner" побеждает "outer"/не заданное); при равенстве —
 * первая по порядку (стабильная сортировка).
 * @param {{id:string, wornPosition:string}[]} weaves
 * @returns {string|null}
 */
export function activeRunicWeaveId(weaves) {
  if (!weaves?.length) return null;
  let best = weaves[0];
  for (const w of weaves.slice(1)) {
    if ((POSITION_RANK[w.wornPosition] ?? 1) < (POSITION_RANK[best.wornPosition] ?? 1)) best = w;
  }
  return best.id;
}

// Локации брони — те же ключи, что поля AP у data/item/armor.mjs и
// system.armorCorrosion актора.
const ARMOR_LOCS = ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"];

/**
 * core-9 п.1.1 (стр. 433): «Вязи снаружи брони повреждаются, если броня получает
 * эффекты, снижающие её AP, но ремонт брони, снимающий эти эффекты, восстанавливает
 * и целостность вязи». Живой запрос без флага: стойкая потеря AP копится в
 * system.armorCorrosion актора по локациям (Разъедающее, Касание Энтропии), а
 * ремонт её обнуляет — значит, и вязь «чинится» сама.
 * Повреждена вязь снаружи надетой брони, если хоть одна закрытая бронёй локация
 * потеряла AP. Внутреннюю вязь и вязь на оружии это не трогает.
 * @param {{system:{wornPosition?:string}}} weave
 * @param {{type:string, system:object}|null} host  носитель вязи
 * @param {Record<string,number>|null} corrosion  system.armorCorrosion актора
 */
export function isOuterWeaveDamaged(weave, host, corrosion) {
  if (weave?.system?.wornPosition !== "outer" || host?.type !== "armor" || !corrosion) return false;
  return ARMOR_LOCS.some(k => (Number(host.system?.[k]) || 0) > 0 && (Number(corrosion[k]) || 0) > 0);
}

/** Все вязи актора, нанесённые на тот же предмет, что и данная (сам предмет включён). */
export function siblingRunicWeaves(actorItems, item) {
  const installedOn = item.system?.installedOn || "";
  if (!installedOn) return [item];
  return (actorItems ?? []).filter(i =>
    i.type === "runicWeave" && i.system?.installedOn === installedOn);
}

// ── Длань Кольценосца / Длань Владыки Колец (стр. 433–434, Sahara runic-weaves-29) ──
// «+5 (+10) на ритуалы с кругами». Читается ритуалами движкового или книжного
// типа «Ритуальный круг» (constants/rituals.mjs, apps/ritual-cast.mjs::ritualThreshold).
// Две вязи на одном носителе не складываются — берётся большая (обе описывают
// одно умение замыкать круг, вторая лучше первой). Действие «замкнуть круг
// полудействием / свободным» не моделируется: отдельного действия у Круга нет.
export const RING_WEAVES = [
  { key: "runicWeave.handOfTheLordOfRings", label: "Длань Владыки Колец", bonus: 10 },
  { key: "runicWeave.handOfTheRingbearer", label: "Длань Кольценосца", bonus: 5 }
];

/** Ритуал — с кругом (движковый тип или книжный тип предмета). */
export function isCircleRitual(R, item) {
  return R?.type === "circle" || item?.system?.ritualType === "circle";
}

/**
 * Бонус вязи к ритуалу с кругом: { label, bonus } или null.
 * @param {(key:string)=>boolean} has  есть ли у ритуалиста ключ Возможности
 */
export function ringWeaveBonus(has, R, item) {
  if (!isCircleRitual(R, item)) return null;
  return RING_WEAVES.find(w => has(w.key)) ?? null;
}

// ── Стяг Предводителя (стр. 433, core-9) ────────────────────────────────────
// «+10 на Демоническое Владычество над низшими демонами и демоническими
// зверями, но только если они видят вязь». Ранги — constants/demon-mechanics.mjs
// (DEMON_RANKS): всё ниже Герольда, кроме безранговых. «Видят вязь» не
// проверяется: Стяг носят напоказ, по умолчанию демон его видит (вопрос
// Сергею — галочка в окне, если нужно).
export const BANNER_KEY = "runicWeave.bannerOfTheLeader";
export const BANNER_BONUS = 10;
export const BANNER_RANKS = ["minor", "lesserNoPatron", "lesser", "exalted", "beast", "greaterBeast"];

/** Бонус Стяга к Владычеству над этим демоном (0 — не положен). */
export function bannerDominionBonus(has, demon) {
  return has(BANNER_KEY) && BANNER_RANKS.includes(String(demon?.system?.rank || "")) ? BANNER_BONUS : 0;
}

// ── Выгорающие вязи (Жнец — 3 применения; стр. 434) ──────────────────────────
// «С каждым применением вязь частично выгорает и после N использований теряет
// все мистические свойства». Счётчик — флаг на самой вязи; выгоревшая вязь
// перестаёт быть активной (apps/effects.mjs::isItemActive), то есть её ключ
// Возможности пропадает сам.
export const RUNE_USES_FLAG = "runeUses";
export const RUNE_BURNED_FLAG = "runeBurnedOut";
export const REAPER_KEY = "runicWeave.reaper";
export const REAPER_USES = 3;

const NS = "warhammer-dbc";

/** Вязь выгорела. */
export const isRuneBurnedOut = item => !!item?.flags?.[NS]?.[RUNE_BURNED_FLAG];

/** Первая невыгоревшая вязь актора, несущая этот ключ Возможности. */
export function weaveItemWithKey(actor, key) {
  return [...(actor?.items ?? [])].find(i => i?.type === "runicWeave" && !isRuneBurnedOut(i)
    && (i.flags?.[NS]?.mechanics ?? []).some(g => (g?.entries ?? [])
      .some(e => e?.kind === "capability" && e.capabilityKey === key))) ?? null;
}

/** После применения: новый счётчик и выгорела ли. */
export function weaveAfterUse(item, maxUses) {
  const used = (Number(item?.flags?.[NS]?.[RUNE_USES_FLAG]) || 0) + 1;
  return { used, burnedOut: used >= maxUses, left: Math.max(0, maxUses - used) };
}

/** Жнец: Выжигание Души нанесло вдвое больше максимума Ран цели. */
export function reaperTriggers(damage, targetMaxWounds) {
  const max = Number(targetMaxWounds) || 0;
  return max > 0 && (Number(damage) || 0) >= 2 * max;
}

// ── Глоток Реальности (стр. 434, core-9) ─────────────────────────────────────
// «Если персонаж проваливает тест против свойства Hallucinogenic, он может
// пройти тест на W+0, и при Успехе считается, что прошел тест». Читает
// hooks.mjs::_applyWeaponPropEffect. «Должна быть нанесена на броню или
// одежду со шлемом или капюшоном» — подсказка при нанесении, кодом не проверяется.
export const SIP_OF_REALITY_KEY = "runicWeave.sipOfReality";

// ── Корона Шипов (стр. 434, core-9) ──────────────────────────────────────────
// «1d10 непоглощаемого X Dmg в голову любому противнику, что пытался
// воздействовать на персонажа психосилой… что позволяет встречный тест на W,
// и проиграл». Срабатывает в сравнении встречного теста Сопротивления
// психосиле (sheets/actor-sheet.mjs::_maybePostOpposedComparison).
export const CROWN_OF_THORNS_KEY = "runicWeave.crownOfThorns";
export const CROWN_OF_THORNS_DAMAGE = "1d10";

/** Корона Шипов срабатывает: психическая атака, встречный тест на W, носитель победил. */
export function crownOfThornsTriggers({ psychic, charKey, winner }) {
  return !!psychic && charKey === "wp" && winner === "theirs";
}

// ── Рунная Броня Фенриса (стр. 434, core-9) ──────────────────────────────────
// «Не перегружающийся чародейский щит-дефлектор 1-65 против урона от психосил
// (кроме непрямых), Варп-оружия и Выжигания Души. Должна быть нанесена
// снаружи брони». Живой запрос: катится вместо обычного щита на таком
// попадании (combat/damage.mjs) и перед уроном Выжигания (hooks.mjs). Чародейский —
// Освящённое оружие его пропускает, как прочие варп-щиты.
export const FENRIS_KEY = "runicWeave.runicArmourOfFenris";
export const FENRIS_RATING = 65;

/** Щит Фенриса участвует в этом попадании. */
export function fenrisApplies({ warpWeapon = false, psychicPower = false, psychicIndirect = false, soulBurn = false, sanctified = false } = {}) {
  if (sanctified) return false;
  return !!(soulBurn || warpWeapon || (psychicPower && !psychicIndirect));
}

// ── Совиное Перо (стр. 433, core-9) ──────────────────────────────────────────
// «Вязь включает личную руну псайкера… Псайкер получает бонус +15 при
// манифестации психосил, чьей единственной целью является носитель вязи».
// Чья руна — flags.warhammer-dbc.runeOwnerUuid на самой вязи (uuid актора-
// псайкера; поле на листе вязи — роль UI). Пусто — бонуса нет никому.
// «+30 Пси-чутью при определении сил на носителе» — галочкой в окне теста
// Пси-чутья у псайкера, чья руна вписана (owlFeatherSenseRules, 9-core):
// какую силу и на ком определяют, подтверждает игрок.
export const OWL_FEATHER_KEY = "runicWeave.owlFeather";
export const OWL_FEATHER_BONUS = 15;
export const RUNE_OWNER_FLAG = "runeOwnerUuid";

/**
 * Бонус Совиного Пера к психотесту: единственная цель несёт действующую вязь
 * с руной этого псайкера.
 * @param {{uuid:string}} caster
 * @param {object[]} targets  акторы целей
 * @param {(actor:object, key:string)=>boolean} has  есть ли у актора ключ Возможности
 */
export function owlFeatherBonus(caster, targets, has) {
  const list = (targets ?? []).filter(Boolean);
  if (list.length !== 1 || !caster?.uuid) return 0;
  const [t] = list;
  if (!has(t, OWL_FEATHER_KEY)) return 0;
  const weave = weaveItemWithKey(t, OWL_FEATHER_KEY);
  return weave?.flags?.[NS]?.[RUNE_OWNER_FLAG] === caster.uuid ? OWL_FEATHER_BONUS : 0;
}

export const OWL_FEATHER_SENSE_BONUS = 30;

/**
 * Правила Совиного Пера для псайкера-владельца руны: галочка +30 к Пси-чутью
 * «силы на носителе» за каждого носителя вязи с его руной (источник
 * «owlFeatherSense», sources.mjs).
 * @param {{uuid:string}} psyker
 * @param {Iterable<object>} actors  акторы мира
 */
export function owlFeatherSenseRules(psyker, actors) {
  if (!psyker?.uuid) return [];
  const out = [];
  for (const wearer of actors ?? []) {
    const weave = weaveItemWithKey(wearer, OWL_FEATHER_KEY);
    if (!weave || weave.flags?.[NS]?.[RUNE_OWNER_FLAG] !== psyker.uuid) continue;
    const s = weave.system ?? {};
    if (!s.installedOn && s.installedOnType !== "region" && s.installedOnType !== "vehicle") continue;
    const label = `Совиное Перо: силы на ${wearer.name ?? "носителе"}`;
    out.push({ id: `owlFeatherSense.${wearer.id ?? wearer.uuid}`, label, when: {},
      effects: [{ kind: "rollBonus", target: "skill:psyniscience", value: OWL_FEATHER_SENSE_BONUS, label }] });
  }
  return out;
}

// ── Письмена Крови (стр. 433, core-9) ────────────────────────────────────────
// Помещение: «Псайкер, манифестирующий психосилу, находясь в помещении,
// получает эPR силы непоглощаемого R Dmg в голову и Кровотечение». Вязь на
// Регионе (regions/runic-weave-zone.mjs) клонирует себя тем, кто стоит внутри, —
// значит у манифестирующего внутри есть ключ. Читает sheets/tabs/psychic.mjs.
export const BLOOD_SCRIPT_KEY = "runicWeave.bloodScript";

// ── Бурлящий Поток (стр. 434, core-9) ────────────────────────────────────────
// «Любой персонаж, манифестирующий психосилу… в пределах 4 м от носителя,
// автоматически вызывает Феномен. Если он и без эффекта вязи вызвал бы
// Феномен, тот получает модификатор +30».
export const CHURNING_STREAM_KEY = "runicWeave.churningStream";
export const CHURNING_STREAM_RADIUS = 4;
export const CHURNING_STREAM_PHEN_MOD = 30;

/** Феномен под Бурлящим Потоком: {phenomena, phenMod} после вязи. */
export function churningStreamPhenomena(phenomena, near) {
  if (!near) return { phenomena, phenMod: 0 };
  return { phenomena: true, phenMod: phenomena ? CHURNING_STREAM_PHEN_MOD : 0 };
}

// ── Плоть от Плоти (стр. 433, core-9) ────────────────────────────────────────
// «Оружие считается фокусом +60 для Проклятий на последнее живое существо,
// обладающее душой, которое им ранили». Кого ранили последним — флаг на самом
// ОРУЖИИ (combat/damage.mjs пишет при непоглощённом уроне, если на оружии
// действует вязь). Фокус +60 заменяет строки Симпатии «фокус…» (тот же
// предмет-фокус, а не второй) — ritual-cast.mjs::ritualThreshold.
export const FLESH_OF_FLESH_KEY = "runicWeave.fleshOfFlesh";
export const FLESH_OF_FLESH_FLAG = "fleshOfFleshTarget";
export const FLESH_OF_FLESH_FOCUS = 60;
export const CURSE_FOCUS_SYMPATHY_KEYS = ["vitalOrgan", "organ", "freshFocus"];

/** Без души для этой вязи: демоны и техника. */
export const hasSoulForFleshOfFlesh = actor => !!actor && !["daemon", "demonPrince", "vehicle"].includes(actor.type)
  && !actor.system?.isDaemon;

/** Действующая вязь с этим ключом, нанесённая на этот предмет (оружие) того же актора. */
export function weaveOnItem(host, key, isActive) {
  const owner = host?.parent;
  if (!owner) return null;
  return [...(owner.items ?? [])].find(i => i?.type === "runicWeave" && i.system?.installedOn === host.id
    && !isRuneBurnedOut(i) && isActive(i)
    && (i.flags?.[NS]?.mechanics ?? []).some(g => (g?.entries ?? [])
      .some(e => e?.kind === "capability" && e.capabilityKey === key))) ?? null;
}

/** Действующая вязь «Плоть от Плоти» на этом оружии (на том же акторе). */
export const fleshOfFleshWeaveOn = (weapon, isActive) => weaveOnItem(weapon, FLESH_OF_FLESH_KEY, isActive);

/**
 * Оружие ритуалиста, для которого цель Проклятия — последняя раненая им душа.
 * @returns {object|null} оружие
 */
export function fleshOfFleshFocusWeapon(ritualist, target, isActive) {
  if (!target?.uuid) return null;
  return [...(ritualist?.items ?? [])].find(w => w?.type === "weapon"
    && w.flags?.[NS]?.[FLESH_OF_FLESH_FLAG] === target.uuid && fleshOfFleshWeaveOn(w, isActive)) ?? null;
}

// ── Волнолом (стр. 433, core-9) ──────────────────────────────────────────────
// «Раз в Раунд, если на персонажа действуют психосилой Телекинеза или
// психосилой, что перемещает его против его воли, он может заставить псайкера
// развеять её или только отменить её эффекты на себя». Срабатывает на кнопке
// Сопротивления (hooks.mjs, .psy-resist-request-btn) у сил дисциплины
// Телекинез; «перемещает против воли» у сил других дисциплин кодом не
// различается. Раз в Раунд — метка на носителе (вне боя ограничения нет).
export const BREAKWATER_KEY = "runicWeave.breakwater";
export const BREAKWATER_FLAG = "breakwaterRound";

/** Волнолом доступен: сила Телекинеза и в этом Раунде ещё не применялся. */
export function breakwaterAvailable({ discipline, usedTag, tag }) {
  if (String(discipline || "").toLowerCase() !== "telekinesis") return false;
  return !tag || usedTag !== tag;
}

// ── Лабиринт Трещин (стр. 434, core-9) ───────────────────────────────────────
// «При Феномене или Прорыве можно аннулировать результат и вместо этого
// получить 1d5+эPR психосилы непоглощаемого E Dmg, и призвать одного случайного
// низшего демона в 9 м». 9 зарядов (выгорает); «Прорыв стоит 1d5 зарядов, на
// 3-4 призывает высшего зверя, а на 5 — герольда». Кнопка под Феноменом
// карточки манифестации (sheets/tabs/psychic.mjs → combat/runic-weaves.mjs).
export const LABYRINTH_KEY = "runicWeave.labyrinthOfCracks";
export const LABYRINTH_USES = 9;

/** Цена и призыв Лабиринта: Феномен — 1 заряд и низший демон; Прорыв — d5 зарядов и ранг по d5. */
export function labyrinthOutcome({ peril = false, d5 = 1 } = {}) {
  if (!peril) return { charges: 1, rank: "lesser" };
  const n = Math.max(1, Math.min(5, Number(d5) || 1));
  return { charges: n, rank: n === 5 ? "herald" : n >= 3 ? "greaterBeast" : "lesser" };
}

// ── Козёл Отпущения (стр. 434, core-9) ───────────────────────────────────────
// «Две разные вязи на двух разных доспехах. Когда носитель первого получает
// урон от психосил или варп-оружия, и носитель второго не более чем в 90 м,
// урон вместо этого получает носитель второго». Связь — на вязи ПЕРВОГО:
// flags.warhammer-dbc.scapegoatPartnerUuid = uuid актора-носителя второй
// (ставит кнопка самой вязи, combat/runic-weaves.mjs::linkScapegoatWeave).
export const SCAPEGOAT_KEY = "runicWeave.scapegoat";
export const SCAPEGOAT_FLAG = "scapegoatPartnerUuid";
export const SCAPEGOAT_RANGE = 90;

/** Урон подходит Козлу Отпущения: психосила или варп-оружие, ещё не перенаправлен. */
export const scapegoatApplies = d => !d?.scapegoatRedirected && (!!d?.warpSoak || d?.psychicPowerType != null);

/** uuid носителя второй вязи (с действующей вязи первого) или "". */
export function scapegoatPartnerUuid(actor) {
  const w = weaveItemWithKey(actor, SCAPEGOAT_KEY);
  return String(w?.flags?.[NS]?.[SCAPEGOAT_FLAG] || "");
}

// ── Зеркало Р'Сулейра (стр. 434, core-9) ─────────────────────────────────────
// «Раз в 9 дней персонаж может потратить Реакцию и аннулировать психосилу, что
// на него подействовала… также отменив эффект на другие цели… Он может
// потратить Очко Бесчестия, чтобы немедленно поразить этой силой псайкера».
// Окно — после встречного теста Сопротивления, если сила подействовала
// (sheets/actor-sheet.mjs::_maybePostOpposedComparison);
// откат — момент применения на самой вязи (worldTime).
export const MIRROR_KEY = "runicWeave.mirrorOfRsuleira";
export const MIRROR_USED_FLAG = "mirrorUsedAt";
export const MIRROR_COOLDOWN = 9 * 86400;

/** Зеркало готово: прошло 9 дней с прошлого применения (или не применялось). */
export function mirrorReady(usedAt, now) {
  return usedAt == null || usedAt === "" || Number(now) - Number(usedAt) >= MIRROR_COOLDOWN;
}

// ── Кобальтовое Пламя (стр. 434, core-9) ─────────────────────────────────────
// «Если это оружие наносит непоглощённый урон по существу, заражённому любой
// болезнью, то должно пройти тест T–(2 за каждый 1 непоглощённого урона) и за
// каждый нечётный Провал (1, 3, 5, 7…) исцеляется от одной случайной болезни.
// Если цель имела покровительство Нургла, она получает 3 непоглощаемого E Dmg за
// каждую исцелённую болезнь. Если цель проходит свой тест T, она получает
// иммунитет к эффекту вязи на 7 дней». Читает combat/damage.mjs.
export const COBALT_FLAME_KEY = "runicWeave.cobaltFlame";
export const COBALT_IMMUNE_FLAG = "cobaltImmuneUntil";
export const COBALT_IMMUNE_SECONDS = 7 * 86400;
export const COBALT_NURGLE_DAMAGE = 3;

/** Порог теста T цели: T − 2×непоглощённый урон. */
export const cobaltThreshold = (tTotal, net) => (Number(tTotal) || 0) - 2 * Math.max(0, Number(net) || 0);
/** Сколько болезней исцеляется: нечётные Провалы 1, 3, 5… — ⌈Провалы/2⌉. */
export const cobaltCures = dof => Math.ceil(Math.max(0, Number(dof) || 0) / 2);

// ── Ловушка Хазофета (стр. 434, core-9) ──────────────────────────────────────
// «Если демон успешно проводит атаку Одержимостью против персонажа, этот демон
// должен пройти тест W–30. При Успехе он считается проигравшим атаку
// Одержимостью, а при Провале он вселяется в одно из оружий персонажа по выбору
// персонажа, делая его Демоническим оружием с уровнем связывания +1 за каждый
// нечётный Провал после 1-го. Независимо от результата теста, вязь выгорает».
// Одержимость кодом не моделируется — кнопка на самой вязи (запись kind:"script"),
// жмёт Мастер, отметив (T) демона.
export const HAZOFET_KEY = "runicWeave.trapOfHazofet";
export const HAZOFET_MOD = -30;
/** Связывание по Провалам демона: нечётные после 1-го (3, 5, 7…). */
export const hazofetBinding = dof => Math.max(0, Math.floor((Math.max(0, Number(dof) || 0) - 1) / 2));

/**
 * Патч выгоревшей вязи (Sahara task-45d3, решение Сергея 29.11): выгоревшая вязь
 * «освобождает место на броне» — снимается с носителя (installedOn пуст),
 * метка «выгорела» остаётся как память о ней. Ловушка Хазофета книгой
 * «разрушается» — то же самое для места.
 */
export function burnedWeavePatch() {
  return { [`flags.${NS}.${RUNE_BURNED_FLAG}`]: true, "system.installedOn": "" };
}
