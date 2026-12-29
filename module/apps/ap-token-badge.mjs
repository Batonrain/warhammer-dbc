// module/apps/ap-token-badge.mjs
// Метка «0 ОД» на фишке (М8А, QA 26.12): в начатом бою у участника кончились Очки Действия.
// Рисуется поверх токена, в данных ничего не меняет.

import { ACTION_POINTS_SETTING, actionPointsOn, isEncounterActive, hasActionEconomy } from "../combat/action-economy.mjs";

/** Показывать ли метку (чистая). */
export function apBadgeVisible(actor, { inCombat = false, encounter = false, apOn = true } = {}) {
  if (!apOn || !encounter || !inCombat || !hasActionEconomy(actor)) return false;
  const ap = actor.system?.actionPoints ?? {};
  return (Number(ap.max) || 0) > 0 && (Number(ap.value) || 0) <= 0;
}

function syncBadge(token) {
  if (!token?.actor || token.destroyed) return;
  const show = apBadgeVisible(token.actor, { inCombat: token.inCombat, encounter: isEncounterActive(), apOn: actionPointsOn() });
  if (!show) { token.wdbcApBadge?.destroy({ children: true }); token.wdbcApBadge = null; return; }
  if (token.wdbcApBadge && !token.wdbcApBadge.destroyed) return;
  const box = new PIXI.Container();
  const txt = new PIXI.Text("0 ОД", { fontFamily: "Consolas, monospace", fontSize: 14, fontWeight: "bold", fill: 0xffd0d0 });
  const bg = new PIXI.Graphics();
  bg.lineStyle(1.5, 0xc03030, 1).beginFill(0x2a0808, 0.85).drawRoundedRect(0, 0, txt.width + 10, txt.height + 4, 3).endFill();
  txt.position.set(5, 2);
  box.addChild(bg, txt);
  box.position.set(2, 2);   // левый верхний угол фишки
  token.addChild(box);
  token.wdbcApBadge = box;
}

const syncAll = () => { for (const t of globalThis.canvas?.tokens?.placeables ?? []) syncBadge(t); };

export function registerApTokenBadge() {
  Hooks.on("refreshToken", syncBadge);
  Hooks.on("updateActor", actor => { for (const t of actor.getActiveTokens?.() ?? []) syncBadge(t); });
  // Настройку ОД включили/выключили посреди боя — метки сразу у всех фишек.
  for (const h of ["createSetting", "updateSetting"]) Hooks.on(h, s => { if (s.key === `warhammer-dbc.${ACTION_POINTS_SETTING}`) syncAll(); });
  for (const h of ["updateCombat", "deleteCombat", "createCombatant", "deleteCombatant"]) Hooks.on(h, syncAll);
}
