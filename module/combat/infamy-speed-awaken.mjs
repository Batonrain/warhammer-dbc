// module/combat/infamy-speed-awaken.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Способности Бесчестия Cor 60+ (стр. 438, core-10 п.4):
//   • Скорость — «заменить результат кубика на бросок Инициативы на 10»:
//     Инициатива = 10 + её бонусы (та же формула трекера, кубик → 10);
//   • Пробуждение — «если персонаж начинает свой Ход без сознания, в начале
//     своего следующего Хода он пробуждается»: метка на акторе, снимает
//     «без сознания» в начале следующего своего Хода (hooks.mjs, начало Хода).
// ════════════════════════════════════════════════════════════════════════════

export const AWAKEN_FLAG = "infamyAwaken";
const NS = "warhammer-dbc";

/** Формула Инициативы с кубиком, заменённым на 10. */
export const speedInitiativeFormula = formula => String(formula || "1d10").replace(/\d*d\d+(kh\d+)?/, "10");

/** Метка Пробуждения: Ход, в котором его потратили (снимется в начале следующего своего Хода). */
export const awakenMark = combat => ({ combatId: combat?.id ?? "", round: Number(combat?.round) || 0 });

/** Начало Хода: пора ли проснуться (метка из более раннего Раунда этого боя или вне боя). */
export function awakenDue(mark, combat) {
  if (!mark) return false;
  if (!combat || mark.combatId !== combat.id) return true;
  return (Number(combat.round) || 0) > (Number(mark.round) || 0);
}

/** Скорость: строка карточки; Инициатива проставляется в трекере. */
export async function applyInfamySpeed(actor) {
  const combat = game.combat;
  const c = combat?.combatants?.find?.(x => x.actor === actor || x.actor?.uuid === actor?.uuid);
  if (!c) return "Скорость: персонажа нет в текущем бою — Инициативу проставьте при входе в бой (кубик = 10).";
  const base = CONFIG.Combat?.initiative?.formula || "1d10";
  const roll = await c.getInitiativeRoll(speedInitiativeFormula(base)).evaluate();
  await c.update({ initiative: roll.total });
  return `Скорость: Инициатива = <b>${roll.total}</b> (кубик заменён на 10).`;
}

/** Пробуждение: поставить метку. */
export async function applyInfamyAwaken(actor) {
  await actor.setFlag(NS, AWAKEN_FLAG, awakenMark(game.combat?.started ? game.combat : null));
  return "Пробуждение: в начале своего следующего Хода персонаж придёт в себя (Состояние «без сознания» снимется само).";
}

/** Начало Хода актора (hooks.mjs): снять «без сознания» по метке Пробуждения. */
export async function processAwakenTurnStart(actor, combat) {
  const mark = actor?.getFlag?.(NS, AWAKEN_FLAG);
  if (!awakenDue(mark, combat)) return;
  await actor.unsetFlag(NS, AWAKEN_FLAG);
  if (!actor.system?.conditions?.unconscious) return;
  const { conditionRemoveFields } = await import("../sheets/tabs/conditions.mjs");
  await actor.update(conditionRemoveFields("unconscious"));
  const { postTestCard } = await import("../helpers/test-card.mjs");
  const { esc } = await import("../helpers/utils.mjs");
  await postTestCard(actor, { title: `Пробуждение — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Очко Бесчестия: ${esc(actor.name)} приходит в себя в начале Хода.</div>`] }, { sound: false });
}
