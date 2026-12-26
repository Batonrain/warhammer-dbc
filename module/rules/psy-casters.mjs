// module/rules/psy-casters.mjs
// Акторы «в игре»: акторы мира и несвязанные токены текущей сцены — у врага-токена свой
// актор, в game.actors его нет (аудит 25.12: баг 6 — силы таких врагов на цели не
// действовали; порция 3, п.5 — экипаж машины и скакун с несвязанным токеном). Вне Foundry — пусто.
export function actorsInPlay() {
  const out = new Set(globalThis.game?.actors ?? []);
  for (const t of globalThis.canvas?.scene?.tokens ?? []) if (!t.actorLink && t.actor) out.add(t.actor);
  return [...out];
}

/** Возможные источники психосил для «действует ли на меня чья-то сила». */
export const castersInPlay = actorsInPlay;
