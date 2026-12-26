// module/combat/fulgurite-core.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Фульгуритовое Ядро (Fulgurite Core, Мотивотеургия «Люминен», стр. 372;
//  core-7 п.6). Цена 1 ⚡, тип Реагирование, Действие — Реакция:
//
//    «Когда техножрец получает попадание, наносящее E(El) Dmg, он может
//     активировать это Техночудо, чтобы нивелировать весь урон и все эффекты
//     попадания и восстановить себе 1 ⚡.»
//
//  Вызывается из combat/damage.mjs::applyDamageToActor ДО броска щита, когда
//  попадание E(El) несёт непоглощённый урон или вредный эффект. Порядок:
//   1) Ядро на листе, подключение к Ноосфере, Железо (Люминен-накопители),
//      есть Реакция — иначе молча мимо;
//   2) окно «Активировать?» тому, кто применяет урон (как у Гнили Внутри,
//      combat/putrescence.mjs);
//   3) Реакция тратится, тест Tech-Use (+ Качество Железа);
//   4) успех — попадание аннулировано, цена 1 ⚡ (нехватка — Усталостью) и
//      +1 ⚡ назад; провал — урон проходит, ⚡ не тратится (как у любой
//      активации: «платится, только если чудо сработает»).
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "../rules/predicates.mjs";
import { checkIron } from "../rules/tech-iron.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { energyShortfall } from "../rules/tech-process.mjs";
import { esc } from "../helpers/utils.mjs";
import { hasOmnimnesis, COGNITION_REROLL_COST } from "../rules/technomystic-talents.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

/** Можно ли перебросить тест Ядра Омнимнезисом: Талант есть и ⚙ хватает. */
export function omnimnesisRerollAllowed(actor) {
  return hasOmnimnesis(actor) && (Number(actor?.system?.cognition?.value) || 0) >= COGNITION_REROLL_COST;
}

const isCore = i => i?.type === "techPower" && itemHasName(i, "Fulgurite Core");
export const fulguriteCoreOf = actor => [...(actor?.items ?? [])].find(isCore) ?? null;

/** Подходит ли попадание: E(El), Ядро на листе, Ноосфера. */
export function fulguriteCoreApplies(actor, { damageSubtype = "" } = {}) {
  return damageSubtype === "electrical" && !!fulguriteCoreOf(actor) && actor?.system?.noosphereConnected !== false;
}

/**
 * Энергия после успешной активации: цена 1 ⚡ (нехватка — Усталостью), затем +1 ⚡
 * (не выше максимума Катушки).
 */
export function fulguriteEnergy(energy, max) {
  const pay = energyShortfall(energy, 1);
  const cap = Number(max) || 0;
  const after = pay.energyAfter + 1;
  return { energy: cap > 0 ? Math.min(cap, after) : after, fatigue: pay.fatigue };
}

/**
 * Предложить Фульгуритовое Ядро против этого попадания.
 * @returns {Promise<boolean>} true — попадание аннулировано целиком
 */
export async function fulguriteCoreNegates(actor, { damageSubtype = "", rawDamage = 0 } = {}) {
  if (!fulguriteCoreApplies(actor, { damageSubtype })) return false;
  const core = fulguriteCoreOf(actor);
  const iron = checkIron(actor, core.system?.iron);
  if (!iron.ok) return false;
  const { canSpendReaction, spendReaction } = await import("./action-economy.mjs");
  if (!canSpendReaction(actor)) return false;

  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Фульгуритовое Ядро" },
    content: `<p>${esc(actor.name)} получает попадание E(El) (урон ${Number(rawDamage) || 0}). Активировать Фульгуритовое Ядро Реакцией: тест Tech-Use, при успехе урон и все эффекты попадания нивелированы, ⚡ не убывает (цена 1, +1 назад)?</p>`,
    yes: { label: "Активировать" }, no: { label: "Нет" }, rejectClose: false
  });
  if (!ok) return false;
  if (!(await spendReaction(actor))) return false;

  // Порог — как у обычной активации (sheets/tabs/tech.mjs): навык + общий сбор
  // модификаторов (Усталость, Черты, импланты) + testMod + Качество Железа;
  // Поле Дискорданта — автопровал. Омнимнезис (7-core): провал — переброс за 1 ⚙.
  const { collectTestMods } = await import("../rules/roll-mods.mjs");
  const { fieldFailsTechPower } = await import("../rules/null-zones.mjs");
  const ruleMods = collectTestMods(actor, { kind: "skill", skill: "techUse", char: "int" });
  const sk = Number(actor.system?.skills?.techUse?.total ?? -20) || 0;
  const th = sk + (Number(ruleMods?.total) || 0) + (Number(core.system?.testMod) || 0) + (Number(iron.mod) || 0);
  const roll = await new Roll("1d100").evaluate();
  const rolls = [roll];
  const fieldFail = fieldFailsTechPower(actor, null);
  let { success, deg } = fieldFail ? { success: false, deg: 0 } : testOutcome(roll.total, th);
  const lines = [`Tech-Use: бросок <b>${roll.total}</b> против <b>${th}</b> — ${fieldFail ? "Поле Дискорданта: автопровал" : success ? `успех (${deg})` : "провал"}.`];
  // Омнимнезис: «потратить 1 Когницию, чтобы перебросить тест I на активацию Техночуда».
  if (!success && !fieldFail && omnimnesisRerollAllowed(actor)) {
    const again = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Омнимнезис — ${actor.name}` },
      content: `<p>Фульгуритовое Ядро: провал (бросок <b>${roll.total}</b> при Пороге <b>${th}</b>). Потратить <b>${COGNITION_REROLL_COST} ⚙</b> и перебросить?</p>`,
      yes: { label: `Перебросить (−${COGNITION_REROLL_COST} ⚙)` }, no: { label: "Нет" }, rejectClose: false
    });
    if (again) {
      await actor.update({ "system.cognition.value": Math.max(0, (Number(actor.system?.cognition?.value) || 0) - COGNITION_REROLL_COST) });
      const roll2 = await new Roll("1d100").evaluate();
      rolls.push(roll2);
      ({ success, deg } = testOutcome(roll2.total, th));
      lines.push(`Омнимнезис: −${COGNITION_REROLL_COST} ⚙, переброс ${roll.total} → <b>${roll2.total}</b> — ${success ? `успех (${deg})` : "провал"}.`);
    }
  }

  if (success) {
    const en = fulguriteEnergy(actor.system?.energy?.value, actor.system?.energy?.maxTotal ?? actor.system?.energy?.max);
    const upd = { "system.energy.value": en.energy };
    let fatRes = null;
    if (en.fatigue > 0) {
      const { fatigueChangeFields } = await import("../sheets/tabs/conditions.mjs");
      fatRes = fatigueChangeFields(actor, (Number(actor.system?.fatigue?.value) || 0) + en.fatigue);
      Object.assign(upd, fatRes.fields);
      lines.push(`Не хватило ⚡ на цену — +${en.fatigue} Усталости.`);
    }
    await actor.update(upd);
    if (fatRes) await (await import("../sheets/tabs/conditions.mjs")).announceFatigueChange(actor, fatRes);
    lines.push(`Попадание нивелировано целиком. ⚡: ${en.energy}.`);
  } else {
    lines.push("Ядро не сработало — попадание идёт как обычно, ⚡ не потрачена.");
  }

  await ChatMessage.create(rollModeData({
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls,
    content: `<div class="wh-roll-result"><div class="roll-header">Фульгуритовое Ядро (Реакция)</div>${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}</div>`
  }));
  return success;
}
