// module/combat/weapon-mod-guard.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Моды оружия И-9 (core стр. 226) — то, что трогает Foundry: кнопки карточки
//  Парирования (Клинколомы, Фонарь) и Якоря щита. Расчёт — rules/weapon-mod-guard.mjs.
//
//  Якоря: «Персонаж может за полудействие закрепить свой щит: пока он не совершит
//  движение (или его смещают против его воли) или использует щит для Парирования,
//  персонаж получает Трейт Sturdy». Закрепить — тумблер мода (ВКЛ/выкл, полудействие —
//  toggleApCost), Sturdy — запись Механики мода (resist.sturdy, действует пока мод
//  включён: apps/effects.mjs::isItemActive). Здесь — снятие: сдвиг токена и
//  Парирование этим щитом. «Реакция — выпустить якоря как точку опоры против
//  смещения» — принудительного смещения в системе нет, это за столом.
// ════════════════════════════════════════════════════════════════════════════

import { deployedAnchors, GUARD_SPEND_COST } from "../rules/weapon-mod-guard.mjs";
import { esc } from "../helpers/utils.mjs";

/** Снять якоря (выключить моды); why — для строки/уведомления. Возвращает имена снятых модов. */
export async function releaseAnchors(actor, shieldId = "") {
  const mods = deployedAnchors(actor, shieldId);
  for (const m of mods) await m.update({ "system.active": false });
  return mods.map(m => m.name);
}

/** Парирование щитом с выпущенными якорями — якоря убраны; строка для карточки Парирования. */
export async function releaseAnchorsOnParry(actor, shield) {
  if (!actor?.isOwner || !shield?.id) return "";
  const names = await releaseAnchors(actor, shield.id);
  return names.length
    ? `<div class="roll-defense-note">⚓ ${esc(names.join(", "))}: щит использован для Парирования — якоря убраны, Трейт Sturdy снят.</div>`
    : "";
}

/** Сдвиг токена снимает якоря (зовёт updateToken у того, кто двигал). */
export function initShieldAnchorHooks() {
  Hooks.on("updateToken", async (tokenDoc, changes, options, userId) => {
    if (userId !== game.user.id) return;
    if (!("x" in changes) && !("y" in changes)) return;
    const actor = tokenDoc?.actor;
    if (!actor?.isOwner || !deployedAnchors(actor).length) return;
    const names = await releaseAnchors(actor);
    if (names.length) ui.notifications?.info(`${actor.name}: ${names.join(", ")} — сдвинулся с места, якоря убраны (Sturdy снят).`);
  });
}

/**
 * Клик «Клинколомы» / «Фонарь» на карточке Парирования: 2 оставшихся Успеха (в бою — из пула Избегания,
 * как Ответный удар), раз на карточку.
 *   bladebreakers — открыть Состязание «Обезоружить» против атаковавшего (свободное действие);
 *   lantern       — включить фонарь и выдать атакующему попадание Blinding (X) (кнопка эффекта).
 */
export async function performGuardSpend(defender, { kind, weaponId = "", attackerUuid = "", banked = false, message = null } = {}) {
  if (!defender?.isOwner) return ui.notifications.warn("⚠️ Это тратит владелец парировавшего (или ГМ).");
  const attacker = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
  if (!attacker) return ui.notifications.warn("⚠️ Атаковавший не найден.");
  const { runCardOnce } = await import("./card-once.mjs");
  const key = kind === "lantern" ? "lanternUsed" : "bladebreakersUsed";
  const run = async () => {
    if (banked) {
      const { spendPoolSuccesses } = await import("./evasion-pool.mjs");
      if (!await spendPoolSuccesses(defender, attackerUuid, GUARD_SPEND_COST)) {
        ui.notifications.warn("⚠️ Неизрасходованных Успехов уже не хватает (потрачены или сменился Ход).");
        return false;
      }
    }
    if (kind === "lantern") return lanternFlash(defender, attacker, weaponId);
    const { _showContestDialog } = await import("./techniques.mjs");
    const { MELEE_CONTESTS } = await import("../constants/combat.mjs");
    await _showContestDialog(defender, { ...MELEE_CONTESTS.disarm, opponents: () => [attacker] });
    return true;
  };
  return message ? runCardOnce(message, key, run, "С этой карточки Парирования это уже сделано.") : run();
}

async function lanternFlash(defender, attacker, shieldId) {
  const { offLanternOn } = await import("../rules/weapon-mod-guard.mjs");
  const lantern = offLanternOn(defender, defender.items.get(shieldId));
  if (!lantern) { ui.notifications.warn("⚠️ Фонарь уже включён или снят со щита."); return false; }
  const rating = Number(lantern.system.effects.lanternBlinding) || 0;
  await lantern.update({ "system.active": true });
  const { WEAPON_PROPERTIES } = await import("../constants/weapon-properties.mjs");
  const { buildTargetEffectButtons } = await import("./weapon-properties.mjs");
  const def = WEAPON_PROPERTIES.blinding;
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(defender, {
    title: `Фонарь — ${esc(defender.name)}`, actorUuid: defender.uuid,
    lines: [`<div class="roll-threshold">«${esc(lantern.name)}» включён и бьёт вспышкой в лицо ${esc(attacker.name)}: попадание Blinding (${rating}) (−${GUARD_SPEND_COST} Успеха Парирования). Фонарь теперь светит как светосфера.</div>`,
      def ? buildTargetEffectButtons([{ def, rating }], { hit: true, forceActor: attacker }) : ""]
  });
  return true;
}
