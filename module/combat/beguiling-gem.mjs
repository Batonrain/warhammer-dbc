// module/combat/beguiling-gem.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Заманчивый Самоцвет (снаряжение, core стр. 243; справка Аудита
//  «Снаряжение» С-3): «Когда он носится на голове или груди, любой разумный
//  персонаж, имеющий душу, атакующий носителя в ближнем бою, должен пройти
//  тест на W–10, или теряет себя в сладких видениях, отменяя атаку и теряя
//  потраченные на неё действия. Однажды пройдя этот тест, атакующий
//  становится иммунным … до конца боя или сцены. Не действует на орков и
//  последователей Кхорна».
//
//  Проверка — при открытии окна рукопашной атаки по носителю (sheets/
//  attack-dialog.mjs): тест W−10 атакующего, карточка; провал — окно не
//  открывается, в бою списывается Полудействие атаки (Полное — игрок ещё 1 ОД). Прошедший —
//  метка на атакующем { combatId → [uuid носителя] }, повторно не бросает.
//  Самоцвет — предмет с flags.warhammer-dbc.beguilingGem, активный (надет).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { actorPatronKey } from "../rules/talent-targets.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";

const NS = "warhammer-dbc";
export const BEGUILE_IMMUNE_FLAG = "beguileImmune";
export const BEGUILE_TEST_MOD = -10;

/** Самоцвет надет на цели (isActive — apps/effects.mjs::isItemActive). */
export function beguilingGemOn(target, isActive = () => true) {
  return [...(target?.items ?? [])].find(i => i?.flags?.[NS]?.beguilingGem && isActive(i)) ?? null;
}

/** «Не действует на орков и последователей Кхорна». */
export function beguileExempt(attacker) {
  if (actorPatronKey(attacker) === "khorne") return true;
  return /(^|[^а-яё])орк|\bork\b/i.test(`${attacker?.system?.race ?? ""} ${attacker?.name ?? ""}`);
}

/** Ключ иммунитета: бой (или «вне боя») и носитель. */
const immuneKey = (combatId, targetUuid) => `${combatId || "scene"}:${targetUuid}`;

/** Атакующий уже прошёл тест против этого носителя в этом бою/сцене. */
export function beguileImmune(attacker, targetUuid, combatId = "") {
  const list = attacker?.flags?.[NS]?.[BEGUILE_IMMUNE_FLAG] ?? [];
  return Array.isArray(list) && list.includes(immuneKey(combatId, targetUuid));
}

/**
 * Перед рукопашной атакой по носителю: тест W−10. true — атаковать можно.
 * @param {{isActive?:(i:object)=>boolean}} [o]
 */
export async function beguilingGemGate(attacker, target, { isActive = () => true } = {}) {
  const gem = target ? beguilingGemOn(target, isActive) : null;
  if (!gem || !attacker || beguileExempt(attacker)) return true;
  const combatId = game.combat?.started ? game.combat.id : "";
  if (beguileImmune(attacker, target.uuid, combatId)) return true;
  const { collectTestMods } = await import("../rules/roll-mods.mjs");
  const mods = collectTestMods(attacker, { kind: "skill", char: "wp" });
  const base = Number(attacker.system?.characteristics?.wp?.total) || 0;
  const threshold = base + BEGUILE_TEST_MOD + (Number(mods.total) || 0);
  const roll = await new Roll("1d100").evaluate();
  const { success, deg } = testOutcome(roll.total, threshold);
  // «Отменяя атаку и теряя потраченные на неё действия»: в бою провал съедает хотя бы Полудействие атаки —
  // иначе тест перебрасывался бы бесплатно повторным нажатием «Атака» (ревью 01.12).
  let lostAp = 0;
  if (!success) {
    const ae = await import("./action-economy.mjs");
    if (ae.isEncounterActive() && ae.hasActionEconomy(attacker) && await ae.spendActionPoints(attacker, 1, { physical: true })) lostAp = 1;
  }
  if (success) {
    const list = [...(attacker.flags?.[NS]?.[BEGUILE_IMMUNE_FLAG] ?? []), immuneKey(combatId, target.uuid)];
    if (attacker.isOwner) await attacker.setFlag(NS, BEGUILE_IMMUNE_FLAG, list);
  }
  const { postTestCard, rollStatLine, outcomeHtml } = await import("../helpers/test-card.mjs");
  await postTestCard(attacker, {
    icon: "💎 ", title: `${esc(gem.name)} — ${esc(attacker.name)} атакует ${esc(target.name)}`,
    threshold: rollStatLine({ label: "W", base, parts: [`Самоцвет ${BEGUILE_TEST_MOD}`, ...(mods.total ? [`прочее ${mods.total > 0 ? "+" : ""}${mods.total}`] : [])], threshold, rv: roll.total }),
    outcome: outcomeHtml(success, success
      ? `${deg} Усп. — видения не держат: атака идёт, до конца боя иммунитет к этому Самоцвету.`
      : `${deg} Пров. — сладкие видения: атака отменена${lostAp ? ", Полудействие атаки потеряно (Полное — спишите ещё 1 ОД)" : ", потраченные на неё действия потеряны"}.`)
  }, { rolls: [roll] });
  return success;
}
