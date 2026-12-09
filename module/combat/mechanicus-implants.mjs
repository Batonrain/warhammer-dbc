// module/combat/mechanicus-implants.mjs
// ════════════════════════════════════════════════════════════════════════
//  Кнопки имплантов Кибернетики Механикум (core стр. 263–276), пачка В 05.12.
//  Цена кнопки (⚙/⚡) — в записи Конструктора (combat/capability-cost.mjs);
//  здесь только то, что кнопка делает. Отказ — строка: цена тогда не списывается.
//
//  • Гироскопические Якоря: «Встать за свободное действие (даже вне Хода)…
//    или на 1 Раунд игнорировать все штрафы за нестабильную платформу».
//    Best.Q: «раз в Раунд бесплатно» — одна бесплатная попытка на оба действия.
//  • Встроенный Рефрактор: «при перегрузке щит отключается, пока персонаж за
//    свободное действие не потратит 1⚡ и 3⚙» — ⚙ берёт запись, ⚡ — здесь.
// ════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { conditionRemoveFields } from "../sheets/tabs/conditions.mjs";
import { activateItemUntil } from "../apps/item-activation.mjs";
import { spendCapabilityCost } from "./capability-cost.mjs";
import { isOwnTurn } from "./action-economy.mjs";

const NS = "warhammer-dbc";
const GYRO_FREE_FLAG = "gyroFreeRound";

/** Ключ текущего Раунда боя или "" вне боя. */
const roundKey = () => (game.combat?.started ? `${game.combat.id}:${game.combat.round}` : "");

/**
 * Гироскопические Якоря. mode: "stand" — встать из Повален; "stable" — до начала
 * следующего Хода без штрафов нестабильной платформы (возможность
 * implant.gyroscopicAnchors.stable на том же импланте, гейт «включено»).
 * free — бесплатная попытка Best.Q, раз в Раунд на оба действия.
 */
export async function useGyroAnchors(item, mode, { free = false } = {}) {
  const actor = item?.actor ?? item?.parent;
  if (!actor) return "нет владельца";
  const key = roundKey();
  if (free && key && item.getFlag?.(NS, GYRO_FREE_FLAG) === key) return "Бесплатное применение в этом Раунде уже было — дальше за 1⚙.";
  if (mode === "stand") {
    if (!actor.system?.conditions?.prone) return "Персонаж не Повален — вставать не с чего.";
    await actor.update(conditionRemoveFields("prone"));
    await postTestCard(actor, { title: `Гироскопические Якоря — ${esc(actor.name)}`,
      lines: [`<div class="roll-threshold">Встал свободным действием.</div>`] }, { sound: false });
  } else {
    const refused = await activateItemUntil(item, { label: "Гироскопические Якоря",
      text: "Штрафы за нестабильную платформу не действуют.", untilTurn: true });
    if (refused) return refused;
  }
  if (free && key) await item.setFlag(NS, GYRO_FREE_FLAG, key);
  return undefined;
}

/**
 * Клеть Старца Таксиарха: «раз в Ход за свободное действие потратить 1⚙» — до начала следующего
 * Хода себе вдвое, соседям в 3 м обычное. anyTurn — Good.Q/Best.Q: «вне своего Хода как реакция».
 */
export async function useElderCage(item, { anyTurn = false } = {}) {
  const actor = item?.actor ?? item?.parent;
  if (!actor) return "нет владельца";
  if (item.flags?.[NS]?.activated) return "Клеть уже включена.";
  if (!anyTurn && game.combat?.started && !isOwnTurn(actor)) return "Обычная Клеть включается только в свой Ход (вне Хода — Good.Q и Best.Q).";
  return await activateItemUntil(item, { label: "Клеть Старца Таксиарха",
    text: "Haywire себе вдвое меньше, всем в 3 м — обычное ослабление.", untilTurn: true });
}

/** Встроенный Рефрактор после перегрузки: 1⚡ здесь (3⚙ — цена записи), щит снова можно включить. */
export async function restartEmbeddedRefractor(item) {
  const actor = item?.actor ?? item?.parent;
  if (!actor) return "нет владельца";
  const shield = [...(actor.items ?? [])].find(i => i.type === "forcefield" && i.flags?.[NS]?.grantedByItem === item.id);
  if (!shield) return "Щита Рефрактора на персонаже нет.";
  if (shield.system?.status !== "overloaded") return "Щит Рефрактора не перегружен.";
  if (!await spendCapabilityCost(actor, { pool: "energy", amount: 1 }, "Встроенный Рефрактор")) return "Нужна 1⚡.";
  await shield.update({ "system.status": "inactive" });
  await postTestCard(actor, { title: `Встроенный Рефрактор — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Перезапуск после перегрузки: 1⚡ и 3⚙. Щит можно включить.</div>`] }, { sound: false });
  return undefined;
}
