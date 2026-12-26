import { sendToGM } from "../helpers/gm-socket.mjs";
// module/combat/card-once.mjs
// ════════════════════════════════════════════════════════════════════════
//  Одноразовое действие с карточки чата (wdbc-6rjtc.2/.3): бесплатный
//  переброс Огневой Точки, Хирургия Легиона из меню Очков, «провал → успех»
//  за Очко Бесчестия.
//
//  «Уже сделано» — флаг на самом ChatMessage: виден всем клиентам и
//  переживает перезагрузку. Поставить его может только владелец сообщения;
//  если нажал не автор карточки (ГМ бросил тест с листа игрока), отметку
//  ставит активный ГМ сокетом (action "messageUsedFlag", module/socket-handlers.mjs) —
//  тот же приём, что persistDamageBoost (combat/soulfire.mjs). Пока действие
//  идёт и пока ГМ не записал флаг, держит локальная метка: двойной клик не
//  успевает списать Очко дважды.
// ════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

/** Ключи флагов, которые ГМ ставит по просьбе игрока (белый список сокета). */
export const CARD_ONCE_FLAGS = [
  // Болезни (combat/disease-course.mjs): призыв из трупа Гнили Нургла — раз на карточку;
  // тест заражения с карточки волны/раны — раз на цель (номер кнопки).
  "diseaseSummoned",
  // «Выстрелы в укрытие» (износ укрытий, hooks.mjs): попадания в зону укрытия этой карточки уже нанесены.
  "coverShotsFired",
  // Огнетушитель (combat/extinguisher.mjs): струя с этой карточки атаки уже размещена.
  "extinguisherSprayed",
  // Боец на Ножах (rules/damage-reroll.mjs): урон этой карточки уже переброшен (дальше — новая карточка).
  "damageRerolled",
  // Горжет (combat/attack.mjs::rollGorget): 1d10 на эту карточку атаки уже брошен.
  "gorgetRolled",
  // Пожиратель Боли: бросок (по номеру кнопки носителя) и выбор преимущества; тест выхода из Шока и сердечный приступ.
  ...Array.from({ length: 12 }, (_, i) => `eaterOfPain${i}`), "eaterOfPainChosen", "shockRecoveryRolled", "heartAttackRolled",
  // Темпормортис (combat/tempormortis.mjs): заряд на эту атаку уже потрачен.
  "tempormortisUsed",
  // Трон Хаоса (combat/chaos-throne.mjs): щит уже потрачен на игнорирование эффекта с этой карточки.
  "throneIgnoreUsed",
  // «Хвосты» психосил (combat/psy-tails.mjs): удар Глаза Шторма, рукопашная Электровсплеска, взрыв Громовержца,
  // лечение Вытягивания Жизни, запертая Бичом сила, полудействие Клети, когти после Выжигания Души.
  "psyEyeUsed", "psySurgeUsed", "psyThunderUsed", "psyLeechUsed", "psyScourgeUsed", "psyCageSpareUsed", "psyClawsUsed",
  // …часть 2 (combat/psy-tails-cast.mjs): взрыв Самовозгорания, Пожиратель Пламени, Электропоглощение.
  "psyCombustUsed", "psyFlameUsed", "psyDrainUsed", "psyZoneMoved", "psyZonePlaced", "psyHailUsed", "psyCorpseUsed",
  // «Под контролем» (combat/actor-control-cast.mjs): встречный тест, попытка вырваться, Владычество Лат.
  "controlCardUsed",
  // Отложенный призыв (apps/delayed-summon.mjs): демон с этой карточки уже выпущен.
  "delayedSummonReleased",
  // Залп корабля: погашенные попадания уже сняты со щитов цели (hooks.mjs, .wh-ship-vs-btn).
  "shipShieldsSpent",
  // Моды оружия И-9 (combat/weapon-mod-guard.mjs): Клинколомы и Фонарь с этой карточки Парирования уже потрачены.
  "bladebreakersUsed", "lanternUsed",
  // Моды плазмы И-11 (combat/plasma-heatsink.mjs): Реакция на карточке Перегрева потрачена.
  "heatsinkUsed",
  // Эфирный Накопитель (combat/aetheric-accumulator.mjs): разряд с этой карточки атаки уже был.
  "aethericDischarged",
  ...Array.from({ length: 20 }, (_, i) => `diseaseInfect${i}`),
  // Демоническое Владычество после Призыва (apps/demonic-dominion.mjs): свободное действие брошено.
  "dominionRolled",
  // Лабиринт Трещин / Чёрный Язык (core-9, combat/runic-weaves.mjs): Феномен этой карточки уже заменён.
  "phenReplaced",
  // Карточки порогов Порчи и Cor 100 (core-10, combat/corruption-thresholds.mjs): одно решение на карточку.
  "corCardUsed",
  "curseTestUsed",       // тест проклятья перед расстройством (М3В)
  // Танец Пламени: цель с этой карточки уже выбрана (rules/fire-dance.mjs).
  "fireDanceUsed",
  // Ритуал Связывания Души: встречный тест с карточки ритуала брошен (combat/soul-binding.mjs).
  "soulBindingRolled",
  // Разделение Ужасов: меньшие Ужасы с этой карточки урона уже созданы (combat/horror-split.mjs).
  "horrorSplitDone",
  // Бастион против Тарана, Ас Оператор, Избавление Аркхана (остаток Талантов, 20.11.2026).
  "ramBastionUsed", "aceOperatorUsed", "arkhanUsed",
  // Ас Оператор во встречном Вираже против Тарана — своя метка у каждой стороны (Sahara 584-a-b).
  "aceOperatorUsedRam", "aceOperatorUsedSwerve",
  "tipOfSpearUsed", "mistSaviorSwapped", "infamyFailSuccessUsed", "attackRerolled", "vengeanceFailSuccess", "legionSurgeryUsed",
  // Момент Гладиатора (combat/momentum-card.mjs): +3 Успеха и Провал → Успех — по разу на карточку.
  "momentumSuccess3", "momentumFlip",
  // Повелитель Червей: поддержание Роя за Ход решено (combat/worm-master.mjs, Sahara 584-1d5-r).
  "wormUpkeepDone",
  // Монозависимый: исход ломки решён ГМом (combat/monodevotant.mjs, Sahara 582).
  "monodevotantDone",
  // Трата Очка «Успех» из меню карточки теста (apps/infamy-success.mjs): +Успех дописан в эту карточку.
  "infamySuccessAdded",
  // 1d10 Знаний Веков после траты Очка (apps/knowledge-of-ages.mjs, wdbc-1rno.23).
  "knowledgeOfAgesRolled",
  // Тест «T+0, или Кровотечение» Критического Эффекта (combat/shock-death.mjs::rollBleedingTest, 3-edc4 п.18).
  "bleedTestRolled",
  // Мастерство: автоуспех за Очко (combat/mastery.mjs) и «За Гранью Человека»:
  // оставить первый результат переброса (combat/beyond-human.mjs).
  "masteryAutoSuccessUsed", "beyondHumanKept",
  // «Откатить урон (ГМ)» с карточки аннулированной атаки (combat/damage-undo.mjs, Sahara 596-r13).
  "damageUndone",
  // Последствия провала этой карточки уже сняты (или переданы переброшенной карточке): combat/fear.mjs::revertCardFailure.
  "failUndoSettled",
  // Командир поднимает бойца Запугиванием (combat/commander-rescue.mjs, core-14 п.9): попытка и откат.
  "commanderRescueRolled", "commanderRescueDone",
  // Тралл-Вирд принял Феномен/Прорыв хозяина (combat/thrall-wyrd.mjs, core-12-m п.8).
  "thrallWyrdUsed",
  // Кнопки Критического Эффекта (combat/crit-penalties.mjs, ревью core-14): штрафы и прочие исходы, по номеру кнопки.
  ...Array.from({ length: 12 }, (_, i) => `critPenalty${i}`), ...Array.from({ length: 12 }, (_, i) => `critExtra${i}`),
  // Таланты Стойкости на карточке Критического Эффекта (crit-talents.mjs, shock-death.mjs):
  // Последний Рывок, Не Умирать, Боль — Лишь Иллюзия и тест «смерть от шока».
  "finalPushUsed", "neverDieUsed", "painIllusionUsed", "finalPushApplied",
  // Ключи попыток без итога (runCardOnce с persist:false) флагом не пишутся, но стыковочный тест требует их в списке.
  "finalPushTried", "painTried", "shockDeathRolled",
  // Неостановимый Гнев (Черта Берсерка Кхорна, combat/crit-talents-actions.mjs): попытка, успех и «Смерть игнорирована этим успехом».
  "unstoppableWrathTried", "unstoppableWrathUsed", "unstoppableWrathDeath",
  // Гвозди Мясника (combat/khorne-berserker.mjs): карточка «тест W+10 или Ярость» решена; Подношение Черепов принято.
  "nailsGateResolved", "skullOfferingClaimed",
  // Вырубание: «сбить с ног» с карточки урона при успешном Оглушении (combat/takedown.mjs).
  "takedownKnockdown",
  // Ключевые Силы (Талант Псайканы, combat/psyker-pools.mjs): бесплатная способность Очка Бесчестия — одна на карточку манифестации.
  "signatureFreeUsed",
  // Переброс психотеста Ключевой Силой (combat/psyker-pools.mjs::handlePsyRerollClick): карточка переброшена и заменена.
  "psyRerolled",
  // Порча Варп-Шока прежнего результата при переброске снята (combat/psyker-pools.mjs::returnWarpShock) — один раз на карточку.
  "psyWarpShockReturned",
  // Психический Вампир (Талант Псайканы, combat/psychic-vampire.mjs): одна попытка поглотить душу с карточки урона.
  "vampireUsed",
  // Варп-Замок (Талант Псайканы, combat/warp-lock.mjs): одно «аварийное» применение с карточки Феномена/Прорыва.
  "warpLockUsed",
  // Сердце Холодного Пламени (combat/psychic-gear.mjs): замена Феномена — раз на карточку.
  "coldfireUsed",
  // Холодная Ярость (combat/rage-behavior.mjs::rerollRageExit): переброс неудачной попытки выйти из Ярости — один на карточку.
  "rageExitRerolled",
  // Логис Ясность (combat/logis-phase2.mjs): одна попытка на тест.
  "logisClarityTried",
  // Верхом на Звере (combat/rage-behavior.mjs::rideTheBeast): одна попытка W+0 на выбор цели с карточки-напоминания.
  "ridingBeastTried",
  // Снайпер Ужаса: один тест Intimidate(BS)+0 на попадание (combat/terror-sniper.mjs).
  "terrorSniperRolled",
  // Поколотить (Талант Метания, combat/clobber.mjs): один S-тест цели на попадание метательным.
  "clobberRolled",
  // Хирургическая Точность (Медик, combat/surgical-precision.mjs): один тест Medicae−10 на карточку атаки.
  "surgicalPrecisionUsed",
  // Таланты Пугилиста: свободные действия с карточек Захвата и Пинка (3-eddb) — Швырнуть
  // (Метнуть/Замахнуться — одно действие), обе части Наскока и Пинок с Разворота.
  "slamUsed", "pounceKnockdownUsed", "pounceGrabUsed", "roundhouseUsed",
  // Колдун Рубрики (combat/rubric-sorcerer.mjs): Психическое Эхо — один Голем с карточки манифестации; карточка Регенерации — тест или автоуспех, одно из двух.
  "psychicEchoUsed", "regenerationDone",
  // Тёмный Апостол (combat/dark-apostle.mjs): демон по карточке Мученика (1–3 Успеха) выбран ГМом; Смертный Инструмент — один ответ Богов на карточку.
  "martyrDemonPicked", "mortalInstrumentUsed",
  // Саботаж (Талант Разбойника, combat/sabotage.mjs): Клин/отключение оружия цели с карточки удара.
  "sabotageApplied",
  // Разрубить (Талант «Рукопашных», combat/cleave.mjs): одна свободная атака с карточки урона.
  "cleaveUsed",
  // Подрезать Сухожилья (Талант «Рукопашных», combat/hamstring.mjs): один встречный тест с карточки урона.
  "hamstringUsed",
  // Жнец (Талант «Рукопашных», combat/reaper-chain.mjs): один переход к следующей цели с карточки урона.
  "reaperUsed",
  // Трофей (Мастер Казней, combat/trophy-kill.mjs): одно решение ГМа о начислении Очков Трофеев с карточки убийства.
  "trophyAwarded",
  // Трофеи Приговора (Талант Мастера Казней, combat/trophy-kill.mjs): один возврат Очка с карточки убийства.
  "trophyJudgementUsed",
  // Рисовка (Талант «Рукопашных», combat/show-off.mjs): одна свободная атака по цели с её карточки победы.
  "showOffAttackUsed",
  // Упорство (Талант «Рукопашных», combat/tenacity.mjs): один повтор атаки с карточки.
  "tenacityUsed",
  // Казнь (Черта Мастера Казней, combat/execution.mjs): одна дополнительная атака с карточки.
  "executionUsed",
  // Окончательная Казнь (combat/final-execution.mjs): Страх (2) на 1 Раунд — один раз на карточку-запрос.
  "finalExecutionFearGranted",
  // Сцепление Клинков (Талант «Рукопашных», combat/blade-binding.mjs): один встречный тест с карточки Парирования.
  "bladeBindingUsed",
  // Пересилить (Талант Берсерка, combat/overpower.mjs): один встречный тест с карточки Парирования.
  "overpowerUsed",
  // Яростный Штурм (Талант Берсерка, combat/furious-assault.mjs): одна дополнительная атака за Реакцию с карточки.
  "furiousAssaultUsed",
  // Один Из Нас Падёт (Талант Берсерка, combat/one-will-go-down.mjs): итог удара (Усталость) подводится один раз на карточку.
  "oneWillGoDownSettled",
  // Тяжёлый Хук, Направляющий Удар, Удар с Коленом (Таланты Пугилиста, combat/pugilist-strikes.mjs): раз на атаку / карточку.
  "haymakerUsed", "goadingPressUsed", "kneeStrikeUsed",
  // Вуаль Лжи (hooks.mjs, .wh-veil-proxy-btn): одна прокси-личность с карточки пытки.
  "veilProxyUsed",
  // Танец Боли (hooks.mjs, .wh-char-dmg-btn в блоке .wh-dance-of-pain): один урон в A с карточки.
  "danceOfPainUsed",
  // Ложный Натиск (hooks.mjs, .wh-false-advance-btn): один Финт или Давление с карточки Движения.
  "falseAdvanceUsed",
  // Гренадер (Талант Метания, combat/grenadier.mjs): «уменьшить смещение» и «перебросить направление» — по разу на карточку.
  "grenadierReduceUsed", "grenadierRerollUsed",
  // Пируэт против Тарана (combat/opposed-contest.mjs::resolveRamPirouette): один бросок на карточку Тарана.
  "ramPirouetteUsed",
  // Переброс проваленного Уклонения/Парирования — кнопкой Черты/Таланта или за Очко (combat/defence-reroll.mjs).
  "defenceRerolled",
  // Непослушный скакун: тест удержания в седле с карточки урона скакуна — по разу на всадника
  // (строка = номер, combat/damage.mjs::unrulySaddleKey).
  ...Array.from({ length: 4 }, (_, i) => `unrulySaddle${i}`),
  // Снайпер Ужаса: тест Подавления каждого врага из карточки — по разу на врага (строка карточки = номер,
  // combat/terror-sniper.mjs::terrorSuppressKey; врагов больше TERROR_SUPPRESS_ROWS остаются без общей отметки).
  ...Array.from({ length: 20 }, (_, i) => `terrorSuppress${i}`),
  // Лазерный Прицел (combat/laser-sight.mjs): тест Внимательности−10 каждого врага с шёпота ГМу — по разу на
  // строку (laserSpot0…19, combat/laser-sight.mjs::laserSpotKey). Шёпот пишет клиент стрелка; отметку ставит нажавший его ГМ.
  ...Array.from({ length: 20 }, (_, i) => `laserSpot${i}`),
  // Поле ЭМИ с карточки уже оставлено на карте (regions/haywire-zone.mjs).
  "haywireFieldPlaced",
  // Дуга: сколько дуг этой карточки отработано (rules/arc-extra.mjs, пачка Г п.12).
  ...Array.from({ length: 20 }, (_, i) => `arcUsed${i}`)];

const local = new Set();
const localKey = (message, key) => `${message?.id}:${key}`;

/** Действие с этой карточки уже сделано (флагом или только что на этом клиенте). */
export function cardOnceUsed(message, key) {
  return !!message?.getFlag?.(NS, key) || local.has(localKey(message, key));
}

/** Снять отметку (Штиль вернул бесплатное Очко): локальную метку убираем всегда, флаг — если он на сообщении. */
export async function unmarkCardOnce(message, key) {
  local.delete(localKey(message, key));
  if (message?.getFlag?.(NS, key) && message.isOwner) await message.setFlag(NS, key, false);
}

/** Пометить карточку: своё сообщение — сами, чужое — через активного ГМа. */
export async function markCardOnce(message, key) {
  local.add(localKey(message, key));
  if (message.isOwner) return message.setFlag(NS, key, true);
  sendToGM("messageUsedFlag", { messageId: message.id, key });
}

/**
 * Выполнить `run` один раз на карточку. Порядок: уже сделано? → есть кому
 * поставить отметку? → действие → отметка. Проверка и локальная метка стоят
 * до первого await — второй клик, пришедший, пока первый ещё тратит Очко,
 * отбивается.
 * @param {ChatMessage} message
 * @param {string} key один из CARD_ONCE_FLAGS
 * @param {() => Promise<boolean>} run true — действие состоялось
 * @param {string} [usedWarning]
 * @returns {Promise<boolean>} состоялось ли действие
 */
export async function runCardOnce(message, key, run, usedWarning = "С этой карточки это уже сделано.", { persist = true } = {}) {
  if (cardOnceUsed(message, key)) { ui.notifications?.warn(usedWarning); return false; }
  if (!message.isOwner && !game.users?.activeGM) {
    ui.notifications?.warn("Карточка не ваша, а МИ нет в игре — отметить её некому, действие не выполнено.");
    return false;
  }
  const k = localKey(message, key);
  local.add(k);
  let done = false;
  try { done = !!(await run()); }
  finally { if (!done) local.delete(k); }
  // persist:false — отметка только на этом клиенте: флаг на сообщении перерисовал бы карточку у всех и
  // снова включил бы уже нажатые кнопки эффектов (они гаснут лишь в DOM) — см. combat/crit-talents.mjs.
  if (done && persist) await markCardOnce(message, key);
  return done;
}
