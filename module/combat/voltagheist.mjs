// module/combat/voltagheist.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Проводка Вольтагейст Щита, Капеллы, Ризы и Воздаяния (core-7 п.6). Правила
//  и числа — rules/voltagheist.mjs; здесь только Foundry.
//
//  Щит — встроенный Item типа "forcefield" (тот же примитив, что у
//  combat/turn-state-shield.mjs и Preservation): его бросает обычный конвейер
//  combat/damage.mjs::_rollActiveShield. Метка voltagheistShield на предмете
//  говорит конвейеру: рейтинг взять по I техножреца на момент броска
//  (voltagheistShieldProfile) и после успешного отражения отдать сюда —
//  заплатить ⚡ с тестом Компенсатора и начислить заряд Воздаяния.
//
//  Срок жизни:
//   • Щит — пока чудо в Процессах (syncVoltagheistShield на смену
//     system.sustained, warhammer-dbc.mjs updateItem/deleteItem);
//   • Капелла — до начала следующего Хода техножреца (clearChapelShields из
//     hooks.mjs, начало Хода) и до конца боя.
// ════════════════════════════════════════════════════════════════════════════

import {
  VOLTAGHEIST_FLAG, VOLTAGHEIST_CHARGES_FLAG, VOLTAGHEIST_CHAPEL_FLAG,
  voltagheistShieldSustained, voltagheistProfile, voltagheistBlockCost,
  voltagheistCharges, chargesAfterBlock
} from "../rules/voltagheist.mjs";
import { energyShortfall } from "../rules/tech-process.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
const ICON = "systems/warhammer-dbc/assets/item-icons/forcefield.svg";

const markOf = item => item?.getFlag?.(NS, VOLTAGHEIST_FLAG) ?? item?.flags?.[NS]?.[VOLTAGHEIST_FLAG] ?? null;
const shieldsOf = (actor, kind) => (actor?.items?.contents ?? [...(actor?.items ?? [])])
  .filter(i => i.type === "forcefield" && markOf(i)?.kind === kind);

function shieldData({ name, rating, mark }) {
  return {
    name, type: "forcefield", img: ICON,
    system: {
      shieldNature: "technological", shieldType: "dome",
      ratingMin: 1, ratingMax: rating, overloadThreshold: 0,
      currentRating: rating, isSpecialRating: false,
      equipped: true, status: "active", quality: "common", availability: 0, weight: 0
    },
    flags: { [NS]: { [VOLTAGHEIST_FLAG]: mark } }
  };
}

/** Щит техножреца есть, пока Вольтагейст Щит в Процессах. */
export async function syncVoltagheistShield(actor) {
  if (!actor?.items) return;
  const have = shieldsOf(actor, "shield");
  if (voltagheistShieldSustained(actor)) {
    if (have.length) return;
    const { rating } = voltagheistProfile({ kind: "shield" }, actor);
    await actor.createEmbeddedDocuments("Item", [shieldData({
      name: "Вольтагейст Щит (купол)", rating, mark: { kind: "shield", casterUuid: actor.uuid }
    })]);
  } else if (have.length) {
    await actor.deleteEmbeddedDocuments("Item", have.map(i => i.id));
  }
}

/**
 * Капелла: союзникам-целям — купол «против этой атаки и до начала следующего
 * Хода техножреца». Первое отражение бесплатно. Повторная Капелла на того же
 * союзника обновляет его щит, а не кладёт второй.
 * @returns {string[]} имена получивших
 */
export async function grantChapelShields(caster, targets) {
  const { rating } = voltagheistProfile({ kind: "chapel" }, caster);
  const uuids = [...(caster.getFlag?.(NS, VOLTAGHEIST_CHAPEL_FLAG) ?? [])];
  const got = [];
  for (const ally of targets) {
    if (!ally) continue;
    const old = shieldsOf(ally, "chapel").filter(i => markOf(i)?.casterUuid === caster.uuid);
    if (old.length) await ally.deleteEmbeddedDocuments("Item", old.map(i => i.id));
    const [made] = await ally.createEmbeddedDocuments("Item", [shieldData({
      name: `Вольтагейст Капелла (${caster.name})`, rating,
      mark: { kind: "chapel", casterUuid: caster.uuid, freeBlock: true }
    })]);
    if (made) { uuids.push(made.uuid); got.push(ally.name); }
  }
  await caster.setFlag(NS, VOLTAGHEIST_CHAPEL_FLAG, uuids);
  return got;
}

/** Снимает щиты Капеллы этого техножреца (начало его Хода, конец боя). */
export async function clearChapelShields(caster) {
  const uuids = caster?.getFlag?.(NS, VOLTAGHEIST_CHAPEL_FLAG);
  if (!Array.isArray(uuids) || !uuids.length) return;
  for (const u of uuids) {
    const it = await fromUuid(u).catch(() => null);
    if (it) await it.delete();
  }
  await caster.unsetFlag(NS, VOLTAGHEIST_CHAPEL_FLAG);
}

/** Техножрец, держащий этот щит (для Щита — сам носитель). */
function casterOf(shieldItem, holder) {
  const mark = markOf(shieldItem);
  if (!mark || mark.kind === "shield" || !mark.casterUuid) return holder;
  return fromUuidSync(mark.casterUuid) ?? null;
}

/** Профиль щита Вольтагейст на этот бросок или null — щит не Вольтагейст. */
export function voltagheistShieldProfile(shieldItem, holder) {
  const mark = markOf(shieldItem);
  if (!mark) return null;
  const caster = casterOf(shieldItem, holder);
  return { mark, caster, ...voltagheistProfile(mark, caster ?? holder) };
}

/**
 * После броска щита Вольтагейст: успешное отражение стоит ⚡ (с тестом
 * Компенсатора, нехватка — Усталостью) и даёт заряд Воздаяния (только Щит).
 * @returns {Promise<{html:string, rolls:Roll[]}>} строки и броски для карточки щита
 */
export async function onVoltagheistShieldRoll(shieldItem, profile, blocked) {
  if (!blocked || !profile) return { html: "", rolls: [] };
  const { mark, caster, vestments } = profile;
  if (!caster) return { html: `<div class="roll-threshold">Техножрец щита не найден — ⚡ не списана.</div>`, rolls: [] };
  const lines = [];
  if (vestments) lines.push(`Вольтагейст Риза: рейтинг до I, цена отражения и Компенсатор +1.`);
  const cost = voltagheistBlockCost(mark, { vestments });
  const upd = {};
  let rolls = [];
  if (cost.free) {
    lines.push("Первое отражение Капеллы — бесплатно.");
    await shieldItem.setFlag(NS, VOLTAGHEIST_FLAG, { ...mark, freeBlock: false });
  } else {
    const { rollCompensator } = await import("../sheets/tabs/tech.mjs");
    const comp = await rollCompensator(caster, { system: { miracleType: "compensator", rating: cost.compX, extraTypes: [] } }, cost.energy);
    rolls = comp.rolls;
    lines.push(comp.line);
    const pay = energyShortfall(caster.system?.energy?.value, comp.enCost);
    if (comp.enCost > 0) upd["system.energy.value"] = pay.energyAfter;
    if (pay.fatigue > 0) {
      const { fatigueChangeFields, announceFatigueChange } = await import("../sheets/tabs/conditions.mjs");
      const res = fatigueChangeFields(caster, (Number(caster.system?.fatigue?.value) || 0) + pay.fatigue);
      Object.assign(upd, res.fields);
      lines.push(`Не хватило ⚡ — ${esc(caster.name)} получает ${pay.fatigue} Усталости.`);
      if (Object.keys(upd).length) await caster.update(upd);
      await announceFatigueChange(caster, res);
    } else if (Object.keys(upd).length) {
      await caster.update(upd);
    }
    if (comp.enCost > 0 && !pay.fatigue) lines.push(`${esc(caster.name)}: −${comp.enCost} ⚡.`);
  }
  if (mark.kind === "shield") {
    const before = voltagheistCharges(caster);
    const after = chargesAfterBlock(before, "shield");
    if (after !== before) await caster.setFlag(NS, VOLTAGHEIST_CHARGES_FLAG, after);
    lines.push(`Заряды щита (Воздаяние): ${after}${after === before ? " — максимум" : ""}.`);
  }
  return { html: lines.map(l => l.startsWith("<") ? l : `<div class="roll-threshold" style="font-size:0.85em;">${l}</div>`).join(""), rolls };
}

/** Воздаяние: тратит все заряды, возвращает X. */
export async function spendRetributionCharges(actor) {
  const x = voltagheistCharges(actor);
  if (x > 0) await actor.setFlag(NS, VOLTAGHEIST_CHARGES_FLAG, 0);
  return x;
}
