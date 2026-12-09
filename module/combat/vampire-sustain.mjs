// module/combat/vampire-sustain.mjs — предел поддержания психосил за Жажду (Вампир, core стр. 157–158).
// Стадия 2+: «не может поддерживать психосилу дольше Cor.b Раундов». Стадия 4+: до Cor.b минут / часов / дней
// за дополнительные 1 / 2 / 3 Жажды при манифестации (вне лимита траты за Раунд).
// Раунды боя игровое время не двигают — начало своего Хода приближает срок на Раунд, вне боя идут часы мира.

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { SECONDS_PER_ROUND } from "../rules/condition-duration.mjs";
import { vampirePsyRating, vampireStage } from "../rules/vampire-thirst.mjs";
import { resourcePoolValue } from "../rules/resource-pools.mjs";
import { spendResource } from "../apps/resource-pools.mjs";
import { askSelect } from "./psyker-elite-common.mjs";
import { sustainOffPatch } from "./psychic-sustain.mjs";

const NS = "warhammer-dbc";
export const VAMPIRE_SUSTAIN_FLAG = "vampireSustain";
export const VAMPIRE_SUSTAIN_UNITS = Object.freeze({
  rounds:  { cost: 0, seconds: SECONDS_PER_ROUND, label: "Раундов" },
  minutes: { cost: 1, seconds: 60,    label: "минут" },
  hours:   { cost: 2, seconds: 3600,  label: "часов" },
  days:    { cost: 3, seconds: 86400, label: "дней" }
});

/** Метка срока (worldTime). */
export function vampireSustainMark(corB, unit = "rounds", { now = 0 } = {}) {
  const n = Math.max(1, Number(corB) || 0), u = VAMPIRE_SUSTAIN_UNITS[unit] ?? VAMPIRE_SUSTAIN_UNITS.rounds;
  return { until: (Number(now) || 0) + n * u.seconds };
}

/** Начало своего Хода: прошёл Раунд. */
export const vampireSustainTick = mark => (mark?.until == null ? mark : { ...mark, until: mark.until - SECONDS_PER_ROUND });

/** Срок вышел. */
export function vampireSustainExpired(mark, { now = 0 } = {}) {
  return mark?.until != null && (Number(now) || 0) >= mark.until;
}

/** Поддержание включено (у того, кто включил): срок, со Стадии 4 — выбор длительности. */
export async function startVampireSustain(item) {
  const actor = item?.actor;
  if (!actor || !vampirePsyRating(actor)) return;
  const corB = Number(actor.system?.corruptionBonus) || 0;
  let unit = "rounds";
  if (vampireStage(actor) >= 4) {
    const have = resourcePoolValue(actor, "thirst");
    const options = Object.entries(VAMPIRE_SUSTAIN_UNITS).filter(([, u]) => u.cost <= have)
      .map(([value, u]) => ({ value, label: `до ${corB} ${u.label}${u.cost ? ` (${u.cost} Жажды)` : ""}` }));
    unit = (await askSelect(`Поддержание — ${item.name}`, "Сколько поддерживать", options)) || "rounds";
    const { cost } = VAMPIRE_SUSTAIN_UNITS[unit];
    if (cost && !(await spendResource(actor, "thirst", cost, { ignoreRoundCap: true, label: `Долгое поддержание «${item.name}»` }))) unit = "rounds";
  }
  await item.setFlag(NS, VAMPIRE_SUSTAIN_FLAG, vampireSustainMark(corB, unit, { now: game.time?.worldTime }));
}

/** Снять просроченное у актора; turn — начало его Хода (Раунд прошёл). */
export async function sweepVampireSustain(actor, { turn = false } = {}) {
  if (!actor) return;
  for (const item of [...(actor.items ?? [])]) {
    if (item.type !== "psychicPower" || !item.system?.isSustained) continue;
    const was = item.flags?.[NS]?.[VAMPIRE_SUSTAIN_FLAG];
    // Своя подпись — предел самой силы (Богорождённый), не Жажды.
    if (!was || (!was.label && !vampirePsyRating(actor))) continue;
    const mark = turn ? vampireSustainTick(was) : was;
    if (!vampireSustainExpired(mark, { now: game.time?.worldTime })) {
      if (mark !== was) await item.setFlag(NS, VAMPIRE_SUSTAIN_FLAG, mark);
      continue;
    }
    await item.update(sustainOffPatch(item));
    await postTestCard(actor, { title: `${esc(item.name)} — развеяна`, lines: [`<div class="roll-threshold">${was.label ?? "Вампир: предел поддержания вышел."}</div>`] }, { sound: false });
  }
}

/** По часам мира — у активного ГМа. */
export async function sweepVampireSustainAll() {
  if (!game.users?.activeGM?.isSelf) return;
  const { worldAndTokenActors } = await import("../migrations/unlinked-tokens.mjs");
  for (const actor of worldAndTokenActors()) await sweepVampireSustain(actor);
}
