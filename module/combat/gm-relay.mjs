// module/combat/gm-relay.mjs
// ════════════════════════════════════════════════════════════════════════
//  ЗАПИСЬ В ЧУЖОГО АКТОРА-ЦЕЛЬ ЧЕРЕЗ ГМа (Sahara riding-the-momentum, п. 2).
//
//  Захват, Повал, Жокей, Удушение, Вдохновить Гнев пишут в актора-ЦЕЛЬ с
//  клиента инициатора. Игрок почти никогда не «владеет» NPC, на которого
//  действует, — запись падала на проверке прав Foundry, причём УЖЕ ПОСЛЕ
//  записи на самого игрока: он оказывался в Захвате, а противник — нет.
//
//  Тот же приём, что relayItemUpdate (helpers/utils.mjs) и updateOrRelay
//  (combat/command-state.mjs): владелец/ГМ пишет сам, иначе правка уходит
//  активному ГМу системным сокетом. Сокет открыт ЛЮБОМУ клиенту, поэтому ГМ
//  принимает не произвольную правку, а узкий список (checkTargetWrite):
//    • update — только Состояния «Борьба»/«Ничком» и флаги Захвата/Жокея;
//    • addFatigue — Усталость хватки Удушения (1…20);
//    • inspireHatred — по сокету идёт только цель Ненависти, предмет собирает сам
//      ГМ из шаблона компендиума; нужен Талант Inspire Wrath у инициатора.
//    • apDebt — Подрезать Сухожилья на 5+ Успехов: цель теряет полудействие в свой следующий Ход
//      (долг ОД, тот же флаг, что у Пожирателя Времени); полезной нагрузки нет, нужен Талант Hamstring
//      у инициатора.
//    • commanderRescue — командир поднял бойца Запугиванием (core-14 п.9): только id
//      карточки провала; откат ГМ берёт с карточки и сверяет командира (commander-rescue.mjs).
//    • torture — метки Пытки и Индоктринации пленнику ГМа (ревью core-12): «идёт
//      Индоктринация, следующий тест не раньше», «пытали в этот момент», «непригоден
//      сутки» с 1…10 непоглощаемого урона, «прекратить индоктринацию». Клиент шлёт
//      только вид метки (и урон провала); время, W.b и «кто пленитель» ставит ГМ
//      (apps/torture.mjs::performTortureWrite).
//    • dreadWailFear — Страх 2 до конца боя от звуковой волны Грозного Вопля: клиент
//      присылает только «вид», эффект и срок собирает ГМ (timed-effects.mjs); нужна
//      Черта Dread Wail у инициатора.
//    • applyDamage — урон приёма (Заломить, Укус, Хруст, Повалить на 5+): ГМ сам
//      гоняет applyDamageToActor, клиент присылает только узкий список полей урона;
//      источник «grapple» требует партнёра по Борьбе, «contact» — рукопашный урон
//      с потолком (Sahara npc-applydamagetoactor).
//    • grantCognition / grantEnergy — Облачная Когниция (до 2 ⚙) и Мотивное
//      Причастие (до 3 ⚡), пачка J (Sahara 3-2501): клиент присылает только число,
//      ГМ сам пересчитывает по данным цели (свободное место, потолок ½I.b за Раунд,
//      Апокрифа цели); нужен соответствующий Талант у инициатора, а для ⚙ — цель,
//      подключённая к Ноосфере. Расстояние и согласие цели ведёт стол. Записи по одной
//      цели идут по очереди (SERIAL_KINDS), чтобы две одновременные передачи складывались.
//    • passByMove — Пропустить (Ворон): токен атакующего за спину Ворона; точку считает ГМ сам.
//    • roundhousePush — Пинок с Разворота: отброс токена цели, не дальше ½S.b м инициатора (сверяет ГМ).
//    • singForMeDamage / singForMeBoon / wallPush — Шумовой Десантник (Sahara 1-54b9): «Спой Мне!»
//      (2d10 непоглощаемого R урона жертве; +1 Очко Бесчестия и снятие Усталости палачу и наблюдателям —
//      поклонникам Слаанеш) и Стена Диссонанса (отброс токена цели; дальность ограничена Cor.b×3 м
//      инициатора, сверяет ГМ). Нужен соответствующий Талант у инициатора.
//    • harbingerMark / litanyBlessing / layOnHands / martyrSummon — Тёмный Апостол (Sahara 1-54b9): метка обращения
//      или Правоверного, Литания Хаоса подчинённому, Порча и мутация по Возложению Рук, демон на месте Мученика.
//      Нужен соответствующий Талант или Черта у инициатора; предметы, Порчу и демона собирает сам ГМ.
//    • saviorSwap — Спаситель Туманов (Мастер Казней, Sahara 1-54b9): токен союзника встаёт на прежнее место
//      инициатора (обмен местами). Нужен Талант Mist Savior у инициатора; ГМ сверяет, что инициатор уже стоит на месте
//      союзника и что цель переноса не дальше предела (P.b или Полудвижение инициатора).
//    • resonance / snareCut — Резонанс от Резонирующего оружия (только уровень, вверх, до Размер+2 цели) и
//      «Перерезать путы» Связывающего (только снятие Беспомощности); поля Состояния собирает ГМ.
//    • legacyMark — метки Отвлекающего, Защитника и Карателя на цели; Мутацию ГМ сверяет по оружию инициатора.
//    • livingBannerBoon — Живой Стяг (Герольд): +1 Очко Бесчестия соратнику; нужна Черта Living Banner у инициатора.
//    • soulBondLink / soulBondShare / soulBondDeathLoss — Связывание Души (combat/soul-binding.mjs): метка связи
//      цели (инициатор уже записал её у себя), доля урона Выжигания/Варп-Оружия партнёру (1…200), потеря 2d10 W
//      Ритуалистом при смерти цели (инициатор — мёртвая цель). Цель и инициатор обязаны быть связаны.
//    • observerGrant — «видеть его глазами» (rules/observer-vision.mjs): игрокам-владельцам инициатора право
//      «Наблюдатель» на цель; цель — связанный душой партнёр или носитель-псайбер инициатора. Права пишет только ГМ
//      (writeViaGM), поэтому и владелец цели шлёт запись ГМу.
//    • soulBurnDamage — урон Выжигания Души чужой цели (число Ран, 1…200); инициатор — псайкер.
//    • crownOfThorns — Корона Шипов (руническая вязь, core-9): 1…10 непоглощаемого урона псайкеру, проигравшему
//      встречный W носителю; нужна вязь у инициатора.
//    • voltagheistChapel — Вольтагейст Капелла (core-7 п.6): щит-купол союзнику; без полезной нагрузки,
//      рейтинг и срок считает ГМ по жрецу (combat/voltagheist.mjs::placeChapelShield). Нужны Капелла у
//      инициатора и Вольтагейст Щит в Процессах.
//    • imperativeApply / imperativeExtend — Императив союзнику и продление Катафатическим Гимном
//      (combat/imperative-write.mjs): по сокету только uuid чуда (и бонус Избеганий / число продлений);
//      чудо обязано лежать у инициатора, бонусы и срок собирает ГМ.
//    • electroCoronaSpent — Литания Электроманта (combat/electro-corona.mjs): атакующий развеял корону
//      на цели — с флага жреца снимается одна цель; по сокету только uuid защитника, корона обязана быть.
//    • abilityMark — метка приёма на цели (аудит 25.12): Финт (нет Избегания от атак инициатора), Аватар
//      Резни, Блистательные Одеяния («видит только …»), Проклятая Метка шамана. По сокету только вид метки;
//      содержимое собирает ГМ из инициатора (ABILITY_MARKS), нужная Черта/Дар/Талант у инициатора сверяется.
//    • putOut — Потушить товарища / Фронтовой Медик (combat/extinguish.mjs): снять Горение цели (и сбить её с ног
//      Падай и Перекатывайся); цель обязана гореть не психосилой «Верхом на Пламени», Повал — только с этим Талантом.
//    • rigSteal — «Забрать с разгрузки» (combat/rig-steal.mjs): перенос одного предмета жертвы инициатору; ГМ
//      сверяет, что предмет на разгрузке жертвы и не в руках (stealableItems), и переносит сам.
//  Просящий обязан владеть актором-инициатором (ГМ сверяет сам).
//
//  Порядок у вызывающего: сперва запись в цель (writeToTarget вернул false —
//  записать некому, инициатора не трогаем), потом запись в себя. Так отказ не
//  оставляет игрока в Захвате в одиночку.
// ════════════════════════════════════════════════════════════════════════

import { hasRuleFlag } from "../rules/flags.mjs";
import { hasResilienceTalent } from "../rules/resilience-talents.mjs";
import { keyedQueue } from "../helpers/serial-queue.mjs";
import { hasItemNamed } from "../rules/req-atom.mjs";
import { coronaEntry, performCoronaSpent } from "./electro-corona.mjs";
import { checkImperativeOp } from "./imperative-write.mjs";
import { isVoltagheistChapel, voltagheistShieldSustained } from "../rules/voltagheist.mjs";
import { hasInspireWrath, inspiredHatredData, HATRED_PACK_ID } from "../rules/inspire-wrath.mjs";
import { hasAbility, hasTalentCapability } from "../rules/ability-by-key.mjs";
import { REANIMATE_CAP } from "../rules/medic-talents.mjs";
import { hasPugilistTalent } from "../rules/pugilist-talents.mjs";
import { hasPassBy } from "../rules/raven-talents.mjs";
import {
  hasHarbingerOfHeresy, hasLitanyOfChaos, hasLayOnHands, hasMartyr, litanyOptions, isSubordinateOf, isFaithfulOf,
  LAY_ON_HANDS_USAGE
} from "../rules/dark-apostle.mjs";
import { isThrottleReady } from "../rules/cooldown.mjs";
import { hasMistSavior } from "../rules/master-of-executions.mjs";
import { hasLivingBanner } from "../rules/living-banner.mjs";
import { hasCook, hasAntivenom, hasDeepDetox, hasPlacebo } from "../rules/medic-chemistry.mjs";
import {
  hasIronCage, hasCellOfShame, hasEmpyreanWhip, hasRunDown, brokenOf, flagSmithIs, isBrokenBySmith, runDownMarkOf, clampRoll,
  RUN_DOWN_STRUCTURE_MAX, RUN_DOWN_HELPLESS_MAX, RUN_DOWN_WP_MAX
} from "../rules/warpsmith.mjs";
import { mutationCatalog } from "../constants/mutations.mjs";
import { resonanceCap } from "../rules/resonance.mjs";
import { takenMutationNames, DISTRACTING_LEGACY_FLAG, LEGACY_GUARDIAN_FLAG, incrementPunisherLegacyStack } from "../rules/legacy-weapon.mjs";
import { sizeOf } from "../rules/predicates.mjs";
import { isPariah, pariahTouchOutcome } from "../rules/null-zones.mjs";
import { isPsykerActor } from "../rules/psyker-only.mjs";
import { revenantStage, isSwornEnemy } from "../rules/revenant.mjs";
import { possessingParasiteUuid } from "../rules/parasite-trait.mjs";
import { FATE_SAVE_FAILED_FLAG } from "../rules/death-save.mjs";
import { soulBondPartners } from "../rules/soul-binding.mjs";
import { getPsychicVessel } from "../rules/psychic-vessel.mjs";
import { observerOwnershipPatch } from "../rules/observer-vision.mjs";
import { hasMeleeTalent } from "../rules/melee-talents.mjs";
import { hasThirst } from "../rules/vampire-thirst.mjs";
import { hasInfoParry, hasInfoLeech } from "../rules/noosphere-scan.mjs";
import { DEVOURER_OF_TIME_AP_DEBT_FLAG } from "./devourer-of-time.mjs";
import { isMarkedBy } from "../rules/psy-summons.mjs";
import { FLAME_EATER_FLAG, FLAME_EATER_CAPABILITY } from "../rules/flame-eater.mjs";
import { hasCloudCognition, hasMotiveEucharist, hasApocryphaCoil, planCloudCognition, planMotiveEucharist,
         cloudCognitionCap, receivedNow, receivedFlagValue, CLOUD_COGNITION_MAX, MOTIVE_EUCHARIST_MAX, CLOUD_COGNITION_RECEIVED_FLAG }
  from "../rules/technomystic-resources.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";

/** Какие поля урона приёма разрешено присылать по сокету и их типы (applyDamage). */
export const RELAY_DAMAGE_FIELDS = Object.freeze({
  rawDamage: "number", penetration: "number", damageType: "string", damageSubtype: "string", hitLocation: "string",
  melee: "boolean", ignoreArmour: "boolean", primitive: "boolean",
  attackerName: "string", attackerUuid: "string", weaponName: "string"
});
/** Потолки: Заломить/Укус/Хруст/Повалить дают десятки единиц, не сотни. */
export const RELAY_DAMAGE_MAX = 80;
export const RELAY_PEN_MAX = 30;
/** Потолок урона источника «contact» (Повалить на 5+ — 1d5+S.b). */
export const RELAY_CONTACT_DAMAGE_MAX = 25;
const RELAY_DAMAGE_TYPES = ["energy", "impact", "rending", "blast", "chemical"];
const RELAY_DAMAGE_SOURCES = ["grapple", "contact"];

const NS = "warhammer-dbc";

/** Действие сокета (module/socket-handlers.mjs). */
export const TARGET_WRITE_ACTION = "targetActorWrite";

/** Флаги Захвата/Жокея, которые разрешено писать в цель (имена — grapple.mjs, jockey.mjs; сверяет тест). */
export const RELAY_TARGET_FLAGS = Object.freeze([
  "grapplePartnerUuid", "grappleRole", "grappleHands", "grappleHeldHands", "grappleTail",
  "grappleSqueezePending", "grappleSqueezeActive", "pinDownHold", "vastGrappleSize",
  "jockeyMountedBy", "jockeyRiding", "leapUpDenied", "bladeBindingBy", "bladeBindingWeapon", "bladeBindingOwner",
  // Разбежаться! (combat/fan-out.mjs): id боя, в котором у члена отряда есть Reposition.
  "fanOutReposition",
  // Дары соратникам пачки «astartes» (rules/astartes-elite-common.mjs): строка «бой|сцена|число|подпись».
  "astartesBoon.morale", "astartesBoon.herald",
  // Демоническое Владычество (apps/demonic-dominion.mjs, core-8 п.1.4): кто держит демона и до когда.
  // Значения сверяет dominionRelayError ниже — только свой uuid, только демону, сроки в пределах.
  "dominionMaster", "dominionMasterName", "dominionUntil", "dominionDeg",
  // Убийца Ведьм (combat/vitkis.mjs): атака получателя Личной Команды Виткиса — Sanctified.
  "witchslayerNext"
]);
const DOMINION_RELAY_KEYS = ["dominionMaster", "dominionMasterName", "dominionUntil", "dominionDeg"];
/** Самый долгий срок Владычества/блокировки через ГМа: W.b или W.b+Inf.b — дни, не годы. */
const DOMINION_RELAY_MAX_SECONDS = 40 * 86400;

/** Проверка значения флага Владычества (core-8 п.1.4). «» — годится. */
function dominionRelayError(name, value, ctx) {
  const target = ctx.target;
  const isDemon = target?.type === "daemon" || target?.type === "demonPrince" || !!target?.system?.isDaemon;
  if (!isDemon) return "Владычество пишется только демону";
  const now = Number(ctx.now) || 0;
  const uuid = ctx.initiator?.uuid || "";
  const within = v => Number.isFinite(Number(v)) && Number(v) >= now && Number(v) <= now + DOMINION_RELAY_MAX_SECONDS;
  if (name.startsWith("dominionBlock.")) {
    if (name !== `dominionBlock.${uuid.replace(/\./g, "_")}`) return "блок только против самого инициатора";
    return within(value) ? "" : "срок блока вне пределов";
  }
  if (name === "dominionMaster") return value === uuid ? "" : "хозяином может стать только инициатор";
  if (name === "dominionUntil") return within(value) ? "" : "срок Владычества вне пределов";
  if (name === "dominionDeg") return Number.isInteger(value) && value >= 0 && value <= 10 ? "" : "Успехи вне 0…10";
  return "";
}
/** Флаги-словари: имя.<ключ> с простым значением (блокировка Владычества по ритуалисту). */
export const RELAY_TARGET_FLAG_MAPS = Object.freeze(["dominionBlock"]);
/** Состояния, которые можно наложить/снять на цель из этих приёмов. */
export const RELAY_TARGET_CONDITIONS = Object.freeze(["grappling", "prone"]);
/** Верхняя граница Усталости за одну запись: Удушение даёт единицы, не десятки. */
export const RELAY_FATIGUE_MAX = 20;

const FLAG_PREFIX = `flags.${NS}.`;
const COND_PREFIX = "system.conditions.";

/**
 * Допустима ли запись. Чистая функция: контекст (владеет ли просящий
 * инициатором, есть ли у того Талант) приходит снаружи.
 *
 * @param {{kind:string}} op
 * @param {{initiatorOwned?:boolean, initiator?:object}} ctx
 * @returns {{ok:boolean, reason?:string}}
 */
/** Метки приёмов на цели: флаг, его значение из инициатора и право инициатора на приём. */
const hasTalentNamed = (a, en) => [...(a?.items ?? [])].some(i => i?.type === "talent" && String(i.name ?? "").includes(en));
export const ABILITY_MARKS = Object.freeze({
  feint:   { flag: "feintNoEvade",          value: i => ({ byUuid: i.uuid, byName: i.name }), ok: () => true },
  avatar:  { flag: "avatarOfSlaughterMark", value: i => ({ berserkerUuid: i.uuid }),
             ok: i => hasAbility(i, "ability.avatarOfSlaughter", "Avatar of Slaughter", "trait") },
  raiment: { flag: "seesOnlyCaster",        value: i => ({ casterUuid: i.uuid }),
             ok: i => hasAbility(i, "ability.resplendentRaiment", "Resplendent Raiment", "mutation") },
  hexMark: { flag: "hexMarkedPrey",
             value: async i => ({ shamanUuid: i.uuid, god: (await import("./beastman-shaman.mjs")).activeGodBranch(i) }),
             ok: i => hasTalentNamed(i, "Hex-Marked Prey") }
});

/**
 * Медик лечит чужого персонажа (решение Сергея 25.12, вопрос 4А): запись идёт через
 * МИ, как Финт. Пропускается только лечебное — снять Кровотечение, Кому, Калечение,
 * «Без сознания», таймер обрубка, снаряды Проникающего, вернуть часть тела бионикой
 * (адаптация), поднять Раны до 0 с Оглушением на Раунд (Реанимировать). Чистая функция.
 * @returns {string} "" — годится, иначе причина отказа
 */
const MEDIC_CLEAR = new Set(["bleeding", "coma", "crippling", "unconscious"]);
const isOff = v => v === false || v === 0 || v === "";
export function medicDataError(data) {
  if (!data || typeof data !== "object" || !Object.keys(data).length) return "пустая правка";
  for (const [key, value] of Object.entries(data)) {
    let m;
    if ((m = /^system\.conditions\.(\w+)$/.exec(key))) {
      const c = m[1];
      if (MEDIC_CLEAR.has(c) || c === "bleedingLevel" || c === "fatigueFaintWakeAt") { if (isOff(value)) continue; }
      else if (c === "stunned" && value === true) continue;
      else if (c === "stunnedRounds" && (value === 0 || value === 1)) continue;
      return `Состояние вне лечения: ${key}`;
    }
    // Калечение — зеркало ран с шипами: снятие = пустой список (rules/condition-mirrors.mjs).
    if (key === "system.crippledWounds") { if (Array.isArray(value) && !value.length) continue; return `недопустимое значение: ${key}`; }
    if (/^system\.piercingWounds\.\w+$/.test(key) || /^system\.lostLimbs\.\w+\.\w+$/.test(key)
        || key === "system.wounds.value" || key === "system.wounds.critical") {
      if (isOff(value)) continue;
      return `недопустимое значение: ${key}`;
    }
    if ((m = /^system\.uselessLimbs\.\w+\.(\w+)$/.exec(key))) {
      if (isOff(value) || (m[1] === "state" && value === "splinted") || (m[1] === "healAt" && Number.isFinite(value) && value > 0)) continue;
      return `недопустимое значение: ${key}`;
    }
    if (key === `flags.${NS}.-=susAnActive` && value === null) continue;
    if (key === `flags.${NS}.deceased` && value === false) continue;
    if (key === `flags.${NS}.comaTestAt` && Number.isFinite(value)) continue;
    if (key === `flags.${NS}.roundCondOwnTurn.stunned` && value === true) continue;
    return `путь вне лечения: ${key}`;
  }
  return "";
}

/** Правка, которой поднимают мертвеца (Реанимировать): Раны 0, Оглушение на Раунд, снятая смерть. */
const REVIVE_KEY = /^(system\.wounds\.(value|critical)|system\.conditions\.(stunned|stunnedRounds)|flags\.warhammer-dbc\.(deceased|roundCondOwnTurn\.stunned))$/;

/**
 * Лечебные поля годны не всякому: «Раны 0» здоровому — удар, а не лечение, и адаптация
 * бионики на целой руке делает её бесполезной. Поэтому МИ сверяет и состояние пациента.
 * @returns {string} "" — годится, иначе причина отказа
 */
export function medicTargetError(data, { initiator, target } = {}) {
  const keys = Object.keys(data ?? {});
  if (keys.some(k => REVIVE_KEY.test(k))) {
    if (!target?.flags?.[NS]?.deceased) return "цель жива — поднимать некого";
    if (!hasTalentCapability(initiator, REANIMATE_CAP)) return "у медика нет Таланта «Реанимировать»";
  }
  const sys = target?.system ?? {};
  const anyLost = Object.values(sys.lostLimbs ?? {}).some(side => side?.lost || Object.values(side ?? {}).some(v => v?.lost));
  for (const [k, v] of Object.entries(data ?? {})) {
    const limb = /^system\.uselessLimbs\.(\w+)\./.exec(k)?.[1];
    if (limb && !isOff(v) && !anyLost && !sys.uselessLimbs?.[limb]?.state) return `конечность цела: ${k}`;
  }
  return "";
}

/** Лечебная запись в пациента: свой/МИ — сразу, чужой — через МИ. false — МИ нет в игре. */
export function medicWrite(patient, data, medic) {
  return writeToTarget(patient, { kind: "medic", data }, medic);
}

export function checkTargetWrite(op, ctx = {}) {
  if (!op || typeof op !== "object") return { ok: false, reason: "нет операции" };
  if (!ctx.initiatorOwned) return { ok: false, reason: "просящий не владеет инициатором" };
  if (op.kind === "medic") {
    const err = medicDataError(op.data) || medicTargetError(op.data, ctx);
    return err ? { ok: false, reason: err } : { ok: true };
  }

  // Стадия 5 Ревенанта: душа Заклятого Врага пожрана — спасения от этой смерти нет.
  if (op.kind === "soulDevoured") {
    return revenantStage(ctx.initiator) >= 5 && isSwornEnemy(ctx.initiator, ctx.target)
      ? { ok: true } : { ok: false, reason: "цель не Заклятый Враг Ревенанта Стадии 5" };
  }
  if (op.kind === "update") {
    const data = op.data;
    if (!data || typeof data !== "object" || !Object.keys(data).length) return { ok: false, reason: "пустая правка" };
    for (const [key, value] of Object.entries(data)) {
      if (key.startsWith(COND_PREFIX)) {
        const name = key.slice(COND_PREFIX.length);
        if (!RELAY_TARGET_CONDITIONS.includes(name) || typeof value !== "boolean") {
          return { ok: false, reason: `Состояние вне списка: ${key}` };
        }
        continue;
      }
      if (key.startsWith(FLAG_PREFIX)) {
        const rest = key.slice(FLAG_PREFIX.length);
        const removal = rest.startsWith("-=");
        const name = removal ? rest.slice(2) : rest;
        const inMap = RELAY_TARGET_FLAG_MAPS.some(m => name.startsWith(m + ".") && /^[A-Za-z0-9_-]+$/.test(name.slice(m.length + 1)));
        if (!RELAY_TARGET_FLAGS.includes(name) && !inMap) return { ok: false, reason: `флаг вне списка: ${key}` };
        if (!removal && (inMap || DOMINION_RELAY_KEYS.includes(name))) {
          const err = dominionRelayError(name, value, ctx);
          if (err) return { ok: false, reason: `${err}: ${key}` };
        }
        if (removal ? value !== null : !["string", "number", "boolean"].includes(typeof value)) {
          return { ok: false, reason: `недопустимое значение: ${key}` };
        }
        continue;
      }
      return { ok: false, reason: `путь вне списка: ${key}` };
    }
    return { ok: true };
  }

  if (op.kind === "addFatigue") {
    const n = Number(op.amount);
    if (!Number.isInteger(n) || n < 1 || n > RELAY_FATIGUE_MAX) return { ok: false, reason: "Усталость вне 1…20" };
    return { ok: true };
  }

  // Вдохновить Гнев: по сокету идёт ТОЛЬКО цель Ненависти, а сам предмет ГМ собирает из шаблона
  // компендиума (performTargetWrite) — клиент не может подложить в «Hatred» свои эффекты и Механику.
  if (op.kind === "inspireHatred") {
    if (!hasInspireWrath(ctx.initiator)) return { ok: false, reason: "у инициатора нет Inspire Wrath" };
    if (!validHatredTarget(op.target)) return { ok: false, reason: "недопустимая цель Ненависти" };
    return { ok: true };
  }

  // Подрезать Сухожилья (5+ Успехов): +1 ОД долга цели; число и флаг зашиты ниже, клиент не задаёт ничего.
  if (op.kind === "apDebt") {
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "apDebt: лишние поля" };
    if (!hasMeleeTalent(ctx.initiator, "hamstring")) return { ok: false, reason: "у инициатора нет Hamstring" };
    return { ok: true };
  }

  // Грозный Вопль, ветка «Страх 2 до конца боя»: полезной нагрузки нет вовсе — рейтинг, срок
  // и содержимое метки (кто кричал, бой) задаёт timed-effects.mjs::grantDreadWailFear, клиент их задать не может.
  // Командир поднял бойца (core-14 п.9): по сокету — только id карточки провала;
  // что снимать, читает ГМ с самой карточки, и он же сверяет, что инициатор — командир бойца.
  // Урон в Характеристику кнопкой карточки по чужой цели (Пытка/Индоктринация, крит; QA прогон 33):
  // Характеристики — из списка, кубик или число до 20, срок до 30 суток, замок — только Индоктринации.
  // Бросает ГМ.
  if (op.kind === "charDamage") {
    const allowed = ["kind", "keys", "formula", "amount", "permanent", "source", "untilHours", "lock"];
    if (Object.keys(op).some(k => !allowed.includes(k))) return { ok: false, reason: "charDamage: лишние поля" };
    const CHARS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];
    if (!Array.isArray(op.keys) || !op.keys.length || op.keys.length > 3 || op.keys.some(k => !CHARS.includes(k)))
      return { ok: false, reason: "charDamage: Характеристики" };
    if (op.amount != null && !(Number.isInteger(op.amount) && op.amount >= 0 && op.amount <= 20)) return { ok: false, reason: "charDamage: число вне 0…20" };
    if (op.amount == null && !/^\d{0,2}d\d{1,2}([+-]\d{1,2})?$/.test(String(op.formula ?? ""))) return { ok: false, reason: "charDamage: формула" };
    if (typeof op.permanent !== "boolean" || typeof op.source !== "string" || op.source.length > 80) return { ok: false, reason: "charDamage: поля" };
    if (!(Number(op.untilHours) >= 0 && Number(op.untilHours) <= 720)) return { ok: false, reason: "charDamage: срок" };
    if (!["", "indoctrination"].includes(op.lock)) return { ok: false, reason: "charDamage: замок" };
    return { ok: true };
  }
  // Хирургия чужого пациента (находка Аудита 25.12): правила целиком выполняет МИ —
  // игрок присылает только режим и выбор диалога, записи считает код МИ.
  if (op.kind === "medicSurgery") {
    if (!MEDIC_SURGERY_MODES.has(op.mode)) return { ok: false, reason: "medicSurgery: режим" };
    if (!op.opts || typeof op.opts !== "object" || Array.isArray(op.opts)) return { ok: false, reason: "medicSurgery: выбор" };
    if (ctx.initiator && ctx.target && ctx.initiator.uuid === ctx.target.uuid) return { ok: false, reason: "medicSurgery: сам себе" };
    return { ok: true };
  }
  // Лечение медиком-игроком чужого бойца (QA прогон 32): Раны 0…30 (Первая Помощь,
  // Мед. уход, Отдых с «Доп. Ранами»), метки Первой Помощи — только успех/провал;
  // время ставит ГМ. Себя «лечить» через ГМа нельзя.
  if (op.kind === "medicHeal") {
    if (Object.keys(op).some(k => !["kind", "amount", "firstAid", "healer", "restartSeconds"].includes(k))) return { ok: false, reason: "medicHeal: лишние поля" };
    if (op.restartSeconds != null && !(Number.isFinite(op.restartSeconds) && op.restartSeconds >= 0 && op.restartSeconds <= 30 * 86400))
      return { ok: false, reason: "medicHeal: период лечения" };
    if (!Number.isInteger(op.amount) || op.amount < 0 || op.amount > 30) return { ok: false, reason: "medicHeal: Раны вне 0…30" };
    if (op.firstAid !== null && op.firstAid !== undefined
      && (typeof op.firstAid !== "object" || typeof op.firstAid.success !== "boolean" || Object.keys(op.firstAid).length !== 1))
      return { ok: false, reason: "medicHeal: метка Первой Помощи" };
    if (typeof op.healer !== "boolean") return { ok: false, reason: "medicHeal: healer" };
    if (ctx.initiator && ctx.target && ctx.initiator.uuid === ctx.target.uuid) return { ok: false, reason: "medicHeal: сам себе" };
    return { ok: true };
  }
  // Лечащее Техночудо на чужую цель (пачка Ж, combat/tech-miracle-fx.mjs): Раны 1…20.
  if (op.kind === "techHeal") {
    if (Object.keys(op).some(k => !["kind", "amount"].includes(k))) return { ok: false, reason: "techHeal: лишние поля" };
    if (!Number.isInteger(op.amount) || op.amount < 1 || op.amount > 20) return { ok: false, reason: "techHeal: Раны вне 1…20" };
    return { ok: true };
  }
  // Императив союзнику и продление Катафатическим Гимном (combat/imperative-write.mjs):
  // только ссылка на чудо инициатора; бонусы и срок ГМ собирает сам.
  if (op.kind === "imperativeApply" || op.kind === "imperativeExtend") return checkImperativeOp(op);
  // Тралл-Вирд погибает по команде хозяина (core-12-m п.8): полезной нагрузки нет,
  // ГМ сверяет, что цель — Тралл-Вирд, чей masterUuid — инициатор.
  if (op.kind === "thrallWyrdDeath") {
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "thrallWyrdDeath: лишние поля" };
    return { ok: true };
  }
  // Паразит покидает хоста (Трейт Parasite): цель — хост именно этого паразита.
  if (op.kind === "parasiteLeave") {
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "parasiteLeave: лишние поля" };
    return possessingParasiteUuid(ctx.target) === ctx.initiator?.uuid
      ? { ok: true } : { ok: false, reason: "цель не хост этого паразита" };
  }
  // Лечение сняло штрафы крита (core-14): только вид лечения, списки ГМ фильтрует сам.
  if (op.kind === "critHeal") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "scope")) return { ok: false, reason: "critHeal: лишние поля" };
    if (!["firstAid", "care"].includes(op.scope)) return { ok: false, reason: "critHeal: вид лечения" };
    return { ok: true };
  }
  if (op.kind === "commanderRescue") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "messageId")) return { ok: false, reason: "commanderRescue: лишние поля" };
    if (typeof op.messageId !== "string" || !/^[A-Za-z0-9]{16}$/.test(op.messageId)) return { ok: false, reason: "commanderRescue: id карточки" };
    return { ok: true };
  }
  if (op.kind === "torture") {
    if (Object.keys(op).some(k => !["kind", "mark", "amount"].includes(k))) return { ok: false, reason: "torture: лишние поля" };
    if (!["indoctrination", "last", "unfit", "stop"].includes(op.mark)) return { ok: false, reason: "torture: неизвестная метка" };
    if (op.mark === "unfit" ? !(Number.isInteger(op.amount) && op.amount >= 1 && op.amount <= 10) : op.amount !== undefined)
      return { ok: false, reason: "torture: урон вне 1…10" };
    return { ok: true };
  }
  if (op.kind === "dreadWailFear") {
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "dreadWailFear: лишние поля" };
    if (!hasAbility(ctx.initiator, "ability.dreadWail", "Dread Wail", "trait")) return { ok: false, reason: "у инициатора нет Dread Wail" };
    return { ok: true };
  }

  // Спой Мне! (Шумовой Десантник): урон — одно целое 2…20 (2d10), награда — без полезной нагрузки и только палачу
  // или поклоннику Слаанеш; Стена Диссонанса: токен и точка, дальность сверяет ГМ при исполнении.
  // Касание Парии (task-1452): непоглощаемые Раны псайкеру (бPR) или демону
  // (3d10) — одно целое 1…30; инициатор обязан быть Парией, цель — псайкером
  // или демоном (rules/null-zones.mjs::pariahTouchOutcome сверяет ГМ).
  if (op.kind === "pariahTouch") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "amount")) return { ok: false, reason: "pariahTouch: лишние поля" };
    if (!Number.isInteger(op.amount) || op.amount < 1 || op.amount > 30) return { ok: false, reason: "pariahTouch: урон вне 1…30" };
    if (!isPariah(ctx.initiator)) return { ok: false, reason: "инициатор не Пария" };
    if (ctx.target && !["daemon", "psyker"].includes(pariahTouchOutcome(ctx.target).kind)) return { ok: false, reason: "цель не псайкер и не демон" };
    return { ok: true };
  }
  // Связывание Души (combat/soul-binding.mjs): только между связанными; поля записи собирает ГМ.
  if (op.kind === "soulBondLink" || op.kind === "soulBondShare" || op.kind === "soulBondDeathLoss") {
    const fields = { soulBondLink: [], soulBondShare: ["amount"], soulBondDeathLoss: ["amount"] }[op.kind];
    if (Object.keys(op).some(k => k !== "kind" && !fields.includes(k))) return { ok: false, reason: `${op.kind}: лишние поля` };
    const [lo, hi] = op.kind === "soulBondDeathLoss" ? [2, 20] : [1, 200];
    if (fields.length && (!Number.isInteger(op.amount) || op.amount < lo || op.amount > hi)) return { ok: false, reason: `${op.kind}: число вне ${lo}…${hi}` };
    const iu = ctx.initiator?.uuid, tu = ctx.target?.uuid;
    const linked = !!iu && !!tu && (soulBondPartners(ctx.initiator).includes(tu)
      || (op.kind !== "soulBondLink" && soulBondPartners(ctx.target).includes(iu)));
    if (!linked) return { ok: false, reason: "цель не связана душой с инициатором" };
    if (op.kind === "soulBondDeathLoss" && !ctx.initiator?.getFlag?.(NS, "deceased")) return { ok: false, reason: "связанная цель не мертва" };
    return { ok: true };
  }
  // «Видеть его глазами»: цель связана с инициатором душой или назначена его носителем-псайбером.
  if (op.kind === "observerGrant") {
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "observerGrant: лишние поля" };
    const tu = ctx.target?.uuid;
    const linked = !!tu && (soulBondPartners(ctx.initiator).includes(tu) || getPsychicVessel(ctx.initiator)?.uuid === tu);
    return linked ? { ok: true } : { ok: false, reason: "цель не связана с инициатором" };
  }
  // Выжигание Души по чужой цели (стр. 289, hooks.mjs::_executeSoulBurn): только число Ран, только от псайкера.
  if (op.kind === "soulBurnDamage") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "amount")) return { ok: false, reason: "soulBurnDamage: лишние поля" };
    if (!Number.isInteger(op.amount) || op.amount < 1 || op.amount > 200) return { ok: false, reason: "soulBurnDamage: урон вне 1…200" };
    if (!isPsykerActor(ctx.initiator)) return { ok: false, reason: "инициатор не псайкер" };
    return { ok: true };
  }
  // Корона Шипов (руническая вязь, core-9): 1d10 непоглощаемого урона псайкеру, проигравшему носителю встречный W.
  if (op.kind === "crownOfThorns") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "amount")) return { ok: false, reason: "crownOfThorns: лишние поля" };
    if (!Number.isInteger(op.amount) || op.amount < 1 || op.amount > 10) return { ok: false, reason: "crownOfThorns: урон вне 1…10" };
    if (!hasRuleFlag(ctx.initiator, "runicWeave.crownOfThorns")) return { ok: false, reason: "у инициатора нет Короны Шипов" };
    return { ok: true };
  }
  if (op.kind === "singForMeDamage") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "amount")) return { ok: false, reason: "singForMeDamage: лишние поля" };
    if (!Number.isInteger(op.amount) || op.amount < 2 || op.amount > 20) return { ok: false, reason: "singForMeDamage: урон вне 2…20" };
    if (!hasAbility(ctx.initiator, "ability.singForMe", "Sing For Me!", "talent")) return { ok: false, reason: "у инициатора нет Sing For Me" };
    return { ok: true };
  }
  if (op.kind === "singForMeBoon") {
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "singForMeBoon: лишние поля" };
    if (!hasAbility(ctx.initiator, "ability.singForMe", "Sing For Me!", "talent")) return { ok: false, reason: "у инициатора нет Sing For Me" };
    const self = ctx.target && ctx.initiator && ctx.target.uuid === ctx.initiator.uuid;
    if (!self && !hasRuleFlag(ctx.target, "dreadWail.immune")) return { ok: false, reason: "получатель не поклонник Слаанеш" };
    return { ok: true };
  }
  // Таланты Медика поверх химии (combat/medic-chemistry.mjs): имя препарата и число Раундов/минут;
  // зависимость, пост-эффект и яд ГМ находит на листе цели сам.
  if (op.kind === "medicChem") {
    const fields = { cook: ["drug"], antivenom: ["poison"], deepDetox: ["drug", "stun"], placebo: ["rounds"] }[op.action];
    if (!fields) return { ok: false, reason: `medicChem: действие вне списка: ${op.action}` };
    if (Object.keys(op).some(k => k !== "kind" && k !== "action" && !fields.includes(k))) return { ok: false, reason: "medicChem: лишние поля" };
    const has = { cook: hasCook, antivenom: hasAntivenom, deepDetox: hasDeepDetox, placebo: hasPlacebo }[op.action];
    if (!has(ctx.initiator)) return { ok: false, reason: `у инициатора нет Таланта (${op.action})` };
    for (const f of ["drug", "poison"]) {
      if (fields.includes(f) && (typeof op[f] !== "string" || !op[f].trim() || op[f].length > 200)) return { ok: false, reason: `medicChem: нет ${f}` };
    }
    if (fields.includes("rounds") && (!Number.isInteger(op.rounds) || op.rounds < 1 || op.rounds > 30)) return { ok: false, reason: "medicChem: Раунды вне 1…30" };
    if (fields.includes("stun") && (!Number.isInteger(op.stun) || op.stun < 0 || op.stun > 6)) return { ok: false, reason: "medicChem: Оглушение вне 0…6" };
    return { ok: true };
  }
  if (op.kind === "livingBannerBoon") {
    // Живой Стяг (Герольд, combat/living-banner.mjs): +1 Очко Бесчестия соратнику; число не присылается.
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "livingBannerBoon: лишние поля" };
    if (!hasLivingBanner(ctx.initiator)) return { ok: false, reason: "у инициатора нет Живого Стяга" };
    return { ok: true };
  }
  if (op.kind === "passByMove") {
    // Пропустить (Ворон, combat/raven.mjs): точку за спиной Ворона ГМ считает сам — клиент шлёт только токен.
    if (Object.keys(op).some(k => !["kind", "tokenUuid"].includes(k))) return { ok: false, reason: "passByMove: лишние поля" };
    if (typeof op.tokenUuid !== "string" || op.tokenUuid.length > 200) return { ok: false, reason: "passByMove: нет токена" };
    if (!hasPassBy(ctx.initiator)) return { ok: false, reason: "у инициатора нет Пропустить" };
    return { ok: true };
  }
  if (op.kind === "roundhousePush") {
    // Пинок с Разворота (combat/roundhouse.mjs): отброс токена цели; дальность ½S.b м инициатора сверяет ГМ при записи.
    if (Object.keys(op).some(k => !["kind", "tokenUuid", "x", "y"].includes(k))) return { ok: false, reason: "roundhousePush: лишние поля" };
    if (typeof op.tokenUuid !== "string" || op.tokenUuid.length > 200) return { ok: false, reason: "roundhousePush: нет токена" };
    if (!Number.isFinite(op.x) || !Number.isFinite(op.y)) return { ok: false, reason: "roundhousePush: точка вне числа" };
    if (!hasPugilistTalent(ctx.initiator, "roundhouseKick")) return { ok: false, reason: "у инициатора нет Пинка с Разворота" };
    return { ok: true };
  }
  if (op.kind === "wallPush") {
    if (Object.keys(op).some(k => !["kind", "tokenUuid", "x", "y"].includes(k))) return { ok: false, reason: "wallPush: лишние поля" };
    if (typeof op.tokenUuid !== "string" || op.tokenUuid.length > 200) return { ok: false, reason: "wallPush: нет токена" };
    if (!Number.isFinite(op.x) || !Number.isFinite(op.y)) return { ok: false, reason: "wallPush: точка вне числа" };
    if (!hasAbility(ctx.initiator, "ability.wallOfDiscord", "Wall of Discord", "talent")) return { ok: false, reason: "у инициатора нет Wall of Discord" };
    return { ok: true };
  }

  if (op.kind === "warpsmith") {
    const allowed = { cage: ["action"], cageRelease: ["action"], cell: ["action", "deviceName"], cellFree: ["action"], whip: ["action"],
      runDown: ["action"], runDownPay: ["action", "structure", "helpless", "wp"] }[op.action];
    if (!allowed) return { ok: false, reason: `warpsmith: действие вне списка: ${op.action}` };
    if (Object.keys(op).some(k => k !== "kind" && !allowed.includes(k))) return { ok: false, reason: "warpsmith: лишние поля" };
    const me = ctx.initiator;
    const same = flag => flagSmithIs(flag, me, a => new Set([a?.uuid].filter(Boolean)));
    const mine = target => isBrokenBySmith(target, me, a => new Set([a?.uuid].filter(Boolean)));
    if (op.action === "cage") return hasIronCage(me) ? { ok: true } : { ok: false, reason: "у инициатора нет Iron Cage" };
    if (op.action === "cageRelease") {
      if (!hasIronCage(me)) return { ok: false, reason: "у инициатора нет Iron Cage" };
      const flag = brokenOf(ctx.target);
      return flag?.state === "caged" && same(flag) ? { ok: true } : { ok: false, reason: "цель не заарканена инициатором" };
    }
    if (op.action === "cell") {
      if (!hasCellOfShame(me)) return { ok: false, reason: "у инициатора нет Cell of Shame" };
      if (op.deviceName !== undefined && (typeof op.deviceName !== "string" || op.deviceName.length > 200)) return { ok: false, reason: "cell: имя устройства" };
      return mine(ctx.target) && !brokenOf(ctx.target)?.cell ? { ok: true } : { ok: false, reason: "цель не Сломлена инициатором или уже в ячейке" };
    }
    if (op.action === "cellFree") {
      if (!hasCellOfShame(me)) return { ok: false, reason: "у инициатора нет Cell of Shame" };
      return brokenOf(ctx.target)?.cell ? { ok: true } : { ok: false, reason: "цель не в ячейке" };
    }
    if (op.action === "whip") {
      if (!hasEmpyreanWhip(me)) return { ok: false, reason: "у инициатора нет Empyrean Whip" };
      return mine(ctx.target) ? { ok: true } : { ok: false, reason: "цель не Сломлена инициатором" };
    }
    if (op.action === "runDown") {
      if (!hasRunDown(me)) return { ok: false, reason: "у инициатора нет Run Down" };
      return mine(ctx.target) ? { ok: true } : { ok: false, reason: "цель не Сломлена инициатором" };
    }
    if (!hasRunDown(me)) return { ok: false, reason: "у инициатора нет Run Down" };
    const mark = runDownMarkOf(ctx.target);
    if (!mark || !same({ smithUuid: mark.smithUuid, smithUuids: mark.smithUuids })) return { ok: false, reason: "цель не загнана инициатором" };
    if (clampRoll(op.structure, RUN_DOWN_STRUCTURE_MAX) == null || clampRoll(op.helpless, RUN_DOWN_HELPLESS_MAX) == null
      || clampRoll(op.wp, RUN_DOWN_WP_MAX) == null) return { ok: false, reason: "runDownPay: число вне потолка" };
    return { ok: true };
  }
  if (op.kind === "saviorSwap") {
    if (Object.keys(op).some(k => !["kind", "tokenUuid", "x", "y"].includes(k))) return { ok: false, reason: "saviorSwap: лишние поля" };
    if (typeof op.tokenUuid !== "string" || op.tokenUuid.length > 200) return { ok: false, reason: "saviorSwap: нет токена" };
    if (!Number.isFinite(op.x) || !Number.isFinite(op.y)) return { ok: false, reason: "saviorSwap: точка вне числа" };
    if (!hasMistSavior(ctx.initiator)) return { ok: false, reason: "у инициатора нет Mist Savior" };
    return { ok: true };
  }

  // Тёмный Апостол (Sahara 1-54b9): метка обращения/Правоверного, Литания, Возложение Рук, Мученик.
  // Полезная нагрузка — узкая: имя Бога, имя мутации из таблицы, число Порчи, имя демона; предметы и Порчу собирает ГМ сам.
  if (op.kind === "harbingerMark") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "mark")) return { ok: false, reason: "harbingerMark: лишние поля" };
    if (op.mark !== "convert" && op.mark !== "faithful") return { ok: false, reason: "harbingerMark: метка вне списка" };
    if (!hasHarbingerOfHeresy(ctx.initiator)) return { ok: false, reason: "у инициатора нет Harbinger of Heresy" };
    return { ok: true };
  }
  if (op.kind === "litanyBlessing") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "god")) return { ok: false, reason: "litanyBlessing: лишние поля" };
    if (!hasLitanyOfChaos(ctx.initiator)) return { ok: false, reason: "у инициатора нет Litany of Chaos" };
    if (!litanyOptions(ctx.initiator).some(g => g.key === op.god)) return { ok: false, reason: "литания этого Бога недоступна инициатору" };
    if (!isSubordinateOf(ctx.initiator, ctx.target, ctx.allActors ?? [])) return { ok: false, reason: "цель не под Командным Присутствием инициатора" };
    return { ok: true };
  }
  if (op.kind === "layOnHands") {
    if (Object.keys(op).some(k => !["kind", "corruption", "mutation"].includes(k))) return { ok: false, reason: "layOnHands: лишние поля" };
    if (!hasLayOnHands(ctx.initiator)) return { ok: false, reason: "у инициатора нет Lay On Hands" };
    if (!Number.isInteger(op.corruption) || op.corruption < 1 || op.corruption > 100) return { ok: false, reason: "layOnHands: Порча вне 1…100" };
    if (op.corruption > (Number(ctx.initiator?.system?.corruption?.value) || 0)) return { ok: false, reason: "layOnHands: Порча выше Cor инициатора" };
    if (typeof op.mutation !== "string" || !mutationCatalog().common.some(m => m.name === op.mutation)) return { ok: false, reason: "layOnHands: мутации нет в общей таблице" };
    if (!isThrottleReady(ctx.target, LAY_ON_HANDS_USAGE, "month")) return { ok: false, reason: "layOnHands: цель уже благословлена в этом месяце" };
    return { ok: true };
  }
  if (op.kind === "martyrSummon") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "name")) return { ok: false, reason: "martyrSummon: лишние поля" };
    if (typeof op.name !== "string" || !op.name.trim() || op.name.length > 200) return { ok: false, reason: "martyrSummon: нет имени демона" };
    if (!hasMartyr(ctx.initiator)) return { ok: false, reason: "у инициатора нет Martyr" };
    if (!isFaithfulOf(ctx.target, ctx.initiator)) return { ok: false, reason: "цель не Правоверный инициатора" };
    return { ok: true };
  }

  // Вольтагейст Капелла: только сам факт, щит собирает исполнитель.
  if (op.kind === "voltagheistChapel") {
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "voltagheistChapel: лишние поля" };
    if (![...(ctx.initiator?.items ?? [])].some(isVoltagheistChapel)) return { ok: false, reason: "у инициатора нет Voltagheist Chapel" };
    if (!voltagheistShieldSustained(ctx.initiator)) return { ok: false, reason: "у инициатора Вольтагейст Щит не в Процессах" };
    return { ok: true };
  }

  // Облачная Когниция / Мотивное Причастие: полезная нагрузка — одно целое число; сколько реально
  // дойдёт (место у цели, потолок Раунда, Апокрифа), ГМ пересчитывает по данным цели в performTargetWrite.
  if (op.kind === "grantCognition" || op.kind === "grantEnergy") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "amount")) return { ok: false, reason: `${op.kind}: лишние поля` };
    const cognition = op.kind === "grantCognition";
    const max = cognition ? CLOUD_COGNITION_MAX : MOTIVE_EUCHARIST_MAX;
    if (!Number.isInteger(op.amount) || op.amount < 1 || op.amount > max) return { ok: false, reason: `${op.kind}: число вне 1…${max}` };
    if (!(cognition ? hasCloudCognition(ctx.initiator) : hasMotiveEucharist(ctx.initiator))) {
      return { ok: false, reason: `у инициатора нет ${cognition ? "Cloud Cognition" : "Motive Eucharist"}` };
    }
    if (cognition && !ctx.target?.system?.noosphereConnected) return { ok: false, reason: "цель не подключена к Ноосфере" };
    // «Если он подключен к Ноосфере»: тумблер передающего ГМ сверяет сам. Запас ⚙/⚡ передающего и метку
    // «раз в Ход» ГМ не сверяет: к моменту обработки запроса клиент уже мог списать свой запас, и сверка
    // отвергала бы честную передачу — степень доверия та же, что у addFatigue/apDebt.
    if (cognition && !ctx.initiator?.system?.noosphereConnected) return { ok: false, reason: "инициатор не подключён к Ноосфере" };
    return { ok: true };
  }

  // Резонанс (свойство оружия Resonant, combat/attack.mjs): клиент присылает только итоговый уровень; поля
  // Состояния собирает ГМ. Уровень — целое в пределах Размер+2 цели и только вверх (снижает его конец Хода цели).
  if (op.kind === "resonance") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "level")) return { ok: false, reason: "resonance: лишние поля" };
    const cap = resonanceCap(sizeOf(ctx.target));
    if (!Number.isInteger(op.level) || op.level < 1 || op.level > cap) return { ok: false, reason: `resonance: уровень вне 1…${cap}` };
    if (op.level <= (Number(ctx.target?.system?.conditions?.resonanceLevel) || 0)) return { ok: false, reason: "resonance: уровень не выше текущего" };
    return { ok: true };
  }

  // Метки Оружия Наследия на цели (combat/attack.mjs): клиент называет мутацию и оружие, содержимое метки собирает ГМ.
  if (op.kind === "legacyMark") {
    if (Object.keys(op).some(k => !["kind", "mark", "weaponId"].includes(k))) return { ok: false, reason: "legacyMark: лишние поля" };
    const weapon = ctx.initiator?.items?.get?.(op.weaponId);
    const ranged = weapon?.system?.weaponClass !== "melee";
    const name = { distracting: "Отвлекающее", guardian: "Защитник", punisher: "Каратель" }[op.mark];
    if (!name || !takenMutationNames(weapon).has(name) || (op.mark !== "punisher" && !ranged)) {
      return { ok: false, reason: "legacyMark: у оружия инициатора нет этой Мутации" };
    }
    return { ok: true };
  }

  if (op.kind === "rigSteal") {
    if (Object.keys(op).some(k => !["kind", "itemId"].includes(k)) || typeof op.itemId !== "string") return { ok: false, reason: "rigSteal: поля" };
    return { ok: true };
  }
  if (op.kind === "putOut") {
    if (Object.keys(op).some(k => !["kind", "prone"].includes(k)) || typeof op.prone !== "boolean") return { ok: false, reason: "putOut: поля" };
    if (!ctx.target?.system?.conditions?.burning) return { ok: false, reason: "putOut: цель не горит" };
    if (op.prone && !hasResilienceTalent(ctx.initiator, "dropAndRoll")) {
      return { ok: false, reason: "putOut: у инициатора нет Падай и Перекатывайся" };
    }
    return { ok: true };
  }
  if (op.kind === "abilityMark") {
    if (Object.keys(op).some(k => !["kind", "mark"].includes(k))) return { ok: false, reason: "abilityMark: лишние поля" };
    const m = Object.hasOwn(ABILITY_MARKS, op.mark) ? ABILITY_MARKS[op.mark] : null;
    if (!m) return { ok: false, reason: `abilityMark: неизвестная метка ${op.mark}` };
    return m.ok(ctx.initiator) ? { ok: true } : { ok: false, reason: `abilityMark: у инициатора нет приёма (${op.mark})` };
  }

  // Перерезать путы Связывающего (combat/snare.mjs): только СНЯТИЕ Беспомощности, полезной нагрузки нет.
  if (op.kind === "snareCut") {
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "snareCut: лишние поля" };
    if (!ctx.target?.system?.conditions?.helpless) return { ok: false, reason: "snareCut: цель не Беспомощна" };
    return { ok: true };
  }

  // Урон приёма по чужой цели: клиент присылает только поля урона, считает и применяет ГМ.
  if (op.kind === "applyDamage") {
    if (!RELAY_DAMAGE_SOURCES.includes(op.source)) return { ok: false, reason: "неизвестный источник урона" };
    if (op.source === "grapple" && !ctx.partners) return { ok: false, reason: "цель не в Борьбе с инициатором" };
    const d = op.damage;
    if (!d || typeof d !== "object" || Array.isArray(d)) return { ok: false, reason: "нет урона" };
    for (const [k, v] of Object.entries(d)) {
      const type = RELAY_DAMAGE_FIELDS[k];
      if (!type || typeof v !== type) return { ok: false, reason: `поле урона вне списка: ${k}` };
      if (type === "string" && v.length > 200) return { ok: false, reason: `слишком длинная строка: ${k}` };
    }
    if (!Number.isFinite(d.rawDamage) || d.rawDamage < 0 || d.rawDamage > RELAY_DAMAGE_MAX) return { ok: false, reason: "урон вне 0…80" };
    if (d.penetration !== undefined && (!Number.isFinite(d.penetration) || d.penetration < 0 || d.penetration > RELAY_PEN_MAX)) {
      return { ok: false, reason: "проникновение вне 0…30" };
    }
    if (d.damageType !== undefined && !RELAY_DAMAGE_TYPES.includes(d.damageType)) return { ok: false, reason: "тип урона вне списка" };
    if (d.melee !== true) return { ok: false, reason: "по сокету идёт только рукопашный урон приёмов" };
    // Урон без Борьбы (Повалить на 5+: 1d5+S.b, Primitive, Pen 0) — потолок ниже, броню не игнорирует.
    if (op.source === "contact") {
      if (d.ignoreArmour) return { ok: false, reason: "«contact»: броню игнорировать нельзя" };
      if (d.rawDamage > RELAY_CONTACT_DAMAGE_MAX) return { ok: false, reason: `«contact»: урон выше ${RELAY_CONTACT_DAMAGE_MAX}` };
      if (d.penetration) return { ok: false, reason: "«contact»: проникновения нет" };
    }
    if (ctx.initiator?.uuid && d.attackerUuid !== ctx.initiator.uuid) return { ok: false, reason: "атакующий не совпадает с инициатором" };
    return { ok: true };
  }

  // Инфо Парирование (combat/nooscan-detect.mjs, core стр. 384): отменённому чуду —
  // вернуть ⚡ (до 30), снять Процесс (id своего предмета), Инфо Пиявка — до 2 ⚙.
  if (op.kind === "infoParryCancel") {
    if (Object.keys(op).some(k => !["kind", "refundEnergy", "refundFatigue", "leech", "itemId", "activationId"].includes(k))) return { ok: false, reason: "infoParryCancel: лишние поля" };
    if (!Number.isInteger(op.refundEnergy) || op.refundEnergy < 0 || op.refundEnergy > 30) return { ok: false, reason: "infoParryCancel: ⚡ вне 0…30" };
    if (op.refundFatigue !== undefined && !(Number.isInteger(op.refundFatigue) && op.refundFatigue >= 0 && op.refundFatigue <= 30)) return { ok: false, reason: "infoParryCancel: Усталость вне 0…30" };
    if (op.activationId !== undefined && !(typeof op.activationId === "string" && /^[A-Za-z0-9]{0,32}$/.test(op.activationId))) return { ok: false, reason: "infoParryCancel: id активации" };
    if (op.activationId && (ctx.target?.getFlag?.(NS, "parriedActivations") ?? []).includes(op.activationId)) return { ok: false, reason: "infoParryCancel: уже отменено" };
    if (!Number.isInteger(op.leech) || op.leech < 0 || op.leech > 2) return { ok: false, reason: "infoParryCancel: ⚙ вне 0…2" };
    if (typeof op.itemId !== "string" || !(op.itemId === "" || /^[A-Za-z0-9]{16}$/.test(op.itemId))) return { ok: false, reason: "infoParryCancel: id чуда" };
    if (!hasInfoParry(ctx.initiator)) return { ok: false, reason: "у инициатора нет Инфо Парирования" };
    if (op.leech > 0 && !hasInfoLeech(ctx.initiator)) return { ok: false, reason: "у инициатора нет Инфо Пиявки" };
    return { ok: true };
  }

  // Литания Электроманта: корона на защитнике обязана держаться у этого жреца (цель записи).
  // Пожиратель Пламени (Странная Неуязвимость, 8): втянутое попадание союзника — в метку Пожирателя.
  // По сокету только формула урона, подвид и Pen; Пожиратель обязан пожирать (метка есть, не выпущена).
  if (op.kind === "flameEaterAbsorb") {
    if (Object.keys(op).some(k => !["kind", "formula", "subtype", "pen"].includes(k))) return { ok: false, reason: "flameEaterAbsorb: лишние поля" };
    if (typeof op.formula !== "string" || op.formula.length > 40 || !/^[0-9dDкК+\-−\s]+$/.test(op.formula)) return { ok: false, reason: "flameEaterAbsorb: формула" };
    if (typeof op.subtype !== "string" || op.subtype.length > 30) return { ok: false, reason: "flameEaterAbsorb: подвид" };
    if (!Number.isInteger(op.pen) || op.pen < 0 || op.pen > RELAY_PEN_MAX) return { ok: false, reason: "flameEaterAbsorb: Pen" };
    const flag = ctx.target?.getFlag?.(NS, FLAME_EATER_FLAG) ?? ctx.target?.flags?.[NS]?.[FLAME_EATER_FLAG];
    if (!flag || flag.spent || !hasRuleFlag(ctx.target, FLAME_EATER_CAPABILITY)) return { ok: false, reason: "цель не пожирает пламя" };
    return { ok: true };
  }
  if (op.kind === "electroCoronaSpent") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "defenderUuid")) return { ok: false, reason: "electroCoronaSpent: лишние поля" };
    if (typeof op.defenderUuid !== "string" || !coronaEntry(ctx.target)?.targets.includes(op.defenderUuid)) return { ok: false, reason: "electroCoronaSpent: короны нет" };
    return { ok: true };
  }
  // Шип Намтар (core стр. 243): снять «счётчики» с цели — полезной нагрузки нет, у инициатора — Шип.
  if (op.kind === "namtharThorn") {
    if (Object.keys(op).some(k => k !== "kind")) return { ok: false, reason: "namtharThorn: лишние поля" };
    if (!hasGearFlag(ctx.initiator, "namtharThorn")) return { ok: false, reason: "у инициатора нет Шипа Намтар" };
    return { ok: true };
  }
  // Ксанитские Врата (core стр. 391): запереть призыв в коде участника-техножреца.
  if (op.kind === "xaniteLock") {
    if (Object.keys(op).some(k => !["kind", "demonName", "successes", "budget", "startDestabilize", "ritualName", "dominionMods"].includes(k))) return { ok: false, reason: "xaniteLock: лишние поля" };
    return hasItemNamed(ctx.target, "Xanite Gate", ["techPower"]) ? { ok: true } : { ok: false, reason: "у цели нет Ксанитских Врат" };
  }
  // Арсенал, Зов (combat/psy-summons.mjs): предмет с меткой этого псайкера.
  if (op.kind === "arsenalPull") {
    if (Object.keys(op).some(k => !["kind", "itemId"].includes(k))) return { ok: false, reason: "arsenalPull: лишние поля" };
    const marked = ctx.target?.items?.get?.(op.itemId);
    return ["arsenal", "call"].some(k => isMarkedBy(marked, ctx.initiator, k)) ? { ok: true } : { ok: false, reason: "на предмете нет метки псайкера" };
  }
  // Ад в Бутылке (core стр. 398): убрать демона в сосуд, обида демона — участникам.
  if (op.kind === "bottleIn" || op.kind === "bottleGrudge") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "demonName")) return { ok: false, reason: "bottle: лишние поля" };
    if (!hasItemNamed(ctx.initiator, "Hell in a Bottle", ["ritual"])) return { ok: false, reason: "у инициатора нет ритуала Ад в Бутылке" };
    if (op.kind === "bottleGrudge") return typeof op.demonName === "string" && op.demonName ? { ok: true } : { ok: false, reason: "bottle: нет имени демона" };
    return ["daemon", "demonPrince"].includes(ctx.target?.type) ? { ok: true } : { ok: false, reason: "в сосуд — только демона" };
  }
  // Красные Пески (Гладиатор): смертельно раненный противник Беспомощен вместо смерти.
  if (op.kind === "redSands") {
    if (Object.keys(op).length !== 1) return { ok: false, reason: "redSands: лишние поля" };
    return hasItemNamed(ctx.initiator, "Red Sands", ["trait"]) ? { ok: true } : { ok: false, reason: "у инициатора нет Красных Песков" };
  }
  // Укус Вампира (core стр. 157): урон в W, Обескровливание, тест на Ступор.
  if (op.kind === "vampireBite") {
    if (Object.keys(op).some(k => !["kind", "amount", "bleed", "stupor"].includes(k))) return { ok: false, reason: "vampireBite: лишние поля" };
    if (!Number.isInteger(op.amount) || op.amount < 1 || op.amount > 70) return { ok: false, reason: "vampireBite: урон вне 1…70" };
    if (!Number.isInteger(op.bleed) || op.bleed < 0 || op.bleed > 6 || typeof op.stupor !== "boolean") return { ok: false, reason: "vampireBite: поля" };
    if (!hasThirst(ctx.initiator)) return { ok: false, reason: "у инициатора нет Жажды" };
    return { ok: true };
  }
  // Власяницы Переноса (core стр. 243): урон Варп-Оружия переходит второму носителю — оба в рубашках.
  if (op.kind === "ciliceDamage") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "amount")) return { ok: false, reason: "ciliceDamage: лишние поля" };
    if (!Number.isInteger(op.amount) || op.amount < 1 || op.amount > RELAY_DAMAGE_MAX) return { ok: false, reason: "ciliceDamage: урон вне 1…80" };
    if (!hasGearFlag(ctx.initiator, "cilice") || !hasGearFlag(ctx.target, "cilice")) return { ok: false, reason: "нет пары власяниц" };
    return { ok: true };
  }
  // Хрустальный Шпиль (core стр. 261, combat/crystal-spire.mjs): взорвался от чужой силы/ритуала — пометить разбитым.
  if (op.kind === "spireBreak") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "itemId")) return { ok: false, reason: "spireBreak: лишние поля" };
    const it = typeof op.itemId === "string" ? ctx.target?.items?.get?.(op.itemId) : null;
    const f = it?.flags?.[NS];
    if (!f?.crystalSpire || !f?.crystalSpireOn || f?.crystalSpireBroken) return { ok: false, reason: "spireBreak: не включённый шпиль" };
    return { ok: true };
  }
  // Огнетушитель / Тушитель (core стр. 261, combat/extinguisher.mjs): погасить Горение цели или ослабить его.
  if (op.kind === "extinguish") {
    if (Object.keys(op).some(k => !["kind", "mode", "chargeItemId"].includes(k))) return { ok: false, reason: "extinguish: лишние поля" };
    if (!["out", "weaken"].includes(op.mode)) return { ok: false, reason: "extinguish: режим" };
    if (op.chargeItemId != null) {
      // Тушитель расходуется ГМом вместе с тушением — свой предмет с флагом.
      if (op.mode !== "out" || !ctx.initiator?.items?.get?.(op.chargeItemId)?.flags?.[NS]?.extinguisherCharge) return { ok: false, reason: "нет Тушителя" };
    } else if (!hasGearFlag(ctx.initiator, "extinguisher") && !hasItemNamed(ctx.initiator, "Fireproof", ["talent"])) return { ok: false, reason: "у инициатора нет огнетушителя" };
    return { ok: true };
  }
  // Вихревая Подвеска (core стр. 243): прервать поддержание силы цели — только id предмета-силы.
  if (op.kind === "vortexDispel") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "itemId")) return { ok: false, reason: "vortexDispel: лишние поля" };
    if (typeof op.itemId !== "string" || !/^[A-Za-z0-9]{16}$/.test(op.itemId)) return { ok: false, reason: "vortexDispel: id" };
    if (!hasGearFlag(ctx.initiator, "vortexPendant")) return { ok: false, reason: "у инициатора нет Вихревой Подвески" };
    return { ok: true };
  }
  // Психический Обвал (core стр. 62): развеять чужую силу, нацеленную на инициатора с этим Талантом.
  if (op.kind === "collapseDispel") {
    if (Object.keys(op).some(k => k !== "kind" && k !== "itemId")) return { ok: false, reason: "collapseDispel: лишние поля" };
    const it = typeof op.itemId === "string" ? ctx.target?.items?.get?.(op.itemId) : null;
    if (it?.type !== "psychicPower" || !ctx.initiator?.uuid || it.system?.sustainedTargetUuid !== ctx.initiator.uuid) return { ok: false, reason: "collapseDispel: сила не на инициаторе" };
    if (!hasRuleFlag(ctx.initiator, "psyResist.core.psychicCollapse")) return { ok: false, reason: "collapseDispel: нет Таланта" };
    return { ok: true };
  }
  return { ok: false, reason: `неизвестный вид: ${op.kind}` };
}

/** У актора есть предмет с флагом снаряжения (Шип Намтар, Вихревая Подвеска). */
function hasGearFlag(actor, key) {
  return [...(actor?.items ?? [])].some(i => i?.flags?.[NS]?.[key]);
}

/** Виды цели, которые выбирает игрок (apps/target-choice.mjs::TARGET_CHOICE_KINDS) и поля записи цели. */
const HATRED_TARGET_KINDS = ["faction", "race", "feature", "patron", "all"];
const HATRED_TARGET_FIELDS = ["kind", "ref", "value", "name", "img"];

/** Цель Ненависти — плоский объект известных строковых полей разумной длины. */
export function validHatredTarget(t) {
  if (!t || typeof t !== "object" || Array.isArray(t)) return false;
  if (!HATRED_TARGET_KINDS.includes(t.kind)) return false;
  return Object.entries(t).every(([k, v]) => HATRED_TARGET_FIELDS.includes(k) && typeof v === "string" && v.length <= 200);
}

/** Шаблон Hatred из компендиума (описание и значок); недоступен — null, предмет будет минимальным. */
export async function hatredTemplate() {
  try {
    const doc = await globalThis.fromUuid?.(`Compendium.${NS}.talents.Item.${HATRED_PACK_ID}`);
    return doc?.toObject?.() ?? null;
  } catch { return null; }
}

/**
 * «Прочитать значение цели и записать прибавленное» — виды записи, которые на ГМ-клиенте
 * нельзя гонять вперемешку: обе передачи прочтут одно и то же старое число и вторая
 * затрёт первую (wdbc-ekrk2). Листовых вызовов вглубь (writeToTarget) у этих видов нет,
 * поэтому очередь не может запереться сама на себе.
 */
// «Забрать с разгрузки»: две просьбы вперемешку прошли бы проверку до удаления — предмет задвоился бы.
// Императив: «прочитал прежний → удалил → создал» — два наложения на одну цель вперемешку дали бы два носителя.
/** Хирургия и уход, которые МИ выполняет за медика целиком (op «medicSurgery»). */
export const MEDIC_SURGERY_MODES = new Set(["careAssign", "cauterize", "setLimb", "amputate", "reattach", "gangreneSurgery"]);
const SERIAL_KINDS = new Set(["apDebt", "grantCognition", "grantEnergy", "imperativeApply", "imperativeExtend", "infoParryCancel", "flameEaterAbsorb", "legacyMark", "rigSteal"]);
const serialWrite = keyedQueue();

/** Исполнить запись на клиенте, у которого есть право (ГМ или владелец цели). */
export function performTargetWrite(target, op, initiator = null) {
  return SERIAL_KINDS.has(op?.kind)
    ? serialWrite(target, () => _performTargetWrite(target, op, initiator))
    : _performTargetWrite(target, op, initiator);
}

async function _performTargetWrite(target, op, initiator) {
  if (op.kind === "update" || op.kind === "medic") return target.update(op.data);
  if (op.kind === "soulDevoured") return target.setFlag(NS, FATE_SAVE_FAILED_FLAG, true);
  if (op.kind === "namtharThorn") return (await import("./psychic-gear.mjs")).clearCooldowns(target);
  if (op.kind === "flameEaterAbsorb") return (await import("./flame-eater.mjs")).performFlameEaterAbsorb(target, op);
  if (op.kind === "xaniteLock") return (await import("../apps/delayed-summon.mjs")).performXaniteLock(target, op);
  if (op.kind === "arsenalPull") return (await import("./psy-summons.mjs")).performArsenalPull(target, op, initiator);
  if (op.kind === "bottleIn") return (await import("../apps/hell-bottle.mjs")).performBottleIn(target);
  if (op.kind === "bottleGrudge") return (await import("../apps/hell-bottle.mjs")).performBottleGrudge(target, op);
  if (op.kind === "redSands") return (await import("./momentum.mjs")).performRedSands(target);
  if (op.kind === "vampireBite") return (await import("./vampire-thirst.mjs")).performVampireBite(target, op);
  if (op.kind === "spireBreak") return (await import("./crystal-spire.mjs")).breakSpire(target, op.itemId);
  if (op.kind === "extinguish") return (await import("./extinguisher.mjs")).applyExtinguish(target, op.mode, initiator, op.chargeItemId);
  if (op.kind === "ciliceDamage") return (await import("../rules/wounds.mjs")).applyWoundLoss(target, op.amount);
  if (op.kind === "vortexDispel" || op.kind === "collapseDispel") {
    const power = target.items?.get?.(op.itemId);
    if (power?.type !== "psychicPower" || !power.system?.isSustained) return null;
    const { sustainOffPatch } = await import("./psychic-sustain.mjs");
    const { syncItemEffectsDisabled } = await import("../apps/effects.mjs");
    await power.update(sustainOffPatch(power));
    return syncItemEffectsDisabled(power);
  }
  if (op.kind === "addFatigue") {
    const { addFatigue } = await import("../sheets/tabs/conditions.mjs");
    return addFatigue(target, Number(op.amount), { external: true });
  }
  if (op.kind === "resonance" || op.kind === "snareCut") {
    const { conditionApplyFields, conditionRemoveFields } = await import("../sheets/tabs/conditions.mjs");
    const fields = op.kind === "resonance" ? conditionApplyFields("resonance", op.level, target) : conditionRemoveFields("helpless");
    // Путы психосилы перерезаны — запись пленника (combat/psy-tails.mjs) снимается вместе с ними.
    if (op.kind === "snareCut" && target.flags?.[NS]?.psyBound?.length) await (await import("./psy-tails.mjs")).forgetSnareBindings(target);
    return Object.keys(fields).length ? target.update(fields) : null;
  }
  if (op.kind === "rigSteal") return (await import("./rig-steal.mjs")).performRigSteal(target, op, initiator);
  if (op.kind === "putOut") {
    const [{ unquenchable }, { conditionApplyFields, conditionRemoveFields }, { BURNING_FORMULA_FLAG }] = await Promise.all([
      import("../rules/psy-arms.mjs"), import("../sheets/tabs/conditions.mjs"), import("./condition-ticks.mjs")]);
    if (unquenchable(target)) return null;
    return target.update({
      ...conditionRemoveFields("burning"),
      ...(target.getFlag?.(NS, BURNING_FORMULA_FLAG) ? { [`flags.${NS}.-=${BURNING_FORMULA_FLAG}`]: null } : {}),
      ...(op.prone && !target.system?.conditions?.prone ? conditionApplyFields("prone", null, target) : {})
    });
  }
  if (op.kind === "abilityMark") {
    const m = ABILITY_MARKS[op.mark];
    return initiator && m ? target.setFlag(NS, m.flag, await m.value(initiator)) : null;
  }
  if (op.kind === "legacyMark") {
    if (op.mark === "distracting") return target.setFlag(NS, DISTRACTING_LEGACY_FLAG, true);
    if (op.mark === "guardian") return target.setFlag(NS, LEGACY_GUARDIAN_FLAG, { shooterUuid: initiator?.uuid });
    return incrementPunisherLegacyStack(target, { id: op.weaponId });
  }
  if (op.kind === "apDebt") {
    const debt = Number(target.getFlag?.(NS, DEVOURER_OF_TIME_AP_DEBT_FLAG)) || 0;
    return target.setFlag(NS, DEVOURER_OF_TIME_AP_DEBT_FLAG, debt + 1);
  }
  if (op.kind === "applyDamage") {
    const { applyDamageToActor } = await import("./damage.mjs");
    // Приём Борьбы: купол и сквозной щит против него не срабатывают (стр. 240).
    return applyDamageToActor(target, op.source === "grapple" ? { ...op.damage, grappleAttack: true } : op.damage);
  }
  if (op.kind === "grantCognition") {
    // Потолок ½I.b за Раунд считается только в бою: вне боя Раунда нет (как «раз в Ход» у Разгона).
    const { isEncounterActive } = await import("./action-economy.mjs");
    const inCombat = isEncounterActive();
    const flagNow = target.getFlag?.(NS, CLOUD_COGNITION_RECEIVED_FLAG);
    const received = inCombat ? receivedNow(flagNow, game.combat?.id) : 0;
    const plan = planCloudCognition({ amount: op.amount, giverCognition: op.amount, receiver: target.system?.cognition,
      received, cap: cloudCognitionCap(target) });
    if (!plan.ok) return null;
    return target.update({
      "system.cognition.value": (Number(target.system.cognition.value) || 0) + plan.moved,
      ...(inCombat ? { [`${FLAG_PREFIX}${CLOUD_COGNITION_RECEIVED_FLAG}`]: receivedFlagValue(flagNow, game.combat?.id, plan.moved) } : {})
    });
  }
  if (op.kind === "grantEnergy") {
    const en = target.system?.energy;
    const ap = target.system?.apocryphaEnergy;
    const plan = planMotiveEucharist({ amount: op.amount, giverEnergy: op.amount, receiver: {
      main: { value: en?.value, max: en?.maxTotal ?? en?.max },
      apoc: hasApocryphaCoil(target) && (Number(ap?.max) || 0) > 0 ? { value: ap.value, max: ap.max } : null
    } });
    if (!plan.ok) return null;
    return target.update({
      "system.energy.value": (Number(en.value) || 0) + plan.toMain,
      ...(plan.toApoc ? { "system.apocryphaEnergy.value": (Number(ap.value) || 0) + plan.toApoc } : {})
    });
  }
  if (op.kind === "voltagheistChapel") {
    const { placeChapelShield } = await import("./voltagheist.mjs");
    return placeChapelShield(target, initiator);
  }
  if (op.kind === "medicChem") {
    const { performMedicChemWrite } = await import("./medic-chemistry.mjs");
    return performMedicChemWrite(target, op, initiator);
  }
  if (op.kind === "livingBannerBoon") {
    const { changeActorInfamy } = await import("../apps/infamy-points.mjs");
    return changeActorInfamy(target, 1);
  }
  if (op.kind === "crownOfThorns" || op.kind === "soulBurnDamage") {
    const { applyWoundLoss } = await import("../rules/wounds.mjs");
    return applyWoundLoss(target, Number(op.amount));
  }
  if (op.kind === "pariahTouch") {
    const { applyWoundLoss } = await import("../rules/wounds.mjs");
    const res = await applyWoundLoss(target, Number(op.amount));
    // Раны касания не лечатся сверхъестественным (597-r3): счётчик на цели.
    const { PARIAH_SCAR_FLAG, pariahScarAfterTouch } = await import("../rules/null-zones.mjs");
    const scar = pariahScarAfterTouch(target.getFlag?.("warhammer-dbc", PARIAH_SCAR_FLAG), res);
    if (scar > 0) await target.setFlag("warhammer-dbc", PARIAH_SCAR_FLAG, scar);
    return res;
  }
  if (op.kind === "passByMove") {
    const { performPassByMove } = await import("./raven.mjs");
    return performPassByMove(target, op, initiator);
  }
  if (op.kind === "roundhousePush") {
    const { performRoundhousePush } = await import("./roundhouse.mjs");
    return performRoundhousePush(target, op, initiator);
  }
  if (op.kind === "singForMeDamage" || op.kind === "singForMeBoon" || op.kind === "wallPush") {
    const { performNoiseMarineWrite } = await import("./noise-marine.mjs");
    return performNoiseMarineWrite(target, op, initiator);
  }
  if (op.kind === "harbingerMark" || op.kind === "litanyBlessing" || op.kind === "layOnHands" || op.kind === "martyrSummon") {
    const { performDarkApostleWrite } = await import("./dark-apostle.mjs");
    return performDarkApostleWrite(target, op, initiator);
  }
  if (op.kind === "warpsmith") {
    const { performWarpsmithWrite } = await import("./warpsmith.mjs");
    return performWarpsmithWrite(target, op, initiator);
  }
  if (op.kind === "saviorSwap") {
    const { performSaviorSwapWrite } = await import("./master-of-executions.mjs");
    return performSaviorSwapWrite(target, op, initiator);
  }
  if (op.kind === "soulBondLink" || op.kind === "soulBondShare" || op.kind === "soulBondDeathLoss") {
    const { performSoulBondWrite } = await import("./soul-binding.mjs");
    return performSoulBondWrite(target, op, initiator);
  }
  if (op.kind === "observerGrant") {
    const patch = observerOwnershipPatch(target, initiator, game.users ?? []);
    return Object.keys(patch).length ? target.update(patch) : null;
  }
  if (op.kind === "charDamage") {
    const { applyCharDamageButton } = await import("./char-damage-button.mjs");
    return applyCharDamageButton(target, { keys: op.keys, formula: op.formula, amount: op.amount, permanent: op.permanent,
      source: op.source, untilHours: op.untilHours, lock: op.lock });
  }
  if (op.kind === "techHeal") {
    const { healActor } = await import("./heal-target.mjs");
    return healActor(target, op.amount, { healer: initiator });
  }
  if (op.kind === "imperativeApply" || op.kind === "imperativeExtend") {
    const { performImperativeWrite } = await import("./imperative-write.mjs");
    return performImperativeWrite(target, op, initiator);
  }
  if (op.kind === "medicSurgery") {
    const { applyHealing } = await import("../sheets/tabs/healing.mjs");
    return applyHealing(initiator, target, { ...op.opts, mode: op.mode });
  }
  if (op.kind === "medicHeal") {
    const { performMedicHeal } = await import("../sheets/tabs/healing.mjs");
    return performMedicHeal(target, op, initiator);
  }
  if (op.kind === "thrallWyrdDeath") {
    const { performThrallWyrdDeath } = await import("./thrall-wyrd.mjs");
    return performThrallWyrdDeath(target, initiator);
  }
  if (op.kind === "parasiteLeave") {
    const { endParasiticPossession } = await import("../apps/parasite-trait.mjs");
    return endParasiticPossession(target);
  }
  if (op.kind === "critHeal") {
    const { performCritHeal } = await import("./crit-penalties.mjs");
    return performCritHeal(target, op.scope);
  }
  if (op.kind === "commanderRescue") {
    const { performCommanderRescue } = await import("./commander-rescue.mjs");
    return performCommanderRescue(target, op, initiator);
  }
  if (op.kind === "torture") {
    const { performTortureWrite } = await import("../apps/torture.mjs");
    return performTortureWrite(target, op, initiator);
  }
  if (op.kind === "dreadWailFear") {
    const { grantDreadWailFear } = await import("./timed-effects.mjs");
    return grantDreadWailFear(target, initiator);
  }
  if (op.kind === "infoParryCancel") {
    // Одна активация — одна отмена (ревью 01.12 п.3): метка на активаторе.
    const done = target.getFlag?.(NS, "parriedActivations");
    const list = Array.isArray(done) ? done : [];
    if (op.activationId && list.includes(op.activationId)) return null;
    const en = target.system?.energy, cog = target.system?.cognition;
    const upd = {};
    if (op.activationId) upd[`${FLAG_PREFIX}parriedActivations`] = [...list, op.activationId].slice(-20);
    if (op.refundFatigue > 0) upd["system.fatigue.value"] = Math.max(0, (Number(target.system?.fatigue?.value) || 0) - op.refundFatigue);
    if (op.refundEnergy > 0 && en) {
      const cap = Number(en.maxTotal ?? en.max) || 0;
      const v = (Number(en.value) || 0) + op.refundEnergy;
      upd["system.energy.value"] = cap > 0 ? Math.min(cap, v) : v;
    }
    if (op.leech > 0 && cog) upd["system.cognition.value"] = Math.max(0, (Number(cog.value) || 0) - op.leech);
    if (Object.keys(upd).length) await target.update(upd);
    const item = op.itemId ? target.items?.get?.(op.itemId) : null;
    // Процесс снимается; срок без Процесса (пачка Ж) — гасится (ревью 01.12 п.4).
    const timed = item?.flags?.[NS]?.psyTimed;
    if (item?.type === "techPower" && (item.system?.sustained || timed)) {
      if (item.system?.sustained) await item.update({ "system.sustained": false });
      if (timed) await item.unsetFlag(NS, "psyTimed");
      const { syncItemEffectsDisabled } = await import("../apps/effects.mjs");
      await syncItemEffectsDisabled(item);
    }
    return null;
  }
  if (op.kind === "electroCoronaSpent") return performCoronaSpent(target, op.defenderUuid);
  if (op.kind === "inspireHatred") {
    const item = inspiredHatredData(op.target, { uuid: initiator?.uuid ?? "", name: initiator?.name ?? "" }, await hatredTemplate());
    return target.createEmbeddedDocuments("Item", [item]);
  }
  return null;
}

/**
 * Нанести урон приёма актору-цели: своя/ГМ — применяет сам, чужая — просит активного ГМа.
 * @param {Actor} target
 * @param {object} damage    damageData для applyDamageToActor (только поля RELAY_DAMAGE_FIELDS)
 * @param {Actor} initiator  кто бьёт
 * @param {"grapple"|"contact"} [source]  «grapple» — цель обязана быть партнёром инициатора по Борьбе
 * @returns {Promise<boolean>} false — применить некому (нет ГМ в игре)
 */
export function dealDamageToTarget(target, damage, initiator, source = "contact") {
  return writeToTarget(target, { kind: "applyDamage", source, damage }, initiator);
}

/**
 * Записать в актора-цель. Свой/ГМ — пишет сам, иначе просит активного ГМа.
 *
 * @param {Actor} target     цель записи
 * @param {object} op        { kind:"update", data } | { kind:"addFatigue", amount } | { kind:"inspireHatred", target }
 * @param {Actor} initiator  кто действует (владельца сверяет ГМ)
 * @returns {Promise<boolean>} false — записать некому (нет ГМ в игре): вызывающий прерывает приём
 */
export async function writeToTarget(target, op, initiator) {
  if (!target || !op) return false;
  // У живого документа isOwner — всегда булево; «=== false» (а не falsy) лишь
  // оставляет прежний путь голым подставным акторам без этого поля в тестах.
  if (game.user?.isGM || target.isOwner !== false) {
    await performTargetWrite(target, op, initiator);
    return true;
  }
  if (!game.users?.activeGM) {
    ui.notifications?.warn(`⚠️ ${target.name} не ваш, а МИ нет в игре — записать на него действие некому.`);
    return false;
  }
  sendToGM(TARGET_WRITE_ACTION, { initiatorUuid: initiator?.uuid ?? "", targetUuid: target.uuid, op });
  return true;
}

/**
 * Запись, которую может сделать только ГМ (права на документ — observerGrant): ГМ пишет сам,
 * игрок — даже владелец цели — шлёт ГМу; без ГМа в игре — молча ничего (права выдаст ГМ потом).
 */
export async function writeViaGM(target, op, initiator) {
  if (!target || !op) return false;
  if (game.user?.isGM) { await performTargetWrite(target, op, initiator); return true; }
  if (!game.users?.activeGM) return false;
  sendToGM(TARGET_WRITE_ACTION, { initiatorUuid: initiator?.uuid ?? "", targetUuid: target.uuid, op });
  return true;
}

/** Сокет (ГМ): применить запись, присланную игроком. Сверяет всё, что нельзя доверять клиенту. */
export async function applyTargetWriteRelay(data, requester) {
  const initiator = data?.initiatorUuid ? await fromUuid(data.initiatorUuid).catch(() => null) : null;
  const target = data?.targetUuid ? await fromUuid(data.targetUuid).catch(() => null) : null;
  const targetActor = target?.actor ?? target;
  if (!initiator || !targetActor || typeof targetActor.update !== "function") return false;
  const initiatorOwned = !!requester?.isGM || !!initiator.testUserPermission?.(requester, "OWNER");
  // Борьба: цель — партнёр инициатора (флаг на любом из двух), нужно для урона источника «grapple».
  const partners = initiator.getFlag?.(NS, "grapplePartnerUuid") === targetActor.uuid
    || targetActor.getFlag?.(NS, "grapplePartnerUuid") === initiator.uuid;
  const verdict = checkTargetWrite(data?.op, { initiatorOwned, initiator, partners, target: targetActor, allActors: [...(game.actors ?? [])], now: game.time?.worldTime ?? 0 });
  if (!verdict.ok) {
    console.warn(`Warhammer DBC | ${TARGET_WRITE_ACTION} отклонён: ${verdict.reason}`, data?.op);
    return false;
  }
  await performTargetWrite(targetActor, data.op, initiator);
  return true;
}
