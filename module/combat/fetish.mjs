// module/combat/fetish.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ФЕТИШИ (стр. 435, core-9 п.2) — Foundry-сторона rules/fetish.mjs.
//
//  useFetish(item) — код кнопки (запись kind:"script" на предмете,
//  apps/item-script.mjs). Без снимка — снимает его с отмеченного (T) трупа
//  («из одного трупа силу получает только первый созданный Фетиш» — метка на
//  трупе). Со снимком — тратит Заряд и применяет эффект.
//  clearFetishEffects(item) — снять ActiveEffect активации (зовёт
//  apps/item-activation.mjs::deactivateItem, конец сцены).
//  onFetishDeleted(item) — Фетиш сняли с персонажа: временное Бесчестие Ока
//  Богов пропадает (hooks.mjs, deleteItem).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import {
  FETISH_FLAG, FETISHES, ACTION_LABELS, FETISH_HARVESTED_FLAG, FETISH_EFFECT_FLAG, EYE_OF_GODS_SOURCE, TALLOW_FLAG, DAY,
  fetishData, fetishUseGate, snapshotFromActor, topChars, topSkills, heartOfPowerChanges, echoOfMasteryChanges,
  eyeOfGodsAmount, tallowThreshold, tallowHeal, riftShardPowers
} from "../rules/fetish.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";

const NS = "warhammer-dbc";
const now = () => Number(game.time?.worldTime) || 0;
const charLabel = k => CHARACTERISTICS[k]?.abbr || k.toUpperCase();
const skillLabel = k => SKILLS_DEF[k]?.label || k;

async function card(actor, title, lines) {
  await postTestCard(actor, { icon: `${rollIcon("skull", "#c9a35a")} `, title: `${esc(title)} — ${esc(actor.name)}`,
    lines: lines.filter(Boolean).map(l => `<div class="roll-threshold">${l}</div>`) });
}

/** Снять снимок с отмеченного трупа. */
async function takeSnapshot(item, actor) {
  const d = fetishData(item);
  const targets = [...(game.user?.targets ?? [])].map(t => t.actor).filter(Boolean);
  if (targets.length !== 1) {
    ui.notifications?.warn(`«${item.name}»: отметьте (T) один труп, из которого сделан Фетиш.`);
    return "нет трупа";
  }
  const corpse = targets[0];
  if (corpse.getFlag?.(NS, FETISH_HARVESTED_FLAG)) {
    ui.notifications?.warn(`Из «${corpse.name}» уже сделан Фетиш — силу получает только первый.`);
    return "труп уже использован";
  }
  const source = snapshotFromActor(corpse);
  await item.setFlag(NS, FETISH_FLAG, { ...d, charges: FETISHES[d.key].charges, source });
  if (corpse.isOwner) await corpse.setFlag(NS, FETISH_HARVESTED_FLAG, item.uuid);
  const infNote = (source.chars.inf || 0) < 30 ? " Inf умершего ниже 30 — годится ли он в чемпиона, решает Мастер." : "";
  await card(actor, `${FETISHES[d.key].label}: Фетиш создан`, [
    `Сила взята у <b>${esc(source.name)}</b>. Зарядов: <b>${FETISHES[d.key].charges}</b>.${infNote}`,
    corpse.isOwner ? "" : "Отметку «Фетиш уже сделан» на трупе ставит Мастер."
  ]);
  return undefined;
}

/** Длительный эффект только от одного Фетиша: снять прочие включённые. */
async function endOtherLasting(actor, item) {
  const { activationState } = await import("../rules/item-activation.mjs");
  const { deactivateItem } = await import("../apps/item-activation.mjs");
  for (const other of actor.items ?? []) {
    if (other === item || other.id === item.id) continue;
    const od = fetishData(other);
    if (od && FETISHES[od.key].lasting && activationState(other)) await deactivateItem(other);
  }
}

async function addEffect(item, name, changes) {
  if (!changes.length) return;
  await item.createEmbeddedDocuments("ActiveEffect", [{
    name, img: item.img, transfer: true, system: { changes }, flags: { [NS]: { [FETISH_EFFECT_FLAG]: true } }
  }]);
}

/** Снять ActiveEffect, созданные активацией Фетиша. */
export async function clearFetishEffects(item) {
  const ids = [...(item?.effects ?? [])].filter(e => e.flags?.[NS]?.[FETISH_EFFECT_FLAG]).map(e => e.id);
  if (ids.length) await item.deleteEmbeddedDocuments("ActiveEffect", ids);
}

/** Фетиш сняли с персонажа: излишек Бесчестия Ока Богов пропадает. */
export async function onFetishDeleted(item) {
  const d = fetishData(item);
  const actor = item?.parent;
  if (d?.key !== "eyeOfGods" || !actor?.isOwner) return;
  const { tempInfamyInfo, clearTempInfamy } = await import("../rules/temp-infamy.mjs");
  if (tempInfamyInfo(actor)?.source === EYE_OF_GODS_SOURCE) await clearTempInfamy(actor);
}

/**
 * Кнопка Фетиша. Строка — отказ (цена записи не списывается).
 * @param {Item} item
 */
export async function useFetish(item) {
  const actor = item?.actor ?? item?.parent ?? null;
  const d = fetishData(item);
  if (!actor || !d) return ui.notifications?.warn("Фетиш должен лежать у персонажа.") || "нет владельца";
  const gate = fetishUseGate(item, actor);
  if (gate.needsSource) return takeSnapshot(item, actor);
  if (!gate.ok) return ui.notifications?.warn(`«${item.name}»: ${gate.reason}.`) || gate.reason;

  const def = FETISHES[d.key];
  const src = d.source;
  const left = Number(d.charges) - 1;
  const head = `Заряд потрачен (осталось <b>${left}</b>), ${ACTION_LABELS[def.action]}.`;
  const lines = [head];

  if (def.lasting) await endOtherLasting(actor, item);

  switch (d.key) {
    case "ironLitany":
      lines.push(`Ремонт: как полная смена работы с <b>${src.intBonus}</b> Успехами (I.b ${esc(src.name)}).`);
      break;
    case "signposts":
      lines.push(`Фетиш указывает направление к цели, которую назвал владелец (решает Мастер).`);
      break;
    case "eyeOfGods": {
      const { tempInfamyInfo, clearTempInfamy, grantTempInfamy } = await import("../rules/temp-infamy.mjs");
      if (tempInfamyInfo(actor)?.source === EYE_OF_GODS_SOURCE) await clearTempInfamy(actor);
      const n = eyeOfGodsAmount(src);
      await grantTempInfamy(actor, n, { source: EYE_OF_GODS_SOURCE, restriction: "сверх максимума; пропадает при повторной активации или снятии Фетиша" });
      lines.push(`+<b>${n}</b> Очков Бесчестия сверх максимума (½Inf.b ${esc(src.name)}). Прежний излишек Ока, если был, потерян.`);
      break;
    }
    case "healingTallow": {
      const t = [...(game.user?.targets ?? [])].map(x => x.actor).filter(Boolean);
      const patient = t.length === 1 ? t[0] : actor;
      if (patient.system?.alignment !== "heretic") {
        return ui.notifications?.warn(`Целебное Сало действует только на Хаосита — «${patient.name}» не он.`) || "не Хаосит";
      }
      const until = Number(patient.getFlag?.(NS, TALLOW_FLAG)) || 0;
      if (until > now()) return ui.notifications?.warn(`«${patient.name}»: Целебное Сало действует на цель раз в 24 часа.`) || "откат";
      const thr = tallowThreshold(patient.system?.corruption?.value, src);
      const roll = await new Roll("1d100").evaluate();
      const out = testOutcome(roll.total, thr);
      lines.push(`${esc(patient.name)}: тест Cor+10 +Cor ${esc(src.name)} (<b>${thr}</b>): <b>${roll.total}</b> — ${out.success ? `Успех (${out.deg})` : "Провал"}.`);
      if (out.success) {
        const heal = tallowHeal(out.deg);
        const { healActor } = await import("./heal-target.mjs");
        const res = patient.isOwner ? await healActor(patient, heal.wounds, { healer: actor }) : null;
        lines.push(res ? `Вылечено Ран: <b>${res.applied}</b>.` : `Вылечите <b>${heal.wounds}</b> Ран (цель не ваша — запишет Мастер).`);
        if (heal.crits) lines.push(`Снимается Критических Эффектов: <b>${heal.crits}</b> (по 1 за 5 Успехов) — выберите какие.`);
      }
      if (patient.isOwner) await patient.setFlag(NS, TALLOW_FLAG, now() + DAY);
      await item.setFlag(NS, FETISH_FLAG, { ...d, charges: left });
      await card(actor, def.label, lines);
      return undefined;
    }
    case "anathemasBane":
      lines.push(`До конца сцены атаки получают Felling (4) против Космодесантников и игнорируют органы Геносемени, кроме Сус-ан (органы — решает Мастер).`);
      break;
    case "heartOfPower": {
      const top = topChars(src);
      await addEffect(item, `${def.label}: ${src.name}`, heartOfPowerChanges(src, actor.system));
      lines.push(`До конца сцены Характеристики не ниже, чем у ${esc(src.name)}: ${top.map(([k, v]) => `${charLabel(k)} ${v}`).join(", ")}.`);
      break;
    }
    case "echoOfMastery": {
      const top = topSkills(src);
      await addEffect(item, `${def.label}: ${src.name}`, echoOfMasteryChanges(src, actor.system));
      lines.push(`До конца сцены Навыки не ниже, чем у ${esc(src.name)}: ${top.map(([k]) => esc(skillLabel(k))).join(", ") || "—"}. Mastery по ним — отметьте за столом.`);
      break;
    }
    case "blackTongue":
      lines.push(`Выпавший Феномен или Прорыв заменён Прорывом «Тёмный Призыв»: является демон бога, враждебного ${src.patron ? `покровителю ${esc(src.name)} (${esc(src.patron)})` : `покровителю ${esc(src.name)}`}.`);
      break;
    case "riftShard": {
      const picked = await pickRiftPowers(src);
      if (!picked) return "отменено";
      if (picked.length) await actor.createEmbeddedDocuments("Item", picked);
      lines.push(`Навсегда в понимании: <b>${picked.map(p => esc(p.name)).join(", ") || "—"}</b>; до конца сцены их можно манифестировать.`);
      break;
    }
  }
  await item.setFlag(NS, FETISH_FLAG, { ...d, charges: left });
  if (def.lasting) {
    const { activateItemUntil } = await import("../apps/item-activation.mjs");
    await activateItemUntil(item, { label: def.label, text: "Длительный эффект Фетиша." });
  }
  await card(actor, def.label, lines);
  return undefined;
}

/** Осколок Разлома: выбрать до 3 сил умершего. null — отмена. */
async function pickRiftPowers(src) {
  const powers = riftShardPowers(src);
  if (powers.length <= 3) return powers;
  const html = powers.map((p, i) => `<label style="display:block"><input type="checkbox" name="p" value="${i}"> ${esc(p.name)}</label>`).join("");
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Осколок Разлома — 3 силы" },
    content: `<p>Выберите до трёх психосил умершего:</p>${html}`,
    ok: { label: "Взять", callback: (_e, btn) => [...btn.form.querySelectorAll("input[name=p]:checked")].map(i => Number(i.value)) },
    rejectClose: false
  });
  if (!res) return null;
  return res.slice(0, 3).map(i => powers[i]).filter(Boolean);
}
