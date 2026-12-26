// module/apps/kings-plate.mjs
//
// UI/действие Таланта «King's Plate / Латы Короля» (wdbc-173l) — см.
// module/rules/kings-plate.mjs про арифметику. Кнопка на листе Таланта:
// берёт текущую цель (game.user.targets, тот же приём, что Flayed) как
// поглощаемый Рой — резолвит его system.magnitude.value (Орда), обнуляет
// Магнитуду (Рой «уничтожается», токен на сцене ГМ убирает сам — см.
// докстринг rules/kings-plate.mjs про то, почему не actor.delete()).

import { kingsPlateTraitData, KINGS_PLATE_TRAIT_FLAG } from "../rules/kings-plate.mjs";
import { replaceAblativeContribution } from "../rules/wounds.mjs";
import { legacyEffectsToChanges } from "../constants/effect-keys.mjs";
import { isKingsPlateItem, kingsPlateGrant, KINGS_PLATE_FLAG, kingsPlateShrinkToFit }
  from "../rules/kings-plate.mjs";
import { esc } from "../helpers/utils.mjs";
import { corBonusOf } from "../rules/astartes-elite-common.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { handOffToGM } from "../combat/gm-run.mjs";

export { isKingsPlateItem };

const FLAG = "warhammer-dbc";

/**
 * Ресинк ПОСЛЕ того, как общий ablative пул уменьшился по другой причине
 * (поглощение урона) — вызывать из хука updateActor.
 */
export async function reconcileKingsPlateToFit(actor) {
  const prev = Number(actor.getFlag(FLAG, KINGS_PLATE_FLAG)) || 0;
  if (prev <= 0) return;
  const result = kingsPlateShrinkToFit(actor.system, prev);
  if (!result) return;
  await actor.update({
    "system.wounds.ablativeMax": result.ablativeMax,
    [`flags.${FLAG}.${KINGS_PLATE_FLAG}`]: result.contribution
  });
}

/** Нажатие кнопки на листе Таланта: поглотить текущую цель-Рой. */
export async function useKingsPlate(actor, item, { target: given = null } = {}) {
  if (!isKingsPlateItem(item) || !actor) return;
  const target = given ?? [...(game.user.targets ?? [])][0]?.actor ?? null;
  if (!target) {
    ui.notifications?.warn("Нет цели — наведите инструмент «Target» на Рой в базовом контакте.");
    return;
  }
  if (target.type !== "horde") {
    ui.notifications?.warn(`«${target.name}» не Орда/Рой — поглощать можно только Орду.`);
    return;
  }
  if (handOffToGM(actor, "kingsPlate", { itemId: item.id, targetUuid: target.uuid }, [target])) return;
  const magnitude = Number(target.system?.magnitude?.value) || 0;
  const prevContribution = Number(actor.getFlag(FLAG, KINGS_PLATE_FLAG)) || 0;
  const result = kingsPlateGrant(actor.system, prevContribution, magnitude);
  if (!result) {
    ui.notifications?.info(`«${target.name}» уже не имеет Магнитуды — поглощать нечего.`);
    return;
  }

  await actor.update({
    "system.wounds.ablative": result.ablative,
    "system.wounds.ablativeMax": result.ablativeMax,
    [`flags.${FLAG}.${KINGS_PLATE_FLAG}`]: result.contribution
  });
  await target.update({ "system.magnitude.value": 0 });
  const plate = await grantKingsPlateTrait(actor);

  // Результат нажатия кнопки, а не тест: броска и Порога нет, звука тоже.
  await postTestCard(actor, {
    icon: rollIcon("shield", "#7a9c3f"),
    title: `King's Plate — поглощён «${esc(target.name)}»`,
    lines: [
      `<div class="roll-threshold">+${result.granted} аблативных Ран (Магнитуда Роя) → всего <b>${result.ablative}</b></div>`,
      plate ? `<div class="roll-threshold">Латы: Natural Armour (${plate}) и +10 к S и T, пока латы не развеяны.</div>` : "",
      `<div class="roll-threshold" style="opacity:.8;">Рой уничтожен (Магнитуда обнулена) — уберите токен со сцены.</div>`
    ]
  }, { sound: false });
}

/** Черта Лат на акторе (если уже выдана). */
const plateTraitOf = actor => actor?.items?.find?.(i => i.type === "trait" && i.flags?.[FLAG]?.[KINGS_PLATE_TRAIT_FLAG]) ?? null;

/**
 * Выдать Черту Лат (Natural Armour (Cor.b) и +10 S/T), если её ещё нет:
 * повторное поглощение Черту не дублирует. Возвращает рейтинг или 0.
 */
async function grantKingsPlateTrait(actor) {
  const have = plateTraitOf(actor);
  if (have) return Number(have.system?.rating) || 0;
  const corB = corBonusOf(actor);
  const pack = game.packs?.get("warhammer-dbc.traits");
  const doc = pack ? await pack.getDocument("bvO8S59a6fOSBXcK").catch(() => null) : null;
  if (!doc) return 0;
  const { rescaleTraitByRating } = await import("./mechanics.mjs");
  const tmpl = doc.toObject();
  rescaleTraitByRating(tmpl, corB);
  tmpl.system = { ...(tmpl.system ?? {}), hasRating: true, rating: corB };
  const plus = legacyEffectsToChanges({ charValueBonuses: [{ stat: "s", value: 10 }, { stat: "t", value: 10 }] });
  await actor.createEmbeddedDocuments("Item", [kingsPlateTraitData(tmpl, corB, plus)]);
  return corB;
}

/** «Развеять латы» (свободное действие): Черта Лат и аблатив от Роёв снимаются. */
export async function dispelKingsPlate(actor) {
  if (!actor) return;
  const trait = plateTraitOf(actor);
  if (trait) await actor.deleteEmbeddedDocuments("Item", [trait.id]);
  const prev = Number(actor.getFlag(FLAG, KINGS_PLATE_FLAG)) || 0;
  if (prev > 0) {
    const r = replaceAblativeContribution(actor.system, prev, 0);
    await actor.update({ "system.wounds.ablative": r.ablative, "system.wounds.ablativeMax": r.ablativeMax,
      [`flags.${FLAG}.${KINGS_PLATE_FLAG}`]: r.contribution });
  }
  await postTestCard(actor, { icon: rollIcon("shield", "#7a9c3f"), title: "King's Plate — латы развеяны",
    lines: ["<div class=\"roll-threshold\">Natural Armour, +10 S и T и аблативные Раны Лат сняты.</div>"] }, { sound: false });
}

/** Кнопка на листе предмета — пусто, если это не King's Plate или нет актора. */
export function kingsPlateButtonHtml(item, actor) {
  if (!isKingsPlateItem(item) || !actor) return "";
  const contribution = Number(actor.getFlag(FLAG, KINGS_PLATE_FLAG)) || 0;
  return `<div class="kings-plate-panel">
    <div class="kings-plate-status">Аблативные Раны от поглощённых Роёв: <b>${contribution}</b></div>
    <div class="kings-plate-hint">Полудействие: наведите инструмент «Target» на Рой в базовом контакте, затем нажмите.</div>
    <button type="button" class="kings-plate-btn" data-item-id="${item.id}">
      ${rollIcon("shield","#7a9c3f")}Поглотить Рой
    </button>${plateTraitOf(actor) ? `
    <button type="button" class="kings-plate-dispel-btn" data-item-id="${item.id}" title="Свободное действие: Черта Лат и аблативные Раны от Роёв снимаются">✖ Развеять латы</button>` : ""}
  </div>`;
}
