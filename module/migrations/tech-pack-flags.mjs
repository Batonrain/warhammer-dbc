// module/migrations/tech-pack-flags.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Пачка Ж (127-7-core): автоматика Техночудес у УЖЕ выданных персонажам копий.
//
//  ЧТО СЛУЧИЛОСЬ. Часть новой автоматики лежит во flags чуда (techZone —
//  незримый шаблон, attackedMods — штраф атакующему, hitsPerSuccess — очередь
//  Глаз Моравека), а «Обновить мир» (apps/content-sync.mjs) сверяет только
//  system, Механику и эффекты — флаги до листов не доехали бы. Плюс поля
//  system.testSkill "auto" (книжный «Тест: Автоматически») и срок без Процесса.
//
//  ЧТО ДЕЛАЕТ. Каждому Техночуду на акторе — недостающее из одноимённого чуда
//  компендиума tech-powers: флаги, если их нет; testSkill "auto", если в копии
//  осталось прежнее «techUse +0»; срок, если пуст. ИДЕМПОТЕНТНА: уже
//  проставленное и отредактированное руками не трогает.
// ════════════════════════════════════════════════════════════════════════════

import { unlinkedTokens } from "./unlinked-tokens.mjs";

const NS = "warhammer-dbc";
// techAttack — добавки атаки (v3), techRequires — «только с … в Процессах» (v4); rules/tech-attack-extras.mjs.
const FLAG_KEYS = ["techZone", "attackedMods", "hitsPerSuccess", "techAttack", "techRequires"];
const enOf = name => String(name ?? "").split("/")[0].trim().toLowerCase();

/** Правка одной копии по образцу из пака, или null — нечего добавить. Чистая функция. */
export function techPackFlagPatch(item, packDoc) {
  if (item?.type !== "techPower" || !packDoc) return null;
  const upd = {};
  for (const k of FLAG_KEYS) {
    const want = packDoc.flags?.[NS]?.[k];
    if (want !== undefined && item.flags?.[NS]?.[k] === undefined) upd[`flags.${NS}.${k}`] = structuredClone(want);
  }
  const s = item.system ?? {}, p = packDoc.system ?? {};
  if (p.testSkill === "auto" && (s.testSkill ?? "techUse") === "techUse" && !Number(s.testMod)) upd["system.testSkill"] = "auto";
  if (p.activeDuration && !s.activeDuration) {
    upd["system.activeDuration"] = p.activeDuration;
    upd["system.activeUnit"] = p.activeUnit || "round";
  } else if (p.activeUnit === "turnEnd" && s.activeDuration === p.activeDuration && (s.activeUnit ?? "round") === "round") {
    // Псалом Открытых Врат на 098a299d3 получил «1 Раунд» — срок книги «до конца Хода» (v2).
    upd["system.activeUnit"] = "turnEnd";
  }
  return Object.keys(upd).length ? upd : null;
}

async function migrateOneActor(actor, byEn) {
  let n = 0;
  for (const item of actor.items ?? []) {
    const upd = techPackFlagPatch(item, byEn.get(enOf(item.name)));
    if (!upd) continue;
    await item.update(upd);
    n++;
  }
  return n;
}

export async function migrateTechPackFlags({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) return { fixed: 0, failed: 0 };
  const pack = game.packs?.get(`${NS}.tech-powers`);
  if (!pack) return { fixed: 0, failed: 0 };
  const byEn = new Map((await pack.getDocuments()).map(d => [enOf(d.name), d]));
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Техночудеса (пачка Ж): сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateOneActor(actor, byEn));
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOneActor(actor, byEn));
  if (fixed || failed) console[failed ? "warn" : "log"]("Warhammer DBC |", `Техночудеса: дополнено у ${fixed} копий${failed ? `, ${failed} пропущено` : ""}.`);
  return { fixed, failed };
}
