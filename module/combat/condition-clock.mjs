// module/combat/condition-clock.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Часы Состояний (сверка «Статусы», wdbc-x1nz.2.95/.96): всё, что по книге
//  длится минуты и часы, идёт по игровому времени Календаря (решение
//  владельца 2), а не по кнопке «прошло N часов».
//
//  Точка входа одна — хук updateWorldTime (warhammer-dbc.mjs, рядом с
//  sweepSweetMistExpiry/sweepLimbLossGangrene): sweepAllConditionClocks
//  обходит акторов мира и зовёт sweepConditionClock(actor, { from, to }) —
//  from/to в секундах worldTime, отрезок, который только что прошёл.
//
//  Устройство — список обработчиков CONDITION_CLOCK_HANDLERS: каждый сам
//  решает, касается ли его этот актор, и сам наверстывает ВСЕ сработавшие в
//  отрезке моменты (прыжок Календаря на сутки — это несколько тиков
//  Гангрены, а не один). Обработчики независимы: ошибка одного не мешает
//  остальным. Новое часовое правило = новая запись в списке, без правки
//  хука и обхода акторов.
//
//  Двойного срабатывания от кнопок отдыха/сна (они сами сдвигают Календарь,
//  sheets/tabs/conditions.mjs::advanceRestClock) нет: кнопки пишут Усталость
//  и гасят таймер обморока ДО сдвига времени, и этот файл видит уже
//  погашенный таймер.
// ════════════════════════════════════════════════════════════════════════════

import { chainRejectionClock } from "./wild-psyker.mjs";
import { medusaHungerClock } from "./medusa.mjs";
import { fatigueChangeFields, announceFatigueChange, conditionApplyFields } from "../sheets/tabs/conditions.mjs";
import { faintHeldByLock } from "../rules/fatigue-locks.mjs";
import { uselessClockStep, SIDE_LABELS } from "../rules/useless-limbs.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";
import { gangreneTick, gangreneIntervalSeconds } from "./gangrene.mjs";
import { haemorrhageHourly, suffocationRestClock } from "./condition-ticks.mjs";
import { unlinkedTokens } from "../migrations/unlinked-tokens.mjs";
import { healingClock } from "./healing-clock.mjs";
import { ogrynRegenClock } from "./ogryn-regen.mjs";
import { autosanguineRegenClock, sarcophagusRegenClock } from "./autosanguine-regen.mjs";
import { shriekerClock } from "./sonic-shrieker.mjs";
import { haywireFieldClock } from "./bone-head.mjs";
import { demonWeaponClock } from "./demon-weapon-clock.mjs";
import { extraWoundDailyClock } from "../apps/naga-traits.mjs";
import { charLossClockStep, actorRecoveryPolicy, charLossPortions, charLossPortionsStep } from "../rules/char-loss.mjs";
import { serumHookClock } from "./replicant.mjs";
import { vitalHazardsClock } from "./vital-hazards.mjs";
import { tempLockClock } from "./temperature-hazard.mjs";
import { diseaseCourseClock } from "./disease-course.mjs";
import { limbRegenClock } from "./limb-regen.mjs";
import { sceneRadiationClock } from "./radiation-scene.mjs";
import { armourMongerClock } from "./armour-monger.mjs";
import { critPenaltyHoursClock } from "./crit-penalties.mjs";
import { drugWithdrawalClock } from "./drug-withdrawal.mjs";
import { drugExpiryClock } from "./drug-expiry.mjs";
import { rotsmithClock, gloriousRustClock } from "./plague-marine.mjs";
import { ironCageClock, warpforgedRegenClock } from "./warpsmith.mjs";

const NS = "warhammer-dbc";

/** Предел тиков одного правила за один сдвиг — страховка от бесконечного цикла. */
const MAX_TICKS = 50;

/**
 * Пробуждение из обморока от Усталости («Статусы»: «теряет сознание на
 * 10–T.b минут… и после прихода в себя снимает 1 Усталости»; «Без
 * Сознания»: «после прихода в себя уменьшает Усталость до T.b+W.b−1»).
 * Момент — conditions.fatigueFaintWakeAt, его ставит fatigueChangeFields.
 */
async function fatigueFaintClock(actor, { to }) {
  const at = Number(actor.system?.conditions?.fatigueFaintWakeAt) || 0;
  if (!at || to < at) return;
  // Уже привели в себя другим путём, а таймер остался — только погасить.
  if (!actor.system?.conditions?.unconscious) {
    await actor.update({ "system.conditions.fatigueFaintWakeAt": 0 });
    return;
  }
  // Обморок от жары/холода (core-11): «не может прийти в себя, пока не
  // покинет жару / не отогреется» — таймер ждёт снятия замка.
  if (faintHeldByLock(actor)) return;
  const stored = Math.max(0, Number(actor.system?.fatigue?.value) || 0);
  const res = fatigueChangeFields(actor, stored - 1, { wake: true });
  // Порог 0 (T.b+W.b = 0) — ветка пробуждения не срабатывает сама; таймер
  // всё равно истёк, персонаж очнулся.
  if (!res.woke) Object.assign(res.fields, {
    "system.conditions.unconscious": false, "system.conditions.fatigueFaintWakeAt": 0
  });
  await actor.update(res.fields);
  await announceFatigueChange(actor, { ...res, woke: true });
}

/**
 * Гангрена: «каждые T.b×2 часов он получает 1d10 урона в Т, пока это не
 * убьёт его» — по тику на каждый истёкший интервал отрезка (combat/
 * gangrene.mjs::gangreneTick: тест Т+0 космодесантника, урон, смерть).
 * Отсчёт — flags.warhammer-dbc.gangreneTestAt (ставится при наложении,
 * sheets/tabs/conditions.mjs::conditionApplyFields, и сдвигается кнопкой).
 * Нет метки (Гангрену поставили в обход единой точки) — отсчёт с начала
 * отрезка.
 *
 * При T.b = 0 интервал — 1 час (gangreneIntervalSeconds: книга вырождается
 * в «каждые 0 часов»); MAX_TICKS только страхует цикл.
 */
async function gangreneClock(actor, { from, to }) {
  if (!actor.system?.conditions?.gangrene) return;
  let testAt = Number(actor.getFlag?.(NS, "gangreneTestAt"));
  if (!Number.isFinite(testAt) || actor.getFlag?.(NS, "gangreneTestAt") == null) {
    testAt = from;
    await actor.update({ [`flags.${NS}.gangreneTestAt`]: from });
  }
  // Метка старше отрезка больше чем на интервал — осталась от ручной кнопки до
  // появления часов (приёмка #516): догонять пропущенное не берёмся, иначе
  // первый же тик Календаря выдал бы разом 1d10×N и убил. Отсчёт — с отрезка.
  if (testAt + gangreneIntervalSeconds(actor.system?.characteristics?.t?.bonus) < from) testAt = from;
  for (let i = 0; i < MAX_TICKS; i++) {
    if (!actor.system?.conditions?.gangrene || actor.getFlag?.(NS, "deceased")) return;
    const due = testAt + gangreneIntervalSeconds(actor.system?.characteristics?.t?.bonus);
    if (due > to) return;
    const res = await gangreneTick(actor, { at: due });
    testAt = due;
    if (res?.healed || res?.died || res?.skipped) return;
  }
}

/**
 * Бесполезные Конечности (wdbc-x1nz.2.99): без помощи 2×T.b часов —
 * перманентно; срок в лубке (2d10−T.b суток) вышел — конечность в строю;
 * перманентная через T.b дней — бросок Гангрены (1-7 на 1d10 без помощи,
 * 1-6 после проваленных попыток). Вся арифметика — rules/useless-limbs.mjs.
 */
async function uselessLimbsClock(actor, { to }) {
  const tb = Number(actor.system?.characteristics?.t?.bonus) || 0;
  const { patch, events } = uselessClockStep(actor.system, { to, tb });
  if (!events.length) return;
  const lines = [];
  const rolls = [];
  for (const ev of events) {
    const side = SIDE_LABELS[ev.side];
    if (ev.kind === "noAid") {
      lines.push(`<b>${side}</b>: медпомощи не было 2×T.b ч. — конечность <span class="roll-failure">перманентно бесполезна</span>. Нужна ампутация, иначе через T.b дн. возможна Гангрена.`);
    } else if (ev.kind === "healed") {
      lines.push(`<b>${side}</b>: срок в лубке вышел — <span class="roll-success">конечность снова в строю</span>.`);
    } else if (ev.kind === "gangreneDue") {
      const roll = await new Roll("1d10").evaluate();
      rolls.push(roll);
      const gangrene = roll.total * 10 <= ev.chance;
      if (gangrene) Object.assign(patch, conditionApplyFields("gangrene", null, actor));
      lines.push(`<b>${side}</b>: не ампутирована — проверка Гангрены (${ev.chance}%, 1-${ev.chance / 10} на 1d10): бросок <b>${roll.total}</b> — ${gangrene
        ? `<span class="roll-failure">загноилась, наложена Гангрена</span>`
        : `<span class="roll-success">обошлось</span>`}.`);
    }
  }
  await actor.update(patch);
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("warn", "#d9a066")}${esc(actor.name)} — Бесполезная конечность</div>
      <div class="roll-threshold">${lines.join("<br/>")}</div>
    </div>`,
    rolls,
    sound: rolls.length ? CONFIG.sounds.dice : null
  }, game.settings.get("core", "rollMode")));
}

/**
 * Обработчики часов Состояний, по порядку. { id, run(actor, { from, to }) }.
 *
 * Порядок значим: пробуждение из обморока идёт раньше урона Гангрены —
 * иначе смерть от Гангрены в том же отрезке оставила бы мёртвого «в
 * обмороке» с таймером.
 */
/** Пси-чутьё вне боя: «до начала следующего Хода» — без Ходов метка гаснет через минуту (ревью). */
async function psySenseExpireClock(actor, { to }) {
  const f = actor.getFlag?.(NS, "psySenseUntilNextTurn");
  if (f && !game.combat?.started && Number(to) - (Number(f.at) || 0) >= 60) await actor.unsetFlag(NS, "psySenseUntilNextTurn");
}

export const CONDITION_CLOCK_HANDLERS = [
  { id: "psySenseExpire", run: psySenseExpireClock },
  { id: "fatigueFaint", run: fatigueFaintClock },
  { id: "gangrene",     run: gangreneClock },
  // Плацебо вне боя (срок по часам, rules/medic-chemistry.mjs).
  { id: "placebo", run: async actor => { if (actor?.flags?.[NS]?.placebo) await (await import("./medic-chemistry.mjs")).placeboSweep(actor); } },
  // Ушёл из жары / отогрелся (core-11 п.1.2) — замок Усталости и урона в T
  // снят, обморок от жары/холода пройдёт на следующем тике fatigueFaint.
  { id: "temperatureLocks", run: tempLockClock },
  // Штрафы крита «на N часов» (core-14): истёкшие снимаются записью — лист и
  // Движение (SPD вдвое «на 1d10 часов») пересчитываются сразу после перемотки.
  { id: "critPenaltyHours", run: critPenaltyHoursClock },
  // Обескровливание: «снимает с себя 1 Обескровливания в час» (wdbc-x1nz.2.92)
  // и пробуждение, когда уровень сошёл до предела — combat/condition-ticks.mjs.
  { id: "haemorrhage",  run: haemorrhageHourly },
  // Удушье в покое: T.b минут, тест T+0 раз в минуту, без сознания — смерть
  // через T.b Раундов (wdbc-x1nz.2.94) — combat/condition-ticks.mjs.
  { id: "suffocationRest", run: suffocationRestClock },
  // Бесполезные Конечности: 2×T.b ч без помощи, лубок, Гангрена (wdbc-x1nz.2.99).
  { id: "uselessLimbs", run: uselessLimbsClock },
  // Регенерация Йигори: потерянные глаз/конечность отрастают по срокам (wdbc-yffxj).
  // Регенерация Йигори: потерянные глаз/конечность отрастают по срокам (wdbc-yffxj).
  { id: "limbRegen",    run: limbRegenClock },
  // Радиация сцены: фон окна «Окружение» минус защита, тик 1 урона в T (wdbc-c5vf0).
  { id: "sceneRadiation", run: sceneRadiationClock },
  // Естественное лечение: сутки / 8 ч под уходом, режим с листа (wdbc-x1nz.2.104).
  { id: "healing", run: healingClock },
  // Физиология Громилы (Огрин): 1 Рана в минуту / 10 минут / час по уровню
  // ранения, поверх обычного лечения — combat/ogryn-regen.mjs.
  { id: "ogrynRegen", run: ogrynRegenClock },
  // Автосангвина: 1 Рана раз в 8 ч / 24 / 1 ч / 10 мин по Качеству — combat/autosanguine-regen.mjs.
  { id: "autosanguineRegen", run: autosanguineRegenClock },
  // Саркофаг Дредноута (Книга Машин стр. 57): 1 Рана каждые 10 минут — combat/autosanguine-regen.mjs.
  { id: "sarcophagusRegen", run: sarcophagusRegenClock },
  // Звуковой Крикун: перезарядка 1 ч / 4 ч / 10 мин / 3 Хода по Качеству — combat/sonic-shrieker.mjs.
  { id: "sonicShrieker", run: shriekerClock },
  // Поле Haywire вокруг Огрина с BONE-Head гаснет на 2 за каждые 5 с
  // (Раунд) — combat/bone-head.mjs.
  { id: "haywireField", run: haywireFieldClock },
  // Демоническое оружие (стр. 429): срок Подчинения и попытки демона Непокорного оружия.
  { id: "demonWeapon", run: demonWeaponClock },
  // «+1 Рана в сутки» сверх обычного лечения (Изуверская Физиология Наги,
  // apps/naga-traits.mjs) — после обычного лечения, чтобы видеть его итог.
  { id: "extraWoundDaily", run: extraWoundDailyClock },
  // Урон в Характеристики: 1 в час, блоки/замедления — записи charRecovery
  // (wdbc-x1nz.2.83, rules/char-loss.mjs). Молча — без карточки на каждый час.
  { id: "charLoss", run: charLossClock },
  // Жажда, голод, недосыпание (core-11 п.1.1, «Опасности» стр. 483): каждые
  // сутки сверх нормы — тест T, провал — урон в Характеристики, Усталость под
  // замком (combat/vital-hazards.mjs). После charLoss — урон этого отрезка не
  // должен тут же «восстановиться» тем же шагом.
  { id: "vitalHazards", run: vitalHazardsClock },
  // Течение болезней (core-11 п.2): тесты по часам, утренний урон, срок
  // «проходит сама» — combat/disease-course.mjs. После charLoss по тому же доводу.
  { id: "diseaseCourse", run: diseaseCourseClock },
  // Крючок Сывороток (Репликант): неделя без сыворотки — 1d5 урона в S и T
  // каждые 8 ч (combat/replicant.mjs). После charLoss: урон этого отрезка не
  // должен тут же «восстановиться» тем же шагом.
  { id: "serumHook", run: serumHookClock },
  // Зависимость от наркотика: частота приёма, штраф без дозы, урон «в начале
  // каждого периода», открытие теста на срыв (wdbc-gyqf2, combat/drug-withdrawal.mjs).
  // После charLoss — тот же довод, что у serumHook: урон этого отрезка не должен
  // тут же «восстановиться» тем же шагом.
  { id: "drugWithdrawal", run: drugWithdrawalClock },
  // Препараты со сроком по игровому времени (Струп — 1 час, Sahara task-3ab7):
  // действие кончается само, наступает пост-эффект — combat/drug-expiry.mjs.
  { id: "drugExpiry", run: drugExpiryClock },
  // Бронник (Талант Стойкости): метка «броня обслужена сегодня» гаснет в
  // полночь по Календарю — combat/armour-monger.mjs.
  { id: "armourMonger", run: armourMongerClock },
  // Чумной Десантник: Кузнец Гнили (нож → чумной нож, голова → Моровая граната через 7 ч) и Славная Ржавчина
  // (7 дней — Poor.Q, 7 часов Poor.Q — Good.Q) — combat/plague-marine.mjs.
  { id: "rotsmith", run: rotsmithClock },
  { id: "gloriousRust", run: gloriousRustClock },
  { id: "ironCage", run: ironCageClock },
  { id: "warpforgedRegen", run: warpforgedRegenClock },
  // Отторжение Цепей (Дикий Псайкер): 1 урона в S и T каждую неделю — combat/wild-psyker.mjs.
  { id: "chainRejection", run: chainRejectionClock },
  // Медуза: без сильной эмоции месяц — голод (карточка ГМу).
  { id: "medusaHunger", run: medusaHungerClock },
];

async function charLossClock(actor, { to }) {
  const sys = actor.system;
  const any = obj => Object.values(obj ?? {}).some(v => Number(v) > 0);
  const hasPortions = charLossPortions(sys).length > 0;
  if (!sys?.charLoss || (!any(sys.charLoss) && !any(sys.charLossAt) && !hasPortions)) return;
  const policy = actorRecoveryPolicy(actor);
  const { patch } = charLossClockStep(sys, policy, to);
  // Порции со своим темпом — task 1-8.
  const portions = hasPortions ? charLossPortionsStep(sys, policy, to) : null;
  if (portions) patch["system.charLossPortions"] = portions;
  if (Object.keys(patch).length) await actor.update(patch);
}

/**
 * Прогнать часы Состояний одного актора за отрезок игрового времени.
 * Отрезок пустой или назад (Календарь откатили) — ничего не делается:
 * откат не отменяет уже случившегося.
 * @param {Actor} actor
 * @param {{from: number, to: number}} span worldTime в секундах
 */
export async function sweepConditionClock(actor, { from, to } = {}) {
  if (!actor || !(Number(to) > Number(from))) return;
  // Мёртвому часы Состояний не идут: он не просыпается и не гниёт дальше.
  // Кроме восстания Зомби (Чума Неверия: «через 7 минут он встаёт»).
  if (actor.getFlag?.(NS, "deceased")) {
    if (actor.getFlag?.(NS, "diseaseRise")) {
      try { await (await import("./disease-course.mjs")).diseaseRiseClock(actor, { to: Number(to) }); }
      catch (err) { console.error(`warhammer-dbc | восстание Зомби — ${actor.name}:`, err); }
    }
    return;
  }
  for (const handler of CONDITION_CLOCK_HANDLERS) {
    try {
      await handler.run(actor, { from: Number(from), to: Number(to) });
    } catch (err) {
      console.error(`warhammer-dbc | часы Состояний «${handler.id}» — ${actor.name}:`, err);
    }
  }
}

/**
 * Обход акторов мира по хуку updateWorldTime (worldTime, dt). GM-гейт — тот
 * же приём, что apps/wrapped-in-chaos.mjs::sweepSweetMistExpiry: считает
 * только основной активный ГМ, не каждый подключённый клиент.
 */
export function sweepAllConditionClocks(worldTime, dt) {
  // Прогоны по очереди (wdbc-t3c3t.13): авто-течение Календаря и ручной сдвиг
  // могут прийти, пока предыдущий ещё идёт, — иначе оба увидели бы одну и ту
  // же метку Гангрены и ударили дважды. Сбой одного прогона не рвёт цепочку.
  // Ждёт в очереди не больше одного прогона (QA 07.12: тики авто-течения раз в 2 с
  // копили очередь, а обход большого мира длится дольше): новый сдвиг дописывается
  // в его отрезок — время не теряется и не считается дважды.
  const to = Number(worldTime);
  if (pending) { pending.to = to; return pending.run; }
  const span = pending = { from: to - (Number(dt) || 0), to };
  span.run = sweepChain.then(() => {
    if (pending === span) pending = null;
    return sweepAllOnce(span.from, span.to);
  });
  sweepChain = span.run.catch(() => {});
  return span.run;
}

let sweepChain = Promise.resolve();
/** Ещё не начатый прогон { from, to, run } — в него склеиваются новые сдвиги. */
let pending = null;

async function sweepAllOnce(from, to) {
  if (!game.users?.activeGM || game.user?.id !== game.users.activeGM.id) return;
  for (const actor of game.actors ?? []) await sweepConditionClock(actor, { from, to });
  // Несвязанные токены (статисты, wdbc-t3c3t.11): их синтетических акторов в
  // game.actors нет. Мёртвые и без Состояний отсекаются в sweepConditionClock
  // и первыми строками обработчиков — без записей.
  for (const { actor } of unlinkedTokens()) await sweepConditionClock(actor, { from, to });
}
