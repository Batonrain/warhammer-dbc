// module/sheets/tabs/conditions.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Состояния и Усталость: кнопки +1/−1, отдых, сон и диалог добавления
//  состояний. Функции принимают актора, а не лист.
// ════════════════════════════════════════════════════════════════════════════

// Из constants/conditions.mjs (не sheet-helpers.mjs, wdbc-fejd) — этот файл
// теперь импортируют apps/combat-модули (единая точка наложения/снятия), а
// sheet-helpers.mjs тянет за собой тяжёлые модули листа (race-library.mjs и
// т.п.) с побочными эффектами при импорте (Hooks.once вне заглушки Foundry).
import { CONDITIONS_DEF, ROUND_TICK_CONDITIONS } from "../../constants/conditions.mjs";
import { isImmuneToCondition } from "../../rules/condition-guards.mjs";
import { isMirroredCondition, mirrorClearPatch, isMirrorClearable }
  from "../../rules/condition-mirrors.mjs";
import { isItemActive } from "../../apps/effects.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { hasRuleFlag } from "../../rules/flags.mjs";
import { effectiveFatigue, lockedFatigueExtra, FATIGUE_IMMUNE_CAPABILITY } from "../../rules/situational.mjs";
import { faintHeldByLock, lockFatigueFields, releaseFatigueLockFields,
  fatigueLockSummary, diseaseFatigueRules, FATIGUE_LOCK_LABELS } from "../../rules/fatigue-locks.mjs";
import { fatigueFaintThreshold } from "../../rules/resilience-talents.mjs";
import { raceMatches } from "../../rules/race.mjs";
import { LIMB_LOSS_KEYS, BODY_SIDES, lostCount, lostCountFields, lostSideFields } from "../../rules/limb-loss.mjs";
import { esc, on } from "../../helpers/utils.mjs";
import { soulBondSurpriseWarning } from "../../rules/soul-binding.mjs";

const NS = "warhammer-dbc";
const SECONDS_PER_HOUR = 3600;
const worldNow = () => Number(globalThis.game?.time?.worldTime) || 0;

function fatigueThreshold(actor) {
  const system = actor.system || {};
  const tb = system.characteristics?.t?.bonus ?? 0;
  const wb = system.characteristics?.wp?.bonus ?? 0;
  // Ментальная Стойкость: T.b + 2×W.b вместо T.b + W.b (rules/resilience-talents.mjs).
  return { tb, wb, threshold: fatigueFaintThreshold(actor) };
}

/** Книга: «теряет сознание на 10–T.b минут, до минимума в 1 минуту». */
export function fatigueFaintMinutes(tb) {
  return Math.max(1, 10 - (Number(tb) || 0));
}

/**
 * В обмороке ли актор ОТ УСТАЛОСТИ. Основной признак — таймер пробуждения
 * (conditions.fatigueFaintWakeAt). Второй — для обмороков, заведённых до
 * таймера (wdbc-x1nz.2.95): Без сознания при Усталости на пороге и выше —
 * иначе такой персонаж не просыпался бы ни от −1, ни от Календаря.
 */
export function isFatigueFaint(actor) {
  const c = actor?.system?.conditions ?? {};
  if ((Number(c.fatigueFaintWakeAt) || 0) > 0) return true;
  const { threshold } = fatigueThreshold(actor);
  return !!c.unconscious && threshold > 0 && effectiveFatigue(actor) >= threshold;
}

/**
 * ЕДИНЫЙ путь смены Усталости (wdbc-x1nz.2.95): патч под actor.update и
 * описание того, что случилось, — без записи. Раньше порог T.b+W.b и
 * иммунитет Саркофага знал только addFatigue, а Вой Ужаса, препараты,
 * Мастерская, Завеса и ручной ввод на листе писали fatigue.value напрямую —
 * персонаж стоял на ногах с Усталостью выше порога. Теперь каждый писатель
 * собирает патч здесь (и сливает со своими полями, если пишет одним
 * update), а после записи зовёт announceFatigueChange.
 *
 * - Саркофаг Дредноута (стр. 57): рост Усталости отбрасывается (снижение — нет).
 * - Порог считается по ДЕЙСТВУЮЩЕЙ Усталости (+1 Гангрены, wdbc-x1nz.2.96).
 * - Достиг порога — Без сознания и таймер пробуждения (10−T.b мин, мин. 1).
 * - Опустился ниже порога из обморока от Усталости — пришёл в себя.
 * - `wake: true` — «приход в себя» по книге (кнопка −1, Час отдыха, снятие
 *   Без сознания крестиком, таймер Календаря): «после прихода в себя снимает
 *   1 Усталости» + «уменьшает Усталость до T.b+W.b−1» — итог не выше
 *   min(действующая−1, порог−1), даже если её перекинуло за порог (Вой Ужаса
 *   до 9 при пороге 6 раньше требовал четырёх нажатий −1).
 *
 * - Замок Усталости (core-11, rules/fatigue-locks.mjs): надбавка поверх
 *   хранимой, её снять нельзя; `lock: {key, add}` растит замок источника
 *   (жажда, жара…). Обморок, который держит жара/холод, сам не проходит —
 *   «не может прийти в себя, пока не покинет жару».
 *
 * @returns {{fields: object, before: number, value: number, effective: number,
 *   threshold: number, tb: number, fainted: {minutes:number}|null, woke: boolean, blocked: boolean,
 *   locked: number}}
 */
export function fatigueChangeFields(actor, next, { wake = false, lock = null } = {}) {
  const { tb, threshold } = fatigueThreshold(actor);
  const before = Math.max(0, Number(actor?.system?.fatigue?.value) || 0);
  let extra = lockedFatigueExtra(actor);
  let value = Math.max(0, Math.round(Number(next) || 0));
  let blocked = false;
  // Экстатическое Забвение (стр. 345) и подобное: «не получает Усталость» — fatigue.immune.
  const immune = hasRuleFlag(actor, "sarcophagus.immuneBleedingFatigue") || hasRuleFlag(actor, FATIGUE_IMMUNE_CAPABILITY);
  if (value > before && immune) {
    value = before;
    blocked = true;
  }
  const lockFields = {};
  let locked = 0;
  if (lock?.key && Number(lock.add) > 0) {
    if (immune) blocked = true;
    else {
      locked = Math.round(Number(lock.add));
      Object.assign(lockFields, lockFatigueFields(actor, lock.key, locked));
      extra += locked;
    }
  }
  const faint = isFatigueFaint(actor);
  const held = faint && faintHeldByLock(actor);
  if (wake && faint && !held && threshold > 0) value = Math.max(0, Math.min(value, threshold - 1 - extra));
  // Болезни (core-11 п.2, rules/fatigue-locks.mjs::diseaseFatigueRules):
  // «не может снимать Усталость любым способом» (Вздох Смерти) и «не может
  // никак снять последний уровень Усталости» (Гниль Нургла и родня).
  const dz = diseaseFatigueRules(actor);
  let diseaseHeld = "";
  if (value < before && dz.noRemoval) { value = before; diseaseHeld = dz.source; }
  else if (value < before && dz.keepLast && value < 1) { value = Math.min(before, 1); diseaseHeld = dz.source; }
  const effective = value + extra;

  const fields = { "system.fatigue.value": value, "system.fatigue.max": threshold, ...lockFields };
  const result = { fields, before, value, effective, threshold, tb, fainted: null, woke: false, blocked, locked,
    diseaseHeld, deathInstead: false };
  if (threshold > 0 && effective >= threshold) {
    // Уже без сознания (от Усталости или от чего-то ещё) — второй раз не
    // «теряет сознание», таймер не продлевается.
    // Вздох Смерти: «Если больной теряет сознание от Усталости… он вместо
    // этого умирает» — смерть констатирует announceFatigueChange.
    if (!faint && !actor.system?.conditions?.unconscious && dz.faintIsDeath) {
      result.deathInstead = true;
    } else if (!faint && !actor.system?.conditions?.unconscious) {
      const apply = conditionApplyFields("unconscious", null, actor);
      // Иммунитет к Без сознания (запись Конструктора) — обморока нет вовсе.
      if (Object.keys(apply).length) {
        const minutes = fatigueFaintMinutes(tb);
        Object.assign(fields, apply, { "system.conditions.fatigueFaintWakeAt": worldNow() + minutes * 60 });
        result.fainted = { minutes };
      }
    }
  } else if (faint && !held) {
    Object.assign(fields, conditionRemoveFields("unconscious"));
    result.woke = true;
  }
  return result;
}

/**
 * Неснимаемая Усталость от источника (core-11): +n к замку источника с тем же
 * порогом обморока, что у обычной. Саркофаг Дредноута отбрасывает и её.
 * @param {string} key источник — thirst|hunger|sleep|heat|cold
 * @returns {Promise<object|null>} итог fatigueChangeFields; null — ничего не изменилось
 */
export async function addLockedFatigue(actor, key, n = 1) {
  const value = Math.max(0, Number(actor?.system?.fatigue?.value) || 0);
  const res = fatigueChangeFields(actor, value, { lock: { key, add: n } });
  if (!res.locked && !res.fainted) return null;
  await actor.update(res.fields);
  await announceFatigueChange(actor, res);
  return res;
}

/**
 * Источник кончился (напился, наелся, выспался, ушёл из жары, отогрелся):
 * замок переходит в обычную Усталость, запертый урон в Характеристики снова
 * восстанавливается. Тихо — без карточки (её пишет вызывающий, если нужно).
 * @returns {Promise<number>} сколько Усталости стало снимаемой
 */
export async function releaseFatigueLock(actor, key) {
  if (!actor) return 0;
  const { patch, released } = releaseFatigueLockFields(actor, key, worldNow());
  if (!Object.keys(patch).length) return 0;
  await actor.update(patch);
  return released;
}

/** «Гангрена 1, жажда 1» — что держит неснимаемую Усталость. */
export function lockedFatigueNote(actor) {
  return fatigueLockSummary(actor);
}

export { FATIGUE_LOCK_LABELS };

/** Карточка/уведомление по итогу fatigueChangeFields — звать ПОСЛЕ actor.update. */
export async function announceFatigueChange(actor, res) {
  if (!res) return;
  if (res.deathInstead) {
    // Импорт на месте: condition-death.mjs сам импортирует этот файл.
    const { killByCondition } = await import("../../combat/condition-death.mjs");
    const died = await killByCondition(actor, "disease");
    // Защита от смерти (Божественная Защита и т.п.) — тогда обычный обморок.
    if (!died && !actor.getFlag?.("warhammer-dbc", "deceased")) {
      const apply = conditionApplyFields("unconscious", null, actor);
      if (Object.keys(apply).length) await actor.update({ ...apply,
        "system.conditions.fatigueFaintWakeAt": worldNow() + fatigueFaintMinutes(res.tb) * 60 });
      return;
    }
    if (died) await ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("skull","#ff6b6b")}${esc(actor.name)} — Вздох Смерти</div>
        <div class="roll-outcome"><span class="roll-failure">Усталость ${res.effective} ≥ порог ${res.threshold}: вместо потери сознания — смерть.</span></div>
      </div>`
    }, game.settings.get("core", "rollMode")));
    return;
  }
  if (res.fainted) {
    const { minutes } = res.fainted;
    // Уведомление о состоянии, а не карточка теста (ни броска, ни Порога) —
    // на общий сборщик helpers/test-card.mjs не переводится (wdbc-kuun).
    await ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("warn","#ff6b6b")}${esc(actor.name)} — Потеря сознания!</div>
        <div class="roll-threshold">
          Усталость: <b>${res.effective}</b> ≥ порог T.b + W.b (<b>${res.threshold}</b>).
        </div>
        <div class="roll-outcome">
          <span class="roll-failure">
            Без сознания <b>${minutes}</b> мин. (10 − ${res.tb} = ${minutes}, мин. 1)
          </span>
        </div>
        <div class="roll-threshold" style="font-size:0.85em;">
          Очнётся сам, когда Календарь отсчитает ${minutes} мин.; Усталость опустится до
          ${Math.max(0, res.threshold - 1)} (T.b + W.b − 1). Раньше — кнопкой −1 или снятием Без сознания.
        </div>
      </div>`
    }, game.settings.get("core", "rollMode")));
    ui.notifications.warn(`${actor.name} потерял сознание на ${minutes} мин.!`);
    return;
  }
  if (res.woke) {
    await ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("spark","#4dffa6")}${esc(actor.name)} — приходит в себя</div>
        <div class="roll-outcome">
          <span class="roll-success">Без сознания снято. Усталость: <b>${res.effective}</b> (порог ${res.threshold}).</span>
        </div>
      </div>`
    }, game.settings.get("core", "rollMode")));
    return;
  }
  if (res.effective >= 1 && res.before + (res.effective - res.value) < 1) {
    ui.notifications.info(`${actor.name}: Усталость 1+ — штраф −10 на все тесты (кроме T, Inf, Cor).`);
  }
}

/**
 * Выставить Усталость (хранимую) и применить всё, что из этого следует:
 * порог обморока, пробуждение, Саркофаг. Для писателей, которым не нужно
 * сливать патч с другими полями.
 * @returns {Promise<object|null>} итог fatigueChangeFields; null — ничего не изменилось
 */
export async function setFatigue(actor, next, { wake = false } = {}) {
  const res = fatigueChangeFields(actor, next, { wake });
  // Саркофаг отбросил рост и больше ничего не случилось — не писать вовсе.
  if (res.blocked && res.value === res.before && !res.fainted && !res.woke) return null;
  await actor.update(res.fields);
  await announceFatigueChange(actor, res);
  return res;
}

// Усталость и Марш переехали в module/rules/situational.mjs (wdbc-n17t): их
// спрашивает реестр правил, а этот файл через hasRuleFlag тянет сам реестр
// обратно — получался круг импортов, на котором ES-загрузчик вставал насмерть.
// Реэкспорт оставлен, чтобы прежние импортёры (лист, combat/*, тесты и ссылки
// `reader:` в constants/capabilities.mjs) не трогать.
export { fatiguePenalty, marchPenalty } from "../../rules/situational.mjs";

/**
 * external — Усталость пришла не от собственных действий (Крит, Горение,
 * Удушение, свойство оружия, операция): Существо из Кошмаров к ней
 * невосприимчиво («Иммунитет к Усталости (кроме от своих действий)», core-12-m п.9).
 */
export async function addFatigue(actor, amount = 1, { slow = false, external = false } = {}) {
  if (external && actor?.items) {
    const { hasStuffOfNightmares } = await import("../../rules/stuff-of-nightmares.mjs");
    const { isItemActive } = await import("../../apps/effects.mjs");
    if (hasStuffOfNightmares(actor, isItemActive)) return null;
  }
  // Саркофаг Дредноута (стр. 57): иммунитет к Усталости — не отсрочка порога
  // (как grace выше) и не смягчение штрафа (как feelsNoPain в fatiguePenalty),
  // а полный запрет её накопления: тело пилота в саркофаге физически не
  // устаёт, откуда бы Усталость ни пришла (Марш, Горение, снаряжение).
  // (Сама проверка — в fatigueChangeFields, общая для всех писателей.)
  const current = Math.max(0, Number(actor.system?.fatigue?.value) || 0);
  const res = await setFatigue(actor, current + amount);
  if (!res) return null;
  // Вздох Смерти: «Каждый раз, когда больной получает Усталость, он испускает психическую волну».
  if (res.value > current && actor.items?.some?.(i => i.type === "disease" && Number(i.system?.fatigueWave?.radius) > 0)) {
    await (await import("../../combat/disease-course.mjs")).diseaseFatigueWave(actor);
  }

  // Форсированный марш (стр. 29): Усталость от него восстанавливается
  // вдвое медленнее — считаем отдельно, сколько очков текущей Усталости
  // «медленные» (fatiguePeriodRest снимает их раз в 2 вызова, см. ниже).
  if (slow && actor.setFlag && res.value > current) {
    const slowNow = Number(actor.getFlag?.("warhammer-dbc", "slowFatigue")) || 0;
    await actor.setFlag("warhammer-dbc", "slowFatigue", Math.min(res.value, slowNow + (res.value - current)));
  }
  return res;
}

/**
 * Снять Усталость (кнопка −1, Час отдыха). Для персонажа в обмороке от
 * Усталости это «приход в себя» по книге (wdbc-x1nz.2.95): Усталость
 * опускается до min(действующая − amount, T.b+W.b − 1) и Без сознания
 * снимается — даже если её перекинуло за порог на несколько единиц.
 */
export async function removeFatigue(actor, amount = 1) {
  const current = Math.max(0, Number(actor.system?.fatigue?.value) || 0);
  const res = await setFatigue(actor, current - amount, { wake: true });
  const newVal = res?.value ?? current;

  // Не может остаться «медленных» очков больше, чем самой Усталости.
  if (actor.setFlag) {
    const slowNow = Number(actor.getFlag?.("warhammer-dbc", "slowFatigue")) || 0;
    if (slowNow > newVal) await actor.setFlag("warhammer-dbc", "slowFatigue", newVal);
  }
  return res;
}

/**
 * Полноценный сон по книге: «8 часов для человека, 3 для космодесантника».
 * Космодесантник — не раса в коде, а возможность «Физиология Астартес»
 * (healing.astartes, rules/library/astartes.mjs — тот же признак, по
 * которому лечится healing.mjs); раса astartes — страховка на случай, если
 * правило расы у актора ещё не собрано (Прошлое, ручной лист).
 */
export function hasAstartesPhysiology(actor) {
  return hasRuleFlag(actor, "healing.astartes") || raceMatches(actor?.system, "astartes");
}
export function sleepHours(actor) {
  return hasAstartesPhysiology(actor) ? 3 : 8;
}

/**
 * Отдых и сон двигают Календарь сами (решение владельца, wdbc-x1nz.2.95):
 * game.time.advance доступен только ГМу (core.time — мировая настройка).
 * Игрок снимает Усталость как раньше, а карточка просит ГМа сдвинуть время.
 *
 * Звать ПОСЛЕ записи Усталости: сдвиг времени вызовет updateWorldTime →
 * combat/condition-clock.mjs, и таймер обморока, уже снятый здесь, там не
 * сработает второй раз (иначе персонаж «пришёл бы в себя» и потерял бы
 * Усталость дважды).
 * @returns {Promise<string>} строка для карточки
 */
// Окно последнего сдвига отдыха в клиенте ГМа (wdbc-t3c3t.10): отдых разных
// персонажей за один и тот же период идёт параллельно — ГМ укладывает отряд
// из 5, Календарь сдвигается один раз, а не на 40 ч.
// Окно живо REST_WINDOW_DRIFT после сдвига: авто-течение Календаря (тик раз в
// 2 с) за время кликов ГМа набегает секунды-минуты и не должно его закрывать.
// ponytail: сдвиг руками меньше 5 мин тоже не закроет окно — для отдыха в часы
// это шум; точнее — различать источник сдвига в imperial-calendar.mjs.
const REST_WINDOW_DRIFT = 5 * 60;
let restWindow = null;   // {hours, end, actors: Set}

export async function advanceRestClock(hours, actor) {
  const time = globalThis.game?.time;
  if (globalThis.game?.user?.isGM && typeof time?.advance === "function") {
    const key = actor?.uuid ?? actor;
    if (restWindow?.hours === hours && worldNow() >= restWindow.end && worldNow() - restWindow.end <= REST_WINDOW_DRIFT && !restWindow.actors.has(key)) {
      restWindow.actors.add(key);
      return `Отдых идёт одновременно с остальными — Календарь уже сдвинут на ${hours} ч.`;
    }
    await time.advance(hours * SECONDS_PER_HOUR);
    restWindow = { hours, end: worldNow(), actors: new Set([key]) };
    return `Календарь сдвинут на ${hours} ч.`;
  }
  return `Время двигает МИ — сдвиньте Календарь на ${hours} ч.`;
}

/**
 * Час отдыха: снимает 1 Усталость. Если часть текущей Усталости помечена
 * «медленной» (Форсированный марш, стр. 29 — восстанавливается вдвое
 * медленнее), каждая такая единица требует 2 вызовов этой функции —
 * flags.warhammer-dbc.slowFatigueParity считает чётность вызова.
 */
/**
 * Жёсткая броня (Hard, стр. 228): «Сон и отдых в этой броне не может снимать
 * последний оставшийся уровень Усталости». Надетый предмет брони со свойством
 * Hard, не убранный в хранение. Сверка Основной книги, пачка 3.
 */
export function wearsHardArmour(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "armor" && i.system?.equipped && !i.system?.stored
    && (i.system?.properties ?? []).includes("hard"));
}

export async function fatiguePeriodRest(actor) {
  const current = actor.system.fatigue?.value ?? 0;
  if (current === 1 && wearsHardArmour(actor)) {
    ui.notifications.info(`${actor.name}: в Жёсткой броне отдых не снимает последний уровень Усталости — снимите броню.`);
    return;
  }
  if (current <= 0) {
    ui.notifications.info(lockedFatigueExtra(actor)
      ? `${actor.name}: снимать нечего — осталась только неснимаемая Усталость (${lockedFatigueNote(actor)}), она держится, пока не кончится её причина.`
      : `${actor.name}: Усталость и так 0.`);
    return;
  }

  const slowNow = Number(actor.getFlag?.("warhammer-dbc", "slowFatigue")) || 0;
  if (slowNow > 0 && actor.setFlag) {
    const parity = !!actor.getFlag?.("warhammer-dbc", "slowFatigueParity");
    if (!parity) {
      await actor.setFlag("warhammer-dbc", "slowFatigueParity", true);
      // Час всё равно прошёл — Календарь двигается и здесь.
      const clockLine = await advanceRestClock(1, actor);
      const rollMode = game.settings.get("core", "rollMode");
      // Уведомление о состоянии, а не карточка теста (ни броска, ни Порога) —
      // на общий сборщик helpers/test-card.mjs не переводится (wdbc-kuun).
      await ChatMessage.create(ChatMessage.applyRollMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark","#4dffa6")}${esc(actor.name)} — Час отдыха</div>
          <div class="roll-outcome">
            <span class="roll-threshold">Усталость от Форсированного марша восстанавливается вдвое
            медленнее — этот час зачтён наполовину, Усталость не снята.</span>
          </div>
          <div class="roll-threshold" style="font-size:0.85em;">${clockLine}</div>
        </div>`
      }, rollMode));
      return;
    }
    await actor.setFlag("warhammer-dbc", "slowFatigueParity", false);
    await actor.setFlag("warhammer-dbc", "slowFatigue", Math.max(0, slowNow - 1));
  }

  const res = await removeFatigue(actor, 1);
  const clockLine = await advanceRestClock(1, actor);

  const rollMode = game.settings.get("core", "rollMode");
  // Уведомление о состоянии, а не карточка теста (ни броска, ни Порога) —
  // на общий сборщик helpers/test-card.mjs не переводится (wdbc-kuun).
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("spark","#4dffa6")}${esc(actor.name)} — Час отдыха</div>
      <div class="roll-outcome">
        ${(res && Number(res.value) >= current)
          // Ничего не снялось (Вздох Смерти и прочие «Усталость не снимается», QA прогон 27).
          ? `<span class="roll-threshold">Усталость не снята — её держит болезнь или иная причина. Осталось: <b>${res?.effective ?? current}</b></span>`
          : `<span class="roll-success">Снята Усталость. Осталось: <b>${res?.effective ?? Math.max(0, current - 1)}</b></span>`}
      </div>
      <div class="roll-threshold" style="font-size:0.85em;">${clockLine}</div>
    </div>`
  }, rollMode));
}

/**
 * Сон: снимает Усталость и будит. `full: false` — сон 6–7 ч (у Астартес 2 ч,
 * core-11, «Недосыпание»): Усталость снимается так же, но урон в W от
 * недосыпания остаётся запертым до полноценных 8 ч, а тест при пробуждении
 * делает combat/vital-hazards.mjs::sleepWithHours.
 * Любой такой сон закрывает потребность «Сон» (стадия 0, метка времени) —
 * отметка ставится ДО сдвига Календаря, иначе часы посчитали бы проспанные
 * часы бессонными.
 * @param {{hours?: number, full?: boolean, quiet?: boolean}} [opts]
 */
export async function fatigueSleep(actor, { hours: sleptHours = null, full = true, quiet = false } = {}) {
  const current = actor.system.fatigue?.value ?? 0;
  const { threshold } = fatigueThreshold(actor);
  const hours = Number(sleptHours) > 0 ? Number(sleptHours) : sleepHours(actor);
  // Жёсткая броня: последний уровень Усталости сон не снимает.
  // Болезни (ревью core-11, В1): «не может снимать Усталость любым способом»
  // (Вздох Смерти) и «не может никак снять последний уровень» (Гниль Нургла).
  const dz = diseaseFatigueRules(actor);
  const hardKeeps = dz.noRemoval ? current
    : (current > 0 && (wearsHardArmour(actor) || dz.keepLast) ? 1 : 0);

  // Без сознания снимается любое (не только обморок от Усталости) — как и
  // было: проспав полноценный сон, персонаж просыпается. conditionRemoveFields
  // гасит и таймер обморока — updateWorldTime от сдвига ниже его не найдёт.
  // Кроме обморока, который держит жара/холод (core-11): «не может прийти в
  // себя, пока не покинет жару».
  // Замок недосыпания (core-11) сон снимает целиком — выспался.
  // Урон в W от недосыпания (замок sleepW) лечится только полноценным сном.
  const sleepLock = releaseFatigueLockFields(actor, full ? ["sleep", "sleepW"] : ["sleep"], worldNow()).patch;
  delete sleepLock["system.fatigue.value"];
  const vitals = actor.system?.vitals ? { "system.vitals.sleep": 0, "system.vitals.lastSlept": worldNow() } : {};
  await actor.update({
    "system.fatigue.value": hardKeeps,
    "system.fatigue.max": threshold,
    ...sleepLock,
    ...vitals,
    ...(faintHeldByLock(actor) ? {} : conditionRemoveFields("unconscious"))
  });
  if (actor.getFlag?.("warhammer-dbc", "slowFatigue")) await actor.unsetFlag?.("warhammer-dbc", "slowFatigue");
  if (actor.getFlag?.("warhammer-dbc", "slowFatigueParity")) await actor.unsetFlag?.("warhammer-dbc", "slowFatigueParity");
  const clockLine = await advanceRestClock(hours, actor);
  if (quiet) return { current, hardKeeps, clockLine };

  const rollMode = game.settings.get("core", "rollMode");
  const lockedLeft = lockedFatigueExtra(actor);
  const gangreneNote = lockedLeft
    ? `<div class="roll-threshold" style="font-size:0.85em;">Осталась неснимаемая Усталость: ${esc(lockedFatigueNote(actor))} — держится, пока не кончится её причина.</div>`
    : "";
  // Уведомление о состоянии, а не карточка теста (ни броска, ни Порога) —
  // на общий сборщик helpers/test-card.mjs не переводится (wdbc-kuun).
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("spark","#4dffa6")}${esc(actor.name)} — ${full ? "Полноценный сон" : "Короткий сон"} (${hours} ч.)</div>
      <div class="roll-outcome">
        <span class="roll-success">${dz.noRemoval
          ? `Усталость не снимается (${esc(dz.source)}): осталась <b>${current}</b>.`
          : hardKeeps
          ? `Усталость снята до 1 (было: <b>${current}</b>): ${dz.keepLast ? `${esc(dz.source)} — последний уровень не снимается` : "в Жёсткой броне последний уровень не снимается"}.`
          : `Вся Усталость снята (было: <b>${current}</b>).`}</span>
      </div>
      ${gangreneNote}
      <div class="roll-threshold" style="font-size:0.85em;">${clockLine}</div>
    </div>`
  }, rollMode));
}

// ── Единая точка наложения/снятия Состояний (wdbc-fejd) ─────────────────────
// Раньше 19+ мест по всему коду (combat/*, apps/*, sheets/tabs/*) сами
// собирали пару «флаг + счётчик» вручную, каждое своим кодом — ровно так же,
// как когда-то разъехались флаг и счётчик Усталости (см. комментарий у
// prepareDerivedData в rules/character.mjs). Здесь — то место, которое НЕ
// умеет забыть про счётчик: даёт значение флага и счётчика ОДНИМ вызовом,
// каким бы способом ни считалось само число (задать явно, поднять «не ниже»,
// изменить на дельту).
//
// *Fields — чистые функции без побочных эффектов: собирают патч под ключи
// actor.update, но НЕ пишут сами — нужны местам, которые сливают несколько
// полей (Состояние + другие system.*/flags.*) в один вызов actor.update.
// addCondition/removeCondition — те же пары полей, но уже отправленные.


// ── «N Раундов», наложенное в СВОЙ Ход (книга, «Длительность Эффектов») ──────
// Счётчик Раундов Состояния уменьшается в КОНЦЕ Хода носителя
// (combat/condition-ticks.mjs::processConditionTurnEnd). Наложенное противником
// в его Ход так и кончается «в конце следующего Хода противника»: Ход носителя
// между ними входит в срок. Но наложенное в свой же Ход («активировал растяжку
// гранаты») по книге кончается в конце СЛЕДУЮЩЕГО своего Хода — значит, конец
// текущего Хода этот срок не трогает. Метка ставится здесь, в единственных
// точках наложения, и снимается концом Хода.
export const ROUND_OWN_TURN_FLAG = "roundCondOwnTurn";
const ROUND_TICK_KEYS = new Set(ROUND_TICK_CONDITIONS.map(c => c.key).filter(k => k !== "suffocating"));

/** Носитель сейчас ходит (его Ход в активном бою). */
function isActorsTurn(actor) {
  const cur = globalThis.game?.combat?.combatant?.actor;
  if (!cur || !actor) return false;
  return cur === actor || (cur.uuid != null && cur.uuid === actor.uuid);
}

/** Патч метки «наложено в свой Ход» для Состояния со счётчиком Раундов (иначе {}). */
export function roundOwnTurnMarkFields(actor, key) {
  if (!ROUND_TICK_KEYS.has(key) || !isActorsTurn(actor)) return {};
  return { [`flags.${NS}.${ROUND_OWN_TURN_FLAG}.${key}`]: true };
}

/**
 * Патч { "system.conditions.<key>": true, [.<levelField>]: level } — если у
 * Состояния нет счётчика или level не передан, второе поле не пишется.
 *
 * `actor` необязателен и нужен ровно для одного: спросить ИММУНИТЕТ (запись
 * Конструктора kind:"condition" режима «иммунитет», wdbc-tl0f). Невосприимчивый
 * актор получает ПУСТОЙ патч — Состояние не накладывается, каким бы путём его
 * ни накладывали, потому что все пути идут через эту функцию (wdbc-fejd).
 * Без актора иммунитет не спрашивается: вызов без владельца бывает только там,
 * где патч собирают «в воздухе» (предпросмотр, тест) — не молча гасить.
 *
 * `ignoreImmunityFrom` — предметы, чей иммунитет это наложение не замечает:
 * оружие-обходчик Daemonic (Sanctified/Force/Warp) «игнорирует иммунитеты от
 * этого Трейта» (rules/daemonic-bypass.mjs::isDaemonicTrait), прочие иммунитеты
 * цели (Machine и т.п.) действуют как обычно.
 */
export function conditionApplyFields(key, level = null, actor = null, { ignoreImmunityFrom = null } = {}) {
  const def = CONDITIONS_DEF[key];
  if (!def || key === "fatigued") return {};
  // МЕТКА (wdbc-5uae) не хранится своим флагом, а зеркалит чужой источник:
  // запись сюда затрут производные данные на первом же пересчёте. Метку ставит
  // её собственное действие («объявить Бег», «войти в Ярость»), не эта функция.
  if (isMirroredCondition(key)) return {};
  const immunityActive = ignoreImmunityFrom ? i => !ignoreImmunityFrom(i) && isItemActive(i) : isItemActive;
  if (actor && isImmuneToCondition(actor, key, immunityActive)) return {};
  // Потеря конечности (wdbc-x1nz.2.100) хранится по сторонам: число
  // переводится в стороны (новые — на первые целые), флаг/счётчик производные.
  if (LIMB_LOSS_KEYS.includes(key)) {
    const cur = lostCount(actor?.system, key);
    return lostCountFields(actor?.system, key, level != null ? Number(level) || 0 : Math.max(1, cur));
  }
  const fields = { [`system.conditions.${key}`]: true };
  if (def.hasLevel && def.levelField && level != null) {
    fields[`system.conditions.${def.levelField}`] = Number(level) || 0;
    if ((Number(level) || 0) > 0) Object.assign(fields, roundOwnTurnMarkFields(actor, key));
  }
  // Врасплох (стр. 12, wdbc-x1nz.2.26): «не получает Реакции в этот Раунд» —
  // не только на СВОЁМ Ходу (там 0 Реакций даёт resetActionEconomy), но и
  // ДО него, если по порядку Инициативы враги действуют раньше. Обнулить
  // нужно сразу здесь — в единственной точке, через которую проходит любое
  // наложение Состояния (диалог, драг карточки ритуала, скрипт эффекта).
  if (key === "surprised" && actor) {
    fields["system.reactions.value"] = 0;
    fields["system.reactions.defenseValue"] = 0;
    fields["system.reactions.strangeValue"] = 0;
    const bond = soulBondSurpriseWarning(actor, globalThis.fromUuidSync);
    if (bond) globalThis.ui?.notifications?.warn(bond);
  }
  // Гангрена (wdbc-x1nz.2.96): «каждые T.b×2 часов 1d10 урона в T» — отсчёт
  // идёт от начала болезни. Метка времени — тот же флаг, что у кнопки
  // (combat/gangrene.mjs, gangreneTestAt); её читает Календарь
  // (combat/condition-clock.mjs). Повторное наложение уже стоящей Гангрены
  // отсчёт не сбрасывает.
  if (key === "gangrene" && actor && !actor.system?.conditions?.gangrene) {
    fields[`flags.${NS}.gangreneTestAt`] = worldNow();
  }
  return fields;
}

/**
 * Таймер Гангрены обрубка (стр. 30-31, «через T.b дней с шансом 80%…»).
 * Один на тип конечности (conditions.lostXGangreneAt). Уже идущий таймер
 * НЕ переносится на более поздний срок (wdbc-x1nz.2.97): раньше вторая
 * потеря того же типа перезаписывала срок, и первый, более ранний обрубок
 * получал отсрочку. Раньший срок держится — обрубок, загноившийся первым,
 * и даёт Гангрену; второй бросок 80% по второму обрубку ничего бы не
 * добавил: Гангрена — одно Состояние без уровней.
 */
export function stumpTimerOpts(actor) {
  return { timer: true, worldTime: worldNow(), tb: Number(actor?.system?.characteristics?.t?.bonus) || 0 };
}

/**
 * Последствия НОВОЙ потери конечности, поставленной рукой (диалог, строка
 * уровня, addCondition — wdbc-x1nz.2.97): «Потеря конечностей всегда
 * приводит к Кровотечению» + таймер Гангрены обрубка. Крит-пилюля
 * (combat/crit-effect-parser.mjs) делает то же сама своим путём — сюда не
 * заходит (идёт через conditionAdjustFields); наложение Кровотечения — флаг
 * true, повтор ничего не удваивает. Ампутация (healing.mjs, стр. 231) и
 * Мутация Loss of Limb сюда тоже не заходят: у операции своё правило
 * Кровотечения, у Мутации обрубок уже закрыт.
 */
function limbLossSideFields(actor, key, target) {
  if (!LIMB_LOSS_KEYS.includes(key)) return {};
  // Таймер обрубка у каждой стороны свой (wdbc-x1nz.2.100) — заводится
  // только новым потерям, уже идущие не переносятся.
  return { ...conditionApplyFields("bleeding", null, actor),
           ...lostCountFields(actor.system, key, target, stumpTimerOpts(actor)) };
}

/** Патч на снятие — флаг false и (если у Состояния есть счётчик) счётчик 0. */
export function conditionRemoveFields(key) {
  if (key === "fatigued") return {};
  // Снятие МЕТКИ гасит её настоящий источник, а не отражение: записанное в
  // system.conditions производные данные вернут обратно на первом пересчёте
  // (wdbc-5uae). Патч собирает rules/condition-mirrors.mjs — он один знает,
  // где какая метка живёт.
  if (isMirroredCondition(key)) return mirrorClearPatch(key);
  if (LIMB_LOSS_KEYS.includes(key))
    return Object.assign({}, ...BODY_SIDES.map(side => lostSideFields(key, side, { lost: false })));
  const def    = CONDITIONS_DEF[key];
  const fields = { [`system.conditions.${key}`]: false };
  if (def?.hasLevel && def.levelField) fields[`system.conditions.${def.levelField}`] = 0;
  // Шок (стр. 53): вместе с Состоянием уходит и выпавшая строка таблицы
  // (rules/shock.mjs::SHOCK_FLAG), иначе снятый вручную и наложенный заново
  // Шок унаследовал бы чужой штраф. Штраф «до конца сцены» — отдельный флаг,
  // он выход из Шока переживает намеренно. Строкой, как burningDamageFormula.
  if (key === "shocked") fields["flags.warhammer-dbc.-=shock"] = null;
  // «Ещё Не Всё» (rules/takedown.mjs::LEAP_UP_DENIED_FLAG): метка «Вскочить
  // запрещён, встать стоит +1 ОД» живёт ровно пока Повален — встал любым путём
  // (Встать, Кувырок, снятие рукой), метка уходит вместе с Состоянием. Строкой,
  // без импорта: тот же приём, что у burningDamageFormula ниже.
  if (key === "prone") fields["flags.warhammer-dbc.-=leapUpDenied"] = null;
  // Горение (wdbc-3pv5): снятие тушит и запомненные числа Cooler/Морозного
  // Сердца — иначе следующее загорание унаследовало бы чужие урон поджигания
  // и остаток окна от предыдущего пожара.
  if (key === "burning") {
    fields["system.conditions.burningSourceDamage"] = 0;
    fields["system.conditions.burningGraceRounds"]  = 0;
    // И формулу урона погасшего пламени (combat/condition-ticks.mjs::
    // BURNING_FORMULA_FLAG) — иначе следующее загорание горело бы чужой
    // формулой. Строкой, а не импортом: condition-ticks тянет damage.mjs и
    // сам импортирует этот файл. «-=» на отсутствующем флаге Foundry молча
    // пропускает. Все вызывающие пишут патч в actor.update, не в токен.
    fields["flags.warhammer-dbc.-=burningDamageFormula"] = null;
  }
  // Любое снятие Без сознания гасит таймер обморока от Усталости
  // (wdbc-x1nz.2.95) — иначе Календарь «разбудил» бы уже очнувшегося и
  // второй раз опустил бы ему Усталость.
  if (key === "unconscious") fields["system.conditions.fatigueFaintWakeAt"] = 0;
  return fields;
}

/**
 * Патч на «изменить счётчик на delta относительно текущего значения» —
 * Кровотечение +1 за неудачную ампутацию, снятый ур. Обескровливания от
 * препарата (−N), пришитая конечность (−1) и т.п. Флаг сам следует за
 * счётчиком: результат ⩽0 — снят, > 0 — наложен. У Состояния без счётчика
 * delta трактуется как булев тумблер (delta > 0 — наложить, иначе не трогать —
 * для явного снятия есть conditionRemoveFields).
 */
export function conditionAdjustFields(actor, key, delta) {
  const def = CONDITIONS_DEF[key];
  if (!def || key === "fatigued" || isMirroredCondition(key)) return {};
  // Иммунитет гасит только НАКОПЛЕНИЕ: снять уровень (delta < 0) он мешать не
  // должен — иначе предмет-иммунитет запер бы Состояние, наложенное до него.
  if (delta > 0 && isImmuneToCondition(actor, key, isItemActive)) return {};
  if (LIMB_LOSS_KEYS.includes(key)) return lostCountFields(actor.system, key, lostCount(actor.system, key) + delta);
  if (!def.hasLevel || !def.levelField) {
    return delta > 0 ? { [`system.conditions.${key}`]: true } : {};
  }
  const cur  = Number(actor.system.conditions?.[def.levelField]) || 0;
  const next = Math.max(0, cur + delta);
  const out = { [`system.conditions.${key}`]: next > 0, [`system.conditions.${def.levelField}`]: next };
  if (delta > 0) Object.assign(out, roundOwnTurnMarkFields(actor, key));
  return out;
}

/**
 * Наложить состояние (диалог добавления, драг состояния из карточки ритуала
 * в чате — module/sheets/actor-sheet.mjs, showRitualCastDialog). `level` —
 * только для состояний со счётчиком (Кровотечение, Оглушение и т.п.).
 */
export async function addCondition(actor, key, { level = null } = {}) {
  const fields = manualApplyFields(actor, key, level);
  if (Object.keys(fields).length) await actor.update(fields);
}

/**
 * Ручное наложение (диалог, addCondition): патч conditionApplyFields плюс,
 * для потери конечности, её последствия (limbLossSideFields). Счётчик
 * потерь без уровня ставится в 1: флаг без счётчика ничего не делал бы —
 * руки/ноги/глаза считают именно Count (rules/hands.mjs, movement.mjs).
 */
function manualApplyFields(actor, key, level = null) {
  const isLimb = LIMB_LOSS_KEYS.includes(key);
  const before = isLimb ? lostCount(actor.system, key) : 0;
  const lvl = isLimb && level == null ? Math.max(1, before) : level;
  if (isLimb && (Number(lvl) || 0) > before) {
    if (isImmuneToCondition(actor, key, isItemActive)) return {};
    return limbLossSideFields(actor, key, lvl);
  }
  return conditionApplyFields(key, lvl, actor);
}

/** Крестик в строке состояния: снять его, а со счётчиком — обнулить и счётчик. */
export async function removeCondition(actor, key) {
  // Без сознания от Усталости (wdbc-x1nz.2.95): снять крестиком — значит
  // привести в себя, а по книге это ещё и Усталость до T.b+W.b−1. Иначе
  // очнувшийся стоял бы с Усталостью на пороге и выше.
  if (key === "unconscious" && isFatigueFaint(actor)) {
    await removeFatigue(actor, 1);
    return;
  }
  // «Усталость» правится только Усталостью на ТЕЛЕ (см. showAddConditionDialog) —
  // крестик тут ничего не изменит, тег пересчитается обратно из fatigue.value.
  const fields = conditionRemoveFields(key);
  if (Object.keys(fields).length) await actor.update(fields);
}

/** Поле уровня: раунды оглушения, стадии кровотечения и прочие счётчики. */
export async function setConditionLevel(actor, key, value) {
  if (key === "fatigued") return;
  const def = CONDITIONS_DEF[key];
  const val = parseInt(value) || 0;
  if (!def?.hasLevel || !def.levelField) return;
  // Потеря конечности, поднятая числом в строке (wdbc-x1nz.2.97) — та же
  // новая потеря, что и из диалога: Кровотечение + таймер обрубка; хранится
  // по сторонам (wdbc-x1nz.2.100).
  if (LIMB_LOSS_KEYS.includes(key)) {
    const before = lostCount(actor.system, key);
    const fields = val > before ? limbLossSideFields(actor, key, val) : lostCountFields(actor.system, key, val);
    if (Object.keys(fields).length) await actor.update(fields);
    return;
  }
  const fields = { [`system.conditions.${def.levelField}`]: val };
  await actor.update(fields);
}

export function showAddConditionDialog(actor) {
  const conditions = actor.system.conditions || {};
  const inactive = Object.entries(CONDITIONS_DEF)
    // «Усталость» — не ручное состояние: тег зеркалит system.fatigue.value
    // (см. actor.mjs prepareDerivedData), в диалоге добавления ей делать
    // нечего — включать нужно самой Усталостью на вкладке ТЕЛО.
    // Метки (wdbc-5uae) сюда не попадают по той же причине, что «Усталость»:
    // их ставит своё действие, а не рука ГМа. Предложить и не сработать хуже,
    // чем не предлагать.
    .filter(([key]) => key !== "fatigued" && !isMirroredCondition(key) && !conditions[key])
    .map(([key, def]) => {
      // Состояние, к которому у актора ИММУНИТЕТ (wdbc-d9dp), показывается, но
      // не выбирается — с названной причиной. Спрятать его было бы хуже: ГМ
      // решил бы, что Состояние из системы потерялось, и пошёл бы искать баг.
      // Живая проверка нашла ровно эту дыру: через иконку токена и через
      // выдачу предмета иммунитет держал, а этой кнопкой продавливался.
      const immune = isImmuneToCondition(actor, key, isItemActive);
      const why = immune ? ` — иммунитет: не накладывается` : "";
      return `<label class="add-cond-label${immune ? " add-cond-immune" : ""}"
              style="--cond-color:${def.color || "#4dffa6"};" title="${esc(def.label + why)}">
        <input type="checkbox" class="add-cond-cb" data-condition="${key}" ${immune ? "disabled" : ""}/>
        <span class="add-cond-icon">${def.svg || def.icon}</span>
        <span class="add-cond-name">${def.label}${immune ? " (иммунитет)" : ""}</span>
      </label>`;
    }).join("");

  if (!inactive) {
    ui.notifications.info("Все состояния уже активны!");
    return;
  }

  // Не <form>: содержимое DialogV2 уже внутри его формы, вложенная недопустима.
  return foundry.applications.api.DialogV2.wait({
    window: { title: "Добавить состояние" },
    classes: ["wh-add-condition-dialog", "warhammer-dbc", "wh-holo"],
    position: { width: 360 },
    content: `
      <div class="wh-add-condition-form">
        <div class="add-cond-list">${inactive}</div>
      </div>`,
    rejectClose: false,
    buttons: [
      {
        action: "add", label: "Добавить", icon: "fas fa-plus", default: true,
        callback: async (event, button) => {
          const updates = {};
          // Актор передаётся третьим доводом не для красоты: без него единая
          // точка не спрашивает иммунитет, и Состояние продавливается вручную
          // мимо него (wdbc-d9dp). Галочка иммунного Состояния и так отключена
          // выше — это второй рубеж на случай подделанной формы/скрипта.
          // manualApplyFields, а не голый conditionApplyFields: потеря
          // конечности отсюда тоже тянет Кровотечение и таймер обрубка.
          for (const cb of button.form.querySelectorAll(".add-cond-cb:checked"))
            Object.assign(updates, manualApplyFields(actor, cb.dataset.condition));
          if (Object.keys(updates).length) await actor.update(updates);
        }
      },
      { action: "cancel", label: "Отмена" }
    ]
  });
}

export function activateConditionsListeners(root, actor) {
  on(root, ".conditions-add-btn", "click", ev => {
    ev.preventDefault();
    showAddConditionDialog(actor);
  });

  on(root, ".condition-remove-btn", "click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    await removeCondition(actor, ev.currentTarget.dataset.condition);
  });

  // «Последствия критов» (core-14): ✕ — снять один штраф (ГМ).
  on(root, ".crit-penalty-remove", "click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const critId = ev.currentTarget.dataset.critId;   // до await: потом currentTarget = null (QA 29.11)
    const { removeCritPenalty } = await import("../../combat/crit-penalties.mjs");
    await removeCritPenalty(actor, critId);
  });

  on(root, ".condition-level-input", "change", async ev => {
    ev.stopPropagation();
    await setConditionLevel(actor, ev.currentTarget.dataset.condition, ev.currentTarget.value);
  });

  // Ручной ввод числа Усталости (wdbc-x1nz.2.95): у поля нет name — форма
  // листа его не отправляет, число идёт тем же путём, что кнопки, с порогом
  // обморока и иммунитетом Саркофага. Раньше ввод «9» при пороге 6 оставлял
  // персонажа на ногах.
  on(root, ".fatigue-value-input", "change", async ev => {
    ev.stopPropagation();
    await setFatigue(actor, parseInt(ev.currentTarget.value) || 0);
  });
  on(root, ".fatigue-add-btn", "click", async ev => {
    ev.preventDefault();
    await addFatigue(actor, 1);
  });
  on(root, ".fatigue-remove-btn", "click", async ev => {
    ev.preventDefault();
    await removeFatigue(actor, 1);
  });
  on(root, ".fatigue-rest-btn", "click", async ev => {
    ev.preventDefault();
    await fatiguePeriodRest(actor);
  });
  on(root, ".fatigue-sleep-btn", "click", async ev => {
    ev.preventDefault();
    // Окно «сколько часов спал» (core-11, макет maket-core11 п.1 — одобрен
    // Сергеем 28.11): полный сон, 6–7 ч, меньше 6 ч — combat/vital-hazards.mjs.
    const hours = await askSleepHours(actor);
    if (hours == null) return;
    const { sleepWithHours } = await import("../../combat/vital-hazards.mjs");
    await sleepWithHours(actor, hours);
  });
}

/** Окно выбора часов сна; null — закрыли. По умолчанию — полный сон. */
export async function askSleepHours(actor) {
  const full = sleepHours(actor);
  const opts = Array.from({ length: 12 }, (_, i) => i + 1)
    .map(h => `<option value="${h}" ${h === full ? "selected" : ""}>${h} ч</option>`).join("");
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: `Сон — ${actor.name}` },
    classes: ["wh-attack-dialog", "warhammer-dbc"],
    position: { width: 420 },
    content: `<div class="wh-wizard-form" style="padding:6px;">
      <div class="atk-dlg-row"><label>Сколько спал:</label><select id="sleep-hours">${opts}</select></div>
      <div class="atk-range-info" style="font-size:0.82em;font-style:italic;">8 ч — полный сон (космодесантнику 3 ч). 6–7 ч — тест T+0 при пробуждении. Меньше 6 ч — Усталость не снимается.</div>
    </div>`,
    buttons: [{ action: "sleep", label: "Поспать", default: true,
      callback: (event, button) => Number(button.form.querySelector("#sleep-hours")?.value) || full }],
    rejectClose: false
  });
  return typeof res === "number" ? res : null;
}
