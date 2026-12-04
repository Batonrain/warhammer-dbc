// module/combat/ace-operator.mjs
// Ас Оператор / Ace Operator (Талант Пилота): «Персонаж может потратить Очко Бесчестия, чтобы
// уменьшить число Провалов на вождение техники на A.b, потенциально превращая Провал в Успех, но не
// больше 1 Успеха.» Кнопка на проваленных карточках Виража и Трудного Ландшафта (combat/vehicle.mjs):
// Очко платит водитель, раз на карточку; новая карточка пересчитывает последствия.
// Встречный Вираж против Тарана (584-a-b): кнопка у каждой стороны, чей Operate провален, — у водителя
// Виража и у водителя таранящей машины; новая карточка заново сравнивает стороны (resolveOpposed).

import { esc, _degWord } from "../helpers/utils.mjs";
import { postTestCard, outcomeHtml } from "../helpers/test-card.mjs";
import { runCardOnce } from "./card-once.mjs";
import { actorHasInfamyPoint, actorInfamyPath, spendFromInfamyPool } from "../apps/infamy-points.mjs";
import { hasItemNamed } from "../rules/req-atom.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";

/** Одно Очко Бесчестия общей точкой пула (временный запас первым, Пустота Парии запрещает). */
async function spendInfamyPoint(actor, what) {
  if (!actorHasInfamyPoint(actor)) { ui.notifications?.warn(`Нет Очка Бесчестия — ${what} не активирован.`); return false; }
  const path = actorInfamyPath(actor);
  const spend = await spendFromInfamyPool(actor, 1, path);
  if (!spend) return false;
  if (spend.poolSpent) await actor.update({ [path]: spend.poolValue });
  return true;
}

export const hasAceOperator = actor => hasItemNamed(actor, "Ace Operator", ["talent"]);

/** Сколько Провалов остаётся после Аса Оператора (0 — Успех на 1 Успех). */
export function aceOperatorLeft(failures, agilityBonus) {
  return Math.max(0, (Number(failures) || 0) - Math.max(0, Number(agilityBonus) || 0));
}

/** Сторона теста вождения по броску и Порогу: {success, deg}. */
export function driveSide(rv, threshold) {
  const r = Number(rv) || 0, t = Number(threshold) || 0;
  const success = r <= t;
  return { success, deg: Math.floor(Math.abs(t - r) / 10) + 1, threshold: t };
}

/** Сторона после Аса Оператора: Провалов меньше на A.b; ноль — Успех на 1 Успех. */
export function aceOperatorSide(side, agilityBonus) {
  if (side.success) return side;
  const left = aceOperatorLeft(side.deg, agilityBonus);
  return left === 0 ? { ...side, success: true, deg: 1 } : { ...side, deg: left };
}

/**
 * Встречный Вираж против Тарана после Аса Оператора одной из сторон.
 * side — "swerve" (водитель Виража) или "ram" (водитель таранящей машины).
 * @returns {{swerve:object, ram:object, swerveWins:boolean}}
 */
export function aceOperatorRamContest({ mineRv, mineTh, ramRv, ramTh }, side, agilityBonus) {
  let swerve = driveSide(mineRv, mineTh), ram = driveSide(ramRv, ramTh);
  if (side === "swerve") swerve = aceOperatorSide(swerve, agilityBonus);
  else ram = aceOperatorSide(ram, agilityBonus);
  const res = resolveOpposed(swerve, ram);
  return { swerve, ram, swerveWins: swerve.success && res.winner === "mine" };
}

/**
 * Кнопка для проваленной карточки вождения. kind: "terrain" | "swerve" | "swerveRam".
 * Для swerveRam: side ("swerve"/"ram"), mine/ram — {rv, threshold} обеих сторон, target — машина,
 * совершавшая Вираж (у кнопки таранящего vehicle — сам таран).
 */
export function aceOperatorButtonHtml(driver, vehicle, { kind, failures, hits = 1, walker = false, side = "", mine = null, ram = null, target = null } = {}) {
  if (!driver || !vehicle || !(failures > 0) || !hasAceOperator(driver)) return "";
  const ab = Number(driver.system?.characteristics?.ag?.bonus) || 0;
  const contest = kind === "swerveRam"
    ? ` data-side="${side}" data-mine-rv="${mine?.rv}" data-mine-th="${mine?.threshold}" data-ram-rv="${ram?.rv}" data-ram-th="${ram?.threshold}" data-target-uuid="${esc(target?.uuid ?? vehicle.uuid)}"`
    : "";
  const who = kind === "swerveRam" ? (side === "ram" ? ` (таранящий: ${esc(driver.name)})` : ` (Вираж: ${esc(driver.name)})`) : "";
  return `<div class="roll-defense-section"><button type="button" class="wh-ace-operator-btn"
    data-driver-uuid="${esc(driver.uuid)}" data-vehicle-uuid="${esc(vehicle.uuid)}" data-kind="${kind}"
    data-failures="${failures}" data-hits="${hits}" data-walker="${walker ? 1 : 0}"${contest}
    title="Потратить Очко Бесчестия: Провалов меньше на A.b (${ab}), не больше 1 Успеха">⚜ Ас Оператор${who}: Очко Бесчестия → −${ab} Провалов</button></div>`;
}

/**
 * Кнопка на проваленной карточке Навыка «Вождение» с листа: «уменьшить число Провалов на вождение
 * техники» — не только Вираж и Ландшафт, но и любой другой тест Operate.
 */
export function aceOperatorSkillButtonHtml(actor, { skill = "", group = "", success = false, deg = 0, label = "" } = {}) {
  if (success || !(deg > 0) || (skill !== "operate" && group !== "operate") || !hasAceOperator(actor)) return "";
  const ab = Number(actor.system?.characteristics?.ag?.bonus) || 0;
  return `<div class="roll-defense-section"><button type="button" class="wh-ace-operator-btn"
    data-driver-uuid="${esc(actor.uuid)}" data-kind="skill" data-failures="${deg}" data-label="${esc(label)}"
    title="Потратить Очко Бесчестия: Провалов меньше на A.b (${ab}), не больше 1 Успеха">⚜ Ас Оператор: Очко Бесчестия → −${ab} Провалов</button></div>`;
}

/** Метка «уже использован» на карточке: во встречном с Тараном — своя у каждой стороны. */
export function aceOperatorOnceKey(ds) {
  if (ds?.kind !== "swerveRam") return "aceOperatorUsed";
  return ds.side === "ram" ? "aceOperatorUsedRam" : "aceOperatorUsedSwerve";
}

export async function useAceOperator(message, ds) {
  const driver = await fromUuid(ds.driverUuid).catch(() => null);
  const skillCard = ds.kind === "skill";
  const vehicle = skillCard ? null : await fromUuid(ds.vehicleUuid).catch(() => null);
  if (!driver || (!vehicle && !skillCard)) return ui.notifications.warn("⚠️ Водитель или машина не найдены.");
  if (!driver.isOwner && !game.user.isGM) return ui.notifications.warn("⚠️ Тратить Очко может только владелец водителя.");
  const onceKey = aceOperatorOnceKey(ds);
  return runCardOnce(message, onceKey, async () => {
    if (!(await spendInfamyPoint(driver, "Ас Оператор"))) return false;
    const failures = Number(ds.failures) || 0;
    const ab = Number(driver.system?.characteristics?.ag?.bonus) || 0;
    const left = aceOperatorLeft(failures, ab);
    const head = `Ас Оператор (${esc(driver.name)}): Провалов ${failures} − A.b ${ab}`;
    let outcome, sections = [];
    if (skillCard) {
      outcome = left === 0
        ? outcomeHtml(true, `${head} — ${esc(ds.label || "тест")}: Успех, 1 Успех.`)
        : outcomeHtml(false, `${head} — ${esc(ds.label || "тест")}: Провал, ${left} ${_degWord(left)}.`);
    } else if (ds.kind === "swerveRam") {
      const { swerve, ram, swerveWins } = aceOperatorRamContest(
        { mineRv: ds.mineRv, mineTh: ds.mineTh, ramRv: ds.ramRv, ramTh: ds.ramTh }, ds.side, ab);
      const mineSide = ds.side === "ram" ? ram : swerve;
      const sideText = mineSide.success
        ? `${head} — Успех, 1 Успех.`
        : `${head} — всё ещё Провал, ${mineSide.deg} ${_degWord(mineSide.deg)}.`;
      const score = `Вираж: ${swerve.success ? "Успех" : "Провал"} ${swerve.deg} ${_degWord(swerve.deg)}; `
        + `Таран: ${ram.success ? "Успех" : "Провал"} ${ram.deg} ${_degWord(ram.deg)}.`;
      outcome = outcomeHtml(ds.side === "ram" ? !swerveWins : swerveWins,
        `${sideText} ${score} ${swerveWins ? "Вираж выигрывает встречный — Таран мимо." : "Таран попадает."}`);
    } else if (ds.kind === "swerve") {
      outcome = left === 0
        ? outcomeHtml(true, `${head} — Вираж удался, 1 Успех: снимает одно попадание.`)
        : outcomeHtml(false, `${head} — всё ещё Провал, ${left} ${_degWord(left)}.`);
    } else {
      const walker = ds.walker === "1";
      outcome = left === 0
        ? outcomeHtml(true, `${head} — Успех, 1 Успех. ${walker ? "Шагоход не спотыкается." : "Ходовая не повреждена."}`)
        : outcomeHtml(false, `${head} — Провал, ${left} ${_degWord(left)}.`);
      if (left > 0 && !walker) {
        sections.push(`<div class="roll-damage-section"><div class="roll-damage-label">Непоглощаемый урон в Ходовую: <b>${left}</b> (вместо урона с прошлой карточки)</div>
          <button class="wh-vehicle-track-dmg-btn" type="button" data-actor-id="${vehicle.id}" data-dmg="${left}">Применить ${left} урона в Ходовую (Структура)</button></div>`);
      }
    }
    const speaker = vehicle ?? driver;
    await postTestCard(speaker, { icon: "⚜", title: `Ас Оператор — ${esc(speaker.name)}`, outcome, sections }, { sound: false });
    return true;
  }, "Ас Оператор с этой карточки уже использован.");
}

// ── Танковый Командир / Tank Commander ──────────────────────────────────────
// «Когда персонаж занимает станцию командира машины, весь экипаж может действовать в Инициативу
// командира.» Кнопка Таланта: экипаж машины, где носитель сидит на станции commander, получает его
// Инициативу (чуть ниже — порядок внутри экипажа сохраняется, командир первым).

export const hasTankCommander = actor => hasItemNamed(actor, "Tank Commander", ["talent"]);

/** Машина, где актор на станции командира. */
export function commandedVehicle(actor, vehicles) {
  return [...(vehicles ?? [])].find(v => v?.type === "vehicle" && (v.system?.stations ?? [])
    .some(s => String(s?.role ?? "").trim().toLowerCase() === "commander" && s?.uuid
      && (s.uuid === actor?.uuid || s.uuid === actor?.token?.uuid))) ?? null;
}

/**
 * «Командир может раз в Ход за свободное действие дать членам экипажа Короткую Команду»: все, до кого
 * Команда доходит, сидят на станциях его машины.
 */
export function tankCommanderFreeCommand(commander, recipients, vehicles) {
  if (!commander || !hasTankCommander(commander)) return false;
  const vehicle = commandedVehicle(commander, vehicles);
  const list = (recipients ?? []).filter(a => a && a.uuid !== commander.uuid);
  if (!vehicle || !list.length) return false;
  const crew = new Set((vehicle.system?.stations ?? []).map(s => s?.uuid).filter(Boolean));
  return list.every(a => crew.has(a.uuid));
}

/** Новые Инициативы экипажа: командир first, остальные — init − 0.01×k. */
export function crewInitiatives(commanderInit, crewIds) {
  return crewIds.map((id, k) => ({ id, value: Math.round((Number(commanderInit) - 0.01 * (k + 1)) * 100) / 100 }));
}

export async function useTankCommander(actor) {
  if (!actor || !hasTankCommander(actor)) return ui.notifications.warn("⚠️ У актора нет Таланта Танковый Командир.");
  const combat = game.combat;
  if (!combat) return ui.notifications.warn("⚠️ Нет боя.");
  const vehicle = commandedVehicle(actor, game.actors);
  if (!vehicle) return ui.notifications.warn("⚠️ Персонаж не сидит на станции командира машины (вкладка «Экипаж»).");
  const me = combat.combatants.find(c => c.actor?.uuid === actor.uuid || c.actorId === actor.id);
  if (!me || me.initiative == null) return ui.notifications.warn("⚠️ Сначала бросьте Инициативу командира.");
  const crewUuids = (vehicle.system?.stations ?? []).map(s => s?.uuid).filter(u => u && u !== actor.uuid);
  const crew = combat.combatants.filter(c => c.id !== me.id && crewUuids.includes(c.actor?.uuid));
  if (!crew.length) return ui.notifications.warn("⚠️ Никого из экипажа нет в бою.");
  if (!game.user.isGM && crew.some(c => !c.isOwner)) return ui.notifications.warn("⚠️ Менять Инициативу чужого экипажа может ГМ.");
  for (const { id, value } of crewInitiatives(me.initiative, crew.map(c => c.id))) await combat.setInitiative(id, value);
  await postTestCard(actor, {
    icon: "🛡", title: `Танковый Командир — ${esc(vehicle.name)}`,
    lines: [`<div class="roll-threshold">Экипаж (${crew.map(c => esc(c.name)).join(", ")}) действует в Инициативу командира ${esc(actor.name)} (${me.initiative}). Короткая Команда, если все подчинённые — экипаж машины, раз в Ход стоит свободного действия.</div>`]
  }, { sound: false });
}
