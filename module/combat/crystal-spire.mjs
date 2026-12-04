// module/combat/crystal-spire.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Хрустальный Шпиль (core стр. 261) — Foundry-обвязка. Правила —
//  rules/crystal-spire.mjs; бонус к психотесту и тесту ритуала — аура
//  инструментов (rules/tool-auras.mjs). Здесь: какие шпили рядом (для броска
//  Феномена — sheets/tabs/psychic.mjs, apps/ritual-cast.mjs) и взрыв шпиля
//  вместо Прорыва/Отвращения Варпа: карточка с уроном, шаблоном Blast и
//  кнопкой Concussive; шпиль помечается разбитым (чужой — через ГМа).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { tokenDocDistance } from "../rules/token-distance.mjs";
import { activeSpiresOf, spireBonus, spireExplosion, SPIRE_RADIUS, SPIRE_ON_FLAG, SPIRE_BROKEN_FLAG } from "../rules/crystal-spire.mjs";

const NS = "warhammer-dbc";

/** Активные шпили в 20 м от актора (свои — на 0 м): [{ actor, item }]. */
export function spiresNear(actor) {
  const out = activeSpiresOf(actor).map(item => ({ actor, item }));
  const scene = globalThis.canvas?.scene;
  const mine = actor?.getActiveTokens?.(false, true)?.[0];
  if (!scene || !mine) return out;
  for (const t of scene.tokens ?? []) {
    if (!t.actor || t.actor === actor || t === mine) continue;
    const items = activeSpiresOf(t.actor);
    if (!items.length || tokenDocDistance(mine, t, scene.grid) > SPIRE_RADIUS) continue;
    for (const item of items) out.push({ actor: t.actor, item });
  }
  return out;
}

/** Бонус шпилей к броску Феномена (0 — шпилей нет). */
export function spirePhenBonus(spires) {
  return spireBonus(spires?.length ?? 0);
}

/** ГМ / владелец: пометить шпиль разбитым (op «spireBreak» gm-relay). */
export async function breakSpire(holder, itemId) {
  const item = holder?.items?.get?.(itemId);
  if (!item?.flags?.[NS]?.crystalSpire) return null;
  return item.update({ [`flags.${NS}.${SPIRE_ON_FLAG}`]: false, [`flags.${NS}.${SPIRE_BROKEN_FLAG}`]: true });
}

/**
 * Взрыв всех участвовавших шпилей вместо Прорыва/Отвращения: по карточке на
 * шпиль. Возвращает строку для карточки силы/ритуала.
 * @param {{actor:Actor,item:Item}[]} spires
 * @param {Actor} initiator  чья сила/ритуал (для записи через ГМа)
 * @param {string} what      «Прорыв» / «Отвращение Варпа»
 */
export async function explodeSpires(spires, initiator, what = "Прорыв") {
  const [{ writeToTarget }, { postTestCard }, { resolveWeaponPropsList, buildTargetEffectButtons }] = await Promise.all([
    import("./gm-relay.mjs"), import("../helpers/test-card.mjs"), import("./weapon-properties.mjs")]);
  const n = spires.length;
  for (const { actor, item } of spires) {
    const ex = spireExplosion(n);
    const roll = await new Roll(ex.damage).evaluate();
    await writeToTarget(actor, { kind: "spireBreak", itemId: item.id }, initiator);
    const name = esc(item.name);
    const concussive = buildTargetEffectButtons(resolveWeaponPropsList([{ key: "concussive", rating: ex.concussive }]), { hit: true });
    await postTestCard(actor, {
      icon: rollIcon("burst", "#c08aff"),
      title: `${name} взрывается — ${esc(actor.name)}`,
      lines: [`<div class="roll-threshold" style="color:#ffb86b;">💥 Вместо эффекта «${esc(what)}» шпиль разлетается: ${roll.total} E, Pen ${ex.pen}, Concussive (${ex.concussive}), Blast (${ex.blast})${n > 1 ? ` — шпилей в усилении: ${n}` : ""}. Шпиль уничтожен.</div>`],
      sections: [`<div class="roll-apply-dmg-section">
        <button class="wh-place-template-btn" type="button" data-shape="circle" data-meters="${ex.blast}"
          data-weapon-name="${name}" data-attacker-uuid="${actor.uuid}" data-item-uuid="">🎯 Разместить шаблон (${ex.blast} м) у шпиля и отметить цели</button>
        <button class="wh-apply-dmg-btn" type="button"
          data-damage="${roll.total}" data-penetration="${ex.pen}" data-damage-type="${ex.damageType}" data-damage-subtype=""
          data-hit-location="Торс" data-weapon-name="${name}" data-weapon-uuid="" data-attacker="${esc(actor.name)}" data-attacker-uuid="${actor.uuid}"
          data-felling="0" data-primitive="0" data-ignore-shield="0" data-warp-soak="0" data-lance="0" data-sanctified="0"
          data-blast="${ex.blast}" data-flame="0" data-power-field="0" data-spray="0" data-devastating="0" data-weapon-range="0"
          data-melee="0" data-burst="0" data-corrosive="0" data-entropy="0" data-touch-of-pain="0" data-crippling="0" data-piercing="0"
          data-haywire="" data-haywire-dmg2="" data-through-shot="0" data-has-extreme="0">
          Применить урон: <b>${roll.total}</b> → Торс <span class="roll-hit-extra">(отметьте всех в радиусе ${ex.blast} м — «Всем»)</span>
        </button>${concussive}</div>`]
    }, { rolls: [roll] });
  }
  return `<div class="roll-threshold" style="color:#c08aff;">🔮 Хрустальный Шпиль${n > 1 ? ` ×${n}` : ""}: «${esc(what)}» не наступает — шпиль взрывается (отдельная карточка).</div>`;
}
