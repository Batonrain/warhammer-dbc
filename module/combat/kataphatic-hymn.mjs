// module/combat/kataphatic-hymn.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Kataphatic Hymn / Катафатический Гимн (core стр. 384, пачка Ж, 127-7-core):
//  «Раз в начале Хода после оплаты Процессов, персонаж может продлить один (и
//  только один) из активированных им в прошлый Ход Императивов на ещё 1 Ход,
//  потратив его цену +2. Если этот Императив уже был продлен ранее, его цена
//  увеличивается на +2 за каждое продление». Тест — Автоматическое.
//
//  Императив живёт носителем на каждой цели (rules/imperative.mjs): срок —
//  imperativeExpireRound, «активирован в прошлый Ход» — срок истекает в
//  текущем Раунде. Продление: срок +1 у всех носителей этого Императива от
//  этого техножреца, счётчик продлений +1 (imperativeExtensions). Цена — ⚙
//  Когниции: цена активации Императива (cognitionCost) + 2 + 2 за продление.
//  Раз в Раунд — отметка rules/cooldown.mjs. Чужому союзнику срок продлевает ГМ
//  (combat/imperative-write.mjs, op imperativeExtend); ГМа нет — ⚙ не списывается.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { isCapabilityAvailable, markCapabilityUsed } from "../rules/cooldown.mjs";
import { kataphaticCost, IMPERATIVE_EXT_FLAG } from "../rules/imperative.mjs";
import { askChoice, cultCard, CANCEL } from "./cult-common.mjs";
import { canWriteImperative, extendImperative } from "./imperative-write.mjs";

const FLAG = "warhammer-dbc";
const USE_KEY = "kataphaticHymn";

/** Носители Императивов этого техножреца, срок которых кончается в этом Раунде, по источнику. */
export function extendableImperatives(caster, combat, actors) {
  const round = Number(combat?.round) || 0;
  const bySource = new Map();
  for (const a of actors ?? []) {
    for (const item of a?.items ?? []) {
      const f = item?.flags?.[FLAG] ?? {};
      if (f.imperativeCarrier !== true || f.imperativeCasterId !== caster?.id) continue;
      if (Number(f.imperativeExpireRound) !== round) continue;
      const key = f.imperativeSourceUuid || item.name;
      const entry = bySource.get(key) ?? { sourceUuid: f.imperativeSourceUuid ?? "", label: String(item.name ?? "").replace(/^Императив:\s*/, ""),
        extensions: 0, carriers: [] };
      entry.extensions = Math.max(entry.extensions, Number(f[IMPERATIVE_EXT_FLAG]) || 0);
      entry.carriers.push({ actor: a, item });
      bySource.set(key, entry);
    }
  }
  return [...bySource.values()];
}

/** Кнопка Гимна: выбрать Императив, заплатить ⚙, продлить на Ход. */
export async function kataphaticHymn(actor) {
  const combat = game.combat;
  if (!combat?.started) return ui.notifications.warn("⚠️ Катафатический Гимн продлевает Императив в бою — в начале своего Хода.");
  if (!isCapabilityAvailable(actor, USE_KEY, "round")) return ui.notifications.warn("⚠️ Катафатический Гимн уже звучал в этот Ход.");
  const actors = combat.combatants.map(c => c.actor).filter(Boolean);
  const list = extendableImperatives(actor, combat, actors);
  if (!list.length) return ui.notifications.warn("⚠️ Нет Императивов, активированных в прошлый Ход, — продлевать нечего.");
  const priced = await Promise.all(list.map(async e => {
    const src = e.sourceUuid ? await fromUuid(e.sourceUuid).catch(() => null) : null;
    return { ...e, cost: kataphaticCost(src?.system?.cognitionCost, e.extensions) };
  }));
  let pick = priced[0];
  if (priced.length > 1) {
    const key = await askChoice("Катафатический Гимн", "Какой Императив продлить на Ход:",
      priced.map((e, i) => ({ value: String(i), label: `${e.label} — ${e.cost} ⚙ (целей: ${e.carriers.length})` })));
    if (key == null || key === "") return CANCEL;
    pick = priced[Number(key)];
  }
  const have = Number(actor.system?.cognition?.value) || 0;
  if (have < pick.cost) return ui.notifications.warn(`⚠️ Нужно ${pick.cost} ⚙ Когниции, есть ${have}.`);
  // Проверка до списания: союзник не свой, а Мастера нет — продлить некому.
  if (!canWriteImperative(pick.carriers.map(c => c.actor)))
    return ui.notifications.warn("⚠️ Императив держится на чужих союзниках, а Мастера нет в игре — продлить некому, ⚙ не списана.");
  await actor.update({ "system.cognition.value": have - pick.cost });
  await markCapabilityUsed(actor, USE_KEY, "round");
  const lines = [];
  for (const { actor: target } of pick.carriers) {
    const viaGm = target.isOwner === false && !game.user?.isGM;
    await extendImperative(target, { sourceUuid: pick.sourceUuid, caster: actor, extensions: pick.extensions + 1 });
    lines.push(`«${esc(target.name)}»: Императив держится ещё Ход${viaGm ? " (продлевает Мастер)" : ""}.`);
  }
  await cultCard(actor, "Катафатический Гимн", [
    `«${esc(pick.label)}» продлён на 1 Ход: Когниция −<b>${pick.cost}</b> ⚙ (${have} → ${have - pick.cost})${pick.extensions ? `, продлений до этого: ${pick.extensions}` : ""}.`,
    ...lines], { icon: "⚙️" });
  return pick;
}
