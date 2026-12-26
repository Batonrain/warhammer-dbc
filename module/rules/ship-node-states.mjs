// module/rules/ship-node-states.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Пожар и разгерметизация узла корабля (Книга Пустоты v4, гл. V «Пожар»,
//  «Разгерметизированный узел»). Чистые функции; хуки — combat/ship-node-states.mjs.
//  Пожар: сразу CP −1d5, CM −1d10; не потушен за СХ корабля — узел повреждён,
//  огонь переходит на соседний узел (выбирает ГМ). Разгерметизация: CP −1d10,
//  CM −1d5, узел работает дальше (в пустотных костюмах). Выстудить горящий
//  отсек: огонь гаснет, узел разгерметизирован, вместо обычных потерь CP −1d5, CM −2d10.
// ════════════════════════════════════════════════════════════════════════════

export const NODE_STATE_LOSSES = {
  fire:          { cp: "1d5",  cm: "1d10", label: "Пожар" },
  depressurized: { cp: "1d10", cm: "1d5",  label: "Разгерметизация" },
  vent:          { cp: "1d5",  cm: "2d10", label: "Отсек выстужен — пожар погашен" }
};

/**
 * Что случилось с узлом при правке флагов. before/after — { onFire, depressurized }.
 * @returns {""|"fire"|"depressurized"|"vent"}
 */
export function nodeStateEvent(before, after) {
  const fireOn = !before?.onFire && !!after?.onFire;
  const depOn = !before?.depressurized && !!after?.depressurized;
  if (depOn && before?.onFire && !after?.onFire) return "vent";
  if (depOn) return "depressurized";
  if (fireOn) return "fire";
  return "";
}

/** Выстудить горящий отсек: правка узла, которую делает «vent». */
export function ventNodeUpdate() {
  return { "system.onFire": false, "system.depressurized": true };
}

/**
 * Конец СХ корабля: непотушенные пожары повреждают свои узлы (уничтоженный
 * остаётся уничтоженным) и гаснут здесь — огонь уходит на новый узел по выбору ГМ.
 * @param {{id:string, name:string, system:object}[]} nodes
 * @returns {{updates:object[], burnt:string[]}}
 */
export function fireTurnEnd(nodes) {
  const burning = (nodes || []).filter(n => n.system?.onFire);
  return {
    updates: burning.map(n => ({
      _id: n.id, "system.onFire": false,
      ...(n.system.status === "destroyed" ? {} : { "system.status": "damaged" })
    })),
    burnt: burning.map(n => n.name)
  };
}

/** Новые CP/CM экипажа после потерь (не ниже 0). */
export function crewAfterLoss(crew, cp, cm) {
  return {
    "system.crew.population": Math.max(0, (Number(crew?.population) || 0) - (Number(cp) || 0)),
    "system.crew.morale":     Math.max(0, (Number(crew?.morale) || 0) - (Number(cm) || 0))
  };
}
