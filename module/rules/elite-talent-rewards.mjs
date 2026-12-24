// module/rules/elite-talent-rewards.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Награда за набор Талантов Элитного Архетипа — Трейт Unnatural с плюсом.
//  [книга] Присягнувшие Клинки («Книга Аэльдари», pdf 53): «Взяв пять или более
//  талантов этого Элитного Архетипа, Персонаж получает Unnatural WS, BS (+2)».
//  Иерарх («Ответвления», pdf 77): «Взяв все таланты, Иерарх получает Unnatural
//  F (+2)». Рейтинг со знаком «+» прибавляется к другим рейтингам того же Трейта
//  (корбук, pdf 107) — и к (+2) самого архетипа тоже.
//
//  Предмета-Трейта нет: набор считается по Талантам на листе, поэтому снятый
//  Талант снимает и награду. Таланты опознаются по их папке в компендиуме
//  (system.specialization). Повторное взятие Незыблемой Клятвы («можно взять
//  несколько раз») — ещё один талант; «все таланты» Иерарха — все разные.
// ════════════════════════════════════════════════════════════════════════════

export const ELITE_TALENT_REWARDS = Object.freeze([
  { set: "Элитный архетип: Присягнувшие Клинки", need: 5, unnatural: { ws: 2, bs: 2 } },
  { set: "Элитный архетип: Иерарх", need: 6, distinct: true, unnatural: { fel: 2 } }
]);

/** Рейтинги Unnatural от собранных наборов: { ws: 2, bs: 2 } или {}. */
export function eliteTalentUnnatural(items) {
  const talents = [...(items ?? [])].filter(i => i?.type === "talent");
  const out = {};
  for (const reward of ELITE_TALENT_REWARDS) {
    const taken = talents.filter(i => i.system?.specialization === reward.set);
    const count = reward.distinct ? new Set(taken.map(i => i.name)).size : taken.length;
    if (count < reward.need) continue;
    for (const [key, value] of Object.entries(reward.unnatural)) out[key] = (out[key] || 0) + value;
  }
  return out;
}
