// module/rules/glimmerstone.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Проблескамень (core стр. 261, «Инструменты») — чистые правила.
//  «Псайкер, держащий Проблескамень в руке, может полудействием пропустить
//  через него психический разряд, от чего камень взорвется облаком серой пыли
//  радиусом 3м. Пыль блокирует обзор и оседает через 1d5 Ходов. Находясь в
//  облаке, псайкер может манифестировать психосилы, игнорируя штрафы к PR и
//  броскам Феноменов от уже поддерживаемых им психосил, но должен пройти тест
//  на W+0, или облако преждевременно рассеивается.»
//
//  Облако — метка GLIMMER_FLAG на псайкере { combatId, untilRound, untilTime }
//  (в бою — Раунды, вне боя — 6 с на Ход) и зона Дыма 3 м на карте (ставит ГМ).
//  [допущение] Псайкер считается в облаке, пока метка жива (облако — вокруг
//  него; ушёл — пусть снимет ГМ). [допущение] Тест W+0 — перед манифестацией
//  под облаком; Провал — облако рассеивается и эта манифестация идёт без него.
// ════════════════════════════════════════════════════════════════════════════

export const GLIMMER_FLAG = "glimmerCloud";
export const GLIMMER_RADIUS = 3;
export const GLIMMER_DURATION = "1d5";
export const SECONDS_PER_TURN = 6;

/** Метка облака на n Ходов. */
export function glimmerMark(n, { combatId = null, round = 0, worldTime = 0 } = {}) {
  const k = Math.max(1, Math.trunc(Number(n) || 1));
  return combatId
    ? { combatId: String(combatId), untilRound: (Number(round) || 0) + k }
    : { combatId: "", untilTime: (Number(worldTime) || 0) + k * SECONDS_PER_TURN };
}

/** Облако ещё висит? */
export function glimmerActive(flag, { combatId = null, round = 0, worldTime = 0 } = {}) {
  if (!flag) return false;
  if (flag.combatId) return flag.combatId === String(combatId ?? "") && (Number(round) || 0) <= Number(flag.untilRound);
  return (Number(worldTime) || 0) <= Number(flag.untilTime);
}
