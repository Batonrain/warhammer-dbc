// module/combat/psy-body.mjs — вливания в тело и доспех (rules/psy-body.mjs): Foundry-обвязка.

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { SECONDS_PER_ROUND } from "../rules/condition-duration.mjs";
import { summonsOf, summonFlagData } from "../rules/summoned-weapon.mjs";
import { oddSuccesses } from "../rules/psy-tails.mjs";
import { psyBodyOf, psyBodyItems, muscleNumbers, sustainedBody, MUSCLE_COMPACT_FLAG, BACKLASH_FLAG, GODKIN_AT_FLAG, MENTAL_AP_FLAG } from "../rules/psy-body.mjs";
import { addFatigue, conditionApplyFields } from "../sheets/tabs/conditions.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { VAMPIRE_SUSTAIN_FLAG } from "./vampire-sustain.mjs";
import { psyTailButton, pickTarget, canWrite } from "./psy-tails.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const ask = (title, content, buttons) => foundry.applications.api.DialogV2.wait({
  window: { title }, classes: ["warhammer-dbc", "wh-holo"], content, rejectClose: false, buttons }).catch(() => null);

/** Попытка манифестации состоялась (успех или нет). */
export async function psyBodyAttempt(item) {
  if (psyBodyOf(item) === "godkin") await item.setFlag(NS, GODKIN_AT_FLAG, num(game.time?.worldTime));
}

/** Удавшаяся манифестация. @returns {Promise<boolean>} наша ли сила */
export async function psyBodyOnSuccess(actor, power, { epr = 0 } = {}) {
  const key = psyBodyOf(power);
  if (!key) return false;
  const pr = Math.max(0, num(epr)), half = Math.ceil(pr / 2);
  let compact = false;
  if (key === "muscleMass") {
    compact = (await ask(power.name, `<p>Мышцы наружу (полная сила и ${pr} аблативных Ран; броня без «Второй Кожи» мешает) или удержать под бронёй?</p>`, [
      { action: "full", label: `Полная: S +${pr}, T и A +${half}`, default: true },
      { action: "compact", label: "Под броню: S и T до +4, A до +2, без аблатива" }])) === "compact";
  }
  const before = num(actor.system?.wounds?.ablative);
  const patch = { "system.isSustained": true };
  if (key === "muscleMass") patch[`flags.${NS}.${MUSCLE_COMPACT_FLAG}`] = compact;
  if (key === "godkin") patch[`flags.${NS}.${VAMPIRE_SUSTAIN_FLAG}`] = { until: num(game.time?.worldTime) + Math.max(1, pr) * SECONDS_PER_ROUND, label: `Предел ${pr} Раундов вышел.` };
  await power.update(patch);
  const old = summonsOf(actor, power.id);
  if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(i => i.id));
  const data = psyBodyItems(key, power, { pr, compact });
  if (data.length) await actor.createEmbeddedDocuments("Item", data);
  const lines = [], sections = [];
  const ablative = key === "godkin" ? 3 * pr : key === "muscleMass" ? muscleNumbers(pr, compact).ablative : 0;
  if (ablative) {
    await actor.update({ "system.wounds.ablative": before + ablative });
    lines.push(line(`Аблативные Раны: +${ablative}${key === "muscleMass" ? " (голову не защищают)" : ""}.`));
  }
  const rated = data.filter(d => d.system.rating);
  if (rated.length) lines.push(line(`${rated.map(d => esc((d.name.split(" / ")[1] ?? d.name).replace("(X)", `(${d.system.rating})`))).join(", ")}.`));
  if (key === "godkin") lines.push(line(`Держится не дольше ${pr} Раундов; потом — Усталость T.b+W.b и потеря сознания.`));
  if (key === "forceArmor") lines.push(...await forceSuit(actor, power));
  if (key === "preparedMind") lines.push(line("В начале каждого своего Хода — +1 ОД на Ментальное действие, кроме атак."));
  if (key === "gardener") {
    lines.push(line(`Растение растёт до ${pr / 2} м за Ход. Развеяно — искажённое гибнет через ${pr} ч., жёсткие постройки остаются.`));
    sections.push(psyTailButton("gardenSnare", "Запутать: Snare (0)", { "caster-uuid": actor.uuid, "item-uuid": power.uuid, pr }, "Выберите токен. Избегание — как от стрелковой атаки."));
  }
  if (lines.length) await postTestCard(actor, { title: `${esc(power.name)} — ${esc(actor.name)}`, lines, sections }, { sound: false });
  return true;
}

/** Психосиловая Броня без брони при бPR 6+: призрачная копия своего (не Ремесленного) доспеха. */
async function forceSuit(actor, power) {
  const armour = [...actor.items].filter(i => i.type === "armor");
  if (num(actor.system?.psyker?.rating) < 6 || armour.some(i => i.system?.equipped && num(i.system.body) > 0)) return [];
  const own = armour.filter(i => num(i.system?.body) > 0 && !/ремеслен/i.test(i.name));
  if (!own.length) return [line("Брони на псайкере нет, знакомого доспеха среди вещей тоже: усиливать нечего.")];
  const pick = await ask(power.name, "<p>Какую знакомую броню соткать?</p>",
    [...own.slice(0, 6).map(i => ({ action: i.id, label: i.name })), { action: "no", label: "Никакую" }]);
  const base = own.find(i => i.id === pick);
  if (!base) return [];
  const { _id, folder, sort, ...copy } = base.toObject();
  await actor.createEmbeddedDocuments("Item", [{ ...copy, name: `Психосиловая: ${base.name}`, system: { ...copy.system, equipped: true, stored: false, weight: 0 },
    flags: { [NS]: { ...(copy.flags?.[NS] ?? {}), ...summonFlagData({ sourceId: power.id, kind: "forceArmor", psychic: true }) } } }]);
  return [line(`Соткан доспех: <b>${esc(base.name)}</b> (исчезнет вместе с поддержанием).`)];
}

/** Садовник: заросли дотянулись — карточка попадания Snare (0). */
export async function resolveBodyButton(ds, { caster, item }) {
  if (ds.kind !== "gardenSnare") return (await import("./psy-creatures.mjs")).resolveCreatureButton(ds);
  if (!caster || !item || !canWrite(caster)) return true;
  if (!item.system?.isSustained) { ui.notifications.warn(`⚠️ «${item.name}» больше не поддерживается.`); return true; }
  const target = await pickTarget(ds);
  if (!target) return true;
  const { resolveWeaponPropsList, buildTargetEffectButtons } = await import("./weapon-properties.mjs");
  await postTestCard(target, { title: `${esc(item.name)} → ${esc(target.name)}`, lines: [line("Заросли запутывают: Snare (0). Избегание — как от стрелковой атаки.")],
    sections: [buildTargetEffectButtons(resolveWeaponPropsList([{ key: "snare", rating: 0 }]), { hit: true, forceActor: target })] }, { sound: false });
  return true;
}

/** Сила развеяна (активный ГМ): расплата. */
export async function psyBodyEnded(item) {
  const key = psyBodyOf(item), actor = item?.actor;
  if (!actor) return;
  if (key === "godkin") {
    const ch = actor.system?.characteristics ?? {}, amount = num(ch.t?.bonus) + num(ch.wp?.bonus);
    await addFatigue(actor, amount);
    const faint = conditionApplyFields("unconscious", null, actor);
    if (Object.keys(faint).length) await actor.update(faint);
    await postTestCard(actor, { title: `${esc(item.name)} — развеяна`, lines: [line(`Усталость +${amount}, без сознания.`)] }, { sound: false });
  }
  if (key === "preparedMind") {
    const { grantRoundTrait } = await import("./psy-tails-cast.mjs");
    await grantRoundTrait(actor, { name: "Откат Приготовленного Разума", rounds: 3, flags: { [BACKLASH_FLAG]: true },
      benefit: "−20 на все тесты W и I; в начале Хода тест W−10 или I+0, иначе −1 ОД за каждый нечётный Провал." });
  }
}

/** Начало своего Хода (активный ГМ), после сброса ОД. */
export async function psyBodyTurnStart(actor) {
  const ap = num(actor.system?.actionPoints?.value);
  if (sustainedBody(actor, "preparedMind") && ap > 0) {
    await actor.update({ "system.actionPoints.value": ap + 1, [`flags.${NS}.${MENTAL_AP_FLAG}`]: 1 });
    await postTestCard(actor, { title: `Приготовленный Разум — ${esc(actor.name)}`, lines: [line("+1 ОД: только Ментальное действие, не атака.")] }, { sound: false });
  } else if (actor.flags?.[NS]?.[MENTAL_AP_FLAG]) await actor.update({ [`flags.${NS}.-=${MENTAL_AP_FLAG}`]: null });
  if (![...actor.items].some(i => i.flags?.[NS]?.[BACKLASH_FLAG])) return;
  const total = k => num(actor.system?.characteristics?.[k]?.total);
  const useWp = total("wp") - 10 > total("int");
  const t = await rollConditionCharTest(actor, useWp ? "wp" : "int", useWp ? -10 : 0);
  const lost = t.success ? 0 : oddSuccesses(testOutcome(t.rv, t.eff).deg);
  if (lost) await actor.update({ "system.actionPoints.value": Math.max(0, num(actor.system?.actionPoints?.value) - lost) });
  await postTestCard(actor, { title: `Откат Приготовленного Разума (${useWp ? "W−10" : "I+0"}) — ${esc(actor.name)}`,
    threshold: `порог <b>${t.eff}</b>, бросок <b>${t.rv}</b>`,
    outcome: t.success ? `<span class="roll-success">Разум ясен.</span>` : `<span class="roll-failure">−${lost} ОД</span>` }, { rolls: [t.roll] });
}
