// module/apps/effects.mjs
// ════════════════════════════════════════════════════════════════════════
//  Вкладка «Эффекты» на листе предмета — общая для всех типов.
//  Каждый эффект — стандартный embedded ActiveEffect Foundry; вкладка
//  создаёт/удаляет/переключает их (компендиум-библиотека warhammer-dbc.
//  effects, из которой раньше был готовый пикер, — удалена: всё авторится
//  через единый Конструктор, см. module/apps/mechanics.mjs).
// ════════════════════════════════════════════════════════════════════════

import { toggleParentId, isToggleOn } from "../rules/toggle-abilities.mjs";
import { visionAidBlocked } from "../rules/vision-aids.mjs";
import { diseaseEffectsSuppressed } from "../rules/disease-immunity.mjs";
import { zombieTalentSuppressed } from "../rules/plague-zombie.mjs";
import { machineOutranked } from "../rules/flesh-is-weak.mjs";
import { activeRunicWeaveId, siblingRunicWeaves, isOuterWeaveDamaged } from "../rules/runic-weave.mjs";
import { isImplantActive } from "../rules/item-gates.mjs";
import { entryWhenOk } from "../rules/mech-when.mjs";
import { psyTimedActive } from "../rules/psy-duration.mjs";
import { queueByItem } from "../helpers/item-queue.mjs";

/**
 * Активен ли предмет прямо сейчас (по его собственным полям состояния) —
 * т.е. должны ли его эффекты (и связанные выдачи — см. syncGrantedEquipment
 * в mechanics.mjs) действовать. Разные типы «активны» по-разному: оружие/
 * броня — когда снаряжены, мод — когда установлен на носитель (и, если он
 * включаемый, ещё и включён), психосила/сила навигатора — пока поддержи-
 * вается (или пассивна), имплант — когда хирургически установлен И не
 * неисправен (flags.warhammer-dbc.installed/disabled — те же флаги, что
 * читает gate в module/documents/actor.mjs для старой системы эффектов, и
 * что ставит Хирургеон). Прочие типы
 * (таланты, черты и т.п.) эффектов не выключают в принципе — там нет
 * отдельного «активен ли предмет», эффект действует всегда, пока предмет
 * на акторе. Исключение — подспособность переключаемой способности: у неё
 * своё «включена/выключена» независимо от типа (см. ниже).
 */
/**
 * Требует ли это снаряжение, чтобы его НАДЕЛИ, прежде чем оно заработает
 * (wdbc-9h7g). Признак — заполненное system.worn, то есть книга сказала, КУДА
 * предмет надевается: противогаз («Голова (И)»), хамелеолиновый плащ, откатная
 * перчатка («Кисть»). Снаряжение без такой пометки — хим-лаборатория,
 * анализатор химии — работает от применения, а не от ношения, и тумблера
 * «надето» не получает: спрашивать «надел ли ты лабораторию» бессмысленно.
 *
 * Почему не «всё снаряжение подряд»: тогда каждая мелочь в рюкзаке требовала бы
 * галочки, а забытая галочка молча гасила бы бонус. Пустое worn — вещь работает
 * как раньше (отказ в безопасную сторону).
 */
export function gearRequiresWearing(sys) {
  return !!String(sys?.worn ?? "").trim();
}

export function isItemActive(item) {
  // Зрящие Рога (Majestic Horns 9, wdbc-1rno.10): авточувства и визоры
  // не действуют, пока такая мутация на акторе (rules/vision-aids.mjs).
  if (visionAidBlocked(item)) return false;
  // Метка Нургла (defence.diseaseEffectsImmune, task-0469-c5ab): «иммунитет к
  // негативным эффектам болезней» — болезнь у носителя не действует (её записи
  // charRecovery и эффекты гаснут). Возможность читается с предметов актора
  // напрямую, не через hasRuleFlag: этот вызов делает сам сбор правил.
  if (diseaseEffectsSuppressed(item, isItemActive)) return false;
  // Чумной Зомби / Зомби Фидаэ: Таланты гаснут (кроме оружейных у Зомби Чумы Неверия).
  if (zombieTalentSuppressed(item)) return false;
  // Machine из двух источников: действует только больший рейтинг.
  if (machineOutranked(item)) return false;
  return isItemActiveBase(item);
}

function isItemActiveBase(item) {
  const sys = item.system || {};
  // Подспособность переключаемой способности (Локус Герольда и подобные,
  // module/rules/toggle-abilities.mjs) активна ровно тогда, когда её включили
  // кнопкой на листе. Проверка идёт ДО switch по типу: подспособность обычно
  // Черта или Талант, а они в switch попадают в default «активен всегда» —
  // выключатель там бы утонул.
  if (toggleParentId(item)) return isToggleOn(item);
  // Талант/Черта погашенного Архетипа (Сила Из Плоти, Соглашение Доблести —
  // rules/archetype-suppression.mjs, флаг ставит apps/mechanics.mjs::syncArchetypeSuppression).
  if ((item.type === "talent" || item.type === "trait") && item.flags?.["warhammer-dbc"]?.archetypeSuppressed) return false;
  // Выключенный Дар Одержимого (флаг giftOff, sheets/tabs/possession.mjs) — Механика и эффекты гаснут.
  if (item.type === "talent" && item.flags?.["warhammer-dbc"]?.giftOff) return false;
  switch (item.type) {
    case "weapon": case "armor": return !!sys.equipped;
    // Снаряжение (wdbc-9h7g): носимое — по своему тумблеру «надето», прочее —
    // как раньше, активно фактом владения. См. gearRequiresWearing выше.
    // Включаемое (wdbc-x1nz.2, тот же тумблер, что у armorMod/weaponMod ниже) —
    // отдельная ось от ношения: Мучитель не носится (worn пусто), но бонус
    // должен требовать явного включения, а не просто лежать в разгрузке.
    // «Носится» и «включаемое» проверяются независимо — предмет может быть
    // и тем, и другим сразу, тогда нужны оба условия.
    case "gear":
      if (gearRequiresWearing(sys) && !sys.equipped) return false;
      if (sys.activatable && !sys.active) return false;
      return true;
    // Инструмент (wdbc-x1nz.2): раньше не имел вовсе состояния «активен ли» —
    // любой tool в инвентаре давал свою механику Конструктора, даже лежащий в
    // рюкзаке (найдено на Ауспексе — effect-текст требует «занимает руку»,
    // код это не проверял). Включаемое — тот же тумблер, что у gear выше;
    // не включаемый инструмент по-прежнему активен фактом владения.
    case "tool": return sys.activatable ? !!sys.active : true;
    case "armorMod": case "weaponMod": {
      if (!sys.installedOn || (sys.activatable && !sys.active)) return false;
      // Снятый шлем гасит системы шлема (кроме вокс-линка) — то же правило, что
      // combat/armor-mods.mjs::getInstalledArmorMods; нужно живым запросам (Авточувства).
      if (item.type === "armorMod" && sys.modGroup === "helmet" && item.parent?.system?.helmetOff
          && !/вокс|vox/i.test(item.name || "") && helmetlessRuleOn()) return false;
      // Носитель в рюкзаке механику не даёт: так считал старый расчёт
      // модификаций брони (getInstalledArmorMods в combat/armor-mods.mjs), и
      // эффекты, забравшие эту механику, обязаны считать так же.
      // Потолок: снятый шлем и требование силовой брони у систем сюда не
      // заведены — их по-прежнему знает только getInstalledArmorMods, то есть
      // старое поле. Заводить, когда такая механика уедет в эффект.
      const host = item.parent?.items?.get(sys.installedOn);
      if (host) return !!host.system?.equipped;
      // Носителя по ссылке нет — и это два разных случая (wdbc-z6em):
      //   • предмет вообще не на акторе (компендиум, боковая панель) —
      //     носителя там и не может быть, судим по своим полям, как раньше;
      //   • предмет НА АКТОРЕ, а носителя с таким id нет — значит вещь, в
      //     которую мод вставлен, удалили. Мод осиротел, и его бонусы обязаны
      //     погаснуть вместе с носителем, а не остаться висеть на персонаже.
      // Так же — «нет носителя на акторе, значит неактивна» — этот случай уже
      // считает module/rules/character.mjs (isActiveArmorMod).
      return !item.parent;
    }
    // Поддерживается — или включена на срок после манифестации (core-6 п.1, rules/psy-duration.mjs).
    case "psychicPower": return !!sys.isSustained
      || psyTimedActive(item, { worldTime: globalThis.game?.time?.worldTime ?? 0, combat: globalThis.game?.combat ?? null });
    case "techPower": {
      if (sys.sustained || sys.miracleType === "passive") return true;
      // Срок без Процесса после успешной активации (пачка Ж, system.activeDuration).
      if (psyTimedActive(item, { worldTime: globalThis.game?.time?.worldTime ?? 0, combat: globalThis.game?.combat ?? null })) return true;
      // Славословие (X): по книге скомпилированное Славословие «считается как
      // Процесс с Ценой ½X Когниции, пока его не используют» — т.е. активно
      // ровно пока держится компиляция, тем же смыслом, что sustained у
      // остальных техночудес (см. wdbc-yu32). Компенсатор/Манипула/Анима/
      // Доктрина/Императив тут ни при чём — они не про удерживаемое
      // состояние предмета-источника (см. разбор в тикете).
      const isSlavo = sys.miracleType === "slavoslovie" || (sys.extraTypes || []).some(e => e.type === "slavoslovie");
      return isSlavo && !!sys.compiled;
    }
    case "navigatorPower": return !!sys.isSustained;
    case "implant":
      // Правило одно, в листе rules/item-gates.mjs (общее с остальными читателями).
      return isImplantActive(item);
    case "runicWeave": {
      // Выгоревшая вязь (Жнец после 3 применений, rules/runic-weave.mjs) свойств больше не даёт.
      if (item.flags?.["warhammer-dbc"]?.runeBurnedOut) return false;
      // "region" (помещение/стены) — не читается отсюда вовсе: живой пересчёт
      // там клонирует предмет-источник тем, чей токен стоит в Region (см.
      // module/regions/runic-weave-zone.mjs), а сам клон сюда попадает уже
      // БЕЗ installedOnType (toObject снимает флаг привязки, не поле схемы —
      // достаточно оставить его "активным всегда", как трейт/талант).
      if (sys.installedOnType === "region") return true;
      // "vehicle" — сама вязь embedded-предметом на акторе техники: сам факт
      // владения ей И есть нанесение, отдельного «носителя» нет.
      if (sys.installedOnType === "vehicle") return true;
      // "carrier" (по умолчанию, включая старые/непроставленные данные) —
      // на конкретном предмете (броне/оружии/держателе) того же актора.
      if (!sys.installedOn) return false;
      const host = item.parent?.items?.get(sys.installedOn);
      if (!host) return true; // предмет пака/битая ссылка — судим по своим полям
      if (!isItemActive(host)) return false;
      if (host.type === "armorMod") return !!sys.active; // держатель (Загадка Маата) — ручной тумблер
      // Внешняя вязь на броне, потерявшей AP, повреждена до ремонта (core-9 п.1.1).
      if (isOuterWeaveDamaged(item, host, item.parent?.system?.armorCorrosion)) return false;
      // Правило «кто из вязей действует» живёт одно — в rules/runic-weave.mjs
      // (Collection.filter отдаёт массив, спред-копия всех предметов не нужна).
      const siblings = siblingRunicWeaves(item.parent?.items, item)
        .map(i => ({ id: i.id, wornPosition: i.system?.wornPosition || "" }));
      return activeRunicWeaveId(siblings) === item.id;
    }
    // Мутация/Дар (wdbc-egll) — по умолчанию действует всегда, как Талант/
    // Черта (activatable:false у подавляющего большинства). Часть даёт
    // эффект только «активированным» книжным действием на время (Живое
    // Оружие — полудействие+1 Бесчестия, до конца боя/сцены) — у таких
    // activatable:true, и тогда решает ручной тумблер system.active (тот же
    // паттерн, что у armorMod/weaponMod выше, без требования носителя).
    //
    // Кроме того, мутация/Дар Бога может быть подавлена Чистой Формой
    // (rules/mutation-suppression.mjs, wdbc-1rno: «1 час концентрации
    // подавляет все мутации, теряя их эффекты») — flags.warhammer-dbc.
    // suppressed, тот же общий рубильник, что у прочих «выключаемых» типов
    // выше, просто источник переключения другой (не toggleParentId, а сама
    // Чистая Форма извне). Проверяется раньше activatable: подавленная
    // мутация неактивна независимо от собственного тумблера. `?.` —
    // item-rules.mjs::rulesFromItemMechanics вызывает isActive() на КАЖДОМ
    // типе предмета актора без разбора (в т.ч. лёгкие тестовые моки чужих
    // наборов правил, напр. test/rules/weapon-training.test.mjs, у которых
    // нет getFlag) — без страховки любой не-mutation-специфичный мок с
    // type:"mutation" ронял бы весь сбор правил TypeError'ом, а не только
    // про суть теста.
    case "mutation":
      if (item.getFlag?.("warhammer-dbc", "suppressed")) return false;
      // Сверхъестественная мутация/Дар в Пустоте Парии (rules/null-zones.mjs) —
      // свой флаг, чтобы выход из ауры не снял подавление Чистой Формы.
      if (item.getFlag?.("warhammer-dbc", "nullSuppressed")) return false;
      // Подавлена самим носителем на срок (Пылающее Тело: тест W+0 гасит пламя
      // и все его эффекты на 1 час — combat/burning-body.mjs, wdbc-1rno.16).
      if (item.getFlag?.("warhammer-dbc", "selfSuppressed")) return false;
      if (sys.activatable) return !!sys.active;
      return true;
    // Талант с ручным тумблером (Солипсизм: «проиграв социальное
    // взаимодействие… Талант перестаёт работать, пока не победит»): состояние
    // «потерял» ставит игрок/ГМ кнопкой в строке Таланта. Флаг на предмете, а не
    // поле схемы — тот же приём, что suppressed у Мутации выше. Действует
    // по умолчанию: без флага manualOff Талант активен как любой другой.
    case "talent":
      return !item.flags?.["warhammer-dbc"]?.manualOff;
    // Препарат (Струп: «в течение 1 часа… иммунитет к негативным эффектам
    // болезней», core стр. 279): запись Конструктора на препарате действует, пока
    // он ПРИНЯТ и идёт основной эффект, — тот же признак, по которому лист
    // прибавляет statMods (rules/character.mjs, activeEffect). Лежащий в сумке
    // или в пост-эффекте препарат механики не даёт. Раньше у препарата ветки не
    // было и любая его запись Конструктора действовала бы всегда; препаратов с
    // такой записью в паке не было (проверено 25.10.2026), кроме Струпа.
    case "drug":
      return !!sys.activeEffect?.isActive && !sys.activeEffect?.isAfterEffect;
    // Болезнь (wdbc-dbveg, решение владельца 25.10.2026): «болезнь действует
    // только когда включена». Раньше ветки не было и записи Конструктора болезни
    // (charRecovery у Гнили Нургла, Трескающихся Костей, Хрупкой Комы, Цветения,
    // Проклятия Гнили) работали, даже если заражение отбито и болезнь выключена.
    // Тумблер — система system.active (кнопка «Действует» на листе, провал теста
    // заражения — combat/disease-infection.mjs). Иммунитет Метки Нургла гасит и
    // включённую болезнь — он проверяется выше, в isItemActive.
    // Уже выданным копиям active=true проставляет migrations/disease-active.mjs.
    case "disease":
      return !!sys.active;
    default: return true;
  }
}

/**
 * Синхронизирует `disabled` у ВСЕХ эффектов предмета с его текущим активным
 * состоянием (экипировка/установка/sustain — см. isItemActive). Вызывается
 * после любого update, меняющего это состояние. Явный override нужен там, где
 * состояние ставится не флагом предмета, а вызывающим кодом.
 */
/**
 * Пересчитать эффекты модификаций, установленных в ЭТОТ носитель (wdbc-z6em).
 *
 * Нужна там, где состояние поменялось у носителя, а не у самой модификации:
 * носитель сняли (sheets/tabs/gear.mjs::setEquipped) или УДАЛИЛИ вовсе
 * (Hooks.on("deleteItem"), warhammer-dbc.mjs). isItemActive в обоих случаях
 * уже отвечает «неактивна», но сохранённый флаг ActiveEffect.disabled сам не
 * пересчитывается — update пришёл не моду.
 *
 * Живая проверка 06.09.2026: без этого вызова бонус модификации продолжал
 * висеть на персонаже после удаления брони, хотя предикат был верный, а
 * юнит-тест на него — зелёный.
 *
 * @param {Actor}  actor   владелец модификаций
 * @param {string} hostId  id носителя, состояние которого поменялось
 */
export async function syncOrphanedModEffects(actor, hostId) {
  if (!actor || !hostId) return;
  for (const mod of actor.items ?? []) {
    if (mod.system?.installedOn === hostId) await syncItemEffectsDisabled(mod);
  }
}

// Типы, у которых isItemActive решают только их собственные поля надетости/включения/установки.
const STATE_SYNC_TYPES = new Set(["armor", "weapon", "armorMod", "weaponMod", "gear", "tool"]);

/**
 * Надетость/включение/установку сменили НЕ кнопкой листа актора (лист предмета,
 * макрос, правка ГМа) — disabled эффектов предмета и модов его носителя следом.
 * QA 28.12: выключатель Магнетических Подошв на листе мода менял поле, а −10 A
 * оставался прежним. Вызывается из хука updateItem; сверка идемпотентна, кнопки
 * листа, которые сверяют сами, лишних обновлений не получат.
 */
export async function syncEffectsOnStateChange(item, changed) {
  const s = changed?.system;
  if (!s || !STATE_SYNC_TYPES.has(item?.type) || !item.parent) return;
  if (s.equipped === undefined && s.active === undefined && s.installedOn === undefined
      && s.activatable === undefined) return;
  await syncItemEffectsDisabled(item);
  if (s.equipped !== undefined) await syncOrphanedModEffects(item.parent, item.id);
}

/**
 * Эффект записи Конструктора с условием «Когда» (Чемпион-Терминатор: +5 к WS
 * только в Терминаторской броне, sahara 5-5134) включён, лишь пока условие
 * выполнено. Эффекты ИЛИ-выбора пересборка syncMechanicsEffects не трогает —
 * их создаёт один раз диалог выдачи, — поэтому условие проверяется здесь, при
 * каждой сверке disabled. Эффект без метки записи или записи без «Когда» —
 * всегда проходит.
 */
// Своя копия поиска записи по id (apps/mechanics.mjs::findMechEntryById):
// импорт mechanics.mjs отсюда замыкает круг в графе источников правил
// (test/rules/source-registry-acyclic.test.mjs).
function findEntry(groups, id) {
  for (const g of groups || []) {
    for (const e of g.entries || []) {
      if (e.id === id) return e;
      const nested = e.kind === "group" && e.group ? findEntry([e.group], id) : null;
      if (nested) return nested;
    }
  }
  return null;
}

function effectEntry(item, fx) {
  const entryId = fx.getFlag?.("warhammer-dbc", "mechEntry");
  if (!entryId || !(item.parent instanceof Actor)) return null;
  const mechanics = item.getFlag?.("warhammer-dbc", "mechanics");
  const entry = findEntry(Array.isArray(mechanics) ? mechanics : [], entryId);
  return entry?.when && Object.keys(entry.when).length ? entry : null;
}

function effectWhenOk(item, fx) {
  const entry = effectEntry(item, fx);
  return !entry || entryWhenOk(item.parent, entry, item);
}

/**
 * Пересверяет эффекты предметов актора, чьё включение зависит от состояния
 * АКТОРА (условие «Когда» записи): сняли/надели броню — бонус гаснет/возвращается.
 */
export async function syncWhenGatedEffects(actor) {
  for (const item of actor?.items ?? []) {
    const fxs = item.effects?.contents ?? item.effects ?? [];
    if (fxs.some(fx => effectEntry(item, fx))) await syncItemEffectsDisabled(item);
  }
}

/** Включить/выключить эффекты предмета — в общей очереди предмета (helpers/item-queue.mjs). */
export function syncItemEffectsDisabled(item, activeOverride) {
  return queueByItem(item, () => syncItemEffectsDisabledNow(item, activeOverride));
}

/** То же без очереди — только изнутри уже стоящей в очереди работы (сверка Механики). */
export async function syncItemEffectsDisabledNow(item, activeOverride) {
  // Бонусы к Характеристикам предмета Архетипа гаснут отдельно от выданных им
  // Черт (иначе syncGrantedAbilities удалил бы сами Черты): флаг archetypeCharsOff.
  const active = activeOverride !== undefined ? activeOverride
    : (isItemActive(item) && !item.flags?.["warhammer-dbc"]?.archetypeCharsOff);
  // item.effects.contents ?? item.effects ?? [] (wdbc-s9dj): настоящая
  // Foundry-коллекция и часть тестовых фикстур дают .contents, другая часть
  // (module/apps/mechanics.mjs::syncMechanicsEffects и его тесты) читает
  // item.effects как простой массив без .contents вовсе — оба варианта
  // должны отработать одинаково.
  const updates = (item.effects?.contents ?? item.effects ?? [])
    .map(fx => ({ fx, enable: active && effectWhenOk(item, fx) }))
    .filter(({ fx, enable }) => fx.disabled === enable)
    .map(({ fx, enable }) => ({ _id: fx.id, disabled: !enable }));
  if (updates.length) await item.updateEmbeddedDocuments("ActiveEffect", updates);
}

/**
 * Создаёт на предмете новый пустой ActiveEffect (одна строка changes,
 * фаза сразу "final" — иначе GM, забывший переключить фазу в редакторе,
 * получит эффект, который «не работает») и открывает его штатный лист.
 */
export async function createBlankEffect(item) {
  const [fx] = await item.createEmbeddedDocuments("ActiveEffect", [{
    name: "Новый эффект", img: item.img,
    system: { changes: [{ key: "", type: "add", value: "", phase: "final", priority: 0 }] }
  }]);
  fx?.sheet?.render(true);
  return fx;
}


/** Правило мира «шлем снимается» включено (как combat/armor-mods.mjs::helmetIsOff). */
function helmetlessRuleOn() {
  try { return globalThis.game?.settings?.get("warhammer-dbc", "helmetless") !== false; }
  catch { return true; }
}
