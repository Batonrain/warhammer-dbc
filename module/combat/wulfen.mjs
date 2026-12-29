// module/combat/wulfen.mjs
// Проклятье Вульфена (VI): превращение, откат и заражение раз в сутки (М3В, Сергей 26.12).
// Условия — rules/wulfen.mjs; макет карточки — session-state/ui/voprosy-2612/maket-m.png.

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { SECONDS_PER_DAY } from "../constants/imperial-calendar.mjs";
import { WULFEN_GRANTS, WULFEN_FLAG, WULFEN_TRAIT_ID, WULFEN_BENEFIT, isWulfen, wulfenContagionTargets, wulfenGrantData } from "../rules/wulfen.mjs";

const NS = "warhammer-dbc";
const icon = () => `${rollIcon("skull", "#c070ff")} `;

/** Превратить в Вульфена: Черты из пака + Черта-метка; id выданного — в метке для отката. */
export async function becomeWulfen(actor) {
  if (!actor || isWulfen(actor)) return false;
  const pack = game.packs?.get("warhammer-dbc.traits");
  const out = [];
  for (const g of WULFEN_GRANTS) {
    const doc = pack ? await pack.getDocument(g.id).catch(() => null) : null;
    if (!doc) continue;
    out.push(wulfenGrantData(doc.toObject(), g));
  }
  const mark = pack ? await pack.getDocument(WULFEN_TRAIT_ID).catch(() => null) : null;
  const markData = mark ? mark.toObject() : { name: "Wulfen / Вульфен", type: "trait", system: { benefit: WULFEN_BENEFIT, description: `<p>${WULFEN_BENEFIT}</p>` } };
  delete markData._id;
  markData.system = { ...(markData.system ?? {}), source: "Проклятье Вульфена" };
  out.push(markData);
  const made = await actor.createEmbeddedDocuments("Item", out);
  await actor.setFlag(NS, WULFEN_FLAG, { granted: made.map(i => i.id), day: Math.floor(game.time.worldTime / SECONDS_PER_DAY) });
  await postTestCard(actor, { icon: "🐺 ", title: `Вульфен — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">${WULFEN_GRANTS.map(g => esc(g.label)).join(", ")}.</div>`,
      `<div class="roll-threshold">${esc(WULFEN_BENEFIT)}</div>`,
      `<button type="button" class="wh-wulfen-undo-btn" data-actor-uuid="${esc(actor.uuid)}" title="С позволения МИ при Покровительстве Бога или Одержимости">Откатить превращение (МИ)</button>`] });
  return true;
}

/** Откат (МИ): снять выданное превращением. */
export async function undoWulfen(actor) {
  const ids = (actor?.getFlag(NS, WULFEN_FLAG)?.granted ?? []).filter(id => actor.items.get(id));
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
  await actor.unsetFlag(NS, WULFEN_FLAG);
  await postTestCard(actor, { icon: icon(), title: `Вульфен — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Превращение откачено: Черты Вульфена сняты.</div>`] });
  return true;
}

/** Такт (ГМ): Вульфен раз в сутки — карточка ГМу со списком Волков на сцене, кого заразить. */
export async function processWulfenContagion(actor, now) {
  if (!isWulfen(actor)) return;
  const st = actor.getFlag(NS, WULFEN_FLAG) ?? {};
  const day = Math.floor((Number(now) || 0) / SECONDS_PER_DAY);
  if (st.day != null && day <= st.day) return;
  await actor.setFlag(NS, WULFEN_FLAG, { ...st, day });
  if (st.day == null) return;   // первый такт — только база
  const others = (canvas?.scene?.tokens ?? []).map(t => t.actor).filter(Boolean);
  const targets = wulfenContagionTargets(actor, others);
  if (!targets.length) return;
  const rows = targets.map(t => `<label class="roll-threshold"><input type="checkbox" class="wh-wulfen-mark" value="${esc(t.uuid)}"> ${esc(t.name)}</label>`).join("");
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), whisper: game.users.filter(u => u.isGM).map(u => u.id),
    content: `<div class="wh-roll-result"><div class="roll-header">🐺 Заразное проклятье — ${esc(actor.name)}</div>
      <div class="roll-threshold">Кто из Космических Волков общался или сражался рядом с Вульфеном за эти сутки? Отмеченные получат 1 Порчи.</div>
      ${rows}<button type="button" class="wh-wulfen-infect-btn" data-actor-uuid="${esc(actor.uuid)}">+1 Порчи отмеченным</button></div>` });
}

/** Кнопка заражения (ГМ): +1 Порчи каждому отмеченному. */
export async function applyWulfenContagion(message, root) {
  if (!game.user.isGM) return false;
  const uuids = [...root.querySelectorAll(".wh-wulfen-mark:checked")].map(i => i.value);
  const names = [];
  for (const u of uuids) {
    const a = await fromUuid(u).catch(() => null);
    if (!a) continue;
    await a.update({ "system.corruption.value": (Number(a.system?.corruption?.value) || 0) + 1 });
    names.push(a.name);
  }
  await message.update({ content: `<div class="wh-roll-result"><div class="roll-header">🐺 Заразное проклятье</div>
    <div class="roll-threshold"><b>${names.length ? `+1 Порчи: ${esc(names.join(", "))}` : "Никто не заразился."}</b></div></div>` });
  return true;
}
