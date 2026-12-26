// module/combat/ship-travel.mjs
// Карточка перелёта внутри системы (Книга Пустоты v4, гл. VIII). Кнопки на листе
// пока нет (макет за UI) — вызов из макроса:
//   game.warhammerDBC.shipTravel(actor, { from: "biosphere", to: "outerNear", diff: 3, star: "normal" })

import { SYSTEM_ZONES, rangeVl, travelDays, travelPlasma, isHeavyHull, encounterRolls, voxDelay } from "../rules/ship-travel.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const ZONE_LABEL = { ...SYSTEM_ZONES, edge: "край системы", moon: "луна" };

export async function shipTravel(actor, { from = "biosphere", to = "biosphere", diff = 3, star = "normal", hazardous = false } = {}) {
  const ship = actor ?? canvas?.tokens?.controlled?.[0]?.actor ?? null;
  if (ship?.type !== "ship") return ui.notifications.warn("Выберите корабль.");
  const der = ship.system.derived || {};
  const loadMod = der.lc?.hdwMod || 0;
  const baseHdw = Number(der.chars?.hdw) || 0;
  // QA V5-13: станция (HDW 0) не летает — поправка загрузки её не «разгоняет».
  const hdw = baseHdw > 0 ? Math.max(0, baseHdw + loadMod) : 0;
  if (!hdw) return ui.notifications.warn(`${ship.name}: Крейсерского Хода нет (HDW 0).`);
  const vl = rangeVl(from, to, diff, { star });
  const t = travelDays(vl, hdw);
  const heavy = der.plasma?.max ? der.plasma.max > 3000 : isHeavyHull(ship.system.shipType);
  const enc = encounterRolls(t.days, hazardous);
  const sgn = n => (n > 0 ? `+${n}` : `${n}`);
  return postTestCard(ship, {
    icon: "🧭", title: `${esc(ship.name)}: перелёт ${esc(ZONE_LABEL[from] || from)} → ${esc(ZONE_LABEL[to] || to)}`,
    lines: [
      `<div class="roll-threshold">Путь <b>${vl} VL</b> (разница румбов ${diff}). HDW <b>${hdw}</b>${loadMod ? ` (загрузка ${sgn(loadMod)})` : ""} → <b>${t.days ? `${t.days} сут.` : `${t.hours} ч`}</b>.</div>`,
      `<div class="roll-threshold" style="font-size:0.85em;">Плазма: ${travelPlasma(vl, { heavy })} т (на Перегоне ${travelPlasma(vl, { hardTransit: true, heavy })} т). Встречи: ${enc.rolls ? `${enc.rolls}×1d10, встреча на ${enc.triggerAt === 9 ? "9–10" : "10"}` : "нет"}. Вокс-задержка: ${voxDelay(vl)}.</div>`,
      `<div class="roll-threshold" style="font-size:0.82em;">Путь длиннее 3 суток — штурман может проложить курс: Navigation (Stellar)(I), −1 сутки за 2 Успеха (не больше ¼), 3+ Провала — +1 сутки. Облёт элементов на пути: +1 сутки за каждый (пояс +2), всего не больше 7. Выход на орбиту — ещё 1d5 ч.</div>`
    ]
  });
}
