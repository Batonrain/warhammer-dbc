// module/rules/psyker.mjs
//
// Базовый Пси-Рейтинг из Таланта «Psy Rating / Пси-Рейтинг» — без Foundry,
// принимает массив предметов актора (duck typing, как у armorAgilityCap).

import { itemHasName } from "./predicates.mjs";
import { isImplantActive } from "./item-gates.mjs";
import { qualityInfo } from "../constants/quality.mjs";

/**
 * Базовый PR по Таланту на акторе, либо null, если Таланта нет — тогда
 * вызывающий не трогает хранимое system.psyker.rating (бестиарий/NPC задают
 * его статблоком, без предмета).
 *
 * Суммируется по ВСЕМ совпавшим предметам, а не берётся с одного: старые
 * персонажи брали Талант несколько раз отдельными предметами (книжное «за
 * каждое взятие +1 PR», hasRating тогда не было и rating=0 по умолчанию),
 * новые — одним предметом с полем Рейтинг (hasRating, как у Enemy (X)).
 * Math.max(rating, 1) на каждый предмет читает оба варианта одинаково верно,
 * не требуя миграции старых листов.
 */
/**
 * Миньон с Чертой «Psyker / Псайкер» (комплексная Черта Миньона, «Даёт Psyker
 * (PR 1)») — псайкер, хотя флаг system.isPsyker ему никто не ставил
 * (dbc-114/55-15, 13.11.2026). Только Миньоны: у персонажей и рас флаг ведёт
 * чарген, а Метка Тзинча выдаёт ту же Черту и не должна делать «был псайкером».
 */
export function minionHasPsykerTrait(actor) {
  if (actor?.type !== "minion") return false;
  return [...(actor.items ?? [])].some(i => i?.type === "trait" && (itemHasName(i, "Psyker") || itemHasName(i, "Псайкер")));
}

export function psyRatingFromTalents(items) {
  const matches = [...(items ?? [])].filter(i => i?.type === "talent" && itemHasName(i, "Psy Rating"));
  if (!matches.length) return null;
  return matches.reduce((sum, i) => sum + Math.max(1, i.system?.rating || 0), 0);
}

/**
 * Прибавки к эPR психосил ОПРЕДЕЛЁННЫХ дисциплин (system.discipline силы).
 * Verminous Conduit / Паразитический Проводник (Король Червей): «Получает +1 к
 * эPR психосил Нургла и Биомантии». Действует в любом режиме манифестации,
 * складывается с остальными прибавками. Опознание — по имени Черты.
 */
export const DISCIPLINE_EPR_SOURCES = Object.freeze([
  { names: ["Verminous Conduit", "Паразитический Проводник"], types: ["trait"],
    label: "Паразитический Проводник", disciplines: ["nurgle", "biomancy"], bonus: 1 }
]);

/** Прибавка к эPR этой силы от Черт/Талантов по дисциплине: {bonus, labels}. */
export function disciplineEprBonus(actor, power) {
  const disc = String(power?.system?.discipline ?? "");
  let bonus = 0; const labels = [];
  if (!disc) return { bonus, labels };
  for (const src of DISCIPLINE_EPR_SOURCES) {
    if (!src.disciplines.includes(disc)) continue;
    const has = (actor?.items ?? []).some(i => src.types.includes(i?.type) && src.names.some(n => itemHasName(i, n)));
    if (has) { bonus += src.bonus; labels.push(`${src.label} +${src.bonus}`); }
  }
  return { bonus, labels };
}

/**
 * Из чего сложился бPR — для справки на «Мистике». Остаток между суммой и итогом
 * дали эффекты (их имена) либо пределы: Тёмные Искусства, Поксус, Стадия Вампира.
 * @returns {Array<{label: string, value: number}>}
 */
export function psyRatingParts({ talent, chains = 0, rating = 0, effects = [] }) {
  if (talent === null || talent === undefined) return [{ label: "Вписан вручную", value: rating }];
  const parts = [{ label: "Талант Psy Rating", value: talent }];
  if (chains) parts.push({ label: "Порванные Цепи", value: chains });
  const rest = rating - talent - chains;
  if (rest) parts.push({ label: effects.length ? effects.join(", ") : "предел или Черта", value: rest });
  return parts;
}

/**
 * Psi-Amplifier / Пси-Усилитель (биоимплант Друкхари, «Ответвления», pdf 189):
 * «+1 эPR … +15 к варп-феноменам и +5 к варп-прорывам». Качество меняет все три
 * числа: Poor.Q — без эPR, +20/+10; Good.Q — +10 и без Прорывов; Best.Q — без
 * дефекта. Действует только установленный имплант.
 *
 * Выборы Best.Q: «Чистый канал» — +2 эPR вместо +1; «Успокаивающий резонанс» —
 * −10 к Феноменам и Прорывам; «Пси-фильтр» — +20 к своим тестам против Феноменов
 * и Прорывов, которые вызвал сам (combat/psy-phen-fx.mjs); «Скрытый резонанс» —
 * тест W−30 перед манифестацией скрывает её следы (sheets/tabs/psychic.mjs).
 */
const PSI_AMPLIFIER = Object.freeze({
  poor:   { epr: 0, phen: 20, peril: 10 },
  common: { epr: 1, phen: 15, peril: 5 },
  good:   { epr: 1, phen: 10, peril: 0 },
  best:   { epr: 1, phen: 0,  peril: 0 }
});

/** Эфирные Жилы (core стр. 268): установленный имплант. */
export function aetherVeinsActive(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "implant" && itemHasName(i, "Aether Veins") && isImplantActive(i));
}

/**
 * Эфирные Жилы: «может поддерживать одну психосилу без штрафа к тPR». Игрок выбрал бы самую дорогую —
 * прощается наибольшая стоимость поддержания среди поддерживаемых сил (0 — нет импланта или поддержания).
 */
export function aetherVeinsSustainRelief(actor) {
  if (!aetherVeinsActive(actor)) return 0;
  let best = 0;
  for (const p of actor?.items ?? []) {
    if (p?.type === "psychicPower" && p.system?.isSustained) best = Math.max(best, Number(p.system?.sustainCost ?? 1) || 0);
  }
  return best;
}

/** Вклад Пси-Усилителя: { epr, phen, peril, filter, hidden, label } (нет импланта — нули). */
export function psiAmplifier(actor) {
  const item = [...(actor?.items ?? [])].find(i => i?.type === "implant" && itemHasName(i, "Psi-Amplifier") && isImplantActive(i));
  if (!item) return { epr: 0, phen: 0, peril: 0, filter: 0, hidden: false, label: "" };
  const { key, abbr } = qualityInfo(item.system?.quality);
  const nums = { ...(PSI_AMPLIFIER[key] ?? PSI_AMPLIFIER.best) };
  const chosen = label => key === "best" && (item.system?.chosenEffects ?? []).some(e => e?.label === label);
  if (chosen("Чистый канал")) nums.epr = 2;   // «бонус к эPR становится +2» — не складывается
  if (chosen("Успокаивающий резонанс")) Object.assign(nums, { phen: -10, peril: -10 });
  return { ...nums, filter: chosen("Пси-фильтр") ? 20 : 0, hidden: chosen("Скрытый резонанс"), label: `Пси-Усилитель (${abbr})` };
}

/** Число со знаком: прибавка импланта бывает и отрицательной. */
export const signedMod = n => n < 0 ? `−${-n}` : `+${n}`;

/** Child of the Warp / Дитя Варпа: «+1 PR при Усиленной манифестации». */
export const CHILD_OF_THE_WARP_PUSH_BONUS = 1;

/**
 * Таланты, меняющие расчёт эPR манифестации (Sahara 3-28): Restraint /
 * Сдержанность (Безопасный режим) и Child of the Warp / Дитя Варпа (Усиленный).
 * Опознаются по имени (долг wdbc-iadw) — имена литералами в вызове itemHasName,
 * так их находит tools/capability-reachability.mjs.
 */
export function manifestEprFlags(actor) {
  let restraint = false, childOfWarp = false;
  for (const i of actor?.items ?? []) {
    if (i?.type !== "talent") continue;
    if (itemHasName(i, "Restraint") || itemHasName(i, "Сдержанность")) restraint = true;
    if (itemHasName(i, "Child of the Warp") || itemHasName(i, "Дитя Варпа")) childOfWarp = true;
  }
  return { restraint, childOfWarp };
}

/**
 * эПР Безопасного режима: ½ mPR с округлением вверх, а у носителя Сдержанности —
 * mPR−3 («как тПР−3 вместо ½тПР как обычно»). Берётся БОЛЬШЕЕ из двух: для PR 7+,
 * которым Талант доступен, mPR−3 не меньше половины, но манифестировать можно
 * и силой меньшего mPR — там «вместо» буквально ухудшило бы эПР, чего книга
 * явно не хочет.
 */
export function safeModeEpr(mPR, { restraint = false } = {}) {
  const half = Math.ceil(mPR / 2);
  return restraint ? Math.max(half, mPR - 3) : half;
}

/**
 * Был ли актор псайкером ДО предмета-источника (task-0469-bc1b, Метка Тзинча:
 * «связанный, если персонаж не был псайкером до этого»): стоит «Пси-Пробуждение»
 * (`system.isPsyker`) либо есть Трейт Psyker, выданный НЕ этим источником.
 *
 * Трейт, выданный самой Меткой, не считается — иначе вопрос «был ли» отвечал бы
 * «да» всякий раз, когда запись Метки отработала позже её же выдачи Трейта.
 * Выданные предметы несут `flags.warhammer-dbc.grantedByItem` = id источника
 * (apps/mechanics.mjs). Без Foundry: duck typing по `actor.items`.
 */
export function wasPsykerBefore(actor, sourceItem) {
  if (actor?.system?.isPsyker) return true;
  const sourceId = sourceItem?.id;
  return [...(actor?.items ?? [])].some(i =>
    i?.type === "trait" && itemHasName(i, "Psyker")
    && i.id !== sourceId
    && (!sourceId || i.flags?.["warhammer-dbc"]?.grantedByItem !== sourceId));
}

/**
 * Патч актора для Метки Тзинча: новый псайкер становится Связанным; тот, кто
 * уже был псайкером, остаётся каким был (Несвязанный не переписывается).
 * null — писать нечего. Разовую запись `system.psyker.class` потом не откатывает
 * ничто (в отличие от возможности `psyker.alwaysBound`, final-pools.mjs, которая
 * форсирует класс каждый пересчёт): Природа Дара остаётся обычным полем листа.
 */
export function tzeentchMarkBindUpdate(actor, sourceItem) {
  if (!actor?.system?.psyker) return null;
  if (wasPsykerBefore(actor, sourceItem)) return null;
  if (actor.system.psyker.class === "bound") return null;
  return { "system.psyker.class": "bound" };
}

/** Числа вместо PR в строке урона психосилы: «½PR(окр.▲)» — половина вверх, «бPR» — базовый рейтинг. */
export function psyDamagePR(damage, pr, basePR = 0) {
  return String(damage ?? "")
    .replace(/½PR(?:\(окр\.▲\))?/g, String(Math.ceil(pr / 2)))
    .replace(/бPR/g, String(basePR))
    .replace(/PR(?=d\d)/g, String(pr))
    .replace(/\bPR\b/gi, String(pr));
}
