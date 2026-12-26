// module/apps/character-wizard.mjs
// ════════════════════════════════════════════════════════════════════════
//  Единый Мастер создания персонажа — пять этапов в одном окне вместо
//  каскада независимых диалогов (было: showCreationWizard в creation.mjs +
//  отдельные диалоги Талантов/Навыков/Конструктора). Живёт поверх уже
//  существующего актора: character-start.mjs заводит пустой лист и сразу
//  открывает этого Мастера на нём; на готовом персонаже Мастера можно
//  перезапустить пунктом «Перезапустить мастера создания» в window.controls
//  листа (module/sheets/actor-sheet.mjs).
//
//  Каждый этап пишет свои данные на актора по «Далее» — гранты (раса,
//  субраса, легион) и броски совершаются в момент подтверждения шага, а не
//  одним патчем в самом конце.
//
//  Этапы 2-5 пока заглушки — реализуются следующими итерациями (см. план
//  «Единый мастер создания персонажа», доступен в памяти сессии).
// ════════════════════════════════════════════════════════════════════════

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

// Флаг «Этап 4 применён» — раньше идемпотентность проверялась по
// system.experience.total > 0, но возврат опыта за совпавший Навык из
// нескольких источников (раса+культура и т.п., rules/duplicate-grants.mjs)
// законно приходит уже на Этапе 3, до всякого применения Этапа 4 — total
// оказывался > 0, «Далее» решал, что стартовый опыт уже выдан, и молча
// пропускал реальную выдачу. Отдельный флаг отличает «Этап 4 реально
// подтверждён» от «на счету случайно оказалась ненулевая сумма».
const START_LEVEL_FLAG_SCOPE = "warhammer-dbc";
const START_LEVEL_FLAG_KEY   = "startLevelApplied";

import { grantMount } from "./mount-grant.mjs";
import { disabledRaceKeys }      from "../constants/features.mjs";
import { BODY_TYPES }            from "../constants/body-map.mjs";
import { raceGroupList, subracesOf, subraceEntries, subraceCostAt, raceDef } from "./race-library.mjs";
import { applyRace, applySubrace, applyLegion, applyYnnari, applyHarlequin,
         actorSubraceItem, clearSubrace, raceItemCurrent, subraceItemCurrent } from "./races.mjs";
import { stepChanges, undoStep } from "./wizard-undo.mjs";
import { buildLegionOptions, buildChapterOptions,
         buildCultureLegionOptions }          from "../constants/legions.mjs";
import { applyHomeworldPicks, homeworldSheetContext, needsIntBonusChoice, rollRandomHomeworldKey,
         homeworldChoiceBlocksHtml, wireHomeworldChoiceBlocks, readHomeworldChoicePicks } from "./homeworlds.mjs";
import { HOMEWORLD_BY_KEY, hasChoices as homeworldHasChoices } from "../constants/homeworlds.mjs";
import { applyDivinationPicks, divinationSheetContext, rollRandomDivinationKey } from "./divinations.mjs";
import { DIVINATION_BY_KEY, hasChoices as divinationHasChoices } from "../constants/divinations.mjs";
import { grantChoiceBlocksHtml, wireGrantChoiceBlocks, readGrantChoicePicks } from "./origin-shared.mjs";
import { characterContext }      from "../sheets/character-context.mjs";
import { generateName, cultureForRace } from "../rules/name-generator.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { aptitudeLine, openAptitudePicker } from "./aptitude-picker.mjs";
import { openPatronPicker, patronLine } from "./patron-picker.mjs";
import { CREATION_ROLL_CHARS, creationBonusRolls, creationCharSum, rollCharDice, charSetFromDice,
         rollFormula, rollFormulaForChar, APT_CHAR_KEYS, APT_OTHER_KEYS, APT_PICK, resolveCreation,
         grantCreationSkills, grantMechanicusImplants, grantMechanicumImplantsTrait,
         grantSkitariiWarPlate, ruSpec } from "./creation.mjs";
import { startingInfamyFormula } from "../rules/starting-infamy.mjs";
import { allowedMethods, effectiveBonusRolls, pointBuyPool, effectiveShifts, pointBuyCost,
         defaultPointBuy, checkPointBuy, canStepPointBuy, applyShifts, completeShifts,
         POINTBUY_MIN, POINTBUY_MAX, SHIFT_STEP } from "../rules/starting-characteristics.mjs";
import { worldCreationMethod } from "../constants/creation-method.mjs";
import { effectivePricingMode } from "../constants/patronage.mjs";
import { ASPIRATION_TABLES } from "../constants/aspirations.mjs";
import { aspirationOptions, aspirationByKey, aspirationPickState } from "./aspirations.mjs";
import { activateAspirationListeners } from "../sheets/tabs/aspirations.mjs";
import { START_LEVELS, START_CAP, startLevelValues, levelForXp, baseXpForTarget } from "../constants/start-levels.mjs";
import { leastExperienced } from "../rules/party-xp.mjs";
import { resolveCultureFx } from "../constants/legions.mjs";
import { cultureFxOf, startGearQualityUp, startGearRarityRelief, startGearNote } from "../rules/legion-culture.mjs";
import { splitTopLevel } from "../helpers/utils.mjs";
import { archetypeEntries, archetypesForRace, applyArchetype, actorArchetypeItem } from "./archetypes.mjs";
import { withMechCollector, describeMechEntry, syncRankAndFileGrants } from "./mechanics.mjs";
import { TALENT_ALIAS, TALENT_CHOICE_SEP } from "../sheets/actor-sheet.mjs";
import { esc } from "../helpers/utils.mjs";
import { tipAttrs } from "../helpers/mod-text.mjs";
import { testCardHtml } from "../helpers/test-card.mjs";
import { activateOptionPopups } from "../sheets/option-popup.mjs";
import { openCompendiumBrowser, weaponTypeFolderIds } from "./compendium-browser.mjs";
import { isUnrated } from "./compendium-filters.mjs";
import {
  splitGearTopLevel, gearChoiceOptions, parseGearEntry, parseGearItem, describeGearSpec,
  matchEquipPointsBonus, matchGearSizeRule, matchStandardSystemsCount, constructorCoverage,
  needsLegionProp, normName,
  qualityForAvailability, defaultQualityPlan, startingRunicWeaveLines
} from "../rules/creation-gear.mjs";
import { findGroupEntry } from "../constants/skill-specializations.mjs";
import { actorFactionsContext, activateFactionFieldListeners } from "./actor-factions.mjs";
import { buildGearIndex, findGearNamed, gearObjects } from "./gear-grant.mjs";
import { EQUIP_SHOP_ROWS, EQUIP_SHOP_ROW_BY_KEY, EQUIP_SHOP_PACKS, equipPointsTotal, equipPointsLeft,
         equipPointsInfBonus, EQUIP_POINTS_PENALTY_CAPABILITY, canAffordRow, planStartingAmmo, sacrificeModPack, SACRIFICE_MOD_COUNT, SACRIFICE_MOD_MAX_AVAILABILITY }
  from "../rules/equip-shop.mjs";
import { ITEM_QUALITY_LIST, capUpgradeQuality, normQuality } from "../constants/quality.mjs";
import { pastRaceKey, raceMatches } from "../rules/race.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";

// Текст расы Астартес («Power Armour Mk III-VII» в race.gear) называет
// ДИАПАЗОН марок, а не одну фиксированную вещь — игрок выбирает одну марку
// внутри диапазона. Имена — ТОЧНЫЕ имена предметов компендиума
// warhammer-dbc.armor (Астартес/Броня/Силовая), сверено с пользователем по
// реальным uuid; порядок — хронологический (по номеру марки), нужен для
// вырезания диапазона «от…до». Держим здесь, а не в constants/, — нужен
// только этому разбору текста снаряжения.
const POWER_ARMOUR_MARKS = [
  { n: "II",   name: "Мк II Крестовый Поход" },
  { n: "III",  name: "Мк III Железный" },
  { n: "IV",   name: "Мк IV Максимус" },
  { n: "V",    name: "Мк V Ереси" },
  { n: "VI",   name: "Мк VI Корвус" },
  { n: "VII",  name: "Мк VII Аквила" },
  { n: "VIII", name: "Мк VIII Странник" },
  { n: "X",    name: "Мк X Примарис" }
];

// «N Стандартные системы» в race.gear Астартес — выбор N штук ИЗ КОНКРЕТНОЙ
// папки компендиума warhammer-dbc.armour-systems (id папки постоянен, как и
// любой id Foundry, сверен с пользователем), а не один произвольный предмет.
const STANDARD_SYSTEMS_FOLDER = "PJGdkJLkUXdx2JTp";

// Те же типы, что STACKABLE_TYPES в compendium-browser.mjs (quantity вместо N
// раздельных копий) — свой список здесь, а не импорт: тот приватный модулю.
const EQUIP_STACKABLE_TYPES = new Set(["weapon", "gear", "ammo", "drug", "tool"]);

// Правило «снаряжение модифицируется под Огрина» и его ключ свойства оружия
// живут в rules/creation-gear.mjs (GEAR_SIZE_RULE_PROPS).

// Ключ флага-ведомости выданного снаряжения (см. _confirmGear): что именно
// Мастер уже выдал по КАЖДОЙ строке текста Расы/Архетипа. Нужен потому, что
// три категорийных потока («N Стандартные системы», «L. <Категория>»,
// «N элементов до R») и ручной подбор выбирают ИЗ КАТЕГОРИИ, а не по имени, —
// сверить их с уже выданным по названию предмета (как это делает onActor для
// именных строк) нельзя в принципе, и повторный заход в Мастера спрашивал их
// заново и выдавал вторую пачку (wdbc-27ig).
const GEAR_LEDGER_FLAG = "creationGear";
/** Стартовые боеприпасы уже выданы персонажу — защита от повторного прохода Мастера. */
const STARTING_AMMO_FLAG = "startingAmmoGranted";
/** Кубики комплектов Генерации на акторе: повторное открытие Мастера не перебрасывает их. */
const CHAR_DICE_FLAG = "creationCharDice";

/** Следующая ступень Качества вверх по ITEM_QUALITY_LIST; на «Высшем» и выше остаётся на месте (не выпрыгивает в Arts.Q апгрейдом). */
function nextQuality(q) {
  const i = ITEM_QUALITY_LIST.indexOf(q);
  if (i < 0 || i === ITEM_QUALITY_LIST.length - 1) return q;
  return ITEM_QUALITY_LIST[i + 1];
}

/**
 * Что можно пожертвовать за 3 модификации (стр. 24) — «оружие, броня,
 * кибернетика».
 *
 * ДВА ИСКЛЮЧЕНИЯ, и оба про вещи, которые предметами являются, а снаряжением —
 * нет:
 *
 * • Интегральные атаки (Кулак, Пинок, Удар головой — flags.warhammer-dbc.
 *   integralAttack, wdbc-6ry7): их нельзя реально удалить, preDeleteItem
 *   блокирует удаление, пока жив источник. Без исключения игрок получал три
 *   модификации бесплатно, а «пожертвованная» врождённая атака оставалась.
 *
 * • Импланты Астартес (category "astartes") — это девятнадцать органов
 *   геносемени: Оккулоб, Ухо Лимана, Прогеноиды, Чёрный Панцирь и прочие.
 *   Они не покупаются и не снимаются, это части тела космодесантника.
 *   Предлагать сдать Прогеноидные Железы в обмен на прицел к болтеру —
 *   бессмыслица, а список из-за них раздувался на два десятка строк
 *   (жалоба владельца 07.09.2026). Остальная кибернетика и биоимпланты
 *   остаются: они как раз покупаются за Редкость и жертвуются законно.
 */
export function sacrificeCandidates(items) {
  return [...(items ?? [])].filter(it =>
    ["weapon", "armor", "cybernetic", "implant"].includes(it?.type)
    && !it.getFlag?.("warhammer-dbc", "integralAttack")
    && it.system?.category !== "astartes");
}

/**
 * Что на листе можно «улучшить на ступень Качества» за Очки Снаряжения:
 * предметы с Редкостью в пределах строки таблицы. Предмет БЕЗ Редкости (Имплант
 * без книжной Редкости, r0 23.10.2026) не R0 — его нет в продаже, и поднимать ему
 * Качество «как R0» нельзя; тот же отбор, что у потолка Обозревателя (isUnrated).
 * @param {Iterable<object>} items  предметы актора
 * @param {{maxAvailability:number, minAvailability?:?number}} row  строка магазина
 */
export function upgradeQualityCandidates(items, row) {
  return [...(items ?? [])].filter(it => {
    if (!["weapon", "armor", "gear", "tool", "ammo", "drug", "forcefield", "cybernetic", "implant"].includes(it?.type)) return false;
    const availability = it.system?.availability;
    if (isUnrated({ type: it.type, availability })) return false;
    const av = Number(availability) || 0;
    return av <= row.maxAvailability && (row.minAvailability == null || av >= row.minAvailability);
  });
}

export const WIZARD_STEPS = [
  { id: "origin",          label: "Происхождение" },
  { id: "characteristics", label: "Характеристики" },
  { id: "archetype",       label: "Архетип" },
  { id: "aspirations",     label: "Стремления" },
  { id: "gear",            label: "Снаряжение" }
];

/**
 * Подпись «Применяется…» на «Далее» — только пока применение идёт САМО. Когда
 * на экране строки выбора Конструктора, игра ждёт игрока: «Применяется…» на
 * серой кнопке выглядело зависанием (баг 05.12: Астартес, «Общие знания» и
 * «Язык» на Этапе 1 — Сергей ждал, а кнопка ждала его выбора).
 */
export function nextButtonApplying({ confirmingOrigin = false, confirmingArchetype = false, pendingChoices = 0 } = {}) {
  return (confirmingOrigin || confirmingArchetype) && !pendingChoices;
}

// ── Действия шаблона (data-action) ──────────────────────────────────────────
// Раньше три кнопки шага жили на отдельном атрибуте data-wiz-action со своей
// ручной делегацией (`on(...)` в _onRender, ниже) — единственное место в
// проекте, обходящее декларативный DEFAULT_OPTIONS.actions ApplicationV2. Из-
// за этого v2-sheet-contract.mjs их вообще не проверял: пустое множество
// data-action и пустая карта actions совпадали как равные, тест проходил
// вхолостую. Унифицировано под общую конвенцию проекта (см. horde-sheet.mjs).
function onWizBack() { if (!this._confirmingArchetype) this._goStep(this.stepIndex - 1); }
function onWizNext() { return this._onNext(); }
async function onWizFinish() {
  if (this._confirmingGear) return;
  if (this.step.id === "gear" && !this._gearDone) await this._confirmGear();
  // Лёгкое уведомление ГМ (wdbc-agc) — не блокирует персонажа, просто просит
  // проверить: раньше Мастер завершался молча, и ГМ узнавал о новом персонаже
  // только случайно наткнувшись на него в списке. Не игроку — свою же
  // карточку видеть незачем (whisper только GM).
  if (!game.user.isGM) {
    // И это уведомление, не тест (wdbc-kuun) — шёпот ГМу «проверь».
    ChatMessage.create({
      content: testCardHtml({
        title: "🧙 Создание персонажа завершено",
        outcome: `Игрок <b>${esc(game.user.name)}</b> закончил Мастера создания для <b>${esc(this.actor.name)}</b> — стоит проверить.`
      }),
      whisper: ChatMessage.getWhisperRecipients?.("GM") || [],
      speaker: { alias: this.actor.name }
    });
  }
  // _confirmGear() кончает своим render(false) (снять «Применяется…»), который
  // сам не awaited — вызванный сразу вслед close() иногда проигрывал этой
  // гонке: рендер из finally долетал ПОСЛЕ close() и окно фактически
  // оставалось открытым. Даём кадру осесть перед close().
  await new Promise(r => setTimeout(r, 0));
  this.close();
}

export class CharacterWizard extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "wh-char-wizard-{id}",
    classes: ["warhammer-dbc", "wh-holo", "wh-char-wizard"],
    position: { width: 620, height: 760 },
    window: { resizable: true },
    actions: {
      wizBack: onWizBack,
      wizNext: onWizNext,
      wizFinish: onWizFinish
    }
  };

  static PARTS = {
    body: {
      template: "systems/warhammer-dbc/templates/apps/character-wizard.hbs",
      root: true, scrollable: [".wiz-step-body"]
    }
  };

  constructor(actor, options = {}) {
    super({ id: `wh-char-wizard-${actor.uuid.replaceAll(".", "-")}`, ...options });
    this.actorId = actor.uuid;   // uuid: у несвязанного токена свой актор, не заготовка мира
    this.stepIndex = 0;
    // Поле Фракции (activateFactionFieldListeners, ./actor-factions.mjs)
    // создаёт/удаляет embedded-предмет само, без обратного вызова к нам —
    // без этих хуков новая фишка не появилась бы в форме шага до следующего
    // «ручного» render() от чего-то другого.
    const onFactionItemChange = item => { if (item?.parent?.uuid === this.actorId && item.type === "faction") this.render(false); };
    this._factionHookIds = [
      { hook: "createItem", id: Hooks.on("createItem", onFactionItemChange) },
      { hook: "deleteItem", id: Hooks.on("deleteItem", onFactionItemChange) }
    ];
    // Снимок «поле было пустым до Мастера» — берётся ОДИН раз, до первой
    // выдачи расы на Этапе 1 (та уже пишет часть суммы в те же поля), и
    // используется на Этапе 2: без снимка «пусто ли» перестало бы отличать
    // новый лист от персонажа, которого просто открыли Мастером повторно.
    this._wasEmpty = null;
    // Бросок Стартового Бесчестия отыгран этой сессией Мастера — см.
    // _confirmCharacteristics: живая проверка "characteristics.inf.base===0"
    // для защиты от повторного броска не годится (raceCharsUpdate внутри
    // applyRace на Этапе 1 УЖЕ пишет расовую базу в то же поле, напр. 19 у
    // Астартес, — бросок выше неё молча ни разу не срабатывал, wdbc-31b).
    this._infamyRolled = false;
    // То же для Стартовых Ран Архетипа (_finishArchetypeStep, wdbc-6rjtc.7).
    this._woundsRolled = false;
    // Откат Этапов (wizard-undo.mjs): что каждый «Далее» изменил на листе и с
    // каким выбором Происхождение/Архетип применены этой сессией Мастера.
    this._stepChanges = [];
    this._appliedOrigin = null;
    this._appliedArchetype = null;
    // Состояние Этапа 2 (метод «Генерация») — переживает render() внутри
    // шага, но не должно переживать возврат на Этап 1 и повторный заход.
    this.charSets = null;
    this.activeSetIdx = 0;
    this.charAssign = {};
    this.armedVi = null;
    // Метод (Генерация/Сборка), «Рядовой», раскладка Сборки и Смещения —
    // rules/starting-characteristics.mjs; заводятся в _ensureCharState.
    this.charMethod = "generation";
    this.rankAndFile = false;
    this.pbAlloc = null;
    this.shifts = [];
    this.pickedApts = new Set();
    // Состояние Этапа 4 — выбор уровня стартовой игры (Стремления пишутся
    // сразу через activateAspirationListeners, своего состояния не требуют).
    this.startLevelKey = START_LEVELS[0].key;
    this.startExtraXp = 0;
    this.startExtraInf = 0;
    this.startExtraCor = 0;
    // Этап 3: библиотека Талантов (для подписи специализаций) грузится
    // один раз лениво; выборы-развилки — прямо в форме шага, а не в
    // отдельном диалоге (см. _archTalentChoices/_confirmArchetype).
    this._talentLib = null;
    this._talentLibLoading = false;
    this.talentPicks = {};
    // Диалоги ИЛИ/спец-выбора Конструктора (mechanics.mjs) при выдаче
    // архетипа собираются сюда вместо всплывающих Dialog — см. _mechCollector.
    // Бюджетные покупки (Психосилы/Техночудеса) коллектор не перехватывает,
    // остаются отдельным окном (Обозреватель компендиумов).
    this.pendingMechChoices = [];
    this.pendingAspirationChoices = [];
    this._confirmingArchetype = false;
    this._isClosing = false;
    // Этап 5: выбор текстового снаряжения (arch.gear/race.gear и т.п.) —
    // gearPicks хранит выбранную ЭТИКЕТКУ (не предмет) на каждую группу
    // выбора; сами предметы резолвятся на подтверждении, см. _confirmGear.
    this.gearPicks = {};
    this._confirmingGear = false;
    this._gearDone = false;
    // Очки Снаряжения (стр. 24) — пул Inf.b + ручной бонус ГМа, тратится по
    // фиксированной таблице (module/rules/equip-shop.mjs) кнопками прямо на
    // Этапе 5, независимо от текстового снаряжения Расы/Архетипа выше.
    // spent — сколько уже потрачено этой сессией Мастера (не переживает
    // закрытие/переоткрытие, как и остальное состояние шагов).
    this._equipSpent = 0;
    this._equipBonusPoints = 0;
    // Пока идёт одна покупка (Обозреватель компендиумов/диалог выбора уже
    // полученного предмета) — блокируем остальные кнопки лавки, тот же приём,
    // что у _confirmingGear.
    this._confirmingEquipShop = false;
    // Родной мир с выбором «N специализаций = Int.b×2» (Исследовательская
    // станция) нельзя применить прямо на Этапе 1 — Интеллект появляется
    // только на Этапе 2, диалог показал бы «доступно 0». Ключ мира копится
    // здесь и по-настоящему применяется по подтверждению Этапа 2 (см.
    // _onNext), когда Int.b уже посчитан.
    this._pendingHomeworldKey = null;
    // Строки выбора Родного мира (Hatred/Peer/etc, «Общие знания» и т.п.) —
    // раньше показывались всплывающим Dialog (promptChoices, apps/homeworlds.mjs),
    // теперь инлайн в форме шага, тем же принципом, что у Расы/Архетипа/
    // Стремлений. factionTargets — asyncные результаты Обозревателя для
    // пикера цели (wireTargetChoice, apps/target-choice.mjs), их DOM не
    // хранит, поэтому переживают перерисовку только на this.
    this._hwTargetState = { factionTargets: {} };
    // Предсказание с выбором (напр. «Будь благом братьям и погибелью
    // врагам» — Hatred+Peer) — та же инлайн-строка вместо Dialog, отдельное
    // состояние от Родного мира (оба могут ждать ответа одновременно).
    this._pendingDivinationKey = null;
    this._dvTargetState = { factionTargets: {} };
  }

  get actor() { return fromUuidSync(this.actorId); }
  get title() { return `Мастер создания — ${this.actor?.name || ""}`; }
  get step()  { return WIZARD_STEPS[this.stepIndex]; }

  async _prepareContext(options) {
    const actor = this.actor;
    if (!actor) return { missing: true };
    const sys = actor.system;
    const cc  = characterContext(actor);

    const offRaces = disabledRaceKeys();
    const raceGroups = raceGroupList().map(g => ({
      label: g.label,
      races: g.races.filter(r => r.key === sys.race || !offRaces.includes(r.key))
        .map(r => ({ key: r.key, label: r.label, selected: r.key === sys.race }))
    })).filter(g => g.races.length);
    // Цена субрасы — рядом с названием: платится стартовым опытом на Этапе 4.
    // Субраса, покупаемая уровнями (Затупленный 1–4), — строкой на уровень:
    // значение «ключ@уровень», уровень пишется в system.subraceTier.
    const subDefs = subraceEntries();
    const curTier = Math.max(1, Number(sys.subraceTier) || 1);
    const subraceOpts = subracesOf(sys.race).flatMap(s => {
      const def = subDefs[s.key];
      const tiers = def?.tierCosts?.length ? def.tierCosts.map((_, i) => i + 1) : [0];
      return tiers.map(t => {
        const cost = subraceCostAt(def, t || 1);
        const name = t ? `${s.label} (${t})` : s.label;
        return { key: t ? `${s.key}@${t}` : s.key, label: cost ? `${name} (${cost} XP)` : name,
                 selected: s.key === sys.subrace && (!t || t === curTier) };
      });
    });
    const isAstartes = sys.race === "astartes";

    return {
      missing: false,
      name: actor.name,
      steps: WIZARD_STEPS.map((s, i) => ({ ...s, active: i === this.stepIndex, done: i < this.stepIndex })),
      stepId: this.step.id,
      stepLabel: this.step.label,
      isFirstStep: this.stepIndex === 0,
      isLastStep:  this.stepIndex === WIZARD_STEPS.length - 1,

      raceGroups, subraceOpts,
      raceChosen: !!sys.race,
      hasSubrace: subraceOpts.length > 0,
      isAstartes,
      // Телосложение (та же вкладка «ЗАПИСИ», см. character-context.mjs) —
      // задаёт маски силуэта на вкладке «ТЕЛО»; у Астартес выбора нет, они
      // всегда мужчины (см. isAstartes-гейт в самом шаблоне).
      bodyTypes: Object.entries(BODY_TYPES).map(([key, label]) =>
        ({ key, label, selected: (sys.bodyType || "male") === key })),
      legionOptions:  isAstartes ? buildLegionOptions(sys.geneSeed?.legion || "") : "",
      chapterOptions: isAstartes ? buildChapterOptions(sys.geneSeed?.legion || "", sys.geneSeed?.chapter || "") : "",
      cultureOptions: isAstartes ? buildCultureLegionOptions(sys.geneSeed?.cultureLegion || "") : "",
      // Культура от банды/ордена — тот же выбор, что и на листе (Заметки,
      // hasCultureOverride в sheet-helpers.mjs), сюда раньше не был перенесён:
      // Мастер предлагал культуру только на уровне легиона целиком (wdbc-k8p).
      hasCultureOverride: isAstartes && !!sys.geneSeed?.cultureLegion,
      cultureChapterOptions: isAstartes
        ? buildChapterOptions(sys.geneSeed?.cultureLegion || "", sys.geneSeed?.cultureChapter || "") : "",
      alignment: sys.alignment || "loyalist",

      isAeldari: cc.isAeldari, isYnnari: cc.isYnnari, isHarlequin: cc.isHarlequin, isDrukhari: cc.isDrukhari,
      showWorldOrigin: cc.showWorldOrigin,
      worldOptions: cc.worldOptions, bandOptions: cc.bandOptions,
      drukhariFactionOptions: cc.drukhariFactionOptions, drukhariDistrictOptions: cc.drukhariDistrictOptions,
      masqueOptions: cc.masqueOptions,
      ynnariPastOptions: cc.ynnariPastOptions, harlequinPastOptions: cc.harlequinPastOptions,
      ynnariPast: sys.ynnariPast || "", harlequinPast: sys.harlequinPast || "",

      homeworld:  this._homeworldStepContext(),
      homeworldChoice: this._homeworldChoiceContext(),
      divination: this._divinationStepContext(),
      divinationChoice: this._divinationChoiceContext(),
      ...actorFactionsContext(actor),

      ...(this.step.id === "characteristics" ? this._charStepContext() : {}),
      ...(this.step.id === "archetype" ? this._archetypeStepContext() : {}),
      ...(this.step.id === "aspirations" ? this._aspirationsStepContext() : {}),
      ...(this.step.id === "gear" ? this._gearStepContext() : {}),
      // «Далее» с Этапа 2 ждёт полного выбора Склонностей — иначе цена
      // покупок и возврат за совпавшую выдачу считались бы не по тем данным.
      // На Этапе 3 «Далее» ЗАБЛОКИРОВАНА, только пока есть строки выбора без
      // ответа (или конфликт между строками — см. _allMechChoicesPicked), ЛИБО
      // пока applyArchetype молча довершает что-то без вопросов (бюджетная
      // покупка и т.п.) — сами строки выбора кнопку не блокируют, отвечать на
      // них и жать «Далее» можно сразу. «Назад» по-прежнему блокирована на
      // всё время применения — прерывать его на середине означало бы бросить
      // актора частично выданным. На Этапе 5 «Готово» блокируется, пока
      // резолвятся предметы снаряжения.
      nextDisabled: (this.step.id === "characteristics" && !(this._aptReady() && this._charMethodReady()))
        // До старта применения — обычная проверка «раса выбрана». После
        // старта — тем же, чем и у Архетипа: строки без ответа/конфликт, либо
        // тихое применение без вопросов.
        || (this.step.id === "origin" && (this._originApplyPromise
              ? (this.pendingMechChoices.length ? !this._allMechChoicesPicked() : this._confirmingOrigin)
              : !this.actor.system.race))
        || (this.step.id === "archetype" && (this.pendingMechChoices.length
              ? !this._allMechChoicesPicked()
              : this._confirmingArchetype)),
      finishDisabled: this._confirmingGear,
      backDisabled: this.stepIndex === 0 || this._confirmingOrigin || this._confirmingArchetype || this._confirmingGear,
      confirmingOrigin: this._confirmingOrigin,
      confirmingArchetype: this._confirmingArchetype,
      nextApplying: nextButtonApplying({ confirmingOrigin: this._confirmingOrigin,
        confirmingArchetype: this._confirmingArchetype, pendingChoices: this.pendingMechChoices.length }),
      confirmingGear: this._confirmingGear,
      originPendingNote: ((this._originApplyPromise || this.actor.system.race) && !this.pendingMechChoices.length)
        ? "Если у Расы/Субрасы есть покупки по бюджету — откроется отдельным окном сразу после «Далее»."
        : "",
      pendingMechChoices: this.pendingMechChoices.map(r => r.type === "or"
        ? { type: "or", key: r.key, itemName: r.itemName, skipped: r.pending?.kind === "skip",
            options: r.options.map((o, idx) => ({
              idx, label: o.label,
              // Тот же Навык уже выбран в ДРУГОЙ ещё не применённой строке —
              // нельзя выбрать его снова здесь (см. _claimedSkillKeys).
              disabled: !!(o.entry?.skillKey && this._claimedSkillKeys(r.key).has(o.entry.skillKey)),
              selected: r.pending?.kind === "pick" && r.pending.value === o.entry
            })) }
        : { type: "spec", key: r.key, skillLabel: r.skillLabel, need: r.need, many: r.need > 1,
            skipped: r.pending?.kind === "skip",
            choices: r.choices.map((c, idx) => ({
              idx, label: c.display, picked: r.picked.includes(idx),
              // Радио (одиночный выбор, need===1) хранит ответ в r.pending, а
              // не в r.picked (тот только для чекбоксов «любые N») — иначе
              // после перерисовки (теперь она случается чаще: строка больше
              // не исчезает сразу по ответу) выбранная радиокнопка визуально
              // сбрасывалась бы, хотя JS-состояние ответ уже помнит.
              checked: r.need === 1 && r.pending?.kind === "pick" && r.pending.value === c
            })),
            pickedCount: r.picked.length })
    };
  }

  /**
   * Контекст дропдауна Родного мира для Этапа 1. Обычный
   * `homeworldSheetContext` метит «выбрано» по реально гранту (embedded-
   * предмету) — а мир с выбором намеренно повисает неприменённым, пока
   * игрок не ответит на строки ниже (см. _pendingHomeworldKey), поэтому
   * здесь подменяем «выбрано» на отложенный ключ, чтобы селект не
   * откатывался обратно на «— не выбрано —» после выбора игрока.
   */
  _homeworldStepContext() {
    const ctx = homeworldSheetContext(this.actor);
    if (!ctx) return ctx;
    if (this._pendingHomeworldKey) {
      const key = this._pendingHomeworldKey;
      return {
        ...ctx, current: key,
        options: ctx.options.map(o => ({ ...o, selected: o.key === key })),
        // Int-зависимый мир (Исследовательская станция) — единственный
        // случай, где строки выбора реально не могут появиться раньше Этапа
        // 2: число специализаций считается от Бонуса Интеллекта, а его ещё
        // нет. Остальные choice-миры показывают строки сразу же, см.
        // _homeworldChoiceContext.
        deferredNote: needsIntBonusChoice(key)
          ? "Этот мир даёт выбор специализаций по Интеллекту — уточнится сразу после Этапа 2 («Характеристики»), когда станет известен бонус Интеллекта."
          : ""
      };
    }
    return ctx;
  }

  /**
   * Строки выбора отложенного Родного мира — инлайн вместо всплывающего
   * Dialog (та же «гайдлайна», что у Расы/Архетипа/Стремлений: игрок видит
   * выбор сразу в форме шага). Int-зависимый мир (needsIntBonusChoice)
   * показывает строки только на Этапе 2, когда Int.b уже посчитан —
   * до этого здесь пусто, а вместо строк — deferredNote выше.
   */
  _homeworldChoiceContext() {
    const key = this._pendingHomeworldKey;
    if (!key) return null;
    const hw = HOMEWORLD_BY_KEY[key];
    if (!hw || !homeworldHasChoices(hw)) return null;
    const needsInt = needsIntBonusChoice(key);
    if (needsInt && this.step.id !== "characteristics") return null;
    if (!needsInt && this.step.id !== "origin") return null;
    return {
      hwLabel: hw.label,
      featureName: hw.feature.name,
      featureDesc: hw.feature.desc,
      blocksHtml: homeworldChoiceBlocksHtml(hw, this.actor)
    };
  }

  /**
   * Контекст дропдауна Предсказания для Этапа 1 — тот же приём, что и у
   * Родного мира выше: пока выбор не отвечен (см. _pendingDivinationKey),
   * подменяем «выбрано» на отложенный ключ.
   */
  _divinationStepContext() {
    const ctx = divinationSheetContext(this.actor);
    if (!ctx) return ctx;
    if (this._pendingDivinationKey) {
      const key = this._pendingDivinationKey;
      return { ...ctx, current: key, options: ctx.options.map(o => ({ ...o, selected: o.key === key })) };
    }
    return ctx;
  }

  /** Строки выбора отложенного Предсказания — инлайн вместо Dialog, см. _homeworldChoiceContext. */
  _divinationChoiceContext() {
    const key = this._pendingDivinationKey;
    if (!key) return null;
    const def = DIVINATION_BY_KEY[key];
    if (!def || !divinationHasChoices(def)) return null;
    return {
      dvText: def.text,
      dvEffect: def.effect,
      blocksHtml: grantChoiceBlocksHtml({ charChoices: def.charChoices, choices: def.choices, actor: this.actor })
    };
  }

  // ── Этап 3: Архетип, Умения/Таланты, Раны ────────────────────────────────

  _archetypeStepContext() {
    const sys = this.actor.system;
    const entries = archetypesForRace(sys.race || "human", {
      subrace: sys.subrace || "",
      pastRace: sys.ynnariPast || ""
    });
    const grouped = {};
    for (const [k, a] of entries) (grouped[a.group || ""] ??= []).push({ key: k, name: a.name, selected: k === sys.archetype });
    const archGroups = Object.entries(grouped).map(([g, opts]) => ({ label: g, opts }));
    const arch = archetypeEntries()[sys.archetype];
    this._ensureTalentLib();
    const { fixed, choices } = this._archTalentChoices();
    return {
      archGroups,
      hasArchetypes: entries.length > 0,
      archKey: sys.archetype || "",
      archDesc: arch?.desc || "",
      archNote: !entries.length
        ? "Для этой расы Архетипов нет. Иннари: сперва выберите Прошлое на странице «Происхождение»."
        : "",
      // Раса/Культура/Субраса/Архетип нередко называют один и тот же Талант
      // (геносемя Астартес — характерный пример: race+cultFx оба перечисляют
      // Sound Constitution). _createTalentsFromList на «Далее» и так создаёт
      // его лишь ОДИН раз (повтор в общем списке — просто описка источника,
      // rules/duplicate-grants.mjs), но без схлопывания превью честно
      // показывало те же 4 одинаковые строки подряд — выглядело как баг.
      // Схлопываем ТОЛЬКО отображение (то, что реально пойдёт на актора,
      // остаётся в `fixed` как есть — та функция сама разберётся с дублями).
      talentFixedNames: (() => {
        const counts = new Map();
        for (const e of fixed) {
          const label = this._talentNameOf(e);
          counts.set(label, (counts.get(label) || 0) + 1);
        }
        return [...counts].map(([label, n]) => n > 1 ? `${label} ×${n}` : label);
      })(),
      talentChoiceRows: choices.map((c, i) => this._talentChoiceRow(c, i)),
      // Покупка Техночудес/Психосил уже устроена в самой Механике архетипа
      // (kind:"equipment", equipCategoryPack:"psychic-powers"/"tech-powers",
      // бюджет в опыте) и применяется applyArchetype синхронно
      // (SKIP_MECHANICS_HOOK, как у applyRace). Простые ИЛИ/спец-выборы
      // Конструктора (Навык/Талант на выбор) собираются прямо в форму этого
      // шага через withMechCollector — см. pendingMechChoices ниже; они
      // появляются по одному, по мере того как Конструктор до них доходит.
      // Бюджетный Обозреватель компендиумов (Психосилы/Техночудеса/снаряжение
      // по бюджету) коллектор не перехватывает — этому нужен полноценный
      // экран, он остаётся отдельным окном, но теперь корректно дождётся его
      // сама «Далее».
      archPendingNote: (arch && !this.pendingMechChoices.length)
        ? "Если у архетипа есть покупки по бюджету (Психосилы/Техночудеса/снаряжение) — откроется отдельным окном сразу после «Далее»."
        : ""
    };
  }

  async _ensureTalentLib() {
    if (this._talentLib || this._talentLibLoading) return;
    this._talentLibLoading = true;
    try {
      const pack = game.packs.get("warhammer-dbc.talents");
      this._talentLib = pack ? await pack.getDocuments() : [];
    } catch (e) { this._talentLib = []; }
    this._talentLibLoading = false;
    if (this.step.id === "archetype") this.render(false);
  }

  /** Тот же разбор, что в actor-sheet.mjs:_applyStartingTalents, но без диалога — раскладка на fixed/choices. */
  _archTalentChoices() {
    const sys = this.actor.system;
    const archKey = sys.archetype || "";
    if (!archKey) return { fixed: [], choices: [] };
    const { race, arch, sub, past } = resolveCreation({
      raceKey: sys.race, subraceKey: sys.subrace, archKey,
      ynnariPast: sys.ynnariPast, harlequinPast: sys.harlequinPast
    });
    const cultFx = sys.geneSeed?.legion
      ? resolveCultureFx(sys.geneSeed.cultureLegion || sys.geneSeed.legion,
                          sys.geneSeed.cultureChapter || sys.geneSeed.chapter)
      : null;
    const talRaw = [].concat(
      race?.talents ? splitTopLevel(race.talents) : [],
      past?.talents ? splitTopLevel(past.talents) : [],
      sub?.talents  ? splitTopLevel(sub.talents)  : [],
      arch?.talents ? [arch.talents] : [],
      cultFx?.grantTalents || []
    );
    const entries = [];
    for (const r of talRaw) for (const e of splitTopLevel(String(r))) entries.push(e);
    const real = entries.filter(e => !/\d\s*(xp|хр)/i.test(e) && !/талант/i.test(e));

    const fixed = [], choices = [];
    for (const e of real) {
      if (TALENT_CHOICE_SEP.test(e)) {
        choices.push({ type: "or", raw: e, options: e.split(TALENT_CHOICE_SEP).map(s => s.trim()).filter(Boolean) });
      } else {
        const m = e.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
        if (m && /люб/i.test(m[2])) {
          const count = parseInt((m[2].match(/\d+/) || ["1"])[0], 10) || 1;
          choices.push({ type: "wild", raw: e, base: m[1].trim(), count, opts: this._talentSpecOpts(m[1].trim()) });
        } else fixed.push(e);
      }
    }
    return { fixed, choices };
  }

  _talentFind(base) {
    const norm = s => (s || "").toLowerCase().replace(/\s+/g, " ").trim();
    const lib = this._talentLib || [];
    const byEng = new Map(); for (const d of lib) byEng.set(norm(d.name.split("/")[0]), d);
    return byEng.get(norm(base)) || byEng.get(TALENT_ALIAS[norm(base)] || "\0");
  }

  _talentSpecOpts(base) {
    const s = this._talentFind(base)?.system?.specialization || "";
    if (!s || /люб|кажд|для каждого|организац/i.test(s)) return null;
    return s.split(",").map(x => ruSpec(x.trim())).filter(Boolean);
  }

  /** «English (спец.) — Русское» по данным библиотеки, как в старом диалоге выбора. */
  _talentNameOf(raw) {
    const m = String(raw).match(/^(.*?)\s*(\([^)]*\))?\s*$/);
    const base = (m ? m[1] : raw).trim();
    const spec = m && m[2] ? " " + m[2] : "";
    const d = this._talentFind(base);
    if (!d) return String(raw);
    const parts = String(d.name).split("/");
    const ru = parts.length > 1 ? parts[1].trim() : "";
    return ru ? `${base}${spec} — ${ru}` : `${base}${spec}`;
  }

  _talentChoiceRow(c, i) {
    if (c.type === "or") {
      return {
        i, type: "or",
        options: c.options.map(o => ({ value: o, label: this._talentNameOf(o) })),
        picked: this.talentPicks[`${i}:0`] || ""
      };
    }
    return {
      i, type: "wild",
      label: this._talentNameOf(c.base), count: c.count, base: c.base,
      slots: Array.from({ length: c.count }, (_, j) => ({
        j, opts: c.opts, picked: this.talentPicks[`${i}:${j}`] || ""
      }))
    };
  }

  /** Выборы «или»/«любые N» из формы шага → готовые строки-имена для _createTalentsFromList. */
  _resolvedTalentChoices() {
    const { choices } = this._archTalentChoices();
    const result = [];
    choices.forEach((c, i) => {
      if (c.type === "or") {
        // Список не тронут — на экране стоит первый вариант, он и выдаётся.
        const v = this.talentPicks[`${i}:0`] || c.options[0];
        if (v) result.push(v);
      } else {
        for (let j = 0; j < c.count; j++) {
          const v = this.talentPicks[`${i}:${j}`];
          if (v) result.push(`${c.base} (${v})`);
        }
      }
    });
    return result;
  }

  /**
   * Собирает ИЛИ/спец-выборы Конструктора в форму шага вместо всплывающих
   * Dialog: каждый вызов кладёт запись в pendingMechChoices и перерисовывает
   * шаг. В отличие от более раннего варианта, дропдаун/чекбоксы строки САМИ
   * промис БОЛЬШЕ НЕ резолвят — они только копят «текущий выбор» в
   * row.pending (см. _setMechPick), а настоящее применение (row.resolve)
   * происходит ЕДИНЫМ пакетом по кнопке «Далее» (_resolveAllPendingMechChoices),
   * не раньше. applyGroupEntries внутри applyArchetype/applyRace идёт строго
   * последовательно (for…of await), поэтому вложенный выбор (если ответ на
   * текущий его раскрывает) появится в форме только после пакетного резолва
   * текущей партии — «Далее» в таком случае показывает новую партию. Когда
   * вопросов не осталось, на следующий шаг Мастер переходит сам (_autoNext).
   */
  _mechCollector() {
    // Окно могли закрыть, пока applyArchetype/applyRace ещё внутри цепочки
    // await — это НЕ отменяет сам промис (JS не умеет отменять чужой await),
    // и следующий выбор Конструктора всё равно попробует прийти в коллектор.
    // Без этой проверки он лёг бы в pendingMechChoices и звал render()
    // закрытого приложения, а его resolve никто и никогда не вызвал бы —
    // Конструктор навсегда завис бы на середине выдачи.
    const push = (row) => this._isClosing
      ? Promise.resolve(row.type === "spec" && row.need > 1 ? [] : null)
      : new Promise(resolve => {
          row.resolve = resolve;
          row.pending = undefined; // ничего не решено — блокирует пакетный резолв
          // Две одинаковые записи (у Экзодита «Ремесло, любые 2» дважды) — разные строки.
          row.key += `#${this._mechRowSeq = (this._mechRowSeq ?? 0) + 1}`;
          this.pendingMechChoices.push(row);
          this.render(false);
        });
    return {
      choose: (item, entries) => push({
        type: "or", key: entries.map(e => e.id).join(","),
        itemName: item.name,
        options: entries.map(e => ({ entry: e, label: describeMechEntry(e) }))
      }),
      chooseSpec: (skillLabel, choices, need) => push({
        type: "spec", key: skillLabel + ":" + choices.map(c => c.key).join(","),
        skillLabel, choices, need, picked: []
      })
    };
  }

  /**
   * Вариант коллектора для Стремлений: там выбор УЖЕ применяется сразу по
   * change дропдауна (activateAspirationListeners общая с листом актора —
   * см. её вызов в _onRender), поэтому строка резолвится СРАЗУ по
   * ответу в форме, без ожидания «Далее» — в отличие от _mechCollector выше.
   * На одно Стремление — одна строка (у него либо нет Механики с выбором вовсе,
   * либо один простой ИЛИ — «Fel+5 или Per+5»). Но игрок может выбрать второе
   * Стремление с ИЛИ-бонусом, не ответив на первую строку, — поэтому вопросы
   * стоят в ОЧЕРЕДИ (`pendingAspirationChoices`), а не в одном поле: прежнее
   * поле затирал второй вопрос, и промис первого висел вечно, Механика первого
   * Стремления молча не применялась (task-30f8). На экране — голова очереди.
   */
  _mechCollectorImmediate() {
    const push = (row) => this._isClosing
      ? Promise.resolve(row.type === "spec" && row.need > 1 ? [] : null)
      : new Promise(resolve => {
          row.resolve = resolve;
          (this.pendingAspirationChoices ??= []).push(row);
          this.render(false);
        });
    return {
      choose: (item, entries) => push({
        type: "or", key: entries.map(e => e.id).join(","),
        itemName: item.name,
        options: entries.map(e => ({ entry: e, label: describeMechEntry(e) }))
      }),
      chooseSpec: (skillLabel, choices, need) => push({
        type: "spec", key: skillLabel + ":" + choices.map(c => c.key).join(","),
        skillLabel, choices, need, picked: []
      })
    };
  }

  /** Вопрос Стремления, который сейчас на экране, — голова очереди (null, если очередь пуста). */
  get pendingAspirationChoice() {
    return this.pendingAspirationChoices?.[0] ?? null;
  }

  /** Отвечает на строку _mechCollectorImmediate — резолвит сразу, «Далее» ждать не нужно. */
  _resolveAspirationChoice(pending) {
    const row = this.pendingAspirationChoices?.shift();
    if (!row) return;
    const skipValue = row.type === "spec" && row.need > 1 ? [] : null;
    const value = (!pending || pending.kind === "skip") ? skipValue : pending.value;
    row.resolve(value);
    this.render(false);
  }

  /**
   * Запоминает ТЕКУЩИЙ выбор строки без применения — { kind:"pick", value }
   * для дропдауна/радио и «Готово» многовыбора, { kind:"skip", value:null }
   * для крестика. `undefined` (строка ещё не тронута) намеренно отличается
   * от `{kind:"skip"}` — оба в итоге дают null Конструктору, но только явный
   * skip разрешает пакетный резолв, тогда как нетронутая строка его
   * блокирует (см. _allMechChoicesPicked) — молчание не должно тихо стать
   * пропуском.
   */
  _setMechPick(key, pending) {
    const row = this.pendingMechChoices.find(r => r.key === key);
    if (!row) return;
    row.pending = pending;
    this.render(false);
  }

  /**
   * Ключи Навыков, уже занятые ТЕКУЩИМ (ещё не применённым) выбором ДРУГИХ
   * ИЛИ-строк — не даёт двум строкам одновременно указывать на один Навык
   * (пример пользователя: «Скрытность +0 или Атлетика +0» в одной строке и
   * «Скрытность +10 или Атлетика +10» в другой — выбор Навыка в одной строке
   * убирает его из вариантов другой).
   */
  _claimedSkillKeys(excludeKey) {
    const set = new Set();
    for (const r of this.pendingMechChoices) {
      if (r.key === excludeKey || r.type !== "or" || r.pending?.kind !== "pick") continue;
      const sk = r.pending.value?.skillKey;
      if (sk) set.add(sk);
    }
    return set;
  }

  /**
   * Все ли видимые строки Конструктора имеют явное решение (выбор или
   * пропуск) И ни одна пара ИЛИ-строк не указывает на один и тот же Навык
   * одновременно? Второе — подстраховка поверх disabled-опций в разметке:
   * та просто мешает выбрать конфликт руками, а это ловит его на случай,
   * если выбор одной строки поменялся ПОСЛЕ того, как в другой уже стоял
   * тот же Навык (порядок кликов игрока не гарантирован).
   */
  _allMechChoicesPicked() {
    if (!this.pendingMechChoices.every(r => r.pending !== undefined)) return false;
    const seen = new Set();
    for (const r of this.pendingMechChoices) {
      if (r.type !== "or" || r.pending?.kind !== "pick") continue;
      const sk = r.pending.value?.skillKey;
      if (!sk) continue;
      if (seen.has(sk)) return false;
      seen.add(sk);
    }
    return true;
  }

  /**
   * Пакетный резолв ВСЕХ видимых строк их текущим выбором — вызывается
   * только из «Далее» (_advanceArchetypeStep/_advanceOriginStep), никогда по
   * change конкретной строки. Снимок делается ДО резолва: резолв может
   * синхронно (в той же микрозадаче) вернуть НОВЫЕ строки от applyGroupEntries
   * (вложенный выбор внутри выбранной ветки) — их эта партия не трогает, они
   * останутся в pendingMechChoices для следующего клика «Далее».
   */
  _resolveAllPendingMechChoices() {
    const batch = this.pendingMechChoices.splice(0, this.pendingMechChoices.length);
    for (const row of batch) {
      const p = row.pending;
      if (!p || p.kind === "skip") { row.resolve(row.type === "spec" && row.need > 1 ? [] : null); continue; }
      row.resolve(p.value);
    }
  }

  /**
   * Фоновое применение Этапа 1/3: строки выбора идут в форму шага, а когда
   * всё выдано — Мастер сам переходит дальше, без пустого клика «Далее».
   * Ошибка — шаг остаётся на месте, кнопка снова живая.
   */
  _runStepApply(stepId, flag, fn) {
    this[flag] = true;
    this.render(false); // сразу показать «Применяется…», не дожидаясь первой строки выбора
    const run = withMechCollector(this._mechCollector(), fn).finally(() => { this[flag] = false; });
    run.then(() => this._autoNext(stepId), e => {
      if (!this._isClosing) this.render(false);
      throw e;
    });
    return run;
  }

  /**
   * Лист, на котором всё улеглось: вложенные выдачи (Черта даёт Черту) идут
   * хуками createItem/deleteItem, которых никто не ждёт. Тишина в четверть
   * секунды и ни одной строки выбора без ответа — считаем, что закончено.
   */
  async _settledSource() {
    let prev, cur = this.actor.toObject();
    do {
      prev = cur;
      await new Promise(r => setTimeout(r, 250));
      cur = this.actor.toObject();
    } while (!this._isClosing && (this.pendingMechChoices.length || JSON.stringify(cur) !== JSON.stringify(prev)));
    return cur;
  }

  /** Выполнить часть Этапа и запомнить, что она изменила на листе, — для _undoFrom. */
  async _tracked(stepId, fn) {
    const before = this.actor.toObject();
    try { return await fn(); }
    finally { this._stepChanges.push({ stepId, ...stepChanges(before, await this._settledSource()) }); }
  }

  /** Снять с листа всё, что эта сессия Мастера выдала на этапе stepId и после него. */
  async _undoFrom(stepId) {
    const index = id => WIZARD_STEPS.findIndex(s => s.id === id);
    const gone = this._stepChanges.filter(c => index(c.stepId) >= index(stepId));
    this._stepChanges = this._stepChanges.filter(c => !gone.includes(c));
    for (const change of gone.reverse()) await undoStep(this.actor, change, () => this._settledSource());
    this._woundsRolled = false;
    this._appliedArchetype = null;
    if (stepId !== "origin") return;
    this._infamyRolled = false;
    this._appliedOrigin = null;
  }

  /** Выбор Этапа 3 одной строкой: сменился — Архетип применяется заново. */
  _archetypeKey() { return JSON.stringify([this.actor.system.archetype, this._resolvedTalentChoices()]); }

  /** «Далее» от имени Мастера. Пауза в кадр — дать закончиться _onNext самого клика (_advancingStep). */
  async _autoNext(stepId) {
    await new Promise(r => setTimeout(r, 0));
    if (this._isClosing || this.step.id !== stepId) return;
    try { await this._onNext(); }
    finally { if (!this._isClosing && this.step.id === stepId) this.render(false); }
  }

  /**
   * «Далее» на Этапе 3 — конечный автомат вместо одного цельного await:
   * первый клик запускает applyArchetype В ФОНЕ (withMechCollector наполняет
   * pendingMechChoices вместо диалогов, «Далее» тут же снова доступен, если
   * появились строки выбора — см. nextDisabled), каждый следующий клик
   * применяет ПАКЕТОМ то, что сейчас стоит в строках (это может раскрыть
   * ВЛОЖЕННЫЙ выбор — новую партию). Когда applyArchetype завершился,
   * _autoNext зовёт этот метод ещё раз: он довершает шаг и возвращает true —
   * сигнал _onNext перейти на следующий Этап.
   */
  async _advanceArchetypeStep() {
    const actor = this.actor;
    const archKey = actor.system.archetype || "";
    if (!archKey) {
      ui.notifications?.warn("Выберите Архетип.");
      return false;
    }

    if (!this._archetypeApplyPromise && this._appliedArchetype === this._archetypeKey()) return true; // вернулись и ничего не меняли

    const archItem = actorArchetypeItem(actor);
    if (!this._archetypeApplyPromise && !this._appliedArchetype && archItem
        && (!archItem.system?.key || archItem.system.key === archKey)) {
      // Архетип уже применён в ПРОШЛЫЙ РАЗ (напр. другой экземпляр Мастера,
      // переоткрытый на уже готовом акторе) — новых строк выбора не будет.
      // Проверка _archetypeApplyPromise обязательна: applyArchetype создаёт
      // сам предмет архетипа СРАЗУ, задолго до Mechanics-выборов, так что
      // actorArchetypeItem(actor) становится true уже после первого клика
      // ЭТОЙ сессии — без этого условия второй клик проскакивал сюда мимо
      // pendingMechChoices и бросал 5 незакрытых строк / завершал шаг раньше
      // времени, оставляя applyArchetype висеть в фоне (найдено живой проверкой).
      return this._completeArchetype(archKey);
    }

    if (this.pendingMechChoices.length) {
      if (!this._allMechChoicesPicked()) return false; // подстраховка — nextDisabled должен был отловить раньше
      this._resolveAllPendingMechChoices();
      this.render(false);
      return false; // applyArchetype продолжает работу в фоне: новая партия строк либо _autoNext
    }

    if (!this._archetypeApplyPromise) {
      this._archetypeApplyPromise = this._runStepApply("archetype", "_confirmingArchetype", async () => {
        if (this._appliedArchetype) await this._undoFrom("archetype");
        await this._tracked("archetype", () => applyArchetype(actor, archKey));
      });
      return false; // дать коллектору шанс наполнить первую партию строк
    }

    if (this._confirmingArchetype) return false; // всё ещё идёт молча (напр. бюджетная покупка в Обозревателе)

    return this._completeArchetype(archKey);
  }

  async _completeArchetype(archKey) {
    await this._tracked("archetype", () => this._finishArchetypeStep(archKey));
    this._appliedArchetype = this._archetypeKey();
    return true;
  }

  /**
   * Хвост прежнего _confirmArchetype: Черта архетипа, импланты, флаги
   * псайкера/техножреца, Таланты-развилки (уже выбраны прямо в форме шага
   * через talentPicks — здесь только собираем и создаём предметы, без
   * диалога), Навыки культуры легиона, бросок стартовых Ран по формуле
   * архетипа (один раз, снимок _wasEmpty.wounds с Этапа 1).
   */
  async _finishArchetypeStep(archKey) {
    const actor = this.actor;
    const sys = actor.system;
    const { race, arch } = resolveCreation({
      raceKey: sys.race, subraceKey: sys.subrace, archKey,
      ynnariPast: sys.ynnariPast, harlequinPast: sys.harlequinPast
    });
    const createTraits = (list, source) => actor.sheet?._createTraitsFromList?.(list, source);

    if (arch?.trait) await createTraits([arch.trait], `Архетип: ${arch.name}`);
    if (arch?.grantsImplants) {
      await grantMechanicusImplants(actor);
      await grantMechanicumImplantsTrait(actor);
    } else if (arch?.grantsWarPlate) await grantSkitariiWarPlate(actor);

    const flagUpdates = {};
    if (arch?.isPsyker)     flagUpdates["system.isPsyker"]     = true;
    if (arch?.isTechpriest) flagUpdates["system.isTechpriest"] = true;
    if (arch?.psykerClass)  flagUpdates["system.psyker.class"] = arch.psykerClass;
    if (Object.keys(flagUpdates).length) await actor.update(flagUpdates);

    const cultFx = sys.geneSeed?.legion
      ? resolveCultureFx(sys.geneSeed.cultureLegion || sys.geneSeed.legion,
                          sys.geneSeed.cultureChapter || sys.geneSeed.chapter)
      : null;
    // Таланты-развилки уже выбраны прямо в форме шага (talentPicks) — здесь
    // только собираем результат и создаём предметы, без отдельного диалога.
    const { fixed } = this._archTalentChoices();
    const chosen = this._resolvedTalentChoices();
    const srcLabel = `${race?.label || sys.race}${arch ? ` / ${arch.name}` : ""}`;
    if (fixed.length || chosen.length) await actor.sheet?._createTalentsFromList?.([...fixed, ...chosen], srcLabel);
    // Навыки культуры легиона: сам выбор (какой легион/орден/культура) уже
    // сделан на Этапе 1 (селекты вкладки «Записи», те же поля) — здесь только
    // выдача по уже выбранной культуре. Диалог-развилка внутри grantCreationSkills
    // на практике не всплывает: ни в одном grantSkills легиона/ордена нет
    // строки с «или»/«/» (проверено по всем LEGIONS) — оставлен как
    // защитный путь на случай, если ГМ когда-нибудь заведёт такую запись.
    if (cultFx) await grantCreationSkills(actor, { race: { skills: (cultFx.grantSkills || []).join(", ") } });

    // Защита от повтора («Назад» и снова «Далее») — флаг сессии Мастера, как
    // у Бесчестия, а не «max всё ещё 0»: запись kind:"wounds" Расы/Черты
    // (+3 Сплайса, +15 Огрина) пишет max ещё на Этапе 1, и бросок Архетипа
    // молча пропускался (wdbc-6rjtc.7). Бросок прибавляется к ней, не затирая.
    if (this._wasEmpty?.wounds && !this._woundsRolled) {
      const w = await rollFormula(actor, arch?.wounds, "Стартовые Раны");
      this._woundsRolled = true;
      const max = (Number(actor.system.wounds?.max) || 0) + w;
      if (w) await actor.update({ "system.wounds.max": max, "system.wounds.value": max });
    }
    this._archetypeApplyPromise = null; // гигиена — actorArchetypeItem уже делает его неактуальным
  }

  // ── Этап 4: Стремления и Уровень стартовой игры ──────────────────────────

  _aspirationsStepContext() {
    const actor = this.actor;
    const sys = actor.system;
    const aspirRaw = Array.isArray(sys.aspirations?.slots) ? sys.aspirations.slots : [];
    const aspirationSlots = ASPIRATION_TABLES.map((t, idx) => {
      const a = aspirRaw[idx];
      const options = aspirationOptions(t.key).map(e => ({ id: e.key, name: e.name, tip: tipAttrs({ mods: e.mods, text: e.description }) }));
      if (a && a.custom) return { idx, label: t.label, options, custom: true, id: "", name: a.name || "", mods: a.mods || "" };
      const e = aspirationByKey(a?.id || a);
      return { idx, label: t.label, options, custom: false, id: a?.id || a || "", noMods: !!a?.noMods, pickState: a?.noMods ? "none" : aspirationPickState(actor, idx, e), name: e?.name || "", mods: e?.mods || "" };
    });

    const pac = this.pendingAspirationChoice;
    const pendingAspirationChoice = !pac ? null : pac.type === "or"
      ? { type: "or", itemName: pac.itemName,
          options: pac.options.map((o, idx) => ({ idx, label: o.label })) }
      : { type: "spec", skillLabel: pac.skillLabel, need: pac.need, many: pac.need > 1,
          choices: pac.choices.map((c, idx) => ({ idx, label: c.display })) };

    return {
      aspirationSlots,
      pendingAspirationChoice,
      startLevels: START_LEVELS.map(l => ({ ...l, selected: l.key === this.startLevelKey })),
      startCap: START_CAP,
      startExtraXp: this.startExtraXp, startExtraInf: this.startExtraInf, startExtraCor: this.startExtraCor,
      startIsAstartes: sys.race === "astartes",
      startSubrace: this._startSubraceInfo(),
      // Ловит на Лету (X): +X% к стартовому опыту — подсказка, откуда лишний опыт.
      startNewcomer: this._newcomerBar(),
      startFastLearner: (() => {
        const pct = Number(sys.fastLearnerBonus) || 0;
        const res = pct ? this._startLevelResult() : null;
        return res?.fastLearnerXp ? { pct, xp: res.fastLearnerXp } : null;
      })(),
      // Уже применяли Уровень старта на этом персонаже раньше — предупреждаем,
      // а не молча копим бонусы Влияния/Порчи ещё раз поверх. Флаг, а не
      // «опыт не пуст»: возврат опыта за совпавший Навык (Этап 3) законно
      // делает total ненулевым ДО Этапа 4.
      startAlreadyApplied: !!actor.getFlag(START_LEVEL_FLAG_SCOPE, START_LEVEL_FLAG_KEY)
    };
  }

  /**
   * Закрепляет Этап 4: опыт по колонке своей расы, бонусы к Влиянию/Порче —
   * поверх уже брошенных (капается по START_CAP), как в старом Мастере. Не
   * трогает, если Этап 4 на этом персонаже уже подтверждали — повторный
   * запуск не должен молча копить бонусы ещё раз.
   */
  async _confirmAspirations() {
    const actor = this.actor;
    const sys = actor.system;
    if (actor.getFlag(START_LEVEL_FLAG_SCOPE, START_LEVEL_FLAG_KEY)) return true;

    const start = this._startLevelResult();
    if (!start) return true;
    // Субраса оплачивается стартовым опытом «если его хватает» — не хватает:
    // остаёмся на Этапе 4, пусть выберут уровень повыше или снимут субрасу.
    if (start.xpShort) {
      ui.notifications?.warn(`Не хватает стартового опыта на субрасу (${start.subraceCost} XP): выберите уровень выше, добавьте опыт или снимите субрасу на Этапе 1.`);
      return false;
    }
    const cap = v => Math.max(0, Math.min(START_CAP, Math.round(v)));
    // «+», не «=»: на счету уже может лежать законный возврат опыта за
    // совпавший Навык (Этап 3, rules/duplicate-grants.mjs) — стартовый опыт
    // должен добавиться поверх, а не стереть его. start.xp — уже за вычетом
    // субрасы; сама трата — строкой журнала, чтобы было видно, куда ушла.
    const upd = {
      "system.experience.total":   (Number(sys.experience?.total) || 0) + start.xp,
      "system.experience.current": (Number(sys.experience?.current) || 0) + start.xp,
      "system.characteristics.inf.base": cap((Number(sys.characteristics?.inf?.base) || 0) + start.infamy),
      "system.corruption.value":   cap((Number(sys.corruption?.value) || 0) + start.corruption),
      [`flags.${START_LEVEL_FLAG_SCOPE}.${START_LEVEL_FLAG_KEY}`]: true
    };
    if (start.subraceCost) {
      const log = Array.isArray(sys.experience?.log) ? foundry.utils.deepClone(sys.experience.log) : [];
      log.push({ at: Date.now(), amount: -start.subraceCost, kind: "spend",
                 reason: `Субраса «${this._subraceLabel() || sys.subrace}» (из стартового опыта)` });
      upd["system.experience.log"] = log;
    }
    await actor.update(upd);
    return true;
  }

  /**
   * Планка новичка (стр. 23): наименее опытный из персонажей игроков, кроме
   * самого новичка. null — сравнивать не с кем (первый персонаж партии).
   */
  _newcomerBar() {
    const mine = this.actor.id;
    const entries = (game.actors?.contents ?? [])
      .filter(a => a.type === "character" && a.id !== mine && a.system?.experience
        && Object.entries(a.ownership ?? {}).some(([id, lvl]) => lvl === 3
          && game.users.get(id) && !game.users.get(id).isGM))
      .map(a => ({ id: a.id, name: a.name, total: a.system.experience.total }));
    return leastExperienced(entries, mine);
  }

  /**
   * «Взять как стартовый»: уровень таблицы по опыту планки, остаток — в «сверх
   * того». С Ловит на Лету база подбирается так, чтобы на счёт лёг ровно опыт
   * планки, а не на процент больше.
   */
  _takeNewcomerXp() {
    const bar = this._newcomerBar();
    if (!bar) return;
    const sys = this.actor.system;
    const astartes = sys.race === "astartes";
    const row = levelForXp(bar.xp, astartes);
    const base = baseXpForTarget(bar.xp, Number(sys.fastLearnerBonus) || 0);
    this.startLevelKey = row.key;
    this.startExtraXp = base - (astartes ? row.astartes : row.mortal);
    this.startExtraInf = 0;
    this.startExtraCor = 0;
    this.render(false);
  }

  /** Подпись субрасы с уровнем, если она покупается уровнями: «Затупленный (2)». */
  _subraceLabel() {
    const def = this._subraceDef();
    if (!def) return "";
    return def.tierCosts?.length ? `${def.label} (${Math.max(1, Number(this.actor.system.subraceTier) || 1)})` : def.label;
  }

  /** Запись субрасы персонажа из библиотеки (с ценой) или null. */
  _subraceDef() {
    const key = this.actor.system.subrace;
    return key ? subraceEntries()[key] || null : null;
  }

  /** Строка «Субраса: −цена → на счёт» для Этапа 4; null без платной субрасы. */
  _startSubraceInfo() {
    const start = this._startLevelResult();
    if (!start?.subraceCost) return null;
    return { label: this._subraceLabel(), cost: start.subraceCost,
             net: start.xp, short: start.xpShort };
  }

  /** Итог Этапа 4 с текущим выбором уровня, добавками и ценой субрасы. */
  _startLevelResult() {
    const sys = this.actor.system;
    return startLevelValues({
      level: this.startLevelKey, astartes: sys.race === "astartes",
      extraXp: this.startExtraXp, extraInf: this.startExtraInf, extraCor: this.startExtraCor,
      subraceCost: subraceCostAt(this._subraceDef(), sys.subraceTier),
      // Ловит на Лету (X): +X% к стартовому опыту (Человек 25, Ратлинг 15, …).
      fastLearnerPct: Number(sys.fastLearnerBonus) || 0
    });
  }

  // ── Этап 2: Характеристики (Генерация / Сборка, Смещения, «Рядовой») ────

  _ensureCharState() {
    if (this.charSets) return;
    this.rankAndFile = !!this.actor.system.rankAndFile;
    this.charMethod = allowedMethods(worldCreationMethod())[0];
    this._rollCharSets();
    this.pbAlloc = defaultPointBuy();
    this._resetShifts();
    this.pickedApts = new Set(this.actor.system.aptitudes || []);
    // Режим цены Продвижения (constants/patronage.mjs) — на момент создания
    // персонажа известно только мировое умолчание: personal-оверрайд (Настройки
    // листа) можно поставить только ПОСЛЕ того, как актор уже существует.
    this._pricingMode = effectivePricingMode(this.actor);
    this.pickedPatronGod = this.actor.system.patronGod || "";
    this.pickedPatronStereotype = this.actor.system.patronStereotype || "";
  }

  /** База характеристик расы+Прошлого+субрасы — БЕЗ архетипа: тот выбирается только на Этапе 3. */
  _charSum() {
    const sys = this.actor.system;
    const race = raceDef(sys.race);
    const pastKey = pastRaceKey(sys);
    const past = pastKey ? raceDef(pastKey) : null;
    const sub  = subracesOf(sys.race).find(s => s.key === sys.subrace) || null;
    return creationCharSum({ race, past, arch: null, sub });
  }

  _raceDef() { return raceDef(this.actor.system.race); }

  /** Бонусные Броски с учётом «Рядового» (у Рядовых теряются). */
  _bonusRolls() { return effectiveBonusRolls({ bonusRolls: creationBonusRolls(this.actor.system.race) }, this.rankAndFile); }

  /**
   * Два комплекта Генерации (книга, стр. 3: «делает 2 таких комплекта…
   * отбрасывает один»). Кубики бросаются ОДИН раз и уходят в чат — стол видит,
   * что выпало; перебросить комплект может только ГМ. Смена числа Бонусных
   * Бросков («Рядовой», раса) не перебрасывает, а пересчитывает комплект из
   * тех же кубиков (недостающие докидываются и тоже идут в чат).
   */
  _rollCharSets() {
    const saved = this.actor.getFlag?.("warhammer-dbc", CHAR_DICE_FLAG);
    this.charDice = Array.isArray(saved) && saved.length === 2 ? saved.map(d => [...d]) : [[], []];
    this._syncCharSets({ reset: true });
  }

  _saveCharDice() { this.actor.setFlag?.("warhammer-dbc", CHAR_DICE_FLAG, this.charDice); }

  /** Довести кубики комплектов до 9+Бонусных Бросков и пересчитать комплекты. */
  _syncCharSets({ reset = false } = {}) {
    const bonus = this._bonusRolls();
    const need = 9 + bonus;
    this.charDice ??= [[], []];
    const added = this.charDice.map(d => d.length < need ? rollCharDice(need - d.length) : []);
    added.forEach((a, i) => this.charDice[i].push(...a));
    this.charSets = this.charDice.map(d => charSetFromDice(d, bonus));
    if (reset) { this.activeSetIdx = 0; this.charAssign = {}; this.armedVi = null; }
    if (added.some(a => a.length)) {
      this._saveCharDice();
      this._postCharDice(added, { first: !this.charDice.some((d, i) => d.length > added[i].length) });
    }
  }

  /** Карточка в чат: что выпало на комплектах Генерации. */
  _postCharDice(added, { first = false, rerolled = null } = {}) {
    const rows = added.map((a, i) => a.length
      ? `<div class="roll-threshold">Набор ${i + 1}: ${a.join(", ")} → 9 старших: <b>${this.charSets[i].vals.join(", ")}</b> (Σ ${this.charSets[i].sum})</div>`
      : "").filter(Boolean);
    if (!rows.length || typeof ChatMessage === "undefined") return;
    const title = rerolled != null ? `МИ перебросил набор ${rerolled + 1}`
      : first ? "Генерация Характеристик: 2d10 × (9 + Бонусные Броски)" : "Генерация: докинуты Бонусные Броски";
    ChatMessage.create({
      content: testCardHtml({ title: `${esc(title)} — ${esc(this.actor.name)}`, sections: rows }),
      speaker: { alias: this.actor.name }
    });
  }

  _shiftLimit() { return effectiveShifts(this._raceDef(), this.rankAndFile); }
  _resetShifts() { this.shifts = Array.from({ length: this._shiftLimit() }, () => ({ up: "", down: "" })); }
  _pointPool() { return pointBuyPool(this._raceDef(), this.rankAndFile); }

  /** Бонусные значения по действующему методу: раскиданный бросок или очки Сборки. */
  _charValues() {
    if (this.charMethod === "pointbuy") {
      return Object.fromEntries(CREATION_ROLL_CHARS.map(k => [k, Number(this.pbAlloc?.[k]) || 0]));
    }
    const vals = this.charSets[this.activeSetIdx]?.vals || [];
    const out = {};
    for (const k of CREATION_ROLL_CHARS) {
      const vi = this.charAssign[k];
      out[k] = (vi != null) ? (vals[vi] ?? 0) : 0;
    }
    return out;
  }

  /** Стартовые значения 9 Характеристик: база + бонус, затем Смещения. */
  _startValues() {
    const sum = this._charSum();
    const bonus = this._charValues();
    const raw = Object.fromEntries(CREATION_ROLL_CHARS.map(k => [k, (sum[k] || 0) + (bonus[k] || 0)]));
    return applyShifts(raw, this.shifts, this._shiftLimit());
  }

  /** Сборка без перерасхода и не ниже +2; у Генерации проверять нечего. */
  _charMethodReady() {
    this._ensureCharState();
    if (this.charMethod !== "pointbuy") return true;
    return checkPointBuy(this.pbAlloc, this._pointPool()).ok;
  }

  _aptitudesReady() {
    return APT_CHAR_KEYS.filter(k => this.pickedApts.has(k)).length === APT_PICK.char
        && APT_OTHER_KEYS.filter(k => this.pickedApts.has(k)).length === APT_PICK.other;
  }
  _patronReady() {
    // "undivided" (Неделимый) не имеет записей в CHAR_STEREOTYPES — стереотип
    // для него в принципе не выбрать, поэтому готовность не должна его требовать.
    if (this.pickedPatronGod === "undivided") return true;
    return !!this.pickedPatronGod && !!this.pickedPatronStereotype;
  }
  /**
   * Готовность Этапа 2 к «Далее» — по действующему режиму цены Продвижения
   * (constants/patronage.mjs): Склонности, Покровитель+стереотип, или оба
   * разом (Смешанная). Мировая настройка на момент создания, см. _ensureCharState.
   */
  _aptReady() {
    this._ensureCharState();
    if (this._pricingMode === "patronage") return this._patronReady();
    if (this._pricingMode === "mixed") return this._aptitudesReady() && this._patronReady();
    return this._aptitudesReady();
  }

  _charStepContext() {
    this._ensureCharState();
    // Раса или «Рядовой» могли смениться после броска — число Бонусных Бросков
    // другое: комплекты пересчитываются из тех же кубиков (недостающие докидываются).
    this._syncCharSets();
    const sum  = this._charSum();
    const vals = this.charSets[this.activeSetIdx]?.vals || [];
    const used = new Set(Object.values(this.charAssign).filter(v => v != null));

    return {
      charSets: this.charSets.map((s, i) => ({ index: i, num: i + 1, active: i === this.activeSetIdx, sum: s.sum, vals: s.vals })),
      charChips: vals.map((v, vi) => ({ vi, val: v, armed: vi === this.armedVi }))
        .filter(c => !used.has(c.vi)),
      charSlots: CREATION_ROLL_CHARS.map(k => {
        const base = sum[k] || 0;
        const vi = this.charAssign[k];
        const has = vi != null;
        const val = has ? (vals[vi] ?? 0) : 0;
        return { key: k, abbr: CHARACTERISTICS[k].abbr, label: CHARACTERISTICS[k].label, base, val, has, total: base + val, vi };
      }),
      ...this._charMethodContext(sum),
      aptLine: aptitudeLine(this.pickedApts),
      aptReady: this._aptReady(),
      // Режим цены Продвижения (constants/patronage.mjs) — какие блоки Этапа 2
      // показывать: Склонности, Покровитель+стереотип, или оба (Смешанная).
      usesAptitudes: this._pricingMode !== "patronage",
      usesPatron: this._pricingMode === "patronage" || this._pricingMode === "mixed",
      patronReady: this._patronReady(),
      patronLine: patronLine({ god: this.pickedPatronGod, stereotype: this.pickedPatronStereotype })
    };
  }

  /** Переключатель метода, «Рядовой», строки Сборки и Смещений для шаблона. */
  _charMethodContext(sum) {
    const methods = allowedMethods(worldCreationMethod());
    // Мир мог сменить настройку, а игрок — расу на Этапе 1 после первого захода.
    if (!methods.includes(this.charMethod)) this.charMethod = methods[0];
    if (this.shifts.length !== this._shiftLimit()) this._resetShifts();
    const isPB = this.charMethod === "pointbuy";
    const pool = this._pointPool();
    const pb = checkPointBuy(this.pbAlloc, pool);
    const start = this._startValues();
    const bonus = this._charValues();
    const charOpts = sel => CREATION_ROLL_CHARS.map(k => ({ key: k, abbr: CHARACTERISTICS[k].abbr, selected: k === sel }));
    const race = this._raceDef();
    return {
      charMethodChoice: methods.length > 1,
      charMethods: methods.map(m => ({ key: m, label: m === "pointbuy" ? "Сборка" : "Генерация", active: m === this.charMethod })),
      isGeneration: !isPB, isPointBuy: isPB,
      rankAndFile: this.rankAndFile,
      bonusRolls: this._bonusRolls(),
      canRerollSets: !!game.user?.isGM,
      raceBonusRolls: Number(race?.bonusRolls) || 0,
      pbPool: pool, pbSpent: pb.spent, pbLeft: pb.left, pbOver: pb.left < 0,
      pbMin: POINTBUY_MIN, pbMax: POINTBUY_MAX,
      pbRows: CREATION_ROLL_CHARS.map(k => {
        const v = Number(this.pbAlloc?.[k]) || 0;
        return {
          key: k, abbr: CHARACTERISTICS[k].abbr, label: CHARACTERISTICS[k].label,
          base: sum[k] || 0, val: v, cost: pointBuyCost(v), total: (sum[k] || 0) + v,
          canUp: canStepPointBuy(this.pbAlloc, pool, k, 1),
          canDown: canStepPointBuy(this.pbAlloc, pool, k, -1),
          nextCost: v < POINTBUY_MAX ? pointBuyCost(v + 1) - pointBuyCost(v) : 0
        };
      }),
      shiftStep: SHIFT_STEP,
      shiftLimit: this._shiftLimit(),
      raceShifts: Number(race?.charShift) || 0,
      shiftRows: this.shifts.map((s, i) => ({ index: i, up: charOpts(s.up), down: charOpts(s.down) })),
      shiftsUsed: completeShifts(this.shifts).length,
      startRows: CREATION_ROLL_CHARS.map(k => {
        const raw = (sum[k] || 0) + (bonus[k] || 0);
        return { key: k, abbr: CHARACTERISTICS[k].abbr, total: start[k], shift: start[k] - raw };
      })
    };
  }

  _assignChar(k, vi) {
    if (vi == null || Number.isNaN(vi)) return;
    for (const c of CREATION_ROLL_CHARS) if (c !== k && this.charAssign[c] === vi) delete this.charAssign[c];
    this.charAssign[k] = vi;
    this.armedVi = null;
  }

  /** Окно «Склонности» — то же, что на листе, но ровно 4 + 4. */
  async _pickAptitudes() {
    const picked = await openAptitudePicker(this.actor, { picked: [...this.pickedApts], strict: true });
    if (!picked) return;
    this.pickedApts = new Set(picked.list);
    this.render(false);
  }

  /** Окно «Покровитель» — то же, что на листе. Склонности ещё не на акторе, а Смешанная цена их читает. */
  async _pickPatron() {
    const picked = await openPatronPicker(this.actor, { strict: true, aptitudes: [...this.pickedApts],
      picked: { god: this.pickedPatronGod, stereotype: this.pickedPatronStereotype } });
    if (!picked) return;
    this.pickedPatronGod = picked.god;
    this.pickedPatronStereotype = picked.stereotype;
    this.render(false);
  }

  /**
   * Закрепляет Этап 2: итоговая база = сумма расы/Прошлого/субрасы (без
   * архетипа — он ещё не выбран) + раскиданный бросок, но только в поля,
   * пустые ДО Мастера (снимок _wasEmpty из _advanceOriginStep). Бесчестие кидает
   * формулу «19+1d5» (или расовую) тем же правилом, что и старый Мастер.
   */
  async _confirmCharacteristics() {
    const actor = this.actor;
    if (!this._aptReady() || !this._charMethodReady()) return false;
    // Покровитель+стереотип (constants/patronage.mjs) — пишутся вместе со
    // Склонностями независимо от режима: даже в режиме "aptitude" ГМ мог
    // разрешить этому персонажу personal-оверрайд ПОЗЖЕ (Настройки листа), и
    // выбор здесь не будет потерян. Пусты, если Этап их не показывал.
    const patronUpdates = {
      "system.patronGod": this.pickedPatronGod || "",
      "system.patronStereotype": this.pickedPatronStereotype || ""
    };
    patronUpdates["system.rankAndFile"] = !!this.rankAndFile;
    if (this._wasEmpty) {
      const sum = this._charSum();
      const start = this._startValues();
      const updates = { "system.aptitudes": [...this.pickedApts], ...patronUpdates };
      for (const k of CREATION_ROLL_CHARS) {
        if (this._wasEmpty[k]) updates[`system.characteristics.${k}.base`] = start[k] || 0;
      }
      await actor.update(updates);

      // НЕ живая проверка поверх снимка (как у Ран) — applyRace (Этап 1)
      // пишет расовую базу Влияния в то же поле раньше, чем мы сюда доходим
      // (Астартес: 19), и "всё ещё 0" было бы ложно даже на первом,
      // единственно верном проходе. Защита от повтора — свой отдельный флаг
      // сессии Мастера, не значение поля.
      if (this._wasEmpty.inf && !this._infamyRolled) {
        const sys = actor.system;
        const { sub } = resolveCreation({
          raceKey: sys.race, subraceKey: sys.subrace, archKey: sys.archetype,
          ynnariPast: sys.ynnariPast, harlequinPast: sys.harlequinPast
        });
        // Генерация — +1d5 броском, Сборка — ровно +2 (стр. 4).
        const generated = this.charMethod !== "pointbuy";
        const formula = startingInfamyFormula(sum.inf, generated);
        const infv = generated
          ? await rollFormulaForChar(actor, formula, "inf", sub, "Стартовое Бесчестие")
          : formula;
        this._infamyRolled = true;
        if (infv) await actor.update({ "system.characteristics.inf.base": infv });
      }
    } else {
      await actor.update({ "system.aptitudes": [...this.pickedApts], ...patronUpdates });
    }
    // Флажок «Рядовой» уже записан — снять/вернуть выданные расой Черты,
    // которых у Рядовых по книге нет (when.predicates.rankAndFile).
    await syncRankAndFileGrants(actor);
    return true;
  }

  // ── Этап 5: Снаряжение (текстовые arch.gear/race.gear и т.п.) ───────────
  //
  // Что книга велит выдать по строке, решает чистый модуль rules/creation-gear.mjs
  // (таблица по всем строкам книги — test/rules/creation-gear.test.mjs). Здесь —
  // только КАК: именной предмет создаётся сам (с Качеством, количеством, «L.»
  // Легионом и надстройкой «(+Mono)»), категория открывает Обозреватель, уже
  // суженный по книге (пак, папка-Тип, потолок Редкости, число), а Качество
  // выбранного проставляется само — по ступеням «R1 (Best.Q) или R2 (Good.Q)»
  // или по «из них N Good.Q» в порядке выбора.
  //
  // Методы _splitGear*/_match* ниже — тонкие обёртки над модулем: на них
  // держатся старые тесты (wizard-gear-rules.test.mjs) и внешние вызовы.

  _splitGearChoice(str) { return gearChoiceOptions(str); }

  _splitGearTopLevel(str) { return splitGearTopLevel(str); }

  /**
   * По ключевым словам в строке текста снаряжения (английская военная
   * номенклатура архетипов/рас, изредка русский) угадывает ОДИН пак
   * Обозревателя — запасной путь для именной строки, чьё имя в компендиумах не
   * нашлось: игрок выбирает сам, но не из всех вкладок.
   * Не угадал — null, Обозреватель откроется без сужения.
   *
   * Границы слова у кириллицы пишутся lookaround'ами по буквам обоих
   * алфавитов, а не `\b`: `\b` в JS считает словом только ASCII, поэтому
   * `/\bмеч\b/` не совпадает НИ С ЧЕМ (wizard-gear-guess.test.mjs).
   */
  _guessGearPack(text) {
    const t = String(text).toLowerCase();
    if (/\b(bolter|pistol|rifle|shotgun|sword|axe|blade|knife|mace|spear|chain\w*|flamer|cannon|gun|launcher|carbine|autogun|lasgun|las\s*pistol|whip|club|hammer|dagger|talon)\b|оруж|пистолет|винтовк|дробовик|(?<![A-Za-zА-Яа-яЁё])меч(?![A-Za-zА-Яа-яЁё])|(?<![A-Za-zА-Яа-яЁё])нож(?![A-Za-zА-Яа-яЁё])|топор|клинок|булав/.test(t)) return "weapons";
    if (/\b(armour|armor|carapace|flak|xenomesh|wychsuit|helmet|helm)\b|брон|доспех|шлем|(?<![A-Za-zА-Яа-яЁё])латы(?![A-Za-zА-Яа-яЁё])|панцир/.test(t)) return "armor";
    if (/\b(ammo|rounds?|clip|magazine)\b|патрон|обойм|магазин|боеприпас/.test(t)) return "ammunition";
    if (/\bshield\b|(?<![A-Za-zА-Яа-яЁё])щит(?![A-Za-zА-Яа-яЁё])/.test(t)) return "shields";
    if (/\b(toolkit|tool\s*kit)\b|инструмент|набор\s+инструментов/.test(t)) return "tools";
    return null;
  }

  /**
   * «Power Armour Mk X-Y» → список ИМЁН предметов компендиума (не выдуманных,
   * см. POWER_ARMOUR_MARKS) для марок от X до Y включительно — как обычная
   * группа выбора («A или B»), только развёрнутая из диапазона, а не из
   * текста с «или». Не диапазон/непонятная марка — null.
   */
  _expandPowerArmourMkRange(text) {
    const m = /\bMk\s+([IVXLCDM]+)\s*[-–—]\s*([IVXLCDM]+)\b/i.exec(String(text));
    if (!m) return null;
    const i0 = POWER_ARMOUR_MARKS.findIndex(x => x.n === m[1].toUpperCase());
    const i1 = POWER_ARMOUR_MARKS.findIndex(x => x.n === m[2].toUpperCase());
    if (i0 < 0 || i1 < 0 || i1 < i0) return null;
    return POWER_ARMOUR_MARKS.slice(i0, i1 + 1).map(x => x.name);
  }

  /** «N Стандартные системы» → сколько штук выбрать из папки STANDARD_SYSTEMS_FOLDER; иначе null. */
  _matchStandardSystemsCount(text) { return matchStandardSystemsCount(text); }

  /** «L. <Тип оружия> (до R<N>, <Кач>.Q)» → { folderId, maxAvailability, quality } или null. */
  _matchLegionCategoryGear(text) {
    const s = parseGearItem(text);
    if (s.kind !== "pick" || !s.legion || !s.packs.includes("weapons") || s.folders?.length !== 1) return null;
    return { folderId: s.folders[0], maxAvailability: s.maxAvailability, quality: s.quality };
  }

  /** «N элементов [Снаряжения/Инструментов] до R<N>» → { count, maxAvailability, packs } или null. */
  _matchGearBudget(text) {
    const s = parseGearItem(text);
    if (s.kind !== "pick" || !s.packs.every(p => p === "gear" || p === "tools") || s.folders?.length) return null;
    return { count: s.count, maxAvailability: s.maxAvailability, packs: s.packs, qualitySlots: s.qualitySlots };
  }

  /** Ведущее число строки («3 Splinter Pistol», «2×L. Chain Weapon») — количество. */
  _matchLeadingCount(text) { return parseGearItem(text).count ?? 1; }

  /** «+2 очка стартового снаряжения» (Скват) → 2 — надбавка к пулу Очков Снаряжения. */
  _matchEquipPointsBonus(text) { return matchEquipPointsBonus(text); }

  /** «…снаряжение бесплатно модифицируется под Огрина» → { prop, size } — правило, не предмет. */
  _matchGearSizeRule(text) { return matchGearSizeRule(text); }

  /**
   * Строки снаряжения, уже разрешённые в конкретный текст: фиксированные —
   * как есть, группы выбора — выбранная игроком (или первая) этикетка.
   * Общая точка для _confirmGear (выдача) и _equipShopContext (надбавка
   * «+N очков снаряжения» из текста Расы — её надо знать ДО «Готово»).
   */
  _resolvedGearRows() {
    const { layout, choiceDefs } = this._gearLayout();
    return layout.map(x => x.fixed != null ? x.fixed : (this.gearPicks[x.ci] ?? choiceDefs[x.ci][0]));
  }

  /** Сумма надбавок «+N очков стартового снаряжения» из текста Расы/Архетипа. */
  _gearRuleEquipBonus() {
    let sum = 0;
    for (const r of this._resolvedGearRows()) {
      for (const s of parseGearEntry(r)) if (s.kind === "rule" && s.rule === "equipPoints") sum += s.value;
    }
    return sum;
  }

  /**
   * Записи kind:"equipment" Конструктора на Расе/Субрасе/Архетипе актора —
   * по группам, как они лежат во flags.mechanics. Нужны, чтобы строку текста,
   * которую уже выдала Механика (Этапы 1–3), не выдать второй раз.
   */
  _constructorEquipGroups() {
    const groups = [];
    for (const it of this.actor?.items ?? []) {
      if (!["race", "subrace", "archetype"].includes(it?.type)) continue;
      const mech = it.flags?.["warhammer-dbc"]?.mechanics;
      if (Array.isArray(mech)) groups.push(...mech.filter(g => Array.isArray(g?.entries)));
    }
    return groups;
  }

  /**
   * Индекс имён компендиумов снаряжения: ключ (normName, по каждой половине
   * двуязычного имени, и слитный вариант) → кандидаты {pack, id, name, folder}.
   * Кэшируется на окно Мастера: нужен и раскладке (папка именного предмета
   * для сверки с Конструктором), и выдаче.
   */
  async _loadGearIndex() {
    if (this._gearIndex) return this._gearIndex;
    const { index, folderNames } = await buildGearIndex();
    this._gearIndex = index;
    this._gearFolderNames = folderNames;
    return index;
  }

  /** Индекс в фоне для раскладки (render синхронный) — перерисовать, когда готов. */
  _ensureGearIndex() {
    if (this._gearIndex || this._gearIndexLoading) return;
    this._gearIndexLoading = true;
    this._loadGearIndex().catch(() => null).finally(() => {
      this._gearIndexLoading = false;
      if (this.step?.id === "gear") this.render(false);
    });
  }

  /** Именная заявка → кандидат индекса (с учётом «L.» и гранат) или null. */
  _findGearNamed(spec, index = this._gearIndex) {
    return findGearNamed(spec, index);
  }

  /** Раскладка текста снаряжения на layout (фикс/выбор) + сами группы выбора. Без резолва в предметы. */
  _gearLayout() {
    const sys = this.actor.system;
    const { race, arch, sub, past } = resolveCreation({
      raceKey: sys.race, subraceKey: sys.subrace, archKey: sys.archetype,
      ynnariPast: sys.ynnariPast, harlequinPast: sys.harlequinPast
    });
    const raw = [arch?.gear, race?.gear, past?.gear, sub?.gear].filter(Boolean).join(", ");
    const entries = raw.trim() ? splitGearTopLevel(raw) : [];
    // Оккультист с Schol.Lore(Occult) начинает с вязями (core стр. 433, 9-core).
    entries.push(...startingRunicWeaveLines(findGroupEntry(this.actor, "scholasticLore", "occult")?.rank));
    const layout = [], choiceDefs = [], rowOptions = [];
    for (const e of entries) {
      const mkRange = this._expandPowerArmourMkRange(e);
      // Выбор между предметами — только настоящий: «R1(Best.Q) или R2(Good.Q)»
      // (ступени) и «Снаряжения/Инструментов», «Гранат или Бомб» (объединение
      // категорий под одним счётом) остаются ОДНОЙ строкой (gearChoiceOptions).
      const opts = mkRange ?? gearChoiceOptions(e);
      rowOptions.push(opts);
      if (opts.length > 1) { layout.push({ ci: choiceDefs.length }); choiceDefs.push(opts); }
      else layout.push({ fixed: e });
    }
    // Что из этого уже выдала Механика Расы/Архетипа (Чемпион: «L. Power
    // Weapon» — и Выбор Конструктора, и строка текста) — второй раз не
    // выдаём и не спрашиваем.
    const covered = constructorCoverage(rowOptions, this._constructorEquipGroups(),
      spec => this._findGearNamed(spec)?.folder ?? null,
      id => this._gearFolderNames?.get(id) ?? null);
    layout.forEach((x, i) => { if (covered[i]) x.covered = true; });
    return { layout, choiceDefs, isAstartes: sys.race === "astartes" };
  }

  _gearStepContext() {
    this._ensureGearIndex();
    const { layout, choiceDefs, isAstartes } = this._gearLayout();
    const how = text => parseGearEntry(text).map(describeGearSpec).filter(Boolean).join("; ");
    return {
      gearFixed: layout.map((x, i) => ({ x, i })).filter(({ x }) => x.fixed != null || x.covered).map(({ x }) => {
        const text = x.fixed ?? choiceDefs[x.ci].join(" или ");
        return { text, how: x.covered ? "уже выдано Механикой Расы/Архетипа — повторно не выдаётся" : how(text) };
      }),
      gearChoices: layout.filter(x => x.fixed == null && !x.covered).map(x => ({
        ci: x.ci, picked: this.gearPicks[x.ci] ?? choiceDefs[x.ci][0],
        options: choiceDefs[x.ci],
        how: how(this.gearPicks[x.ci] ?? choiceDefs[x.ci][0])
      })),
      gearIsAstartes: isAstartes,
      gearDone: this._gearDone,
      hasGear: layout.length > 0,
      equipShop: this._equipShopContext()
    };
  }

  /**
   * Очки Снаряжения (стр. 24): помимо снаряжения от Расы/Архетипа/Элитного
   * архетипа, персонаж получает Inf.b очков и тратит их по фиксированной
   * таблице. `left` пересчитывается заново при каждом рендере — источник
   * истины сам актор (Inf.b) и накопленный this._equipSpent, а не снимок.
   */
  _equipShopContext() {
    const infBonusFull = this.actor.system.characteristics?.inf?.bonus ?? 0;
    // «Растраты» (стр. 22): −1 Inf.b в расчёте стартового снаряжения.
    const infPenalty = hasRuleFlag(this.actor, EQUIP_POINTS_PENALTY_CAPABILITY) ? 1 : 0;
    const infBonus = equipPointsInfBonus(infBonusFull, infPenalty);
    // Третье слагаемое пула — надбавка из текста Расы («+2 очка стартового
    // снаряжения» у Сквата, wdbc-yobj): считается заново при каждом рендере,
    // как и всё остальное здесь, потому что Раса может смениться на Этапе 1.
    const raceBonus = this._gearRuleEquipBonus();
    const total = equipPointsTotal(infBonus, this._equipBonusPoints, raceBonus);
    const left = equipPointsLeft(total, this._equipSpent);
    return {
      infBonus, infBonusFull, infPenalty, bonusPoints: this._equipBonusPoints, raceBonus, total, spent: this._equipSpent, left,
      rows: EQUIP_SHOP_ROWS.map(r => ({ ...r, disabled: !canAffordRow(r, left) || this._confirmingEquipShop })),
      sacrificing: this._confirmingEquipShop,
      sacrificeCount: SACRIFICE_MOD_COUNT,
      legionNote: startGearNote(cultureFxOf(this.actor))
    };
  }

  /**
   * Объекты для создания на акторе из документа компендиума: Качество,
   * Легион, «Рунический» и количество. Расходуемые типы (EQUIP_STACKABLE_TYPES)
   * — одним предметом с quantity, прочие — отдельными копиями.
   */
  _gearObjects(doc, opts = {}) {
    const objs = gearObjects(doc, opts);
    // Культура Легиона (М3В п.1): «стартовое плазменное оружие +1 Качество» и подобное.
    const fx = cultureFxOf(this.actor);
    for (const o of objs) startGearQualityUp(fx, o);
    return objs;
  }

  /** Потолок Редкости для Обозревателя с поблажкой Культуры («звуковое на 1 Редкость меньше», М3В п.1). */
  _availabilityCap(max) {
    const fx = cultureFxOf(this.actor);
    return fx?.startGear?.rarity?.length ? { max, relief: it => startGearRarityRelief(fx, it) } : max;
  }

  /** Надстройки «(+Mono)», «(+Void)» — мод из компендиума, сразу установленный на выданный предмет. */
  async _grantGearAttachments(spec, parent, index) {
    const missing = [];
    for (const name of spec.attach || []) {
      const ref = this._findGearNamed({ name }, index);
      const doc = ref && ["weapon-mods", "armor-mods"].includes(ref.packId) ? await ref.pack.getDocument(ref.id) : null;
      if (!doc) { missing.push(name); continue; }
      const obj = doc.toObject();
      if (parent?.id && obj.system && "installedOn" in obj.system) obj.system.installedOn = parent.id;
      await this.actor.createEmbeddedDocuments("Item", [obj]);
    }
    return missing;
  }

  /**
   * Фильтры Обозревателя по заявке-категории. Ветку оружия («любое
   * рукопашное») раскрываем в листья — предметы лежат только в них
   * (weaponTypeFolderIds, compendium-browser.mjs).
   */
  _gearPickFilters(spec) {
    const filters = {};
    if (spec.maxAvailability != null) filters.maxAvailability = this._availabilityCap(spec.maxAvailability);
    // Нижняя граница — Записи Ритуалов (wdbc-zaesd): Ритуал без Записи не берётся.
    if (spec.minAvailability != null) filters.minAvailability = spec.minAvailability;
    if (spec.folders?.length) {
      filters.folderId = spec.packs.includes("weapons")
        ? [...new Set(spec.folders.flatMap(id => weaponTypeFolderIds(id)))]
        : [...spec.folders];
    }
    if (spec.implantCategories?.length) filters.implantCategory = [...spec.implantCategories];
    if (spec.ammoType) filters.ammoType = spec.ammoType;
    return filters;
  }

  /**
   * Резолвит выбранные строки снаряжения в реальные предметы. Порядок:
   * сперва всё, что выдаётся само (точное имя в компендиумах — без нечёткого
   * угадывания), потом
   * «N Стандартные системы» (им нужна уже выданная броня), потом по очереди
   * все выборы из списка — Обозреватель, суженный по книге.
   */
  async _confirmGear() {
    const actor = this.actor;
    if (this._gearDone) return;
    this._confirmingGear = true;
    this.render(false);
    try {
      const index = await this._loadGearIndex();
      const { layout } = this._gearLayout();
      const resolved = this._resolvedGearRows();

      // Уже на акторе (в т.ч. бильнгвально, «Bolter (Astartes) / Болтер
      // (Астартес)» = «Болтер (Астартес)») — сюда попадает и то, что реально
      // выдано раньше (повторный проход Мастера), и совпадение строк
      // Расы/Архетипа. Ключ — та же normName, что у индекса.
      const onActor = new Set();
      for (const it of actor.items) for (const part of String(it.name).split("/")) {
        const k = normName(part.trim()); if (k) onActor.add(k);
      }

      // Ведомость выданного — точный учёт вместо угадывания (wdbc-27ig):
      // категорийные выдачи выбирают ИЗ КАТЕГОРИИ, сверить их с уже выданным
      // по названию нельзя, поэтому запоминаем ФАКТ: по этой строке выдано
      // вот это. Ключ строки — нормализованный текст плюс порядковый номер
      // среди одинаковых (Раса и Архетип МОГУТ обе просить одно и то же).
      const ledger = { ...(actor.getFlag?.("warhammer-dbc", GEAR_LEDGER_FLAG)
        ?? actor.flags?.["warhammer-dbc"]?.[GEAR_LEDGER_FLAG] ?? {}) };
      let ledgerDirty = false;
      const actorItemIds = new Set(Array.from(actor.items ?? [], it => it?.id).filter(Boolean));
      const seenKey = new Map();
      const rowKeys = resolved.map(r => {
        const k = normName(r);
        const n = seenKey.get(k) ?? 0;
        seenKey.set(k, n + 1);
        return `${k}#${n}`;
      });
      // «Уже выдавали» — только если хоть один записанный предмет ЖИВ на листе.
      const grantedBefore = i => {
        const ids = ledger[rowKeys[i]];
        return Array.isArray(ids) && ids.some(id => actorItemIds.has(id));
      };
      const recordGrant = (i, docs) => {
        const ids = (Array.isArray(docs) ? docs : [docs]).map(d => d?.id).filter(Boolean);
        if (!ids.length) return;
        ledger[rowKeys[i]] = [...new Set([...(ledger[rowKeys[i]] ?? []), ...ids])];
        ledgerDirty = true;
      };
      const create = async (i, objs) => {
        if (!objs.length) return [];
        const made = await actor.createEmbeddedDocuments("Item", objs);
        recordGrant(i, made);
        return made ?? [];
      };

      // Каждая строка — одна или несколько выдач (набор « + », «… и 2 до R3»).
      // Строка сделана, когда сделаны ВСЕ её выдачи; отметки — для карточки ГМу.
      const tasks = [];
      const rowTasks = resolved.map(() => []);
      const prior = resolved.map(() => false);
      const notes = resolved.map(() => []);
      resolved.forEach((r, i) => {
        // Уже выдано этим же Мастером в прошлый заход (wdbc-27ig) — проверяется
        // ПЕРВОЙ, раньше любого разбора.
        if (grantedBefore(i)) { prior[i] = true; return; }
        if (layout[i]?.covered) { notes[i].push("уже выдано Механикой Расы/Архетипа"); prior[i] = true; return; }
        for (const spec of parseGearEntry(r)) {
          const t = { i, spec, done: false };
          tasks.push(t); rowTasks[i].push(t);
        }
      });

      let sizeRule = null;
      const qualityUps = [];
      const grantedKeys = new Set();
      let newArmorId = null;

      // 1) Правила и всё, что выдаётся само.
      for (const t of tasks) {
        const { spec, i } = t;
        if (spec.kind === "rule") {
          if (spec.rule === "equipPoints") { t.done = true; notes[i].push(`+${spec.value} к Очкам Снаряжения — уже в пуле на этом шаге`); }
          else if (spec.rule === "sizeRule") { sizeRule = spec; t.done = !!spec.prop; if (!spec.prop) notes[i].push("правило выдачи, а не предмет — примените вручную"); }
          else if (spec.rule === "qualityUp") qualityUps.push(t);
          continue;
        }
        if (spec.kind === "manual") {
          // Скакун Дикаря и прочих — выбор из Бестиария и посадка в седло (wdbc-zaesd).
          if (spec.grant === "mount") {
            const mount = await grantMount(actor, spec.maxAvailability);
            t.done = !!mount;
            notes[i].push(mount ? `Скакун «${mount.name}» взят, всадник посажен в седло; ${spec.note.split(";")[1]?.trim() ?? "набор брони — МИ"}` : spec.note);
          } else notes[i].push(spec.note);
          continue;
        }
        if (spec.kind !== "named") continue;
        const k = normName(spec.name);
        // Предмет уже есть (обычно выдан Механикой Расы/Архетипа на более
        // раннем Этапе, doombc-gear-dual-path-bugs — или этим же проходом).
        if (k && (onActor.has(k) || grantedKeys.has(k))) { t.done = true; continue; }
        const ref = this._findGearNamed(spec, index);
        if (!ref) continue; // имени нет в компендиумах — ниже, выбором из списка
        const doc = await ref.pack.getDocument(ref.id);
        if (!doc) continue;
        grantedKeys.add(k);
        const made = await create(i, this._gearObjects(doc, {
          quality: spec.quality, legion: needsLegionProp(spec, doc.name), qty: spec.count
        }));
        t.done = made.length > 0;
        if (!newArmorId) newArmorId = made.find(it => it?.type === "armor")?.id ?? null;
        const missing = await this._grantGearAttachments(spec, made[0], index);
        if (missing.length) notes[i].push(`надстройки нет в компендиумах: ${missing.join(", ")}`);
      }

      // 2) «N Стандартные системы» — один бюджетный выбор из папки; системы
      // сразу подключаются к броне, выданной этим проходом (wdbc-cgu).
      for (const t of tasks.filter(x => x.spec.kind === "stdSystems")) {
        const need = t.spec.count;
        const picked = await openCompendiumBrowser(false, {
          count: need, pack: "armour-systems", filters: { folderId: STANDARD_SYSTEMS_FOLDER },
          prompt: `Стартовое снаряжение: ${resolved[t.i]}`
        });
        const uuids = Array.isArray(picked) ? picked : (picked ? [picked] : []);
        if (!uuids.length) continue;
        const docs = await Promise.all(uuids.map(u => fromUuid(u).catch(() => null)));
        const objs = docs.filter(Boolean).map(d => d.toObject());
        if (newArmorId) for (const o of objs) o.system.installedOn = newArmorId;
        const made = await create(t.i, objs);
        t.done = made.length === need;
      }

      // 3) Выбор из списка — по строкам, в порядке книги.
      for (const t of tasks) {
        const { spec, i } = t;
        if (t.done) continue;
        if (spec.kind === "named") {
          // Имени нет в компендиумах: игрок выбирает сам, но окно уже сужено
          // до вкладки по словам строки, а Качество/Легион/количество из
          // строки проставятся выбранному.
          const filters = spec.maxAvailability != null ? { maxAvailability: this._availabilityCap(spec.maxAvailability) } : {};
          const uuid = await openCompendiumBrowser(false, {
            count: 1, pack: this._guessGearPack(resolved[i]), filters,
            prompt: `Стартовое снаряжение: ${spec.raw} — в компендиумах не нашлось по имени, выберите подходящее`
          });
          const one = Array.isArray(uuid) ? uuid[0] : uuid;
          if (!one) continue;
          const doc = await fromUuid(one).catch(() => null);
          if (!doc) continue;
          const made = await create(i, this._gearObjects(doc, {
            quality: spec.quality, legion: needsLegionProp(spec, doc.name), qty: spec.count
          }));
          t.done = made.length > 0;
          continue;
        }
        if (spec.kind !== "pick") continue;
        const slotPlan = spec.qualitySlots ? defaultQualityPlan(spec.count, spec.qualitySlots) : null;
        const slotHint = spec.qualitySlots
          ? ` Качество по порядку выбора: ${slotPlan.map(q => ({ best: "Высшее", good: "Хорошее" })[q] ?? "Обычное").join(", ")}.`
          : "";
        const picked = await openCompendiumBrowser(false, {
          pack: spec.packs.length === 1 ? spec.packs[0] : spec.packs,
          filters: this._gearPickFilters(spec), count: spec.count,
          // Бюджет «на суммарную Редкость N» (Записи Ритуалов); у остальных строк
          // его нет — тогда Обозреватель считает штуки по count, как раньше.
          ...(spec.budget ? { budget: spec.budget } : {}),
          prompt: `Стартовое снаряжение: ${spec.raw} (${describeGearSpec(spec)}).${slotHint}`
        });
        const uuids = Array.isArray(picked) ? picked : (picked ? [picked] : []);
        if (!uuids.length) continue;
        // Качество каждой выбранной штуки: фиксированное строки, по ступеням
        // Редкости, либо «из них N Good.Q» — в порядке выбора. Одинаковые
        // (uuid, Качество) схлопываются в количество.
        const groups = new Map();
        for (let k = 0; k < uuids.length; k++) {
          const doc = await fromUuid(uuids[k]).catch(() => null);
          if (!doc) continue;
          const q = spec.quality
            ?? (spec.tiers ? qualityForAvailability(spec.tiers, doc.system?.availability) : null)
            ?? slotPlan?.[k] ?? null;
          const key = `${uuids[k]}|${q}`;
          if (!groups.has(key)) groups.set(key, { doc, q, qty: 0 });
          groups.get(key).qty++;
        }
        const objs = [];
        for (const { doc, q, qty } of groups.values()) {
          objs.push(...this._gearObjects(doc, { quality: q, legion: needsLegionProp(spec, doc.name), runic: spec.runic, qty }));
        }
        const made = await create(i, objs);
        t.done = made.length > 0;
      }

      // Правило «подгонки под размер» (Огрин) — последним, когда всё
      // стартовое снаряжение уже на листе (wdbc-yobj).
      if (sizeRule?.prop) {
        const sized = await this._applyGearSizeProp(sizeRule.prop);
        const t = tasks.find(x => x.spec === sizeRule);
        if (t) notes[t.i].push(`правило выдачи: свойство «Огринизированное» проставлено оружию (${sized} шт.)`);
      }

      // «+1 к Качеству 3-х предметов» (Скитарий) — после всей выдачи: игрок
      // отмечает, каким именно предметам, ступень поднимается сама.
      for (const t of qualityUps) {
        const candidates = actor.items.filter(it =>
          ["weapon", "armor", "gear", "tool", "ammo", "drug", "forcefield", "cybernetic", "implant"].includes(it.type));
        if (!candidates.length) continue;
        const picked = await this._pickOwnedItems(candidates, `Стартовое снаряжение: +${t.spec.steps} к Качеству`, t.spec.count);
        for (const item of picked) {
          let q = normQuality(item.system.quality);
          for (let s = 0; s < t.spec.steps; s++) q = capUpgradeQuality(nextQuality(q));
          await item.update({ "system.quality": q });
        }
        t.done = picked.length > 0;
        if (picked.length) notes[t.i].push(`Качество поднято: ${picked.map(p => p.name).join(", ")}`);
      }

      if (ledgerDirty) await actor.setFlag?.("warhammer-dbc", GEAR_LEDGER_FLAG, ledger);

      const done = resolved.map((_, i) => prior[i] || (rowTasks[i].length > 0 && rowTasks[i].every(t => t.done)));
      const rows = resolved.map((r, i) => {
        const mark = !done[i] ? "▫ " : (prior[i] ? "↺ " : "✓ ");
        const note = notes[i].join("; ") || (prior[i] ? "выдано прошлым заходом Мастера — повторно не выдаём" : "");
        const tail = note ? ` <span style="opacity:.65;">— ${esc(note)}</span>` : "";
        return `<li${done[i] ? ' style="color:#4dffa6;"' : ''}>${mark}${esc(r)}${tail}</li>`;
      }).join("");
      // НЕ карточка теста (wdbc-kuun): броска и Порога нет, это шёпот ГМу со
      // списком выданного. Публикация своя, не postTestCard: тот в публичном
      // режиме броска обнуляет whisper (ChatMessage.applyRollMode).
      ChatMessage.create({
        content: testCardHtml({
          title: `🎒 Стартовое снаряжение — ${esc(actor.name)}`,
          lines: [
            `<ul style="margin:4px 0;padding-left:16px;font-size:.9em;">${rows || "<li>—</li>"}</ul>`,
            `<div style="font-size:.8em;opacity:.7;margin-top:4px;">✓ — добавлено на лист. ↺ — уже выдано раньше (прошлым заходом Мастера или Механикой Расы/Архетипа), второй раз не выдаём. ▫ — не выбрано (пропущено/нет в компендиумах) — выдайте вручную.</div>`
          ]
        }),
        whisper: ChatMessage.getWhisperRecipients?.("GM") || [],
        speaker: { alias: actor.name }
      });

      await this._grantStartingAmmo();

      this._gearDone = true;
    } finally {
      this._confirmingGear = false;
      this.render(false);
    }
  }

  // ── Очки Снаряжения (стр. 24) ────────────────────────────────────────────

  /** Клик «Купить» по строке таблицы — списывает очки, только если резолв реально что-то дал. */
  async _buyEquipRow(key) {
    const row = EQUIP_SHOP_ROW_BY_KEY[key];
    if (!row || this._confirmingEquipShop) return;
    const { left } = this._equipShopContext();
    if (!canAffordRow(row, left)) return;
    this._confirmingEquipShop = true;
    this.render(false);
    try {
      let ok = false;
      if (row.kind === "buy") ok = await this._equipBuyItems(row);
      else if (row.kind === "quality") ok = await this._equipUpgradeQuality(row);
      else if (row.kind === "special") ok = await this._equipSpecialWeapon(row);
      if (ok) this._equipSpent += row.cost;
    } finally {
      this._confirmingEquipShop = false;
      this.render(false);
    }
  }

  /** Строки "buy" — N предметов заданной Редкости из общих категорий снаряжения. */
  async _equipBuyItems(row) {
    const filters = { maxAvailability: this._availabilityCap(row.maxAvailability) };
    if (row.minAvailability != null) filters.minAvailability = row.minAvailability;
    const picked = await openCompendiumBrowser(false, {
      pack: EQUIP_SHOP_PACKS, filters, count: row.count,
      prompt: `Очки Снаряжения: ${row.label}`
    });
    const uuids = Array.isArray(picked) ? picked : (picked ? [picked] : []);
    if (!uuids.length) return false;
    // Расходуемые типы (STACKABLE_TYPES у Обозревателя) могут повторяться —
    // тот же приём, что у бюджетных покупок Механики (mechanics.mjs): схлопнуть
    // в quantity ДО раздачи, иначе повтор создал бы вторую отдельную копию.
    const counts = new Map();
    for (const u of uuids) counts.set(u, (counts.get(u) || 0) + 1);
    const objs = [];
    for (const [uuid, qty] of counts) {
      const doc = await fromUuid(uuid).catch(() => null);
      if (!doc) continue;
      if (qty > 1 && EQUIP_STACKABLE_TYPES.has(doc.type)) {
        const obj = doc.toObject();
        obj.system.quantity = (Number(obj.system.quantity) || 1) * qty;
        objs.push(obj);
      } else {
        for (let i = 0; i < qty; i++) objs.push(doc.toObject());
      }
    }
    if (!objs.length) return false;
    const fx = cultureFxOf(this.actor);
    for (const o of objs) startGearQualityUp(fx, o);
    await this.actor.createEmbeddedDocuments("Item", objs);
    return true;
  }

  /** Строки "quality" — поднять Качество уже полученных предметов на row.steps ступеней. */
  async _equipUpgradeQuality(row) {
    const candidates = upgradeQualityCandidates(this.actor.items, row);
    if (!candidates.length) { ui.notifications.warn("На листе нет подходящих по Редкости предметов для этой траты."); return false; }
    const picked = await this._pickOwnedItems(candidates, row.label, row.count);
    if (!picked.length) return false;
    for (const item of picked) {
      let q = normQuality(item.system.quality);
      for (let i = 0; i < row.steps; i++) q = capUpgradeQuality(nextQuality(q));
      await item.update({ "system.quality": q });
    }
    return true;
  }

  /** Строки "special" — Рунический/Оружие Наследия/Демоническое: лёгкая пометка, доработка — на листе. */
  async _equipSpecialWeapon(row) {
    const candidates = this.actor.items.filter(it =>
      it.type === "weapon" && (Number(it.system?.availability) || 0) <= row.maxAvailability);
    if (!candidates.length) { ui.notifications.warn("На листе нет оружия подходящей Редкости для этой траты."); return false; }
    const picked = await this._pickOwnedItems(candidates, row.label, 1);
    if (!picked.length) return false;
    const item = picked[0];
    const notes = {
      rune: ["system.daemonWeapon.runic", "Рунический — довооружите деталями на листе предмета, если нужно."],
      legacy: ["system.legacyWeapon", "Оружие Наследия — полная История/Характер/Мутации через кнопку «Наследие» на листе предмета."],
      daemonic: ["system.daemonWeapon.bound", "Демоническое — впишите Бога/имя демона/Связывание на листе предмета."]
    }[row.special];
    if (!notes) return false;
    await item.update({ [notes[0]]: true });
    // Тоже уведомление ГМу, а не тест (wdbc-kuun): броска и Порога нет.
    // Публикация своя по той же причине, что у шёпота о снаряжении выше.
    ChatMessage.create({
      content: testCardHtml({
        title: `Очки Снаряжения — ${esc(this.actor.name)}`,
        outcome: `<b>${esc(item.name)}</b> помечено: ${esc(row.label)}.`,
        sections: [`<div style="font-size:.85em;opacity:.8;">${esc(notes[1])}</div>`]
      }),
      whisper: ChatMessage.getWhisperRecipients?.("GM") || [],
      speaker: { alias: this.actor.name }
    });
    return true;
  }

  /**
   * Пожертвовать оружием/бронёй/кибернетикой ради 3 модификаций Редкостью не
   * более 2 (стр. 24, отдельно от таблицы очков — своих Очков не стоит).
   */
  async _sacrificeEquip() {
    if (this._confirmingEquipShop) return;
    // Отбор кандидатов и обе причины исключений — в sacrificeCandidates
    // (чистая функция наверху файла, проверяется тестом).
    const candidates = sacrificeCandidates(this.actor.items);
    if (!candidates.length) { ui.notifications.warn("На листе нет оружия/брони/кибернетики для жертвы."); return; }
    this._confirmingEquipShop = true;
    this.render(false);
    try {
      const picked = await this._pickOwnedItems(candidates, "Пожертвовать за 3 модификации (Редкость ≤2)", 1);
      if (!picked.length) return;
      const sacrificed = picked[0];
      // Модификации «для брони или оружия» (стр. 24): у брони и оружия — свои, у
      // кибернетики и имплантов книга оставляет выбор игроку.
      const modsPack = sacrificeModPack(sacrificed.type) ?? await this._askSacrificeModKind(sacrificed.name);
      if (!modsPack) return;
      const uuids = await openCompendiumBrowser(false, {
        pack: modsPack, filters: { maxAvailability: SACRIFICE_MOD_MAX_AVAILABILITY },
        count: SACRIFICE_MOD_COUNT,
        prompt: `Жертва «${sacrificed.name}»: ${SACRIFICE_MOD_COUNT} модификации Редкостью не более ${SACRIFICE_MOD_MAX_AVAILABILITY}`
      });
      const list = Array.isArray(uuids) ? uuids : (uuids ? [uuids] : []);
      if (!list.length) return;
      const docs = await Promise.all(list.map(u => fromUuid(u).catch(() => null)));
      const objs = docs.filter(Boolean).map(d => d.toObject());
      await sacrificed.delete();
      if (objs.length) await this.actor.createEmbeddedDocuments("Item", objs);
    } finally {
      this._confirmingEquipShop = false;
      this.render(false);
    }
  }

  /** Для чего брать модификации за кибернетику/имплант: "weapon-mods" | "armor-mods" | null (отмена). */
  async _askSacrificeModKind(name) {
    const kind = await foundry.applications.api.DialogV2.wait({
      window: { title: "Очки Снаряжения" },
      classes: ["warhammer-dbc", "wh-holo"],
      content: `<p>Жертва «${esc(name)}»: модификации для брони или для оружия?</p>`,
      rejectClose: false,
      buttons: [
        { action: "weapon-mods", label: "Для оружия", default: true },
        { action: "armor-mods", label: "Для брони" },
        { action: "cancel", label: "Отмена" }
      ]
    });
    return kind === "weapon-mods" || kind === "armor-mods" ? kind : null;
  }

  /**
   * Диалог выбора N предметов из уже полученных актором — тот же приём, что
   * `legacyPrompt` в apps/legacy-weapon.mjs (DialogV2.wait), только с чекбоксами
   * вместо текстового поля. Возвращает выбранные документы (может быть меньше
   * need, если игрок отменил или отметил не всё).
   */
  async _pickOwnedItems(items, promptLabel, need = 1) {
    const rows = items.map((it, i) => `<label class="atk-dlg-row" style="display:flex;gap:6px;align-items:center;">
      <input type="checkbox" name="pick" value="${i}"/> ${esc(it.name)}
      <span style="opacity:.6;font-size:.85em;">(R${it.system?.availability ?? 0}${it.system?.quality ? `, ${it.system.quality}` : ""})</span>
    </label>`).join("");
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: "Очки Снаряжения" },
      classes: ["warhammer-dbc", "wh-holo"],
      // Список прокручивается САМ, а не растит окно (жалоба владельца
      // 07.09.2026): у космодесантника предметов под сорок, окно вырастало
      // выше экрана, и верх списка — вместе с подписью, что вообще нужно
      // выбрать, — уезжал за край без возможности вернуться.
      content: `<form><div class="atk-dlg-row"><b>${esc(promptLabel)}</b> — отметьте ${need > 1 ? `до ${need}` : "один"}:</div>`
             + `<div class="pick-owned-list" style="max-height:55vh;overflow-y:auto;">${rows}</div></form>`,
      rejectClose: false,
      buttons: [
        { action: "ok", label: "Готово", default: true,
          callback: (_e, button) => [...button.form.querySelectorAll('input[name="pick"]:checked')].map(el => Number(el.value)) },
        { action: "cancel", label: "Отмена", callback: () => [] }
      ]
    });
    const idxs = (result || []).slice(0, need);
    return idxs.map(i => items[i]).filter(Boolean);
  }

  /**
   * «Снаряжение бесплатно модифицируется под размер Огрина» (wdbc-yobj) —
   * проставляет свойство `prop` (для Огрина — `ogryned`, «Огринизированное»)
   * ВСЕМУ оружию на листе, которому его ещё не проставили. Именно всему, а не
   * только выданному текстом Расы: на момент «Готово» Этапа 5 всё оружие на
   * листе и есть стартовое снаряжение персонажа — то, что выдала Механика
   * Расы/Архетипа, текстовые строки выше и покупки за Очки Снаряжения на
   * этом же шаге. Свойство для Огрина только полезно (Hefty + Reinforced, и
   * снимает его же −10/−20 за неподогнанное оружие), потерять чужой выбор
   * нечем. Броня и прочее сюда не входят: поле свойств (system.weaponProps)
   * есть только у оружия — для них правило остаётся описанием в карточке.
   * Возвращает, скольким предметам свойство реально добавлено.
   */
  async _applyGearSizeProp(prop) {
    const actor = this.actor;
    const updates = [];
    for (const it of actor.items ?? []) {
      if (it.type !== "weapon") continue;
      const props = Array.isArray(it.system?.weaponProps) ? it.system.weaponProps : [];
      if (props.some(p => p?.key === prop)) continue;
      updates.push({ _id: it.id, "system.weaponProps": [...props, { key: prop }] });
    }
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
    return updates.length;
  }

  /**
   * Боеприпасы после завершения выбора снаряжения (стр. 24): 4 полных
   * магазина или 20 стандартных — что больше, для КАЖДОГО оружия с магазином
   * (rules/equip-shop.mjs::planStartingAmmo). Выдаются всегда, независимо от
   * того, что уже лежит на листе: купленное за Очки Снаряжения и выданное
   * Архетипом — сверх. От повторного прохода Мастера (переоткрытого на готовом
   * персонаже) защищает флаг на акторе, а не наличие боеприпасов.
   */
  async _grantStartingAmmo() {
    const actor = this.actor;
    if (actor.getFlag?.("warhammer-dbc", STARTING_AMMO_FLAG)) return;
    const weapons = actor.items.filter(it => it.type === "weapon" && (Number(it.system?.magazineMax) || 0) > 0);
    if (!weapons.length) return;
    let ammoLib = [];
    try {
      const pack = game.packs.get("warhammer-dbc.ammunition");
      if (pack) ammoLib = await pack.getDocuments();
    } catch (e) { /* пак недоступен — пропускаем автовыдачу молча, не блокируем Готово */ }
    if (!ammoLib.length) return;
    const plan = planStartingAmmo(
      weapons.map(w => ({ weaponType: w.system?.weaponType || "", magazineMax: w.system.magazineMax })),
      ammoLib.map(a => ({ key: a.id, weaponTypes: a.system.weaponTypes, attackMod: a.system.attackMod,
        damageMod: a.system.damageMod, penetrationMod: a.system.penetrationMod, rangeMod: a.system.rangeMod })));
    const objs = [];
    for (const [id, quantity] of plan) {
      const obj = ammoLib.find(a => a.id === id)?.toObject();
      if (!obj) continue;
      delete obj._id;
      obj.system.quantity = quantity;
      objs.push(obj);
    }
    if (!objs.length) return;
    await actor.createEmbeddedDocuments("Item", objs);
    await actor.setFlag?.("warhammer-dbc", STARTING_AMMO_FLAG, true);
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    // Модулям выбора Родного мира/Предсказания (wireHomeworldChoiceBlocks,
    // wireGrantChoiceBlocks — origin-shared.mjs/homeworlds.mjs), ещё не снятым
    // с jQuery (wdbc-z0z), нужна обёртка; свои же обработчики ниже — на чистом
    // DOM. Тот же приём, что в actor-sheet.mjs (_onRender).
    const html = globalThis.$(el);
    const on = (sel, ev, fn) => el.querySelectorAll(sel).forEach(n => n.addEventListener(ev, fn));
    activateOptionPopups(el);

    on(".wiz-gear-sel", "change", ev => {
      this.gearPicks[Number(ev.currentTarget.dataset.ci)] = ev.currentTarget.value;
      // Подпись «что будет сделано» у выбора — по выбранному варианту.
      this.render(false);
    });
    on(".wiz-equip-bonus", "change", ev => {
      this._equipBonusPoints = Math.max(0, Number(ev.currentTarget.value) || 0);
      this.render(false);
    });
    on(".wiz-equip-buy", "click", ev => this._buyEquipRow(ev.currentTarget.dataset.rowKey));
    on(".wiz-equip-sacrifice", "click", () => this._sacrificeEquip());

    on(".wiz-name-inp",  "change", ev => this.actor.update({ name: ev.currentTarget.value || "Новый персонаж" }));
    // 🎲 Имя — подставляет случайное имя по культуре выбранной расы/пола
    // (module/rules/name-generator.mjs, wdbc-ik5s). Раса ещё не выбрана —
    // используется имперская культура (запасной вариант cultureForRace).
    // Повторный клик перегенерирует: результат каждый раз новый случайный
    // выбор из списка, а не запоминается предыдущий вариант.
    on(".wiz-name-gen", "click", () => {
      const culture = cultureForRace(this.actor.system.race);
      const gender = this.actor.system.bodyType || "male";
      this.actor.update({ name: generateName(culture, gender) }).then(() => this.render(false));
    });
    on(".wiz-race-sel",  "change", ev => {
      if (ev.currentTarget.value === "") return; // плейсхолдер «— выбрать —», не настоящая раса
      this.actor.update({ "system.race": ev.currentTarget.value, "system.subrace": "" }).then(() => this.render(false));
    });
    on(".wiz-subrace-sel", "change", ev => {
      const [key, tier] = String(ev.currentTarget.value).split("@");
      return this.actor.update({ "system.subrace": key, "system.subraceTier": Number(tier) || 1 });
    });
    on(".wiz-align-sel", "change", ev => this.actor.update({ "system.alignment": ev.currentTarget.value }));
    on(".wiz-body-type-sel", "change", ev => this.actor.update({ "system.bodyType": ev.currentTarget.value }));

    on(".wiz-legion-sel", "change", ev => this.actor.update({ "system.geneSeed.legion": ev.currentTarget.value, "system.geneSeed.chapter": "" }).then(() => this.render(false)));
    on(".wiz-chapter-sel", "change", ev => this.actor.update({ "system.geneSeed.chapter": ev.currentTarget.value }));
    on(".wiz-cult-sel",    "change", ev => this.actor.update({ "system.geneSeed.cultureLegion": ev.currentTarget.value, "system.geneSeed.cultureChapter": "" }).then(() => this.render(false)));
    on(".wiz-cult-chapter-sel", "change", ev => this.actor.update({ "system.geneSeed.cultureChapter": ev.currentTarget.value }));

    on(".wiz-hw-sel", "change", async ev => {
      let key = ev.currentTarget.value;
      // «Выбрать случайно» — бросаем СРАЗУ здесь, а не внутри applyHomeworld:
      // тот после броска сам звал бы Dialog для строк выбора выпавшего мира,
      // а нам нужно решить (defer/показать инлайн), какой мир ни выпади бы.
      if (key === "random") key = await rollRandomHomeworldKey();
      this._hwTargetState = { factionTargets: {} };  // сброс на новый мир — старые пикеры цели больше не в силе
      const hw = HOMEWORLD_BY_KEY[key];
      if (key && needsIntBonusChoice(key)) {
        // Строки выбора отложены до Этапа 2 (см. _onNext) — на Этапе 1
        // Интеллект ещё не посчитан, «доступно» показало бы 0.
        this._pendingHomeworldKey = key;
        this.render(false);
        return;
      }
      if (key && hw && homeworldHasChoices(hw)) {
        // Есть выбор (Hatred/пакеты/специализации) — показываем строки инлайн
        // прямо здесь (_homeworldChoiceContext) и применяем на «Далее»
        // (_advanceOriginStep), а не всплывающим Dialog.
        this._pendingHomeworldKey = key;
        this.render(false);
        return;
      }
      this._pendingHomeworldKey = null;
      // wdbc-gbpe: было .then(...) без await — быстрая повторная смена
      // выбора в дропдауне (или медленная сеть) могла запустить ВТОРОЙ
      // applyHomeworldPicks до того, как первый (clear→grant внутри) успевал
      // дойти до grant — оба видели «мира ещё нет» и оба создавали предмет.
      await applyHomeworldPicks(this.actor, key, {});
      this.render(false);
    });
    // Оживляет строки выбора Родного мира, показанные инлайн выше (живой
    // счётчик специализаций, пикер цели Таланта) — html здесь тот же jQuery-
    // корень, что и Dialog-контент у promptChoices, wireHomeworldChoiceBlocks
    // одна на оба случая.
    {
      const hwChoice = this._homeworldChoiceContext();
      if (hwChoice) wireHomeworldChoiceBlocks(html, HOMEWORLD_BY_KEY[this._pendingHomeworldKey], this._hwTargetState);
    }
    on(".wiz-dv-sel", "change", async ev => {
      let key = ev.currentTarget.value;
      if (key === "random") {
        const r = await rollRandomDivinationKey();
        if (!r) return;  // бросок ушёл мимо таблицы — ничего не меняем, как раньше
        key = r.key;
      }
      this._dvTargetState = { factionTargets: {} };
      const def = DIVINATION_BY_KEY[key];
      if (key && def && divinationHasChoices(def)) {
        // Есть выбор (напр. Hatred+Peer у «Будь благом братьям…») — строки
        // инлайн прямо здесь (_divinationChoiceContext), применяем на «Далее».
        this._pendingDivinationKey = key;
        this.render(false);
        return;
      }
      this._pendingDivinationKey = null;
      // wdbc-gbpe: тот же класс гонки, что у applyHomeworldPicks выше —
      // .then(...) без await, divination-носитель тоже не самотегируется.
      await applyDivinationPicks(this.actor, key, {});
      this.render(false);
    });
    {
      const dvChoice = this._divinationChoiceContext();
      if (dvChoice) wireGrantChoiceBlocks(html, { choices: DIVINATION_BY_KEY[this._pendingDivinationKey]?.choices || [] }, this._dvTargetState);
    }
    // Фракция — переиспользуем как есть (дроп + кнопка «＋», Обозреватель компендиумов).
    activateFactionFieldListeners(html, this.actor);

    on(".wiz-world-sel", "change", ev => this.actor.update({ "system.world": ev.currentTarget.value }));
    on(".wiz-band-sel",  "change", ev => this.actor.update({ "system.band": ev.currentTarget.value }));
    on(".wiz-drukhari-faction-sel", "change", ev => this.actor.update({ "system.drukhariFaction": ev.currentTarget.value }));
    on(".wiz-drukhari-district-sel", "change", ev => this.actor.update({ "system.drukhariDistrict": ev.currentTarget.value }));
    on(".wiz-masque-sel", "change", ev => this.actor.update({ "system.harlequinMasque": ev.currentTarget.value }));
    on(".wiz-ynnari-past-sel",     "change", ev => this.actor.update({ "system.ynnariPast": ev.currentTarget.value }).then(() => this.render(false)));
    on(".wiz-harlequin-past-sel",  "change", ev => this.actor.update({ "system.harlequinPast": ev.currentTarget.value }).then(() => this.render(false)));

    // ── Этап 2: наборы, раскладка по слотам (клик и drag&drop), Склонности ──
    on(".wiz-set", "click", ev => {
      if (ev.target.closest(".wiz-set-reroll")) return;
      const si = Number(ev.currentTarget.dataset.set);
      if (si === this.activeSetIdx) return;
      this.activeSetIdx = si;
      this.charAssign = {};
      this.armedVi = null;
      this.render(false);
    });
    on(".wiz-set-reroll", "click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      // Книга не даёт перебрасывать комплекты — только ГМ (решение стола).
      if (!game.user?.isGM) return;
      const si = Number(ev.currentTarget.dataset.set);
      this.charDice[si] = rollCharDice(9 + this._bonusRolls());
      this.charSets[si] = charSetFromDice(this.charDice[si], this._bonusRolls());
      this._saveCharDice();
      this._postCharDice(this.charDice.map((d, i) => i === si ? d : []), { rerolled: si });
      if (si === this.activeSetIdx) { this.charAssign = {}; this.armedVi = null; }
      this.render(false);
    });
    on(".wiz-chip", "click", ev => {
      const vi = Number(ev.currentTarget.dataset.vi);
      this.armedVi = (this.armedVi === vi) ? null : vi;
      this.render(false);
    });
    on(".wiz-slot", "click", ev => {
      const k = ev.currentTarget.dataset.char;
      if (this.armedVi != null) { this._assignChar(k, this.armedVi); this.render(false); return; }
      if (this.charAssign[k] != null) { delete this.charAssign[k]; this.render(false); }
    });
    on(".wiz-chip[draggable], .ws-chip[draggable]", "dragstart", ev => {
      ev.dataTransfer.setData("text/plain", String(ev.currentTarget.dataset.vi));
      ev.dataTransfer.effectAllowed = "move";
    });
    on(".wiz-slot", "dragover", ev => ev.preventDefault());
    on(".wiz-slot", "drop", ev => {
      ev.preventDefault();
      this._assignChar(ev.currentTarget.dataset.char, Number(ev.dataTransfer.getData("text/plain")));
      this.render(false);
    });
    on(".wiz-chips-pool", "dragover", ev => ev.preventDefault());
    on(".wiz-chips-pool", "drop", ev => {
      ev.preventDefault();
      const vi = Number(ev.dataTransfer.getData("text/plain"));
      const k = CREATION_ROLL_CHARS.find(c => this.charAssign[c] === vi);
      if (k) { delete this.charAssign[k]; this.render(false); }
    });
    on(".wiz-char-auto", "click", ev => {
      ev.preventDefault();
      this.charAssign = {};
      CREATION_ROLL_CHARS.forEach((k, i) => { this.charAssign[k] = i; });
      this.armedVi = null;
      this.render(false);
    });
    on(".wiz-char-clear", "click", ev => {
      ev.preventDefault();
      this.charAssign = {}; this.armedVi = null;
      this.render(false);
    });
    // Метод, «Рядовой», Сборка, Смещения (rules/starting-characteristics.mjs).
    on(".wiz-method", "click", ev => {
      ev.preventDefault();
      const m = ev.currentTarget.dataset.method;
      if (!allowedMethods(worldCreationMethod()).includes(m) || m === this.charMethod) return;
      this.charMethod = m;
      this.render(false);
    });
    on(".wiz-rank-and-file", "change", ev => {
      this.rankAndFile = !!ev.currentTarget.checked;
      // Число бросков в комплекте и запас очков зависят от флажка: комплекты
      // пересчитываются из УЖЕ брошенных кубиков (не перебрасываются — иначе
      // флажок стал бы бесплатным переброском), Смещения сбрасываются.
      this._syncCharSets({ reset: true });
      this._resetShifts();
      this.render(false);
    });
    on(".wiz-pb-step", "click", ev => {
      ev.preventDefault();
      const k = ev.currentTarget.dataset.char;
      const dir = Number(ev.currentTarget.dataset.dir);
      if (!canStepPointBuy(this.pbAlloc, this._pointPool(), k, dir)) return;
      this.pbAlloc[k] = (Number(this.pbAlloc[k]) || 0) + dir;
      this.render(false);
    });
    on(".wiz-pb-reset", "click", ev => { ev.preventDefault(); this.pbAlloc = defaultPointBuy(); this.render(false); });
    on(".wiz-shift-sel", "change", ev => {
      const i = Number(ev.currentTarget.dataset.index);
      const side = ev.currentTarget.dataset.side;
      if (!this.shifts[i] || !["up", "down"].includes(side)) return;
      this.shifts[i][side] = ev.currentTarget.value;
      this.render(false);
    });
    on(".wiz-apt-open", "click", ev => { ev.preventDefault(); return this._pickAptitudes(); });
    on(".wiz-patron-open", "click", ev => { ev.preventDefault(); return this._pickPatron(); });

    // ── Этап 3/1: ИЛИ/спец-выборы Конструктора, собранные в форму шага ──
    // Ни один из этих обработчиков больше НЕ применяет выбор сразу — только
    // запоминает его в row.pending. Применение — пакетом, по «Далее»
    // (см. _resolveAllPendingMechChoices, вызывается из _advanceArchetypeStep/
    // _advanceOriginStep).
    on(".wiz-mech-or-sel", "change", ev => {
      const val = ev.currentTarget.value;
      const key = ev.currentTarget.dataset.key;
      if (val === "") { this._setMechPick(key, undefined); return; } // плейсхолдер «— выбрать —» — снова не решено
      const row = this.pendingMechChoices.find(r => r.key === key);
      if (row) this._setMechPick(key, { kind: "pick", value: row.options[Number(val)]?.entry ?? null });
    });
    on(".wiz-mech-spec-radio", "change", ev => {
      const key = ev.currentTarget.dataset.key;
      const row = this.pendingMechChoices.find(r => r.key === key);
      if (row) this._setMechPick(key, { kind: "pick", value: row.choices[Number(ev.currentTarget.value)] ?? null });
    });
    on(".wiz-mech-spec-check", "change", ev => {
      const key = ev.currentTarget.dataset.key;
      const idx = Number(ev.currentTarget.dataset.idx);
      const row = this.pendingMechChoices.find(r => r.key === key);
      if (!row) return;
      if (ev.currentTarget.checked) { if (!row.picked.includes(idx)) row.picked.push(idx); }
      else row.picked = row.picked.filter(i => i !== idx);
      // «Готово» ниже пересобирает row.pending из picked заново при каждом
      // клике по чекбоксу тоже — так «Далее» может отправить пакет, даже
      // если игрок забыл явно нажать «Готово», как только набрано ровно need.
      row.pending = row.picked.length === row.need
        ? { kind: "pick", value: row.picked.map(i => row.choices[i]) } : undefined;
      this.render(false);
    });
    on(".wiz-mech-spec-confirm", "click", ev => {
      const key = ev.currentTarget.dataset.key;
      const row = this.pendingMechChoices.find(r => r.key === key);
      if (row) this._setMechPick(key, { kind: "pick", value: row.picked.map(i => row.choices[i]) });
    });
    on(".wiz-mech-skip", "click", ev => {
      const key = ev.currentTarget.dataset.key;
      const row = this.pendingMechChoices.find(r => r.key === key);
      // Повторный клик по уже пропущенной строке отменяет пропуск — возврат
      // к «ничего не решено», а не переключение на какой-то выбор наугад.
      this._setMechPick(key, row?.pending?.kind === "skip" ? undefined : { kind: "skip", value: null });
    });

    // ── Этап 3: выбор архетипа + Таланты-развилки прямо в форме шага ──
    on(".wiz-arch-sel", "change", ev => {
      this.talentPicks = {};
      this.actor.update({ "system.archetype": ev.currentTarget.value }).then(() => this.render(false));
    });
    on(".wiz-talent-pick", "change", ev => {
      const { ci, cj } = ev.currentTarget.dataset;
      const v = ev.currentTarget.value.trim();
      if (v) this.talentPicks[`${ci}:${cj}`] = v; else delete this.talentPicks[`${ci}:${cj}`];
    });

    // ── Этап 4: Стремления (переиспользуем как есть) + Уровень стартовой игры ──
    // withCollector направляет ИЛИ-выбор Механики Стремления (если он есть —
    // «Fel+5 или Per+5» и т.п.) в форму шага вместо всплывающего Dialog, тем
    // же приёмом, что Раса/Архетип (см. _mechCollectorImmediate — резолвится
    // сразу по ответу, «Далее» ждать не нужно: сам список Стремлений
    // применяется по change, как на обычном листе).
    activateAspirationListeners(html, this.actor,
      fn => withMechCollector(this._mechCollectorImmediate(), fn));
    on(".wiz-aspir-choice-or", "change", ev => {
      const val = ev.currentTarget.value;
      if (val === "") return;
      const row = this.pendingAspirationChoice;
      this._resolveAspirationChoice({ kind: "pick", value: row?.options[Number(val)]?.entry ?? null });
    });
    on(".wiz-aspir-choice-spec", "change", ev => {
      const row = this.pendingAspirationChoice;
      this._resolveAspirationChoice({ kind: "pick", value: row?.choices[Number(ev.currentTarget.value)] ?? null });
    });
    on(".wiz-aspir-choice-skip", "click", ev => {
      ev.preventDefault();
      this._resolveAspirationChoice({ kind: "skip", value: null });
    });
    on(".wiz-start-level", "change", ev => { this.startLevelKey = ev.currentTarget.value; this.render(false); });
    on(".wiz-start-newcomer", "click", ev => { ev.preventDefault(); this._takeNewcomerXp(); });
    // Перерисовка — только ради строки цены субрасы («на счёт N XP»).
    on(".wiz-start-xp",  "change", ev => {
      this.startExtraXp  = parseInt(ev.currentTarget.value)  || 0;
      if (this._subraceDef()) this.render(false);
    });
    on(".wiz-start-inf", "change", ev => { this.startExtraInf = parseInt(ev.currentTarget.value) || 0; });
    on(".wiz-start-cor", "change", ev => { this.startExtraCor = parseInt(ev.currentTarget.value) || 0; });
  }

  _goStep(i) {
    this.stepIndex = Math.max(0, Math.min(WIZARD_STEPS.length - 1, i));
    // Прокрутку PARTS.scrollable сохраняет между рендерами — новая страница открылась бы с середины.
    const body = this.element?.querySelector?.(".wiz-step-body");
    if (body) body.scrollTop = 0;
    this.render(false);
  }

  /**
   * Закрытие окна с зависшими выборами Конструктора не должно морозить их
   * промисы навечно — ни уже лежащие в pendingMechChoices, ни те, что
   * попросятся у коллектора ПОСЛЕ закрытия (applyArchetype всё ещё в
   * работе, JS не отменяет чужой await): _isClosing переводит _mechCollector
   * в режим «пропустить» для всех последующих запросов тоже.
   */
  async close(options) {
    this._isClosing = true;
    for (const row of this.pendingMechChoices.splice(0)) row.resolve(row.type === "spec" && row.need > 1 ? [] : null);
    // Очередь вопросов Стремлений (task-30f8) — то же: висячие промисы не оставляем.
    for (const row of (this.pendingAspirationChoices ?? []).splice(0)) row.resolve(row.type === "spec" && row.need > 1 ? [] : null);
    for (const { hook, id } of this._factionHookIds.splice(0)) Hooks.off(hook, id);
    if (_wizards.get(this.actorId) === this) _wizards.delete(this.actorId);
    return super.close?.(options);
  }

  async _onNext() {
    // Защита от повторного клика, пока предыдущий клик ещё внутри своего await
    // (батч-резолв Конструктора и пр.) — не то же самое, что _confirmingArchetype:
    // тот теперь бывает false ровно тогда, когда строки выбора ждут ответа, и
    // «Далее» в этот момент как раз ДОЛЖНА быть кликабельна.
    if (this._advancingStep) return;
    this._advancingStep = true;
    try {
      if (this.step.id === "origin") {
        const done = await this._advanceOriginStep();
        if (!done) return;
      }
      if (this.step.id === "characteristics") {
        const ok = await this._tracked("characteristics", () => this._confirmCharacteristics());
        if (!ok) { ui.notifications?.warn(this._charMethodReady() ? "Выберите Склонности — ровно 4 Характеристики и 4 прочих." : "Сборка: очки распределены с перерасходом или ниже +2."); return; }
        // Родной мир с Int-зависимым выбором специализаций (см. Этап 1) —
        // применяем именно сейчас, Интеллект уже посчитан; строки читаем из
        // DOM формы этого же шага (_homeworldChoiceContext их сюда и
        // показывает), а не всплывающим Dialog.
        if (this._pendingHomeworldKey && needsIntBonusChoice(this._pendingHomeworldKey)) {
          const key = this._pendingHomeworldKey;
          const hw = HOMEWORLD_BY_KEY[key];
          this._pendingHomeworldKey = null;
          if (hw) {
            const picks = homeworldHasChoices(hw)
              ? readHomeworldChoicePicks(globalThis.$(this.element), hw, this._hwTargetState)
              : {};
            await applyHomeworldPicks(this.actor, key, picks);
          }
        }
      }
      if (this.step.id === "archetype") {
        const done = await this._advanceArchetypeStep();
        if (!done) return;
      }
      if (this.step.id === "aspirations" && !(await this._tracked("aspirations", () => this._confirmAspirations()))) return;
      this._goStep(this.stepIndex + 1);
    } finally {
      this._advancingStep = false;
    }
  }

  /**
   * «Далее» на Этапе 1 — тот же конечный автомат, что _advanceArchetypeStep:
   * первый клик запускает применение Расы/Субразы/Легиона/Прошлого В ФОНЕ
   * (withMechCollector наполняет pendingMechChoices вместо диалогов вместо
   * прямых вопросов Механики), каждый следующий клик применяет ПАКЕТОМ то,
   * что сейчас стоит в строках (может раскрыться вложенный выбор), а когда
   * применение завершилось, _autoNext довершает шаг: возврат true.
   */
  async _advanceOriginStep() {
    const actor = this.actor;
    const sys = actor.system;
    if (!this._originApplyPromise && !sys.race) return false; // подстраховка — nextDisabled должен был отловить раньше

    // Снимок ДО applyRace: та пишет расовую часть суммы в те же поля, и без
    // снимка Этап 2 не отличил бы «персонаж только создаётся» от «Мастер
    // просто перезапущен на уже развитом персонаже». Место — здесь, а не в
    // хвосте (_finishOriginStep): к моменту хвоста applyRace могла уже
    // отработать и переписать поля характеристик.
    if (!this._wasEmpty) {
      const chars = actor.system.characteristics;
      this._wasEmpty = {};
      for (const k of [...CREATION_ROLL_CHARS, "inf"]) this._wasEmpty[k] = (chars[k]?.base || 0) === 0;
      this._wasEmpty.wounds = (actor.system.wounds?.max || 0) === 0;
    }

    if (!this._originApplyPromise && this._originAlreadyApplied()) {
      // Раса/Субраса уже применены в ПРОШЛЫЙ РАЗ (другой экземпляр Мастера,
      // переоткрытый на уже готовом акторе) — новых строк выбора не будет.
      // Проверка _originApplyPromise обязательна по той же причине, что и у
      // Архетипа (см. _advanceArchetypeStep): предмет-носитель Расы создаётся
      // СРАЗУ внутри applyRace, задолго до Mechanics-выборов, так что
      // actorRaceItem(actor) стало бы true уже после первого клика ЭТОЙ
      // сессии — без этого условия второй клик проскакивал бы сюда мимо
      // pendingMechChoices.
      await this._finishOriginStep();
      return true;
    }

    if (this.pendingMechChoices.length) {
      if (!this._allMechChoicesPicked()) return false; // подстраховка — nextDisabled должен был отловить раньше
      this._resolveAllPendingMechChoices();
      this.render(false);
      return false; // применение продолжает работу в фоне: новая партия строк либо _autoNext
    }

    if (!this._originApplyPromise) {
      this._originApplyPromise = this._runStepApply("origin", "_confirmingOrigin", async () => {
        if (this._appliedOrigin) await this._undoOrigin();
        await this._tracked("origin", () => this._applyOriginItems());
      });
      return false; // дать коллектору шанс наполнить первую партию строк
    }

    if (this._confirmingOrigin) return false; // всё ещё идёт молча (напр. бюджетная покупка в Обозревателе)

    await this._finishOriginStep();
    return true;
  }

  /** Выбор Этапа 1 одной строкой: сменился — Происхождение применяется заново. */
  _originKey() {
    const s = this.actor.system, g = s.geneSeed ?? {};
    return JSON.stringify([s.race, s.subrace, s.subraceTier, g.legion, g.chapter, g.cultureLegion, g.cultureChapter,
      s.ynnariPast, s.harlequinPast].map(v => v ?? ""));
  }

  /** Смена Происхождения после «Назад»: снять прежнее и всё, что выдали следующие Этапы. */
  async _undoOrigin() {
    const sys = this.actor.system;
    const raceChanged = JSON.parse(this._appliedOrigin)[0] !== sys.race;
    await this._undoFrom("origin");
    if (raceChanged && this.charSets) {
      // Число Бонусных Бросков и Смещений — от расы: комплекты пересчитываются из тех же кубиков.
      this._syncCharSets({ reset: true });
      this._resetShifts();
    }
    const open = archetypesForRace(sys.race, { subrace: sys.subrace || "", pastRace: sys.ynnariPast || "" });
    if (sys.archetype && !open.some(([k]) => k === sys.archetype)) {
      this.talentPicks = {};
      await this.actor.update({ "system.archetype": "" });
    }
  }

  /** Выбранное Происхождение уже стоит на акторе: применено этой сессией или лежит предметами-носителями. */
  _originAlreadyApplied() {
    if (this._appliedOrigin) return this._appliedOrigin === this._originKey();
    const actor = this.actor;
    if (actor.system.race && !raceItemCurrent(actor)) return false;
    return actor.system.subrace || actorSubraceItem(actor) ? subraceItemCurrent(actor) : true;
  }

  /**
   * Раса/субраса/легион/Прошлое были только зеркальными полями
   * (`system.race` и т.п.) — здесь они превращаются в настоящие выдачи
   * (embedded-предметы, Черты, характеристики расы), как при нажатии
   * «Применить» в шапке листа. Родной мир и Предсказание уже применены —
   * их дропдауны пишут сразу по выбору, как и на самом листе.
   */
  async _applyOriginItems() {
    const actor = this.actor;
    const sys = actor.system;
    const createTraits = (list, source) => actor.sheet?._createTraitsFromList?.(list, source);

    // Носитель прежней субрасы: ключ уже новый (или пустой), его не трогаем.
    if (actorSubraceItem(actor) && !subraceItemCurrent(actor)) await clearSubrace(actor, { sameSubrace: true });
    if (sys.race && !raceItemCurrent(actor)) await applyRace(actor, sys.race);
    if (sys.subrace && !subraceItemCurrent(actor)) await applySubrace(actor, sys.subrace);
    if (sys.race === "astartes" && sys.geneSeed?.legion) await applyLegion(actor, { createTraits });
    if (sys.race === "ynnari" && sys.ynnariPast) await applyYnnari(actor, { createTraits });
    if (sys.race === "harlequin" && sys.harlequinPast) await applyHarlequin(actor, { createTraits });
  }

  /** Хвост Этапа 1: флаг псайкера Азуриан — зависит от расы, а не от архетипа. */
  async _finishOriginStep() {
    const actor = this.actor;
    const sys = actor.system;
    if (raceMatches(sys, "azuriane") && !sys.isPsyker)
      await this._tracked("origin", () => actor.update({ "system.isPsyker": true }));
    await this._applyPendingHomeworldChoice();
    await this._applyPendingDivinationChoice();
    this._originApplyPromise = null;
    this._appliedOrigin = this._originKey();
  }

  /**
   * Применяет отложенное Предсказание с инлайн-строками выбора (см.
   * _divinationChoiceContext) — читает ответы прямо из DOM формы шага, как
   * раньше их читал callback «Принять» в promptGrantChoices, только без
   * самого Dialog.
   */
  async _applyPendingDivinationChoice() {
    const key = this._pendingDivinationKey;
    if (!key) return;
    const def = DIVINATION_BY_KEY[key];
    this._pendingDivinationKey = null;
    const shape = { choices: def?.choices || [] };
    const picks = def && divinationHasChoices(def)
      ? readGrantChoicePicks(globalThis.$(this.element), shape, this._dvTargetState)
      : {};
    await applyDivinationPicks(this.actor, key, picks);
  }

  /**
   * Применяет отложенный Родной мир с инлайн-строками выбора (см.
   * _homeworldChoiceContext) — читает ответы прямо из DOM формы шага, как
   * раньше их читал callback «Принять» в promptChoices, только без самого
   * Dialog. Int-зависимый мир (needsIntBonusChoice) сюда не попадает — его
   * строки только на Этапе 2, читает _applyPendingHomeworldChoiceOnStep2.
   */
  async _applyPendingHomeworldChoice() {
    const key = this._pendingHomeworldKey;
    if (!key || needsIntBonusChoice(key)) return;
    const hw = HOMEWORLD_BY_KEY[key];
    if (!hw) return;
    this._pendingHomeworldKey = null;
    const picks = homeworldHasChoices(hw)
      ? readHomeworldChoicePicks(globalThis.$(this.element), hw, this._hwTargetState)
      : {};
    await applyHomeworldPicks(this.actor, key, picks);
  }
}

// Одно окно Мастера на актора: повторный вызов (второй клик по кнопке, вызов
// из другого места листа) поднимает уже открытое окно, а не плодит второй
// экземпляр с тем же DOM id (`wh-char-wizard-${actor.id}` в конструкторе) и
// вторым набором хуков createItem/deleteItem — та же схема, что у
// XpLogApp (module/apps/xp-log.mjs).
const _wizards = new Map();

export function openCharacterWizard(actor) {
  if (!actor) return null;
  let app = _wizards.get(actor.uuid);
  if (!app) { app = new CharacterWizard(actor); _wizards.set(actor.uuid, app); }
  app.render(true);
  return app;
}
