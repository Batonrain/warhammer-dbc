// module/rules/character/armour.mjs
// ════════════════════════════════════════════════════════════════════════════
//  БРОНЯ ЛИСТА: очки брони по локациям, свойства брони, покрытие герметичностью
//  и защита против типов урона (wdbc-neez).
//
//  Третий раздел, вынесенный из prepareCharacterDerived. В отличие от Движения
//  он ничего не принимает из накопителей выше — считает всё сам по надетым
//  предметам, — но ОТДАЁТ четыре величины разделам ниже: их читают Снятый шлем,
//  Вес и Ношение. Поэтому возвращает объект, а не правит только system.
// ════════════════════════════════════════════════════════════════════════════

import { getArmorModEffects, armorModApForLocation } from "../../combat/armor-mods.mjs";
import { resolveArmorProps, aggregateArmorAuto, mergeArmorLocFlags, emptyArmorLocFlags, armorNullers }
  from "../../combat/armor-properties.mjs";
import { qualityEffects } from "../../constants/quality.mjs";
import { fieldModeEffects } from "../../constants/drukhari-armor-fields.mjs";
import { isFeatureEnabled } from "../../constants/features.mjs";
import { PA_TABLES } from "../../constants/power-armour-lore.mjs";
import { foamSealantKeepsSeal } from "../void-air.mjs";

/**
 * @param {object} actor  актор — для надетых предметов
 * @param {object} system system актора, правится на месте
 * @returns {{armorFromItems: object, armorVsType: object, armorVsSubtype: object,
 *           propFlagsByLoc: object, sealedCoverage: object, layersByLoc: object}} величины, которые
 *           читают разделы ниже
 */
export function prepareArmourDerived(actor, system) {
  // ── Броня ─────────────────────────────────────────────────────────────
  const armorFromItems = {
    head: 0, body: 0,
    leftArm: 0, rightArm: 0,
    leftLeg: 0, rightLeg: 0
  };

  // Бонусы AP против типов урона от модов брони (всегда складываются) —
  // chemical добавлен для Protective (wdbc-8b5, «+X AP против урона от
  // среды», DAMAGE_TYPES.chemical), суммируется ниже вместе с остальными.
  const armorVsType = { energy: 0, impact: 0, rending: 0, blast: 0, chemical: 0 };
  // Подвиды урона (wdbc-q0q8) — тот же принцип, что armorVsType выше, но на
  // уровень точнее (DAMAGE_SUBTYPES вместо DAMAGE_TYPES). На 11.09.2026
  // заполняется только через apBonusBySubtype свойств брони (Protective-
  // подобных с auto.apBonusVsSubtype) — ни одно свойство пака им ещё не
  // пользуется, инфраструктура заведена раньше контента.
  const armorVsSubtype = {
    crushing: 0, fragmentation: 0, electrical: 0, flame: 0, laser: 0, toxic: 0
  };
  // «Полный комплект» Sealed (стр. 228, wdbc-8b5): иммунитет к химическому
  // урону, пока не пробита ни одна из 6 закрывающих локаций. По локации —
  // true, если её покрывает (ap[k]>0) хотя бы один надетый непробитый
  // Sealed-предмет; итог — AND по всем шести (нет непокрытой/пробитой
  // локации), считается после цикла ниже.
  const sealedCoverage = {
    head: false, body: false, leftArm: false, rightArm: false, leftLeg: false, rightLeg: false
  };
  // Флаги свойств брони (Conductive/Flak/Soft/Rods/Open/Primitive) по
  // локациям — OR всех надетых предметов, чьё AP в этой локации > 0 (тот же
  // уровень точности, что и у armorVsType выше: не отслеживаем, какой именно
  // предмет «выиграл» Math.max в этой локации). См. module/combat/damage.mjs.
  const propFlagsByLoc = {
    head: emptyArmorLocFlags(), body: emptyArmorLocFlags(),
    leftArm: emptyArmorLocFlags(), rightArm: emptyArmorLocFlags(),
    leftLeg: emptyArmorLocFlags(), rightLeg: emptyArmorLocFlags()
  };

  const layersByLoc = { head: [], body: [], leftArm: [], rightArm: [], leftLeg: [], rightLeg: [] };
  // Бонусы AP против типа урона от ИМЕНОВАННЫХ особенностей (Protective): по
  // типу — максимум среди всех источников, не сумма. Добавляются в armorVsType
  // после цикла, поверх сумм от модов брони.
  const namedBonusMax = {};

  for (const item of actor.items) {
    if (item.type !== "armor" || !item.system.equipped) continue;
    const s = item.system;
    // Эффективная броня этого предмета с учётом установленных модификаций
    const aFx = getArmorModEffects(actor, item);
    const ap = {
      head:     (s.head     || 0) + armorModApForLocation(aFx, "head"),
      body:     (s.body     || 0) + armorModApForLocation(aFx, "body"),
      leftArm:  (s.leftArm  || 0) + armorModApForLocation(aFx, "leftArm"),
      rightArm: (s.rightArm || 0) + armorModApForLocation(aFx, "rightArm"),
      leftLeg:  (s.leftLeg  || 0) + armorModApForLocation(aFx, "leftLeg"),
      rightLeg: (s.rightLeg || 0) + armorModApForLocation(aFx, "rightLeg")
    };
    // Свойства этого предмета брони (Conductive/Flak/Soft/Rods/Open/Primitive)
    // — распространяются на все локации, куда он реально даёт AP (ap[k] > 0).
    // isPowerArmor — не свойство из properties[], а сам armorType предмета:
    // силовой шлем даёт 2 AP на глаза даже при Избирательном в Глаз (книга,
    // «Силовая Броня» — было по ошибке 4, wdbc-x1nz.4).
    // Активный режим поля друкхарийской брони (constants/drukhari-armor-fields.mjs)
    // считается здесь, до свойств: Амортизирующее поле ДАЁТ броне Flak, а
    // Flak — такое же свойство, как вписанное в properties[] (wdbc-j8cn).
    const fld = fieldModeEffects(item);
    const itemProps = resolveArmorProps(item);
    if (fld.flak && !itemProps.some(p => p.key === "flak")) {
      itemProps.push(...resolveArmorProps({ system: { properties: ["flak"] } }));
    }
    const propAuto = aggregateArmorAuto(itemProps, s.propRatings);
    propAuto.isPowerArmor = s.armorType === "power";
    // Best.Q: +2 AP сочленениям и визорам (constants/quality.mjs, apJoints) —
    // читает combat/armor-properties.mjs::resolveArmorAbsorptionAP.
    propAuto.qualityJointAp = qualityEffects(item).auto.apJoints || 0;
    for (const k of Object.keys(ap)) {
      if (ap[k] > 0) propFlagsByLoc[k] = mergeArmorLocFlags(propFlagsByLoc[k], propAuto);
    }
    // Protective (wdbc-8b5): +X AP против DAMAGE_TYPES.chemical. Одноимённая
    // особенность из РАЗНЫХ источников (свойство брони, поле друкхари, второй
    // надетый предмет) не складывается — берётся больший (решение владельца
    // 02.10.2026, protective-4-protective-4). Копим максимум по типу и
    // прибавляем к armorVsType один раз после цикла (та же неточность по
    // локации, что и у остальных armorVsType — см. объявление выше).
    for (const [t, x] of Object.entries(propAuto.apBonusByType)) {
      namedBonusMax[t] = Math.max(namedBonusMax[t] || 0, x);
    }
    for (const [st, x] of Object.entries(propAuto.apBonusBySubtype)) {
      armorVsSubtype[st] = (armorVsSubtype[st] || 0) + x;
    }
    // Sealed «полным комплектом» (wdbc-8b5): локация закрыта непробитым
    // Sealed-предметом — считаем это ниже AND'ом по всем 6 локациям.
    // Wraithbone Regeneration в руках псайкера (aeldari.json) не теряет
    // Sealed при пробитии — та же оговорка, что у Void (rules/void-air.mjs).
    // system.isPsyker — актора, который сейчас в prepareDerivedData (не
    // item.parent.system: тот же документ, но ещё не факт, что уже
    // проставлен во встроенном предмете на подставных тестовых акторах).
    // Герметизирующая Пена (встроенная или модом) — то же исключение
    // (rules/void-air.mjs::foamSealantKeepsSeal, сверка Основной книги, пачка 3).
    const armorIgnoresBreach = s.breached
      && (((s.properties || []).includes("wraithboneRegen") && !!system.isPsyker) || foamSealantKeepsSeal(item, actor));
    if ((s.properties || []).includes("sealed") && (!s.breached || armorIgnoresBreach)) {
      for (const k of Object.keys(ap)) { if (ap[k] > 0) sealedCoverage[k] = true; }
    }

    // Качество брони: Best.Q даёт +1 AP всем частям (сочленения +2 — напоминание).
    const qArmor = qualityEffects(item).auto;
    if (qArmor.apAll) { for (const k of Object.keys(ap)) ap[k] += qArmor.apAll; }
    // Активный режим поля друкхарийской брони: Амортизирующее даёт Protective,
    // Подавляющее — Blunted и штраф чужим психотестам, Рассеивающее — Nimble.
    // Читатели (wdbc-j8cn): Protective — прямо здесь, та же прибавка против
    // DAMAGE_TYPES.chemical, что у свойства брони Protective (X) выше;
    // Nimble — resolve-test.mjs::traitRatingSum; Blunted — rules/blunted.mjs
    // (карточка манифестации); psyMod — правило core.drukhariFieldPsyMod
    // (rules/library/core.mjs); shield — встроенный щит,
    // combat/armor-field-shield.mjs.
    if (fld.protective) {
      system.fieldProtective = Math.max(system.fieldProtective || 0, fld.protective);
      namedBonusMax.chemical = Math.max(namedBonusMax.chemical || 0, fld.protective);
    }
    if (fld.nimble != null)  system.fieldNimble  = fld.nimble;
    if (fld.blunted != null) system.fieldBlunted = fld.blunted;
    if (fld.psyMod)          system.fieldPsyMod  = fld.psyMod;
    if (fld.shield)          system.fieldShield  = fld.shield;

    armorVsType.energy  += aFx.vs.energy;
    armorVsType.impact  += aFx.vs.impact;
    armorVsType.rending += aFx.vs.rending;
    armorVsType.blast   += aFx.vs.blast;

    // Особенность комплекта (истории силовой брони): «Под взглядом богов»
    // даёт +1 ОБ всем зонам, «Уничтоженный и восстановленный» — ±1 по зонам.
    const hist = s.history;
    if (hist?.table && isFeatureEnabled("armourHistories")) {
      const def = PA_TABLES[hist.table]?.entries.find(e => e.name === hist.name);
      if (def?.apAll) for (const k of Object.keys(ap)) ap[k] += def.apAll;
      for (const [k, v] of Object.entries(hist.zones || {})) {
        if (k in ap) ap[k] += Number(v) || 0;
      }
    }

    if (s.stacks) {
      for (const k of Object.keys(ap)) armorFromItems[k] += ap[k];
    } else {
      for (const k of Object.keys(ap)) armorFromItems[k] = Math.max(armorFromItems[k], ap[k]);
    }
    // Слой этого предмета по локациям (wdbc-x1nz.2.81): Мягкая/Проводящая и
    // прочие обнулители снимают AP только своего предмета, поэтому damage.mjs
    // нужен вклад каждого предмета отдельно, в том же порядке сложения.
    const nullers = armorNullers(propAuto);
    for (const k of Object.keys(ap)) {
      if (ap[k] > 0) layersByLoc[k].push({ ap: ap[k], stacks: !!s.stacks, nullers });
    }
  }

  for (const [t, x] of Object.entries(namedBonusMax)) {
    armorVsType[t] = (armorVsType[t] || 0) + x;
  }

  // Укрытие по подвиду урона от активного Защитного поля (Mistshield/Туманный
  // Щит, wdbc-q0q8) — «Пока активен» книги: не сам бросок срабатывания щита
  // (combat/damage.mjs::_rollActiveShield, отдельный d100), а плоская добавка
  // AP ко всем локациям, как обычное Укрытие. Перегруженный/снятый щит эту
  // добавку не даёт — активность держит только status, currentRating тут ни
  // при чём (0 AP через vsSubtype никого не защитит сам по себе).
  for (const item of actor.items) {
    if (item.type !== "forcefield" || !item.system.equipped || item.system.status !== "active") continue;
    const st = item.system.coverVsSubtype;
    if (st && item.system.coverVsSubtypeAP) {
      armorVsSubtype[st] = (armorVsSubtype[st] || 0) + item.system.coverVsSubtypeAP;
    }
  }

  return { armorFromItems, armorVsType, armorVsSubtype, propFlagsByLoc, sealedCoverage, layersByLoc };
}
