// module/migrations/dark-soul-fear.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Тёмная Душа: «+1 к Страху до 4» вместо выданной Черты «Страх (1)» (core-10 п.9).
//
//  ЧТО СЛУЧИЛОСЬ. Мутация выдавала Черту «Страх (1)», а рейтинги Страха не
//  складываются — Страх 2 + Тёмная Душа давал 2 вместо 3. В компендиуме
//  мутация теперь несёт Возможность mutation.darkSoulFear (rules/fear-bonus.mjs).
//  Копии на листах — снимки старого предмета: у них осталась запись «Черта» и
//  уже выданная Черта «Страх (1)» с меткой grantedByItem.
//
//  ЧТО ДЕЛАЕТ. Копии Тёмной Души со старой записью получают Механику из
//  компендиума; выданная ими Черта Страха (grantedByItem = id мутации)
//  удаляется. ИДЕМПОТЕНТНА: копия с Возможностью не трогается.
// ════════════════════════════════════════════════════════════════════════════

import { deltaOwnedItems, unlinkedTokens } from "./unlinked-tokens.mjs";
import { DARK_SOUL_FEAR_KEY } from "../rules/fear-bonus.mjs";

const NS = "warhammer-dbc";
// Черта «Fear / Страх (X)» в компендиуме traits — её выдавала старая Тёмная Душа.
const FEAR_TRAIT_ID = "ntYh2fH5Tv8GH4qA";
const isDarkSoul = i => i?.type === "mutation" && /dark soul|т[её]мная душа/i.test(String(i?.name || ""));
const hasNewEntry = i => (i?.flags?.[NS]?.mechanics ?? []).some(g => (g?.entries ?? [])
  .some(e => e?.kind === "capability" && e.capabilityKey === DARK_SOUL_FEAR_KEY));

/** План для набора предметов одного актора: {updates, deletes}. Чистая — для теста. */
export function darkSoulFearPlan(items, mechanics) {
  const list = [...(items ?? [])];
  const updates = [], deletes = [];
  const capEntry = (mechanics ?? []).flatMap(g => g?.entries ?? []).find(e => e?.capabilityKey === DARK_SOUL_FEAR_KEY);
  for (const m of list.filter(i => isDarkSoul(i) && !hasNewEntry(i))) {
    // Только выдача Черты «Страх» заменяется Возможностью; прочие записи копии (свои у ГМа) остаются.
    const own = structuredClone(m.flags?.[NS]?.mechanics ?? []);
    const groups = own.length ? own : [{ id: "darkSoulGroup", operator: "AND", entries: [] }];
    const isFearGrant = e => e?.kind === "trait" && String(e.sourceUuid || "").includes(FEAR_TRAIT_ID);
    groups[0].entries = (groups[0].entries ?? []).filter(e => !isFearGrant(e));
    for (const g of groups.slice(1)) g.entries = (g.entries ?? []).filter(e => !isFearGrant(e));
    groups[0].entries.unshift(structuredClone(capEntry));
    updates.push({ _id: m.id, [`flags.${NS}.mechanics`]: groups });
    // Снимается только выданная мутацией Черта Страха — прочие выдачи записей ГМа остаются.
    for (const t of list) if (t.type === "trait" && t.flags?.[NS]?.grantedByItem === m.id && /fear|страх/i.test(String(t.name || ""))) deletes.push(t.id);
  }
  return { updates, deletes };
}

async function migrateOne(owner, items, mechanics) {
  const { updates, deletes } = darkSoulFearPlan(items, mechanics);
  if (!updates.length) return 0;
  if (owner) {
    await owner.updateEmbeddedDocuments("Item", updates);
    if (deletes.length) await owner.deleteEmbeddedDocuments("Item", deletes);
  } else for (const { _id, ...rest } of updates) await game.items.get(_id)?.update(rest);
  return updates.length;
}

export async function migrateDarkSoulFear({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) { ui.notifications?.warn("Тёмная Душа: только для ГМа."); return; }
  const pack = game.packs?.get("warhammer-dbc.mutations");
  const docs = pack ? await pack.getDocuments() : [];
  const src = docs.find(d => isDarkSoul(d) && hasNewEntry(d));
  if (!src) { console.warn("Warhammer DBC | Тёмная Душа: в компендиуме нет новой записи — миграция пропущена."); return { fixed: 0, failed: 1 }; }
  const mechanics = src.flags?.[NS]?.mechanics ?? [];
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Тёмная Душа: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) {
    await guarded("предметы мира", () => migrateOne(null, game.items, mechanics));
    for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateOne(actor, actor.items, mechanics));
  }
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) {
    await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOne(actor, deltaOwnedItems(tokenDoc), mechanics));
  }
  const msg = `Тёмная Душа: +1 к Страху вместо Черты «Страх (1)» — исправлено ${fixed} мутаций${failed ? `; ${failed} пропущено из-за ошибок — повторится при следующей загрузке мира` : ""}.`;
  console[failed ? "warn" : "log"]("Warhammer DBC |", msg);
  if (fixed || failed) ui.notifications?.[failed ? "warn" : "info"]("Warhammer DBC: " + msg);
  return { fixed, failed };
}
