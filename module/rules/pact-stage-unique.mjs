// module/rules/pact-stage-unique.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Стадия Пакта берётся один раз (5-fedc, QA прогон 11): вторая копия Таланта
//  «Стадия Пакта N» (Вампир, Когитор, Мейстер…) удваивала Раны и Черты.
//  Стадии — ступени таблицы Пакта (стр. 157–163), а не повторяемые Таланты.
//  Чистая логика; читает перенос предмета на лист (sheets/actor-sheet.mjs).
// ════════════════════════════════════════════════════════════════════════════

const STAGE_RE = /pact stage|стадия пакта/i;

/** Талант — Стадия Пакта. */
export const isPactStage = item => item?.type === "talent" && STAGE_RE.test(String(item?.name ?? ""));

/** У актора уже есть эта Стадия (то же имя) — второй раз не брать. */
export function duplicatePactStage(actor, src) {
  if (!isPactStage(src)) return false;
  const name = String(src.name ?? "").trim().toLowerCase();
  return [...(actor?.items ?? [])].some(i => i !== src && i?.type === "talent" && String(i.name ?? "").trim().toLowerCase() === name);
}
