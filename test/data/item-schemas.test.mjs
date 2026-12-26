// test/data/item-schemas.test.mjs
//
// Перевод типа предмета с template.json на схему проверяется двумя вопросами.
//
// 1. Умолчания. Новый предмет должен получать ровно те значения, что раздавал
//    template.json: схема, поменявшая умолчание, тихо меняет содержимое всех
//    создаваемых предметов.
// 2. Сохранность. Документ из packs-src должен пройти через схему без потерь:
//    поле, забытое в defineSchema, у Foundry не сохранится, и данные книги
//    исчезнут при первой же правке предмета в игре.

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import fs   from "node:fs";
import path from "node:path";

import { ITEM_DATA_MODELS } from "../../module/data/index.mjs";
import { packDocuments, allPackDocuments, leaves, isEmpty, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";

/**
 * По типу: папка packs-src с его документами, умолчания прежнего template.json
 * и пути, которые схема хранить не обязана.
 *
 * `migratedAway` — поля прошлого формата: их значение не теряется, а переезжает
 * в другое поле силами `migrateData`, и проверяет этот переезд отдельный тест.
 */
const TYPES = {
  weaponProperty: {
    pack: "weapon-properties",
    // `notes` добавлено следом за `description`: общий блок ЗАПИСИ на листе
    // предмета рисуется для любого типа, а в схеме поля не было — правка
    // молча терялась.
    defaults: {
      description: "", notes: "", reminder: "", category: "both",
      hasRating: false, hasRating2: false, autoKey: "", bookSource: ""
    }
  },
  aspiration: {
    pack: "aspirations",
    // `notes` — по той же причине, что и у weaponProperty выше.
    defaults: { key: "", table: "pride", n: 0, mods: "", description: "", notes: "", bookSource: "" }
  },
  trait: {
    pack: "traits",
    // К умолчаниям template.json добавлено `requirement` (поле лежит в данных
    // пака и читается листом предмета, а в template.json объявлено не было).
    defaults: {
      description: "", notes: "", benefit: "", source: "", bookSource: "", requirement: "",
      hasRating: false, rating: 0, hasRating2: false, rating2: 0,
      effects: {
        charBonuses: [], charValueBonuses: [],
        armourAll: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0
      }
    },
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"]
  },

  // ── Снаряжение и модификации (wdbc-ff4.1.1) ────────────────────────────────
  gear: {
    pack: "gear",
    defaults: {
      description: "", notes: "", quantity: 1, weight: 0, availability: 0,
      quality: "common", gearCategory: "misc", linkedWeapon: "", worn: "", wornOn: "",
      // Надето ли сейчас (wdbc-9h7g) — носимое снаряжение отдаёт свою Механику
      // только надетым; спрашивается лишь у того, где заполнено «Носится».
      equipped: false,
      // Включаемая/включена (wdbc-x1nz.2) — та же пара, что у armorMod/
      // weaponMod: бонус Конструктора, требующий активного применения
      // (Мучитель и подобные), отдельно от ношения выше.
      activatable: false, active: false,
      effect: "", reminder: "", qualityEffects: { poor: "", good: "", best: "" },
      isRig: false, rig: { comfort: "normal", backSlot: false, slots: [], magLocks: [] },
      itemSize: "", bonuses: [], drukhari: false, bookSource: "",
      // В template.json объявлено не было, но лежит у 20 предметов пака —
      // след раскладки по папкам компендиума при импорте. Кодом не читается;
      // объявлено, чтобы правка предмета в игре его не стирала.
      folderPath: [],
      // Инфограждение (module/apps/infoguard.mjs) — Успехи встречного теста.
      infoguard: 0,
      malfunctioning: false, wraithbone: false, wraithboneImmune: false,
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке.
      stored: false,
      // Снаряжение Легиона (Древний Воин, «−1 Редкость Легион снаряжения»,
      // реквизиция) — у оружия это свойство Legion, у остального — это поле.
      legion: false
    }
  },
  tool: {
    pack: "tools",
    defaults: {
      description: "", notes: "", quantity: 1, weight: 0, availability: 0,
      quality: "common", toolCategory: "general", linkedWeapon: "", effect: "",
      reminder: "", qualityEffects: { poor: "", good: "", best: "" },
      bonuses: [], drukhari: false, bookSource: "", infoguard: 0,
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке.
      stored: false,
      // Включаемая/включена (wdbc-x1nz.2) — см. тот же комментарий у gear выше.
      activatable: false, active: false,
      // Размер на разгрузке (wdbc-x1nz.2) — см. тот же комментарий у weapon ниже.
      itemSize: "",
      // Снаряжение Легиона — см. комментарий у gear выше.
      legion: false
    }
  },
  cybernetic: {
    // Предметов этого типа в паках нет — сохранять нечего, проверяются
    // только умолчания.
    pack: null,
    defaults: {
      description: "", notes: "", installed: "", linkedWeapon: "",
      quality: "common", availability: 0, weight: 0, bookSource: ""
    }
  },
  implant: {
    pack: "implants",
    defaults: {
      description: "", notes: "", category: "mechanicus", quality: "common",
      effect: "", installed: "", linkedWeapon: "", bookSource: "",
      // Техника для поля Дискорданта (rules/null-zones.mjs), 26.09.2026.
      techClass: "",
      // Редкость (wdbc-ukpu, шаг 1б) — у Best.Q биоимпланта каждый доп.
      // эффект сверх первого поднимает её на 1. Умолчание — null, а не 0
      // (wdbc-wc3): 0 это книжный «Дефицит», а не «не заполнено», и книга
      // даёт Доступность только 79 биоимплантам Друкхари из 303 имплантов.
      availability: null,
      // Варианты бонусного эффекта Best.Q (wdbc-ukpu) — у обычного импланта
      // пусто, заполнены только 79 биоимплантов Друкхари.
      bestQualityEffects: [],
      // Итог выбора игрока (wdbc-ukpu, шаг 3) — пусто, пока выбор не сделан
      // (apps/implant-bestq-choice.mjs).
      chosenEffects: [],
      effects: {
        charBonuses: [], charValueBonuses: [], armourAll: 0,
        apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
        fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0
      },
      shield: {
        enabled: false, shieldNature: "technological", shieldType: "deflector",
        ratingMin: 1, ratingMax: 10, overloadThreshold: 0, isSpecialRating: false,
        currentRating: 0, equipped: false, status: "inactive",
        wingPosition: "", wingRatingFolded: 0, wingRatingWrapped: 0
      },
      // Свойства встроенного оружия импланта — правятся на листе предмета
      // (item-sheet.mjs), а в template.json объявлены не были.
      weaponProps: [],
      // Директивы автоматизации Техночудес (wdbc-9bzv) — тоже не было в
      // template.json, схема родилась вместе с полями сама.
      energyMax: { poor: 0, common: 0, good: 0, best: 0 },
      compensator: { poor: 0, common: 0, good: 0, best: 0 },
      ironFocus: false
    },
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"]
  },
  weaponMod: {
    pack: "weapon-mods",
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"],
    defaults: {
      description: "", notes: "", category: "ranged", modGroup: "other",
      requirement: "", installedOn: "", weight: 0, availability: 0, quality: "common",
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке.
      stored: false,
      // «Бесполезен без ретинального дисплея…» (wdbc-1rno.38) — пусто, условия нет.
      requiresWorn: [],
      // Включаемый мод (Порты Авточувств, Sahara 10 п.2) — по умолчанию не включаемый.
      activatable: false, active: false,
      // «Книга-источник» (wdbc-eu1d): у модификаций поля не было вовсе, и на
      // вопрос «из какой она книги» ответить было нечем — источник писали в
      // заметки текстом.
      bookSource: "",
      infoguard: 0,
      effects: {
        attackMod: 0, damageMod: 0, penMod: 0, rangeMod: 0, rangeMult: 1,
        clipMod: 0, clipMult: 1, rofSemiMod: 0, rofFullMod: 0, reliabilityMod: 0, vsHardArmourAttackMod: 0, reloadMod: 0,
        rofSingleAttackMod: 0, rofSemiAttackMod: 0, rofFullAttackMod: 0,
        balanceMod: 0, weightPct: 0,
        grantsGrip: "", gripRangeMult: 1,
        hipFireSemiMod: 0, hipFireFullMod: 0, hipFireSuppressionMod: 0,
        aimAttackMod: 0, aimIgnoresRunning: false,
        fittedToId: "", fittedBonus: 0, parryFittedMod: 0,
        addProps: [], removeProps: [], mechAddProps: [], mechRemoveProps: [],
        rofSingleDamageMod: 0, rofSemiDamageMod: 0, rofFullDamageMod: 0,
        rangeDamageMod: { pointBlank: 0, short: 0, long: 0, extreme: 0 }, rangeDamageType: "",
        profileFilter: { props: [], damageTypes: [], subtypes: [], excludeLabels: [] }, concussiveBonus: 0, powerFieldStabilizer: false,
        // Режим мода (И-6, core стр. 171): по умолчанию ничего не меняет.
        rangeSet: 0, penMult: 1, damageDiceMod: 0, damageSet: "", twinLinkedNoHit: false, rofFullSet: 0,
        requiresBraced: false, requiresStill: false, rofOnly: "", rofLock: false, noAmmoUse: false,
        halfDamageBands: [], swarmBonusDice: 0, wearPerAttack: 0, chargePerAttack: 0, smokeOnShooter: 0,
        // Заряды (И-7): расход за попадание, уровни Подавителя Инерции, «до следующего Хода».
        chargePerHit: 0, balanceTiers: [], untilNextTurn: false,
        // Магазин и перезарядка (И-3).
        reloadMult: 1, reloadCap: 0, clipSet: 0, reloadHalfAlternate: false, reloadOneRound: false, rapidReloadOncePerRound: false,
        // Критический Провал и Power Field (И-4).
        fumbleShift: 0, fumbleSelfHitOn100Only: false, vsSameModAttackMod: 0, stormField: false, powerFieldFragile: false, swiftExtraHits: 0,
        // Условия по цели (И-8).
        aetherConduit: false, vsMachineDice: 0, evasionMod: 0, selfBlinding: 0, closeEvadeCost: 0, depulsorField: false, extremeFlame: false,
        // Встроенный ствол (Древкопушка/Ствол-рукоятка, вариант Б).
        integratesWeapon: "",
        // И-9 (core стр. 226): Клинколомы, Фонарь, Безопасная Гарда, Зеркало, Якоря, Коготь Корвус.
        bladebreakers: false, lanternBlinding: 0, safeguardAp: 0, gauntletProfile: false, rearMirror: false, anchors: false, corvusTalon: false,
        // И-10: AP щита.
        shieldApMod: 0, shieldFoldable: false, blastShielding: false, reactivePlate: false, pavise: false,
        // И-11: перегрев плазмы, Настройка Мощности.
        burnoutHeatsink: false, criticalCapacitor: false, delayerHeatsink: false, maximalNoRecharge: false, rizaTuning: false, luciusTuning: false, helicalMount: false,
        // И-12: ракеты, гранаты, Лафет.
        ricochetGrenade: false, safetyFuse: false, fuseInertDamage: "", gunCarriage: false,
        // Остаток И-7/И-8 и одиночные.
        aethericAccumulator: false, rattle: false, censer: false, pentagrammicSeals: false, lasTracker: false,
        calledShotReduce: 0, calledShotReduceCover: 0, overwatchArc: 0, jarnthruma: false, phantasmField: false
      },
      seal: { god: "", name: "", actorId: "" },
      censerFill: { name: "", uuid: "" },
      bane: { combatId: "", untilRound: 0, untilTime: 0 },
      rechargeAt: 0,
      duplusFlipped: false,
      spent: false,
      chargedEffects: { damageMod: 0, damageDiceMod: 0, addProps: [] }, chosenBalance: 0,
      // Морозное Поле: набор «когда оружие выключено»; переключение в ОД; износ и заряды режима.
      offEffects: { damageMod: 0, penMod: 0, addProps: [] },
      toggleApCost: 0, wear: 0, charges: { value: 0, max: 0, reload: 0 },
      drukhari: false
    }
  },
  armorMod: {
    // Модификации брони лежат в двух паках: обычные и Системы силовой брони.
    pack: ["armor-mods", "armour-systems"],
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"],
    defaults: {
      description: "", notes: "", category: "armor", modGroup: "general",
      requirement: "", installedOn: "", weight: 0, availability: 0, quality: "common",
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке.
      stored: false,
      bookSource: "",
      infoguard: 0,
      // Модификация вживлена, не лежит в Разгрузке отдельно (wdbc-e2lt).
      itemSize: "0",
      activatable: false, active: false, runicWeaveSlots: 0,
      // wdbc-bxw6: «отламывающийся слой» (аблативная модификация брони).
      ablative: false, ablativeCharge: 0,
      effects: {
        apAll: 0, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
        apVsEnergy: 0, apVsImpact: 0, apVsRending: 0, apVsBlast: 0,
        maxAgilityMod: 0, addProps: [], charBonuses: []
      },
      drukhari: false
    }
  },
  // ── Данные персонажа (wdbc-ff4.1.5) ────────────────────────────────────────
  // У всех четырёх «справочных» типов в данных лежит `notes`, которого в
  // template.json не было: лист предмета показывает это поле всем типам.
  homeworld: {
    pack: "homeworlds",
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"],
    defaults: {
      key: "", description: "", notes: "", source: "", bookSource: "",
      featureName: "", featureDesc: "", charModLabel: "", choices: {},
      friendlySpecs: [], effects: { charValueBonuses: [] }
    }
  },
  divination: {
    pack: "divinations",
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"],
    defaults: {
      key: "", roll: "", rollMin: 0, rollMax: 0, text: "", effect: "",
      source: "", bookSource: "", charModLabel: "", choices: {},
      description: "", notes: "", effects: { charValueBonuses: [] }
    }
  },
  archetype: {
    pack: "archetypes",
    defaults: {
      key: "", race: "", group: "", charBonus: {}, charChoice: "", skills: "",
      talents: "", gear: "", wounds: "", infRoll: "", requiredPath: "",
      isPsyker: false, isTechpriest: false, psykerClass: "",
      grantsWarPlate: false, grantsImplants: false, description: "", notes: "",
      trait: { name: "", benefit: "" }, bookSource: "",
      // Таблица доступа Друкхари/Сслит (wdbc-t9ei) — значимо только у записей
      // race:"drukhari", остальные архетипы держат пустые умолчания.
      drukhariSubraces: [], sslythAccess: false
    }
  },
  // Элитные архетипы (корбук стр. 114-164): ступень поверх Архетипа. Трейты и
  // Дополнительные Таланты — списками имён: сами записи лежат в библиотеках
  // Черт и Талантов, и копировать их сюда значило бы править одно в двух местах.
  eliteArchetype: {
    pack: "elite-archetypes",
    defaults: {
      // cost — цена по книге, paidCost — сколько заплатил этот персонаж
      // (с удвоением за каждый предыдущий Элитный архетип); costNonAstartes —
      // вторая цена книги для не-Космодесантника (Облитератор: 4500 / 5500).
      key: "", cost: 0, costNonAstartes: 0, paidCost: 0,
      requirements: { primary: [], secondary: [] },
      race: "", god: "", req: "", becoming: "", charBonus: "", freeTalents: "",
      gear: "", traits: [], talents: [], description: "", notes: "", bookSource: ""
    }
  },
  race: {
    pack: "races",
    // `largeBase` (wdbc-8k0i) — крупная База токена (3×3), в template.json не было.
    defaults: {
      key: "", group: "", chars: {}, bonusRolls: 0, skills: "", gear: "", talents: "",
      description: "", notes: "", hasGeneSeed: false, pastRaces: [], largeBase: false,
      // Сверка главы I: столбец Cor книги и книжный список Архетипов расы.
      startCorruption: 0, archetypes: [],
      size: 0, bonusPoints: 0, charShift: 0, fateRoll: "", skillsNote: "", adaptations: "",
      bookSource: ""
    }
  },
  subrace: {
    pack: "races",
    defaults: {
      key: "", parentKey: "", cost: 0, effect: "", god: "", charMods: {},
      // Бросок «с Преимуществом» на характеристику Мастера создания
      // (wdbc-0tzr) — {char, rolls}, пусто у субрас без такого правила.
      charRollAdvantage: {}, talents: "",
      removesTraits: [], description: "", notes: "", bookSource: "",
      // Уровни покупки (Затупленный 500–1250), закрытые Архетипы и таблица
      // мутаций Астартес — сверка главы I, 26.09.2026.
      tierCosts: [], bannedArchetypes: [], mutationsAsAstartes: false
    }
  },
  armourHistoryEntry: {
    pack: "armour-histories",
    defaults: {
      table: "", rollMin: 0, rollMax: 0, description: "", notes: "", effect: "",
      hasChoice: false, choiceLabel: "", choicePlaceholder: "", zoneRoll: false,
      bookSource: ""
    }
  },
  drug: {
    pack: "chemistry",
    defaults: {
      description: "", notes: "", drugCategory: "medicine",
      deliveryMethod: "injection", quantity: 1, weight: 0, availability: 0,
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке.
      stored: false,
      quality: "common", duration: "", gameMinutes: 0, effect: "", afterEffect: "",
      afterEffectDice: "", afterEffectCharDamage: { stat: "", formula: "" },
      // Сроки в единицах книги и «+X на тесты» (сверка core, пачка 4).
      durationUnit: "", afterEffectDuration: "", afterEffectDurationUnit: "",
      testMods: "", afterEffectTestMods: "",
      hasAfterEffect: false,
      addiction: {
        hasAddiction: false, isAddicted: false, minDose: 0, testChar: "t",
        testMod: 0, frequency: "", penalty: "",
        // Комбинированный тест, штраф данными, срыв, урон за период (wdbc-gyqf2).
        testChar2: "", testMod2: 0, penaltyMods: "", breakMod: 0,
        periodCharDamage: { stat: "", formula: "" },
        // При зависимости не восстанавливается урон в эти Характеристики (task-56da).
        blocksRecovery: "",
        penaltyDisorder: { name: "", severity: 0 }
      },
      statMods:            { ws: 0, bs: 0, s: 0, t: 0, ag: 0, int: 0, per: 0, wp: 0, fel: 0 },
      afterEffectStatMods: { ws: 0, bs: 0, s: 0, t: 0, ag: 0, int: 0, per: 0, wp: 0, fel: 0 },
      specialEffects: {
        removesBleedingLevels: 0, removesHaemorrhagingLevels: 0,
        removesFatigueLevels: 0, removesWounds: 0, healFormula: "",
        healsWoundsPerRound: "", woundDamage: "", grantsFatigue: 0,
        woundsToToughness: false, removesCondition: "", removesConditionLevel: 0,
        grantsCondition: "", grantsConditionLevel: 1, immuneToPoisons: false,
        counteractsDrugs: false, removesRadiation: false, bonusVsPoisons: 0,
        reduceDamageOnHit: 0, noSleepNeeded: false, noFatigueFromMarch: false,
        customEffect: ""
      },
      afterEffectSpecial: {
        removesBleedingLevels: 0, removesHaemorrhagingLevels: 0,
        removesFatigueLevels: 0, removesWounds: 0, healFormula: "",
        woundDamage: "", grantsFatigue: 0, grantsCondition: "",
        grantsConditionLevel: 1, customEffect: ""
      },
      poisonVector: [], poisonEffect: "", poisonTestChar: "t", poisonTestMod: 0,
      // appliedAt/expiresAt — метки времени мира: null значит «не применялось».
      activeEffect: {
        isActive: false, isAfterEffect: false, appliedAt: null, expiresAt: null,
        roundsRemaining: 0, charDamageStat: "", charDamageAmount: 0
      },
      bookSource: ""
    }
  },

  // ── Способности, черты, состояния (wdbc-ff4.1.3) ───────────────────────────
  talent: {
    pack: "talents",
    defaults: {
      description: "", notes: "", benefit: "", bookSource: "", tier: 1,
      requirement: "", aptitudes: [], aptSource: "", aspirations: [], god: "",
      specialization: "", cost: 0, purchased: false, granted: false,
      // Уровень (Enemy 1-3) и цели (Hatred/Peer/Enemy/Good Reputation) —
      // добавлены вместе с деревом фракций, в template.json их не было.
      hasRating: false, rating: 0, targets: [],
      // Миньон, которому режет Лояльность Пушечное Мясо (3-cross-actor).
      targetMinion: "",
      // Ручная цена (вкладка «Развитие», wdbc-cct) — тоже позже template.json.
      costManual: false,
      effects: {
        initMod: 0, fearRating: 0, speedMod: 0
      }
    },
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"]
  },
  ability: {
    // Предметов этого типа в паках нет — способности заводит сам ГМ.
    pack: null,
    defaults: { description: "", notes: "", benefit: "", bookSource: "" }
  },
  mutation: {
    pack: "mutations",
    defaults: {
      description: "", notes: "", benefit: "", source: "", bookSource: "",
      roll: "", god: "",
      // Сверхъестественная — гаснет в Пустоте Парии (rules/null-zones.mjs), 26.09.2026.
      supernatural: false,
      // В template.json объявлено не было, но лежит у трёх мутаций пака и
      // читается общим пикером Талантов, Черт и Мутаций — как у Черты.
      requirement: "",
      // Включаемая на время способность (wdbc-egll) — тот же тумблер, что у
      // armorMod (module/apps/effects.mjs::isItemActive), для Мутаций/Даров
      // с эффектом «до конца боя/сцены» вместо постоянного (Живое Оружие).
      activatable: false, active: false,
      effects: {
        charBonuses: [], charValueBonuses: [], armourAll: 0,
        fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0
      },
      // Выпавшая субмутация (стр. 440): в template.json поля не было, в паке
      // его тоже нет — оно заполняется броском уже на листе персонажа.
      submutation: { name: "", label: "", text: "", god: "", roll: 0, shift: 0, total: 0, multi: [] },
      // Трекер Зависимости (wdbc-5inv) — та же логика, что submutation выше:
      // заполняется на листе (subst./"Удовлетворить"), в паке пусто у всех.
      dependency: { substance: "", lastSatisfied: null }
    },
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"]
  },
  disease: {
    pack: "diseases",
    defaults: {
      diseaseType: "warp", severity: "", god: "nurgle", contagion: "",
      incubation: "", symptoms: "", vectors: "", vectorTests: [], infectionEffects: [], cure: "", active: false,
      description: "", notes: "", bookSource: "",
      // Течение болезни (core-11 п.2): пусто — болезнь только текстом, как раньше.
      fatigueLock: 0, fatigueKeepLast: false, fatigueNoRemoval: false, faintIsDeath: false, periodicTests: [],
      cureMode: "", cureMod: 0, cureBank: 0, cureEveryHours: 0, cureDays: "",
      infectedAt: 0, cureProgress: 0, cureLastAt: 0, cureEndsAt: 0,
      // Нарастающая болезнь (Чума Разрушения): нули — не нарастает.
      failStage: { count: 0, deathAt: 0, bonusFrom: 0, bonusTo: 0, bonusChar: "", bonusValue: 0, deathText: "", stageTexts: [],
        unbreakable: false, impactBonus: 0, capFrom: 0, capTo: 0, capChars: "", capValue: 0, apCap: -1, reactionsCap: -1, painChar: "", painMod: 0 },
      onInfect: { char: "", mod: 0, successTurnWounds: 0, failStunRounds: 0, failTraitId: "" }, infectResult: "",
      fatigueWave: { radius: 0, char: "t", mod: 0 },
      meleeSpread: { trait: "", char: "", mod: 0, killedInfect: false, killedRise: false },
      riseOnDeath: { traitId: "", delayMinutes: 0, doubleWounds: false },
      onDeathSummon: { actorId: "", altActorId: "", altInfMin: 0, days: 0 },
      recallAuto: false, curiosityMod: 0, socialPerWeek: 0, socialMax: 0, obliteratorVirus: false, oblStage: 0, cureWindowDays: 0,
      strain: "", immunePatron: "", immuneTraits: "", losesCommonImmunity: false, toxicPlusTb: false, deathChar: "",
      tFloor: 0, comaAtZeroWp: false, comaRecoverWeeks: 0, comaRecoverFormula: "", comaAt: 0, immunityLossAtT: 0, meditationHours: 0, cureRestDays: 0, cureChar: "t", restSince: 0,
      allApDamage: { formula: "", keys: "" },
      escalation: { perDay: 0, helplessAboveT: false, burstDay: 0, astartesCycles: 0, burstText: "", cycleText: "", cycle: 0, cycleAt: 0 }
    }
  },
  mentalDisorder: {
    // Предметов этого типа в паках нет — расстройства заводит сам ГМ.
    pack: null,
    defaults: { description: "", notes: "", testChar: "wp", testMod: 0, bookSource: "",
                severity: 0, severityMin: null, incurable: false }
  },

  // ── Оружие и броня (wdbc-ff4.1.2) ──────────────────────────────────────────
  weapon: {
    pack: ["weapons", "vehicle-weapons"],
    defaults: {
      description: "", notes: "", infoguard: 0, rangeBands: [], offProfile: {}, gripProps2h: [],
      corEffects: [], weaponClass: "melee", weaponType: "laser", techClass: "", itemSize: "", range: 0, rangeMin: 0,
      balance: 0, grips: "", profileLabel: "", meleeCategory: "", meleeSubtype: "", profiles: [], reload: "1",
      magazineCur: 0, magazineMax: 0, rof_single: 0, rof_semi: 0, rof_full: 0,
      damage: "", damageType: "impact", damageSubtype: "", penetration: 0, quality: "common",
      // Строка «Книга» одна на предмет и его модификацию: лист оружия рисует
      // и weapon, и weaponMod (wdbc-eu1d).
      bookSource: "",
      availability: 0, weight: 0, quantity: 1, attackBonus: 0, special: "", equipped: false,
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке.
      stored: false,
      loadedAmmoId: "", weaponProps: [], needsRecharge: false, rechargeTurnsRemaining: 0, prismaCharge: 0, legacyWeapon: false,
      sacred: false,
      daemonWeapon: {
        bound: false, god: "", demonName: "", binding: 0, demonWb: 0, demonW: 0, demonInf: 0,
        subdued: false, runic: false, properties: [], preProps: [], preDamage: "", prePen: 0
      },
      // Оружие Наследия (стр. 426-428) заведено позже template.json: признак
      // «реликвия» (legacyWeapon) был и раньше, а механика — История, Характер,
      // Мутации и снимок профиля до Возвышения — появилась вместе с правилами.
      legacy: {
        active: false, legendary: false, historyKey: 0, historyName: "", historyText: "",
        character: "", mutations: [], excessChar: "", swiftDodgePenalty: false, bonus: 0,
        preProps: [], preDamage: "", prePen: 0, preQuality: ""
      },
      vehicleMount: {
        isMounted: false, operator: "gunner", stationId: "", mount: "turret",
        hArc: "360°", vArc: "", standard: false, reloads: 10, options: [], sourceSize: null
      },
      drukhari: false,
      // Ручной щит — рукопашное оружие, дающее AP на прикрываемые зоны
      // (combat/hand-shield.mjs). В template.json объявлены не были.
      // shieldAP именно null, а не 0: сама «щитовость» определяется наличием
      // поля (`s.shieldAP != null` в sheet-helpers.mjs и isHandShield),
      // и умолчание 0 сделало бы щитом всё оружие подряд.
      shieldAP: null, shieldZones: "", shieldForm: "",
      destroyed: false, jammed: false, jamLockedRound: 0, jammedAmmo: 0,
      wraithbone: false, wraithboneImmune: false
    }
  },
  ammo: {
    pack: "ammunition",
    defaults: {
      description: "", notes: "", weaponTypes: [], ammoCategory: "bullets",
      rarity: 0, quantity: 0, weight: 0, availability: 0, attackMod: 0,
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке.
      stored: false,
      damageMod: 0, damageDiceMod: 0, damageDieOverride: 0, permReliabilityMod: 0, ignoreNaturalArmourBio: false, shieldbreaker: false, damageTypeOverride: "", damageSubtypeOverride: "", penetrationMod: 0,
      rangeMod: 0, rangeMultiplier: 1, special: "", properties: [], condMods: [],
      // Снаряд орудия техники (wdbc-nzzgn): абсолютные значения взамен базы орудия.
      damageOverride: "", penetrationOverride: null, rangeOverride: 0, weaponTag: "",
      // Свойства, которые боеприпас у оружия отнимает (Инферно Тзинча — Tearing):
      // поля не было, и замена держалась на одном тексте «Особенностей».
      removeProps: [],
      drukhari: false, bookSource: "",
      // Размер на разгрузке (wdbc-x1nz.2) — магазин тяжёлого оружия 2×1 против
      // умолчания 1×1 у обычного боеприпаса (itemSizeStr(), module/constants/rig.mjs).
      itemSize: "",
      // Снаряжение Легиона — см. комментарий у gear выше.
      legion: false
    }
  },
  armor: {
    pack: "armor",
    defaults: {
      description: "", notes: "", infoguard: 0, armorType: "simple", stacks: false,
      maxAgility: 100,
      // Штраф к A (wdbc-3-65ff) — отдельное от Max.A число (стр. 235,
      // Terminator Aegis), в template.json не было.
      agilityPenalty: 0,
      propRatings: {}, apSecond: {}, equipped: false,
      // `largeBase` (wdbc-8k0i) — пока надета, токен носителя 3×3, в template.json не было.
      largeBase: false,
      head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0,
      quality: "common", availability: 0, weight: 0, properties: [],
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке.
      stored: false,
      bookSource: "",
      // Снаряжение Легиона — см. комментарий у gear выше.
      legion: false,
      strengthBonus: 0, wpBonus: 0, drukhari: false, fieldMode: "",
      isRig: false, rig: { comfort: "normal", backSlot: false, slots: [], magLocks: [] },
      history: {
        table: "", key: "", roll: 0, name: "", desc: "", effect: "", choice: "",
        zones: {},
        second: { table: "", key: "", roll: 0, name: "", desc: "", effect: "", choice: "" }
      },
      // Текст особенностей комплекта — заполнен у 65 предметов пака, а в
      // template.json объявлен не был.
      special: "",
      weightless: false,
      active: true,
      breached: false,
      // Аблативное Укрепление (Талант Стойкости, глава 3): заряды прочности брони.
      hardeningCharges: 0,
      wraithbone: false, wraithboneImmune: false
    }
  },
  // ── Силы (wdbc-ff4.1.4) ────────────────────────────────────────────────────
  psychicPower: {
    pack: "psychic-powers",
    defaults: {
      description: "", notes: "", cost: 0, discipline: "", subtype: "",
      powerType: "attack", extraTypes: [], shootSubtype: "", prRequired: 1,
      // Полное книжное требование строкой (wdbc-k1q4): у Божественных
      // Дисциплин оно из трёх частей («Метка Слаанеш, PR 4+, T 40+»), а
      // prRequired несёт только PR.
      requirement: "",
      // «Только при Истончении Реальности N или выше» (Sahara 0-toad-psykers) — null, условия нет.
      veilMin: null,
      testChar: "wp", testMod: 0, action: "half", range: "",
      // wdbc-efyl: (П)-дальность поддержания — своя, отдельная от range,
      // не производная от неё (Concentration/Концентрация: PR×1м/PR×5м).
      sustainRange: "",
      sustainable: false, sustainCost: 1, sustainAction: "free",
      // Тип «Цикл (X)» (core-5 п.7в, rules/psy-cycle.mjs): 0 — Типа нет.
      cycle: 0,
      // Срок без поддержания (core-6 п.1, rules/psy-duration.mjs): пусто — из «Длительное (X)» или нет.
      activeDuration: "", activeUnit: "round",
      // wdbc-5kd: penetration — формула строкой (как damage), не число:
      // «Разрушение» Pen=PR, «Сверхъестественный Шторм» Pen=PR×3.
      damage: "", damageType: "energy", damageSubtype: "", penetration: "0", xFormula: "", vortexPersistent: false, weaponProps: [],
      charDamageStat: "", charDamageFormula: "", profiles: [], variants: [],
      resistChar: "", resistMod: 0, mindEffect: false,
      effect: "", isSustained: false, sustainedDegree: null, sustainedEpr: null, sustainedTargetUuid: "",
      hasWeaponShop: false,
      // wdbc-exjp: Руна Сигиллитов — привязана к ЭТОЙ психосиле, не к актору
      // (module/rules/sigillite-runes.mjs). У всех, кто не Сигиллит, лежит
      // как есть и никем не читается.
      runeLearned: false, runeLearnCost: 0,
      effects: {
        charBonusStat: "", charBonusValue: 0, charBonuses: [],
        armourAll: 0, fearRating: 0, sizeMod: 0, grantedTraits: "",
        weaponBuff: {
          enabled: false, scope: "equipped",
          damageMod: 0, penMod: 0, rangeMod: 0, balanceMod: 0, addProps: []
        }
      },
      bookSource: ""
    },
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"]
  },
  techPower: {
    pack: "tech-powers",
    defaults: {
      description: "", notes: "", discipline: "", subtype: "",
      miracleType: "", extraTypes: [], ratingFormula: "", iron: "", cost: 0, rating: 1,
      cognitionCost: 1, energyCost: 0, costX: false, xValue: 0, process: false,
      sustainCost: 0, sustainEnergy: 0, sustainCostX: false, uniqueProcess: false, sustainAction: "free",
      testSkill: "techUse", testMod: 0, action: "full", sustained: false,
      compiled: false, activeDuration: "", activeUnit: "round", range: "", damage: "", damageType: "energy", damageSubtype: "",
      penetration: 0, penetrationFormula: "", weaponProps: [], effect: "", harmful: false,
      effects: { charBonusStat: "", charBonusValue: 0, charBonuses: [] },
      bookSource: ""
    },
    migratedAway: ["effects.charBonusStat", "effects.charBonusValue"]
  },
  navigatorPower: {
    // 25 сил Книги Пустоты v4 — папка СИЛЫ_НАВИГАТОРА пака психосил (24.12.2026).
    pack: "psychic-powers",
    defaults: {
      description: "", notes: "", xpCost: 0, requirement: "", action: "half",
      sustainable: false, isSustained: false, sustainedDegree: null, testChar: "wp", testMod: 0,
      opposed: false, range: "", powerKind: "Концентрация, Ментальное",
      damage: "", damageType: "energy", penetration: 0, effect: "", bookSource: ""
    }
  },

  // ── Корабль и техника (wdbc-ff4.1.6) ───────────────────────────────────────
  component: {
    pack: "ship-components",
    defaults: {
      kind: "supplemental", power: 0, space: 0, sp: 0, rarity: 0,
      quality: "common", qualityPicks: [], qualityCustom: false,
      hulls: "", aspects: "", bookSource: "", description: "", notes: "",
      essential: false, external: false, damaged: false, status: "intact", onFire: false, depressurized: false,
      lcBonus: 0, pcBonus: 0, modChar: "", modValue: 0, shipProps: [],
      hull:  { spaceMax: 0, powerGen: 0, turnArc: "90°", weaponCapacity: "", hullIntegrity: 0 },
      chars: { speed: 0, manoeuvrability: 0, detection: 0, voidShields: 0, armour: 0, turretRating: 0, hdw: 0 },
      weapon: { wType: "macrobattery", strength: 0, damage: "", crit: 0, range: 0, rangeMin: 0, arc: "", gr: 0, noAmmo: false, spent: 0 }
    }
  },
  shipHull: {
    // Корпус — отдельный тип (не узел): выбирается пикером в шапке листа
    // корабля (sheets/hull-picker.mjs), а не через список Узлов.
    pack: "ship-components",
    defaults: {
      hullClass: "", sp: 0, rarity: 0, quality: "common", qualityPicks: [], qualityCustom: false,
      aspects: "", bookSource: "", description: "", notes: "", shipProps: [],
      hull:  { spaceMax: 0, powerGen: 0, turnArc: "90°", weaponCapacity: "", hullIntegrity: 0, crew: 0 },   // crew — паспорт корпуса, Книга Пустоты v4 (24.12.2026)
      chars: { speed: 0, manoeuvrability: 0, detection: 0, voidShields: 0, armour: 0, turretRating: 0, hdw: 0 }
    }
  },
  cargo: {
    pack: "ship-components",
    defaults: {
      cargoType: "minerals", lc: 1, quantity: 1, quality: "common", rarity: 0,
      baseRarity: "", shipSupply: false, rarityManual: false, xenos: false,
      astartes: false, inHold: false, price: 0, origin: "", consignee: "",
      bookSource: "", description: "",
      // В template.json объявлено не было, но лежит у четырёх грузов пака.
      notes: ""
    }
  },
  torpedo: {
    // Предметов этого типа в паках нет — торпеды заводит сам ГМ.
    pack: null,
    // `notes` — по той же причине, что и у weaponProperty выше.
    defaults: { warhead: "plasma", navSystem: "standard", quantity: 0, description: "", notes: "" }
  },
  celestialBody: {
    // Небесные тела лежат предметами в акторах starSystem, отдельного пака нет.
    pack: null,
    defaults: {
      description: "", notes: "", bodyType: "planet", zone: "", parentId: "",
      starClass: "", starGroup: 0, exotic: false, bodySize: "", gravity: "",
      atmospherePresence: "", atmosphereType: "", climate: "", habitability: "",
      worldClass: "", worldEnv: "", tithe: "", titheExempt: [],
      orbitalFeatures: "", territories: "", government: "", threat: "",
      stationType: "", presence: "", allegiance: "", xenosSpecies: "",
      xenosCustom: "", gmNotes: "", signal: false, scouted: false,
      revealed: false, dynasty: "", extractiums: [], planetUuid: "",
      defense:    { weapons: "", garrison: "", patrols: "", strength: "", notes: "" },
      population: { species: "", size: "", notes: "" },
      improvements: [],
      resources: {
        ore: 0, promethium: 0, adamantium: 0, phlogiston: 0, organics: 0,
        plasteel: 0, weapons: 0, tech: 0, provisions: 0, manpower: 0,
        archeotech: 0, xenotech: 0, heretek: 0, notes: ""
      }
    }
  },
  warpRoute: {
    // Новый тип (wdbc-r0w9), мировых предметов ещё нет в packs-src —
    // проверяются только умолчания, как у cybernetic.
    pack: null,
    defaults: {
      description: "", gmNotes: "", systemAUuid: "", systemBUuid: "",
      category:     { rating: 0, label: "" },
      routeType:    { rating: 0, label: "" },
      lore:         { rating: 0, label: "" },
      illumination: { rating: 0, label: "" },
      stability:    { rating: 0, label: "" },
      features: [],
      plotting: { active: false, points: 0, threshold: 0, attempts: 0, complete: false }
    }
  },
  vehicleGear: {
    pack: "vehicle-equipment",
    defaults: { description: "", notes: "", availability: 0, quality: "common", active: true,
                bookSource: "" }
  },
  vehicleTrait: {
    pack: "vehicle-traits",
    defaults: {
      description: "", notes: "", benefit: "", availability: 0,
      hasRating: false, rating: 0, hasRating2: false, rating2: 0,
      hasRating3: false, rating3: 0,
      // Пять последних флагов в template.json объявлены не были: они появились
      // в библиотеке Черт позже и лежат у всех предметов пака. Умолчание берётся
      // из самой библиотеки (VEHICLE_TRAIT_EFFECTS).
      effects: {
        openTopped: false, manoeuvreMod: 0, spdMod: 0, spdDamageReduce: false,
        noMove: false, swerveDisabled: false, fullMoveSpdMult: 0,
        smallMoveOnly: false, ignoreDifficultTerrain: false, critHalved: false,
        trackHitsToHull: false, siege: false, reloadRapid: false,
        commandBonus: 0, repairBonus: 0,
        deflectorShield: false, deflectorDaemonic: false, ignoreCrewCrits: false,
        autonomous: false, flickerfield: false,
        amphibious: false, ceramitePlating: false, sidecarStructure: false, voidShields: false,
        volatile: false, fallBreaks: false, orbitalDeployment: false,
        onslaught: false, multiTargeter: false, advancedTargeting: false, advancedControls: false,
        sideHatches: false, assaultRamp: false, enclosed: false, sealed: false,
        daemonicAbsorb: false
      },
      bookSource: ""
    }
  },
  smallCraft: {
    // Пак small-craft выведен из системы целиком 16.09.2026 (хоумрул-контент,
    // не переведённый из книги — перенесён в мировой компендиум iz-pepla) —
    // сохранять нечего, проверяются только умолчания, как у cybernetic.
    pack: null,
    defaults: {
      description: "", notes: "", craftKind: "fighter", faction: "", cr: 0,
      crAlt: 0, spd: 0, squadronSize: 0, props: "", rarity: 0, qty: 1,
      state: "stored", strength: "full", turnsOut: 0, role: "independent",
      bookSource: ""
    }
  },

  forcefield: {
    pack: "shields",
    defaults: {
      description: "", notes: "", shieldNature: "technological", shieldType: "dome",
      ratingMin: 1, ratingMax: 35, overloadThreshold: 10, currentRating: 0,
      isSpecialRating: false, equipped: false, status: "inactive",
      quality: "common", availability: 2, weight: 0, drukhari: false,
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке.
      stored: false,
      coverVsSubtype: "", coverVsSubtypeAP: 0,
      overloadDamageFormula: "", overloadFatigueFormula: "", overloadRepairTest: "",
      overloadRetaliateFormula: "", overloadRetaliatePen: 0, overloadRetaliateWarp: false,
      bookSource: "",
      // Снаряжение Легиона — см. комментарий у gear выше.
      legion: false
    }
  },

  // ── Ритуалы (wdbc-5ed, контент — wdbc-qg1) ─────────────────────────────────
  ritual: {
    pack: "rituals",
    defaults: {
      description: "", notes: "", source: "", bookSource: "",
      ritualType: "summon", failureType: "", failureKind: "", record: 0, assistMin: 0, assistMax: 0,
      veilMin: 0, aversionPerFail: 5,
      noTest: false, asMinion: false, asWeapon: false, asMount: false, veilThinner: false, startDestabilize: false,
      demonName: "", demonInf: 0, demonGod: "",
      procedure: "", result: "", cost: "", failureCost: "",
      testSkillScope: "", testSkillKey: "", testSpecialty: "",
      testChar: "int", testMod: 0,
      rollPaths: [], extraMods: [], conditionsGranted: []
    }
  },

  mentalTrauma: {
    // Заводится провалом теста Травмы, в паках таких предметов нет.
    pack: null,
    defaults: { description: "", notes: "", testChar: "wp", testMod: 0 }
  },

  // ── Рунические Вязи (корбук стр. 433-434) ──────────────────────────────────
  runicWeave: {
    pack: "runic-weaves",
    defaults: {
      description: "", notes: "", availability: 0, craftDiff: 0, craftBank: 0,
      surface: "", surfaceKinds: [], installedOnType: "", installedOn: "",
      wornPosition: "", active: false, exposed: false, bookSource: ""
    }
  },

  // ── Дерево принадлежностей ────────────────────────────────────────────────
  // Тип заведён сразу схемой, в template.json его никогда не было, поэтому
  // «умолчания прежнего template.json» здесь читаются как «умолчания, с
  // которыми тип родился»: тест держит их от случайной смены ровно так же.
  faction: {
    pack: "factions",
    defaults: {
      // Поле называется parentKey, а не parent: имя `parent` у любого
      // DataModel занято ссылкой на документ-владелец и схему им закрывало —
      // см. шапку module/data/item/faction.mjs.
      key: "", parentKey: "", alsoIn: [], aliases: [], isLore: false,
      description: "", notes: "", bookSource: ""
    }
  }
};

describe("типы данных предметов", () => {
  // Полей в system.json больше нет вовсе, остался только перечень типов:
  // тип, попавший в этот перечень без схемы, не получит ни одного поля.
  it("у каждого типа из system.json есть схема, и каждая проверена", () => {
    const declared = Object.keys(JSON.parse(fs.readFileSync(
      path.resolve(import.meta.dirname, "../../system.json"), "utf8")).documentTypes.Item);
    expect(Object.keys(ITEM_DATA_MODELS).sort()).toEqual([...declared].sort());
    expect(Object.keys(TYPES).sort()).toEqual([...declared].sort());
  });

  for (const [type, { pack, defaults, migratedAway = [] }] of Object.entries(TYPES)) {
    describe(type, () => {
      const Model = ITEM_DATA_MODELS[type];

      it("пустой предмет получает умолчания прежнего template.json", () => {
        expect(new Model({}).toObject()).toEqual(defaults);
      });

      // Тип без предметов в паках (cybernetic) проверять нечем — сохранность
      // спрашивается у настоящих данных, а их нет.
      it.skipIf(!pack)("документы пака проходят через схему без потерь", () => {
        const docs = packDocuments(pack, type);
        expect(docs.length).toBeGreaterThan(0);

        const lost = [];
        for (const { file, doc } of docs) {
          const after = new Map(leaves(new Model(doc.system).toObject()));
          for (const [key, value] of leaves(doc.system)) {
            if (isEmpty(value) || migratedAway.includes(key)) continue;
            const got = after.get(key);
            // Число, ставшее StringField-полем (wdbc-5kd: penetration — теперь
            // формула строкой, как damage), Foundry сам приводит к строке того
            // же числа при чистке — это не потеря, а ожидаемое поведение поля.
            // Допуск однонаправленный: обратное (строка вместо числа) как было
            // потерей, так и остаётся.
            const coerced = typeof value === "number" && got === String(value);
            if (got !== value && !coerced) lost.push(`${file}: ${key} = ${JSON.stringify(value)}`);
          }
        }
        expect(lost).toEqual([]);
      }, PACK_SCAN_TIMEOUT);
    });
  }

  // Аудит 07.12: орудия внутри машин несут варианты разъёма (Книга Машин); без поля схемы Foundry
  // их отбрасывал, и список «Вариант орудия» на листе техники не появлялся.
  it("орудия внутри техники: варианты разъёма (vehicleMount.options) не теряются", () => {
    const Model = ITEM_DATA_MODELS.weapon;
    const weapons = allPackDocuments("vehicles").flatMap(({ doc }) => (doc.items ?? [])
      .filter(i => i.type === "weapon" && i.system?.vehicleMount?.options?.length));
    expect(weapons.length).toBeGreaterThan(100);
    for (const w of weapons) expect(new Model(w.system).toObject().vehicleMount.options).toEqual(w.system.vehicleMount.options);
  }, PACK_SCAN_TIMEOUT);

  // ── Разовые переезды ──────────────────────────────────────────────────────
  describe("Фракция: parent → parentKey", () => {
    const Faction = ITEM_DATA_MODELS.faction;

    it("строковый ключ переезжает в новое поле", () => {
      expect(new Faction({ parent: "chaos" }).parentKey).toBe("chaos");
    });

    // Прежнее имя поля закрывалось свойством DataModel, и первое же сохранение
    // клало в него документ целиком. Последнее верное значение осталось внутри
    // этого документа — оттуда его и достаём, иначе собранное вручную дерево
    // развалилось бы при обновлении.
    it("документ вместо ключа не теряет прежнее значение", () => {
      const broken = { name: "Несущие Слово", system: { parent: "traitor-legions" } };
      expect(new Faction({ parent: broken }).parentKey).toBe("traitor-legions");
    });

    it("мусор без прежнего значения гасится, а не остаётся объектом", () => {
      expect(new Faction({ parent: { name: "Пусто" } }).parentKey).toBe("");
      expect(new Faction({ parent: {} }).toObject().parent).toBeUndefined();
    });

    it("уже переехавшее поле переезд не трогает", () => {
      expect(new Faction({ parent: "chaos", parentKey: "imperium" }).parentKey).toBe("imperium");
    });
  });
});
