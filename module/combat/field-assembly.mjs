// module/combat/field-assembly.mjs
// Полевая Сборка — обвязка rules/field-assembly.mjs: шлюз установки/снятия штыка и прицела
// (sheets/tabs/gear.mjs::installGearMod/uninstallGearMod) в идущем бою.

import { fieldAssemblyVerdict, hasFieldAssembly, FIELD_ASSEMBLY_FLAG } from "../rules/field-assembly.mjs";
import { isEncounterActive, hasActionEconomy, spendActionPoints } from "./action-economy.mjs";
import { combatOfActor } from "./actor-combat.mjs";

/**
 * Можно ли сейчас поставить/снять мод на этом оружии; ОД за пересборку списываются здесь.
 * @returns {Promise<boolean>} false — отказ (сообщение показано)
 */
export async function fieldAssemblyGate(mod, host) {
  const actor = mod?.parent ?? host?.parent ?? null;
  const inCombat = !!actor && isEncounterActive() && hasActionEconomy(actor);
  const combat = inCombat ? combatOfActor(actor) : null;
  const turn = combat ? { combatId: combat.id, round: combat.round, turn: combat.turn } : null;
  const v = fieldAssemblyVerdict({ inCombat, hasTalent: hasFieldAssembly(actor), mod, host, turn });
  if (!v.applies) return true;
  if (!v.allowed) { ui.notifications?.warn(v.reason); return false; }
  if (v.cost) {
    if (!await spendActionPoints(actor, v.cost, { physical: true })) return false;
    if (turn) await host.setFlag("warhammer-dbc", FIELD_ASSEMBLY_FLAG, turn);
    ui.notifications?.info(`Полевая Сборка: «${host.name}» пересобирается — полное действие (${v.cost} ОД); до конца Хода другие замены на нём бесплатны.`);
  }
  return true;
}
