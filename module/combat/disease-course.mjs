// module/combat/disease-course.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Течение болезни по часам Календаря и лечение (core-11 п.2). Арифметика —
//  rules/disease-course.mjs, поля — module/data/item/disease.mjs.
//
//  Часы Состояний (combat/condition-clock.mjs, обработчик "diseaseCourse"):
//  - у включённой болезни без метки заражения метка ставится сама (начало
//    отрезка), у болезни со сроком бросается срок (cureDays);
//  - тесты по часам («каждые 3 часа… Т+0, или…», «утром каждого дня… 1d5
//    урона в Т») катаются сами, как у радиации сцены: одна карточка на
//    болезнь за отрезок — прыжок Календаря на неделю не засыпает чат;
//  - срок вышел — болезнь прошла сама.
//
//  Лечение — applyDiseaseCure (sheets/tabs/healing.mjs) зовёт
//  diseaseCureResult: Успехи копятся в банк или сокращают срок, банк набран —
//  болезнь снята.
//
//  Излечение (cureDisease): предмет болезни удаляется с листа, запертый ею
//  урон в Характеристики снова восстанавливается, её неснимаемая Усталость
//  уходит вместе с ней (живой замок, rules/fatigue-locks.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { escalationBurstDue, escalationHelpless, escalationPenalty, allApDamageKeys, allApSpent, allApDamageHealed, stageTickOn, diseaseStageCaps } from "../rules/disease-escalation.mjs";
import { diseaseTickSchedule, flooredCharDamage, failStageText, diseaseDamageKeys, diseaseDamageFormula, cureByTimeDue, cureStep, restCureStep,
  diseaseLockKey } from "../rules/disease-course.mjs";
import { SECONDS_PER_DAY } from "../constants/imperial-calendar.mjs";
import { releaseFatigueLockFields } from "../rules/fatigue-locks.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { applyCharDamage } from "./char-damage.mjs";
import { charDamageWithBonuses } from "../rules/char-damage-bonus.mjs";
import { obliteratorStage, techUseAtLeast } from "../rules/disease-symptoms.mjs";
import { riseScheduleFor, zombieHalfChars } from "../rules/plague-zombie.mjs";
import { isAstartes } from "../rules/legacy-weapon.mjs";
import { applyWoundLoss } from "../rules/wounds.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const ICON = () => rollIcon("skull", "#9fd08a");
const SIGN = n => (n >= 0 ? `+${n}` : `${n}`);

/** Болезни актора, которые сейчас действуют (включены и не погашены иммунитетом). */
export function activeDiseases(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.type === "disease" && i.system?.active && isItemActive(i));
}

/** Первичная метка заражения и срок «пройдёт сама». */
export async function ensureCourseStart(item, at) {
  const sys = item.system ?? {};
  const patch = {};
  const infectedAt = Number(sys.infectedAt) || at;
  if (!Number(sys.infectedAt)) patch["system.infectedAt"] = infectedAt;
  let rolled = null;
  if (sys.cureMode === "days" && sys.cureDays && !Number(sys.cureEndsAt)) {
    const roll = await new Roll(String(sys.cureDays)).evaluate();
    rolled = roll.total;
    patch["system.cureEndsAt"] = infectedAt + Math.max(0, rolled) * SECONDS_PER_DAY;
  }
  if (Object.keys(patch).length) await item.update(patch);
  return { infectedAt, rolled };
}

/**
 * Урон одного тика.
 * @returns {Promise<{text: string, died: boolean}>}
 */
async function tickDamage(actor, item, test, dof, rolls) {
  const formula = diseaseDamageFormula(test, dof);
  const roll = await new Roll(formula).evaluate();
  if (roll.dice?.length) rolls.push(roll);
  const keys = diseaseDamageKeys(test);
  if (keys[0] === "wounds") {
    // Чума Неверия: «Провалы непоглощаемого R урона в торс. Он игнорирует
    // Критические Эффекты от этого урона, кроме смерти» — крит не катается.
    const loss = await applyWoundLoss(actor, roll.total);
    return { text: `${esc(formula)} = <b>${roll.total}</b> непоглощаемого урона в торс: Раны ${loss.currentWounds} → ${loss.newWounds}${loss.gotCritical ? ` (крит. ${loss.newCritical} — Критические Эффекты не действуют, кроме смерти)` : ""}`, died: false };
  }
  const portion = test.locked ? { hours: 1, lock: diseaseLockKey(item), source: item.name } : null;
  const parts = [];
  const lossByKey = {};
  let died = false;
  for (const k of keys) {
    // Хрупкая Кома: «T не может упасть ниже 1» — урон этой болезни в T срезается до пола.
    // Надбавки applyCharDamage (Генетическое Угасание, Нестабильный Геном) тоже не пробивают пол (ревью).
    const floor = k === "t" ? Number(item.system?.tFloor) || 0 : 0;
    const cur = Number(actor.system?.characteristics?.[k]?.total) || 0;
    const surcharge = floor > 0 ? charDamageWithBonuses(actor, 1).amount - 1 : 0;
    const amount = flooredCharDamage(roll.total, cur, floor, surcharge);
    if (!amount) { parts.push(`${CHARACTERISTICS[k]?.abbr ?? k} не опускается ниже ${floor} — урон не лёг`); continue; }
    const r = await applyCharDamage(actor, k, amount, { portion, cause: "disease" });
    if (r.applied) { parts.push(`${CHARACTERISTICS[k]?.abbr ?? k} −${r.applied}`); lossByKey[k] = (lossByKey[k] ?? 0) + r.applied; }
    if (r.died) { died = true; break; }
    // Штамм Фидаэ: «Когда его I опускается до 0, он умирает».
    if (item.system?.deathChar === k && r.applied > 0 && r.after <= 0) {
      const { killByCondition } = await import("./condition-death.mjs");
      if (await killByCondition(actor, "disease")) { died = true; break; }
    }
  }
  // «Когда W падает ниже 0, больной заключается в… кому» — Состояние Кома.
  if (!died && item.system?.comaAtZeroWp && (Number(actor.system?.characteristics?.wp?.total) || 0) <= 0 && !actor.system?.conditions?.coma) {
    const { conditionApplyFields } = await import("../sheets/tabs/conditions.mjs");
    await actor.update(conditionApplyFields("coma", null, actor));
    if (Number(item.system?.comaRecoverWeeks) > 0) await item.update({ "system.comaAt": Number(game.time?.worldTime) || 0 });
    const w = Number(item.system?.comaRecoverWeeks) || 0;
    parts.push(`W 0 — <b>Кома</b>${w ? ` (W восстановится только через ${w} нед. комы: ${esc(item.system.comaRecoverFormula || "")})` : ""}`);
  }
  // Медитация (Хрупкая Кома): запомнить потери этого тика — кнопка «Медитировать» отменяет потери двух последних дней.
  // Очередь — РЕАЛЬНО снятое (по Характеристикам), все неотменённые дни: медитация каждый день
  // отменяет сегодняшнюю и одну прошлую потерю, «и так до тех пор, пока больной полностью не восстановится».
  if (!died && Number(item.system?.meditationHours) > 0 && Object.keys(lossByKey).length) {
    const queue = [...(item.getFlag?.("warhammer-dbc", "recentLoss") ?? [])];
    queue.push({ at: Number(game.time?.worldTime) || 0, loss: lossByKey });
    await item.setFlag("warhammer-dbc", "recentLoss", queue);
  }
  return { text: `${esc(formula)} = <b>${roll.total}</b> → ${parts.join(", ") || "урон не лёг"}${test.locked ? " (не восстанавливается, пока болезнь не излечена)" : ""}${died ? " — <b>умирает</b>" : ""}`, died };
}

/** Обработчик часов Состояний: тесты и сроки болезней за отрезок [from, to]. */
export async function diseaseCourseClock(actor, { from, to }) {
  await suppressedDiseasesPause(actor, { from, to });
  // Тентарус (Цветение): дар — один раз, и покровителю Нургла тоже (у него болезнь «неактивна»).
  const { activeStrains } = await import("../rules/blossom-strains.mjs");
  for (const { strain, item } of activeStrains(actor, isItemActive)) {
    if (strain === "tentarus" && !item.getFlag?.("warhammer-dbc", "tentarusGiven")) {
      await item.setFlag("warhammer-dbc", "tentarusGiven", true);
      await tentarusGift(actor, item);
    }
  }
  for (const item of activeDiseases(actor)) {
    if (actor.getFlag?.("warhammer-dbc", "deceased")) return;
    const { infectedAt, rolled } = await ensureCourseStart(item, from);
    const lines = [];
    const rolls = [];
    const blocks = [];
    if (rolled != null) lines.push(`Пройдёт сама через <b>${rolled}</b> сут. (${esc(item.system.cureDays)}).`);
    let died = false;
    for (const { test } of diseaseTickSchedule(item.system?.periodicTests, infectedAt, { from, to })) {
      if (died) break;
      // «За неделю вне постели» — в Постельном режиме тик не идёт.
      if (test.notInBed && actor.system?.healing?.regimen === "bedRest") continue;
      // Стадии (Трескающиеся Кости): тик только на своей стадии.
      if (!stageTickOn(test, item.system?.failStage?.count)) continue;
      const label = test.label ? `${esc(test.label)}: ` : "";
      if (test.char) {
        // Штамм Фидаэ: −10 за каждую ступень истончения Завесы (Завеса сцены + аура).
        const veilMod = Number(test.modPerVeil) ? Number(test.modPerVeil) * await veilStepsOf(actor) : 0;
        const t = await rollConditionCharTest(actor, test.char, (Number(test.mod) || 0) + veilMod);
        rolls.push(t.roll);
        const head = `${label}тест ${esc(CHARACTERISTICS[test.char]?.abbr ?? test.char)}${SIGN((Number(test.mod) || 0) + veilMod)}${veilMod ? ` (Завеса ${veilMod})` : ""} (<b>${t.eff}</b>): <b>${t.rv}</b>`;
        if (t.success) { lines.push(`${head} — <span class="roll-success">успех</span>`); continue; }
        const { deg } = testOutcome(t.rv, t.eff);
        if (test.countFail) {
          const st = await failStageStep(actor, item);
          lines.push(`${head} — <span class="roll-failure">провал</span>: ${st.line}`);
          died = st.died;
          continue;
        }
        // Тест только с критом (Саван: keys пусто) — урон в Характеристики не бросается.
        const d = diseaseDamageKeys(test).length ? await tickDamage(actor, item, test, deg, rolls) : { text: "", died: false };
        lines.push(`${head} — <span class="roll-failure">провал (${deg})</span>${d.text ? `: ${d.text}` : ""}`);
        died = d.died;
        if (!died && test.critType) blocks.push(await diseaseCritHtml(actor, item, test, deg, rolls));
      } else {
        const d = diseaseDamageKeys(test).length ? await tickDamage(actor, item, test, 1, rolls) : { text: "", died: false };
        lines.push(`${label}${d.text}${test.bleeding ? await tickBleeding(actor) : ""}`);
        died = d.died;
      }
      // Мортус (Цветение): «дополнительная усталость» за тик.
      if (!died && Number(test.fatigueGain) > 0) {
        const { addFatigue } = await import("../sheets/tabs/conditions.mjs");
        await addFatigue(actor, Number(test.fatigueGain));
        lines.push(`${label}+${Number(test.fatigueGain)} Усталость`);
      }
    }
    // Вирус Облитератора: переход на новую стадию (разовые последствия 4–6).
    if (!died && item.system?.obliteratorVirus) {
      const ob = await obliteratorStep(actor, item, to, rolls);
      lines.push(...ob);
    }
    // Хрупкая Кома: «восстанавливает W только через 7 недель комы, получая 2d10 W».
    if (!died && Number(item.system?.comaAt) > 0) {
      const due = Number(item.system.comaAt) + (Number(item.system.comaRecoverWeeks) || 0) * 7 * SECONDS_PER_DAY;
      if (to >= due) {
        const roll = await new Roll(String(item.system.comaRecoverFormula || "2d10")).evaluate();
        rolls.push(roll);
        const { healCharDamage } = await import("./char-damage.mjs");
        const healed = await healCharDamage(actor, "wp", roll.total);
        await item.update({ "system.comaAt": 0 });
        if ((Number(actor.system?.characteristics?.wp?.total) || 0) > 0 && actor.system?.conditions?.coma) {
          const { conditionRemoveFields } = await import("../sheets/tabs/conditions.mjs");
          await actor.update(conditionRemoveFields("coma"));
        }
        lines.push(`${Number(item.system.comaRecoverWeeks) || 0} недель комы позади: W восстанавливает ${esc(item.system.comaRecoverFormula || "2d10")} = <b>${roll.total}</b> (снято урона ${healed}).`);
      }
    }
    // Нарастающая болезнь (Чума Разрушения): Беспомощен при штрафе > T; «взрыв» на день развязки.
    if (!died && Number(item.system?.escalation?.perDay) > 0) {
      const esc2 = await escalationStep(actor, item, to);
      if (esc2.line) lines.push(esc2.line);
      died = esc2.died;
    }
    // Хворь Слабости: «Излечение — полное восстановление урона А».
    if (!died && item.getFlag?.("warhammer-dbc", "allApHit") && allApDamageHealed(actor.system, item.system)) {
      await cureDisease(actor, item, "урон в Ловкость полностью восстановлен — болезнь прошла");
      continue;
    }
    // Вздох Смерти: неделя непрерывного отдыха → тест (Т+20): успех — излечение, провал — +1 Усталость.
    if (!died) {
      const rest = restCureStep(item.system, actor.system?.healing?.regimen, { from, to });
      if (rest.patch) await item.update(rest.patch);
      if (rest.due) {
        const ch = item.system.cureChar || "t";
        const t = await rollConditionCharTest(actor, ch, item.system.cureMod);
        rolls.push(t.roll);
        const head = `Неделя отдыха позади — тест ${esc(CHARACTERISTICS[ch]?.abbr ?? ch)}${SIGN(Number(item.system.cureMod) || 0)} (<b>${t.eff}</b>): <b>${t.rv}</b>`;
        if (t.success) {
          await cureDisease(actor, item, "неделя отдыха и успешный тест — болезнь отступила");
          continue;
        }
        const { addFatigue } = await import("../sheets/tabs/conditions.mjs");
        await addFatigue(actor, 1);
        lines.push(`${head} — <span class="roll-failure">провал</span>: +1 Усталость, отсчёт отдыха заново`);
      }
    }
    if (!died && cureByTimeDue(item.system, to)) {
      await cureDisease(actor, item, "срок вышел — болезнь прошла сама");
      continue;
    }
    if (!lines.length) continue;
    const meditate = Number(item.system?.meditationHours) > 0 && (item.getFlag?.("warhammer-dbc", "recentLoss") ?? []).length
      ? `<button type="button" class="wh-disease-meditate-btn" data-actor-uuid="${actor.uuid}" data-item-id="${item.id}">🧘 Медитировать ${Number(item.system.meditationHours)} ч — отменить потери</button>` : "";
    await ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${ICON()}🦠 ${esc(item.name)} — ${esc(actor.name)}</div>
        ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
        ${blocks.join("")}${meditate}
      </div>`,
      rolls,
      sound: rolls.length ? CONFIG.sounds.dice : null
    }, game.settings.get("core", "rollMode")));
  }
}

/** Копия болезни-источника на цели (неактивная, течение с нуля) — для теста заражения. */
async function diseaseCopyFor(target, src) {
  const have = target.items.find(i => i.type === "disease" && i.name === src.name);
  if (have) return have;
  const data = src.toObject();
  delete data._id;
  Object.assign(data.system, { active: false, infectedAt: 0, infectResult: "", cureProgress: 0, cureLastAt: 0, cureEndsAt: 0,
    restSince: 0, oblStage: 0 });
  if (data.system.failStage) data.system.failStage.count = 0;
  if (data.system.escalation) Object.assign(data.system.escalation, { cycle: 0, cycleAt: 0 });
  const [made] = await target.createEmbeddedDocuments("Item", [data]);
  return made;
}

/** Кнопка «Тест заражения» для одной цели (волна Вздоха Смерти, рана Оспоходца). */
function infectButtonHtml(target, src, { char, mod, label }, idx = 0) {
  return `<button type="button" class="wh-disease-infect-btn" data-once="diseaseInfect${Math.min(19, idx)}" data-target-uuid="${target.uuid}" data-disease-uuid="${src.uuid}"
    data-char="${esc(char)}" data-mod="${Number(mod) || 0}" data-label="${esc(label)}">${esc(target.name)}: тест ${esc(CHARACTERISTICS[char]?.abbr ?? char)}${SIGN(Number(mod) || 0)}</button>`;
}

/** Нажата кнопка заражения: копия болезни на цели и тест заражения (combat/disease-infection.mjs). */
export async function diseaseInfectFromButton(target, src, { char, mod, label }) {
  const copy = await diseaseCopyFor(target, src);
  if (copy?.system?.active) return ui.notifications.info(`${target.name}: ${src.name} уже действует.`);
  const { rollInfectionTest } = await import("./disease-infection.mjs");
  await rollInfectionTest(target, copy, { vector: { label, char, mod: Number(mod) || 0 } });
}

/**
 * Вздох Смерти: больной получил Усталость — психическая волна на всех в радиусе
 * (зовёт sheets/tabs/conditions.mjs::addFatigue). Токены — на текущей Сцене.
 */
export async function diseaseFatigueWave(actor) {
  const tok = actor?.getActiveTokens?.()[0];
  for (const item of activeDiseases(actor)) {
    const w = item.system?.fatigueWave ?? {};
    if (!(Number(w.radius) > 0)) continue;
    const { tokenDistance } = await import("./facing.mjs");
    const near = tok ? (canvas?.tokens?.placeables ?? []).filter(t => {
      // Скрытые ГМом и мёртвые — не в публичную карточку (ревью: засада раскрывалась).
      if (!t.actor || t.actor === actor || t.document?.hidden || t.actor.getFlag?.("warhammer-dbc", "deceased")) return false;
      const d = tokenDistance(tok, t);
      return d != null && d <= Number(w.radius);
    }) : [];
    const label = `Психическая волна (${Number(w.radius)} м)`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦠 ${esc(item.name)} — ${esc(actor.name)}</div>
        <div class="roll-threshold">Получена Усталость — психическая волна в радиусе ${Number(w.radius)} м: все существа — тест ${esc(CHARACTERISTICS[w.char]?.abbr ?? w.char)}${SIGN(Number(w.mod) || 0)} или заражение.</div>
        ${near.length ? near.map((t, i) => infectButtonHtml(t.actor, item, { char: w.char || "t", mod: w.mod, label }, i)).join("") : `<div class="roll-threshold">${tok ? "Рядом никого." : "Токена на сцене нет — кого задело, решает МИ."}</div>`}</div>` });
  }
}

/**
 * Конец рукопашного попадания с непоглощённым уроном (combat/damage.mjs): у
 * атакующего — болезнь, которую распространяет носитель его Черты (Оспоходец):
 * «при каждом таком событии пораженный должен сделать бросок Т+0 или заразиться».
 */
export async function diseaseMeleeSpread(target, attackerUuid) {
  const doc = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
  const attacker = doc?.actor ?? doc;
  if (!attacker?.items || !target) return;
  const { itemHasName } = await import("../rules/predicates.mjs");
  for (const src of attacker.items) {
    const m = src.type === "disease" ? src.system?.meleeSpread : null;
    if (!m?.trait || !attacker.items.some(i => i.type === "trait" && itemHasName(i, m.trait))) continue;
    // Метка для смерти (diseaseOnDeath): кто и когда ранил рукопашной носителем болезни.
    // Последнее ранившее оружие для этого не годится — оно не снимается и приписало бы
    // смерть от чего угодно давнему обидчику (ревью).
    await target.setFlag("warhammer-dbc", "diseaseMeleeHit", { attackerUuid: attacker.uuid, at: Number(game.time?.worldTime) || 0 });
    if (!m.char || target.items.some(i => i.type === "disease" && i.name === src.name && i.system?.active)) continue;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: attacker }),
      content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦠 ${esc(src.name)} — ${esc(target.name)}</div>
        <div class="roll-threshold">Рана от рукопашной атаки ${esc(attacker.name)}: тест заражения.</div>
        ${infectButtonHtml(target, src, { char: m.char, mod: m.mod, label: `Рана от ${attacker.name}` })}</div>` });
  }
}

/**
 * Смерть признана (sheets/tabs/body.mjs::setDeceased, переход «жив → мёртв»):
 *  • своя болезнь с riseOnDeath — восстание по расписанию (флаг diseaseRise);
 *  • Гниль Нургла (onDeathSummon), T дошла до 0 — карточка ГМу «Призвать»;
 *  • убит рукопашной атакой носителя Черты, распространяющей болезнь:
 *    killedInfect (Оспа) — заражён сразу, тест трупа; killedRise (Чума
 *    Неверия) — восстаёт через тот же срок, Раны не удваиваются.
 * Убийца — по метке свежей рукопашной раны (diseaseMeleeHit, ставит diseaseMeleeSpread).
 * @param {?Item} weapon последнее ранившее оружие — не используется (метка не снимается)
 */
export async function diseaseOnDeath(actor, weapon = null) {
  const now = Number(game.time?.worldTime) || 0;
  void weapon;
  // Уже восставший зомби второй раз не встаёт (ревью: петля с удвоением Ран).
  const alreadyRisen = zombieHalfChars(actor);
  let rise = null;
  // «Персонажи… покровительства Нургла и Орки игнорируют все эффекты, кроме
  // восстания как Зомби после смерти» — восстание по system.active, без иммунитета.
  if (!actor) return;
  if (!alreadyRisen) for (const item of [...(actor.items ?? [])].filter(i => i?.type === "disease" && i.system?.active)) {
    rise ??= riseScheduleFor(item.system?.riseOnDeath, now, item.name);
  }
  for (const item of activeDiseases(actor)) {
    const sm = item.system?.onDeathSummon ?? {};
    if (sm.actorId && (Number(actor.system?.characteristics?.t?.total) || 0) <= 0) await offerDeathSummon(actor, item, sm);
  }
  // Убийца — по свежей метке рукопашной раны носителем болезни (не старше 5 минут игрового времени).
  const hit = actor.getFlag?.("warhammer-dbc", "diseaseMeleeHit");
  const fresh = hit && now - (Number(hit.at) || 0) <= 300;
  const kdoc = fresh ? await fromUuid(hit.attackerUuid).catch(() => null) : null;
  const killer = kdoc?.actor ?? kdoc;
  if (hit) await actor.unsetFlag("warhammer-dbc", "diseaseMeleeHit");
  if (killer?.items && !alreadyRisen) {
    const { itemHasName } = await import("../rules/predicates.mjs");
    for (const src of killer.items) {
      const m = src.type === "disease" ? src.system?.meleeSpread : null;
      if (!m?.trait || !killer.items.some(i => i.type === "trait" && itemHasName(i, m.trait))) continue;
      if (m.killedRise && ![...(actor.items ?? [])].some(i => i.type === "disease" && i.name === src.name)) {
        rise ??= riseScheduleFor(src.system?.riseOnDeath, now, src.name, { fromKill: true });
        // Восставший жертва сам распространяет дальше (цепочка Зомби): болезнь — на нём, выключенной.
        await diseaseCopyFor(actor, src);
      }
      if (m.killedInfect) {
        const copy = await diseaseCopyFor(actor, src);
        if (!copy.system?.active) {
          await copy.update({ "system.active": true, "system.infectedAt": now });
          await onInfectStep(actor, copy);
        }
      }
    }
  }
  // Труп уже поднялся (провал теста Оспы при заражении) — своего восстания не ставим.
  if (!rise || !actor.getFlag?.("warhammer-dbc", "deceased")) return;
  if (rise.at <= now) await riseAsZombie(actor, rise);
  else {
    await actor.setFlag("warhammer-dbc", "diseaseRise", rise);
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦠 ${esc(rise.source)} — ${esc(actor.name)}</div>
        <div class="roll-threshold">Тело поднимется через ${Math.round((rise.at - now) / 60)} мин. игрового времени (Календарь).</div></div>` });
  }
}

/** Часы Состояний — в том числе у мёртвого (combat/condition-clock.mjs): срок восстания вышел. */
export async function diseaseRiseClock(actor, { to }) {
  const rise = actor?.getFlag?.("warhammer-dbc", "diseaseRise");
  if (!rise || Number(to) < Number(rise.at)) return;
  await actor.unsetFlag("warhammer-dbc", "diseaseRise");
  await riseAsZombie(actor, rise);
}

/** Мёртвый встаёт: снова жив, Раны (вос­становлены и удвоены — по болезни), Черта восставшего. */
async function riseAsZombie(actor, rise) {
  if (!actor.getFlag?.("warhammer-dbc", "deceased")) return;
  const { setDeceased } = await import("../sheets/tabs/body.mjs");
  await setDeceased(actor, false);
  // «Восстанавливает весь запас Ран и сразу же удваивает их»: запас — с поправками
  // (effectiveMax), удвоение — прибавкой к хранимому максимуму на ту же величину.
  const stored = Number(actor.system?.wounds?.max) || 0;
  const full = Number(actor.system?.wounds?.effectiveMax ?? stored) || stored;
  await actor.update(rise.doubleWounds ? { "system.wounds.max": stored + full, "system.wounds.value": full * 2 } : { "system.wounds.value": Math.max(0, Number(actor.system?.wounds?.value) || 0) });
  const max = full;
  const granted = await grantPackTrait(actor, { id: rise.source }, rise.traitId);
  // Таланты погасли (zombie.*): их эффекты Конструктора — выключить (ревью: бонусы оставались на листе).
  const { syncItemEffectsDisabled } = await import("../apps/effects.mjs");
  for (const t of actor.items.filter(i => i.type === "talent")) await syncItemEffectsDisabled(t);
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🧟 ${esc(rise.source)} — ${esc(actor.name)}</div>
      <div class="roll-threshold">Мёртвое тело поднимается${granted ? `: <b>${esc(granted)}</b>` : ""}.${rise.doubleWounds ? ` Раны восстановлены и удвоены: <b>${max * 2}</b>.` : ""} Действует МИ.</div></div>` });
}

/** Карточка ГМу: из трупа призывается Чумонос (или Герольд при Inf 50+). */
async function offerDeathSummon(actor, item, sm) {
  const inf = Number(actor.system?.characteristics?.inf?.total) || 0;
  const id = sm.altActorId && inf >= (Number(sm.altInfMin) || Infinity) ? sm.altActorId : sm.actorId;
  const doc = await game.packs?.get("warhammer-dbc.bestiary")?.getDocument?.(id)?.catch?.(() => null) ?? null;
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), whisper: ChatMessage.getWhisperRecipients("GM"),
    content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦠 ${esc(item.name)} — ${esc(actor.name)}</div>
      <div class="roll-threshold">Из трупа призывается <b>${esc(doc?.name ?? "демон")}</b>${Number(sm.days) ? ` — в материуме до ${Number(sm.days)} суток` : ""}.</div>
      <button type="button" class="wh-disease-summon-btn" data-actor-id="${esc(id)}" data-corpse-uuid="${actor.uuid}">Призвать на сцену</button></div>` });
}

/** Кнопка «Призвать на сцену» (только ГМ): актор из Бестиария в мир и токен рядом с трупом. */
export async function diseaseSummonFromButton(actorId, corpse) {
  if (!game.user?.isGM) return ui.notifications.warn("⚠️ Призывает МИ.");
  const pack = game.packs?.get("warhammer-dbc.bestiary");
  if (!pack) return;
  const summoned = await game.actors.importFromCompendium(pack, actorId);
  const tok = corpse?.getActiveTokens?.()[0];
  if (summoned && tok && canvas?.scene) {
    const td = await summoned.getTokenDocument({ x: tok.document.x + (canvas.grid?.size ?? 100), y: tok.document.y });
    await canvas.scene.createEmbeddedDocuments("Token", [td.toObject()]);
  }
  return summoned;
}

/** Сколько Ран прибавляют записи «Раны» выданной Черты (по копии на акторе). */
function grantedWoundsGain(actor, traitId) {
  const t = [...(actor.items ?? [])].reverse().find(i => i.type === "trait" && i._stats?.compendiumSource?.endsWith?.(traitId))
    ?? [...(actor.items ?? [])].reverse().find(i => i.type === "trait" && i.getFlag?.("warhammer-dbc", "diseaseGrant"));
  return (t?.flags?.["warhammer-dbc"]?.mechanics ?? []).flatMap(g => g.entries ?? [])
    .filter(e => e.kind === "wounds").reduce((n, e) => n + (Number(e.woundsValue) || 0), 0);
}

/** Выдать Черту из пака traits по id (превращение болезнью); метка diseaseGrant — id болезни. */
async function grantPackTrait(actor, item, traitId) {
  const doc = await game.packs?.get("warhammer-dbc.traits")?.getDocument?.(traitId);
  if (!doc) return "";
  const data = doc.toObject();
  delete data._id;
  foundry.utils.setProperty(data, "flags.warhammer-dbc.diseaseGrant", item.id);
  await actor.createEmbeddedDocuments("Item", [data]);
  return doc.name;
}

/**
 * Тест сразу после заражения (Ходячая Оспа, стр. 471): «бросок W+0. При Успехе…
 * 1 непоглощаемого R Dmg в начале каждого своего Хода, пока не умрёт. При
 * неудаче он Оглушается на 3 Хода… +10 Ран, Unnatural S (+2), Unnatural T (+4),
 * Regeneration (1), Stuff of Nightmares… не может двигаться быстрее Полного
 * движения, А −10» — всё это несёт Черта failTraitId. Труп: «при Успехе
 * разлагается до костей, при провале изменяется в Оспоходца… поднимает Раны до 0».
 * Зовёт combat/disease-infection.mjs после заражения.
 */
export async function onInfectStep(actor, item) {
  const o = item?.system?.onInfect ?? {};
  if (!o.char || item.system?.infectResult) return;
  const dead = !!actor.getFlag?.("warhammer-dbc", "deceased");
  const t = await rollConditionCharTest(actor, o.char, o.mod);
  const head = `Сразу после заражения — тест ${esc(CHARACTERISTICS[o.char]?.abbr ?? o.char)}${SIGN(Number(o.mod) || 0)} (<b>${t.eff}</b>): <b>${t.rv}</b>`;
  await item.update({ "system.infectResult": t.success ? "success" : "fail" });
  const lines = [];
  if (t.success) {
    lines.push(`${head} — <span class="roll-success">успех</span>`);
    lines.push(dead ? "Труп стремительно разлагается до костей."
      : `Тело разрушается: ${Number(o.successTurnWounds) || 0} непоглощаемого урона в начале каждого своего Хода, пока не умрёт.`);
  } else {
    lines.push(`${head} — <span class="roll-failure">провал</span>`);
    if (dead) {
      const { setDeceased } = await import("../sheets/tabs/body.mjs");
      await setDeceased(actor, false);
      await actor.update({ "system.wounds.value": 0 });
      lines.push("Мёртвое тело поднимается — без сознания прежнего хозяина. Раны подняты до 0.");
    }
    if (!dead && Number(o.failStunRounds) > 0) {
      const { conditionApplyFields } = await import("../sheets/tabs/conditions.mjs");
      await actor.update(conditionApplyFields("stunned", Number(o.failStunRounds), actor));
      lines.push(`<b>Оглушён</b> на ${Number(o.failStunRounds)} Хода — тело перестраивается.`);
    }
    const granted = o.failTraitId ? await grantPackTrait(actor, item, o.failTraitId) : "";
    // «+10 Ран» — и к текущим (запись Конструктора поднимает только максимум; возврат QA 29.11). Труп — Раны 0.
    if (granted && !dead) {
      const gain = grantedWoundsGain(actor, o.failTraitId);
      if (gain) await actor.update({ "system.wounds.value": (Number(actor.system?.wounds?.value) || 0) + gain });
    }
    if (granted) lines.push(`Получена Черта <b>${esc(granted)}</b> — телом правит чуждая воля (действует МИ, пока носитель не присягнёт Нурглу).`);
  }
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [t.roll],
    content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦠 ${esc(item.name)} — ${esc(actor.name)}</div>
      ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}</div>` }));
}

/**
 * Начало своего Хода (hooks.mjs):
 *  • Ходячая Оспа, успех теста при заражении — непоглощаемый R урон в торс;
 *  • Вирус Облитератора, стадия 2+ — стрелковое оружие в руке: «Если больной
 *    держит стрелковое оружие в руке дольше 2-х Ходов, то в начале 3-го Хода
 *    начинает прирастать» (метка oblFused и handOfDeathSource — не тратит
 *    базовые боеприпасы, rules/ammo-free.mjs; не выбить — combat.cannotBeDisarmed).
 */
export async function diseaseTurnStart(actor) {
  if (!actor || actor.getFlag?.("warhammer-dbc", "deceased")) return;
  // Трескающиеся Кости, 5–6 провалов: «только 1 ОД в раунд и 0 реакций», тест боли на каждое действие.
  const caps = diseaseStageCaps(actor.items, isItemActive);
  if (caps.ap != null || caps.reactions != null || caps.pain) {
    const upd = {};
    if (caps.ap != null && (Number(actor.system?.actionPoints?.value) || 0) > caps.ap) upd["system.actionPoints.value"] = caps.ap;
    if (caps.reactions != null) { upd["system.reactions.value"] = caps.reactions; upd["system.reactions.defenseValue"] = caps.reactions; upd["system.reactions.strangeValue"] = caps.reactions; }
    if (Object.keys(upd).length) await actor.update(upd);
    const p = caps.pain;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦴 ${esc(p?.source ?? "Болезнь")} — ${esc(actor.name)}</div>
        <div class="roll-threshold">Начало Хода: ОД не больше ${caps.ap ?? "—"}, Реакций ${caps.reactions ?? "—"}.</div>
        ${p ? `<div class="roll-threshold">Перед каждым полудействием или ментальным действием — тест ${esc(CHARACTERISTICS[p.char]?.abbr ?? p.char)}${SIGN(p.mod)}: провал — минуту полностью Беспомощен.</div>
        <button type="button" class="wh-disease-pain-btn" data-actor-uuid="${actor.uuid}" data-char="${esc(p.char)}" data-mod="${p.mod}">Тест боли ${esc(CHARACTERISTICS[p.char]?.abbr ?? p.char)}${SIGN(p.mod)}</button>` : ""}</div>` });
  }
  for (const item of activeDiseases(actor)) {
    const o = item.system?.onInfect ?? {};
    if (item.system?.infectResult === "success" && Number(o.successTurnWounds) > 0) {
      const loss = await applyWoundLoss(actor, Number(o.successTurnWounds));
      const { secondaryCritHtml } = await import("./secondary-crit.mjs");
      const crit = await secondaryCritHtml(actor, loss, { damageType: "rending", hitLocation: "Торс" });
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦠 ${esc(item.name)} — ${esc(actor.name)}</div>
          <div class="roll-threshold">Начало Хода: ${Number(o.successTurnWounds)} непоглощаемого R урона в торс — Раны ${loss.currentWounds} → ${loss.newWounds}</div>${crit}</div>` });
    }
    if (obliteratorStage(item.system, Number(game.time?.worldTime) || 0) >= 2) await obliteratorHeldTurn(actor, item);
  }
}

/**
 * Медитация (Хрупкая Кома): «Один день отменяет потерю сегодняшней и прошлой
 * характеристики, и так до тех пор, пока больной полностью не восстановится,
 * после чего болезнь погибает». Раз в сутки; потери двух последних тиков
 * снимаются; урона в эти Характеристики не осталось — болезнь излечена.
 */
export async function diseaseMeditate(actor, item) {
  const now = Number(game.time?.worldTime) || 0;
  const last = Number(item.getFlag("warhammer-dbc", "meditatedAt")) || 0;
  if (last && now - last < SECONDS_PER_DAY) return ui.notifications.warn(`${item.name}: медитация — раз в сутки.`);
  const queue = [...(item.getFlag("warhammer-dbc", "recentLoss") ?? [])];
  // Сегодняшняя и одна прошлая потеря — две последние в очереди; остальные ждут следующих дней.
  const healNow = queue.splice(-2, 2);
  const { healCharDamage } = await import("./char-damage.mjs");
  const parts = [];
  for (const r of healNow) for (const [k, n] of Object.entries(r.loss ?? {})) {
    const h = await healCharDamage(actor, k, Number(n) || 0);
    if (h) parts.push(`${esc(CHARACTERISTICS[k]?.abbr ?? k)} +${h}`);
  }
  await item.update({ "flags.warhammer-dbc.meditatedAt": now, "flags.warhammer-dbc.recentLoss": queue });
  // «Пока больной полностью не восстановится» — все потери от этой болезни отменены.
  const clean = healNow.length > 0 && queue.length === 0;
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🧘 ${esc(item.name)} — ${esc(actor.name)}</div>
      <div class="roll-threshold">${Number(item.system?.meditationHours) || 3} ч непрерывной медитации: потери сегодня и вчера отменены — ${parts.join(", ") || "отменять нечего"}.</div></div>` });
  if (clean) {
    // Из комы — вместе с болезнью: W снова выше 0, а отсчёт выхода уходит вместе с предметом (ревью).
    if (actor.system?.conditions?.coma && (Number(actor.system?.characteristics?.wp?.total) || 0) > 0) {
      const { conditionRemoveFields } = await import("../sheets/tabs/conditions.mjs");
      await actor.update(conditionRemoveFields("coma"));
    }
    await cureDisease(actor, item, "потери Характеристик полностью отменены медитацией — болезнь погибла");
  }
}

/** Тентарус: «Больной получает свойство Mutant (1)… покровители Нургла… Абсурдно Толстый или Mutant (3)». */
async function tentarusGift(actor, item) {
  if (!actor) return;
  const { isNurglePatron } = await import("../rules/blossom-strains.mjs");
  let pick = "mutant1";
  if (isNurglePatron(actor)) {
    pick = await foundry.applications.api.DialogV2.wait({
      window: { title: `${item.name} — ${actor.name}` },
      content: "<p>Покровитель Нургла: выберите дар штамма Тентарус (субмутация, если она есть, — 7).</p>",
      buttons: [{ action: "fat", label: "Абсурдно Толстый", default: true, callback: () => "fat" },
                { action: "mutant3", label: "Mutant (3)", callback: () => "mutant3" }],
      rejectClose: false
    }) ?? "fat";
  }
  const name = pick === "fat"
    ? await grantFromPack(actor, item, "warhammer-dbc.mutations", "NEpfWFtgJU3Bb7iN")
    : await grantFromPack(actor, item, "warhammer-dbc.traits", "Fvy09B8xPjRVFpdx", pick === "mutant3" ? 3 : 1);
  if (name) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦠 ${esc(item.name)} — ${esc(actor.name)}</div>
      <div class="roll-threshold">Штамм Тентарус: получено <b>${esc(name)}</b>${pick === "fat" ? " (субмутация 7 — выбрать на листе)" : ""}.</div></div>` });
}

/** Предмет из пака на актора (рейтинг Черты — через тот же rescale, что у выдачи Черт). */
async function grantFromPack(actor, item, packId, docId, rating = null) {
  const doc = await game.packs?.get(packId)?.getDocument?.(docId);
  if (!doc) return "";
  const data = doc.toObject();
  delete data._id;
  if (rating != null && data.system?.hasRating) {
    const { rescaleTraitByRating } = await import("../apps/mechanics.mjs");
    rescaleTraitByRating(data, rating);
    data.system.rating = rating;
  }
  foundry.utils.setProperty(data, "flags.warhammer-dbc.diseaseGrant", item.id);
  await actor.createEmbeddedDocuments("Item", [data]);
  return rating != null ? `${doc.name} — ${rating}` : doc.name;
}

/** Долорус: непоглощённый урон → тест W+0, провал — Оглушён 1+Провалы Раундов. */
export async function strainStuporTest(actor) {
  const t = await rollConditionCharTest(actor, "wp", 0);
  let tail = `<span class="roll-success">успех — держится</span>`;
  if (!t.success) {
    const { deg } = testOutcome(t.rv, t.eff);
    const { conditionApplyFields } = await import("../sheets/tabs/conditions.mjs");
    await actor.update(conditionApplyFields("stunned", 1 + deg, actor));
    tail = `<span class="roll-failure">провал (${deg})</span> — ступор от боли: <b>Оглушён</b> на ${1 + deg} Раунд.`;
  }
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [t.roll],
    content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦠 Долорус — ${esc(actor.name)}</div>
      <div class="roll-threshold">Боль от раны — тест W+0 (<b>${t.eff}</b>): <b>${t.rv}</b> — ${tail}</div></div>` }));
}

/** Кнопка «Тест боли» (Трескающиеся Кости): провал — Беспомощен на минуту. */
export async function diseasePainTest(actor, char, mod) {
  const t = await rollConditionCharTest(actor, char, mod);
  let tail = `<span class="roll-success">успех — действует</span>`;
  if (!t.success) {
    const { applyConditionWithDuration } = await import("./condition-effects.mjs");
    await applyConditionWithDuration(actor, "helpless", { value: 1, unit: "minutes" });
    tail = `<span class="roll-failure">провал</span> — боль заполняет разум: <b>Беспомощен</b> на минуту, действие не совершено`;
  }
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [t.roll],
    content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦴 Тест боли — ${esc(actor.name)}</div>
      <div class="roll-threshold">${esc(CHARACTERISTICS[char]?.abbr ?? char)}${SIGN(Number(mod) || 0)} (<b>${t.eff}</b>): <b>${t.rv}</b> — ${tail}</div></div>` }));
}

const RANGED_CLASSES = new Set(["pistol", "basic", "heavy", "launcher", "ranged"]);

/** Ход с оружием в руке: счётчик Ходов, на третьем — оружие прирастает. */
async function obliteratorHeldTurn(actor, item) {
  const { getHeldHand } = await import("../rules/hands.mjs");
  for (const w of actor.items) {
    if (w.type !== "weapon" || w.getFlag("warhammer-dbc", "oblFused")) continue;
    const held = RANGED_CLASSES.has(String(w.system?.weaponClass ?? "")) && !!getHeldHand(w);
    // Счёт «Ходов подряд» — в пределах одного боя: новый бой начинает заново.
    const combatId = game.combat?.id ?? "";
    const prev = w.getFlag("warhammer-dbc", "oblHeldTurns");
    const prevN = prev && typeof prev === "object" && prev.combatId === combatId ? Number(prev.n) || 0 : 0;
    const n = held ? prevN + 1 : 0;
    if (!held) { if (w.getFlag("warhammer-dbc", "oblHeldTurns")) await w.unsetFlag("warhammer-dbc", "oblHeldTurns"); continue; }
    if (n >= 3) {
      await w.update({ "flags.warhammer-dbc.oblFused": item.id, "flags.warhammer-dbc.handOfDeathSource": item.id, "flags.warhammer-dbc.-=oblHeldTurns": null });
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}⚙ ${esc(item.name)} — ${esc(actor.name)}</div>
          <div class="roll-threshold"><b>${esc(w.name)}</b> прирастает к руке: не выбить и не вырвать, стреляет без базовых боеприпасов.</div></div>` });
    } else await w.setFlag("warhammer-dbc", "oblHeldTurns", { n, combatId });
  }
}

/**
 * Вирус Облитератора: разовые последствия при переходе на стадию 4, 5, 6
 * (отметка system.oblStage — достигнутая стадия, чтобы не повторять).
 * @returns {Promise<string[]>} строки карточки
 */
async function obliteratorStep(actor, item, now, rolls) {
  const stage = obliteratorStage(item.system, now);
  const was = Number(item.system?.oblStage) || 0;
  if (stage <= was) return [];
  await item.update({ "system.oblStage": stage });
  const lines = [`Вирус перешёл на стадию <b>${stage}</b>.`];
  const permI = async (formula, need) => {
    if (techUseAtLeast(actor, need)) return `Tech-Use ${need === "knows" ? "+0" : "+10"} есть — рассудок выдерживает перестройку.`;
    const roll = await new Roll(formula).evaluate();
    rolls.push(roll);
    const r = await applyCharDamage(actor, "int", roll.total, { portion: { hours: 0, source: item.name }, cause: "disease" });
    return `Без Tech-Use ${need === "knows" ? "+0" : "+10"} сознание ломается: ${formula} = <b>${roll.total}</b> перманентного урона I (I ${r.before} → ${r.after}).`;
  };
  for (let s = was + 1; s <= stage; s++) {
    if (s === 2) lines.push("Стрелковое оружие, удержанное в руке дольше 2 Ходов, прирастает к ней.");
    if (s === 3) lines.push("Приросшее оружие уже не оторвать; больной срастается с бронёй — она больше не требует питания.");
    if (s === 4) lines.push("Может втягивать и отращивать приросшее оружие до пистолета (копии оружия выдаёт МИ). " + await permI("1d10", "knows"));
    if (s === 5) {
      lines.push("Может втягивать любое стрелковое оружие и поглощать металл. " + await permI("2d10", "trained"));
      const granted = await grantPackTrait(actor, item, OBLITERATOR_FUSION_TRAIT);
      if (granted) lines.push(`Получена Черта <b>${esc(granted)}</b> (Machine (8), Unnatural S (4), Unnatural T (4), Size (+1)).`);
      const worn = actor.items.filter(i => i.type === "armor" && i.system?.equipped);
      for (const a of worn) await a.update({ "system.equipped": false, "flags.warhammer-dbc.oblAbsorbed": item.id });
      if (worn.length) lines.push(`Броня поглощена телом: ${worn.map(a => esc(a.name)).join(", ")} (снята).`);
    }
    if (s === 6) {
      const pack = game.packs?.get("warhammer-dbc.elite-archetypes");
      const doc = await pack?.getDocument?.(OBLITERATOR_ELITE);
      if (doc && ![...actor.items].some(i => i.type === "eliteArchetype" && i.name === doc.name)) {
        const { buyEliteArchetype } = await import("../apps/elite-buy.mjs");
        await buyEliteArchetype(actor, doc, { force: true, reason: "Вирус Облитератора — в долг" });
        lines.push(`Полная трансформация: Элитный архетип <b>${esc(doc.name)}</b> (опыт — в долг, прокачка закрыта до его погашения).`);
      }
      if ((Number(actor.system?.characteristics?.int?.total) || 0) < 50) {
        const mad = await grantPackTrait(actor, item, OBLITERATOR_MADNESS_TRAIT);
        if (mad) lines.push(`I ниже 50 — <b>${esc(mad)}</b>: атакует всех без разбору (действует МИ).`);
      }
    }
  }
  return lines;
}

/** Черты пака traits, которые выдаёт Вирус Облитератора. */
const OBLITERATOR_FUSION_TRAIT = "OblitFusionTr001";
const OBLITERATOR_MADNESS_TRAIT = "OblitMadnessTr01";
/** Элитный архетип «Облитератор» (стр. 128) в паке elite-archetypes. */
const OBLITERATOR_ELITE = "O3EQEVnvLxYzY95S";

/**
 * Конец своего Хода (hooks.mjs): болезни с уроном «за Ход со всеми ОД» (Хворь
 * Слабости) — 1d5 урона в Характеристику, метка «урон был» для излечения.
 */
export async function diseaseTurnEnd(actor) {
  if (!actor || !allApSpent(actor)) return;
  for (const item of activeDiseases(actor)) {
    const formula = item.system?.allApDamage?.formula;
    const keys = allApDamageKeys(item.system);
    if (!formula || !keys.length) continue;
    const roll = await new Roll(String(formula)).evaluate();
    const parts = [];
    for (const k of keys) {
      const r = await applyCharDamage(actor, k, roll.total, { cause: "disease" });
      if (r.applied) parts.push(`${CHARACTERISTICS[k]?.abbr ?? k} −${r.applied}`);
    }
    await item.setFlag("warhammer-dbc", "allApHit", true);
    await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: roll.dice?.length ? [roll] : [],
      content: `<div class="wh-roll-result"><div class="roll-header">${ICON()}🦠 ${esc(item.name)} — ${esc(actor.name)}</div>
        <div class="roll-threshold">Потрачены все ОД за Ход: ${esc(String(formula))} = <b>${roll.total}</b> → ${parts.join(", ") || "урон не лёг"}.</div></div>` }));
  }
}

/**
 * Шаг нарастающей болезни на момент now: Беспомощен, когда штраф больше T;
 * на день развязки — человек погибает, Астартес падает до 0 Ран и начинает
 * новый цикл (после astartesCycles циклов — смерть; «или Чумной Десантник» — стол).
 * @returns {Promise<{line:string, died:boolean}>}
 */
/** Ступени истончения Завесы для актора (Штамм Фидаэ). */
async function veilStepsOf(actor) {
  try {
    const { veilStepsFor } = await import("../rules/veil-steps.mjs");
    return Math.max(0, Number(veilStepsFor(actor).total) || 0);
  } catch { return 0; }
}

const ALL_LOCATIONS = ["Голова", "Торс", "П. Рука", "Л. Рука", "П. Нога", "Л. Нога"];
// «убивает цель» — тоже смерть (возврат QA 29.11).
const DEADLY_CRIT = /кровотеч|смерт|умира|погиба|убива/i;

/**
 * Критический Эффект от провала теста болезни (Воспалённый Саван, Проклятие
 * Гнили): уровень по формуле ({dof} — Провалы, {count} — уже проваленные тесты),
 * в торс или во все части тела; блок — тот же, что у вторичного крита.
 */
async function diseaseCritHtml(actor, item, test, dof, rolls) {
  const count = Number(item.system?.failStage?.count) || 0;
  const formula = String(test.critFormula || "1d5+{dof}").replaceAll("{dof}", String(Math.max(1, Number(dof) || 1))).replaceAll("{count}", String(count));
  const roll = await new Roll(formula).evaluate();
  if (roll.dice?.length) rolls.push(roll);
  const level = Math.max(1, roll.total);
  const { getCriticalEffect } = await import("../../critical-tables.mjs");
  const { secondaryCritHtml } = await import("./secondary-crit.mjs");
  const patronSafe = test.critSkipPatron && String(actor.system?.patronGod ?? "") === test.critSkipPatron;
  const out = [`<div class="roll-threshold">Критический Эффект ${esc(formula)} = <b>${level}</b>${test.critAll ? " — во все части тела" : ""}</div>`];
  for (const loc of test.critAll ? ALL_LOCATIONS : ["Торс"]) {
    if (patronSafe && DEADLY_CRIT.test(String(getCriticalEffect(test.critType, loc, level) ?? ""))) {
      out.push(`<div class="roll-threshold">${esc(loc)}: крит с Кровотечением или смертью — Покровительство игнорирует.</div>`);
      continue;
    }
    out.push(await secondaryCritHtml(actor, { gotCritical: true, newCritical: level }, { damageType: test.critType, hitLocation: loc }));
  }
  // «За каждый проваленный тест данный критический эффект получает +1».
  if (test.critGrow) await item.update({ "system.failStage.count": count + 1 });
  return out.join("");
}

/** Кровотечение от тика болезни (Трескающиеся Кости: «а также Кровотечение»). */
async function tickBleeding(actor) {
  const { conditionApplyFields } = await import("../sheets/tabs/conditions.mjs");
  // Уже кровоточит — уровень не снижаем (наложение не складывается).
  const cur = Number(actor.system?.conditions?.bleedingLevel) || 0;
  await actor.update(conditionApplyFields("bleeding", Math.max(1, cur), actor));
  return ", <b>Кровотечение</b>";
}

/** Провал теста стадий: счётчик +1, подпись стадии, смерть на deathAt. */
async function failStageStep(actor, item) {
  const s = item.system?.failStage ?? {};
  const count = (Number(s.count) || 0) + 1;
  await item.update({ "system.failStage.count": count });
  const deathAt = Number(s.deathAt) || 0;
  if (deathAt && count >= deathAt) {
    const { killByCondition } = await import("./condition-death.mjs");
    const dead = await killByCondition(actor, "disease");
    // Божественная Защита / «Пусть течёт» отвели смерть — счётчик дальше не растёт.
    if (!dead) {
      await item.update({ "system.failStage.count": deathAt - 1 });
      return { line: `провалов <b>${count}</b> — смерть отведена (защита/«Пусть течёт»).`, died: false };
    }
    return { line: `провалов <b>${count}</b> — ${esc(s.deathText || "болезнь убивает")}: <b>смерть</b>.`, died: true };
  }
  const text = failStageText(s, count);
  return { line: `провалов <b>${count}</b>${deathAt ? ` из ${deathAt}` : ""}.${text ? ` ${esc(text)}` : ""}`, died: false };
}

async function escalationStep(actor, item, now) {
  const sys = item.system;
  const e = sys.escalation ?? {};
  if (escalationBurstDue(sys, now)) {
    const astartes = isAstartes(actor);
    const cycle = (Number(e.cycle) || 0) + 1;
    // Новый цикл (и Астартес, и выживший под защитой) начинается с дня 1 —
    // Беспомощность от штрафа прошлого цикла снимается.
    const restart = async () => {
      await item.update({ "system.escalation.cycle": cycle, "system.escalation.cycleAt": now });
      await releaseDiseaseHelpless(actor, item);
    };
    const burst = esc(e.burstText || "развязка болезни");
    if (!astartes || cycle >= (Number(e.astartesCycles) || 0)) {
      const { killByCondition } = await import("./condition-death.mjs");
      const dead = await killByCondition(actor, "disease");
      if (!dead) {
        await restart();
        return { line: `${burst} — смерть отведена (защита/«Пусть течёт»), болезнь начинается заново.`, died: false };
      }
      return { line: astartes
        ? `${burst} — ${cycle}-й цикл: <b>смерть</b> от истощения (или иное — решает МИ).`
        : `${burst} — <b>смерть</b>.`, died: true };
    }
    await actor.update({ "system.wounds.value": 0 });
    await restart();
    return { line: `${esc(e.cycleText || e.burstText || "развязка болезни")} Раны 0. Цикл ${cycle + 1} из ${Number(e.astartesCycles) || 0}.`, died: false };
  }
  const helpless = escalationHelpless(sys, now, actor.system?.characteristics?.t?.total);
  if (helpless && !actor.system?.conditions?.helpless) {
    const { conditionApplyFields } = await import("../sheets/tabs/conditions.mjs");
    await actor.update(conditionApplyFields("helpless", null, actor));
    await item.setFlag("warhammer-dbc", HELPLESS_FLAG, true);
    return { line: `Штраф ${escalationPenalty(sys, now)} больше T — <b>Беспомощен</b>.`, died: false };
  }
  if (!helpless && item.getFlag?.("warhammer-dbc", HELPLESS_FLAG)) {
    await releaseDiseaseHelpless(actor, item);
    return { line: "Штраф снова не больше T — Беспомощность снята.", died: false };
  }
  return { line: "", died: false };
}

/**
 * Болезнь включена, но погашена (Метка Нургла, isItemActive): часы нарастающей
 * болезни стоят — начало цикла сдвигается на прошедший отрезок, чтобы после
 * снятия Метки не наступила сразу развязка; Беспомощность от неё снимается (ревью 2).
 */
async function suppressedDiseasesPause(actor, { from, to }) {
  const span = Math.max(0, Number(to) - Number(from));
  for (const item of actor?.items ?? []) {
    if (item?.type !== "disease" || !item.system?.active || isItemActive(item)) continue;
    const e = item.system.escalation ?? {};
    if (span && Number(e.perDay) > 0) {
      const start = Number(e.cycleAt) || Number(item.system.infectedAt) || 0;
      if (start) await item.update({ "system.escalation.cycleAt": start + span });
    }
    await releaseDiseaseHelpless(actor, item);
  }
}

/** Метка «Беспомощность наложила эта болезнь» — снимаем только свою. */
const HELPLESS_FLAG = "diseaseHelpless";

/** Снять Беспомощность, наложенную болезнью (новый цикл, штраф упал, излечение). */
async function releaseDiseaseHelpless(actor, item) {
  if (!item?.getFlag?.("warhammer-dbc", HELPLESS_FLAG)) return;
  if (actor.system?.conditions?.helpless) {
    const { conditionRemoveFields } = await import("../sheets/tabs/conditions.mjs");
    await actor.update(conditionRemoveFields("helpless"));
  }
  if (item.id && actor.items?.get?.(item.id)) await item.unsetFlag("warhammer-dbc", HELPLESS_FLAG);
}

/**
 * Излечение: болезнь снята с листа, запертый ею урон снова восстанавливается.
 * @param {string} why подпись для карточки
 */
export async function cureDisease(actor, item, why) {
  if (!actor || !item) return;
  const { patch } = releaseFatigueLockFields(actor, diseaseLockKey(item), game.time?.worldTime ?? 0);
  if (Object.keys(patch).length) await actor.update(patch);
  // Беспомощность от этой болезни (Чума Разрушения) уходит вместе с ней.
  await releaseDiseaseHelpless(actor, item);
  const name = item.name;
  await item.delete();
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("spark", "#4dffa6")}${esc(actor.name)} — излечён: ${esc(name)}</div>
      <div class="roll-outcome"><span class="roll-success">${esc(why)}</span></div>
    </div>`
  }, game.settings.get("core", "rollMode")));
}

/**
 * Итог теста лечения по болезни (зовёт sheets/tabs/healing.mjs::applyDiseaseCure).
 * @returns {Promise<string|null>} строка для карточки лечения; null — у болезни нет банка/срока
 */
export async function diseaseCureResult(patient, disease, { success, deg }) {
  if (!disease?.system?.cureMode) return null;
  const now = game.time?.worldTime ?? 0;
  // Тест лечения раньше первого тика Календаря: срок «пройдёт сама» ещё не
  // брошен — бросить сейчас, иначе Успехи пропали бы (ревью core-11).
  await ensureCourseStart(disease, now);
  const sys = disease.system ?? {};
  const step = cureStep(sys, { success, deg }, now);
  await disease.update(step.patch);
  if (sys.cureMode === "bank" || sys.cureMode === "prayer") {
    if (step.cured) { await cureDisease(patient, disease, `набрано ${step.progress} из ${step.need} Успехов лечения`); return `Банк Успехов: <b>${step.progress}/${step.need}</b> — болезнь излечена.`; }
    return `Банк Успехов: <b>${step.progress}/${step.need}</b>${sys.cureEveryHours ? ` · следующий тест не раньше чем через ${sys.cureEveryHours} ч` : ""}.`;
  }
  if (step.daysCut) {
    if (step.cured) { await cureDisease(patient, disease, "лечение сократило срок до нуля"); return "Срок болезни сокращён до нуля — излечена."; }
    const left = Math.max(0, Math.ceil((Number(step.patch["system.cureEndsAt"]) - now) / SECONDS_PER_DAY));
    return `Срок болезни сокращён на <b>${step.daysCut}</b> дн. — осталось ~${left} сут.`;
  }
  return null;
}
