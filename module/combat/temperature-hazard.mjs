// module/combat/temperature-hazard.mjs
// ════════════════════════════════════════════════════════════════════════
//  Тест на Жару и Холод (wdbc-1rno, core-11 п.1.2) — Foundry-обвязка поверх
//  module/rules/temperature-hazard.mjs. Кнопка жмётся вручную в виджете
//  Окружения, worldTime-кулдаун гейтит повтор (тот же приём, что Лучевая
//  болезнь, combat/radiation.mjs).
//
//  Книга (Основная, «Опасности», стр. 483):
//  - Жара: «пройти тест Т, или получить 1 Усталости, которую нельзя снять
//    отдыхом или медитацией, пока персонаж не покинет зону жары. Если он
//    потеряет сознание от этой Усталости, персонаж не может прийти в себя,
//    пока не покинет жару, и продолжает проходить эти тесты, но при провале
//    получает 1d5 урона в Т». Жажда: «штраф –10 на тесты против жары, а если
//    он имеет Усталость от жажды, этот штраф увеличивается до –20» — сколько
//    он пьёт, система не знает, поэтому −20 ставится по замку жажды, а −10
//    («пьёт не вдвое больше») — забота ГМа.
//  - Холод: «тест Т с модификаторами по усмотрению ГМа, или получить 1
//    Усталости и Провалы урона в Т. Ни Усталость, ни урон в Т нельзя снять,
//    пока персонаж не отогреется… потеряет сознание… получая дополнительно
//    1d5 урона в Т за Провалы». С Усталостью от голода — «штраф –20 на все
//    тесты против Холода». Модификатор и частоту ГМ вводит в окне Окружения
//    (env.coldMod/coldFreq); своей таблицы холода нет (решение Сергея
//    27.11.2026 — придуманную таблицу сняли).
//
//  Усталость от жары/холода — замок (rules/fatigue-locks.mjs). Замок снимается
//  сам, когда персонаж ушёл из зоны: часы tempLockClock (обработчик
//  "temperatureLocks" в combat/condition-clock.mjs) смотрят на сцену его
//  токена. Тогда же «оттаивает» запертый урон в Т от холода и проходит
//  обморок, который держала жара/холод.
//
//  Breeze/Бриз (Общие Мутации, wdbc-1rno): «не получает штрафов за
//  экстремальную жару или холод» — держателю тест не нужен вовсе, кнопка
//  сама об этом сообщает и ничего не катает. Так же — Burning Body/Пылающее Тело
//  (wdbc-1rno.16): «иммунитет к экстремальным температурам».
// ════════════════════════════════════════════════════════════════════════

import { isWorldTimeCooldownReady, worldTimeRemaining } from "../rules/cooldown.mjs";
import { tempEffect } from "../constants/environment.mjs";
import { readEnvForScene, currentScene } from "../constants/scene-nexus.mjs";
import { tempHazardIntervalSeconds, BREEZE_CAPABILITY, BURNING_BODY_CAPABILITY, COLD_IMMUNE_CAPABILITY, TEMPERATURE_IMMUNE_CAPABILITY } from "../rules/temperature-hazard.mjs";
import { bloodReplacementSub } from "../rules/blood-replacement.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { hasTalentCapability } from "../rules/ability-by-key.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { TEMPERED_COCOON_CAP } from "../rules/situational.mjs";
import { storedFatigueLocks } from "../rules/fatigue-locks.mjs";
import { hasStuffOfNightmares } from "../rules/stuff-of-nightmares.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { addLockedFatigue, releaseFatigueLock } from "../sheets/tabs/conditions.mjs";
import { applyCharDamage } from "./char-damage.mjs";
import { radiationSceneOf } from "./radiation-scene.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";

const FLAG = "warhammer-dbc";
const TEST_AT_FLAG = "tempHazardTestAt";

/** Секунд до следующего доступного теста (0 — доступен прямо сейчас). */
export function tempHazardRemaining(testAt, worldTime, intervalSeconds) {
  return worldTimeRemaining(testAt, worldTime, intervalSeconds);
}

/** Иммунитет к экстремальным температурам: подпись причины или "" — не иммунен. */
export function temperatureImmunity(actor, kind = null) {
  if (hasRuleFlag(actor, BREEZE_CAPABILITY)) return "Бриз держит вокруг комфортную температуру";
  // Холодная Кровь (стр. 351) и подобное: иммунитет только к экстремальному холоду.
  if (kind === "cold" && hasRuleFlag(actor, COLD_IMMUNE_CAPABILITY)) return "иммунитет к экстремальному холоду";
  if (hasRuleFlag(actor, TEMPERATURE_IMMUNE_CAPABILITY)) return "иммунитет к экстремальному холоду и жаре";
  // Подавленное тестом W+0 пламя (combat/burning-body.mjs) гасит мутацию через
  // isItemActive — иммунитет тогда сам пропадает из hasRuleFlag.
  if (hasRuleFlag(actor, BURNING_BODY_CAPABILITY)) return "Пылающее Тело — иммунитет к экстремальным температурам";
  // Замена Крови «Магма» (wdbc-1rno.15): «иммунен к эффектам экстремального холода или жары».
  if (bloodReplacementSub(actor) === 8) return "Замена Крови (Магма) — иммунитет к экстремальным температурам";
  // Stuff of Nightmares (core-12-m п.9): «иммунитет к… экстремальным температурам».
  if (hasStuffOfNightmares(actor, isItemActive)) return "Существо из Кошмаров — иммунитет к экстремальным температурам";
  return "";
}

/**
 * Модификатор теста и что положено за провал — чистая часть, без бросков.
 * @param {"hot"|"cold"} kind
 * @returns {{mod:number, parts:string[], interval:number|null}}
 */
export function temperatureTestSpec(actor, kind, effect, env = {}) {
  const locks = storedFatigueLocks(actor);
  const parts = [];
  let mod = 0;
  let interval;
  if (kind === "hot") {
    mod = Number(effect.test) || 0;
    parts.push(`${mod >= 0 ? "+" : ""}${mod} ${effect.label}`);
    if (locks.thirst) { mod -= 20; parts.push("−20 Усталость от жажды"); }
    interval = tempHazardIntervalSeconds(effect.freq);
  } else {
    const gm = Math.round(Number(env.coldMod) || 0);
    mod = gm;
    parts.push(`${gm >= 0 ? "+" : ""}${gm} модификатор ГМа`);
    if (locks.hunger) { mod -= 20; parts.push("−20 Усталость от голода"); }
    // Частота «по решению ГМа»: не задана — тест без ожидания.
    interval = env.coldFreq ? tempHazardIntervalSeconds(env.coldFreq) : 0;
  }
  return { mod, parts, interval };
}

/**
 * Клик по кнопке (виджет Окружения) — тест T на Жару или Холод сцены.
 * Молча ничего не делает (тостом), если температура в комфортной зоне,
 * частота не распознана, ещё не время, или иммунитет.
 */
export async function rollTempHazardTest(actor) {
  if (!actor) return;
  // Сцена токена актора, а не та, на которую смотрит бросающий (ревью core-11, В3).
  const env = readEnvForScene(actorTokenScene(actor) ?? currentScene());
  const effect = tempEffect(env.temp);
  const kind = effect.kind === "cold" ? "cold" : effect.active ? "hot" : null;
  const immune = temperatureImmunity(actor, kind);
  if (immune) return ui.notifications?.info(`${actor.name}: ${immune} — тест не нужен.`);
  if (!kind) return ui.notifications?.info("Температура в комфортной зоне — тест не нужен.");

  const spec = temperatureTestSpec(actor, kind, effect, env);
  if (spec.interval == null) {
    return ui.notifications?.warn(`Тест на Жару/Холод: неизвестная частота «${kind === "hot" ? effect.freq : env.coldFreq}» — сверьте reader.`);
  }
  if (spec.interval > 0 && !isWorldTimeCooldownReady(actor, TEST_AT_FLAG, spec.interval)) {
    return ui.notifications?.warn("Тест на Жару/Холод: ещё не время для следующей попытки.");
  }

  // Общий сбор модификаторов (как Лучевая болезнь/Страх): Усталость и Черты —
  // Сопротивление (Heat) +10, Закалённый Кокон +10 — раньше тест шёл
  // голым T+штраф и ничего из этого не видел (3-b530, 3-edc4 п.7).
  const ruleMods = collectTestMods(actor, { kind: "skill", char: "t", heatTest: kind === "hot", coldTest: kind === "cold" });
  const t = Number(actor.system?.characteristics?.t?.total) || 0;
  const threshold = t + spec.mod + ruleMods.total;
  // Закалённый Кокон: «вместо переброса этих тестов от Мукраноида — Преимущество»
  // (два кубика, берётся лучший). Без Кокона бросок один.
  const advantage = hasTalentCapability(actor, TEMPERED_COCOON_CAP);
  const rolls = [await new Roll("1d100").evaluate()];
  if (advantage) rolls.push(await new Roll("1d100").evaluate());
  let roll = rolls.reduce((a, b) => (b.total < a.total ? b : a));
  let { success, deg } = testOutcome(roll.total, threshold);
  // Переброс против опасностей среды (Культура Немезиса) — сам, на Провале.
  let rerollNote = "";
  if (!success) {
    const { rerollOnFail } = await import("./fail-reroll.mjs");
    const rr = await rerollOnFail(actor, { kind: "skill", char: "t", heatTest: kind === "hot", coldTest: kind === "cold" }, { threshold, rv: roll.total });
    if (rr) { rolls.push(rr.roll); roll = rr.roll; ({ success, deg } = rr); rerollNote = rr.note; }
  }
  const unconscious = !!actor.system?.conditions?.unconscious;

  await actor.update({ [`flags.${FLAG}.${TEST_AT_FLAG}`]: game.time.worldTime });
  const fails = [];
  if (!success) {
    const fat = await addLockedFatigue(actor, kind === "hot" ? "heat" : "cold", 1);
    fails.push(fat?.locked ? "😓 Усталость +1 (не снять, пока " + (kind === "hot" ? "не покинет жару" : "не отогреется") + ")" : "Усталость не легла");
    // Холод: «Провалы урона в Т», не снимается, пока не отогреется.
    if (kind === "cold") {
      const r = await applyCharDamage(actor, "t", deg, { portion: { hours: 1, lock: "cold", source: "холод" } });
      fails.push(`урон в T ${r.applied}${r.died ? " — умирает" : ""}`);
    }
    // Без сознания: жара — 1d5 урона в T, холод — ещё 1d5 за каждый Провал.
    if (unconscious) {
      const formula = kind === "hot" ? "1d5" : `${deg}d5`;
      const dr = await new Roll(formula).evaluate();
      rolls.push(dr);
      const r = await applyCharDamage(actor, "t", dr.total,
        kind === "cold" ? { portion: { hours: 1, lock: "cold", source: "холод" } } : {});
      fails.push(`без сознания: ${formula} = ${dr.total} урона в T${r.died ? " — умирает" : ""}`);
    }
  }

  await postTestCard(actor, {
    icon: rollIcon("burst", kind === "hot" ? (effect.tone || "#ff8a5a") : "#7fc8ff"),
    title: `${kind === "hot" ? "Жара" : "Холод"} — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "T", base: t, parts: [...spec.parts, ...ruleMods.parts].map(esc), threshold, rv: roll.total }),
    outcome: (advantage ? `<div class="roll-threshold">Закалённый Кокон: Преимущество — броски ${rolls.slice(0, 2).map(r => r.total).join(" и ")}, берётся лучший.</div>` : "")
      + rerollNote
      + (success
        ? `<span class="roll-success">Успех</span>`
        : `<span class="roll-failure">Провал (${deg}) — ${esc(fails.join("; "))}</span>`)
  }, { rolls });
}

/**
 * Сцена, где стоит токен актора: несвязанный — своя; иначе первая сцена мира
 * с его токеном (не только та, на которую смотрит ГМ — ревью core-11, В3).
 */
function actorTokenScene(actor) {
  const own = radiationSceneOf(actor);
  if (own) return own;
  const hasToken = scene => [...(scene?.tokens ?? [])].some(t => t.actorId === actor.id);
  // Сцена, где сейчас игроки, — раньше первой по списку мира (ревью core-11, 2 круг).
  const active = globalThis.game?.scenes?.active;
  if (active && hasToken(active)) return active;
  const all = globalThis.game?.scenes;
  const scenes = all?.contents ?? (typeof all?.[Symbol.iterator] === "function" ? [...all] : []);
  for (const scene of scenes) {
    if ([...(scene.tokens ?? [])].some(t => t.actorId === actor.id)) return scene;
  }
  return null;
}

/**
 * Часы: ушёл из жары / отогрелся — замок Усталости снят (книга: «пока
 * персонаж не покинет зону жары», «пока персонаж не отогреется»). Сцена —
 * та, где стоит токен актора. Токена нет ни на одной сцене — где он, система
 * не знает, замок остаётся (его снимет перенос токена или ГМ). Иммунитет
 * (Бриз и т.п.) тоже снимает замок.
 */
export async function tempLockClock(actor) {
  const locks = storedFatigueLocks(actor);
  if (!locks.heat && !locks.cold) return;
  const immune0 = !!temperatureImmunity(actor);
  const scene = actorTokenScene(actor);
  if (!scene && !immune0) return;
  const kind = scene ? tempEffect(readEnvForScene(scene).temp).kind : "ok";
  const immune = !!temperatureImmunity(actor);
  const released = [];
  if (locks.heat && (immune || kind !== "hot") && await releaseFatigueLock(actor, "heat")) released.push("покинул жару");
  if (locks.cold && (immune || !!temperatureImmunity(actor, "cold") || kind !== "cold") && await releaseFatigueLock(actor, "cold")) released.push("отогрелся");
  if (!released.length) return;
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("spark", "#4dffa6")}${esc(actor.name)} — ${released.join(", ")}</div>
      <div class="roll-threshold">Усталость от ${released.length > 1 ? "жары и холода" : locks.heat && released[0] === "покинул жару" ? "жары" : "холода"} теперь снимается отдыхом как обычная${locks.cold ? "; урон в T от холода снова восстанавливается" : ""}.</div>
    </div>`
  }, game.settings.get("core", "rollMode")));
}
