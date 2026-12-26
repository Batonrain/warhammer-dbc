// module/combat/cleansing-salts.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Очищающие Соли (core стр. 261) — кнопка «Омовение». Правила —
//  rules/cleansing-salts.mjs; защита Порчи 0–19 — preUpdateActor в hooks.mjs.
//  Процедура на самом носителе Солей (купает себя; другого — передать Соли).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { applyCharDamage } from "./char-damage.mjs";
import { saltsFormulas, saltsEscapeMod, saltsGrantsWard, SALTS_CHARS, SALTS_FLAG, SALTS_RECOVERY_HOURS, SALTS_WEEK } from "../rules/cleansing-salts.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";

export async function useCleansingSalts(item) {
  const actor = item?.actor;
  if (!actor?.system?.characteristics) return null;
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: `Очищающие Соли — ${actor.name}` },
    content: `<p>Принять ванну с солями? Соли расходуются; урон в Характеристики восстанавливается 1 в 4 часа.</p>`,
    rejectClose: false
  });
  if (!ok) return null;
  const cor = Number(actor.system.corruption?.value) || 0;
  const corB = Number(actor.system.corruptionBonus ?? Math.floor(cor / 10)) || 0;
  const rolls = [];
  const lines = [];
  // Cor 50+: тест W−(Cor−50), Провал — выпрыгнул, процедура прервана.
  let interrupted = false;
  const escapeMod = saltsEscapeMod(cor);
  if (escapeMod !== null) {
    const { rollConditionCharTest } = await import("./condition-ticks.mjs");
    const t = await rollConditionCharTest(actor, "wp", escapeMod);
    rolls.push(t.roll);
    interrupted = !t.success;
    lines.push(`<div class="roll-threshold">Cor ${cor}: тест W${escapeMod} (${t.eff}) — ${t.rv}, ${t.success ? "выдержал до конца" : "<b>выпрыгнул из ванны</b>: урон вполовину (d5), Порча не снимается"}.</div>`);
  }
  const f = saltsFormulas(corB, { interrupted });
  if (f.corruption) {
    const r = await new Roll(f.corruption).evaluate(); rolls.push(r);
    const next = Math.max(0, cor - r.total);
    await actor.update({ "system.corruption.value": next });
    lines.push(`<div class="roll-threshold">Порча −${r.total} (${f.corruption}): ${cor} → <b>${next}</b>.</div>`);
  }
  if (f.damage) {
    const r = await new Roll(f.damage).evaluate(); rolls.push(r);
    const hit = [];
    let died = false;
    for (const key of SALTS_CHARS) {
      const res = await applyCharDamage(actor, key, r.total, { portion: { hours: SALTS_RECOVERY_HOURS, source: "Очищающие Соли" }, cause: "toughness" });
      hit.push(`${CHARACTERISTICS[key]?.abbr || key} ${res.before}→${res.after}`);
      if (res.died) died = true;
      if (key === "wp" && res.after <= 0) lines.push(`<div class="roll-threshold" style="color:#a33;">W упала до 0: персонаж навсегда теряет одну случайную мутацию и Черту Psyker, если она есть (снимает МИ).</div>`);
    }
    lines.push(`<div class="roll-threshold">Урон во все Характеристики: <b>${r.total}</b> (${f.damage}) — ${hit.join(", ")}; восстанавливается 1 в ${SALTS_RECOVERY_HOURS} часа.</div>`);
    if (died) lines.push(`<div class="roll-threshold" style="color:#a33;"><b>T упала до 0 — персонаж умирает</b>; Бесчестием эту смерть не отменить.</div>`);
  } else {
    lines.push(`<div class="roll-threshold">Cor.b 0 — соли не находят Порчи: ни потери, ни урона.</div>`);
  }
  // Cor 0–19: неделю (или до Cor 20+) вся новая Порча вдвое меньше.
  if (saltsGrantsWard(cor)) {
    await actor.setFlag(NS, SALTS_FLAG, (game.time?.worldTime ?? 0) + SALTS_WEEK);
    lines.push(`<div class="roll-threshold">Cor ${cor} < 20: неделю (или пока Cor не дойдёт до 20) вся получаемая Порча — вдвое меньше (окр. вниз), сама.</div>`);
  }
  const qty = Number(item.system?.quantity) || 1;
  if (qty > 1) await item.update({ "system.quantity": qty - 1 });
  else await item.delete();
  await ChatMessage.create(rollModeData({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("heart", "#e8e0b0")} Очищающие Соли — ${esc(actor.name)}</div>${lines.join("")}</div>`,
    rolls, sound: CONFIG.sounds.dice
  }));
  return { interrupted };
}
