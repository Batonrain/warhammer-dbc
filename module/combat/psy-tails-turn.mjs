// module/combat/psy-tails-turn.mjs — такты Хода и движущиеся ауры «хвостов» психосил
// (combat/psy-tails.mjs): Мыслеплеть, Бездна, Глаз Шторма, Клеть, Пронзание, Корона.
// Всё делает активный ГМ — зовётся из такта Хода hooks.mjs и из updateToken.

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { tokenDocEdgeDistance } from "../rules/token-distance.mjs";
import { psyTailHit, psyTailOf, psyBoundOf, MINDSCOURGE_FLAG } from "../rules/psy-tails.mjs";
import { applyPsyHit, abyssEscapeButton, psyTailButton, sceneActors, combatNow, isMainGM, impaleRoll } from "./psy-tails.mjs";

import { psyFieldsTurnStart, psyFieldOnMove } from "./psy-fields.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const sustained = actor => [...(actor?.items ?? [])].filter(i => i.type === "psychicPower" && i.system?.isSustained);

// ── Ауры: Корона, Гниль Нургла ──────────────────────────────────────────────────────────────────

/** Дедуп «раз за Ход» — как у Linger; только на клиенте ГМа. */
const auraLog = new Map();

const coronasOn = scene => [...(scene?.tokens ?? [])].flatMap(token => sustained(token.actor)
  .filter(i => i.flags?.[NS]?.psyAura?.radius)
  .map(item => ({ token, item, aura: item.flags[NS].psyAura })));

async function coronaTouch(entry, tokenDoc, combat, at = d => d) {
  if (tokenDoc.id === entry.token.id || !tokenDoc.actor) return;
  const key = `${entry.item.uuid}:${tokenDoc.id}`, turn = `${combat.id}:${combat.round}-${combat.turn}`;
  if (auraLog.get(key) === turn) return;
  if (tokenDocEdgeDistance(at(entry.token), at(tokenDoc), tokenDoc.parent.grid) > entry.aura.radius) return;
  auraLog.set(key, turn);
  const { attackerUuid, psyImmune, psyTail, props } = entry.aura.hit;
  if (psyTailHit(psyTail || "corona", tokenDoc.actor, { attackerUuid, psyImmune }).skip) return;
  await applyPsyHit(tokenDoc.actor, entry.aura.hit);
  // Свойства с тестом цели (Toxic Гнили) — кнопкой на этого же персонажа.
  if (!props?.length) return;
  const { resolveWeaponPropsList, buildTargetEffectButtons } = await import("./weapon-properties.mjs");
  const buttons = buildTargetEffectButtons(resolveWeaponPropsList(props), { hit: true, forceActor: tokenDoc.actor, daemonBypass: true });
  if (buttons) await postTestCard(tokenDoc.actor, { title: `${esc(entry.item.name)} → ${esc(tokenDoc.actor.name)}`, sections: [buttons] }, { sound: false });
}

/** Токен сдвинулся: вошёл в чужую Корону или сам накрыл ею других. Конечные x/y — в changes: документ в хуке ещё едет. */
export async function psyAuraOnMove(tokenDoc, changes = {}) {
  const combat = combatNow();
  if (!combat || !isMainGM() || !tokenDoc?.parent) return;
  const at = d => (d.id === tokenDoc.id
    ? { x: changes.x ?? d.x, y: changes.y ?? d.y, width: d.width, height: d.height, elevation: changes.elevation ?? d.elevation } : d);
  for (const entry of coronasOn(tokenDoc.parent)) {
    if (entry.token.id === tokenDoc.id) for (const t of tokenDoc.parent.tokens) await coronaTouch(entry, t, combat, at);
    else await coronaTouch(entry, tokenDoc, combat, at);
  }
  await psyFieldOnMove(tokenDoc, changes);
}

// ── Такты ───────────────────────────────────────────────────────────────────

/** Мыслеплеть: 1d5 (один бросок) в I, W и F. */
async function mindscourgeTick(actor) {
  const ms = actor.getFlag?.(NS, MINDSCOURGE_FLAG);
  if (!ms) return;
  const { applyCharDamage } = await import("./char-damage.mjs");
  const r = await new Roll("1d5").evaluate();
  for (const k of ["int", "wp", "fel"]) await applyCharDamage(actor, k, r.total);
  const left = num(ms.rounds) - 1;
  if (left > 0) await actor.setFlag(NS, MINDSCOURGE_FLAG, { ...ms, rounds: left });
  else await actor.unsetFlag(NS, MINDSCOURGE_FLAG);
  await postTestCard(actor, { title: `Мыслеплеть — ${esc(actor.name)}`, outcome: `<span class="roll-failure">−${r.total} I, W и F${left > 0 ? `; осталось Ходов: ${left}` : ""}</span>` }, { rolls: [r] });
}

/** Начало Хода. */
export async function psyTailsTurnStart(combatant, combat) {
  const actor = combatant?.actor;
  if (!actor) return;
  await mindscourgeTick(actor);
  if (combatant.token) for (const entry of coronasOn(combatant.token.parent)) await coronaTouch(entry, combatant.token, combat);
  await psyFieldsTurnStart(combatant);
  for (const item of sustained(actor)) {
    const tail = psyTailOf(item), aura = item.flags?.[NS]?.psyAura;
    const attrs = { "caster-uuid": actor.uuid, "item-uuid": item.uuid };
    if (tail === "abyss") {
      for (const t of sceneActors()) {
        const e = psyBoundOf(t).find(x => x.kind === "abyss" && x.itemUuid === item.uuid);
        if (!e) continue;
        if (e.hit?.formula) await applyPsyHit(t, e.hit);
        await postTestCard(t, { title: `Бездна — ${esc(t.name)}`, lines: [line("Тьма бьёт снова (без Избегания).")], sections: [abyssEscapeButton(t, actor.uuid, item.uuid)] }, { sound: false });
      }
    }
    if (tail === "eyeOfTheStorm" && aura?.hit?.formula) {
      await postTestCard(actor, { title: `Глаз Шторма — ${esc(actor.name)}`,
        sections: [psyTailButton("eye", `Удар Глаза Шторма (до ${num(aura.pr)} целей, W+10)`, { ...attrs, pr: aura.pr, hit: JSON.stringify(aura.hit) })] }, { sound: false });
    }
    if (tail === "foulCage" && aura?.cage) {
      if (item.flags?.[NS]?.cageSpare) await item.unsetFlag(NS, "cageSpare");
      await postTestCard(actor, { title: `Проклятая Клеть — ${esc(actor.name)}`,
        sections: [psyTailButton("cageSpare", "Полудействие: до следующего Хода не трогать союзников", attrs)] }, { sound: false });
    }
  }
}

/** Конец Хода: урон связанным Клетью, тест пришпиленного. */
export async function psyTailsTurnEnd(actor) {
  if (!actor) return;
  await (await import("./actor-control-sync.mjs")).controlTurnEnd(actor);
  for (const item of sustained(actor).filter(i => i.flags?.[NS]?.psyAura?.cage)) {
    const { hit } = item.flags[NS].psyAura;
    if (!hit?.formula) continue;
    for (const t of sceneActors()) {
      if (psyBoundOf(t).some(e => e.kind === "foulCage" && e.itemUuid === item.uuid)) await applyPsyHit(t, hit, { psyTail: "" });
    }
  }
  for (const pin of [...(actor.items ?? [])].filter(i => i.flags?.[NS]?.psyImpaled)) {
    const { pr, name } = pin.flags[NS].psyImpaled;
    const r = await impaleRoll(actor, pr);
    if (r.ok) await pin.delete();
    await postTestCard(actor, { title: `${esc(name)}: освободиться (${r.label}) — ${esc(actor.name)}`, threshold: `порог <b>${r.thr}</b>, бросок <b>${r.roll.total}</b>`,
      outcome: r.ok ? `<span class="roll-success">Освободился от шипа.</span>` : `<span class="roll-failure">Пришпилен: Движений нет.</span>` }, { rolls: [r.roll] });
  }
}
