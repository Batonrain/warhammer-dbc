// module/combat/censer.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Кадило (мод булавы, молота или кистеня; core стр. 222; справка Аудита
//  «Моды оружия» И-7): «В оружие встроено кадило, распыляющее газ или дым при
//  каждом взмахе. При каждой атаке (даже если она промахнулась) цель и
//  атакующий персонаж получают попадание газом или дымом, которым кадило
//  заправлено (имеет бак на 20 зарядов)».
//
//  Заправка (ответ Сергея 26.12, М6А; книга стр. 285): газ — порциями яда из Химии,
//  порция даёт столько зарядов, сколько «Эффект» газа («количество использований одной
//  порции… зарядов газа для газовой бомбы или кадила»); дым — Дымовой Гранатой на полный
//  бак. Порции и граната тратятся; заправки «из компендиума» нет. Кнопка «Перезарядить»
//  бака — sheets/tabs/gear.mjs::rechargeWeaponMod.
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
import { rollModeData } from "../helpers/test-card.mjs";
import { itemHasName } from "../rules/predicates.mjs";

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

/** Зарядов кадила в одной порции газа — «Эффект : N» книги; 0 — в кадило нельзя (ТП-III — «только в газовую бомбу»). */
export const CENSER_GAS_CHARGES = { "Choking Gas": 5, "Tear Gas": 5, "Hallucinogen": 10, "Thorn": 10, "Midnighter": 10 };
export function censerGasCharges(item) {
  if (item?.system?.drugCategory !== "poison" || !/^gas/.test(String(item.system?.deliveryMethod ?? ""))) return 0;
  return Object.entries(CENSER_GAS_CHARGES).find(([n]) => itemHasName(item, n))?.[1] ?? 0;
}
const isSmokeGrenade = sys => sys?.weaponType === "grenade" && propKeys(sys).includes("smoke");

/** Чем можно заправить: свои порции газа из Химии и свои Дымовые гранаты (пустые — нет). */
export function censerFillOptions(owner) {
  const out = [];
  for (const i of owner?.items ?? []) {
    const qty = Number(i.system?.quantity ?? 1) || 0;
    if (qty <= 0) continue;
    const per = i.type === "weapon" ? 0 : censerGasCharges(i);
    if (per > 0) out.push({ kind: "gas", name: i.name, uuid: i.uuid, perPortion: per, qty });
    else if (i.type === "weapon" && isSmokeGrenade(i.system)) out.push({ kind: "smoke", name: i.name, uuid: i.uuid, perPortion: 0, qty });
  }
  return out;
}

/** Сколько потратить и сколько станет зарядов. Другой газ в баке сливается — бак с нуля. */
export function censerRefillPlan({ kind, have, max, sameFill, perPortion, qty }) {
  if (kind === "smoke") return { portions: 1, charges: max };
  const start = sameFill ? Math.min(have, max) : 0;
  const portions = Math.min(Math.ceil((max - start) / perPortion), qty);
  return { portions, charges: Math.min(max, start + portions * perPortion) };
}

/** Списать заправку: порции газа (предмет остаётся и с нулём — по нему кадило знает свой газ), граната — как брошенная. */
export async function consumeCenserFill(fill, portions) {
  const item = await fromUuid(fill.uuid).catch(() => null);
  if (!item) return;
  const qty = Number(item.system?.quantity) || 0;
  if (fill.kind === "gas") await item.update({ "system.quantity": Math.max(0, qty - portions) });
  else if (qty > 1) await item.update({ "system.quantity": qty - 1 });
  else await item.delete();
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

/** Выбор заправки из своих порций газа и Дымовых гранат. null — отмена или выбирать не из чего. */
export async function pickCenserFill(mod) {
  const options = censerFillOptions(mod?.parent);
  if (!options.length) { ui.notifications?.warn("Нечем заправить Кадило: нужна порция газа из Химии (Душащий Газ, Слезоточивый Газ…) или Дымовая Граната."); return null; }
  const cur = mod.system?.censerFill?.uuid ?? "";
  const label = o => o.kind === "gas" ? `${o.name} — порция ${o.perPortion} зарядов, есть ${o.qty}` : `${o.name} — полный бак дыма, есть ${o.qty}`;
  const pick = await foundry.applications.api.DialogV2.prompt({
    window: { title: `${mod.name}: заправка` },
    content: `<div class="form-group"><label>Газ или дым</label><select name="fill">${options.map(o =>
      `<option value="${esc(o.uuid)}"${o.uuid === cur ? " selected" : ""}>${esc(label(o))}</option>`).join("")}</select></div>`,
    ok: { label: "Заправить", callback: (_ev, button) => button.form.elements.fill.value },
    rejectClose: false
  }).catch(() => null);
  return options.find(o => o.uuid === pick) ?? null;
}

/** Предмет заправки для описания попадания: свой (по uuid), иначе тот же по имени из компендиума (бак уже оплачен). */
async function censerFillDoc(fillName, uuid) {
  const own = uuid ? await fromUuid(uuid).catch(() => null) : null;
  if (own) return own;
  for (const key of ["warhammer-dbc.chemistry", "warhammer-dbc.weapons"]) {
    const pack = game.packs?.get(key);
    const hit = pack ? [...await pack.getIndex()].find(e => e.name === fillName) : null;
    if (hit) return pack.getDocument(hit._id);
  }
  return null;
}

/** Кнопка «газ из Химии → получатель»: яд применяется обычным applyDrug разовой дозой (порция уже в баке). */
function gasButton(mod, fill, recipient) {
  return `<button class="wh-censer-gas-btn" type="button" data-mod-uuid="${esc(mod.uuid)}" data-recipient-uuid="${esc(recipient.uuid)}"
    >Газ «${esc(fill.name)}» → ${esc(recipient.name)}</button>`;
}

/** Нажатие кнопки газа: разовая доза на листе владельца Кадила → applyDrug на получателя → доза убирается (как яд клыков Наги). */
export async function applyCenserGas(modUuid, recipientUuid) {
  const mod = await fromUuid(modUuid).catch(() => null);
  const rdoc = await fromUuid(recipientUuid).catch(() => null);
  const owner = mod?.parent, recipient = rdoc?.actor ?? rdoc;
  const fill = mod ? await censerFillDoc(mod.system?.censerFill?.name, mod.system?.censerFill?.uuid) : null;
  if (!owner || !recipient || !fill) return ui.notifications?.warn("Кадило: газ или получатель не найдены.");
  const data = fill.toObject();
  delete data._id;
  data.system.quantity = 1;
  const [dose] = await owner.createEmbeddedDocuments("Item", [data]);
  const { applyDrug } = await import("../sheets/tabs/drugs.mjs");
  try { await applyDrug(owner, dose, recipient); }
  finally { if (owner.items.get(dose.id)) await owner.deleteEmbeddedDocuments("Item", [dose.id]).catch(() => {}); }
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
  // Граната дыма после заправки уже потрачена — описание берётся из компендиума по имени, бак тот же.
  const fill = await censerFillDoc(fillName, mod.system?.censerFill?.uuid);
  if (!fill) return ChatMessage.create({ speaker, content: `<div class="roll-allout-note">🏺 «${esc(mod.name)}»: заправка «${esc(fillName)}» не найдена — газа нет.</div>` });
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
  const isChem = fill.type === "drug";
  for (const r of recipients) {
    if (isChem) { blocks.push(`<div class="roll-threshold">${esc(r.name)}:</div>${gasButton(mod, fill, r)}`); continue; }
    const btns = [];
    if (parts.damage) btns.push(await damageButton(sys, r, actor, rolls));
    const fx = parts.effectProps.length
      ? buildTargetEffectButtons(resolveWeaponPropsList(parts.effectProps), { hit: true, forceActor: r, gas: parts.damage ? "" : "breath" }) : "";
    if (btns.length || fx) blocks.push(`<div class="roll-threshold">${esc(r.name)}:</div>${btns.join("")}${fx}`);
  }
  const content = `<div class="wh-roll-result"><div class="roll-header">${lines.join("<br>")}</div>${
    blocks.length ? `<div class="roll-apply-dmg-section">${blocks.join("")}</div>` : ""}</div>`;
  await ChatMessage.create(rollModeData({ speaker, content, rolls }));
}
