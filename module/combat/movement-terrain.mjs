// module/combat/movement-terrain.mjs
// ════════════════════════════════════════════════════════════════════════
//  Трудный Ландшафт (пехота) — тест A+0 при Беге/Натиске через зону,
//  стр. 29 корбука. Модификатор ландшафта берётся автоматически из
//  Region Behavior под токеном (module/regions/difficult-terrain.mjs).
//  Кнопка вызова — в меню токена (Token HUD), по образцу «Облик токена»
//  (module/apps/token-variants.mjs). Аналог для Техники — showTerrainDialog
//  в module/combat/vehicle.mjs (своя таблица штрафов, своя механика урона).
// ════════════════════════════════════════════════════════════════════════

import { _degWord, esc } from "../helpers/utils.mjs";
import { critStateActive } from "../rules/crit-penalties.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { getTerrainInfoForToken } from "../regions/difficult-terrain.mjs";
import { getItemMechanics } from "../apps/mechanics.mjs";
import { entryWhenOk } from "../rules/mech-when.mjs";
import { suffersBlindness } from "../rules/blindness.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { resolveTest } from "../rules/resolve-test.mjs";
import { rollD100WithReroll } from "../rules/test-kind-widget.mjs";
import { IN_FLIGHT_ALTITUDES, _resolveFallDamage } from "./movement-actions.mjs";
import { GRAVITON_ZONE_TYPE } from "../regions/graviton-zone.mjs";
import { SURE_TREAD, sureTreadTerrainBase, sureTreadIgnoresTerrain,
         SURE_TREAD_UNSLOWED_FLAG, sureTreadTurnStamp } from "../rules/squat-traits.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { litanyAutoPassesTerrain } from "../rules/dark-apostle.mjs";
import { devourerRamming } from "../rules/terminator-talents.mjs";
import { hardArmourOnLegs, caltropsHobbled, hobbledTerrainMod, CALTROPS_TERRAIN_KEY, CALTROPS_HOBBLED_FLAG } from "../rules/caltrops.mjs";
import { conditionApplyFields } from "../sheets/tabs/conditions.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

// ─── Иммунитет к отдельным свойствам ландшафта (kind:"terrainIgnore") ─────
// Живой скан предметов актора — ничего не кэшируется отдельно, см. коммент
// в шапке mechanics.mjs про kind:"terrainIgnore".
function ignoredTerrainKeysForActor(actor) {
  const keys = new Set();
  if (!actor) return keys;
  for (const item of actor.items) {
    for (const group of getItemMechanics(item)) {
      for (const entry of group.entries || []) {
        if (entry.kind !== "terrainIgnore") continue;
        if (!entryWhenOk(actor, entry, item)) continue;
        for (const k of entry.ignoreTerrainProps || []) keys.add(k);
      }
    }
  }
  return keys;
}

/**
 * Модификатор трудного ландшафта под токеном ПОСЛЕ вычета свойств, которые
 * актор игнорирует (Механика предмета, kind:"terrainIgnore"), с учётом
 * Полёта (стр. 30, wdbc-x1nz.2: на любой высоте полёта персонаж не касается
 * земли — книга явно оговаривает это для Приземной, где высота всего 2м и
 * не очевидна без оговорки, но Низкая/Высокая тем более выше земли) и
 * Ослепления (стр. 30-31, wdbc-r5o7.4): «весь незнакомый ландшафт — Трудный
 * +0» (тест нужен даже вне реальной зоны, но без доп. штрафа) и «−20 против
 * настоящего Трудного Ландшафта» (доп. штраф ТОЛЬКО когда актор и так уже в
 * зоне — Ослепление не создаёт зону там, где её нет, оно делает трудным то,
 * что уже трудно, ЕЩЁ трудней). Полёт снимает зону целиком — Ослепление
 * незачем штрафовать за то, обо что летящий персонаж физически не спотыкается.
 * @returns {{inTerrain: boolean, mod: number, labels: string[], ignoredLabels: string[]}}
 */
function effectiveTerrainInfo(tokenDoc, actor) {
  const raw = getTerrainInfoForToken(tokenDoc);
  const flying = IN_FLIGHT_ALTITUDES.includes(actor?.system?.movement?.altitude);
  // Поглотитель идёт Напролом — Трудный Ландшафт игнорирует.
  const ramming = devourerRamming(actor);
  const ignored = ignoredTerrainKeysForActor(actor);
  // Чеснок (rules/caltrops.mjs): жёсткая броня на ногах — все его штрафы мимо.
  const hardLegs = hardArmourOnLegs(actor);
  if (hardLegs) ignored.add(CALTROPS_TERRAIN_KEY);
  const groundProps = (flying || ramming) ? [] : raw.props;
  const active = groundProps.filter(p => !ignored.has(p.key));
  const skipped = (flying || ramming) ? raw.props : raw.props.filter(p => ignored.has(p.key));
  // Sonar Sense / Unnatural Senses снимают и этот штраф Ослепления
  // (wdbc-x1nz.2.89, «все штрафы Ослепления игнорируются»).
  // Крит chemical/leg/3 (core-14): «считает весь обычный ландшафт Трудным и −20 на
  // тесты настоящего» — ровно оборот Ослепления, поэтому та же ветка.
  const numb = critStateActive(actor, "allDifficult");
  const blinded = suffersBlindness(actor) || numb;
  const realTerrain = !flying && !ramming && raw.inTerrain;
  const blindedPenalty = (blinded && realTerrain) ? -20 : 0;
  // Хромота после Чеснока: весь ландшафт Трудный −40 (в полёте не касается земли).
  const hobbled = !flying && !hardLegs && caltropsHobbled(actor, globalThis.game?.combat?.id ?? null);
  const baseMod = active.reduce((s, p) => s + p.mod, 0) + ((flying || ramming) ? 0 : raw.extraMod) + blindedPenalty;
  return {
    inTerrain: realTerrain || blinded || hobbled,
    hobbled,
    caltrops: !flying && !ramming && active.some(p => p.key === CALTROPS_TERRAIN_KEY),
    // Гравитонная аномалия (core стр. 168): провал на 5+ — подброс на 1d10м.
    graviton: realTerrain && inGravitonZone(tokenDoc),
    // Настоящая зона под токеном (Region), в отличие от Ослепления, которое
    // лишь ОБЯЗЫВАЕТ тестировать — сама по себе SPD не режет (та половина
    // уже посчитана отдельно, rules/character.mjs, для Поваленного; у
    // Ослепления в книге такого пункта нет). Нужно только для текста
    // подсказки ниже (showDifficultTerrainDialog) — не путать игрока, что
    // SPD «уже уменьшена зоной», когда зоны физически нет.
    realTerrain,
    blinded,
    numb: numb && !suffersBlindness(actor),
    mod: hobbled ? hobbledTerrainMod(baseMod) : baseMod,
    labels: [...active.map(p => p.label), ...(hobbled ? ["Чеснок в ногах (весь ландшафт −40)"] : []), ...(blindedPenalty ? [numb && !suffersBlindness(actor) ? "Онемевшая нога, крит (−20)" : "Ослеплён (−20)"]
      : blinded ? [numb && !suffersBlindness(actor) ? "Онемевшая нога, крит" : "Ослеплён"] : [])],
    ignoredLabels: [...skipped.map(p => p.key === CALTROPS_TERRAIN_KEY && hardLegs ? "Чеснок — жёсткая броня на ногах" : p.label), ...(flying && raw.inTerrain ? ["Полёт — не касается земли"] : []),
      ...(ramming && !flying && raw.inTerrain ? ["Поглотитель: Напролом"] : [])]
  };
}

// Свой переброс для этого теста (область «terrain» — Barefoot / Босоногий
// Ратлинга: «может перебрасывать тесты Трудного Ландшафта»). Диалога с
// галочками у броска нет, спросить игрока негде — переброс берётся сам:
// «лучший из двух» по вероятности успеха равен «перебросить провал». Только
// с областью terrain (wdbc-6rjtc.4): тест идёт по Ловкости, и первым
// подходящим оказывался чужой переброс — «Пустота в Венах» Сквата (char:ag,
// по книге только в невесомости) или «раз в Раунд любой тест» (all),
// потраченный без спроса.
function terrainReroll(actor, ctx) {
  return (resolveTest({ actor, ...ctx }).rerolls || []).find(r => r.who === "self" && r.target === "terrain") || null;
}

// ─── Тест Трудного Ландшафта (Бег/Натиск через зону) ──────────────────────
// A+0 со штрафом ландшафта зоны + ручная поправка. Провал → падение
// (для пехоты книга не формализует урон от падения — оставлено ГМу).
export async function showDifficultTerrainDialog(actor, tokenDoc = null) {
  if (!actor) return;
  const td = tokenDoc || actor.getActiveTokens()[0]?.document;
  if (!td) return ui.notifications.warn("⚠️ Токен персонажа не найден на сцене.");

  const info = effectiveTerrainInfo(td, actor);
  // Надёжная Поступь (Скват): Awareness (P) вместо A, если она лучше —
  // rules/squat-traits.mjs. Без Черты — всегда Ловкость, как раньше.
  const base = sureTreadTerrainBase(actor);
  const ag   = base.base;
  const sureTread = hasRuleFlag(actor, SURE_TREAD);
  const sureTreadNote = sureTread
    ? `<div class="atk-range-info" style="font-size:0.82em;">Надёжная Поступь: тест по лучшему из Ловкости и Awareness (P); 3+ Успеха — Ландшафт вовсе не замедляет. Тест можно бросить и при обычном движении, без риска упасть, — чтобы проложить путь.</div>`
    : "";
  const labelsLine = info.labels.length ? ` (${info.labels.join(", ")})` : "";
  const ignoredLine = info.ignoredLabels.length
    ? `<div class="atk-range-info" style="font-size:0.82em;">Игнорирует: ${info.ignoredLabels.join(", ")}</div>` : "";
  // Что добавят к броску Черты и состояния (Босоногий Ратлинга, Усталость…) —
  // видно ДО кнопки, а не только в карточке после броска.
  const preCtx = { kind: "skill", char: base.char, terrain: true, ...(base.skill ? { skill: base.skill } : {}) };
  const preMods = collectTestMods(actor, preCtx).parts;
  const preReroll = terrainReroll(actor, preCtx);
  const rulesLine = (preMods.length || preReroll)
    ? `<div class="atk-range-info" style="font-size:0.82em;">Сами: ${esc([...preMods, ...(preReroll ? [`${preReroll.label}: переброс`] : [])].join(", "))}</div>` : "";

  new Dialog({
    title: "Трудный Ландшафт",
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>${esc(base.label)}:</label><input id="tr-ag" type="number" value="${ag}"/></div>
        <div class="atk-dlg-row"><label>Ландшафт зоны:</label><span>${sgn(info.mod)}${labelsLine}</span></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="tr-mod" type="number" value="0"/></div>
        ${ignoredLine}
        ${sureTreadNote}
        ${rulesLine}
        <div class="atk-range-info" style="font-size:0.82em;">
          Бег/Натиск через трудный ландшафт — тест A+0 или падение (стр. 29).${info.caltrops
            ? " Чеснок: тест и при полном движении (не при полудвижении); провал — падение, 1 непоглощаемый R в каждую ногу и до конца боя весь ландшафт −40."
            : ""}${info.realTerrain
            ? " SPD уже уменьшена вдвое зоной."
            : info.blinded
              ? (info.numb
                ? " Онемевшая нога (крит): весь ландшафт считается Трудным — тест нужен, даже когда сама зона не размечена."
                : " Ослеплён считает незнакомый ландшафт Трудным — тест нужен, даже когда сама зона не размечена.")
              : ""}
        </div>
      </form>`,
    buttons: {
      roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Тест!",
        callback: async html => {
          const agVal = parseInt(html.find("#tr-ag").val()) || 0;
          const md    = parseInt(html.find("#tr-mod").val()) || 0;
          await _resolveDifficultTerrain(actor, agVal, info.mod, md, info.labels, base, { caltrops: info.caltrops, graviton: info.graviton });
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

async function _resolveDifficultTerrain(actor, ag, terrainMod, extraMod, labels,
                                       base = { char: "ag", skill: null, label: "Ag" }, { caltrops = false, graviton = false } = {}) {
  if (litanyAutoPassesTerrain(actor)) {
    await postTestCard(actor, {
      icon: rollIcon("burst","#8fbf3a"), title: `Трудный Ландшафт — ${esc(actor.name)}`,
      lines: [`<div class="roll-threshold">Литания Нургла (Тёмный Апостол): подчинённые автоматически проходят тесты Трудного Ландшафта до конца боя.</div>`],
      outcome: outcomeHtml(true, "Автоуспех — устоял на ногах")
    }, { sound: false });
    return;
  }
  const totalMod  = terrainMod + extraMod;
  // Общий сбор модификаторов (wdbc-1xtl): Порог складывался из Ловкости,
  // модификатора ландшафта и ручной поправки — ни Усталости, ни Перевеса,
  // ни Черт. Диалога с галочками у броска нет, поэтому collectTestMods.
  // terrain:true — Общая Команда «Трудный ландшафт» (rules/command-effects.mjs).
  // Надёжная Поступь: при тесте по Awareness и модификаторы — Awareness.
  const ruleCtx   = { kind: "skill", char: base.char, terrain: true,
                      ...(base.skill ? { skill: base.skill } : {}) };
  const ruleMods  = collectTestMods(actor, ruleCtx);
  const threshold = ag + totalMod + ruleMods.total;

  const reroll = terrainReroll(actor, ruleCtx);
  const { roll, rolls, rv, rerollNote } = await rollD100WithReroll(reroll);
  const { success: passed, deg } = testOutcome(rv, threshold);

  // Надёжная Поступь: «На 3+ Успеха Трудный Ландшафт вовсе не замедляет его».
  const unslowed = sureTreadIgnoresTerrain(actor, passed, deg);
  // Раньше это была только фраза в карточке, а зона всё равно удваивала цену
  // пути (2-0f13). Метка Хода на акторе — зона читает её в _getTerrainEffects.
  if (unslowed) await actor.setFlag?.("warhammer-dbc", SURE_TREAD_UNSLOWED_FLAG, sureTreadTurnStamp());
  const outcome = passed
    ? outcomeHtml(true,  `Успех — ${deg} ${_degWord(deg)}. Устоял на ногах.${unslowed
        ? " Надёжная Поступь: Трудный Ландшафт в этот Ход не замедляет (SPD не делится вдвое)." : ""}`)
    : outcomeHtml(false, `Провал — ${deg} ${_degWord(deg)}. ${gravitonThrow(graviton, passed, deg) ? "Гравитонная аномалия подбрасывает его вверх!" : "Персонаж падает!"}`);

  // Слагаемые Порога — во всплывающую подсказку ячейки Порога (rollStatLine):
  // разбор базы и модификаторов, сама плашка несёт только итоговое число.
  // ruleMods.parts — Черты/Усталость/Перевес: в Порог они входили и раньше,
  // но в разборе не показывались.
  const parts = [
    `ландшафт ${sgn(terrainMod)}${labels.length ? `: ${labels.join(", ")}` : ""}`,
    extraMod ? `доп. мод ${sgn(extraMod)}` : "",
    ...ruleMods.parts
  ];

  const lines = (!passed && caltrops) ? await caltropsFailure(actor) : [];
  await postTestCard(actor, {
    icon: rollIcon("burst","#b0a080"), title: `Трудный Ландшафт — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: base.skill ? "Awareness (P)" : "Ag", base: ag, parts, threshold, rv }),
    lines, rerollNote, outcome
  }, { rolls: rolls?.length ? rolls : [roll] });
  if (gravitonThrow(graviton, passed, deg)) {
    const h = (await new Roll("1d10").evaluate()).total;
    await _resolveFallDamage(actor, h);
  }
}

/** Гравитонное (core стр. 168): провал на 5+ Провалов в аномалии — подброс на 1d10м вместо сбивания с ног. */
export const gravitonThrow = (graviton, passed, deg) => !!graviton && !passed && deg >= 5;

/** Стоит ли токен в зоне Гравитонного (поведение усыхания на его Region). */
function inGravitonZone(tokenDoc) {
  for (const region of tokenDoc?.regions ?? [])
    if (region.behaviors?.some?.(b => b.type === GRAVITON_ZONE_TYPE && !b.disabled)) return true;
  return false;
}

/**
 * Провал теста в Чесноке (rules/caltrops.mjs): падает, по 1 непоглощаемой Ране
 * в каждую ногу, хромает до конца боя. Возвращает строки карточки.
 */
async function caltropsFailure(actor) {
  const lines = [];
  const prone = actor.system?.conditions?.prone ? {} : conditionApplyFields("prone", null, actor);
  if (Object.keys(prone).length) await actor.update(prone);
  const { applyWoundLoss } = await import("../rules/wounds.mjs");
  const { secondaryCritHtml } = await import("./secondary-crit.mjs");
  for (const [leg, legName] of [["П. Нога", "правую ногу"], ["Л. Нога", "левую ногу"]]) {
    const loss = await applyWoundLoss(actor, 1);
    lines.push(`<div class="roll-threshold">Чеснок: 1 непоглощаемый R в ${legName} — Раны ${loss.currentWounds} → ${loss.newWounds}${loss.gotCritical ? ` (крит. <b>${loss.newCritical}</b>)` : ""}</div>`);
    const crit = await secondaryCritHtml(actor, loss, { damageType: "rending", hitLocation: leg });
    if (crit) lines.push(crit);
  }
  await actor.setFlag("warhammer-dbc", CALTROPS_HOBBLED_FLAG, { combatId: globalThis.game?.combat?.id ?? "" });
  lines.push(`<div class="roll-threshold">Повален; до конца боя (или до лечения) весь ландшафт для него Трудный −40.</div>`);
  return lines;
}

// ─── Кнопка в меню токена ──────────────────────────────────────────────────
// Показывается владельцу/ГМу, когда токен реально стоит в зоне «Трудный
// ландшафт» — ИЛИ актор Ослеплён (стр. 30-31, wdbc-r5o7.4: весь незнакомый
// ландшафт становится Трудным для него, даже вне настоящей зоны). Техника
// ведёт свой Трудный Ландшафт через отдельное меню (вираж/urban), поэтому
// здесь не участвует.
export function initDifficultTerrainHud() {
  Hooks.on("renderTokenHUD", (hud, html, data) => {
    const tokenDoc = hud.object?.document;
    const actor    = tokenDoc?.actor;
    if (!actor || actor.type === "vehicle") return;

    const info = effectiveTerrainInfo(tokenDoc, actor);
    if (!info.inTerrain) return;

    const isGM = game.user.isGM;
    const owns = actor.isOwner;
    if (!isGM && !owns) return;

    const el = html instanceof HTMLElement ? html : html?.[0];
    if (!el) return;
    const col = el.querySelector(".col.left") || el.querySelector(".col-left")
             || el.querySelector(".left") || el;
    if (el.querySelector(".wh-terrain-btn")) return;   // без дублей при перерисовке

    const modTxt = sgn(info.mod);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "control-icon wh-terrain-btn";
    btn.dataset.action = "whDifficultTerrain";
    btn.title = `Трудный ландшафт (${modTxt}${info.labels.length ? `: ${info.labels.join(", ")}` : ""}) — тест Бега/Натиска`;
    btn.innerHTML = `<i class="fas fa-person-falling"></i><span class="wh-terrain-mod">${modTxt}</span>`;
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      showDifficultTerrainDialog(actor, tokenDoc);
    });
    col.appendChild(btn);
  });
}
