// module/combat/extinguish.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Тушение Горения (книга, «Раны и Урон» → «Огонь», wdbc-x1nz.2.93):
//  «Персонаж может потушить себя за полудействие, упав на землю и
//  покатавшись, тестом на А–20, хотя природа пламени и горючесть одежды
//  персонажа могут менять модификатор к этому броску по решению ГМа. Другие
//  персонажи в контакте с горящим могут потушить его полудействием и тестом
//  А+0, но при Критическом Провале они сами Загораются.»
//
//  Раньше горящего тушил только ГМ крестиком на теге. Образец — действие
//  «Встать» (combat/movement-actions.mjs::_standUpPlain): ОД через
//  action-economy.mjs, Состояния через единую точку conditions.mjs.
//
//  Решения, не записанные в книге буквально:
//   - «упав на землю» — тушащий себя становится Поваленным при ЛЮБОМ исходе
//     теста: он лёг и катался, успех решает только, погасло ли пламя. Встать —
//     обычное действие «Встать». Помогающий другому не падает.
//   - «в контакте» — Базовый/Глубокий контакт токенов (combat/free-attack.mjs::
//     allContactTokenDocs, тот же, что у рикошета в Рукопашной). Без токенов на
//     сцене (тушат «на словах») контакт не проверяется.
//   - Критический Провал — натуральные 96–100 (rules/roll-outcome.mjs::
//     criticalOutcome); он же всегда провал тушения.
//
//  Падай и Перекатывайся (Талант Стойкости, глава 3): «за полудействие
//  автоматически тушит себя или согласного (или паникующего) персонажа на
//  расстоянии касания, сбивая себя или потушенного (соответственно) с ног» —
//  у носителя тушение БЕЗ теста (автоуспех, Критического Провала нет), тот же
//  контакт и то же полудействие; ложится тот, кого потушили: себя — сам
//  носитель, другого — потушенный (rules/resilience-talents.mjs::
//  dropAndRollProneTarget, [допущение: «соответственно»]). Согласие
//  потушенного и «паникующий» система не проверяет — решает стол. Носитель
//  может отказаться (dropAndRoll:false / галочка в окне) и тушить обычным тестом.
//
//  Кнопка — вкладка БОЙ, строка «Лечение» (templates/actor/parts/tab-combat.hbs,
//  sheets/tabs/combat.mjs). Для макроса: showExtinguishDialog(actor) или
//  extinguishBurning(actor, patient, {mod}).
// ════════════════════════════════════════════════════════════════════════════

import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { loomRerolls } from "../rules/psy-fields.mjs";
import { unquenchable } from "../rules/psy-arms.mjs";
import { postTestCard, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { spendActionPoints } from "./action-economy.mjs";
import { conditionApplyFields, conditionRemoveFields } from "../sheets/tabs/conditions.mjs";
import { criticalOutcome } from "../rules/roll-outcome.mjs";
import { rollConditionCharTest, BURNING_FORMULA_FLAG } from "./condition-ticks.mjs";
import { hasResilienceTalent, dropAndRollProneTarget } from "../rules/resilience-talents.mjs";
import { hasTalentCapability } from "../rules/ability-by-key.mjs";
import { FIREMAN_CAP, FIREMAN_EXTINGUISH_BONUS } from "../rules/courage-talents.mjs";
import { writeToTarget } from "./gm-relay.mjs";

const NS = "warhammer-dbc";

/** Модификатор книги: себя A−20, другого A+0. */
export function extinguishBookMod(self) {
  return self ? -20 : 0;
}

const sameActor = (a, b) => a === b || (a?.id != null && a.id === b?.id);

/**
 * В контакте ли тушащий с горящим. Нет токена у кого-то из двоих (или нет
 * сцены) — проверять нечем, тушение не запрещается.
 */
async function inContactWith(actor, patient) {
  const mine   = actor?.getActiveTokens?.(false, true)?.[0];
  const theirs = patient?.getActiveTokens?.(false, true)?.[0];
  if (!mine || !theirs || !globalThis.canvas?.tokens) return true;
  // Лениво: free-attack.mjs тянет за собой регионы сцены.
  const { allContactTokenDocs } = await import("./free-attack.mjs");
  return allContactTokenDocs(mine).some(d => d.id === theirs.id);
}

/**
 * Потушить Горение: себя (A−20, ложится) или другого в контакте (A+0, при
 * Критическом Провале загорается сам). Полудействие. С Талантом Падай и
 * Перекатывайся (и без `dropAndRoll:false`) — автоуспех без теста, ложится потушенный.
 * @returns {Promise<null|{success:boolean, critFail:boolean, eff:?number, rv:?number, auto?:boolean}>}
 */
export async function extinguishBurning(actor, patient = actor, { mod = 0, dropAndRoll, apCost = 1, skipContact = false } = {}) {
  if (!actor || !patient) return null;
  if (!patient.system?.conditions?.burning) {
    ui.notifications.warn(`${patient.name}: не горит.`);
    return null;
  }
  if (unquenchable(patient)) {
    ui.notifications.warn(`${patient.name}: горит психосилой «Верхом на Пламени» — не потушить, пока она поддерживается.`);
    return null;
  }
  const self = sameActor(actor, patient);
  // skipContact — сближение входит в составное действие (Фронтовой Медик: Натиск к
  // союзнику), токен ещё не подошёл, а ОД уже оплачены.
  if (!self && !skipContact && !await inContactWith(actor, patient)) {
    ui.notifications.warn(`${actor.name} не в контакте с ${patient.name} — дотянуться нечем.`);
    return null;
  }
  // Чужого горящего пишет ГМ (аудит 25.12); ГМа нет — не тратить ОД впустую.
  const relayed = !self && !game.user?.isGM && patient.isOwner === false;
  if (relayed && !game.users?.activeGM) {
    ui.notifications.warn(`${patient.name} не ваш, а МИ нет в игре — потушить некому записать.`);
    return null;
  }
  // apCost: 0 — ОД уже оплачены составным действием (Фронтовой Медик, combat/frontline-medic.mjs).
  if (apCost > 0 && !await spendActionPoints(actor, apCost, { physical: true })) {
    ui.notifications.warn("⚠️ Не хватает ОД (полудействие).");
    return null;
  }

  const auto = dropAndRoll !== false && hasResilienceTalent(actor, "dropAndRoll");
  const bookMod = extinguishBookMod(self);
  // Пожарный (Sahara 3-scope): «+30 на тесты тушения себя или других» — бонус
  // тушащему, то есть носителю, а не горящему.
  const fireman = hasTalentCapability(actor, FIREMAN_CAP) ? FIREMAN_EXTINGUISH_BONUS : 0;
  // Без теста: автоуспех, Критический Провал (загорается помогающий) исключён.
  const t = auto
    ? { base: 0, eff: null, rv: null, parts: [], roll: null, success: true }
    : await rollConditionCharTest(actor, "ag", bookMod + (Number(mod) || 0) + fireman);
  // Веретено в Огне (rules/psy-fields.mjs): успешное тушение перебрасывается.
  const loom = !auto && t.success && loomRerolls(actor) ? { first: t.rv } : null;
  if (loom) {
    loom.roll = await new Roll("1d100").evaluate();
    t.rv = loom.roll.total;
    t.success = testOutcome(t.rv, t.eff).success;
  }
  const critFail = auto ? false : criticalOutcome(t.rv).failure;
  const success = t.success && !critFail;

  const lines = loom ? [`<div class="roll-threshold">Веретено в Огне: успех (${loom.first}) переброшен → <b>${t.rv}</b></div>`] : [];
  const knockPatient = !self && auto && dropAndRollProneTarget(false) === "patient" && !patient.system?.conditions?.prone;
  if (success && relayed) {
    await writeToTarget(patient, { kind: "putOut", prone: knockPatient }, actor);
  } else if (success) {
    await patient.update({
      ...conditionRemoveFields("burning"),
      ...(patient.getFlag?.(NS, BURNING_FORMULA_FLAG) ? { [`flags.${NS}.-=${BURNING_FORMULA_FLAG}`]: null } : {})
    });
  }
  if (self) {
    const prone = actor.system?.conditions?.prone ? {} : conditionApplyFields("prone", null, actor);
    if (Object.keys(prone).length) {
      await actor.update(prone);
      lines.push(`<div class="roll-threshold">Упал на землю и катался — Повален (встать — действие «Встать»).</div>`);
    }
  } else if (auto && dropAndRollProneTarget(false) === "patient") {
    // Падай и Перекатывайся: потушенного сбивают с ног (чужого — ГМ, вместе с тушением выше).
    const prone = knockPatient ? conditionApplyFields("prone", null, patient) : {};
    if (Object.keys(prone).length) {
      if (!relayed) await patient.update(prone);
      lines.push(`<div class="roll-threshold">Потушенного сбили с ног — ${esc(patient.name)} Повален (встать — действие «Встать»).</div>`);
    }
  } else if (critFail) {
    const ignite = conditionApplyFields("burning", null, actor);
    if (Object.keys(ignite).length) {
      await actor.update(ignite);
      lines.push(`<div class="roll-threshold">${rollIcon("fire", "#ff8a3a")}<b>Критический Провал</b> — ${esc(actor.name)} сам Загорается!</div>`);
    }
  }

  const parts = [`${self ? "себя" : "другого"} ${bookMod >= 0 ? "+" : ""}${bookMod}`,
    mod ? `МИ ${mod >= 0 ? "+" : ""}${mod}` : null,
    fireman ? `Пожарный +${fireman}` : null, ...t.parts].filter(Boolean);
  await postTestCard(actor, {
    icon: rollIcon("fire", "#ff8a3a"),
    title: self ? `Потушить себя — ${esc(actor.name)}` : `Потушить ${esc(patient.name)} — ${esc(actor.name)}`,
    threshold: auto
      ? `<div class="roll-threshold">Падай и Перекатывайся: тушение автоматически, без теста.</div>`
      : rollStatLine({ label: self ? "Ag−20" : "Ag+0", base: t.base, parts, threshold: t.eff, rv: t.rv }),
    lines,
    outcome: outcomeHtml(success, success
      ? `Пламя сбито — ${esc(patient.name)} больше не горит (${apCost > 0 ? "полудействие" : "в составе действия"}).`
      : `Не удалось — ${esc(patient.name)} всё ещё горит (${apCost > 0 ? "полудействие потрачено" : "действие потрачено"}).`)
  }, { rolls: auto ? [] : [t.roll, ...(loom ? [loom.roll] : [])], sound: !auto });
  return { success, critFail, eff: t.eff, rv: t.rv, auto };
}

/**
 * Окно: кого тушить (себя / выбранную цель) и модификатор ГМа («природа
 * пламени и горючесть одежды»). По умолчанию — горящая цель, если она есть,
 * иначе сам.
 */
export async function showExtinguishDialog(actor) {
  if (!actor) return null;
  const tgt = [...(game.user?.targets ?? [])][0]?.actor ?? null;
  const tgtBurning = !!tgt && !sameActor(tgt, actor) && !!tgt.system?.conditions?.burning;
  const selfBurning = !!actor.system?.conditions?.burning;
  if (!selfBurning && !tgtBurning) {
    ui.notifications.warn(`Никто не горит: ни ${actor.name}, ни выбранная цель.`);
    return null;
  }
  const dropAndRoll = hasResilienceTalent(actor, "dropAndRoll");
  const content = `
    <div class="wh-wizard-form" style="padding:6px;">
      ${dropAndRoll ? `<div class="atk-dlg-row"><label title="Талант: тушение без теста за полудействие; потушенного сбивает с ног. Снимите галочку, чтобы тушить обычным тестом.">
        <input type="checkbox" id="ext-drop" checked/> Падай и Перекатывайся (без теста)</label></div>` : ""}
      <div class="atk-dlg-row"><label>Кого:</label>
        <select id="ext-who">
          ${selfBurning ? `<option value="self">${esc(actor.name)} (себя, Ag−20, ляжет)</option>` : ""}
          ${tgtBurning ? `<option value="target" selected>${esc(tgt.name)} (в контакте, Ag+0)</option>` : ""}
        </select>
      </div>
      <div class="atk-dlg-row"><label title="Природа пламени и горючесть одежды — по решению МИ">Мод. МИ:</label><input type="number" id="ext-mod" value="0" style="width:60px;"/></div>
    </div>`;
  return foundry.applications.api.DialogV2.wait({
    window: { title: "Потушить Горение" },
    classes: ["wh-attack-dialog", "warhammer-dbc"],
    position: { width: 380 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "go", label: "Потушить (полудействие)", icon: "fas fa-fire-extinguisher", default: true,
        callback: async (event, button) => {
          const form = button.form;
          const who = form.querySelector("#ext-who")?.value;
          const mod = parseInt(form.querySelector("#ext-mod")?.value) || 0;
          const drop = dropAndRoll ? !!form.querySelector("#ext-drop")?.checked : false;
          return extinguishBurning(actor, who === "target" ? tgt : actor, { mod, dropAndRoll: drop });
        }
      },
      { action: "cancel", label: "Отмена" }
    ]
  });
}
