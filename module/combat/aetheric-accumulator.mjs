// module/combat/aetheric-accumulator.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Эфирный Накопитель (мод оружия, core стр. 225; справка Аудита «Моды оружия» И-7).
//
//  Кнопка «⚡ Разрядить …» — в секции «Применить урон» карточки атаки этим
//  оружием (combat/attack-card.mjs): игрок жмёт её, когда цель не Избежала
//  попадания. Разряд: 1d10+5 непоглощаемого E (2d10+5 по псайкеру и демону),
//  12 Раундов оружие игнорирует Daemonic и Stuff of Nightmares — нажатое после
//  разряда «Применить урон» этого же попадания уже их игнорирует, как велит
//  книга («в т.ч. для попадания, при котором его активировали»); не-Хаосит
//  получает 1d5 Порчи; заряд 0, вернуть можно через 1 час мирового времени
//  (кнопка «Перезарядить» на вкладке Бой, sheets/tabs/gear.mjs::rechargeWeaponMod).
//  Числа и проверки — rules/daemon-bane-mods.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { aethericReady, aethericDamageFormula, aethericDischargeUpdate, isChaosAligned, AETHERIC_CORRUPTION }
  from "../rules/daemon-bane-mods.mjs";
import { hasDaemonicTrait, baneClock } from "../rules/daemonic-bypass.mjs";

/** Заряженный Эфирный Накопитель на этом оружии (null — нет). */
export function aethericModOn(weapon) {
  if (!weapon?.id) return null;
  return [...(weapon.parent?.items ?? [])].find(m => m?.type === "weaponMod"
    && m.system?.installedOn === weapon.id && !m.system?.spent && aethericReady(m)) ?? null;
}

/**
 * Разряд по кнопке карточки атаки (combat/attack-card.mjs, .wh-aetheric-btn). Цель — из карточки, иначе
 * выбранный токен. Пишет: Раны цели, заряд и срок мода, Порчу носителя.
 * @returns {Promise<boolean>} разряд состоялся
 */
export async function dischargeAetheric({ weaponUuid, targetUuid, hitLocation = "" }) {
  const weapon = weaponUuid ? await fromUuid(weaponUuid).catch(() => null) : null;
  const doc = targetUuid ? await fromUuid(targetUuid).catch(() => null) : null;
  const target = doc?.actor ?? doc ?? [...(game.user?.targets ?? [])][0]?.actor ?? null;
  const mod = aethericModOn(weapon);
  if (!mod) { ui.notifications?.warn("Эфирный Накопитель пуст или снят — разряжать нечего."); return false; }
  if (!target) { ui.notifications?.warn("Цель попадания не найдена."); return false; }
  if (!target.isOwner) { ui.notifications?.warn("Урон разряда списывает Мастер или владелец цели."); return false; }
  const holder = weapon.parent;
  const formula = aethericDamageFormula(target, { hasDaemonic: hasDaemonicTrait });
  const roll = await new Roll(formula).evaluate();
  const rolls = [roll];
  const { applyWoundLoss } = await import("../rules/wounds.mjs");
  const res = await applyWoundLoss(target, roll.total);
  const { relayItemUpdate } = await import("../helpers/utils.mjs");
  await relayItemUpdate(mod, aethericDischargeUpdate(baneClock()));
  // «Не-Хаоситы при разрядке накопителя получают 1d5 Порчи».
  let corLine = "";
  if (holder && !isChaosAligned(holder)) {
    const cor = await new Roll(AETHERIC_CORRUPTION).evaluate();
    rolls.push(cor);
    const cur = Number(holder.system?.corruption?.value) || 0;
    if (holder.isOwner) await holder.update({ "system.corruption.value": Math.min(100, cur + cor.total) });
    corLine = `${esc(holder.name)} (не Хаосит) получает <b>${cor.total}</b> Порчи${holder.isOwner ? ` (${cur} → ${Math.min(100, cur + cor.total)})` : " — внесите на лист"}.`;
  }
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(holder ?? target, {
    icon: "⚡ ", title: `Эфирный Накопитель — ${esc(weapon.name)}`,
    lines: [
      `${esc(target.name)}${hitLocation ? ` (${esc(hitLocation)})` : ""}: <b>${roll.total}</b> (${formula}) непоглощаемого E — Раны ${res.currentWounds} → ${res.newWounds}${res.gotCritical ? `, крит. ${res.newCritical}` : ""}.`,
      "12 Раундов оружие игнорирует Трейты Daemonic и Stuff of Nightmares — и это попадание, если «Применить урон» нажато после разряда.",
      corLine,
      "Накопитель пуст: перезарядка — 1 час в руках или на разгрузке существа с душой."
    ].filter(Boolean).map(l => `<div class="roll-threshold">${l}</div>`)
  }, { rolls });
  return true;
}
