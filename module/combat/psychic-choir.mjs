// module/combat/psychic-choir.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Распад Психического Хора (стр. 291) — Foundry-обвязка rules/psychic-choir.mjs.
//  Хорист или Хормейстер потерял сознание, Хорист отошёл дальше W.b×5 м —
//  связь рвётся сама; бPR Хора пересчитывается, и поддерживаемые силы,
//  манифестированные Хором на большем бPR, развеиваются (метка choirCastBonus
//  ставится при касте, sheets/tabs/psychic.mjs). Пишет только активный ГМ.
// ════════════════════════════════════════════════════════════════════════════

import { CHOIR_FLAG, choirBreaks, choirBonus, choirPowersToDispel } from "../rules/psychic-choir.mjs";
import { measureTokens } from "./tactical-map.mjs";
import { sustainOffPatch } from "./psychic-sustain.mjs";
import { syncItemEffectsDisabled } from "../apps/effects.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { esc } from "../helpers/utils.mjs";
import { actorsInPlay } from "../rules/psy-casters.mjs";

const NS = "warhammer-dbc";
const down = a => !!(a?.system?.conditions?.unconscious || a?.system?.conditions?.coma || a?.system?.conditions?.dead);
const tokenOf = a => a?.getActiveTokens?.(false)?.[0] ?? null;

/** Проверить один Хор (актор-Хормейстер с флагом). */
export async function checkChoir(master) {
  const choir = master?.getFlag?.(NS, CHOIR_FLAG);
  const uuids = choir?.members ?? [];
  if (!uuids.length) return;
  const me = tokenOf(master);
  const members = uuids.map(uuid => {
    const a = globalThis.fromUuidSync?.(uuid) ?? null;
    const actor = a?.actor ?? a;
    const t = tokenOf(actor);
    const distance = me && t ? (measureTokens(me, t)?.edgeM ?? null) : null;
    return { uuid, actor, down: !actor || down(actor), distance };
  });
  const { keep, broken } = choirBreaks({ masterDown: down(master),
    masterWb: master.system?.characteristics?.wp?.bonus, members });
  if (!broken.length) return;
  const oldBonus = Number(choir.bonus ?? 0) || 0;
  const newBonus = Math.min(oldBonus, choirBonus(master, keep.length));
  await master.setFlag(NS, CHOIR_FLAG, { members: keep, bonus: newBonus });
  const dispelled = [];
  for (const p of choirPowersToDispel([...(master.items ?? [])].filter(i => i.type === "psychicPower"), newBonus)) {
    await p.update({ ...sustainOffPatch(p), [`flags.${NS}.-=choirCastBonus`]: null });
    await syncItemEffectsDisabled(p);
    dispelled.push(p.name);
  }
  const names = members.filter(m => broken.includes(m.uuid)).map(m => esc(m.actor?.name ?? "Хорист"));
  await postTestCard(master, {
    icon: "🎶", title: `Психический Хор — ${esc(master.name)}`,
    lines: [
      `<div class="roll-threshold">Связь разорвана: ${names.join(", ")} (без сознания или дальше W.b×5 м). Хор: +${newBonus} бPR.</div>`,
      dispelled.length ? `<div class="roll-threshold">Развеяны силы на хоровом бPR: ${dispelled.map(esc).join(", ")}.</div>` : ""
    ].filter(Boolean)
  }, { sound: false });
}

/** Все Хоры, где участвует актор (как Хормейстер или Хорист). */
export async function checkChoirsOf(actor) {
  if (!globalThis.game?.users?.activeGM?.isSelf) return;
  for (const m of actorsInPlay()) {
    const members = m.getFlag?.(NS, CHOIR_FLAG)?.members ?? [];
    if (!members.length) continue;
    if (m === actor || members.includes(actor?.uuid)) await checkChoir(m);
  }
}
