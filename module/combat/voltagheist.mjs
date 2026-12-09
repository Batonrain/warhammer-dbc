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
//     system.sustained, создание и удаление чуда, проход по миру на ready —
//     warhammer-dbc.mjs);
//   • Капелла — rules/voltagheist.mjs::chapelExpired: в бою — до начала
//     следующего Хода жреца (clearChapelShields из hooks.mjs) или до конца боя;
//     вне боя — одно отражение. Истёкший щит конвейер не бросает
//     (voltagheistShieldExpired) и убирает.
//
//  Капелла почти всегда на ЧУЖОМ персонаже: щит кладёт владелец союзника или
//  ГМ через combat/gm-relay.mjs (операция voltagheistChapel), а не клиент жреца.
// ════════════════════════════════════════════════════════════════════════════

import {
  VOLTAGHEIST_FLAG, VOLTAGHEIST_CHARGES_FLAG,
  voltagheistShieldSustained, voltagheistProfile, voltagheistBlockCost,
  voltagheistCharges, chargesAfterBlock, chapelExpired, chapelMark
} from "../rules/voltagheist.mjs";
import { energyShortfall } from "../rules/tech-process.mjs";
import { coilsTechBonus } from "../rules/electropriest.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
const ICON = "systems/warhammer-dbc/assets/item-icons/forcefield.svg";

export const markOf = item => item?.getFlag?.(NS, VOLTAGHEIST_FLAG) ?? item?.flags?.[NS]?.[VOLTAGHEIST_FLAG] ?? null;
const itemsOf = actor => actor?.items?.contents ?? [...(actor?.items ?? [])];
const shieldsOf = (actor, kind) => itemsOf(actor).filter(i => i.type === "forcefield" && markOf(i)?.kind === kind);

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

/** Бой, в котором жрец — участник (для срока Капеллы), или "". */
function casterCombatId(caster) {
  const c = globalThis.game?.combat;
  if (!c?.started) return "";
  const inIt = [...(c.combatants ?? [])].some(cb => cb.actor === caster || cb.actor?.uuid === caster?.uuid);
  return inIt ? c.id : "";
}

/**
 * Положить щит Капеллы на союзника (выполняет тот, у кого есть права: владелец
 * союзника или ГМ — combat/gm-relay.mjs). Повторная Капелла того же жреца
 * заменяет прежний щит.
 */
export async function placeChapelShield(ally, caster) {
  if (!ally || !caster) return;
  const old = shieldsOf(ally, "chapel").filter(i => markOf(i)?.casterUuid === caster.uuid);
  if (old.length) await ally.deleteEmbeddedDocuments("Item", old.map(i => i.id));
  const { rating } = voltagheistProfile({ kind: "chapel" }, caster);
  const mark = chapelMark(caster.uuid, { combatId: casterCombatId(caster), worldTime: globalThis.game?.time?.worldTime ?? 0 });
  await ally.createEmbeddedDocuments("Item", [shieldData({ name: `Вольтагейст Капелла (${caster.name})`, rating, mark })]);
}

/**
 * Капелла: союзникам-целям — купол «против этой атаки и до начала следующего
 * Хода техножреца». Первое отражение бесплатно.
 * @returns {Promise<string[]>} имена тех, кому щит отправлен
 */
export async function grantChapelShields(caster, targets) {
  const { writeToTarget } = await import("./gm-relay.mjs");
  const got = [];
  for (const ally of targets) {
    if (!ally) continue;
    if (await writeToTarget(ally, { kind: "voltagheistChapel" }, caster)) got.push(ally.name);
  }
  return got;
}

/** Все акторы мира и несвязанные токены сцены — где может лежать Капелла. */
function worldActors() {
  const seen = new Set(), out = [];
  const add = a => { if (a && !seen.has(a.uuid)) { seen.add(a.uuid); out.push(a); } };
  for (const a of globalThis.game?.actors ?? []) add(a);
  for (const t of globalThis.canvas?.tokens?.placeables ?? []) add(t.actor);
  return out;
}

/** Снимает щиты Капеллы этого жреца (начало его Хода, конец боя). */
export async function clearChapelShields(caster) {
  if (!caster?.uuid) return;
  for (const a of worldActors()) {
    const ids = shieldsOf(a, "chapel").filter(i => markOf(i)?.casterUuid === caster.uuid).map(i => i.id);
    if (ids.length) await a.deleteEmbeddedDocuments("Item", ids);
  }
}

/** Истёк ли щит Капеллы (конвейер щитов его пропускает). */
export function voltagheistShieldExpired(item) {
  const mark = markOf(item);
  if (mark?.kind !== "chapel") return false;
  return chapelExpired(mark, {
    combatExists: id => !!globalThis.game?.combats?.get?.(id),
    worldTime: globalThis.game?.time?.worldTime ?? 0
  });
}

/** Техножрец, держащий этот щит (для Щита — сам носитель). */
function casterOf(shieldItem, holder) {
  const mark = markOf(shieldItem);
  if (!mark || mark.kind === "shield" || !mark.casterUuid) return holder;
  return fromUuidSync(mark.casterUuid) ?? null;
}

/** Профиль щита Вольтагейст на этот бросок или null — щит не Вольтагейст. choice — { vestments } из окна. */
export function voltagheistShieldProfile(shieldItem, holder, choice = {}) {
  const mark = markOf(shieldItem);
  if (!mark) return null;
  const caster = casterOf(shieldItem, holder);
  return { mark, caster, ...voltagheistProfile(mark, caster ?? holder, choice) };
}

/**
 * Окно на каждое попадание (книга: «при каждом попадании выбирает, применять
 * щит или нет», Риза — «до броска на щит может»): применить / с Ризой / нет.
 * Видит тот, кто применяет урон (как Гниль Внутри и Фульгуритовое Ядро).
 * @returns {Promise<{apply:boolean, vestments:boolean}>}
 */
export async function askVoltagheistUse(shieldItem, holder, { rawDamage = 0 } = {}) {
  const p = voltagheistShieldProfile(shieldItem, holder);
  if (!p) return { apply: true, vestments: false };
  const mark = p.mark;
  const costNote = mark.kind === "chapel" && mark.freeBlock ? "первое отражение бесплатно" : `отражение стоит ${voltagheistBlockCost(mark).energy} ⚡ жрецу (Компенсатор)`;
  const buttons = [
    { action: "apply", label: `Применить (1-${p.rating})`, default: true },
    ...(p.vestmentsRating != null ? [{ action: "vestments", label: `С Ризой (1-${p.vestmentsRating}, +1 ⚡)` }] : []),
    { action: "skip", label: "Не применять" }
  ];
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: esc(shieldItem.name) },
    content: `<p>${esc(holder?.name ?? "")}: попадание, урон ${Number(rawDamage) || 0}. Применить «${esc(shieldItem.name)}»? Успешное ${costNote}.</p>`,
    buttons, rejectClose: false
  });
  if (res === "skip") return { apply: false, vestments: false };
  return { apply: true, vestments: res === "vestments" };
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
    if (mark.oneShot) {
      // Вне боя Капелла — «против этой атаки»: отразила — ушла.
      await shieldItem.delete?.();
      lines.push("Капелла вне боя защищала только от этой атаки — щит снят.");
    } else {
      await shieldItem.setFlag(NS, VOLTAGHEIST_FLAG, { ...mark, freeBlock: false });
    }
  } else {
    const { rollCompensator } = await import("../sheets/tabs/tech.mjs");
    // Подставное чудо Мотивотеургии с Компенсатором (X): тот же бонус Катушек Электрожреца, что при активации.
    const pseudo = { type: "techPower", name: "Вольтагейст", system: { discipline: "motivotheurgy", miracleType: "compensator", rating: cost.compX, extraTypes: [] } };
    const comp = await rollCompensator(caster, pseudo, cost.energy, { extraBonus: coilsTechBonus(caster, pseudo).test });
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

/** Проход по миру (ГМ, ready): Щит в Процессах без купола — выдать (миры до core-7 п.6); истёкшие Капеллы — убрать. */
export async function syncAllVoltagheistShields() {
  for (const a of worldActors()) {
    const stale = shieldsOf(a, "chapel").filter(voltagheistShieldExpired).map(i => i.id);
    if (stale.length) await a.deleteEmbeddedDocuments("Item", stale);
    if (itemsOf(a).some(i => i.type === "techPower" && i.system?.sustained) || shieldsOf(a, "shield").length) {
      await syncVoltagheistShield(a);
    }
  }
}
