// module/rules/runic-weave-status.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Строка вязи на вкладке «Снаряжение» (core стр. 433–434): действует ли вязь
//  и, если нет, — почему. Причины в том же порядке, что проверяет
//  apps/effects.mjs::isItemActive (выгорела → не нанесена → носитель снят →
//  выключена в держателе → повреждена → перекрыта), плюс «на виду» у Водной
//  Глади и Разбитого Зеркала (rules/runic-weave-visibility.mjs).
//  Чистая функция: активность носителя передаётся снаружи (hostActive).
// ════════════════════════════════════════════════════════════════════════════

import { activeRunicWeaveId, isOuterWeaveDamaged, siblingRunicWeaves } from "./runic-weave.mjs";
import { weaveNeedsVisibility } from "./runic-weave-visibility.mjs";

const NS = "warhammer-dbc";

/**
 * @param {object} weave  предмет-вязь на акторе
 * @param {{hostActive?: (host:object)=>boolean}} [opts]
 * @returns {{ok:boolean, key:string, label:string, title:string}}
 */
export function runicWeaveStatus(weave, { hostActive = () => true } = {}) {
  const sys = weave?.system ?? {};
  const actor = weave?.parent;
  const st = (ok, key, label, title) => ({ ok, key, label, title });

  if (weave?.flags?.[NS]?.runeBurnedOut)
    return st(false, "burned", "выгорела", "Вязь исчерпала применения и свойств больше не даёт.");
  if (sys.installedOnType === "region")
    return st(true, "region", "помещение", "Нанесена на стены: действует на тех, кто внутри размеченного Region.");
  if (sys.installedOnType === "vehicle")
    return st(true, "vehicle", "на технике", "Нанесена на технику: действует, пока лежит на её листе.");
  if (!sys.installedOn)
    return st(false, "none", "не нанесена", "Выберите броню или оружие, на которые нанесена вязь.");

  const host = actor?.items?.get?.(sys.installedOn) ?? null;
  if (host) {
    if (!hostActive(host))
      return st(false, "host-off", "носитель снят", `«${host.name}» не надет — вязь не действует.`);
    if (host.type === "armorMod") {
      if (!sys.active) return st(false, "holder-off", "выкл. в держателе", "Переключите вязь в держателе свободным действием.");
    } else {
      if (isOuterWeaveDamaged(weave, host, actor?.system?.armorCorrosion))
        return st(false, "damaged", "повреждена", "Броня потеряла AP — внешняя вязь повреждена до ремонта брони.");
      const siblings = siblingRunicWeaves(actor?.items, weave)
        .map(i => ({ id: i.id, wornPosition: i.system?.wornPosition || "" }));
      if (activeRunicWeaveId(siblings) !== weave.id)
        return st(false, "overridden", "перекрыта", "На этом предмете есть вязь ближе к телу — действует только она.");
    }
  }
  if (weaveNeedsVisibility(weave) && sys.exposed)
    return st(false, "exposed", "на виду", "Вязь кто-то видит глазами — защита не работает. Скройте её.");
  return st(true, "ok", "действует", "Вязь действует.");
}
