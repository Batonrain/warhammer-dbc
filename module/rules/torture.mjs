// module/rules/torture.mjs
//
// Пытка — общий диалог для всех (apps/torture.mjs, 3-dc87) и Талант «Мучитель»
// (Медик, medic.core.torturer). Книга: «Проводя пытки или ассистируя в них,
// персонаж может пройти тест Medicae−10 и при Успехе дать жертве −3×Успехи на
// её встречные тесты; при неудачном тесте пыток он не наносит урон жертве и не
// делает её непригодной для дальнейших пыток.»
//
// Чистая арифметика без Foundry. Файл НЕ импортирует ничего.

/** Штраф жертве за каждый Успех теста Мучителя. */
export const TORTURER_PENALTY_PER_SUCCESS = -3;
/** Штраф теста Мучителя по книге. */
export const TORTURER_TEST_MOD = -10;

/** Успехи теста d100: 0 при провале, иначе целых десятков запаса + 1. */
export function testSuccesses(rv, threshold) {
  if (!(Number(rv) <= Number(threshold))) return 0;
  return Math.floor((Number(threshold) - Number(rv)) / 10) + 1;
}

/** Штраф встречному тесту жертвы: −3 за каждый Успех Мучителя. */
export function torturerVictimPenalty(successes) {
  const n = Math.max(0, Math.trunc(Number(successes) || 0));
  return n ? TORTURER_PENALTY_PER_SUCCESS * n : 0; // без -0
}

/** Предел теста Мучителя: Medicae−10 (нет Навыка — Int−20, как у нетренированного). */
export function torturerThreshold(holder, extra = 0) {
  const medicae = Number(holder?.system?.skills?.medicae?.total);
  const base = Number.isFinite(medicae)
    ? medicae
    : (Number(holder?.system?.characteristics?.int?.total) || 20) - 20;
  return base + TORTURER_TEST_MOD + (Number(extra) || 0);
}

// ── Пыточные Инструменты (core стр. 261; справка «Инструменты» раздел 2) ──────
// «Персонаж, имеющий Навык Interrogate, изученный хотя бы на +0, получает +20 на
// тесты пыток и уменьшает урон от проваленного теста до 1d5–1». Poor.Q — «только
// +10 и не уменьшает урон»; Good.Q — «+1d5 Успехов в случае Успеха пытки и штраф
// –50 на тесты Deceive жертвы, если та пытается придумать ответ, которого не
// знает»; Best.Q — как Good.Q, тест не дольше часа.

/** Инструменты пытающего (флаг tortureTools, Interrogate не ниже +0) или null. */
export function tortureToolsOf(actor, isActive = () => true) {
  const rank = actor?.system?.skills?.interrogate?.rank ?? "untrained";
  if (!rank || rank === "untrained") return null;
  return [...(actor?.items ?? [])].find(i => i?.flags?.["warhammer-dbc"]?.tortureTools && isActive(i)) ?? null;
}

/** Что дают Инструменты: бонус к тесту, формула урона провала, доп. Успехи при успехе. */
export function tortureToolsEffect(item) {
  if (!item) return { bonus: 0, botch: "1d10", extraSuccesses: "" };
  const q = item.system?.quality;
  return {
    bonus: q === "poor" ? 10 : 20,
    botch: q === "poor" ? "1d10" : "1d5-1",
    extraSuccesses: q === "good" || q === "best" ? "1d5" : ""
  };
}

// ── Камера Депривации (core стр. 261; справка «Инструменты» раздел 2) ─────────
// «В этот массивный высокотехнологичный саркофаг можно поместить существо
// Размером до 1 … Существо в камере Беспомощно … Это устройство позволяет
// пытать персонажей с Меткой Слаанеш или Темных Эльдар, несмотря на их
// иммунитет к обычным пыткам. Пытка сенсорной депривацией занимает в 10 раз
// больше времени, чем обычно, но неудачные тесты пыток не наносят урона, а
// только зря тратят время.» Иммунитет Метки Слаанеш (и рас с той же
// возможностью defence.tortureImmune) Камера снимает; Не Чувствует Боли —
// мутация, книга её не называет — остаётся.

export const CHAMBER_MAX_SIZE = 1;

/** Камера Депривации пытающего (флаг deprivationChamber) или null. */
export function deprivationChamberOf(actor, isActive = () => true) {
  return [...(actor?.items ?? [])].find(i => i?.flags?.["warhammer-dbc"]?.deprivationChamber && isActive(i)) ?? null;
}

/** Помещается ли жертва в Камеру: Размер до 1. */
export function fitsDeprivationChamber(size) {
  return (Number(size) || 0) <= CHAMBER_MAX_SIZE;
}

/**
 * Иммунна ли жертва к этой пытке. feelsNoPain — мутация, tortureImmune —
 * Метка Слаанеш и похожие; Камера снимает только второе.
 */
export function tortureBlocked({ feelsNoPain = false, tortureImmune = false } = {}, { chamber = false } = {}) {
  return !!feelsNoPain || (!!tortureImmune && !chamber);
}
