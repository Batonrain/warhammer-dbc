// module/apps/talent-actions.mjs
// ════════════════════════════════════════════════════════════════════════
//  Кнопки-действия на листе Таланта (3-b530): Талант, чей эффект — не бросок,
//  а подготовка «до следующего теста», получает на своём листе панель с
//  кнопкой (тот же приём, что Рука-Пушка / Чёрная Мантия: HTML для шаблона
//  talent.hbs + обработчик в sheets/item-sheet.mjs).
//
//  • Предусмотрительность (Foresight, sage.core.foresight): «Обдумать 5 минут» —
//    ставит флаг актора foresightReady; ситуативное правило rules/situational.mjs
//    даёт +10 на следующий тест I, sheets/actor-sheet.mjs::_runTest гасит флаг
//    после теста Int. Книга: «если тот сам не требует более часа работы» и сами
//    5 минут игрового времени — на совести стола.
// ════════════════════════════════════════════════════════════════════════

import { itemIs } from "../rules/item-marker.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { PSYCHIC_SPRINT_KEY, psychicSprintPendingOf } from "../rules/psychic-sprint.mjs";
import { isInspireWrathItem } from "../rules/inspire-wrath.mjs";
import { FORESIGHT_READY_FLAG, BETRAYER_FLAG } from "../rules/situational.mjs";
import { isRuleUsageUsed, markRuleUsageUsed } from "../rules/cooldown.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";

const SYSTEM = "warhammer-dbc";
export const FORESIGHT_KEY = "sage.core.foresight";

export const isForesightItem = item => itemIs(item, "talent", FORESIGHT_KEY, "Foresight");
export const foresightReady = actor => !!actor?.getFlag?.(SYSTEM, FORESIGHT_READY_FLAG);

/** Гасит подготовку после теста I (вызывается из _runTest). Не трогает флаг, если его не было. */
export async function clearForesight(actor) {
  if (foresightReady(actor)) await actor.unsetFlag(SYSTEM, FORESIGHT_READY_FLAG);
}

export const MEDITATION_KEY = "psykana.core.meditation";
export const isMeditationItem = item => itemIs(item, "talent", MEDITATION_KEY, "Meditation");
export const BETRAYER_KEY = "minions.core.betrayer";
export const isBetrayerItem = item => item?.type === "talent" && itemHasName(item, "Betrayer");

/** Гасит бонус Предателя после теста Inf (вызывается из _runTest). */
export async function clearBetrayerBonus(actor) {
  if (actor?.getFlag?.(SYSTEM, BETRAYER_FLAG)) await actor.unsetFlag(SYSTEM, BETRAYER_FLAG);
}

export const BLADE_JUGGLER_KEY = "rogue.core.bladeJuggler";
export const isBladeJugglerItem = item => itemIs(item, "talent", BLADE_JUGGLER_KEY, "Blade Juggler");

export const WAR_CRY_KEY = "social.core.warCry";
export const isWarCryItem = item => itemIs(item, "talent", WAR_CRY_KEY, "War Cry");

export const TANDEM_KEY = "weaponsmith.core.tandem";
// Предметы у игроков — снимки: Талант, купленный до появления записи Конструктора, ключа не несёт, поэтому и по имени.
export const isTandemItem = item => itemIs(item, "talent", TANDEM_KEY, "Tandem");
export const MELTDOWN_KEY = "weaponsmith.core.meltdown";
export const isMeltdownItem = item => itemIs(item, "talent", MELTDOWN_KEY, "Meltdown");

// Драконий Рыцарь (Всадник): предмет у игрока — снимок, поэтому опознаётся и по имени.
export const DRAGON_KNIGHT_KEY = "rider.core.dragonKnight";
export const isDragonKnightItem = item => itemIs(item, "talent", DRAGON_KNIGHT_KEY, "Dragon Knight");

export const BLESSING_OF_STEEL_KEY = "mechanicum.core.blessingOfSteel";
// Предметы у игроков — снимки: Талант, купленный до появления записи, ключа не несёт, поэтому и по имени.
export const isBlessingOfSteelItem = item => itemIs(item, "talent", BLESSING_OF_STEEL_KEY, "Blessing of Steel");

export const isPsychicSprintItem = item => itemIs(item, "talent", PSYCHIC_SPRINT_KEY, "A Psychic Sprint");

/** Панель(и) для листа Таланта; пусто у прочих Талантов и у предмета вне актора. */
export function talentActionsHtml(item, actor) {
  if (!actor) return "";
  if (isDragonKnightItem(item)) {
    return `<div class="talent-action-panel">
      <button type="button" class="talent-action-btn" data-talent-action="dragonKnight" data-item-id="${esc(item.id)}"
        title="Полудействие, всадник и скакун в одну Инициативу: Survival−10 — скакун получает +3×Успехи на все Атаки или все Избегания до начала следующего Хода.">
        ${rollIcon("shield", "#ffb84d")}Вдохновить скакуна (Survival−10)
      </button>
    </div>`;
  }
  if (isPsychicSprintItem(item)) {
    const pending = psychicSprintPendingOf(actor);
    const note = pending
      ? `<div class="talent-action-note" style="font-size:0.85em;opacity:0.85;">${pending.success
        ? `Рывок удался: SPD +${pending.bonus} ждёт боя и начнётся с 1-го Раунда.`
        : "Рывок брошен и провален: Талант на ближайший бой потрачен."} Повторить нельзя, пока не начнётся бой.</div>`
      : "";
    return `<div class="talent-action-panel">
      <button type="button" class="talent-action-btn" data-talent-action="psychicSprint" data-item-id="${esc(item.id)}"
        title="Тест W−30+3×эPR (эPR — текущий Пси-Рейтинг). Успех: +эPR к SPD на этот и следующий Раунд, Полное Движение, Натиск и Бег на это время — на 1 ОД меньше. Раз за бой; попытка засчитывается, даже если провалена. Вне боя бросок разрешён: эффект ждёт и начнётся с началом боя.">
        ${rollIcon("run", "#9a7dff")}Психический Рывок (W−30+3×эPR)
      </button>${note}
    </div>`;
  }
  if (isBlessingOfSteelItem(item)) {
    return `<div class="talent-action-panel">
      <button type="button" class="talent-action-btn" data-talent-action="blessingOfSteel" data-item-id="${esc(item.id)}"
        title="5 минут ритуала: оружие или набор брони получает +1 к Качеству до конца следующего боя. Только один предмет одновременно.">
        ${rollIcon("wrench", "#ffb84d")}Благословить предмет (ритуал 5 минут)
      </button>
    </div>`;
  }
  if (isMeltdownItem(item)) {
    return `<div class="talent-action-panel">
      <button type="button" class="talent-action-btn" data-talent-action="meltdown" data-item-id="${esc(item.id)}"
        title="Полудействие: лаз-оружие в руках с Power Setting и металлический нож — тест Tech-Use+10. Провал — оружие сломано; Успех — взрыв через 1d5 Раундов в начале Хода (3d10+10, Pen 14, Blast 3); 1–4 Успеха срок бросает ГМ втайне; Критический Провал — взрыв сразу.">
        ${rollIcon("bolt", "#ffb84d")}Расплавить лаз-оружие (полудействие)
      </button>
    </div>`;
  }
  if (isTandemItem(item)) {
    return `<div class="talent-action-panel">
      <button type="button" class="talent-action-btn" data-talent-action="tandemEmbed" data-item-id="${esc(item.id)}"
        title="За ¼ смены встроить пистолет или винтовку в Тяжёлое оружие: оно получает второй профиль (свой магазин, скорострельность, боеприпас), встроенное оружие уходит с листа. Вместе с Полным Огнём можно стрелять из обоих разом.">
        ${rollIcon("wrench", "#ffb84d")}Встроить оружие в тяжёлое
      </button>
      <button type="button" class="talent-action-btn" data-talent-action="tandemExtract" data-item-id="${esc(item.id)}"
        title="Достать встроенное оружие обратно отдельным предметом (с остатком патронов в магазине).">
        ${rollIcon("wrench", "#ffb84d")}Извлечь встроенное
      </button>
    </div>`;
  }
  if (isInspireWrathItem(item)) {
    return `<div class="talent-action-panel">
      <button type="button" class="talent-action-btn" data-talent-action="inspireWrath" data-item-id="${esc(item.id)}"
        title="Полное Действие: выцельте слушателей, выберите группу — Charm+0. Успех: каждый выцеленный (до F.b×10, с Demagogue F.b×100) получает Талант Hatred против этой группы до конца сцены.">
        ${rollIcon("skull", "#ff8a8a")}Вдохновить Гнев (Charm+0, выцельте слушателей)
      </button>
    </div>`;
  }
  if (isWarCryItem(item)) {
    return `<div class="talent-action-panel">
      <button type="button" class="talent-action-btn" data-talent-action="warCry" data-item-id="${esc(item.id)}"
        title="Свободное действие в начале своего Хода: рейтинг Страха 1 (или +1 к текущему) до начала следующего Хода. Стоит 1 Усталости.">
        ${rollIcon("skull", "#ff8a8a")}Боевой клич (+1 Усталости)
      </button>
    </div>`;
  }
  if (isMeditationItem(item)) {
    return `<div class="talent-action-panel">
      <button type="button" class="talent-action-btn" data-talent-action="meditateFatigue" data-item-id="${esc(item.id)}"
        title="10 минут медитации: −1 уровень Усталости (время за столом).">
        ${rollIcon("heart", "#8fd0ff")}Медитация 10 мин: −1 Усталости
      </button>
      <button type="button" class="talent-action-btn" data-talent-action="meditateChar" data-item-id="${esc(item.id)}"
        title="20 минут медитации: восстановить 1 урона в выбранную Характеристику (время за столом).">
        ${rollIcon("heart", "#8fd0ff")}Медитация 20 мин: −1 урона Характеристики
      </button>
    </div>`;
  }
  if (isBetrayerItem(item)) {
    const used = isRuleUsageUsed(actor, BETRAYER_KEY);
    const bonus = Number(actor.getFlag?.(SYSTEM, BETRAYER_FLAG)) || 0;
    const note = bonus ? `Ждёт следующего теста Inf: +${bonus}.` : used ? "В этой сессии уже использовано." : "";
    return `<div class="talent-action-panel">
      ${note ? `<div class="talent-action-status">${note}</div>` : ""}
      <button type="button" class="talent-action-btn" data-talent-action="betrayer" data-item-id="${esc(item.id)}"
        title="Раз в сессию: убить своего Миньона — +20 (+10, если он легко заменим) к следующему тесту Inf или +1 Очко Бесчестия.">
        ${rollIcon("skull", "#ff8a8a")}Предать слугу (раз в сессию)
      </button>
    </div>`;
  }
  if (isBladeJugglerItem(item)) {
    return `<div class="talent-action-panel">
      <button type="button" class="talent-action-btn" data-talent-action="bladeJuggler" data-item-id="${esc(item.id)}"
        title="Раз в Ход, с ножом в руке и пустой второй рукой: Deceive(WS)+0 против Awareness(P)+0 выцеленного противника. Победа — штраф Успехи×5 на его Избегания от следующей атаки ножом в этот Ход.">
        ${rollIcon("sword", "#e08a3a")}Жонглировать клинком (выцельте противника)
      </button>
    </div>`;
  }
  if (isForesightItem(item)) {
    const ready = foresightReady(actor);
    return `<div class="talent-action-panel">
      <div class="talent-action-status">${ready
        ? "Курс действий обдуман: +10 на следующий тест I (гаснет после него)."
        : "Подготовка не проведена."}</div>
      <button type="button" class="talent-action-btn" data-talent-action="foresight" data-item-id="${esc(item.id)}"
        title="Потратив 5 минут на обдумывание задачи — +10 на следующий тест I, если тот сам не требует более часа работы (5 минут игрового времени считает стол).">
        ${rollIcon("chart", "#8fd0ff")}Обдумать 5 мин
      </button>
    </div>`;
  }
  return "";
}

/** Обработчик кнопки. Возвращает true, если действие выполнено. */
export async function runTalentAction(action, item, actor) {
  if (!actor) return false;
  if (action === "dragonKnight") {
    if (!isDragonKnightItem(item)) return false;
    const { dragonKnightTest } = await import("../combat/mount.mjs");
    return !!(await dragonKnightTest(actor));
  }
  if (action === "psychicSprint") {
    if (!isPsychicSprintItem(item)) return false;
    const { startPsychicSprint } = await import("../combat/psychic-sprint.mjs");
    return !!(await startPsychicSprint(actor));
  }
  if (action === "blessingOfSteel") {
    if (!isBlessingOfSteelItem(item)) return false;
    const { startBlessingOfSteel } = await import("../combat/blessing-of-steel.mjs");
    return !!(await startBlessingOfSteel(actor));
  }
  if (action === "meltdown") {
    if (!isMeltdownItem(item)) return false;
    const { startMeltdown } = await import("../combat/meltdown.mjs");
    return !!(await startMeltdown(actor));
  }
  if (action === "tandemEmbed" || action === "tandemExtract") {
    if (!isTandemItem(item)) return false;
    const { startTandemEmbed, startTandemExtract } = await import("../combat/tandem.mjs");
    return action === "tandemEmbed" ? startTandemEmbed(actor) : startTandemExtract(actor);
  }
  if (action === "inspireWrath") {
    if (!isInspireWrathItem(item)) return false;
    const { startInspireWrath } = await import("../combat/inspire-wrath.mjs");
    return !!(await startInspireWrath(actor));
  }
  if (action === "warCry") {
    if (!isWarCryItem(item)) return false;
    // Усталость — единая точка начисления (учитывает иммунитеты и счётчик).
    const { addFatigue } = await import("../sheets/tabs/conditions.mjs");
    await addFatigue(actor, 1);
    const own = Number(actor.system?.fearRating) || 0;
    // Настоящий эффект: +1 к рейтингу Страха до начала следующего Хода (combat/timed-effects.mjs).
    // «Рейтинг 1» при нуле и «+1 к текущему» при ненулевом — одна и та же прибавка.
    const { grantTimedEffect, WAR_CRY_EFFECT_KEY, WAR_CRY_PRIORITY } = await import("../combat/timed-effects.mjs");
    await grantTimedEffect(actor, {
      key: WAR_CRY_EFFECT_KEY, name: "Боевой клич — рейтинг Страха +1", img: "icons/svg/terror.svg", keepOutOfCombat: true,
      // priority выше, чем у «upgrade» Черты Fear (X) (priority 0): прибавка ложится ПОСЛЕ неё,
      // иначе Fear (2) + Клич дало бы upgrade до 2 поверх add 1 и итог остался бы 2 вместо 3.
      changes: [{ key: "system.fearRating", type: "add", value: 1, priority: WAR_CRY_PRIORITY }]
    });
    await postTestCard(actor, {
      icon: rollIcon("skull", "#ff8a8a"), title: `Боевой клич — ${esc(actor.name)}`,
      threshold: `<div class="roll-threshold">Свободное действие в начале Хода: рейтинг Страха <b>${own > 0 ? `${own} → ${own + 1}` : "1"}</b> до начала следующего Хода — учтён на листе временным эффектом (врагам — тест Страха против него). Усталость <b>+1</b> учтена. Пси-чутьё засекает клич как сверхъестественный.</div>`
    }, { sound: false });
    return true;
  }
  if (action === "meditateFatigue" || action === "meditateChar") {
    if (!isMeditationItem(item)) return false;
    const { meditateFatigue, meditateChar } = await import("./talent-rest.mjs");
    return action === "meditateFatigue" ? meditateFatigue(actor) : meditateChar(actor);
  }
  if (action === "betrayer") {
    if (!isBetrayerItem(item)) return false;
    if (isRuleUsageUsed(actor, BETRAYER_KEY)) { ui.notifications?.warn("Предатель: в этой сессии уже использован."); return false; }
    const { betrayMinion } = await import("./talent-rest.mjs");
    if (!(await betrayMinion(actor))) return false;
    await markRuleUsageUsed(actor, BETRAYER_KEY, "session");
    return true;
  }
  if (action === "bladeJuggler") {
    if (!isBladeJugglerItem(item)) return false;
    const { startBladeJuggler } = await import("../combat/blade-juggler.mjs");
    return startBladeJuggler(actor);
  }
  if (action === "foresight") {
    if (!isForesightItem(item)) return false;
    await actor.setFlag(SYSTEM, FORESIGHT_READY_FLAG, true);
    await postTestCard(actor, {
      icon: rollIcon("chart", "#8fd0ff"), title: `Предусмотрительность — ${esc(actor.name)}`,
      threshold: `<div class="roll-threshold">5 минут раздумий: курс действий выбран — <b>+10</b> на следующий тест I (если тот сам не требует более часа работы).</div>`
    }, { sound: false });
    return true;
  }
  return false;
}
