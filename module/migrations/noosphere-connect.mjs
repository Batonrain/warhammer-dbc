// module/migrations/noosphere-connect.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Тумблер Ноосферы у уже играющих техножрецов (core-7 п.4).
//
//  ЧТО СЛУЧИЛОСЬ. Активация Техночуда теперь требует подключения к Ноосфере
//  (книга стр. 369, rules/noosphere.mjs). Умолчание system.noosphereConnected
//  — false, и тумблер до сих пор был памяткой без последствий: у большинства
//  техножрецов, игроков и NPC, он не включён. Без миграции после обновления
//  любой из них перестал бы творить чудеса.
//
//  ЧТО ДЕЛАЕТ. Однократно включает тумблер всем, у кого есть чем подключаться
//  (Черта «Импланты Механикум», имплант «Ноосферное Подключение», Латы
//  Скитарии). ИДЕМПОТЕНТНА: включённый тумблер не трогается. Несвязанный
//  токен — своей дельтой (его предметы могут отличаться от основы).
// ════════════════════════════════════════════════════════════════════════════

import { needsNoosphereConnect } from "../rules/noosphere.mjs";
import { unlinkedTokens } from "./unlinked-tokens.mjs";

async function migrateOneActor(actor) {
  if (!needsNoosphereConnect(actor)) return 0;
  await actor.update({ "system.noosphereConnected": true });
  return 1;
}

export async function migrateNoosphereConnect({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) { ui.notifications?.warn("Ноосфера: только для ГМа."); return; }
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Ноосфера: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) {
    for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateOneActor(actor));
  }
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) {
    await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOneActor(actor));
  }
  const msg = `Ноосфера: тумблер подключения включён у ${fixed}${failed ? `; ${failed} пропущено из-за ошибок — повторится при следующей загрузке мира` : ""}.`;
  console[failed ? "warn" : "log"]("Warhammer DBC |", msg);
  if (fixed || failed) ui.notifications?.[failed ? "warn" : "info"]("Warhammer DBC: " + msg);
  return { fixed, failed };
}
