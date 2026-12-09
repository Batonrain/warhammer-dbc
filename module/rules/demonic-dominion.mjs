// module/rules/demonic-dominion.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Демоническое Владычество (гл. VI «Ритуалы», стр. 393; core-8 п.1.4) и число
//  призванных (п.1.6) — чистые функции без Foundry.
//
//  Книга: «тест на W+0 vs W+0, получающий модификаторы как на ритуал призыва…
//  При победе ритуалиста он подчиняет демона на W.b ритуалиста дней… При победе
//  демона он не может быть подчинён этим ритуалистом в течение W.b+Inf.b демона
//  дней. Попытки подчинить демона рангом Герольда и выше, чей Inf выше Inf
//  ритуалиста, автоматически проваливаются». Чужой подчинённый демон получает
//  «Преимущество и бонус +10×Успехи» на все тесты против других попыток.
//  Массовое Владычество после Призыва Презреннейших/Воинства Богов — «штраф –5
//  за каждого демона после первого (–10 за высшего зверя или кавалерию, –25 за
//  колесницу)».
//
//  Флаги лежат на ДЕМОНЕ (его подчиняют, его и блокируют), простыми значениями —
//  чужого демона пишет ГМ через gm-relay, а тот пропускает только их:
//    dominionMaster / dominionMasterName / dominionUntil / dominionDeg — кто, до
//      какого момента (worldTime, секунды) и с какими Успехами его держит;
//    dominionBlock.<ключ ритуалиста> — до какого момента не поддаётся ему.
// ════════════════════════════════════════════════════════════════════════════

export const DOMINION_FLAGS = Object.freeze({
  master: "dominionMaster", name: "dominionMasterName", until: "dominionUntil", deg: "dominionDeg"
});
export const DOMINION_BLOCK_FLAG = "dominionBlock";
/** Ключ ритуалиста во флаге блокировки: uuid без точек (точка в пути флага — вложенность). */
export const blockKey = uuid => String(uuid || "").replace(/\./g, "_");
export const DAY_SECONDS = 86400;
const NS = "warhammer-dbc";

/** Ранги «Герольд и выше» (constants/demon-mechanics.mjs::DEMON_RANKS). */
export const HERALD_AND_ABOVE = ["herald", "greater", "prince", "lord"];

const chars = a => a?.system?.characteristics ?? {};
const total = (a, k) => Number(chars(a)?.[k]?.total) || 0;
const bonus = (a, k) => Number(chars(a)?.[k]?.bonus) || Math.floor(total(a, k) / 10);
const flag = (a, k) => a?.getFlag?.(NS, k) ?? a?.flags?.[NS]?.[k];

/** Автопровал: Герольд и выше с Inf больше, чем у ритуалиста. */
export function dominionAutoFail(ritualist, demon) {
  return HERALD_AND_ABOVE.includes(String(demon?.system?.rank || ""))
    && total(demon, "inf") > total(ritualist, "inf");
}

/** До какого момента демон не поддаётся этому ритуалисту (0 — не заблокирован). */
export function dominionBlockedUntil(ritualist, demon, now) {
  const until = Number(flag(demon, DOMINION_BLOCK_FLAG)?.[blockKey(ritualist?.uuid)]) || 0;
  return until > Number(now) ? until : 0;
}

/** Действующее Владычество над демоном (или null — свободен / срок вышел). */
export function activeDominion(demon, now) {
  const d = { masterUuid: flag(demon, DOMINION_FLAGS.master) || "", masterName: flag(demon, DOMINION_FLAGS.name) || "",
    until: Number(flag(demon, DOMINION_FLAGS.until)) || 0, deg: Number(flag(demon, DOMINION_FLAGS.deg)) || 0 };
  return d.masterUuid && d.until > Number(now) ? d : null;
}

/**
 * Подчинённый Владычеством демон «считается его подчинённым в расчёте
 * Командования» (стр. 394, 8-core п.4) — пока срок не вышел. true — демон
 * числится в сброде этого хозяина, но его Владычество уже не действует.
 */
export function dominionLapsedFor(doc, sourceUuid, now) {
  const master = flag(doc, DOMINION_FLAGS.master);
  if (!master || master !== sourceUuid) return false;
  return !activeDominion(doc, now);
}

/** Демон под ЧУЖИМ Владычеством: Преимущество и +10×Успехи прежнего хозяина. */
export function foreignDominionBonus(ritualist, demon, now) {
  const d = activeDominion(demon, now);
  if (!d || d.masterUuid === ritualist?.uuid) return null;
  return { advantage: true, bonus: 10 * (Number(d.deg) || 0), masterName: d.masterName || "" };
}

/** Штраф за одного демона массового Владычества: высший зверь/кавалерия −10, колесница −25, прочие −5. */
export function massDominionStep(demon) {
  if (demon?.type === "vehicle" || /колесниц|chariot/i.test(String(demon?.name || ""))) return 25;
  if (["greaterBeast"].includes(String(demon?.system?.rank || ""))) return 10;
  return 5;
}

/**
 * Штраф массового Владычества: «за каждого демона после первого». Первым
 * считается самый «дорогой» — так штраф минимален, и порядок токенов на
 * сцене не меняет результат.
 */
export function massDominionPenalty(demons = []) {
  const steps = demons.map(massDominionStep).sort((a, b) => b - a);
  return steps.slice(1).reduce((s, v) => s + v, 0);
}

/** Победа ритуалиста: срок W.b ритуалиста дней. Правка флагов демона (простые значения). */
export function dominionWinUpdate(ritualist, deg, now) {
  const p = `flags.${NS}.`;
  return {
    [p + DOMINION_FLAGS.master]: ritualist?.uuid || "",
    [p + DOMINION_FLAGS.name]: ritualist?.name || "",
    [p + DOMINION_FLAGS.until]: Number(now) + bonus(ritualist, "wp") * DAY_SECONDS,
    [p + DOMINION_FLAGS.deg]: Number(deg) || 0
  };
}

/** Поражение: правка флага блокировки демона против этого ритуалиста. */
export function dominionLossUpdate(ritualist, demon, now) {
  return { [`flags.${NS}.${DOMINION_BLOCK_FLAG}.${blockKey(ritualist?.uuid)}`]: dominionLossUntil(demon, now) };
}

/** Срок блокировки после победы демона: W.b+Inf.b демона дней. */
export function dominionLossUntil(demon, now) {
  return Number(now) + (bonus(demon, "wp") + bonus(demon, "inf")) * DAY_SECONDS;
}

// ── Число призванных (п.1.6) ──────────────────────────────────────────────

export const VILEST_RITUAL = "Summoning of the Vilest / Призыв Презреннейших";
export const HOST_RITUAL = "Summoning of the Host of the Gods / Призыв Воинства Богов";

/** Какой бюджет Успехов у ритуала: "vilest", "host" или "" (один демон). */
export function summonBudgetKind(item) {
  const n = String(item?.name || "");
  if (n === VILEST_RITUAL) return "vilest";
  if (n === HOST_RITUAL) return "host";
  return "";
}

/**
 * Сколько токенов одного демона ставить. Презреннейшие: «До Успехи низших
 * демонов». Воинство: «один низший демон за каждый Успех, или один высший
 * демонический зверь… за каждые полные 2 Успеха… 1 демоническая колесница за
 * каждые 5 Успехов. Весь отряд должен состоять из одного типа» — тип задаёт
 * названный демон. Не больше 20 токенов за раз (защита сцены).
 */
export function summonedCount(kind, successes, demon) {
  const s = Math.max(0, Number(successes) || 0);
  if (kind === "vilest") return Math.min(20, s);
  if (kind === "host") {
    const step = massDominionStep(demon);
    const per = step === 25 ? 5 : step === 10 ? 2 : 1;
    return Math.min(20, Math.floor(s / per));
  }
  return 1;
}

// ── Демон в оружии (стр. 429; core-8 п.3.6–3.7, 3.11) ─────────────────────
//  «Заключённый внутри демон получает штраф –5×Связывание на все встречные
//  тесты против владельца оружия». Подчинение: «тест Демонического Владычества
//  против демона внутри. При Успехе оружие подчиняется ему на W персонажа дней,
//  а при неудаче оно на этот же срок остаётся Непокорным. Если Владычество
//  набрало больше Успехов, чем 2×Inf.b демона, он Подчинён, пока оружие не
//  попытается захватить кто-то другой». Отпустить демона: «тест на
//  W–10×Связывание»; не желающий уйти демон — встречный W+0.
//  W демона в оружии — daemonWeapon.demonW, если её знали при вселении (демон-
//  актор: Ловушка Хазофета, Мимолётная Одержимость); 0 — неизвестна, тогда
//  10×W.b (старое оружие, Кузница по таблице формул; справка core-9).

export const WEAPON_DOMINION_FLAG = "weaponDominion";

/** W демона в оружии: точная demonW, а без неё — 10×W.b. */
export function weaponDemonW(dw) {
  const w = Number(dw?.demonW) || 0;
  return w > 0 ? w : 10 * (Number(dw?.demonWb) || 0);
}

/** Подпись к W демона на карточке: «(10×W.b)», если точной W нет. */
export const weaponDemonWNote = dw => ((Number(dw?.demonW) || 0) > 0 ? "" : " (10×W.b)");

/** Порог демона во встречном тесте против владельца: W − 5×Связывание. */
export function weaponDemonThreshold(dw) {
  return weaponDemonW(dw) - 5 * Math.max(0, Number(dw?.binding) || 0);
}

/**
 * Итог Подчинения демона в оружии. win — победил ли владелец во встречном тесте.
 * @returns {{subdued:boolean, permanent:boolean, until:number, ownerUuid:string}}
 */
export function weaponDominionResult({ win, ownerDeg = 0, owner, dw, now = 0 }) {
  const days = total(owner, "wp");
  const until = Number(now) + days * DAY_SECONDS;
  const infB = Math.floor((Number(dw?.demonInf) || 0) / 10);
  const permanent = !!win && Number(ownerDeg) > 2 * infB;
  return { subdued: !!win, permanent, until: permanent ? 0 : until, ownerUuid: owner?.uuid || "" };
}

/** Порог владельца на «отпустить демона»: W − 10×Связывание. */
export function weaponReleaseThreshold(owner, dw) {
  return total(owner, "wp") - 10 * Math.max(0, Number(dw?.binding) || 0);
}

/**
 * Непокорное оружие (стр. 429): «Раз в <20 + Связывание – W.b демона> часов демон
 * может попытаться провести одно из … действий», пока оружие в руках. Часы; не меньше 1.
 */
export function demonActionIntervalHours(dw) {
  return Math.max(1, 20 + Math.max(0, Number(dw?.binding) || 0) - Math.max(0, Number(dw?.demonWb) || 0));
}

/** Готов ли демон Непокорного оружия действовать: прошло ли интервал с последней попытки. */
export function demonActionReady(lastAt, now, dw) {
  if (lastAt == null) return true;
  return Number(now) - Number(lastAt) >= demonActionIntervalHours(dw) * 3600;
}

/** Истёк ли срок Подчинения (не навсегда): оружие снова Непокорно. */
export function subjugationExpired(flag, now) {
  return !!flag?.subdued && !flag.permanent && Number(flag.until) > 0 && Number(now) >= Number(flag.until);
}
