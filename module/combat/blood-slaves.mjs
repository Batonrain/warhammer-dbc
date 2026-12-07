// module/combat/blood-slaves.mjs
// Рабы Крови и Твари Ночи Вампира (rules/vampire-thirst.mjs, 596-r5).
import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { chooseOne } from "./astartes-elite-ui.mjs";
import { BLOOD_SLAVE_FLAG, vampireStage, bloodSlaveAbilities, fiendObedienceRounds } from "../rules/vampire-thirst.mjs";

const NS = "warhammer-dbc";
const BESTIARY = "warhammer-dbc.bestiary";
const FIEND_NAME = "Night Fiend";

/**
 * Смерть констатирована (sheets/tabs/body.mjs::setDeceased): «Вампир знает, когда умер его Раб» —
 * шёпот владельцам Вампира и ГМу.
 */
export async function offerBloodSlaveDeath(slave) {
  const masterUuid = slave?.getFlag?.(NS, BLOOD_SLAVE_FLAG);
  if (!masterUuid) return false;
  const master = await fromUuid(masterUuid).catch(() => null);
  if (!master) return false;
  const whisper = [...(game.users ?? [])].filter(u => u.isGM || master.testUserPermission?.(u, "OWNER")).map(u => u.id);
  await postTestCard(master, {
    title: `Раб Крови — ${esc(master.name)}`,
    lines: [`<div class="roll-threshold">${esc(master.name)} чувствует: его Раб Крови <b>${esc(slave.name)}</b> умер.</div>`]
  }, { sound: false, whisper });
  return true;
}

/** Обратить выцеленную жертву (T) в Раба Крови: встречный W+0 vs W+0. */
export async function enslaveBloodSlave(actor) {
  if (!bloodSlaveAbilities(vampireStage(actor)).enslave) return ui.notifications.warn("⚠️ Рабов Крови Вампир создаёт со Стадии Пакта 3.") && "рано";
  const target = [...(game.user?.targets ?? [])][0]?.actor ?? null;
  if (!target || target === actor) return ui.notifications.warn("⚠️ Выцельте (T) высосанную досуха жертву.") && "нет цели";
  const pick = await chooseOne("Раб Крови", [
    { id: "test", label: `Встречный W+0: ${actor.name} против ${target.name}` },
    { id: "yield", label: `${target.name} проигрывает по своей воле` }], { prompt: "Урон в W жертвы не учитывается." });
  if (!pick) return "отмена";
  let won = pick.id === "yield", lines = [];
  if (!won) {
    const wv = Number(actor.system?.characteristics?.wp?.total) || 0;
    const wt = Number(target.system?.characteristics?.wp?.total) || 0;
    const [rv, rt] = [await new Roll("1d100").evaluate(), await new Roll("1d100").evaluate()];
    const ov = { ...testOutcome(rv.total, wv), threshold: wv }, ot = { ...testOutcome(rt.total, wt), threshold: wt };
    won = resolveOpposed(ov, ot).winner === "mine";
    lines = [`<div class="roll-threshold">${esc(actor.name)}: W ${wv}, бросок ${rv.total} — ${ov.success ? "успех" : "провал"} (${ov.deg}).</div>`,
      `<div class="roll-threshold">${esc(target.name)}: W ${wt}, бросок ${rt.total} — ${ot.success ? "успех" : "провал"} (${ot.deg}).</div>`];
  }
  if (won) {
    const upd = { [`flags.${NS}.${BLOOD_SLAVE_FLAG}`]: actor.uuid, "system.masterUuid": actor.uuid };
    if (target.isOwner) await target.update(upd);
    else ui.notifications.warn(`«${target.name}» не ваш — ГМ, отметьте его Хозяина (${actor.name}) на листе.`);
  }
  await postTestCard(actor, {
    title: `Раб Крови — ${esc(actor.name)} → ${esc(target.name)}`,
    lines: [...lines, `<div class="roll-threshold">${won
      ? `<b>${esc(target.name)}</b> — Раб Крови: Вампир 1-й Стадии без траты опыта, безгранично предан; в панели МИНЬОНЫ Вампира. С его смертью сила уходит. Персонаж игрока становится NPC.`
      : `${esc(target.name)} устоял: обратить его нельзя до его смерти.`}</div>`]
  }, { sound: false });
  return undefined;
}

/** Превратить своего Раба Крови в Тварь Ночи (Стадия 4 — ритуалом, 5 — ментальным полным действием). */
export async function makeNightFiend(actor) {
  const ab = bloodSlaveAbilities(vampireStage(actor));
  if (!ab.fiend) return ui.notifications.warn("⚠️ Тварей Ночи Вампир создаёт со Стадии Пакта 4.") && "рано";
  const slaves = [...(game.actors ?? [])].filter(a => a.getFlag?.(NS, BLOOD_SLAVE_FLAG) === actor.uuid);
  if (!slaves.length) return ui.notifications.warn("⚠️ У Вампира нет Рабов Крови.") && "нет рабов";
  const slave = await chooseOne("Тварь Ночи", slaves.map(s => ({ id: s.id, label: s.name })), { prompt: `Кого превратить (${ab.fiendAction})?` });
  if (!slave) return "отмена";
  const asMinion = await chooseOne("Тварь Ночи", [
    { id: "yes", label: "Взять средним Миньоном (нужен свободный слот)" },
    { id: "no", label: "Не брать — враждебна всему живому" }]);
  if (!asMinion) return "отмена";
  const pack = game.packs?.get(BESTIARY);
  const entry = pack ? (await pack.getIndex()).find(e => String(e.name).startsWith(FIEND_NAME)) : null;
  if (!entry) return ui.notifications.warn("⚠️ «Night Fiend / Тварь Ночи» не найдена в Бестиарии.") && "нет в паке";
  const src = actor.ownership ?? undefined;
  const fiend = await game.actors.importFromCompendium(pack, entry._id,
    { name: `${actors(slave.id)?.name ?? slave.label} — Тварь Ночи`, ownership: src,
      ...(asMinion.id === "yes" ? { system: { masterUuid: actor.uuid } } : {}) }, { clearOwnership: false }).catch(() => null);
  if (!fiend) return ui.notifications.warn("⚠️ Не удалось создать Тварь Ночи (нужен ГМ или право создавать Акторов).") && "нет прав";
  const inf = Number(actor.system?.characteristics?.inf?.bonus) || 0;
  await postTestCard(actor, {
    title: `Тварь Ночи — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">${esc(slave.label)} превращён в Тварь Ночи (${esc(ab.fiendAction)}): личность и разум уничтожены. ${asMinion.id === "yes"
      ? "Взят средним Миньоном Вампира."
      : `Не взят Миньоном — враждебен всему живому${vampireStage(actor) >= 5 ? `; первые ${fiendObedienceRounds(inf)} Раунд(а) всё же слушается Вампира` : ""}.`} Лист Раба можно убрать.</div>`]
  }, { sound: false });
  return undefined;
}

const actors = id => game.actors?.get?.(id);
