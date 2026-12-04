// module/rules/force-rod.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психосиловой Жезл (core стр. 262, «Инструменты», мистические) — чистые правила.
//  «Псайкер, держащий в руке Психосиловой Жезл, может при манифестации психосилы
//  заключить ее энергию в жезле вместо немедленного высвобождения – бросок на
//  манифестацию и возможные Феномены проводятся немедленно и псайкер записывает
//  количество Успехов и эPR, но сама сила не манифестируется и сохраняется в
//  жезле. В жезле может храниться только одна психосила одновременно. Псайкер
//  может полудействием разрядить жезл, активировав сохраненную психосилу, как
//  если бы он только что манифестировал ее или свободным действием спустить
//  заряд… Если заполненный жезл попадает в руки другого псайкера, он может только
//  спустить заряд, но не разряжать его…
//  Poor.Q: может хранить только силы с эPR 5 или меньше. Good.Q: … заключить
//  психосилу, которую он поддерживал, на время развеяв ее. Best.Q: так же, как
//  Good.Q, но может хранить в жезле до двух разных психосил.»
//
//  flags.warhammer-dbc.forceRod = { armed, stored: [{ powerUuid, powerName,
//  deg, epr, psykerUuid, psykerName, profileIdx, variantIdx }] }. armed — кнопка
//  «следующая манифестация — в жезл»: окна манифестации не трогаем, выбор делается
//  на предмете заранее.
//
//  Чистый модуль: без Foundry.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";
export const FORCE_ROD_FLAG = "forceRod";
export const FORCE_ROD_MARK = "forceRodItem";
export const FORCE_ROD_POOR_EPR_MAX = 5;

export const isForceRod = item => !!item?.flags?.[NS]?.[FORCE_ROD_MARK];
export const rodState = item => {
  const f = item?.flags?.[NS]?.[FORCE_ROD_FLAG] ?? {};
  return { armed: !!f.armed, stored: Array.isArray(f.stored) ? f.stored : [] };
};

/** Сколько сил держит жезл: Best — 2, остальные — 1. */
export const rodCapacity = item => item?.system?.quality === "best" ? 2 : 1;

/** Жезл в руке у актора (при себе), «взведённый» и со свободным местом — для манифестации. */
export function armedForceRod(actor) {
  return [...(actor?.items ?? [])].find(i => isForceRod(i) && !i.system?.stored && rodState(i).armed
    && rodState(i).stored.length < rodCapacity(i)) ?? null;
}

/** Почему силу нельзя заключить ("" — можно). Best — только РАЗНЫЕ силы. */
export function rodStoreRefusal(item, { powerUuid = "", epr = 0 } = {}) {
  const st = rodState(item);
  if (st.stored.length >= rodCapacity(item)) return "жезл полон";
  if (item?.system?.quality === "poor" && (Number(epr) || 0) > FORCE_ROD_POOR_EPR_MAX) return `Poor.Q держит только силы с эPR ${FORCE_ROD_POOR_EPR_MAX} и меньше`;
  if (powerUuid && st.stored.some(s => s.powerUuid === powerUuid)) return "эта сила уже в жезле";
  return "";
}

/** Состояние после заключения силы (взвод снимается). */
export function rodStoreState(item, entry) {
  const st = rodState(item);
  return { armed: false, stored: [...st.stored, entry] };
}

/** Состояние после разряда/спуска i-й силы. */
export function rodRemoveState(item, idx) {
  const st = rodState(item);
  return { armed: st.armed, stored: st.stored.filter((_, i) => i !== idx) };
}

/** Разряжать может только зарядивший; чужой — только спустить. */
export const rodCanDischarge = (entry, actor) => !!entry && !!actor?.uuid && entry.psykerUuid === actor.uuid;

/** Параметры манифестации разряда — путь «без теста», как у Энунциации (sheets/tabs/psychic.mjs). */
export function rodDischargeOpts(entry) {
  const epr = Math.max(1, Number(entry?.epr) || 1);
  return {
    mPR: epr, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false, pushChoice: 1,
    damagePR: 0, rangePR: 0, profileIdx: entry?.profileIdx ?? -1, variantIdx: entry?.variantIdx ?? -1,
    freeAction: true, enunciation: { deg: Math.max(1, Number(entry?.deg) || 1), epr, label: "Психосиловой Жезл", rod: true }
  };
}
