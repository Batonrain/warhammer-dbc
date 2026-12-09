// module/combat/censer.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Кадило (мод булавы, молота или кистеня; core стр. 222; справка Аудита
//  «Моды оружия» И-7): «В оружие встроено кадило, распыляющее газ или дым при
//  каждом взмахе. При каждой атаке (даже если она промахнулась) цель и
//  атакующий персонаж получают попадание газом или дымом, которым кадило
//  заправлено (имеет бак на 20 зарядов)».
//
//  Заправка — граната с газом или дымом (Дымовая, Галлюциногенная, Моровая…):
//  выбирается кнопкой «Перезарядить» бака (sheets/tabs/gear.mjs::rechargeWeaponMod),
//  список — газовые гранаты персонажа, а если их нет — из компендиума оружия.
//  Сама граната при этом не тратится: книга говорит только о баке.
//
//  После каждой рукопашной атаки этим оружием (combat/attack.mjs) — минус
//  заряд и карточка: дым — облако на атакующем (его радиус — Smoke (X)
//  гранаты); урон гранаты — кнопки «Применить урон» цели и себе; свойства
//  газа (Toxic, Hallucinogenic…) — их обычные кнопки эффекта на цель и на себя.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { resolveWeaponPropsList, buildTargetEffectButtons } from "./weapon-properties.mjs";
import { bloodHitLocation } from "../rules/blood-replacement.mjs";
import { HIT_LOCATIONS } from "../constants/combat.mjs";

/** Свойства, по которым граната считается газом или дымом. */
export const CENSER_GAS_PROPS = new Set(["smoke", "hallucinogenic", "toxic"]);

const propKeys = sys => (Array.isArray(sys?.weaponProps) ? sys.weaponProps : []).map(p => typeof p === "string" ? p : p?.key);

/**
 * Граната с газом или дымом — годится для заправки. Дым и галлюциноген — всегда; яд (Toxic) — только у
 * химической гранаты или без урона: осколочная с ядом (урон X) — не газ (ревью 01.12).
 */
export function isGasGrenade(sys) {
  if (sys?.weaponType !== "grenade") return false;
  const keys = propKeys(sys);
  if (keys.includes("smoke") || keys.includes("hallucinogenic")) return true;
  return keys.includes("toxic") && (!String(sys.damage ?? "").trim() || sys.damageType === "chemical");
}

/** Мод Кадила на этом оружии (null — нет). */
export function censerModOn(weapon) {
  if (!weapon?.id) return null;
  return [...(weapon.parent?.items ?? [])].find(m => m?.type === "weaponMod"
    && m.system?.installedOn === weapon.id && m.system?.effects?.censer) ?? null;
}

/** Что делает попадание заправкой: дым (радиус), урон, свойства для кнопок эффекта. */
export function censerHitParts(sys) {
  const props = Array.isArray(sys?.weaponProps) ? sys.weaponProps : [];
  const smoke = props.find(p => p?.key === "smoke");
  return {
    smoke: smoke ? (Number(smoke.rating) || 0) : 0,
    damage: String(sys?.damage ?? "").trim(),
    effectProps: props.filter(p => p?.key && p.key !== "smoke" && p.key !== "blast")
  };
}

/** Выбор заправки: газовые гранаты персонажа, иначе — из компендиума оружия. null — отмена. */
export async function pickCenserFill(mod) {
  const owner = mod?.parent;
  let options = [...(owner?.items ?? [])].filter(i => i.type === "weapon" && isGasGrenade(i.system))
    .map(i => ({ name: i.name, uuid: i.uuid }));
  if (!options.length) {
    const pack = game.packs?.get("warhammer-dbc.weapons");
    const index = pack ? await pack.getIndex({ fields: ["system.weaponType", "system.weaponProps", "system.damage", "system.damageType"] }) : [];
    options = [...index].filter(e => isGasGrenade(e.system)).map(e => ({ name: e.name, uuid: e.uuid }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }
  if (!options.length) { ui.notifications?.warn("Нет гранат с газом или дымом для заправки Кадила."); return null; }
  const cur = mod.system?.censerFill?.uuid ?? "";
  const pick = await foundry.applications.api.DialogV2.prompt({
    window: { title: `${mod.name}: заправка` },
    content: `<div class="form-group"><label>Газ или дым</label><select name="fill">${options.map(o =>
      `<option value="${esc(o.uuid)}"${o.uuid === cur ? " selected" : ""}>${esc(o.name)}</option>`).join("")}</select></div>`,
    ok: { label: "Заправить", callback: (_ev, button) => button.form.elements.fill.value },
    rejectClose: false
  }).catch(() => null);
  return options.find(o => o.uuid === pick) ?? null;
}

/** Кнопка урона заправки по одному из двоих (цель или сам атакующий). */
async function damageButton(sys, recipient, attacker, rolls) {
  const roll = await new Roll(sys.damage).evaluate();
  const loc = bloodHitLocation((await new Roll("1d100").evaluate()).total, HIT_LOCATIONS);
  rolls.push(roll);
  return `<button class="wh-apply-dmg-btn" type="button" data-force-target="${esc(recipient.uuid)}"
    data-damage="${roll.total}" data-penetration="${Number(sys.penetration) || 0}" data-damage-type="${esc(sys.damageType || "impact")}"
    data-damage-subtype="${esc(sys.damageSubtype || "")}" data-hit-location="${loc}"
    data-weapon-name="Кадило" data-attacker="${esc(attacker.name)}" data-attacker-uuid="${esc(attacker.uuid)}">
    Урон газа ${roll.total} → ${esc(recipient.name)} (${loc})</button>`;
}

/**
 * После рукопашной атаки оружием с Кадилом: заряд −1 и карточка попаданий газом по цели и по себе.
 * Пустой бак или нет заправки — карточка-напоминание без попаданий.
 */
export async function censerAfterAttack(actor, weapon, target = null) {
  const mod = censerModOn(weapon);
  if (!mod || mod.system?.spent) return;
  const have = Number(mod.system?.charges?.value) || 0;
  const fillName = mod.system?.censerFill?.name || "";
  const speaker = ChatMessage.getSpeaker({ actor });
  if (have <= 0 || !fillName) {
    return ChatMessage.create({ speaker, content: `<div class="roll-allout-note">🏺 «${esc(mod.name)}»: ${have <= 0 ? "бак пуст" : "не заправлено"} — газа нет. Заправьте бак кнопкой «Перезарядить» на вкладке Бой.</div>` });
  }
  let fill = mod.system?.censerFill?.uuid ? await fromUuid(mod.system.censerFill.uuid).catch(() => null) : null;
  // Граната заправки исчезла (её бросили/удалили) — газ в баке тот же, но описание взять неоткуда: выбрать заново
  // (без ОД — бак не меняется); отказ — заряд не тратится.
  if (!fill) {
    const again = await pickCenserFill(mod);
    fill = again ? await fromUuid(again.uuid).catch(() => null) : null;
    if (!fill) return ChatMessage.create({ speaker, content: `<div class="roll-allout-note">🏺 «${esc(mod.name)}»: заправка «${esc(fillName)}» не найдена — газа нет.</div>` });
    await mod.update({ "system.censerFill.name": again.name, "system.censerFill.uuid": again.uuid });
  }
  await mod.update({ "system.charges.value": have - 1 });
  const sys = fill?.system ?? {};
  const parts = censerHitParts(sys);
  const rolls = [];
  const lines = [`🏺 <b>${esc(mod.name)}</b> («${esc(fillName)}», осталось ${have - 1}/${Number(mod.system?.charges?.max) || 0}): ${target ? `${esc(target.name)} и ` : ""}${esc(actor.name)} получают попадание газом.`];
  if (parts.smoke > 0) {
    try {
      const tok = actor.getActiveTokens?.()[0];
      if (tok && canvas?.ready) {
        const { blastCircleShape, pxPerMeter } = await import("./templates.mjs");
        const { createSmokeZone } = await import("../regions/difficult-terrain.mjs");
        const c = tok.center ?? { x: tok.x, y: tok.y };
        await createSmokeZone({ ...blastCircleShape(parts.smoke, pxPerMeter()), x: c.x, y: c.y }, `Дым: ${mod.name}`);
        lines.push(`🌫️ Дым (${parts.smoke} м) — облако на атакующем.`);
      }
    } catch (e) { console.warn("Warhammer DBC | Кадило — дым:", e); }
  }
  const recipients = [target, actor].filter(Boolean);
  const blocks = [];
  for (const r of recipients) {
    const btns = [];
    if (parts.damage) btns.push(await damageButton(sys, r, actor, rolls));
    const fx = parts.effectProps.length
      ? buildTargetEffectButtons(resolveWeaponPropsList(parts.effectProps), { hit: true, forceActor: r }) : "";
    if (btns.length || fx) blocks.push(`<div class="roll-threshold">${esc(r.name)}:</div>${btns.join("")}${fx}`);
  }
  const content = `<div class="wh-roll-result"><div class="roll-header">${lines.join("<br>")}</div>${
    blocks.length ? `<div class="roll-apply-dmg-section">${blocks.join("")}</div>` : ""}</div>`;
  await ChatMessage.create({ speaker, content, rolls });
}
