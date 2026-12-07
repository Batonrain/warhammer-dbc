// module/combat/psy-summons.mjs — психосилы-призывы (rules/psy-summons.mjs): Foundry-обвязка.

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { oddSuccesses } from "../rules/psy-tails.mjs";
import { DELAYED_SUMMONS_FLAG, delayedSummonsOf } from "../rules/delayed-summon.mjs";
import { psySummonOf, LESSER_DAEMONS, soulEntries, ritualEntries, soulLoad, soulRoom, soulCapacity,
  MARK_FLAG, MARKABLE, isMarkedBy, markLimit, markedItems, calledPatch, displacedArmour } from "../rules/psy-summons.mjs";
import { palmsFree } from "../rules/hands.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const dialog = (title, content, buttons) => foundry.applications.api.DialogV2.wait({
  window: { title }, classes: ["warhammer-dbc", "wh-holo"], content, rejectClose: false, buttons }).catch(() => null);
const checked = button => [...button.form.querySelectorAll("input[name=pick]:checked")].map(i => i.value);
const rows = (list, type) => list.map(o => `<label style="display:block;"><input type="${type}" name="pick" value="${esc(o.value)}" ${o.on ? "checked" : ""}/> ${esc(o.label)}</label>`).join("");

/** Удавшаяся манифестация. @returns {Promise<boolean>} наша ли сила */
export async function psySummonOnSuccess(actor, power, { deg = 1, variantIdx = -1 } = {}) {
  const key = psySummonOf(power);
  if (key === "darkSummoning") await darkSummoning(actor, power, { deg, lesser: variantIdx === 0 });
  else if (key) await arsenal(actor, power, key);
  return !!key;
}

const card = (actor, power, lines) => postTestCard(actor, { title: `${esc(power.name)} — ${esc(actor.name)}`, lines: lines.map(line) }, { sound: false });

// ── Тёмный Призыв ───────────────────────────────────────────────────────────

async function darkSummoning(actor, power, { deg, lesser }) {
  if (lesser) {
    const count = oddSuccesses(deg);
    const name = await dialog(power.name, `<p>Низших демонов: <b>${count}</b> (по одному за нечётный Успех).</p><select name="demon">${
      LESSER_DAEMONS.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join("")}</select>`,
    [{ action: "ok", label: "Призвать", default: true, callback: (_e, b) => b.form.elements.demon.value }, { action: "no", label: "Отмена", callback: () => null }]);
    if (!name || name === "no") return;
    const { defaultSpawnDemonFn } = await import("../apps/demon-summon.mjs");
    const res = await defaultSpawnDemonFn(name, actor.uuid, { startDestabilize: true, budget: "vilest", successes: count });
    if (res?.ok !== false) await card(actor, power, [`Призваны без ритуала: <b>${esc(name)}</b> ×${count}${res?.relayed ? " (токены ставит клиент Мастера)" : ""}.`]);
    return;
  }
  const soul = soulEntries(actor), rituals = ritualEntries(actor);
  const room = soulRoom(actor), cap = soulCapacity(actor);
  if (!soul.length && !rituals.length) {
    ui.notifications?.warn("Тёмный Призыв: завершённых ритуалов нет — проведите призыв, выберите «Отложить» и манифестируйте силу.");
    return;
  }
  const answer = await dialog(power.name, `<p>Мест в душе: <b>${cap - room}</b> из ${cap} (W.b+Cor.b).</p>${
    rituals.length ? `<p>Завершённый ритуал — в душу:</p>${rows(rituals.map((e, i) => ({ value: e.id, label: `${e.demonName} (мест: ${soulLoad(e)})`, on: i === 0 })), "radio")}` : ""}${
    soul.length ? `<p>В душе: ${soul.map(e => esc(e.demonName)).join(", ")}.</p>` : ""}`,
  [...(rituals.length ? [{ action: "store", label: "Сохранить ритуал", default: true, callback: (_e, b) => ({ store: checked(b)[0] }) }] : []),
    ...(soul.length ? [{ action: "free", label: "Призвать всех", default: !rituals.length, callback: () => ({ free: true }) }] : []),
    { action: "no", label: "Отмена", callback: () => null }]);
  if (answer?.store) {
    const entry = rituals.find(e => e.id === answer.store);
    if (!entry) return;
    if (soulLoad(entry) > room) { ui.notifications?.warn(`⚠️ «${entry.demonName}» займёт ${soulLoad(entry)} мест, свободно ${room}.`); return; }
    await actor.setFlag(NS, DELAYED_SUMMONS_FLAG, delayedSummonsOf(actor).map(e => (e.id === entry.id ? { ...e, kind: "soul", until: null } : e)));
    if (!power.system?.isSustained) await power.update({ "system.isSustained": true });
    await card(actor, power, [`«<b>${esc(entry.demonName)}</b>» сохранён в душе: мест занято ${cap - room + soulLoad(entry)} из ${cap}. Развейте поддержание и манифестируйте силу снова, чтобы призвать всех.`]);
  } else if (answer?.free) {
    if (power.system?.isSustained) { ui.notifications?.warn("Сперва развейте поддержание Тёмного Призыва — потом манифестируйте его снова."); return; }
    const { releaseDelayedSummon } = await import("../apps/delayed-summon.mjs");
    const out = [];
    for (const e of soul) if (await releaseDelayedSummon(actor.uuid, e.id)) out.push(e.demonName);
    if (out.length) await card(actor, power, [`Призваны в Истинной Форме: <b>${out.map(esc).join(", ")}</b>.`]);
  }
}

// ── Арсенал и Зов ───────────────────────────────────────────────────────────

const allActors = () => {
  const list = [...(game.actors ?? [])];
  for (const t of globalThis.canvas?.scene?.tokens ?? []) if (t.actor && !t.actorLink) list.push(t.actor);
  return list;
};

async function arsenal(actor, power, key) {
  const marked = markedItems(actor, key, allActors());
  const what = key === "call" ? "предмет на ладонь" : `до ${markLimit(key, actor)} (Inf.b)`;
  const busy = key === "call" && marked.length > 0 && palmsFree(actor) < 1; // Зов (стр. 295): «манифестация с пустой рукой»
  const answer = await dialog(power.name, `<p>Помечено: ${marked.length ? marked.map(m => `${esc(m.item.name)}${m.owner.uuid === actor.uuid ? "" : ` (у ${esc(m.owner.name)})`}`).join(", ") : "ничего"}.</p>${
    busy ? "<p>✋ Свободной руки нет — Зов призывает только в пустую руку. Уберите оружие и манифестируйте снова.</p>" : ""}`,
    [{ action: "mark", label: `Пометить (${what})`, default: !marked.length || busy },
      ...(marked.length && !busy ? [{ action: "call", label: key === "call" ? "Призвать в руку" : "Призвать отмеченное", default: true }] : []), { action: "no", label: "Отмена" }]);
  if (answer === "mark") await markItems(actor, power, key, marked);
  if (answer === "call") await callItems(actor, power, key, marked);
}

async function markItems(actor, power, key, marked) {
  const limit = markLimit(key, actor);
  const own = [...actor.items].filter(MARKABLE);
  if (!own.length || !limit) { ui.notifications?.warn(own.length ? "⚠️ Inf.b 0 — помечать нечем." : "⚠️ Помечать нечего."); return; }
  const picked = await dialog(power.name, `<p>${key === "call" ? "Что помещается в ладонь (метка одна)" : `Помечено может быть до ${limit}`}:</p><div style="max-height:320px;overflow:auto;">${
    rows(own.map(i => ({ value: i.id, label: i.name, on: isMarkedBy(i, actor, key) })), key === "call" ? "radio" : "checkbox")}</div>`,
  [{ action: "ok", label: "Пометить", default: true, callback: (_e, b) => checked(b) }, { action: "no", label: "Отмена", callback: () => null }]);
  if (!Array.isArray(picked) || !picked.length) return;
  // Чужие руки: метки на унесённом сохраняются и занимают место; Зов снимает прежнюю.
  const away = marked.filter(m => m.owner.uuid !== actor.uuid);
  const left = key === "call" ? picked.slice(0, 1) : picked.slice(0, Math.max(0, limit - away.length));
  if (left.length < picked.length) ui.notifications?.warn(`Меток не больше ${limit} — лишнее не помечено.`);
  for (const i of own) {
    const on = left.includes(i.id), was = isMarkedBy(i, actor, key);
    if (on && !was) await i.setFlag(NS, MARK_FLAG, { caster: actor.uuid, power: key });
    else if (!on && was) await i.unsetFlag(NS, MARK_FLAG);
  }
  if (key === "call") for (const m of away) if (m.item.isOwner) await m.item.unsetFlag(NS, MARK_FLAG);
  await card(actor, power, [`Помечено: <b>${own.filter(i => left.includes(i.id)).map(i => esc(i.name)).join(", ")}</b>. Метку видит только пси-чутьё.`]);
}

async function callItems(actor, power, key, marked) {
  let list = marked;
  if (key !== "call" && marked.length > 1) {
    const picked = await dialog(power.name, rows(marked.map(m => ({ value: m.item.uuid, label: m.item.name, on: true })), "checkbox"),
      [{ action: "ok", label: "Призвать", default: true, callback: (_e, b) => checked(b) }, { action: "no", label: "Отмена", callback: () => null }]);
    if (!Array.isArray(picked)) return;
    list = marked.filter(m => picked.includes(m.item.uuid));
  }
  const got = [];
  for (const { owner, item } of list) {
    for (const worn of displacedArmour(actor, item)) await worn.update({ "system.equipped": false });
    if (owner.uuid === actor.uuid) {
      const patch = calledPatch(item);
      if (Object.keys(patch).length) await item.update(patch);
    } else {
      const { writeToTarget } = await import("./gm-relay.mjs");
      if (!await writeToTarget(owner, { kind: "arsenalPull", itemId: item.id }, actor)) continue;
    }
    got.push(`${item.name}${owner.uuid === actor.uuid ? "" : ` (исчез у ${owner.name})`}`);
  }
  if (got.length) await card(actor, power, [`Во вспышке чернильной тьмы: <b>${got.map(esc).join(", ")}</b>.`]);
}

/** Предмет исчезает у прежнего владельца и возникает у псайкера (свой актор или ГМ по сокету). */
export async function performArsenalPull(owner, op, caster) {
  const item = owner?.items?.get(op?.itemId);
  if (!item || !caster || !["arsenal", "call"].some(k => isMarkedBy(item, caster, k))) return null;
  const { _id, folder, sort, ...data } = item.toObject();
  for (const [path, v] of Object.entries(calledPatch(data))) data.system[path.slice("system.".length)] = v;
  const [made] = await caster.createEmbeddedDocuments("Item", [data]) ?? [];
  if (made) await item.delete();
  return made ?? null;
}
