// module/apps/item-script.mjs
// ════════════════════════════════════════════════════════════════════════
//  ИСПОЛНЕНИЕ произвольного JS на предмете. С появления единого Конструктора
//  (module/apps/mechanics.mjs, вкладка «МЕХАНИКА») это больше не отдельная
//  вкладка листа — «Код» стал одним из видов записи в общем списке. Файл
//  остался как есть и по двум причинам:
//   1) executeItemCode() — общий исполнитель, которым пользуется и запись
//      kind:"script" в mechanics.mjs, и старые предметы;
//   2) обратная совместимость: предметы, созданные ДО объединения (в т.ч.
//      старые записи warhammer-dbc.script-library до их миграции), хранят
//      код по-старому — flags.warhammer-dbc.scripts[] (массив) или совсем
//      старый плоский flags.warhammer-dbc.script/scriptAutoRun. runAutoScripts()
//      по-прежнему вызывается из Hooks.on("createItem", ...) в
//      warhammer-dbc.mjs, так что такие предметы продолжают работать без
//      вмешательства — просто их код больше не отображается ни на какой
//      вкладке (нечем редактировать старый формат, кроме прямого редактора
//      флагов). Практических таких предметов в этом проекте почти нет — сам
//      компендиум warhammer-dbc.script-library удалён за ненадобностью,
//      его шаблоны полностью заменены видами записи Конструктора.
//
//  Тот же троян доверия, что и у обычных макросов Foundry: кто может
//  редактировать предмет, тот может редактировать произвольный код на нём.
//  Ничего не песочница — контекст (actor/item/token) передаётся как есть.
// ════════════════════════════════════════════════════════════════════════

import { chooseReliableTypes } from "./reliable-soldier.mjs";
import { useBloodOfHeroes, usePerformance } from "../combat/fate-abilities.mjs";
import { spendMomentum } from "../combat/momentum.mjs";
import { absorbPain } from "./absorb-pain.mjs";
import { togglePhase } from "./phase-shift.mjs";
import { woundLossUpdates, woundDeathThreshold } from "../rules/wounds.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { computeWoundHealing } from "../sheets/tabs/wounds.mjs";
import { healActor } from "../combat/heal-target.mjs";
import { isTokenInSight, tokensThatCanSee } from "../rules/vision-target.mjs";
import { actorFactionKeys, anySameOrDescendant, getFactionIndex } from "../rules/factions.mjs";
import { talentGroupOf } from "../rules/duplicate-grants.mjs";
import { incrementThrottleCount } from "../rules/cooldown.mjs";
import { tokensWithinRadius } from "../rules/aoe-target.mjs";
import { changeActorInfamy, actorInfamyValue, actorInfamyMax } from "./infamy-points.mjs";
import { startEyeOfChallenge, clearEyeOfChallenge, eyeOfChallengeInfo }
  from "../combat/eye-of-challenge.mjs";
import { canSpendActionPoints, spendActionPoints } from "../combat/action-economy.mjs";
import { nearestVisiblePsyker } from "../rules/the-hunter.mjs";
import { defaultSpawnHunterHoundFn } from "../combat/the-hunter.mjs";
import { nearestVisibleHatredTarget } from "../rules/crimson-angel.mjs";
import { grantExtraTurn, hasExtraTurn } from "../combat/extra-turn.mjs";
import { endOfOrderInitiative, mergedVictimUuids } from "../combat/devourer-of-time.mjs";
import { grantArmourOfTheGods } from "./armour-of-the-gods.mjs";
import { resolveBurnedSenses } from "./burned-senses.mjs";
import { buildCountenanceFearFlag } from "../rules/countenance-of-gods.mjs";
// Арифметика Ступеней при краже Навыка «Пожирателем Знаний» живёт в модуле,
// а не внутри скрипта пака: внутри скрипта её не видит ни один тест.
import { devouredSkillRank, nextDevourerStreak, pruneDevourerStreaks } from "../rules/devourer-of-knowledge.mjs";
import { purityOfBattleWave } from "../combat/purity-of-battle.mjs";
import { activateItemUntil, deactivateItem } from "./item-activation.mjs";
import { useGyroAnchors, restartEmbeddedRefractor, useElderCage } from "../combat/mechanicus-implants.mjs";
import { giveMonodevotantSubstance } from "../combat/monodevotant.mjs";
import { activateFruitOfFlesh, eatHealFruit } from "./fruit-of-flesh.mjs";
import { useSoulSeer } from "./soul-seer.mjs";
import { activateWrappedInChaos } from "./wrapped-in-chaos.mjs";
import { attemptPossessionAttack, leavePossessionHost } from "./possession-attack.mjs";
import { activateBattleForm, endBattleForm } from "./battle-forms.mjs";
import { useAdaptiveVenom } from "./naga-traits.mjs";
import { useExplosiveAction } from "../combat/explosive-action.mjs";
import { emergencyMaintenance } from "../combat/emergency-maintenance.mjs";
import { scroungeSupplies } from "./scrounge.mjs";
import { grantCursedHeirloom } from "./cursed-heirloom.mjs";
import { grantStartingDisorder } from "../sheets/tabs/disorders.mjs";
import { shareCombatFormation } from "../combat/combat-formation.mjs";
import { tzeentchMarkBindUpdate } from "../rules/psyker.mjs";
import { useShapeshift } from "../combat/shapeshift.mjs";
import { linkPsyberToMaster, psyberBearing } from "./psyber-link.mjs";
import { toggleQuadrupedMode } from "./quadruped-mode.mjs";
import { toggleDaemonicArmament } from "./daemonic-armament.mjs";
import { shiftAmorphousSize } from "./amorphous-size.mjs";
import { rollTraitTest } from "../combat/trait-test.mjs";
import { useLivingBanner } from "../combat/living-banner.mjs";
import { useWormMaster } from "../combat/worm-master.mjs";
import { fusePossessionWeapon } from "../combat/possession-fusion.mjs";
import { usePedalToMetal } from "../combat/pedal-to-metal.mjs";
import { usePutThatOut } from "../combat/put-that-out.mjs";
import { useFrontlineMedic } from "../combat/frontline-medic.mjs";
import { studyPsychicLocus } from "../combat/psychic-locus.mjs";
import { useWarpGifted } from "../combat/warp-gifted.mjs";
import { useFetish } from "../combat/fetish.mjs";
import { speakEnunciation } from "../combat/enunciation.mjs";
import { linkScapegoatWeave, springHazofetTrap } from "../combat/runic-weaves.mjs";
import { prepareScapegoat, useDivineMask, useBrainwashing, useTzaangorDisc } from "../combat/ritual-talents.mjs";
import { cookMixes, giveCookMix, makeAntivenom, giveAntivenom, makeDeepDetox, giveDeepDetox, usePlacebo } from "../combat/medic-chemistry.mjs";
import { chooseDreamingPower } from "../combat/psychic-sustain.mjs";
import { useFanOut } from "../combat/fan-out.mjs";
import { useTankCommander } from "../combat/ace-operator.mjs";
import { useBoonOfOmnissiah } from "../combat/skitarii-modules.mjs";
import { useBalefulDirge } from "../combat/baleful-dirge.mjs";
import { useAria, useOverture } from "../combat/battle-music.mjs";
import { useMortido } from "../combat/elite-buttons.mjs";
import { chooseUnnaturalCharacteristic, UNNATURAL_ANY, UNNATURAL_PHYSICAL } from "./unnatural-choice.mjs";
import { ELITE_SCRIPT_API } from "../combat/elite-api/index.mjs";
import { inspiredRest } from "./infernal-inspiration.mjs";
import { gainResource, spendResource } from "./resource-pools.mjs";
import { resourcePoolDef } from "../rules/resource-pools.mjs";

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

/**
 * Общий исполнитель произвольного JS предмета — используется отовсюду.
 *
 * Стандартные помощники (wdbc-1rno), все — чистые модули rules/ без своих
 * Foundry-зависимостей, безопасно тянуть напрямую (в отличие от `extra` ниже):
 *  - `woundLossUpdates` (rules/wounds.mjs) — единая арифметика потери Ран,
 *    та же, что у боевого урона (Pure Form: «...1d10 непогл. R Dmg»).
 *  - `isTokenInSight`/`tokensThatCanSee` (rules/vision-target.mjs) —
 *    дальность+сектор обзора токена (Икона Богохульства: «Имперцы видящие»),
 *    геометрическое приближение без стен, см. шапку модуля.
 *  - `actorFactionKeys`/`anySameOrDescendant`/`getFactionIndex`
 *    (rules/factions.mjs) — фильтр по фракции («Имперцы» = потомки ключа
 *    "imperium" в дереве Фракций).
 *  - `talentGroupOf` (rules/duplicate-grants.mjs) — функциональная Группа
 *    Таланта по имени (Око Вызова: «владение Талантами группы Берсерк»),
 *    читает статическую TALENT_LIBRARY, см. её же шапку про namespace.
 *  - `incrementThrottleCount` (rules/cooldown.mjs) — счётчик «до N раз за
 *    unit» (Пожиратель Варпа: кнопка «насытился» до 4 раз в месяц), пишет
 *    ту же плоскость флага, что читает throttleCount/isThrottleCountAvailable
 *    в модульном коде — самодеятельная копия здесь дала бы разные форматы.
 *  - `tokensWithinRadius` (rules/aoe-target.mjs) — разовый снимок «все токены
 *    сцены в радиусе N м от кастера» (Красное Солнце: нимб радиусом 16 м),
 *    та же чистая формула дистанции, что уже используют живые Ауры.
 *  - `changeActorInfamy`/`actorInfamyValue`/`actorInfamyMax`
 *    (apps/infamy-points.mjs) — Очки Бесчестия по типу актора: у Демон-Принца
 *    пул лежит в system.dp.ip, у Хаосита — в system.fate.value. Скрипт,
 *    писавший fate.value руками, у Демон-Принца начислял в никуда (wdbc-0b2).
 *  - `startEyeOfChallenge`/`clearEyeOfChallenge`/`eyeOfChallengeInfo`
 *    (combat/eye-of-challenge.mjs) — срок Ока Вызова. Скрипты писали флаг и
 *    «+60» руками, а штраф считает модуль: срок жил в двух местах, и правка
 *    минуты в одном из них тесты бы подтвердили, а игра — нет (wdbc-lhd).
 *  - `canSpendActionPoints`/`spendActionPoints` (combat/action-economy.mjs) —
 *    цена в ОД отдельно от цены в пуле Бесчестия/Судьбы/Боли (kind:"script"
 *    несёт только ОДИН capabilityCostPool на запись, а Загонщик книжно
 *    платит ОБА — 2 ОД «полное действие» И 1 Очко Бесчестия, wdbc-1rno).
 *  - `nearestVisiblePsyker` (rules/the-hunter.mjs) — «в пределах видимости
 *    псайкер» (Загонщик, стр. 453-460), геометрия та же, что у Иконы
 *    Богохульства/Красного Солнца (dальность+сектор без стен).
 *  - `defaultSpawnHunterHoundFn` (combat/the-hunter.mjs) — призыв Гончей
 *    Плоти (ГМ напрямую/сокет-релей, Бестиарий скрыт от игрока, тот же
 *    приём, что defaultSpawnDemonFn).
 *  - `nearestVisibleHatredTarget` (rules/crimson-angel.mjs) — «в пределах
 *    видимости есть цель, к которой у персонажа Талант Ненависти» (Багровый
 *    Ангел, wdbc-1rno), та же геометрия видимости, что у nearestVisiblePsyker,
 *    отбор — по hatredTargetsOf(actor)/anyTargetMatches.
 *  - `testOutcome` (rules/roll-outcome.mjs) / `resolveOpposed` (rules/
 *    test-kind.mjs) — общая арифметика степени успеха и сравнения встречного
 *    теста (Поцелуй Смерти, wdbc-1rno: «W+Cor.b×5 vs W+Cor.b×5» — своя
 *    копия математики степеней в скрипте разошлась бы с той, что уже
 *    использует resolveKindOutcome).
 *  - `woundDeathThreshold` (rules/wounds.mjs) — Порог гибели по отрицательным
 *    Ранам (Макс+7), та же формула, что уже читает module/rules/wounds.mjs
 *    сам (Поцелуй Смерти: «если атака убивает противника»).
 *  - `computeWoundHealing` (sheets/tabs/wounds.mjs) — стандартное лечение
 *    (сперва Критические, потом обычные Раны, клэмп к максимуму) — та же
 *    формула, что уже даёт вкладка Ран на листе (Поцелуй Смерти: «исцеляет
 *    1d10+W.b жертвы Ран» себе после убийства).
 *  - `healActor` (combat/heal-target.mjs) — лечение Ран ЦЕЛИ «под ключ»:
 *    `await healActor(цель, сколько, { healer: actor })`. Если скрипт лечит
 *    ДРУГОГО, писать Раны через неё, а не через `actor.update(
 *    computeWoundHealing(...))`: общая точка лечения отмечает «лечил другой»
 *    для «Недоверия к Лечению» (Затронутый Варпом, wdbc-1rno.26). Самолечение
 *    (себя) можно по-старому через computeWoundHealing — штрафа по книге нет.
 *  - `grantExtraTurn`/`hasExtraTurn` (combat/extra-turn.mjs) — доп. Ход в
 *    том же бою (доп. Combatant того же актора), уже несёт Last Actor/
 *    Последнего Актёра; здесь — Пожиратель Времени (Тзинч, wdbc-1rno):
 *    «первый Ход дважды за Раунд» после успешного захвата Врасплох.
 *  - `endOfOrderInitiative`/`mergedVictimUuids` (combat/devourer-of-time.mjs)
 *    — инициатива «в конец порядка» для доп. Хода выше и объединение списка
 *    захваченных Врасплох жертв без повторов (тот же Пожиратель Времени).
 *  - `grantArmourOfTheGods` (apps/armour-of-the-gods.mjs) — Доспехи Богов
 *    (Общие Мутации, wdbc-1rno): выдаёт предмет Элитного архетипа «Ironclad /
 *    Броненосец» без траты опыта (createItem сам раздаёт Size/Unnatural S,T/
 *    Divine Plate/9 Талантов — Конструктор предмета Архетипа), +1d10 Порчи,
 *    отдельную реальную броню «Божественные Латы» (AP 8/10/8/8).
 *  - `resolveBurnedSenses` (apps/burned-senses.mjs) — Выжженные Чувства
 *    (Общие Мутации, wdbc-1rno): второй бросок по таблице чувств (первый —
 *    стандартный автобросок субмутации), перманентная потеря Зрения/Слуха
 *    (реальное условие), честный нарратив для остального.
 *  - `buildCountenanceFearFlag` (rules/countenance-of-gods.mjs) — общий
 *    остаток четырёх Даров «Лик <Бога>» (wdbc-1rno): рейтинг Страха 3 + кого
 *    исключает + особая реакция другого конкретного Бога, для флага и
 *    карточки. Книга не даёт этой способности радиуса — рейтинг не
 *    интегрирован в fearRating (тот же уровень, что уже у Dread Wail),
 *    применение к конкретному тесту Страха остаётся отметкой вручную.
 *  - `activateItemUntil`/`deactivateItem` (apps/item-activation.mjs) — включить
 *    предмет «до конца боя или сцены» (записи с условием when.requireActivated)
 *  - `giveMonodevotantSubstance` (combat/monodevotant.mjs) — Монозависимый
 *    получил субстанцию: отметка дозы и бросок срока до ломки 1d10+W.b дней
 *  - `gainResource`/`spendResource` (apps/resource-pools.mjs), `resourcePoolDef`
 *    (rules/resource-pools.mjs: максимум, пополнение, лимиты пула) — пулы ресурсов
 *    элитных архетипов (Жажда, Очки Вдохновения, Очки Мести): начислить /
 *    списать с карточкой и лимитом за Раунд. Обычная цена кнопки — не это, а
 *    capabilityCostPool "res:<ключ>"; эти — для второго пула в той же кнопке.
 *  - `inspiredRest` (apps/infernal-inspiration.mjs) — «аналог полноценного
 *    сна» Когитора: снять Усталость и 2d10 урона в I и W одним броском.
 *  - `purityOfBattleWave` (combat/purity-of-battle.mjs) — Чистота Битвы
 *    (Дар Кхорна, wdbc-1rno): реально снимает боевые наркотики и психосилы
 *    (свои и чужие, нацеленные на жертву) со всех токенов сцены в радиусе.
 *    Техночудеса не тронуты — isSustained у них нет вообще нигде в системе.
 *  - `activateFruitOfFlesh`/`eatHealFruit` (apps/fruit-of-flesh.mjs) — Fruit
 *    of Flesh/Плод Плоти (Общие Мутации, wdbc-1rno): диспетчер по выпавшей
 *    субмутации (Плод Исцеления/Пламя/Яд-Радиация реализованы, остальные —
 *    честное предупреждение) + отдельное «съесть» созревший Плод Исцеления.
 *  - `useSoulSeer` (apps/soul-seer.mjs) — Soul-Seer/Душевидец (Общие
 *    Мутации, wdbc-1rno): список душ (люди/духи машин/демоны) в радиусе
 *    10м, сквозь преграды (LOS в системе и так не учитывает стены).
 *  - `activateWrappedInChaos` (apps/wrapped-in-chaos.mjs) — Wrapped in
 *    Chaos/Укутанный в Хаос (Общие Мутации, wdbc-1rno): диспетчер по
 *    выпавшей субмутации (Дымовая Завеса реализована, остальные — честное
 *    предупреждение; «Мухи» — не здесь, бьёт атакующего, см. sheets/
 *    attack-dialog.mjs).
 *  - `attemptPossessionAttack`/`leavePossessionHost` (apps/possession-attack.mjs)
 *    — Трейт Possession/Одержимость (wdbc-q267): Ход Атаки Одержимостью по
 *    текущей цели (оба теста W+0, счёт до ±5) и выход из хоста.
 *  - `activateBattleForm`/`endBattleForm` (apps/battle-forms.mjs) — форма «за
 *    Очко Бесчестия до конца боя или сцены» (субрасы Зверолюда: Клешня
 *    Слаангора, Чумная Плоть Пестигора, Кровавая Ярость Кхорнгора). Бросают
 *    ошибку, если форма уже действует/не хватает ОД — тогда цена не списана.
 *  - `useAdaptiveVenom` (apps/naga-traits.mjs) — Адаптивная Отрава Наги:
 *    выбор яда (вектор рана/инъекция/еда, Редкость ≤2/3/4 за 1/3/5 Очков
 *    Бесчестия) и одна доза «яда в клыках» на листе.
 *  - `useExplosiveAction` (combat/explosive-action.mjs) — Взрывное Действие
 *    Сплайса: бонусное полудействие раз в Ход, расплата в конце Хода.
 *  - `emergencyMaintenance` (combat/emergency-maintenance.mjs) — Экстренное
 *    Обслуживание Технодесантника: полное действие, выбор и починка
 *    повреждения; throw при отказе — Очко Бесчестия записи не списывается.
 *  - `scroungeSupplies` (apps/scrounge.mjs) — Наскрести Изгоя: 2d10
 *    расходников до R2 Обозревателем компендиумов.
 *  - `grantCursedHeirloom` (apps/cursed-heirloom.mjs) — Проклятое Наследство
 *    (Арсенал): выбор оружия до R4 Обозревателем, бросок d5, запись
 *    проклятья текстом на созданный предмет.
 *  - `shareCombatFormation` (combat/combat-formation.mjs) — Боевое Построение:
 *    отметить выбранных (T) соратников — им +1 к Инициативе и I.b вместо A.b
 *    до конца боя (стр. 62).
 *  - `grantStartingDisorder` (sheets/tabs/disorders.mjs) — стартовое
 *    случайное расстройство от источника с «неизлечимо» и пределом Тяжести
 *    (Архетип Беглый Псайкер: не ниже −2); повторно не выдаёт.
 *  - `tzeentchMarkBindUpdate` (rules/psyker.mjs) — Метка Тзинча (task-0469-
 *    bc1b): патч `{ "system.psyker.class": "bound" }` для актора, который до
 *    этой Метки не был псайкером (нет `system.isPsyker` и нет Трейта Psyker не
 *    от самой Метки), иначе null — класс Несвязанного не переписывается.
 *  - `useShapeshift` (combat/shapeshift.mjs) — «Сменить облик» Адаптации
 *    Сплайса «Перевертыш» (wdbc-tkeh1): полудействие, тест A+20, строка
 *    таблицы Полиморфина (стр. 283) по числу Успехов.
 *
 * `extra` — необязательный набор ДОПОЛНИТЕЛЬНЫХ именованных функций для
 * конкретного вызывающего (например, runMechScriptEntry добавляет
 * setMutationsSuppressed для Pure Form) — сам этот файл их не импортирует и
 * не знает, что это, чтобы не тянуть зависимость на apps/mechanics.mjs (тот
 * уже импортирует executeItemCode отсюда — обратный import создал бы цикл).
 * Старые вызовы без `extra` работают как раньше — ключи просто не
 * появляются в области видимости кода.
 *
 * @returns {*} то, что вернул сам код записи — используется вызывающим
 *   (runMechScriptEntry, runScriptTriggers) как сигнал самоотказа: код не
 *   бросает исключение, а молча отклоняет попытку через
 *   `return ui.notifications?.warn(...)` (устоявшийся в проекте приём, см.
 *   combat/explosive-action.mjs, apps/soul-seer.mjs) — результат этого
 *   warn() truthy, в отличие от обычного «успешно дошёл до конца» (undefined).
 *   Без прокидывания значения наружу троттлинг/цена списывались даже при
 *   самоотказе (runmechscriptentry, живая проверка 22.10.2026).
 */
export async function executeItemCode(item, code, event, extra = {}) {
  const actor = item.actor ?? null;
  const token = actor?.getActiveTokens?.(false)[0] ?? null;
  const speaker = ChatMessage.getSpeaker({ actor, token });
  // Помощники элитных архетипов (combat/elite-api/*) идут тем же путём, что и
  // extra: ключ объекта — имя переменной в коде скрипта. Явный extra сильнее.
  const allExtra = { ...ELITE_SCRIPT_API, ...extra };
  const extraNames = Object.keys(allExtra);
  const fn = new AsyncFunction(
    "item", "actor", "token", "speaker", "game", "ui", "ChatMessage", "event",
    "woundLossUpdates", "isTokenInSight", "tokensThatCanSee",
    "actorFactionKeys", "anySameOrDescendant", "getFactionIndex", "talentGroupOf",
    "incrementThrottleCount", "tokensWithinRadius",
    "changeActorInfamy", "actorInfamyValue", "actorInfamyMax",
    "startEyeOfChallenge", "clearEyeOfChallenge", "eyeOfChallengeInfo",
    "canSpendActionPoints", "spendActionPoints", "nearestVisiblePsyker", "defaultSpawnHunterHoundFn",
    "nearestVisibleHatredTarget", "testOutcome", "resolveOpposed", "woundDeathThreshold", "computeWoundHealing", "healActor",
    "grantExtraTurn", "hasExtraTurn", "endOfOrderInitiative", "mergedVictimUuids", "grantArmourOfTheGods",
    "resolveBurnedSenses", "buildCountenanceFearFlag", "purityOfBattleWave", "devouredSkillRank",
    "nextDevourerStreak", "pruneDevourerStreaks",
    "activateFruitOfFlesh", "eatHealFruit", "useSoulSeer", "activateWrappedInChaos",
    "attemptPossessionAttack", "leavePossessionHost", "useAdaptiveVenom", "useExplosiveAction",
    "activateBattleForm", "endBattleForm",
    "emergencyMaintenance", "scroungeSupplies", "grantCursedHeirloom",
    "grantStartingDisorder", "shareCombatFormation", "tzeentchMarkBindUpdate", "useShapeshift", "linkPsyberToMaster", "psyberBearing", "toggleQuadrupedMode", "toggleDaemonicArmament", "shiftAmorphousSize", "togglePhase", "absorbPain", "spendMomentum", "useBloodOfHeroes", "usePerformance", "chooseReliableTypes",
    "rollTraitTest", "chooseUnnaturalCharacteristic", "UNNATURAL_ANY", "UNNATURAL_PHYSICAL", "activateItemUntil", "deactivateItem", "useGyroAnchors", "restartEmbeddedRefractor", "useElderCage", "giveMonodevotantSubstance", "useLivingBanner", "useWormMaster", "fusePossessionWeapon", "usePedalToMetal", "usePutThatOut", "useFrontlineMedic", "studyPsychicLocus", "useMortido", "useAria", "useOverture", "useBalefulDirge", "useBoonOfOmnissiah", "useTankCommander", "useFanOut", "chooseDreamingPower", "cookMixes", "giveCookMix", "makeAntivenom", "giveAntivenom", "makeDeepDetox", "giveDeepDetox", "usePlacebo", "prepareScapegoat", "useDivineMask", "useBrainwashing", "useTzaangorDisc", "useWarpGifted", "useFetish", "linkScapegoatWeave", "springHazofetTrap", "speakEnunciation",
    "inspiredRest", "gainResource", "spendResource", "resourcePoolDef",
    ...extraNames,
    code
  );
  return await fn(
    item, actor, token, speaker, game, ui, ChatMessage, event ?? null,
    woundLossUpdates, isTokenInSight, tokensThatCanSee,
    actorFactionKeys, anySameOrDescendant, getFactionIndex, talentGroupOf,
    incrementThrottleCount, tokensWithinRadius,
    changeActorInfamy, actorInfamyValue, actorInfamyMax,
    startEyeOfChallenge, clearEyeOfChallenge, eyeOfChallengeInfo,
    canSpendActionPoints, spendActionPoints, nearestVisiblePsyker, defaultSpawnHunterHoundFn,
    nearestVisibleHatredTarget, testOutcome, resolveOpposed, woundDeathThreshold, computeWoundHealing, healActor,
    grantExtraTurn, hasExtraTurn, endOfOrderInitiative, mergedVictimUuids, grantArmourOfTheGods,
    resolveBurnedSenses, buildCountenanceFearFlag, purityOfBattleWave, devouredSkillRank,
    nextDevourerStreak, pruneDevourerStreaks,
    activateFruitOfFlesh, eatHealFruit, useSoulSeer, activateWrappedInChaos,
    attemptPossessionAttack, leavePossessionHost, useAdaptiveVenom, useExplosiveAction,
    activateBattleForm, endBattleForm,
    emergencyMaintenance, scroungeSupplies, grantCursedHeirloom,
    grantStartingDisorder, shareCombatFormation, tzeentchMarkBindUpdate, useShapeshift, linkPsyberToMaster, psyberBearing, toggleQuadrupedMode, toggleDaemonicArmament, shiftAmorphousSize, togglePhase, absorbPain, spendMomentum, useBloodOfHeroes, usePerformance, chooseReliableTypes,
    rollTraitTest, chooseUnnaturalCharacteristic, UNNATURAL_ANY, UNNATURAL_PHYSICAL, activateItemUntil, deactivateItem, useGyroAnchors, restartEmbeddedRefractor, useElderCage, giveMonodevotantSubstance, useLivingBanner, useWormMaster, fusePossessionWeapon, usePedalToMetal, usePutThatOut, useFrontlineMedic, studyPsychicLocus, useMortido, useAria, useOverture, useBalefulDirge, useBoonOfOmnissiah, useTankCommander, useFanOut, chooseDreamingPower, cookMixes, giveCookMix, makeAntivenom, giveAntivenom, makeDeepDetox, giveDeepDetox, usePlacebo, prepareScapegoat, useDivineMask, useBrainwashing, useTzaangorDisc, useWarpGifted, useFetish, linkScapegoatWeave, springHazofetTrap, speakEnunciation,
    inspiredRest, gainResource, spendResource, resourcePoolDef,
    ...extraNames.map(k => allExtra[k])
  );
}

/**
 * Нормализованный список скриптов предмета — всегда массив {id, name, code,
 * autoRun}, независимо от того, в каком формате они реально хранятся.
 */
export function getItemScripts(item) {
  const arr = item.getFlag("warhammer-dbc", "scripts");
  if (Array.isArray(arr) && arr.length) return arr;
  const legacy = (item.getFlag("warhammer-dbc", "script") || "").trim();
  if (!legacy) return [];
  return [{
    id: "legacy", name: "Скрипт", code: legacy,
    autoRun: !!item.getFlag("warhammer-dbc", "scriptAutoRun")
  }];
}

/**
 * Выполняет ОДИН скрипт предмета — по id записи (кнопка «▶» у конкретного
 * блока). Без scriptId выполняет первый по порядку (страховка для старых
 * вызовов без id — в интерфейсе такого пути больше нет, каждая кнопка
 * всегда передаёт свой id).
 */
export async function runItemScript(item, { event, scriptId } = {}) {
  const scripts = getItemScripts(item);
  const entry = scriptId ? scripts.find(s => s.id === scriptId) : scripts[0];
  const code = (entry?.code || "").trim();
  if (!code) {
    return ui.notifications.warn(
      `У предмета «${item.name}» не задан скрипт${scriptId ? " (эта запись пуста)" : " (вкладка «Скрипты»)"}.`
    );
  }
  try {
    await executeItemCode(item, code, event);
  } catch (e) {
    const label = entry?.name || item.name;
    console.error(`Warhammer DBC | Ошибка скрипта «${label}» предмета «${item.name}»:`, e);
    ui.notifications.error(`Скрипт «${label}»: ${e.message}`);
  }
}

/**
 * Выполняет по очереди ВСЕ скрипты предмета, отмеченные autoRun — вызывается
 * из Hooks.on("createItem", ...) в warhammer-dbc.mjs. Последовательно (не
 * Promise.all), чтобы порядок блоков был предсказуем, если один зависит от
 * состояния, оставленного предыдущим.
 */
export async function runAutoScripts(item) {
  for (const entry of getItemScripts(item)) {
    if (entry.autoRun && (entry.code || "").trim()) {
      await runItemScript(item, { scriptId: entry.id });
    }
  }
}
