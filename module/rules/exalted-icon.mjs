// module/rules/exalted-icon.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Возвышенная Икона (core стр. 262, «Инструменты», мистические) — чистые правила.
//  «Считается как Икона Хаоса, посвященная одному из Богов, но кроме обычных
//  эффектов, если ее несет персонаж, имеющий Покровительство соответствующего
//  бога, она дает ему и всем другим персонажам с тем же покровительством в его
//  поле зрения и командном присутствии или командном присутствии его командира
//  (если он тоже разделяет покровительство этого бога) следующие эффекты:
//  Слаанеш – перебрасывать проваленные тесты на W, кроме тестов на сопротивление
//    командованию и соблазнам; уменьшает непоглощенный урон на 1 до минимума в 1.
//  Нургл – перебрасывать проваленные тесты на Т и в начале каждого Хода проходить
//    тест на Т+0 (без переброса), чтобы восстановить 1 Рану, но не выше половины
//    максимальных Ран (окр.▼).
//  Кхорн – перебрасывать проваленные тесты на S, входить в Ярость за свободное
//    действие и несколько раз за один бой; +1 к урону в рукопашной в Ярости.
//  Тзинч – первая попавшая атака командира или выбранного им подчиненного
//    чемпиона наносит дополнительное попадание 1d5 + <подчиненные в командном
//    присутствии> E Dmg, Pen 0, Warp Weapon. Этого попадания невозможно Избегать.»
//
//  Бог иконы — flags.warhammer-dbc.exaltedIconGod (кнопка «посвятить» на
//  предмете); не задан — Бог Покровительства несущего [допущение].
//  «Несёт» — икона в руке (flags.heldHand, как у Иконы Хаоса).
//  Переброс — режим «лучший из двух» (rollMode keepBest), как у остальных
//  перебросов системы; исключения Слаанеш (командование, соблазны) — в подписи,
//  выбор за игроком в окне броска.
//
//  Чистый модуль: геометрия (поле зрения) и состав Присутствия приходят
//  готовыми от combat/exalted-icon.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { sameCommandPresence } from "./angel-hunters.mjs";

const NS = "warhammer-dbc";
export const EXALTED_ICON_FLAG = "exaltedIcon";
export const EXALTED_ICON_GOD_FLAG = "exaltedIconGod";
export const ICON_GODS = ["khorne", "nurgle", "slaanesh", "tzeentch"];
export const ICON_GOD_LABELS = { khorne: "Кхорн", nurgle: "Нургл", slaanesh: "Слаанеш", tzeentch: "Тзинч" };
/** Тзинч: варп-пламя — 1d5 + подчинённые, E, Pen 0, Warp Weapon. */
export const TZEENTCH_FLAME_DIE = "1d5";
export const TZEENTCH_USED_FLAG = "exaltedIconTzeentch";
/** Тзинч (М2А): кого командир выбрал носителем пламени — флаг командира { uuid }. */
export const TZEENTCH_BEARER_FLAG = "tzeentchFlameBearer";

/**
 * Дар Бога у актора для потребителей, которым геометрия не по карману (Ярость, урон, атака):
 * решатель ставит combat/exalted-icon.mjs при загрузке; без него (тесты, нет сцены) — "".
 */
let giftResolver = () => "";
export function setExaltedIconGiftResolver(fn) { giftResolver = typeof fn === "function" ? fn : () => ""; }
export function exaltedIconGiftOf(actor) {
  try { return giftResolver(actor) || ""; } catch { return ""; }
}

const patronOf = actor => {
  const sys = actor?.system ?? {};
  return String(sys.allegiance ?? (sys.alignment === "heretic" ? sys.patronGod : "") ?? "").trim();
};

/** Возвышенная Икона в руке. */
export function heldExaltedIcon(actor) {
  return [...(actor?.items ?? [])].find(i => i?.flags?.[NS]?.[EXALTED_ICON_FLAG] && i?.flags?.[NS]?.heldHand) ?? null;
}

/** Бог иконы: посвящение на предмете, иначе Покровитель несущего; не из четырёх — "". */
export function exaltedIconGod(item, bearer) {
  const set = item?.flags?.[NS]?.[EXALTED_ICON_GOD_FLAG];
  if (ICON_GODS.includes(set)) return set;
  const p = patronOf(bearer);
  return ICON_GODS.includes(p) ? p : "";
}

/**
 * Дар какого Бога получает актор ("" — никакого).
 * @param {{actor:object, info:object}} recipient  info — {uuid, squadId, commandedBy}
 * @param {Array<{actor:object, info:object, sees:boolean, commander?:{actor:object, info:object}|null}>} bearers
 *   несущие иконы в руке на сцене; sees — видит ли несущий получателя.
 */
export function exaltedIconGiftGod(recipient, bearers = []) {
  const mine = patronOf(recipient?.actor);
  if (!ICON_GODS.includes(mine)) return "";
  for (const b of bearers) {
    const icon = heldExaltedIcon(b?.actor);
    const god = icon ? exaltedIconGod(icon, b.actor) : "";
    if (!god || god !== mine || patronOf(b.actor) !== god) continue;
    if (b.actor === recipient.actor || (b.info?.uuid && b.info.uuid === recipient.info?.uuid)) return god;
    if (b.sees && sameCommandPresence(b.info, recipient.info)) return god;
    const c = b.commander;
    if (c?.actor && patronOf(c.actor) === god && sameCommandPresence(c.info, recipient.info)) return god;
  }
  return "";
}

/** Правила дара: перебросы по Богу. */
export function exaltedIconRules(god) {
  const char = { slaanesh: "wp", nurgle: "t", khorne: "s" }[god];
  if (!char) return [];
  const name = { wp: "W", t: "T", s: "S" }[char];
  const label = `Возвышенная Икона (${ICON_GOD_LABELS[god]}): переброс проваленного теста ${name}`
    + (god === "slaanesh" ? " — кроме сопротивления командованию и соблазнам" : "");
  return [{ id: `tool.exaltedIcon.${god}`, label, when: {},
    effects: [{ kind: "rollMode", target: `basedon:${char}`, mode: "keepBest", rolls: 2, label }] }];
}

/** Слаанеш: непоглощённый урон −1, но не ниже 1 (0 остаётся 0). */
export function slaaneshIconSoak(net) {
  const n = Number(net) || 0;
  return n > 1 ? n - 1 : n;
}

/** Нургл: тест в начале Хода нужен, если Раны ниже половины максимума (окр.▼). */
export function nurgleIconHealCap(actor) {
  return Math.floor((Number(actor?.system?.wounds?.max) || 0) / 2);
}
export function nurgleIconHealNeeded(actor) {
  return (Number(actor?.system?.wounds?.value) || 0) < nurgleIconHealCap(actor);
}

/** Кхорн: +1 к урону в рукопашной в Ярости. */
export function khorneIconMeleeBonus(god, actor, isMelee) {
  return god === "khorne" && isMelee && actor?.system?.inRage ? 1 : 0;
}

/**
 * Тзинч: доступно ли варп-пламя этой атаке (М2А, Сергей 26.12): одно пламя за бой на группу
 * командира; несёт выбранный им (bearerUuid), по умолчанию сам командир.
 */
export function tzeentchFlameEligible(god, actor, { commanderUuid = "", bearerUuid = "", firstAvailable = true } = {}) {
  if (god !== "tzeentch" || !firstAvailable || !actor?.uuid || !commanderUuid) return false;
  return actor.uuid === (bearerUuid || commanderUuid);
}

/** Строки окна выбора носителя (templates/apps/icon-flame-pick.hbs): командир и его чемпионы, отмечен выбранный. */
export function tzeentchFlameBearers(commander, subordinates = [], bearerUuid = "") {
  const list = [{ actor: commander, role: "командир" },
    ...subordinates.filter(a => a && !a.system?.rankAndFile).map(a => ({ actor: a, role: "чемпион" }))];
  const chosen = list.some(x => x.actor.uuid === bearerUuid) ? bearerUuid : commander.uuid;
  return list.map(({ actor, role }) => ({ uuid: actor.uuid, name: actor.name, img: actor.img ?? "", role, checked: actor.uuid === chosen }));
}