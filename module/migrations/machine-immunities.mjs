// module/migrations/machine-immunities.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Иммунитеты тела у уже выданных копий Черты «Machine / Машина (X)» (ревью
//  01.12 п.3). Книга (core стр. 108): «иммунен к эффектам вакуума, удушья,
//  экстремальной температуры, болезней и ядов (а также стимуляторов и
//  лекарств)». Черте в паке traits дописаны две группы Конструктора —
//  яды (mchGrpPoison7Lq2, 1f39181bc) и тело (mchGrpBody5Kx8Wq, d814c9cbe). Копии
//  на акторах — снимки момента выдачи, групп у них нет. Тот же приём, что
//  migrations/daemonic-radiation.mjs: группы дописываются по отсутствию, снятые
//  ГМом через «Обновить мир» (опора mechanicsBaseline) — не возвращаются.
//
//  КТО: копии базовой Черты (по ссылке на источник или имени) и существа
//  Бестиария с Чертой «Machine (N)» / «Machine / Машина (N)» без ссылки.
//  ИДЕМПОТЕНТНА.
// ════════════════════════════════════════════════════════════════════════════

import { allItemPackDocs } from "../apps/content-sync.mjs";
import { buildSourceIndex, packValueFor } from "./pack-source.mjs";
import { deltaOwnedItems, unlinkedTokens } from "./unlinked-tokens.mjs";

const FLAG = "warhammer-dbc";
const MECHANICS = `flags.${FLAG}.mechanics`;
const MECH_BASELINE = `flags.${FLAG}.contentSync.mechanicsBaseline`;

export const MACHINE_BASE_NAME = "Machine / Машина (X)";
export const MACHINE_GROUP_IDS = ["mchGrpPoison7Lq2", "mchGrpBody5Kx8Wq"];
const BESTIARY_NAME = /^Machine(?: \/ Машина)? \(\d+\)$/i;

/** Группы-образцы базовой Черты из пака (null — не она или групп нет). */
export function machineGroupsOf(doc) {
  if (doc?.type !== "trait" || doc.name !== MACHINE_BASE_NAME) return null;
  const groups = doc.flags?.[FLAG]?.mechanics;
  if (!Array.isArray(groups)) return null;
  const out = MACHINE_GROUP_IDS.map(id => groups.find(g => g?.id === id)).filter(Boolean);
  return out.length === MACHINE_GROUP_IDS.length ? out : null;
}

export function buildMachineContext(docs) {
  const list = (docs ?? []).filter(d => d?.type === "trait");
  const groups = list.map(machineGroupsOf).find(Boolean) ?? null;
  return { groups, index: buildSourceIndex(list, machineGroupsOf) };
}

function machineGroupsFor(item, ctx) {
  if (item?.type !== "trait") return null;
  if (BESTIARY_NAME.test(String(item.name ?? "").trim())) return ctx.groups;
  return packValueFor(item, ctx.index) || null;
}

const hasGroup = (groups, id) => Array.isArray(groups) && groups.some(g => g?.id === id);

/** Патч одной копии (плоские пути) или null. Чистая функция. */
export function machineImmunitiesPatch(item, ctx) {
  const samples = machineGroupsFor(item, ctx);
  if (!samples) return null;
  const current = Array.isArray(item.flags?.[FLAG]?.mechanics) ? item.flags[FLAG].mechanics : [];
  const baseline = item.flags?.[FLAG]?.contentSync?.mechanicsBaseline;
  const add = samples.filter(g => !hasGroup(current, g.id) && !hasGroup(baseline, g.id));
  if (!add.length) return null;
  const patch = { [MECHANICS]: [...current, ...add.map(g => structuredClone(g))] };
  if (Array.isArray(baseline)) patch[MECH_BASELINE] = [...baseline, ...add.map(g => structuredClone(g))];
  return patch;
}

async function migrateOneActor(actor, ctx, items = actor.items) {
  const updates = [];
  for (const item of items ?? []) {
    const patch = machineImmunitiesPatch(item, ctx);
    if (patch) updates.push({ _id: item.id, ...patch });
  }
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
  return updates.length;
}

export async function migrateMachineImmunities({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) { ui.notifications?.warn("Иммунитеты Машины: только для ГМа."); return; }
  const ctx = buildMachineContext(await allItemPackDocs());
  if (!ctx.groups) {
    console.warn("Warhammer DBC | Иммунитеты Машины: в компендиуме traits у «Machine / Машина (X)» нет групп иммунитетов (пересоберите паки) — прогон повторится при следующей загрузке.");
    return { fixed: 0, failed: 1 };
  }
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Иммунитеты Машины: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) {
    await guarded("предметы мира", async () => {
      let n = 0;
      for (const item of game.items ?? []) {
        const patch = machineImmunitiesPatch(item, ctx);
        if (patch) { await item.update(patch); n++; }
      }
      return n;
    });
    for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateOneActor(actor, ctx));
  }
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) {
    await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOneActor(actor, ctx, deltaOwnedItems(tokenDoc)));
  }
  const msg = `Иммунитеты к ядам, болезням, вакууму, удушью, температуре и лекарствам дописаны Чертам Машины: ${fixed}${failed ? `; ${failed} пропущено — повторится при следующей загрузке` : ""}.`;
  console[failed ? "warn" : "log"]("Warhammer DBC |", msg);
  if (fixed || failed) ui.notifications?.[failed ? "warn" : "info"]("Warhammer DBC: " + msg);
  return { fixed, failed };
}
