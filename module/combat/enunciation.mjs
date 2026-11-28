// module/combat/enunciation.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ЭНУНЦИЯ (стр. 436, core-9 п.3) — Foundry-сторона rules/enunciation.mjs.
//
//  Раздел «Энунция» вкладки МИСТИКА (вёрстка — роль UI) зовёт:
//    createEnunciation(actor, power, params) — копия психосилы актора с
//      зафиксированными эPR, Успехами, вариантом/профилем и ценой;
//    promptCreateEnunciation(actor) — окно «Создать Энунциацию» (выбор силы и чисел);
//    speakEnunciation(item) — «Произнести»: допуск, раз в Раунд, «Сила Имён»,
//      манифестация без теста (sheets/tabs/psychic.mjs::executePsychotest с
//      opts.enunciation), потом цена: R в голову и урон в I и F (демону вдвое и
//      тест Нестабильности).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import {
  ENUNCIATION_SETS, ENUNCIATION_ROUND_FLAG, EPR_MIN, EPR_MAX, DEFAULT_COST, enunciationQualifies, enunciationAllowedThisRound,
  isEnunciationDaemon, isEnunciation, enunciationData, enunciationFromPower, enunciationManifestOpts, hasEnunciationTalent
} from "../rules/enunciation.mjs";
export { hasEnunciationTalent };

const NS = "warhammer-dbc";

/** Создать Энунциацию из психосилы. Возвращает созданный предмет или null. */
export async function createEnunciation(actor, power, params = {}) {
  if (!actor || power?.type !== "psychicPower" || isEnunciation(power)) return null;
  const src = typeof power.toObject === "function" ? power.toObject() : structuredClone(power);
  const [doc] = await actor.createEmbeddedDocuments("Item", [enunciationFromPower(src, { ...params, sourceName: power.name })]) ?? [];
  return doc ?? null;
}

/** Окно «Создать Энунциацию»: сила актора и числа фразы. Стандартный DialogV2. */
export async function promptCreateEnunciation(actor) {
  const powers = [...(actor?.items ?? [])].filter(i => i.type === "psychicPower" && !isEnunciation(i));
  if (!powers.length) return ui.notifications?.warn(`${actor?.name ?? "Персонаж"}: нет психосил, из которых можно сделать Энунциацию.`) || null;
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: `Создать Энунциацию — ${actor.name}` },
    content: `<p>Фраза закрепляет силу с заданными числами; после создания они не меняются.</p>
      <div class="form-group"><label>Психосила</label><select name="power">${powers.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></div>
      <div class="form-group"><label>эPR (${EPR_MIN}–${EPR_MAX})</label><input type="number" name="epr" value="1" min="${EPR_MIN}" max="${EPR_MAX}"></div>
      <div class="form-group"><label>Успехи</label><input type="number" name="successes" value="1" min="1"></div>
      <div class="form-group"><label>Номер варианта (−1 — основной)</label><input type="number" name="variantIdx" value="-1" min="-1"></div>
      <div class="form-group"><label>Номер профиля (−1 — основной)</label><input type="number" name="profileIdx" value="-1" min="-1"></div>
      <div class="form-group"><label>Цена урона</label><input type="text" name="cost" value="${DEFAULT_COST}"></div>`,
    ok: { label: "Создать", callback: (_e, btn) => Object.fromEntries(new FormData(btn.form)) },
    rejectClose: false
  });
  if (!res) return null;
  const power = actor.items.get(res.power);
  return createEnunciation(actor, power, res);
}

/**
 * «Произнести». Строка — отказ.
 * @param {Item} item  предмет-Энунциация (психосила с флагом)
 * @param {{named?:boolean|null, manifest?:Function}} [opts]
 *   named — «Сила Имён» решена заранее (тесты); manifest — подмена executePsychotest (тесты)
 */
export async function speakEnunciation(item, { named = null, manifest = null } = {}) {
  const actor = item?.actor ?? item?.parent ?? null;
  if (!actor || !isEnunciation(item)) return ui.notifications?.warn("Энунциацию произносит персонаж-владелец.") || "нет владельца";
  const set = enunciationQualifies(actor, hasEnunciationTalent);
  if (!set) {
    return ui.notifications?.warn(`${actor.name} не может произнести Энунциацию — нужен один из наборов: ${ENUNCIATION_SETS.map(s => s.label).join("; ")}.`) || "нет допуска";
  }
  const { roundTag } = await import("./kenetai-state.mjs");
  const tag = roundTag();
  if (!enunciationAllowedThisRound(actor.getFlag?.(NS, ENUNCIATION_ROUND_FLAG), tag)) {
    return ui.notifications?.warn(`${actor.name}: Энунциация — не больше одной за Раунд.`) || "уже в этом Раунде";
  }
  if (named == null) {
    named = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Энунциация — ${actor.name}` },
      content: `<p>Дополнить фразу именем цели («Сила Имён»)? Верное имя отменяет урон произносящему; неверное — фраза не срабатывает, но урон наносится (решает Мастер).</p>`,
      yes: { label: "Назвать имя цели" }, no: { label: "Без имени" }, rejectClose: false
    });
    // Окно закрыто крестиком — отказ произносить, а не «без имени».
    if (named == null) return "отменено";
  }
  if (tag) await actor.setFlag(NS, ENUNCIATION_ROUND_FLAG, tag);

  // Эффект — манифестация этой силы без теста с заданными Успехами и эPR.
  const run = manifest ?? (await import("../sheets/tabs/psychic.mjs")).executePsychotest;
  await run(actor, item, enunciationManifestOpts(item));

  const d = enunciationData(item);
  const lines = [`Допуск: ${esc(set.label)}. До конца Раунда персонаж не может говорить.`];
  const rolls = [];
  let daemon = false;
  if (named) {
    lines.push("Сила Имён: имя цели названо — урона произносящему нет.");
  } else {
    const roll = await new Roll(d.cost).evaluate();
    rolls.push(roll);
    daemon = isEnunciationDaemon(actor);
    const n = roll.total * (daemon ? 2 : 1);
    const { applyWoundLoss } = await import("../rules/wounds.mjs");
    const res = await applyWoundLoss(actor, n);
    const { applyCharDamage } = await import("./char-damage.mjs");
    const di = await applyCharDamage(actor, "int", n, { cause: "enunciation" });
    const df = await applyCharDamage(actor, "fel", n, { cause: "enunciation" });
    lines.push(`Цена${daemon ? " (демон — вдвое)" : ""}: <b>${n}</b> непоглощаемого R Dmg в голову (Раны ${res.currentWounds} → ${res.newWounds}${res.gotCritical ? `, крит. ${res.newCritical}` : ""}), I ${di.before} → ${di.after}, F ${df.before} → ${df.after}.`);
    const after = { ...actor, system: { ...actor.system, characteristics: { ...actor.system?.characteristics,
      int: { ...actor.system?.characteristics?.int, total: di.after }, fel: { ...actor.system?.characteristics?.fel, total: df.after } } } };
    if (!enunciationQualifies(after, hasEnunciationTalent)) lines.push(`<b>${esc(actor.name)} больше не может произносить Энунциации</b>, пока не вылечит урон в I и F.`);
    if (daemon) lines.push("Демон: сразу тест на Нестабильность (карточка ниже).");
  }
  await postTestCard(actor, { icon: `${rollIcon("warp", "#c06fff")} `, title: `Энунциация «${esc(d.sourceName || item.name)}» — ${esc(actor.name)}`,
    lines: lines.map(l => `<div class="roll-threshold">${l}</div>`) }, { rolls });
  if (daemon) {
    const { rollInstabilityTest } = await import("./warp-instability.mjs");
    await rollInstabilityTest(actor);
  }
  return undefined;
}

