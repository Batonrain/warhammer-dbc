// module/rules/body-gear.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Снаряжение «тело и урон» (core стр. 243; справка Аудита «Снаряжение» С-3б) —
//  чистые решения; запись в акторов и карточки — combat/body-gear.mjs.
//
//  Власяницы Переноса (флаг cilice): «Когда обе рубашки носят живые существа,
//    имеющие души, когда один из них получает непоглощённый урон от
//    Варп-Оружия или Выжигания Души, вместо этого этот урон получает носитель
//    другой власяницы». Poor — с отдающего половина, второй всё равно полный;
//    Good — только с одной на другую (флаг ciliceDirection: "send"/"receive");
//    Best — как Good, принимающий уменьшает урон на 2×W.b. Пара — два носителя
//    с одинаковым ciliceLink (пусто у обоих — тоже пара).
//  Терновое Сердце (флаг thornHeart): Кхорн — умирает (при надевании, за
//    столом); выжившему — «каждый раз, когда он получает непоглощённый урон,
//    +6 к А до конца боя или сцены»; Слаанеш — «уменьшает первый непоглощённый
//    урон за бой на 1, второй — на 2 … но до минимума в 1». Good — урон от
//    Кхорнита считается дважды (и для А, и для уменьшения); Best — ещё и
//    восстанавливает 1 потраченную Реакцию.
//  Хватка Ястреба (флаг falconGrip, рука — falconHand): оружию в этой руке
//    Reinforced; Poor — −10 к WS/BS этой рукой; Good/Best — Power Field,
//    ломающее оружие на 1–40 (rules/weapon-mod-fumble.mjs::powerFieldChance).
//  Серебряные Клыки (флаг silverFangs): укус нанёс урон — +1d5+1 Ран кусающему,
//    жертва W+0 или Беспомощна на Провалы Раундов.
// ════════════════════════════════════════════════════════════════════════════

import { actorPatronKey } from "./talent-targets.mjs";

const NS = "warhammer-dbc";
const findFlagged = (actor, key, isActive) => [...(actor?.items ?? [])].find(i => i?.flags?.[NS]?.[key] && isActive(i)) ?? null;

// ── Власяницы Переноса ─────────────────────────────────────────────────────
export function ciliceOf(actor, isActive = () => true) {
  return findFlagged(actor, "cilice", isActive);
}

const linkOf = item => String(item?.flags?.[NS]?.ciliceLink ?? "");
const dirOf = item => String(item?.flags?.[NS]?.ciliceDirection ?? "");
const oneWay = item => ["good", "best"].includes(item?.system?.quality);

/**
 * Второй носитель пары для урона по actor (null — переносить некуда).
 * candidates — акторы мира и сцены; живой и с душой решает isAliveSouled.
 */
export function cilicePartner(actor, candidates = [], { isActive = () => true, isAliveSouled = () => true } = {}) {
  const mine = ciliceOf(actor, isActive);
  if (!mine || !isAliveSouled(actor)) return null;
  if (oneWay(mine) && dirOf(mine) === "receive") return null;
  for (const b of candidates) {
    // Тот же персонаж под другим адресом (токен и его актор) — не пара.
    if (!b || b === actor || (b.uuid && b.uuid === actor.uuid) || (b.id && b.id === actor.id)) continue;
    const theirs = ciliceOf(b, isActive);
    if (!theirs || linkOf(theirs) !== linkOf(mine) || !isAliveSouled(b)) continue;
    if (oneWay(mine) && dirOf(theirs) === "send") continue;
    return { actor: b, item: theirs, mine };
  }
  return null;
}

/** Раздел непоглощённого урона: { own, partner } (Poor — отдающему половина). */
export function ciliceShare(net, mine) {
  const n = Math.max(0, Number(net) || 0);
  return mine?.system?.quality === "poor" ? { own: Math.ceil(n / 2), partner: n } : { own: 0, partner: n };
}

/** Урон, доходящий до принимающего (Best — −2×W.b, не ниже 0). */
export function ciliceReceived(n, theirs, wb) {
  const v = Math.max(0, Number(n) || 0);
  return theirs?.system?.quality === "best" ? Math.max(0, v - 2 * (Number(wb) || 0)) : v;
}

// ── Терновое Сердце ────────────────────────────────────────────────────────
export const THORN_HEART_A = 6;
export const THORN_HEART_EFFECT_FLAG = "thornHeartA";

/** Сердце у выжившего (не кхорнита). */
export function thornHeartOf(actor, isActive = () => true) {
  if (actorPatronKey(actor) === "khorne") return null;
  return findFlagged(actor, "thornHeart", isActive);
}

/** Вес попадания: Good/Best — урон от Кхорнита считается дважды. */
export function thornHeartWeight(item, attacker) {
  return ["good", "best"].includes(item?.system?.quality) && actorPatronKey(attacker) === "khorne" ? 2 : 1;
}

/**
 * Слаанешит: k-й непоглощённый урон за бой уменьшается на k (минимум 1).
 * count — сколько уже было (с весом), возвращает урон этого попадания.
 */
export function thornHeartReduce(net, count, actor) {
  const n = Number(net) || 0;
  if (n <= 0 || actorPatronKey(actor) !== "slaanesh") return n;
  return Math.max(1, n - ((Number(count) || 0) + 1));
}

// ── Хватка Ястреба ─────────────────────────────────────────────────────────
export const FALCON_FIELD_CHANCE = 40;

/** Перстни на руке, в которой это оружие (null — нет). */
export function falconGripFor(actor, weapon, { isActive = () => true, handOf = () => null } = {}) {
  const grip = findFlagged(actor, "falconGrip", isActive);
  if (!grip || !weapon) return null;
  const hand = grip.flags?.[NS]?.falconHand || "right";
  // Рука оружия не отмечена (по умолчанию её нет, ставится в HUD) — считаем правой, основной (ревью #24).
  return (handOf(weapon) || "right") === hand ? grip : null;
}

// ── Серебряные Клыки ───────────────────────────────────────────────────────
export const SILVER_FANGS_HEAL = "1d5+1";

/** Оружие — укус Серебряных Клыков (интегральная атака предмета). */
export function isSilverFangsBite(weapon) {
  return /silver fangs|серебряные клыки/i.test(String(weapon?.name ?? ""));
}

// ── Гравишют ───────────────────────────────────────────────────────────────
//  «Позволяет безопасно приземлиться при падении с любой высоты тестом на
//  Operate (Aeronautica)+30. Даже в случае провала уменьшает эффективную высоту
//  падения до «Провалы» метров и позволяет Сгруппироваться». Poor — «при любой
//  активации бросьте 1d10 — на 1 гравишют не срабатывает»; Good/Best — +10.
export const GRAVCHUTE_TEST_MOD = 30;

/** Надетый Гравишют (null — нет). */
export function gravchuteOf(actor, isActive = () => true) {
  return findFlagged(actor, "gravchute", isActive);
}

/** Модификатор теста посадки: +30, Good/Best +40. */
export function gravchuteMod(item) {
  return GRAVCHUTE_TEST_MOD + (["good", "best"].includes(item?.system?.quality) ? 10 : 0);
}

/** Высота после провала: не больше Провалов. */
export function gravchuteFailHeight(height, failures) {
  return Math.min(Math.max(0, Number(height) || 0), Math.max(0, Number(failures) || 0));
}

// ── Кошмарный Хор ──────────────────────────────────────────────────────────
//  «Если его носит персонаж с Покровительством Слаанеш … Когда он убивает
//  другого персонажа, имеющего душу, Кошмарный Хор поглощает осколки его души
//  … и может хранить до 6 осколков». Good — «жертвы, умершие, когда они были в
//  Шоке, Подавлении или панике от горения, дают 2 осколка вместо 1».
export const CHOIR_MAX_SOULS = 6;
export const CHOIR_SOULS_FLAG = "choirSouls";

/** Хор слаанешита (null — нет или не слаанешит). */
export function choirOf(actor, isActive = () => true) {
  if (actorPatronKey(actor) !== "slaanesh") return null;
  return findFlagged(actor, "nightmareChoir", isActive);
}

/** Осколков в Хоре. */
export function choirSouls(item) {
  return Math.max(0, Number(item?.flags?.[NS]?.[CHOIR_SOULS_FLAG]) || 0);
}

/** Осколков за убийство: 1; Good/Best — 2 за жертву в Шоке, Подавлении (pinned) или Горящую. */
export function choirSoulGain(item, { shocked = false, pinned = false, burning = false } = {}) {
  return ["good", "best"].includes(item?.system?.quality) && (shocked || pinned || burning) ? 2 : 1;
}
