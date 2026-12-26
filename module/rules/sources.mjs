// module/rules/sources.mjs
//
// РЕГИСТРАЦИИ источников правил. Источник — функция (actor, ctx) => массив
// правил. Добавить книгу означает зарегистрировать источник здесь и положить
// данные; ядро при этом не меняется.
//
// Само хранилище живёт отдельно, в rules/source-registry.mjs, и намеренно не
// импортирует ничего: этот файл тянет всю библиотеку правил и все подсистемы,
// и пока сборка правил (collect.mjs) ходила за списком источников СЮДА, ни один
// из них не мог спросить у актора возможность — круг замыкался и подвешивал
// загрузку модулей (wdbc-795h). Три функции реестра реэкспортируются ниже:
// их импортируют отсюда три с лишним десятка файлов.

import { escalationPenalty, escalationDay } from "./disease-escalation.mjs";
import { imperativeRules } from "./imperative-effects.mjs";
import { cellularControlRules } from "./cellular-control.mjs";
import { ASTARTES_RULES } from "./library/astartes.mjs";
import { monodevotantRules } from "./monodevotant.mjs";
import { OGRYN_RULES, OGRYN_TRAIT_RULES } from "./library/ogryn.mjs";
import { REPLICANT_RULES } from "./library/replicant.mjs";
import { serumHookRules } from "./replicant.mjs";
import { NAGA_RULES } from "./library/naga.mjs";
import { EXODITE_RULES, DRUKHARI_RULES, AZURIANE_RULES, HARLEQUIN_RULES, YNNARI_RULES,
         HALF_ELDAR_RULES } from "./library/aeldari.mjs";
import { HOMEWORLD_BY_KEY } from "../constants/homeworlds.mjs";
import { isFeatureEnabled } from "../constants/features.mjs";
import { CORE_RULES } from "./library/core.mjs";
import { NULL_ZONE_RULES } from "./library/null-zones.mjs";
import { BONELESS_RULES } from "./library/boneless.mjs";
import { SKITARII_RULES } from "./library/skitarii.mjs";
import { BALEFUL_DIRGE_RULES } from "./library/baleful-dirge.mjs";
import { YIGORI_RULES } from "./library/yigori.mjs";
import { LEGION_CULTURE_RULES } from "./library/legion-cultures.mjs";
import { CONDITION_RULES } from "./library/conditions.mjs";
import { rulesFromItemMechanics, opposedTargetRerollRules } from "./item-rules.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { psyFieldRules } from "./psy-fields.mjs";
import { psyArmsRules } from "./psy-arms.mjs";
import { psyBodyRules } from "./psy-body.mjs";
import { psyCreatureRules } from "./psy-creatures.mjs";
import { isDreadnoughtPilot, DREADNOUGHT_PILOT_FLAG,
         SARCOPHAGUS, sarcophagusFlags } from "./dreadnought.mjs";
import { PATRON_RULES } from "./library/patronage.mjs";
import { BEASTMAN_SHAMAN_RULES } from "./library/beastman-shaman.mjs";
import { addictionPenaltyRules } from "./addiction.mjs";
import { withdrawalRulesOf } from "./drug-withdrawal.mjs";
import { drugTestModRules } from "./drug-effects.mjs";
import { SYNESTHESIA_RULES } from "./library/synesthesia.mjs";
import { TARGET_SOCIAL_TALENT_RULES } from "./library/target-social-talents.mjs";
import { situationalRules } from "./situational.mjs";
import { psychicSustainTargetRules } from "./psychic-sustain-target.mjs";
import { pathRulesFor } from "./library/paths.mjs";
import { hatredRules } from "./hatred.mjs";
import { sharedConsciousnessRules } from "./kenetai-talents.mjs";
import { possessionWeaponGiftRules } from "./possession-weapon-gifts.mjs";
import { rageRules } from "./rage.mjs";
import { cogitorAccelRules, cogitorPactRules } from "./cogitor-accel.mjs";
import { possessionSwapRules } from "./twin-spirit.mjs";
import { brotherhoodArmRules } from "./brotherhood-arms.mjs";
import { socialTalentRules } from "./social-talents.mjs";
import { awarenessTalentRules, awarenessLightRules } from "./awareness-talents.mjs";
import { situationalSocialRules } from "./situational-social-talents.mjs";
import { resilienceTalentRules } from "./resilience-talents.mjs";
import { leadershipTalentRules } from "./leadership-talents.mjs";
import { occultistTalentRules } from "./occultist-talents.mjs";
import { requisitionTalentRules } from "./requisition-talents.mjs";
import { commandSubstitutionRules } from "./command-substitution.mjs";
import { legacyWrathRules, legacyExcessRules, legacyGuardianRules, legacyBloodPsychicRules, legacyInstinctiveDisarmRules, legacyDistractingCharSwapRules, legacyQuietAwarenessRules } from "./legacy-weapon.mjs";
import { devourerPermanentRules } from "./devourer-of-knowledge.mjs";
import { gallerpoxPoisonPenaltyActive } from "./prophet-of-gallerpox.mjs";
import { healMistrustRules } from "./warp-touched.mjs";
import { woundAuraRules } from "./wound-in-reality.mjs";
import { owlFeatherSenseRules } from "./runic-weave.mjs";
import { daemonHeldRules, daemonAurasOf, daemonAuraRules } from "./daemon-weapon-props.mjs";
import { seraphRules } from "./maglev.mjs";
import { shieldStealthRules } from "./shield-stealth.mjs";
import { noiseMarineRules } from "./noise-marine.mjs";
import { tipOfSpearRules } from "./tip-of-spear.mjs";
import { khorneBerserkerRules, temperedRules } from "./khorne-berserker.mjs";
import { darkApostleRules } from "./dark-apostle.mjs";
import { mech2Rules } from "./mech2-sources.mjs";
import { vitkisRules } from "./vitkis-talents.mjs";
import { logisRules } from "./logis-phase2.mjs";
import { gladiatorRules } from "./gladiator-arena.mjs";
import { hiddenPatternsRules } from "./raven-talents.mjs";
import { dreadFormAttackRules, revenantOwnRules } from "./revenant.mjs";
import { astartesEliteRules } from "./astartes-elite-rules.mjs";
import { registerRuleSource } from "./source-registry.mjs";
import { terrorGroundRitualBonus } from "./terror-ground.mjs";
import { diseaseSymptomRules } from "./disease-symptoms.mjs";
import { strainRules } from "./blossom-strains.mjs";
import { bloodWarpHexRules } from "./blood-replacement.mjs";
import { techZoneWeaponRules } from "./tech-zone-weapons.mjs";
import { attackedModRules, attackedModsOf } from "./attacked-mods.mjs";
import { infrasongOf, infrasongRules } from "./infrasong.mjs";
import { tokenDocDistance, tokenRelationship } from "./token-distance.mjs";
import { mechFormulaTotalSafe, mechItemRollData } from "./mech-formula.mjs";
import { activeImperativeBonuses } from "./imperative.mjs";
import { infoVigilRules } from "./noosphere-scan.mjs";
import { phantasmCoversNow, phantasmMoraleRules } from "./phantasm-field.mjs";
import { sealNameBonus } from "./daemon-bane-mods.mjs";
import { powerAuraOf, powerAuraRules } from "./gear-power-aura.mjs";
import { bellsHeard, bellMoraleRules } from "./lost-hope-bell.mjs";
import { cruelSunOver, cruelSunMoraleRules, sceneActorsNow } from "./cruel-sun.mjs";
import { SIGNUM_TARGET_FLAG, signumBonusFor, signumRules, hasRetinalDisplay } from "./signum.mjs";
import { NIGHTMARESCOPE_FLAG, nightmarescopeRules } from "./psychic-gear.mjs";
import { toolAuraRules } from "./tool-auras.mjs";
import { apothecarionRules } from "./apothecarion.mjs";
import { slowingHold, tempormortisRules, TEMPORMORTIS_HOLD_FLAG } from "./tempormortis.mjs";
import { asphyxRules } from "./ammo-hit.mjs";

export { registerRuleSource, getRuleSources, clearRuleSources } from "./source-registry.mjs";

/**
 * Ключ Происхождения лежит на предмете-носителе, а не в system актора. Тип
 * предмета и ключ подсистемы в коде остались прежними («homeworld»,
 * «homeworlds»), в интерфейсе подсистема называется «Происхождения».
 */
const hwKey = actor =>
  [...(actor?.items ?? [])].find(i => i?.type === "homeworld")?.system?.key ?? "";

// Правила основной книги приходят каждому актору: они не привязаны ни к расе,
// ни к Происхождению, а отбираются по условию `when`. Так живёт «Проворный» —
// Черта нескольких рас, штраф от которой достаётся не носителю, а атакующему.
// Правила Черт Огрина (BONE-Head) идут вместе с ними: отбор по Черте, а не по
// расе — Черту получает и Миньон с комплексной Чертой «Огрин» (library/ogryn.mjs).
const CORE_AND_TRAIT_RULES = [...CORE_RULES, ...OGRYN_TRAIT_RULES];
registerRuleSource("core", () => CORE_AND_TRAIT_RULES);

// Пустота Парии (library/null-zones.mjs): штрафы псайкерам/демонам в ауре и
// социальные штрафы самого Парии — отбор по условию when, как у «core».
registerRuleSource("nullZones", () => NULL_ZONE_RULES);

// Бескостный в аморфной форме (library/boneless.mjs, wdbc-1rno.9) — отбор по when.
registerRuleSource("boneless", () => BONELESS_RULES);

// Перегрузка Модулями Скитарии (library/skitarii.mjs) — отбор по условию when.
registerRuleSource("skitarii", () => SKITARII_RULES);

// Мрачный Плач (library/baleful-dirge.mjs) — штраф по метке на слушателе.
registerRuleSource("balefulDirge", () => BALEFUL_DIRGE_RULES);

// Черты Йигори с условием по цели броска (Angel Hunters) — отбор по Черте в
// when, как у «nullZones»: см. library/yigori.mjs.
registerRuleSource("yigori", () => YIGORI_RULES);
// Перебросы Культур Легионов (core-11 п.4.2): отбор — условие `culture` в when.
registerRuleSource("legionCulture", () => LEGION_CULTURE_RULES);

// Ситуативные штрафы состояния тела и снаряжения (wdbc-n17t): Усталость,
// Марш, снятый шлем, выключенная силовая броня, Перевес инвентаря. Числа
// зависят от состояния актора и от того, чем именно он сейчас бросает,
// поэтому источник — функция от (актор, контекст), как у Зависимости, а не
// готовый список записей. См. module/rules/situational.mjs.
registerRuleSource("situational", (a, ctx) => situationalRules(a, ctx));

// Инфо Бдение в Процессах (core стр. 384): Преимущество на тесты Ноосферного
// Сканирования — область nooscan (rules/noosphere-scan.mjs).
registerRuleSource("infoVigil", actor => infoVigilRules(actor));

// «Храм Ужаса» Братства Ночи (rules/terror-ground.mjs): ритуал на созданной
// ужасающей местности — +3 за каждый Успех её создания, пока не вышел срок.
registerRuleSource("terrorGround", actor => {
  const bonus = terrorGroundRitualBonus(actor?.getFlag?.("warhammer-dbc", "terrorGround"),
    Number(globalThis.game?.time?.worldTime) || 0, globalThis.canvas?.scene?.id ?? "");
  return bonus > 0 ? [{ id: "legion.culture.brotherhoodNight.terrorGround", label: "Храм Ужаса: ритуал на ужасающей местности", when: {},
    effects: [{ kind: "rollBonus", target: "ritual", value: bonus, auto: true, label: `🕯 Храм Ужаса +${bonus}` }] }] : [];
});

// Штаммы Цветения (rules/blossom-strains.mjs): штрафы больному, бонусы покровителю Нургла.
registerRuleSource("blossomStrains", actor => strainRules(actor, isItemActive));

// Симптомы болезней на тестах (rules/disease-symptoms.mjs): Мемовирус, Вирус Облитератора.
registerRuleSource("diseaseSymptoms", actor => {
  const now = Number(globalThis.game?.time?.worldTime) || 0;
  const items = [...(actor?.items ?? [])];
  const anyFused = items.some(i => i?.type === "weapon" && i.getFlag?.("warhammer-dbc", "oblFused"));
  return items.filter(i => i?.type === "disease" && i.system?.active && isItemActive(i))
    .flatMap(i => diseaseSymptomRules(i, now, { anyFused }));
});

// Нарастающая болезнь (Чума Разрушения, rules/disease-escalation.mjs): «каждый
// день +20 штрафа (накопительно) на все действия» — живой запрос по Календарю.
registerRuleSource("diseaseEscalation", actor => {
  const now = Number(globalThis.game?.time?.worldTime) || 0;
  // isItemActive — Метка Нургла гасит болезнь: штраф не растёт, пока часы стоят (ревью).
  return [...(actor?.items ?? [])].filter(i => i?.type === "disease" && i.system?.active && isItemActive(i))
    .map(i => ({ item: i, pen: escalationPenalty(i.system, now) })).filter(x => x.pen < 0)
    .map(({ item, pen }) => ({ id: `disease.escalation.${item.id ?? item.name}`, label: `${item.name}: день ${escalationDay(item.system, now)}`, when: {},
      effects: [{ kind: "rollBonus", target: "all", value: pen, auto: true, label: `🦠 ${item.name}` }] }));
});

// Штрафы книжных Состояний (wdbc-r5o7) — та же логика: правило не привязано
// ни к расе, ни к предмету, отбор целиком по `when.hasCondition`/
// `when.targetHasCondition`.
registerRuleSource("conditions", () => CONDITION_RULES);

// Машинная часть расовых Черт остаётся кодом (этап 3 плана): в данные уехало
// описание расы, а не её правила.
//
// Друкхари зарегистрирован под всеми четырьмя историческими значениями
// system.race (сама раса плюс три её субрасы) — см. комментарий у
// DRUKHARI_RULES в library/aeldari.mjs.
const RACE_RULES = {
  astartes: ASTARTES_RULES,
  // Огрин (wdbc-flai): признак сложения под огринское оружие — без него
  // расчёт rules/ogryn-fit.mjs штрафовал бы Огрина за его же дубину.
  ogryn: OGRYN_RULES,
  // Репликант (сверка главы I): Предел Крит. Провала тестов I — Гипно-Шрамы.
  replicant: REPLICANT_RULES,
  // Нага: штраф Безграничного Тщеславия к общению со змееподобными.
  naga: NAGA_RULES,
  exodite: EXODITE_RULES,
  drukhari: DRUKHARI_RULES,
  truebornDrukhari: DRUKHARI_RULES,
  mandrake: DRUKHARI_RULES,
  wrack: DRUKHARI_RULES,
  azuriane: AZURIANE_RULES,
  harlequin: HARLEQUIN_RULES,
  ynnari: YNNARI_RULES,
  halfEldar: HALF_ELDAR_RULES
};

registerRuleSource("race", a => RACE_RULES[a?.system?.race] ?? []);

// Serum Hook / Крючок Сывороток (Репликант): пока сыворотка просрочена, урон в
// S и T не восстанавливается отдыхом — правило живёт от времени мира, как
// Зависимость, и отбирается по Черте, а не по расе. См. rules/replicant.mjs.
registerRuleSource("serumHook", a =>
  serumHookRules(a, (typeof game !== "undefined" ? game.time?.worldTime : null) ?? 0));

// Пути Азуриан (system.paths) — восьмой источник, wdbc-4e60. Пути хранятся
// полем актора и предметами не являются, поэтому ни один предмет не мог выдать
// «у меня Путь Воина уровня Следующий»: из 120 описанных градаций система
// считала сама лишь дюжину пассивных чисел, остальное держал в голове ГМ.
// См. library/paths.mjs — там и общие правила групп, и сбор правил
// достигнутых градаций.
registerRuleSource("paths", a => pathRulesFor(a));

// Правила по Покровительству Бога (system.patronGod) — см. library/patronage.mjs.
registerRuleSource("patron", a => PATRON_RULES[a?.system?.patronGod] ?? []);

// Выключенная подсистема убирает свои правила из сборки: иначе выключатель
// «Происхождения» гасил бы галочки в диалоге броска, а правила Происхождения
// продолжали действовать. Вне Foundry isFeatureEnabled отдаёт значение по
// умолчанию, поэтому реестр по-прежнему запускается в тестах.
registerRuleSource("homeworld", a =>
  isFeatureEnabled("homeworlds") ? (HOMEWORLD_BY_KEY[hwKey(a)]?.rules ?? []) : []);

// Предметы актора: записи Конструктора, которые живут В МОМЕНТ БРОСКА, а не при
// получении предмета (первая такая — «Переброс» Локусов Герольдов). Активность
// источника спрашивается у общего рубильника isItemActive: выключенный Локус,
// снятое оружие и вынутый имплант правил не дают — ровно так же, как не дают
// эффектов. См. module/rules/item-rules.mjs.
registerRuleSource("items", a => rulesFromItemMechanics(a?.items ?? [], isItemActive, a));
// Черты, выданные аурами и зонами психосил (rules/psy-fields.mjs).
registerRuleSource("psyFields", a => psyFieldRules(a?.items ?? []));
// Точность, Сверхъестественное Чутьё, Точный Телекинез — пока поддерживаются (rules/psy-arms.mjs).
registerRuleSource("psyArms", a => psyArmsRules(a));
registerRuleSource("psyBody", a => psyBodyRules(a));
registerRuleSource("psyCreatures", a => psyCreatureRules(a));

// Уравнитель/The Equalizer (wdbc-1rno, Дар Нургла): переброс, навязанный
// МНЕ противником с более высокой БАЗОВОЙ Характеристикой — запись живёт на
// защищающемся (ctx.targetActor), источник "items" выше её не видит, потому
// что читает только собственные предметы актора-бросающего. См. заголовок
// item-rules.mjs::opposedTargetRerollRules.
registerRuleSource("opposedTarget", (a, ctx) => opposedTargetRerollRules(a, ctx, isItemActive));

// Adjutant/Адъютант (wdbc-sk8s) даёт способность не себе, а своему
// Командиру — cross-actor проверка вне владельца Таланта, тем же приёмом,
// что источник «dreadnought» ниже. Вне игры (тесты ядра) game.actors нет —
// источник молчит, как и остальные Foundry-зависимые источники здесь.
//
// Avatar of Slaughter/Аватар Резни (wdbc-sk8s) — раньше был здесь отдельным
// источником "avatarOfSlaughter" со статичным when (читает метку на самом
// акторе, rules/predicates.mjs::avatarOfSlaughterOnBerserker, без cross-actor
// обхода). Перенесён в library/core.mjs → источник "core" (wdbc-shr,
// находка 1): отдельный источник ради одного статического правила не нужен,
// когда "core" уже отдаёт такие оптом.

// Hex-Marked Prey/Проклятая Метка (wdbc-xxb7) — то же статичное when по
// предикату (rules/predicates.mjs::hexMarkedPreyAllyBonus), которое само
// читает cross-actor метку через ctx.targetActor.
registerRuleSource("beastmanShaman", () => BEASTMAN_SHAMAN_RULES);
// Synesthesia/Синэстезия (wdbc-1rno) — та же схема: статичное правило читает
// цель ТЕКУЩЕГО теста (targetHasTrait, теперь живой и на обычных тестах
// Навыка, не только атаках), не источник-владелец Мутации.
registerRuleSource("synesthesia", () => SYNESTHESIA_RULES);
// Мимик и Непримечательный (Разобрать b73dj) — штраф чужому тесту против носителя, тем же приёмом.
registerRuleSource("targetSocialTalents", () => TARGET_SOCIAL_TALENT_RULES);

// Hatred/Ненависть (wdbc-1rno, 12.09.2026) — первый реальный потребитель
// инфраструктуры целей Таланта (talent-targets.mjs): +10 рукопашная атака и
// переброс встречного социального теста против цели, которую персонаж
// выбрал Ненавистной при получении Таланта. См. заголовок rules/hatred.mjs.
registerRuleSource("hatred", (a, ctx) => hatredRules(a, ctx));

// Общее Сознание (Кенетаи): +2/+5 к тестам WS за каждого связанного союзника в радиусе — rules/kenetai-talents.mjs.
registerRuleSource("sharedConsciousness", a => sharedConsciousnessRules(a));

// Дары Одержимого для оружия (Разобрать m9zer): атака слитым оружием в Проявлении
// получает Reinforced и свойства Даров-усилителей — rules/possession-weapon-gifts.mjs.
registerRuleSource("possessionWeaponGifts", (a, ctx) => possessionWeaponGiftRules(a, ctx));

// Ярость / Frenzy (Берсерк, Sahara 3-861e): −20 на тесты BS, I и F, пока
// system.inRage. Читает СОСТОЯНИЕ, а не Талант — Ярость приходит и от
// Кхорнгора, галлюциногенов, Иконы Богохульства. Остальные числа Ярости
// (+10 WS/S/W, Усталость, Оглушение, Мораль) считаются в своих местах — см.
// заголовок rules/rage.mjs.
registerRuleSource("rage", a => rageRules(a));
// Ускорение мысли Когитора (595-r8): −X на действия до конца Хода (rules/cogitor-accel.mjs).
registerRuleSource("cogitorAccel", (a, ctx) => [...cogitorAccelRules(a, ctx), ...cogitorPactRules(a, ctx)]);
// Двойной Дух: подмена WS/BS характеристикой демона (597-r0, rules/twin-spirit.mjs).
registerRuleSource("possessionSwap", (a, ctx) => possessionSwapRules(a, ctx));
// Дар «Братство»: галочка «рукой демона» — WS/BS/S/A демона (rules/brotherhood-arms.mjs).
registerRuleSource("brotherhoodArm", (a, ctx) => brotherhoodArmRules(a, ctx));

// Peer/Связи, Good Reputation/Хорошая Репутация, Enemy/Враг (глава 3,
// «Социальные», Sahara peer-ancient-warrior-… ч. «а» и 3-5e84): +10 / +10 /
// −10×Уровень на социальные тесты против группы из talent.system.targets —
// тот же приём, что Hatred выше. См. заголовок rules/social-talents.mjs.
registerRuleSource("socialTalents", (a, ctx) => socialTalentRules(a, ctx));

// Таланты Внимательности (глава 3, сверка 17.10.2026): галочки Усиленных
// Чувств, Дегустатора, Воролова, Службы Безопасности и Аналитического Взгляда,
// штраф Ослепления вдвое у Боя Вслепую. См. заголовок rules/awareness-talents.mjs.
registerRuleSource("awarenessTalents", (a, ctx) => awarenessTalentRules(a, ctx));
registerRuleSource("awarenessLight", (a, ctx) => awarenessLightRules(a, ctx));

// Лицо в Толпе (F вместо A в толпе), Жалкие Слабаки (±10 против слабых) и
// −30 Идолопоклонника — галочки в окне теста, условие решает стол
// (Sahara 3-5e84 / 3-scope, 24.10.2026). См. заголовок rules/situational-social-talents.mjs.
registerRuleSource("situationalSocialTalents", (a, ctx) => situationalSocialRules(a, ctx));

// Таланты Стойкости (глава 3, сверка 18.10.2026): +10 Сопротивления на тесты
// своей специализации (Страх, Яд, Психосилы, Оглушение) и +10 Декаданса на тесты
// Зависимости. См. заголовок rules/resilience-talents.mjs.
registerRuleSource("resilienceTalents", (a, ctx) => resilienceTalentRules(a, ctx));

// Таланты Лидерства (глава 3, повторная разведка 19.10.2026 — Sahara 3-ac78
// ошибочно считала подсистему Команд/Слаженности неисследованной): Rancor,
// Eloquence — бонусы на Команду; Iron Discipline — cross-actor переброс
// Морали подчинённым (allActors нужен только ему — game.actors вне игры
// нет, возвращает []). См. заголовок rules/leadership-talents.mjs.
registerRuleSource("leadershipTalents", (a, ctx) =>
  leadershipTalentRules(a, ctx, typeof game !== "undefined" ? game.actors ?? [] : []));

// Таланты Оккультиста (перепроверка Sahara 3-2a39, 19.10.2026): Glorious
// Purpose (Inf вместо W/F против демона в демоническом оружии) и половина
// Infernal Master (Forbidden Lore(Daemons)(W) вместо Command против демона)
// — тем же rollBonus-приёмом разницы итогов, что Living Legend выше. См.
// заголовок rules/occultist-talents.mjs.
registerRuleSource("occultistTalents", (a, ctx) => occultistTalentRules(a, ctx));

// Тест «Реквизиция» («Достать снаряжение», apps/requisition.mjs): галочки
// Чрезмерного Богатства, Сети Контактов (F вместо Inf), Дела Фактотума и
// авто-бонус Повелителя Войны; те же Богатство и Повелитель Войны — галочками
// на тесте Commerce. Снижение Редкости Талантами считает rules/requisition.mjs
// ДО таблицы, не здесь. См. заголовок rules/requisition-talents.mjs.
registerRuleSource("requisitionTalents", (a, ctx) => requisitionTalentRules(a, ctx));

// Подмена Командования — Living Legend (Inf вместо F) и Infernal Master
// (Forbidden Lore(Daemons)(W) вместо Command) конкурируют за один навык;
// выбор лучшей из двух — отдельный источник, не сумма двух rollBonus на
// skill:command (фикс 19.10.2026, независимое ревью). См. заголовок
// rules/command-substitution.mjs.
registerRuleSource("commandSubstitution", (a, ctx) => commandSubstitutionRules(a, ctx));

// Наследие Ярости/Rage, Оружие Наследия (wdbc-1rno.35, стр. 427): штраф −10
// на I/P, пока экипировано Оружие Наследия с этой Историей. См. заголовок
// rules/legacy-weapon.mjs::legacyWrathRules.
registerRuleSource("legacyWrath", a => legacyWrathRules(a));

// Наследие Излишеств, Оружие Наследия (wdbc-1rno.35, стр. 427): опциональная
// +10 на тесты выбранной Характеристики, пока Оружие Наследия экипировано.
// См. заголовок rules/legacy-weapon.mjs::legacyExcessRules.
registerRuleSource("legacyExcess", a => legacyExcessRules(a));

// Защитник, Оружие Наследия (wdbc-1rno.35, стр. 428): −30 отмеченному
// стрелком на атаки по нему до начала его следующего Хода. См. заголовок
// rules/legacy-weapon.mjs::legacyGuardianRules.
registerRuleSource("legacyGuardian", () => legacyGuardianRules());

// Острие Копья (Талант Герольда, Разобрать stnbt): переброс атаки/Парирования, выданный
// Герольдом соратникам по рукопашной до начала его следующего Хода. См. rules/tip-of-spear.mjs.
registerRuleSource("tipOfSpear", a => tipOfSpearRules(a));

// Наследие Крови, Оружие Наследия (wdbc-1rno.35, стр. 427): +10 на встречный
// тест против психической угрозы (психосилы/выжигание души — 2 из 4
// категорий). См. заголовок rules/legacy-weapon.mjs::legacyBloodPsychicRules.
registerRuleSource("legacyBloodPsychic", a => legacyBloodPsychicRules(a));
// Взрыв Варпа Замены Крови (597-r6): −5 за каждое попадание к тестам против психосил.
registerRuleSource("bloodWarpHex", a => bloodWarpHexRules(a));

// Инстинктивное, Оружие Наследия (wdbc-1rno.35/versatile 1-2, стр. 428):
// нельзя быть обезоруженным, пока экипировано. См. заголовок rules/
// legacy-weapon.mjs::legacyInstinctiveDisarmRules.
registerRuleSource("legacyInstinctiveDisarm", a => legacyInstinctiveDisarmRules(a));

// Отвлекающее, Оружие Наследия (wdbc-1rno.35/skilled 3-4, стр. 427),
// рукопашная ветка: Charm(Fel)/Int вместо WS при Финте. См. заголовок
// rules/legacy-weapon.mjs::legacyDistractingCharSwapRules.
registerRuleSource("legacyDistractingCharSwap", a => legacyDistractingCharSwapRules(a));

// Тихое, Оружие Наследия (wdbc-1rno.35/skilled 1-2, стр. 427): тест на
// Внимательность с целью — носителем этого оружия — получает −30. Обратное
// направление (проверяет СНАРЯЖЕНИЕ ЦЕЛИ, не роллящего), см. заголовок
// rules/legacy-weapon.mjs::legacyQuietAwarenessRules.
registerRuleSource("legacyQuietAwareness", (a, ctx) => legacyQuietAwarenessRules(a, ctx));

// Devourer of Knowledge/Пожиратель Знаний (wdbc-1rno, Тзинч) — Навыки,
// украденные ПЕРМАНЕНТНО (9 дней подряд), считаются «Дружественными» для
// цены Продвижения — динамический список по флагу, не статичная запись.
registerRuleSource("devourerOfKnowledge", a => devourerPermanentRules(a));

// Adjutant/Адъютант регистрирует себя САМ, в module/rules/adjutant.mjs, и
// отсюда намеренно не импортируется (wdbc-795h). Причина в графе импортов:
// Адъютант — единственный источник, которому нужно спросить у актора
// возможность (hasAbility → hasRuleFlag → collect.mjs → sюда), и статический
// импорт отсюда замыкал круг, подвешивая загрузку модулей насмерть.

// Зависимость (wdbc-5inv) — штраф −10 к тестам Навыков, пока не утолена.
// Считается по времени (game.time.worldTime), не по when: правило действует
// каждый бросок, пока предмет не даст isAddictionUnsatisfied === false.
registerRuleSource("addiction", a => addictionPenaltyRules(a));

// Зависимость от НАРКОТИКА (wdbc-gyqf2): штраф системного препарата, пока доза
// просрочена на частоту приёма. Состояние — флаг актора drugWithdrawal,
// ведёт его combat/drug-withdrawal.mjs; сам файл-источник — лист графа (только
// константы календаря), поэтому круга через sources.mjs не замыкает.
registerRuleSource("drugWithdrawal", a =>
  withdrawalRulesOf(a, (typeof game !== "undefined" ? game.time?.worldTime : null) ?? 0));

// Действующий препарат «+X на тесты» (сверка core, пачка 4): Потрошитель «+30 на
// все тесты A и P (не бонус к самим Характеристикам)», пост-эффект Мортиса «–20
// на все тесты W». Не правка Характеристики — Бонусы (A.b, T.b) не меняются.
registerRuleSource("drugActive", a => drugTestModRules(a?.items));

// Императив на цели (core-7 п.6): Защитник/Завоеватель — ±30 к тестам BS/WS,
// пока держится носитель Императива (rules/imperative-effects.mjs).
registerRuleSource("imperative", a => imperativeRules(a));

// Клеточный Контроль (стр. 332): выбранные при касте эффекты — возможности, пока сила
// поддерживается (rules/cellular-control.mjs, флаг cellularChoice на силе).
registerRuleSource("cellularControl", a => cellularControlRules(a));

// Монозависимый (Черта Миньона): ломка без субстанции — −10 ко всем тестам,
// когда вышел срок 1d10+W.b дней, и ещё −5 за каждый следующий день
// (rules/monodevotant.mjs). Та же схема «правило от времени мира».
registerRuleSource("monodevotant", a =>
  monodevotantRules(a, (typeof game !== "undefined" ? game.time?.worldTime : null) ?? 0));

// Затронутый Варпом, субмутация 10 «Недоверие к Лечению» (wdbc-1rno.26):
// −10 на все тесты, кроме T, час после чужого лечения — та же схема «правило
// от времени мира», что у Зависимости выше. Метку ставит combat/warp-touched.mjs.
registerRuleSource("warpTouchedHealMistrust", a =>
  healMistrustRules(a, (typeof game !== "undefined" ? game.time?.worldTime : null) ?? 0));

// Пилот Дредноута (Книга Машин, стр. 57-58). Связь хранит сам Дредноут — место
// экипажа с ролью `pilot` и uuid актора, — поэтому спрашивать приходится не
// персонажа, а мир: не назначен ли он куда-то пилотом. Из этой возможности
// растут Требования двенадцати Талантов Дредноутов: книга даёт их только
// заключённому в саркофаг, и проверять это должны данные, а не память ГМа.
//
// Вне Foundry игры нет, и источник молчит — на тестах ядра это не сказывается:
// сама связь считается в module/rules/dreadnought.mjs без всякой игры.
registerRuleSource("dreadnought", (a) => {
  if (typeof game === "undefined" || !a?.uuid) return [];
  if (!isDreadnoughtPilot(a.uuid, game.actors ?? [])) return [];

  // Один пункт книги — одно правило, а не свалка в одном: в диалоге броска и в
  // панели возможностей игрок видит, ЧТО именно сработало, а не «Дредноут».
  const rules = [{
    id: "dreadnought.pilot", label: "Пилот Дредноута", when: {},
    effects: [{ kind: "grantFlag", target: DREADNOUGHT_PILOT_FLAG }]
  }];

  // Числовые пункты стр. 57. Рейтинги Сверхъестественного здесь не трогаем:
  // «уменьшить рейтинг на 4» зависит от того, сколько его есть, и считается
  // расчётом листа через sarcophagusCharDelta, а не плоским модификатором.
  rules.push({
    id: "dreadnought.sarcophagus.mind", label: "Саркофаг: защита сознания", when: {},
    effects: [{ kind: "rollBonus", target: "all", value: SARCOPHAGUS.mindControlBonus,
                label: "Саркофаг: против контроля сознания" }]
  });
  rules.push({
    id: "dreadnought.sarcophagus.poison", label: "Саркофаг: сопротивление ядам", when: {},
    effects: [{ kind: "rollBonus", target: "all", value: SARCOPHAGUS.poisonBonus,
                label: "Саркофаг: против ядов" }]
  });

  // Возможности книги: иммунитеты, автоуспехи и запреты. Читателей у части из
  // них пока нет — они помечены «вручную» в панели на листе.
  for (const flag of sarcophagusFlags()) {
    rules.push({
      id: `dreadnought.sarcophagus.${flag}`, label: "Саркофаг Дредноута", when: {},
      effects: [{ kind: "grantFlag", target: flag }]
    });
  }
  return rules;
});

// Локус Неизбежности (стр. 30, wdbc-smc): после авто-попадания рукопашной
// (autoHit.melee.oncePerRound, module/sheets/attack-dialog.mjs) актор несёт
// −10 на все тесты до начала своего следующего Хода. Флаг ставит диалог
// атаки в момент применения, снимает resetActionEconomy (action-economy.mjs)
// тем же приёмом, что exposedAggressive/running/movedThisTurn — переносить
// в постоянное хранимое поле схемы не нужно, живёт как временный флаг.
// Психосилы, дающие способность цели каста, не владельцу (wdbc-lmd2, найдено
// внутри wdbc-q0q8) — Dragon Scales/Wings of the Phoenix. См. заголовок
// module/rules/psychic-sustain-target.mjs про соглашение "target:<флаг>".
registerRuleSource("psychicSustainTarget", a => psychicSustainTargetRules(a));

// Аура Раны в Реальности (Талант Псайканы, пачка I2): −5 Пси-чутьё и +10 Варп-Нестабильность за каждую
// бесплатную силу псайкера для каждого, на ком лежит метка ауры (rules/wound-in-reality.mjs).
registerRuleSource("woundAura", a => woundAuraRules(a));

// Совиное Перо (стр. 433, 9-core): псайкер, чья руна вписана в вязь, — галочка +30 к Пси-чутью
// «силы на носителе» (rules/runic-weave.mjs).
// Демоническое оружие в руке (стр. 432, 8-core п.3): Живая Магия — +2×W.b демона к психотестам и Пси-чутью.
registerRuleSource("daemonWeaponHeld", a => daemonHeldRules(a));
// Ауры демонического оружия в чужих руках (8-core п.3): Мукус, Воплощение Распада, Смрад — в W.b демона м.
registerRuleSource("daemonWeaponAuras", a => {
  const scene = globalThis.canvas?.scene;
  const mine = a?.getActiveTokens?.(false, true)?.[0];
  if (!scene || !mine) return [];
  const found = [];
  for (const t of scene.tokens ?? []) {
    const b = t.actor;
    if (!b || b === a || t === mine) continue;
    for (const item of b.items ?? []) {
      if (!daemonAurasOf(item).length) continue;
      found.push({ weapon: item, god: item.system?.daemonWeapon?.god ?? "", holder: b.name ?? "", distance: tokenDocDistance(mine, t, scene.grid) });
    }
  }
  return found.length ? daemonAuraRules(a, found) : [];
});

// Доктрина Сераф (стр. 374, 7-core): I вместо A в Уклонении и Акробатике при Маглев-полёте.
registerRuleSource("doctrinaSeraph", a => seraphRules(a));

// Скрытность и включённые силовые щиты (стр. 241, пачка Г): Рефрактор −10, Мерцающие Робы без плаща −20,
// Генератор Силового Щита −10 (в темноте ещё −20 галочкой) — rules/shield-stealth.mjs.
registerRuleSource("shieldStealth", a => shieldStealthRules(a));

registerRuleSource("owlFeatherSense", a => owlFeatherSenseRules(a, globalThis.game?.actors ?? []));

// Шумовой Десантник (Sahara 1-54b9): Пьянящий Рёв (+2 за каждого другого участника боя на T/Страх/Подавление)
// и Боль Это Наслаждение (+10 за уровень на все тесты) — rules/noise-marine.mjs.
registerRuleSource("noiseMarine", a => noiseMarineRules(a));

// Берсерк Кхорна (Sahara 1-54b9): Гвозди Мясника вне Ярости (−10 на социальные тесты и манифестацию) и
// Закалённое в Крови (оружие нельзя выбить) — rules/khorne-berserker.mjs.
registerRuleSource("khorneBerserker", a => [...khorneBerserkerRules(a), ...temperedRules(a, globalThis.game?.combat?.id ?? "")]);

// Тёмный Апостол (Sahara 1-54b9): литания Слаанеш — +30 на тесты Командования Апостола, пока она действует
// (rules/dark-apostle.mjs). Остальные литании читают метку на подчинённом (атака, Трудный Ландшафт).
registerRuleSource("darkApostle", a => darkApostleRules(a));

// Виткис (Провидец Войны, Книга Битвы) и Гладиатор (Бестиарий): бонусы против
// конкретной цели броска (ctx.targetActor) — rules/vitkis-talents.mjs, rules/gladiator-arena.mjs.
registerRuleSource("vitkis", (a, ctx) => vitkisRules(a, ctx, globalThis.game?.combat?.started ? globalThis.game.combat.id : ""));
registerRuleSource("gladiatorArena", (a, ctx) => gladiatorRules(a, ctx));
// Чудеса Логис (core стр. 386): Рутина, Пророчество, Логарифм, Logic вместо Awareness — rules/logis-phase2.mjs.
registerRuleSource("logis", (a, ctx) => logisRules(a, ctx));
// Скрытые Узоры (Ворон): Пси-Чутьё по Ворону в Стойке — только Критическим Успехом.
registerRuleSource("ravenHiddenPatterns", (a, ctx) => hiddenPatternsRules(a, ctx));
// Грозная Форма Ревенанта, Стадия 3 (core стр. 162): −10 к атакам по нему, галочки ×2/Избирательная.
registerRuleSource("revenantDreadForm", (a, ctx) => [...dreadFormAttackRules(a, ctx), ...revenantOwnRules(a, ctx)]);
// Оружие в незримом шаблоне Техночуда (пачка Ж): Предел Крит. Провала — rules/tech-zone-weapons.mjs.
registerRuleSource("techZoneWeapons", (a, ctx) => techZoneWeaponRules(a, ctx));
// Инфрапеснь (пачка Ж, rules/infrasong.mjs): Обряды Ужаса/Трепета поющих на сцене в пределах I×2 м.
registerRuleSource("infrasong", a => {
  const scene = globalThis.canvas?.scene;
  const mine = a?.getActiveTokens?.(false, true)?.[0];
  if (!scene || !mine) return [];
  const emitters = [];
  for (const t of scene.tokens ?? []) {
    const b = t.actor;
    if (!b || b === a || t === mine) continue;
    for (const item of b.items ?? []) {
      const song = infrasongOf(item);
      if (!song || !item.system?.sustained) continue;
      const i = b.system?.characteristics?.int ?? {};
      emitters.push({ key: song.key, ib: Number(i.bonus) || 0, singer: b.name ?? "", range: 2 * (Number(i.total) || 0),
        distance: tokenDocDistance(mine, t, scene.grid) });
    }
  }
  return emitters.length ? infrasongRules(a, emitters) : [];
});
// Штрафы атакующему от защиты цели — Голографическая Вуаль, Саванпсалм (пачка Ж, rules/attacked-mods.mjs);
// снаряжение цели — Хамелеолиновый Плащ, Аметист Искажения (психотесты по носителю), core стр. 243.
registerRuleSource("attackedMods", (a, ctx) => {
  const t = ctx?.targetActor;
  // Психотест, основная цель которого — носитель (Аметист Искажения, core стр. 243): «даже если он накладывает их на себя сам».
  const power = ctx?.kind === "power";
  if ((ctx?.kind !== "attack" && !power) || !t || (t === a && !power)) return [];
  return attackedModRules(attackedModsOf(t, { isActive: isItemActive, imperative: power ? null : activeImperativeBonuses(t),
    evalFormula: (item, f) => mechFormulaTotalSafe(String(f ?? "0"), mechItemRollData(t, item)) }), t.name ?? "цель", { kind: ctx.kind });
});

// Артиллерия (Ordnance, 05-01): «все остальные атаки этого же существа или машины
// до начала следующего Хода стрелка получают штраф –30». Метку ставит combat/attack.mjs
// после выстрела, снимает начало Хода (rules/turn-flags.mjs).
registerRuleSource("ordnanceRecoil", a => {
  if (!a?.getFlag?.("warhammer-dbc", "ordnanceFired")) return [];
  return [{
    id: "weapon.ordnanceRecoil", label: "Артиллерия: отдача после выстрела", when: {},
    effects: [{ kind: "rollBonus", target: "attack", value: -30, auto: true, label: "Артиллерия: отдача после выстрела" }]
  }];
});

registerRuleSource("daemonInevitability", a => {
  if (!a?.getFlag?.("warhammer-dbc", "inevitabilityPenalty")) return [];
  return [{
    id: "daemon.inevitabilityPenalty", label: "Локус Неизбежности: штраф после авто-попадания", when: {},
    effects: [{ kind: "rollBonus", target: "all", value: -10, label: "Локус Неизбежности: штраф после авто-попадания" }]
  }];
});

// Пророк Гэллерпокса (wdbc-1rno.1) — см. module/rules/prophet-of-gallerpox.mjs
// про приближение «зоны обслуживания машины» к «текущей сцене актора».
// auto:true — это не галочка на усмотрение игрока, а состояние окружения,
// тот же принцип, что у ситуативных штрафов (wdbc-n17t).
registerRuleSource("prophetOfGallerpox", a => {
  if (!gallerpoxPoisonPenaltyActive(a)) return [];
  return [{
    id: "gift.nurgle.prophetOfGallerpox.poisonPenalty",
    label: "Гэллерпокс: заражённая машина на сцене", when: {},
    effects: [{ kind: "rollBonus", target: "poison", value: -30, auto: true,
                label: "Техновирус Гэллерпокса" }]
  }];
});

// Элитные архетипы пачки mech2 (Тех Ассасин, Секутор, Электрожрец, Лорд Дискордант) — rules/mech2-sources.mjs.
registerRuleSource("eliteMech2", (a, ctx) => mech2Rules(a, ctx));
// Элитные архетипы пачки «astartes» (Герольд и др.): дары соратникам «до конца
// боя/сцены» и знамя Ни Шагу Назад — rules/astartes-elite-rules.mjs.
registerRuleSource("astartesElite", (a, ctx) => astartesEliteRules(a, ctx));

// Фантазм Поле (мод силового оружия, core стр. 223): люди в ½P м от включённого поля — +5 к Морали.
registerRuleSource("phantasmField", a => phantasmMoraleRules(phantasmCoversNow(a, tokenDocDistance)));
// Пентаграмматические Печати с Истинным Именем цели (core стр. 225): «Преимущество на атаки» против этого демона.
registerRuleSource("pentagrammicSeals", (a, ctx) => {
  const w = ctx?.weapon, t = ctx?.targetActor;
  if (ctx?.kind !== "attack" || !w?.id || !t) return [];
  const mods = [...(a?.items ?? [])].filter(m => m?.type === "weaponMod" && m.system?.installedOn === w.id);
  if (!sealNameBonus(mods, t)) return [];
  const label = "Пентаграмматические Печати: Истинное Имя цели — Преимущество";
  return [{ id: "weaponMod.pentagrammicSeals.advantage", label, when: {},
    effects: [{ kind: "rollMode", target: "attack", mode: "keepBest", rolls: 2, label }] }];
});
// Аура снаряжения на психотесты (Ошейник Кхорна, core стр. 249: «−30 на любые психотесты в радиусе 16 м»).
registerRuleSource("gearPowerAura", (a, ctx) => {
  if (ctx?.kind !== "power") return [];
  const found = [];
  const mine = a?.getActiveTokens?.(false, true)?.[0];
  const scene = globalThis.canvas?.scene;
  for (const item of a?.items ?? []) if (powerAuraOf(item) && isItemActive(item)) found.push({ item, holder: "", distance: 0 });
  if (scene && mine) {
    for (const t of scene.tokens ?? []) {
      const b = t.actor;
      if (!b || b === a || t === mine) continue;
      for (const item of b.items ?? []) {
        if (!powerAuraOf(item) || !isItemActive(item)) continue;
        found.push({ item, holder: b.name ?? "", distance: tokenDocDistance(mine, t, scene.grid) });
      }
    }
  }
  return powerAuraRules(found);
});
// Колокол Утраченной Надежды (core стр. 251): не-нурглиты, слышавшие звон, — −20 к тестам Морали.
registerRuleSource("lostHopeBell", a => {
  const actors = [...(globalThis.canvas?.scene?.tokens ?? [])].map(t => t.actor).filter(Boolean);
  return actors.length ? bellMoraleRules(a, bellsHeard(actors, isItemActive)) : [];
});
// Жестокое Солнце (core стр. 243): верящие в Императора на сцене с горящим солнцем — −20 к тестам Морали.
registerRuleSource("cruelSun", a => cruelSunMoraleRules(cruelSunOver(a, sceneActorsNow())));
// Нуль Жезл, Стаммер, Хрустальный Шпиль (инструменты, core стр. 261): ауры включённых инструментов — rules/tool-auras.mjs.
registerRuleSource("toolAuras", (a, ctx) => {
  const scene = globalThis.canvas?.scene;
  const mine = a?.getActiveTokens?.(false, true)?.[0];
  const sources = [{ actor: a, distance: 0 }];
  if (scene && mine) for (const t of scene.tokens ?? []) {
    if (!t.actor || t.actor === a || t === mine) continue;
    if (!(t.actor.items ?? []).some(i => i?.flags?.["warhammer-dbc"]?.nullRodOn || i?.flags?.["warhammer-dbc"]?.stummerOn
      || i?.flags?.["warhammer-dbc"]?.crystalSpireOn)) continue;
    sources.push({ actor: t.actor, distance: tokenDocDistance(mine, t, scene.grid) });
  }
  return toolAuraRules(a, sources, ctx);
});
// Апотекарион (инструменты, core стр. 261): галочки Medicae/Химии/Имплантов Астартес по Редкости и Качеству.
registerRuleSource("apothecarion", a => apothecarionRules(a));
// Темпормортис (инструменты, core стр. 256): замедленный атакующий — −10 на все Избегания (rules/tempormortis.mjs).
registerRuleSource("tempormortis", a => {
  const scene = globalThis.canvas?.scene;
  const candidates = [...(scene?.tokens ?? [])].filter(t => t.actor?.flags?.["warhammer-dbc"]?.[TEMPORMORTIS_HOLD_FLAG]?.holds?.length)
    .map(t => ({ actor: t.actor, token: t }));
  if (!candidates.length) return [];
  const mine = a?.getActiveTokens?.(false, true)?.[0] ?? null;
  return tempormortisRules(slowingHold(a, candidates, { attackerToken: mine, gridSize: Number(scene?.grid?.size) || 100, combatId: globalThis.game?.combat?.id ?? null }));
});
// Асфикс (боеприпас, core стр. 171): отравленный — −30 к ментальным действиям и против Варпа (rules/ammo-hit.mjs).
registerRuleSource("asphyx", a => asphyxRules(a, { combatId: globalThis.game?.combat?.started ? globalThis.game.combat.id : null,
  round: globalThis.game?.combat?.round ?? 0, worldTime: globalThis.game?.time?.worldTime ?? 0 }));
// Кошмароскоп (core стр. 243): жертва разгаданного страха — −3×Успехи на сопротивление соц. тестам и силам на разум
// от носителя. Носитель — ctx.targetActor теста (кастер у Сопротивления психосиле, противник встречного теста).
registerRuleSource("nightmarescope", (a, ctx) => {
  const opp = ctx?.targetActor;
  const marks = opp?.flags?.["warhammer-dbc"]?.[NIGHTMARESCOPE_FLAG];
  return marks ? nightmarescopeRules(a, opp, marks) : [];
});
// Сигнум (core стр. 243): союзник с ретинальным дисплеем — +10 (Good/Best +15) на BS по подсвеченной цели.
registerRuleSource("signum", (a, ctx) => {
  const t = ctx?.targetActor;
  if (ctx?.kind !== "attack" || ctx?.isMelee || !t) return [];
  const tokens = [...(globalThis.canvas?.scene?.tokens ?? [])];
  const mine = tokens.find(tk => tk.actor === a);
  if (!mine) return [];
  const marks = [];
  for (const tk of tokens) {
    const mark = tk.actor?.flags?.["warhammer-dbc"]?.[SIGNUM_TARGET_FLAG];
    if (!mark || tk.actor === a) continue;
    marks.push({ holder: tk.actor, mark, ally: tokenRelationship(tk.disposition, mine.disposition) === "ally" });
  }
  if (!marks.length) return [];
  return signumRules(signumBonusFor(a, t, marks, { hasDisplay: hasRetinalDisplay(a, isItemActive) }));
});
