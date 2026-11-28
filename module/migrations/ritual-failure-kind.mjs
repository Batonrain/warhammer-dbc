// module/migrations/ritual-failure-kind.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Вид Цены Ошибки у ритуалов, уже лежащих на листах (core-8 п.1.1).
//
//  ЧТО СЛУЧИЛОСЬ. В компендиуме у всех 140 ритуалов проставлено новое поле
//  system.failureKind — какой таблицей кончается провал по книге (у 81 ритуала
//  это не то, что выводилось из движкового типа). Копии на акторах — снимки
//  старого предмета: поле пустое, и провал по-прежнему шёл бы по типу (Ритуал
//  Ищейки бросал бы Отвращение вместо Феномена). Четырём ритуалам книга не
//  даёт надбавки «+N за Провал» (Окно в Будущее, Третий Глаз Рау'Кереса, Ритуал
//  Переполнения, Ритуал Цепных Псов) — у копий осталось умолчание +5.
//
//  ЧТО ДЕЛАЕТ. Копии с пустым видом получают вид из компендиума (сперва по
//  _stats.compendiumSource, затем по имени), а надбавку — из компендиума, если
//  у копии стоит умолчание 5 (ручную правку ГМа не трогаем). ИДЕМПОТЕНТНА:
//  копия с непустым видом не трогается. Не найденные в компендиуме (свои
//  ритуалы ГМа) остаются как есть — «по типу», как раньше.
// ════════════════════════════════════════════════════════════════════════════

import { deltaOwnedItems, unlinkedTokens } from "./unlinked-tokens.mjs";

/** Правка одной копии ритуала или null. Чистая — для теста. */
export function ritualFailureKindUpdate(item, byUuid, byName) {
  if (item?.type !== "ritual" || item.system?.failureKind) return null;
  const src = item._stats?.compendiumSource || item.flags?.core?.sourceId;
  const doc = (src && byUuid.get(src)) || byName.get(item.name) || null;
  const kind = doc?.system?.failureKind;
  if (!kind) return null;
  const upd = { _id: item.id, "system.failureKind": kind };
  const own = Number(item.system?.aversionPerFail);
  const book = Number(doc.system?.aversionPerFail);
  if (own === 5 && Number.isFinite(book) && book !== 5) upd["system.aversionPerFail"] = book;
  return upd;
}

async function migrateOne(owner, items, byUuid, byName) {
  const updates = [...(items ?? [])].map(i => ritualFailureKindUpdate(i, byUuid, byName)).filter(Boolean);
  if (!updates.length) return 0;
  if (owner) await owner.updateEmbeddedDocuments("Item", updates);
  else for (const { _id, ...rest } of updates) await game.items.get(_id)?.update(rest);
  return updates.length;
}

export async function migrateRitualFailureKind({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) { ui.notifications?.warn("Цена Ошибки ритуалов: только для ГМа."); return; }
  const pack = game.packs?.get("warhammer-dbc.rituals");
  const docs = pack ? await pack.getDocuments() : [];
  const byUuid = new Map(docs.map(d => [d.uuid, d]));
  const byName = new Map(docs.map(d => [d.name, d]));
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Цена Ошибки ритуалов: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) {
    await guarded("предметы мира", () => migrateOne(null, game.items, byUuid, byName));
    for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateOne(actor, actor.items, byUuid, byName));
  }
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) {
    await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOne(actor, deltaOwnedItems(tokenDoc), byUuid, byName));
  }
  const msg = `Цена Ошибки ритуалов: вид по книге проставлен у ${fixed} ритуалов${failed ? `; ${failed} пропущено из-за ошибок — повторится при следующей загрузке мира` : ""}.`;
  console[failed ? "warn" : "log"]("Warhammer DBC |", msg);
  if (fixed || failed) ui.notifications?.[failed ? "warn" : "info"]("Warhammer DBC: " + msg);
  return { fixed, failed };
}
