// module/rules/sacrifice.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Путь Силы «Жертва» (книга стр. 291, core-5 п.8). Подготовка — 1d5 минут и
//  тест Forbidden Lore (Warp)+0; убить жертву — полное действие; в следующие
//  T.b жертвы Ходов псайкер ОДИН раз берёт Путь и получает +1 эPR за каждый
//  нечётный Успех подготовки, не больше уровня Навыка: +0 — 2, +10 — 3,
//  +20 — 4, +30 — 5, Mastery — 6. Феномен/Прорыв силы с этим Путём не в
//  Усиленном режиме игнорируется — тело жертвы рассыпается пеплом.
//  Успехи подготовки — флаг актора SACRIFICE_FLAG (combat/sacrifice.mjs),
//  читает sheets/tabs/psychic.mjs. Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

export const SACRIFICE_FLAG = "sacrificePrep";

const CAP = { knows: 2, trained: 3, veteran: 4, expert: 5 };

/** Ступень Forbidden Lore (Warp) актора (лучшая из записей с «Warp/Варп») или "". */
export function warpLoreRank(actor) {
  const order = ["knows", "trained", "veteran", "expert"];
  const list = actor?.system?.groupSkills?.forbiddenLore;
  let best = -1;
  for (const e of Array.isArray(list) ? list : []) {
    if (!/warp|варп/i.test(String(e?.specialty ?? ""))) continue;
    best = Math.max(best, order.indexOf(e?.rank));
  }
  return best >= 0 ? order[best] : "";
}

function hasWarpMastery(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "talent" && /^(mastery|мастерство)\b/i.test(String(i.name ?? ""))
    && /forbidden lore.*warp|запретн.*варп/i.test(String(i.system?.specialization ?? "")));
}

/** Потолок бонуса эPR по уровню Навыка (0 — Навыка нет). */
export function sacrificeCap(actor) {
  const rank = warpLoreRank(actor);
  if (!rank) return 0;
  return rank === "expert" && hasWarpMastery(actor) ? 6 : CAP[rank];
}

/** +1 эPR за каждый нечётный Успех подготовки, не выше потолка. */
export function sacrificeEprBonus(actor, prepDeg) {
  const odd = Math.ceil(Math.max(0, Number(prepDeg) || 0) / 2);
  return Math.min(odd, sacrificeCap(actor));
}

/** Феномен/Прорыв игнорируется, если сила манифестирована не в Усиленном режиме. */
export function sacrificeIgnoresPhenomena(mode) {
  return mode !== "push";
}

/**
 * Срок жертвы после ритуального убийства: «В следующие <T.b жертвы> Ходов, пока
 * она истекает кровью» (стр. 291). В бою — номер Раунда, до которого (включительно)
 * Путь доступен; вне боя — worldTime (5 с на Раунд, как часы Состояний).
 * @returns {{round:number|null, until:number|null, tb:number}}
 */
export function sacrificeWindow({ victimTb = 0, round = null, worldTime = 0, secondsPerRound = 5 } = {}) {
  const tb = Math.max(0, Number(victimTb) || 0);
  if (round != null) return { round: Number(round) + tb, until: null, tb };
  return { round: null, until: (Number(worldTime) || 0) + tb * secondsPerRound, tb };
}

/** Истёк ли срок жертвы (prep.killed — из sacrificeWindow). */
export function sacrificeExpired(killed, { round = null, worldTime = 0 } = {}) {
  if (!killed) return false;
  if (killed.round != null) return round != null && Number(round) > Number(killed.round);
  return Number(worldTime) > Number(killed.until ?? Infinity);
}
