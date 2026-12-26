// module/combat/cogitor.mjs
// Кнопки и точки Стадий Пакта Когитора (правила — rules/cogitor-accel.mjs; core стр. 159):
//  • useCogitorDeath — смерть в поле зрения от его ментального действия: Реакция и Logic+0 → Вдохновение;
//  • useCogitorAnalysis — Стадия 3: анализ цели, +1 Реакция против неё; Стадия 5 — ещё цели за Вдохновение;
//  • useCogitorKnowledge — Стадия 2: Навык или владение снаряжением на 9 часов;
//  • cogitorFlames — Стадия 3: пламя из раны всем в 2 м;
//  • cogitorTurnStart / cogitorTurnEnd — Пустота Парии, неистраченное ускорение.
import { esc } from "../helpers/utils.mjs";
import { gainResource, spendResource } from "../apps/resource-pools.mjs";
import { actionPointsOn, canSpendReaction, spendReaction } from "./action-economy.mjs";
import { isCapabilityAvailable, markCapabilityUsed } from "../rules/cooldown.mjs";
import { tokensWithinRadius } from "../rules/aoe-target.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { statusApplyFields } from "./status-resist.mjs";
import { applyDamageButton, actorToken } from "./astartes-elite-ui.mjs";
import { NS, CANCEL, firstTarget, cultCard, rollCultTest, askChoice } from "./cult-common.mjs";
import { grantMemoryThiefSkill, COGITOR_KNOWLEDGE_FLAG } from "../apps/omophagea.mjs";
import { GROUP_SKILLS_DEF } from "../constants/skills.mjs";

/** Стадия 2: группы Lore, Linguistics и Trade; срок — 9 часов. */
const KNOWLEDGE_GROUPS = ["commonLore", "scholasticLore", "forbiddenLore", "linguistics", "trade"];
const KNOWLEDGE_SECONDS = 9 * 3600;
import {
  COGITOR_ACCEL_FLAG, cogitorStage, cogitorRestore, cogitorStunnedByVoid, cogitorTurnsHalfIntoReaction
} from "../rules/cogitor-accel.mjs";

/** Стадия 2: разумное существо с душой умерло из-за его ментального действия. */
export async function useCogitorDeath(actor) {
  const stage = cogitorStage(actor);
  if (stage < 2) return ui.notifications.warn("⚠️ Восстановление от смертей — со Стадии Пакта 2.");
  if (!isCapabilityAvailable(actor, "cogitorDeath")) return ui.notifications.warn("⚠️ Уже в этом Раунде.");
  if (stage < 5) {
    if (!canSpendReaction(actor)) return ui.notifications.warn("⚠️ Нет Реакции.");
    if (!(await spendReaction(actor))) return CANCEL;
  }
  await markCapabilityUsed(actor, "cogitorDeath", "round");
  const n = cogitorRestore(stage);
  const r = await rollCultTest(actor, { title: "Смерть в поле зрения", tests: [{ skill: "logic" }],
    success: `+${n} Очк. Вдохновения`, failure: "Вдохновение не восстановлено" });
  if (r?.success) await gainResource(actor, "inspiration", n, { label: "Смерть в поле зрения" });
  return false;
}

/** Стадия 3: анализ одного существа (T) раз в Ход; Стадия 5 — ещё за Очко Вдохновения. */
export async function useCogitorAnalysis(actor) {
  const stage = cogitorStage(actor);
  if (stage < 3) return ui.notifications.warn("⚠️ Анализ — со Стадии Пакта 3.");
  const t = firstTarget();
  if (!t || t === actor) return ui.notifications.warn("⚠️ Выберите существо в прямой видимости (T на токене).");
  const free = isCapabilityAvailable(actor, "cogitorAnalysis");
  if (!free) {
    if (stage < 5) return ui.notifications.warn("⚠️ Анализ — раз в Ход.");
    if (!(await spendResource(actor, "inspiration", 1, { label: "Анализ ещё одной цели" }))) return CANCEL;
  } else await markCapabilityUsed(actor, "cogitorAnalysis", "round");
  if (free) await actor.update({ "system.reactions.value": (Number(actor.system?.reactions?.value) || 0) + 1 });
  await cultCard(actor, "Анализ планов", [
    `Цель: «${esc(t.name)}». Её владелец честно называет планы на следующий Ход.`,
    free ? "+1 Реакция — только против этой цели." : "Дополнительная цель за Очко Вдохновения (Реакции не даёт)."
  ], { icon: "🧠" });
  return false;
}

/** Стадия 2: на 9 часов Навык Lore/Linguistics/Trade на +0 или владение снаряжением (1 Вдохновение). */
export async function useCogitorKnowledge(actor) {
  if (cogitorStage(actor) < 2) return ui.notifications.warn("⚠️ Со Стадии Пакта 2.");
  const pick = await askChoice("Вдохновение: знание на 9 часов", "Что получить:", [
    { value: "skill", label: "Навык Lore, Linguistics или Trade на +0" },
    { value: "gear", label: "Навыки и Таланты для снаряжения, оружия, брони или машины" }]);
  if (!pick) return CANCEL;
  // Навык: группа и специализация — до траты Вдохновения, отмена ничего не списывает.
  let cand = null;
  if (pick === "skill") {
    const group = await askChoice("Знание на 9 часов", "Группа Навыка:", KNOWLEDGE_GROUPS
      .map(k => ({ value: k, label: `${GROUP_SKILLS_DEF[k].label} (${GROUP_SKILLS_DEF[k].en})` })));
    if (!group) return CANCEL;
    const specialty = String(await foundry.applications.api.DialogV2.prompt({
      window: { title: "Знание на 9 часов" },
      content: `<div class="atk-dlg-row"><label>Специализация:</label><input type="text" name="spec" class="pm-input"/></div>`,
      ok: { label: "Применить", callback: (_e, b) => b.form.elements.spec.value },
      rejectClose: false
    }).catch(() => "") ?? "").trim();
    if (!specialty) return CANCEL;
    cand = { kind: "group", skillKey: group, specialty, rank: "knows", label: `${GROUP_SKILLS_DEF[group].label} (${specialty})` };
  }
  if (!(await spendResource(actor, "inspiration", 1, { label: "Знание на 9 часов" }))) return CANCEL;
  const line = cand
    ? await grantMemoryThiefSkill(actor, cand, { flag: COGITOR_KNOWLEDGE_FLAG, seconds: KNOWLEDGE_SECONDS })
    : "Минимальные Навыки и Таланты для выбранного снаряжения — 9 часов (по тексту Стадии).";
  await cultCard(actor, "Знание на 9 часов", [line], { icon: "💡" });
  return false;
}

/** Стадия 3: пламя из раны — 1d10+I.b E, Pen 0, Warp Weapon всем в 2 м (кроме исключённых). */
export async function cogitorFlames(actor) {
  const token = actorToken(actor);
  if (!token) return;
  const list = tokensWithinRadius(token.document ?? token, 2).filter(t => t.actor);
  if (!list.length) return;
  const ib = Number(actor.system?.characteristics?.int?.bonus) || 0;
  const roll = await new Roll(`1d10 + ${ib}`).evaluate();
  const btns = list.map(t => applyDamageButton({ damage: roll.total, pen: 0, type: "energy", label: "Колдовское пламя", attacker: actor,
    forceTarget: t.actor.uuid, warp: true, text: `${esc(t.name)}: <b>${roll.total}</b> E` })).join("");
  await postTestCard(actor, { title: `Пламя из раны — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">1d10+I.b = <b>${roll.total}</b> E, Pen 0, Warp Weapon всем в 2 м (можно Избегать как от стрельбы). Сознательно исключённым кнопку не нажимайте.</div>${btns}`] }, { rolls: [roll] });
}

/** Начало Хода: в Пустоте Парии Когитор Оглушён (поле Haywire 6). */
export async function cogitorTurnStart(actor) {
  if (!cogitorStunnedByVoid(actor)) return;
  const cur = Number(actor.system?.conditions?.stunnedRounds) || 0;
  if (cur >= 1) return;
  const { fields } = await statusApplyFields(actor, "stunned", 1, { attacker: null, source: "Пустота Парии (Когитор, Haywire 6)" });
  if (Object.keys(fields ?? {}).length) await actor.update(fields);
}

/** Конец Хода: Стадия 5 — неистраченное полудействие ускорения становится Реакцией. */
export async function cogitorTurnEnd(actor, combat) {
  const flag = actor.getFlag?.(NS, COGITOR_ACCEL_FLAG);
  if (!flag) return;
  if (cogitorTurnsHalfIntoReaction(actor, flag, { combatId: combat?.id, round: combat?.round, ap: actionPointsOn() ? actor.system?.actionPoints?.value : 0 })) {
    await actor.update({ "system.reactions.value": (Number(actor.system?.reactions?.value) || 0) + 1 });
    await cultCard(actor, "Ускорение мысли", ["Полудействие ускорения не потрачено — +1 Реакция."], { icon: "🧠" });
  }
  await actor.unsetFlag(NS, COGITOR_ACCEL_FLAG);
}
