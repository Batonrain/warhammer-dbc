// module/combat/daemon-weapon-props.mjs
// Демонические Свойства «нанося непоглощённый урон» (стр. 429–433, 8-core п.3):
// урон в Характеристику — общей кнопкой-исполнителем (char-damage-button.mjs, своя
// карточка), Жажда — +1 Усталость. Правила — rules/daemon-weapon-props.mjs.

import { daemonOnDamageEffects } from "../rules/daemon-weapon-props.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

/**
 * @param {string} weaponUuid  оружие, нанёсшее урон
 * @param {Actor} actor        цель
 * @param {number} netDamage   непоглощённый урон
 */
export async function daemonWeaponOnDamage(weaponUuid, actor, netDamage) {
  if (!weaponUuid || !(netDamage > 0) || !actor) return;
  const weapon = globalThis.fromUuidSync?.(weaponUuid) ?? null;
  const effects = daemonOnDamageEffects(weapon);
  if (!effects.length) return;
  const label = n => n.charAt(0).toUpperCase() + n.slice(1);
  for (const e of effects) {
    if (e.char) {
      const { applyCharDamageButton } = await import("./char-damage-button.mjs");
      await applyCharDamageButton(actor, { keys: [e.char], formula: e.formula, source: `${label(e.name)} (${weapon.name})` });
    } else if (e.fatigue) {
      const { addFatigue } = await import("../sheets/tabs/conditions.mjs");
      await addFatigue(actor, e.fatigue, { external: true });
    } else if (e.special === "mutagen") {
      await mutagenTest(actor, weapon);
    } else if (e.special === "bile") {
      await bileTempering(actor, weapon);
    }
  }
}

/**
 * Питаемый Бойней (стр. 431): смерть констатирована, убийца — это оружие —
 * владелец восстанавливает 1d10 Ран или 1d5 Усталости. Выбор — окном, если
 * есть и раны, и Усталость; иначе то, что есть. Вызов — sheets/tabs/body.mjs.
 */
export async function registerSlaughterFedKill(victim, weapon) {
  const { slaughterFedApplies } = await import("../rules/daemon-weapon-props.mjs");
  const owner = weapon?.actor;
  if (!owner || !slaughterFedApplies(weapon, victim)) return;
  const w = owner.system?.wounds ?? {};
  const wounded = (Number(w.critical) || 0) > 0 || (Number(w.value) || 0) < (Number(w.effectiveMax ?? w.max) || 0);
  const tired = (Number(owner.system?.fatigue?.value) || 0) > 0;
  if (!wounded && !tired) return;
  const { esc } = await import("../helpers/utils.mjs");
  let pick = wounded ? "wounds" : "fatigue";
  if (wounded && tired) {
    pick = await foundry.applications.api.DialogV2.wait({
      window: { title: `Питаемый Бойней — ${owner.name}` },
      content: `<p>${esc(owner.name)} убил «${esc(victim.name)}» оружием «${esc(weapon.name)}». Что восстановить?</p>`,
      buttons: [{ action: "wounds", label: "1d10 Ран", default: true }, { action: "fatigue", label: "1d5 Усталости" }],
      rejectClose: false
    }) ?? "wounds";
  }
  const roll = await new Roll(pick === "wounds" ? "1d10" : "1d5").evaluate();
  let line;
  if (pick === "wounds") {
    const { healActor } = await import("./heal-target.mjs");
    const r = await healActor(owner, roll.total, { supernatural: true });
    line = `восстановлено Ран: <b>${r.applied}</b>${r.pariahNote ? ` (${r.pariahNote})` : ""}`;
  } else {
    const { fatigueChangeFields, announceFatigueChange } = await import("../sheets/tabs/conditions.mjs");
    const res = fatigueChangeFields(owner, Math.max(0, (Number(owner.system?.fatigue?.value) || 0) - roll.total));
    await owner.update(res.fields);
    await announceFatigueChange(owner, res);
    line = `снято Усталости: <b>${roll.total}</b>`;
  }
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor: owner }), rolls: [roll],
    content: `<div class="wh-roll-result"><div class="roll-header">🩸 Питаемый Бойней — ${esc(owner.name)}</div>
      <div class="roll-threshold">«${esc(weapon.name)}» убило «${esc(victim.name)}»: ${line}.</div></div>` }));
}

/** Мутаген: тест T−10, провал — карточка с кнопкой «Бросить мутацию» (окно мутаций порогов Порчи). */
async function mutagenTest(actor, weapon) {
  const { rollConditionCharTest } = await import("./condition-ticks.mjs");
  const { postTestCard } = await import("../helpers/test-card.mjs");
  const { esc } = await import("../helpers/utils.mjs");
  const t = await rollConditionCharTest(actor, "t", -10);
  const lines = [`<div class="roll-threshold">Мутаген («${esc(weapon.name)}»): тест T−10 (<b>${t.eff}</b>): <b>${t.rv}</b> — ${t.success ? "устоял" : "<b>мутация</b>"}.</div>`];
  if (!t.success) lines.push(`<div class="roll-threshold">Мелкие существа (Миньоны, Орды) от мутации сразу умирают — решает МИ.</div>`,
    `<button type="button" class="wh-cor-mutation-btn" data-actor-uuid="${esc(actor.uuid)}" data-failed="0">Бросить мутацию</button>`);
  await postTestCard(actor, { title: `Мутаген — ${esc(actor.name)}`, lines }, { rolls: [t.roll] });
}

/**
 * Желчная Закалка: «цель теряет полудействие/Задержанное или выходит из Караула
 * (выбор атакующего). Яд.» Иммунный к ядам не задет. Караул — снимается; иначе
 * в бою −1 ОД. Задержанное действие в системе не хранится — ГМ.
 */
async function bileTempering(actor, weapon) {
  const { hasRuleFlag, ruleFlagSources } = await import("../rules/flags.mjs");
  const { poisonImmunityOnlyDaemonic } = await import("../rules/daemonic-bypass.mjs");
  const { postTestCard } = await import("../helpers/test-card.mjs");
  const { esc } = await import("../helpers/utils.mjs");
  let line;
  // Демоническое оружие обходит иммунитеты Черты Daemonic (как Toxic, hooks.mjs) — прочие действуют (ревью 01.12 п.5).
  if (hasRuleFlag(actor, "poison.immune") && !poisonImmunityOnlyDaemonic(actor, ruleFlagSources(actor, "poison.immune"))) line = "иммунитет к ядам — не действует";
  else {
    const { isOverwatchActive, clearOverwatch } = await import("./overwatch.mjs");
    const { isEncounterActive } = await import("./action-economy.mjs");
    const ap = Number(actor.system?.actionPoints?.value) || 0;
    if (isOverwatchActive(actor)) { await clearOverwatch(actor); line = "<b>выходит из Караула</b>"; }
    else if (isEncounterActive() && ap > 0) { await actor.update({ "system.actionPoints.value": ap - 1 }); line = `<b>теряет полудействие</b> (ОД ${ap} → ${ap - 1})`; }
    else line = "полудействий нет — МИ: Задержанное действие, если есть, теряется";
  }
  await postTestCard(actor, { title: `Желчная Закалка — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">«${esc(weapon.name)}»: ${line}.</div>`] }, { sound: false });
}
