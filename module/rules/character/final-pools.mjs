// module/rules/character/final-pools.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ХВОСТ ПЕРЕСЧЁТА ЛИСТА: Инициатива, Когниция Техножреца, Энергия Катушки
//  Потенции и Пси-Рейтинг (wdbc-neez).
//
//  Первый раздел, вынесенный из prepareCharacterDerived (1090 строк). Выбран
//  первым не по важности, а по связям: он последний в функции, поэтому ничего
//  из него не читают следующие разделы — вынести его нельзя было сломать
//  порядок вычислений.
//
//  Все четыре величины считаются из уже готовых чисел и ни одного прохода по
//  предметам не делают: то, что приходит аргументами, накоплено разделами выше.
//  Это и есть причина, по которой «один проход по предметам» и «разбиение по
//  разделам» — противоположные требования (см. wdbc-uvap): единый проход
//  связывает разделы общими накопителями, а разбиение их развязывает.
// ════════════════════════════════════════════════════════════════════════════

import { strainPrCap } from "../blossom-strains.mjs";
import { itemHasName } from "../predicates.mjs";
import { psyRatingFromTalents, minionHasPsykerTrait } from "../psyker.mjs";
import { vampirePsyRating } from "../vampire-thirst.mjs";
import { hasRuleFlag, ruleFlagLabels } from "../flags.mjs";
import { hasAbility } from "../ability-by-key.mjs";
import { astralConverterBase } from "../malagra-talents.mjs";
import { initiativeCharKey, fastestHandBonus, initiativeHint,
         INITIATIVE_DEFAULT_CHAR } from "../initiative.mjs";
import { legacyInstinctiveInitiativeBonus, legacyForewarnedInitiativeBonus } from "../legacy-weapon.mjs";
import { apocryphaMax, hasApocryphaCoil } from "../technomystic-resources.mjs";
import { coilsEnergyMaxBonus, coilsInitiativeBonus } from "../electropriest.mjs";
import { brokenChainsPrBonus } from "../wild-psyker-talents.mjs";
import { darkArtsPrCap } from "../warlock-talents.mjs";
import { frameCognitionMaxMod, frameCognitionRegenMod, frameEnergyMaxMod } from "../frames.mjs";

/**
 * бPR от Таланта «Psy Rating» — в подготовленные данные ДО эффектов (зовёт
 * WarhammerActor#prepareBaseData). Раньше сумма Таланта ложилась здесь же, в
 * хвосте пересчёта, поверх уже применённого эффекта на system.psyker.rating, и
 * прибавка Мастера пропадала (jj2e). Разницу «после эффекта − хранимое» к сумме
 * не прибавляем: «сделать равным 8» дало бы 5 + 8.
 * talentRating — не в схеме (производное): отметка «сумма уже лежит в rating»,
 * null — Таланта нет, бPR хранимый.
 *
 * Порванные Цепи (Дикий Псайкер): +3 бPR. Только поверх Таланта: хранимое поле (бестиарий/NPC без
 * Таланта) задаётся статблоком целиком и уже включает прибавку — иначе каждая правка поля на листе
 * записывала бы +3 сверху.
 */
export function layTalentPsyRating(actor, system = actor.system) {
  const psyker = system?.psyker;
  if (!psyker) return;
  const derivedPR = psyRatingFromTalents(actor.items);
  psyker.talentRating = derivedPR === null ? null : derivedPR + brokenChainsPrBonus(actor);
  if (derivedPR !== null) psyker.rating = psyker.talentRating;
}

/**
 * @param {object} actor            актор — для возможностей (hasRuleFlag) и предметов
 * @param {object} system           system актора, правится на месте
 * @param {object} deps
 * @param {object} deps.chars       готовые характеристики (system.characteristics)
 * @param {number} deps.agBonus     бонус Ловкости
 * @param {number} deps.traitInitMod вклад Черт в Инициативу (легаси-петля)
 * @param {number} deps.implantEnergyMax прибавка имплантов к максимуму Энергии
 * @param {number} deps.implantCoilEnergyMax часть её, что даёт сам имплант «Катушка Потенции» (база Апокрифы)
 * @param {number} deps.sustainedCost стоимость поддерживаемых психосил
 * @param {number} deps.implantCompBonus прибавка имплантов к Совместимости
 * @param {boolean} deps.techFocusInstalled установлен ли Техно-Фокус
 */
export function prepareFinalPools(actor, system, { chars, agBonus, traitInitMod,
                                                   implantEnergyMax, implantCoilEnergyMax = 0, sustainedCost,
                                                   implantCompBonus, techFocusInstalled }) {
  // ── Инициатива ────────────────────────────────────────────────────────
  // Хранит Ag.bonus + модификаторы Талантов (Combat Formation, Paranoia).
  // Сам бросок = 1d10 + system.initiative. Читаем текущее значение ДО
  // перезаписи (wdbc-v9a7): kind:"characteristic" с charKey:"initiative"
  // (apps/mechanics.mjs) выдаётся как embedded ActiveEffect с ключом
  // system.initiative, фаза "final" — применяется Foundry раньше этой
  // строки, и без чтения назад перезапись стёрла бы вклад Мутаций
  // («Безголовый» −2) тем же способом, каким раньше терялся sizeMod
  // Астартес (см. комментарий у traitSizeMod выше).
  //
  // Чем считать (Боевое Построение — I.b, Чувство Боя — P.b), сколько раз
  // кидать (Молниеносные Рефлексы, Эльдарское Тело) и надбавка Самой Быстрой
  // Руки живут в module/rules/initiative.mjs (wdbc-7zzr).
  const initChar  = initiativeCharKey(actor, chars);
  const initBonus = initChar === INITIATIVE_DEFAULT_CHAR ? agBonus : (chars[initChar]?.bonus ?? agBonus);
  // На лист кладётся только ПОДСКАЗКА: сам ключ характеристики и число бросков
  // отдельными полями заводить незачем — их спрашивают у rules/initiative.mjs
  // напрямую (так делает боевой трекер, documents/combatant.mjs), а поле,
  // которое никто не читает, со временем начинает врать молча.
  system.initiativeHint  = initiativeHint(actor, chars);
  // Инстинктивное/Без Предупреждения, Оружие Наследия (wdbc-1rno.35,
  // versatile 1-2/9-9, wdbc-1rno.47): те же плоские надбавки, что fastestHandBonus
  // выше — не ActiveEffect, пересчитываются каждый цикл (см. заголовок
  // rules/legacy-weapon.mjs::legacyInstinctiveInitiativeBonus).
  const legacyInitBonus = legacyInstinctiveInitiativeBonus(actor)
                        + legacyForewarnedInitiativeBonus(actor, chars.inf?.bonus);
  system.initiative = initBonus + fastestHandBonus(actor, chars) + legacyInitBonus
                    + (traitInitMod || 0) + (Number(system.initiative) || 0);
  // Катушки Электрожреца без одежды: +W.b к Инициативе (rules/electropriest.mjs).
  system.initiative += coilsInitiativeBonus(actor);

  // ── Когниция (Техножрец) ───────────────────────────────────────────────
  // Пул Когниции = Int.bonus; в начале Хода восстанавливается ½ Int.b.
  // Virtual Memory / Виртуальная Память (technomystic.core.virtualMemory):
  // подключённый к Ноосфере — +2 к максимуму за каждое взятие (до 3 раз,
  // книга); «лишняя» при отключении не хранится отдельно — просто падает
  // максимум, как и говорит Талант.
  if (system.cognition) {
    const ib = chars.int?.bonus ?? 0;
    const virtualMemoryCopies = system.noosphereConnected
      ? Math.min(3, ruleFlagLabels(actor, "technomystic.core.virtualMemory").length) : 0;
    // Фреймы (rules/frames.mjs): Максимус +5 к максимуму; Лексмеханик +1,
    // Эксплоратор −1 к восстановлению в Ход.
    system.cognition.max   = ib + virtualMemoryCopies * 2 + frameCognitionMaxMod(actor);
    // Кибердьякон (Скитарии): «генерирует на 1 ⚙ в Ход меньше».
    const cyberdeacon = [...(actor.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Cyberdeacon")) ? -1 : 0;
    system.cognition.regen = Math.max(0, Math.ceil(ib / 2) + frameCognitionRegenMod(actor) + cyberdeacon);
  }

  // ── Энергия (Катушка Потенции) + Техночудеса Кибернетики Механикум ──────
  // energy.max — база (ручной ввод); maxTotal = база + бонусы имплантов
  // (Мотивные Банки +5 и т.п.). Активация/зарядка используют maxTotal.
  // Power Cache / Силовой Заряд (technomystic.core.powerCache): +½I.b
  // (окр.▲) к максимальному заряду — НЕ действует на Катушку Апокрифу (та
  // не входит в system.energy вовсе, см. apocryphaCoil — отдельный пул).
  if (system.energy) {
    const powerCacheBonus = hasRuleFlag(actor, "technomystic.core.powerCache")
      ? Math.ceil((chars.int?.bonus ?? 0) / 2) : 0;
    // Катушки Электрожреца: +W.b к максимуму заряда (rules/electropriest.mjs).
    // Фреймы (rules/frames.mjs): Лексмеханик −2, Максимус +5.
    const coilsMax = coilsEnergyMaxBonus(actor) + frameEnergyMaxMod(actor);
    system.energy.bonusMax = implantEnergyMax + powerCacheBonus + coilsMax;
    // Астральный Конвертер (Малагра): «Катушка Потенции с 10 зарядами» — база не ниже 10.
    const energyBase = Math.max(system.energy.max || 0, astralConverterBase(actor));
    system.energy.maxTotal = Math.max(0, energyBase + implantEnergyMax + powerCacheBonus + coilsMax);
    if ((system.energy.value || 0) > system.energy.maxTotal)
      system.energy.value = system.energy.maxTotal;
    // Катушка Апокрифа (technomystic.core.apocryphaCoil, пачка J, решения
    // владельца 26.10 и 27.10.2026): максимум — ручная база + ТОЛЬКО имплант «Катушка
    // Потенции» (Мотивные Банки и прочие импланты, Силовой Заряд и Таланты не входят). Талант опознаётся по
    // возможности ИЛИ по имени: копия на акторе до «Обновить мир» ещё без записи.
    if (system.apocryphaEnergy) {
      const hasCoil = hasRuleFlag(actor, "technomystic.core.apocryphaCoil") || hasApocryphaCoil(actor);
      system.apocryphaEnergy.max = hasCoil
        ? apocryphaMax({ manualMax: system.energy.max, implantMax: implantCoilEnergyMax }) : 0;
      // Заряд обрезаем только при Таланте: снятый Талант не должен стирать хранимое число.
      if (hasCoil && (system.apocryphaEnergy.value || 0) > system.apocryphaEnergy.max)
        system.apocryphaEnergy.value = system.apocryphaEnergy.max;
    }
  }
  // Бонус к тесту Компенсатора (лучший среди имплантов) и установленные
  // Технофокусы (Железо) — для активации Техночудес и показа на листе.
  system.techCompBonus   = implantCompBonus;
  system.techFocus       = techFocusInstalled;

  // ── Пси-Рейтинг ────────────────────────────────────────────────────────
  // Базовый PR — по умолчанию хранимое поле (бестиарий/NPC задают его прямо
  // статблоком, без Таланта). Если на акторе есть Талант «Psy Rating /
  // Пси-Рейтинг» — он замещает хранимое значение, предмет становится
  // источником истины (psyRatingFromTalents в module/rules/psyker.mjs).
  // Миньон, купивший комплексную Черту «Psyker / Псайкер» (minion-traits.mjs:
  // «Даёт Psyker (PR 1)»), раньше псайкером не считался: все читатели смотрят
  // флаг system.isPsyker, а Черта его не ставила (dbc-114/55-15, 13.11.2026).
  // Только для Миньонов — у персонажей/рас флаг ведёт чарген, а wasPsykerBefore
  // (Метка Тзинча) должна по-прежнему отличать «был псайкером до Метки».
  if (!system.isPsyker && system.psyker && minionHasPsykerTrait(actor)) {
    system.isPsyker = true;
    if (!system.psyker.rating) system.psyker.rating = 1;
  }
  // Вампир со Стадии 2: «как псайкер с бPR 3» (дальше 4/5/6) — платит Жаждой (rules/vampire-thirst.mjs).
  const vampPR = system.psyker ? vampirePsyRating(actor) : 0;
  if (vampPR) {
    system.isPsyker = true;
    system.psyker.rating = Math.max(Number(system.psyker.rating) || 0, vampPR);
  }
  if (system.psyker) {
    // Сумма Таланта уже лежит в rating с фазы базы, поверх неё — эффекты. Пересчёт без
    // фазы базы (раздел позвали отдельно) кладёт её сам.
    if (system.psyker.talentRating === undefined) layTalentPsyRating(actor, system);
    system.psyker.ratingFromTalent = system.psyker.talentRating !== null;

    // sustainedCost уже посчитан выше, в общем проходе по actor.items
    // (вместе с autoPsyCost) — тот же item.type "psychicPower".
    // Руническая Вязь «Стальной Гриммуар» (wdbc-unku): снимает штраф −1 эPR
    // за поддержание одной силы. Схема не различает, какая именно сила
    // «вписана» в Гриммуар — прощаем 1 очко суммарной стоимости поддержания
    // в целом (только если что-то вообще поддерживается).
    if (sustainedCost > 0 && hasRuleFlag(actor, "runicWeave.steelGrimoire")) {
      sustainedCost = Math.max(0, sustainedCost - 1);
    }
    // Тёмные Искусства (Чернокнижник): «Не может поднимать PR выше своего Cor.b».
    const darkCap = darkArtsPrCap(actor);
    if (darkCap != null) system.psyker.rating = Math.min(Number(system.psyker.rating) || 0, darkCap);
    system.psyker.sustain       = sustainedCost;
    system.psyker.currentRating = Math.max(0, (system.psyker.rating || 0) - sustainedCost);
    // Поксус (Цветение): «её PR не может превышать 7».
    const strainCap = strainPrCap(actor);
    if (strainCap != null) {
      system.psyker.currentRating = Math.min(system.psyker.currentRating, strainCap);
      // бPR тоже: потолок манифестации (rules/psyker-talents.mjs::manifestPrCeiling) читает его (ревью).
      system.psyker.rating = Math.min(Number(system.psyker.rating) || 0, strainCap);
    }
    // Не в схеме (производное): тPR без пола 0 — «тPR < 0 — все поддерживаемые развеиваются»
    // (книга стр. 289, combat/psychic-sustain.mjs::overstretchedTriggered).
    system.psyker.rawRating = (system.psyker.rating || 0) - sustainedCost;
    // «Независимо от обстоятельств всегда считается Связанным» (Серый
    // Человек, wdbc-gzuf) — Природа Дара выставляется один раз в чаргене
    // (дропдаун), но здесь пересчитывается каждый цикл, так что ручная
    // смена значения на листе тут же откатывается обратно.
    // Владыка Тьмы и Тёмные Искусства — и по имени: копия, взятая до записи
    // в паке, ключа не несёт (приёмка #581).
    if (hasAbility(actor, "psyker.alwaysBound", "Lord of Darkness", "trait")
        || hasAbility(actor, "", "Dark Arts", "trait")) system.psyker.class = "bound";
  }
}
