import { CHARACTERISTICS }                  from "../constants/characteristics.mjs";
import { esc, _degWord }                    from "../helpers/utils.mjs";
import { rollIcon }                         from "../constants/roll-icons.mjs";
import { MELEE_STANCES }                    from "../constants/combat.mjs";
import { ruleRerollsHtml }                  from "../rules/roll-mods.mjs";
import { pickReroll }                       from "../rules/reroll-pick.mjs";
import { testOutcome }                      from "../rules/roll-outcome.mjs";
import { logisLogarithmSpend, logisPenalty } from "../rules/logis-phase2.mjs";
import { hasRuleFlag, ruleFlagLabels }      from "../rules/flags.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { postTestCard, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { DANCE_OF_DECEPTION_CAPABILITY, danceOfDeceptionFeintOptions } from "../rules/dance-of-deception.mjs";
import { phantomCopiesFeintBonus } from "../rules/wrapped-in-chaos.mjs";
import { spendFromInfamyPool } from "../apps/infamy-points.mjs";
import { tempInfamyAmount } from "../rules/temp-infamy.mjs";
import { sideValue, sideContext, registerContest, contestOpponents, contestEntry, dropContest } from "./opposed-contest.mjs";
import { spendActionPoints } from "./action-economy.mjs";
import { canTakeAttackAction, takeAttackAction } from "./attack-limit.mjs";
import { commitRerollUse } from "./angel-hunters.mjs";
import { extraSuccessDegrees } from "./extra-successes.mjs";
import { escapeArtistRelief, hasDodgeTalent } from "../rules/dodge-talents.mjs";
import { isThrottleReady, markThrottleUsed } from "../rules/cooldown.mjs";
import { ravenContestOptions } from "../rules/raven-talents.mjs";
import { waltzContestOptions, WALTZ_KEY } from "../rules/note-warrior-talents.mjs";
import { resolveWaltzSuccess } from "./bulldoze.mjs";

const SLIP_AWAY_FLAG = "dodge.core.slipAway";

export async function _showContestDialog(actor, techDef) {
  // Повалить и Напролом — Athletics(S) vs Athletics(S), Финт/Давление — WS vs WS.
  const isKnock  = techDef.label === "Повалить" || techDef.label === "Напролом";

  // Стойка (стр. 15) даёт бонус «на все тесты WS», но Агрессивная явно
  // исключает встречные тесты против Финта — то есть Давление его получает,
  // а Финт нет. techDef.stanceWs отмечает это на самом Давлении (только
  // оно из контестов — настоящий тест WS вs WS без исключения книги).
  const stanceKey      = actor.system.meleeStance || "standard";
  const stanceWsBonus  = techDef.stanceWs ? (MELEE_STANCES[stanceKey]?.wsBonus ?? 0) : 0;

  // Плоский бонус источника, не зависящего от Стойки/характеристики — напр.
  // Мутация Tentacle/Щупальце даёт +20 на все тесты Борьбы (module/combat/
  // grapple.mjs::tentacleTechDef), независимо от того, какой характеристикой
  // их сдают. Фантомные Копии (Wrapped in Chaos "2-3", wdbc-1rno) — тот же
  // приём для Финта конкретно: гейт по имени техники (как Танец Обмана
  // ниже), а не запись в статичном MELEE_CONTESTS — там нет актора.
  const extraBonus = (techDef.extraBonus ?? 0)
    + (techDef.label === "Финт" ? phantomCopiesFeintBonus(actor) : 0);

  // Определяем характеристику по умолчанию. techDef.defaultChar — явное
  // указание (действия Борьбы, стр. 12: Athletics(S) или Acrobatics(A) —
  // ни то, ни другое не WS/Повалить-Напролом, поэтому нужна отдельная ручка,
  // а не растягивать isKnock ещё сильнее).
  const defaultChar = techDef.defaultChar || (isKnock ? "s" : "ws");
  // Навык вместо голой Характеристики (wdbc-x1nz.2.73): «Athletics(S)+0» —
  // тест Навыка, Ранг (нетренированный −20, +10/+20/+30) входит в порог.
  // techDef.skills: { s: "athletics", ag: "acrobatics" } — какой ключ списка
  // бросается Навыком; остальные — Характеристикой, как раньше (WS у Финта).
  // techDef.skillChars — тот же Навык от другой Характеристики (Athletics(A) Аспекта Ивы).
  const sideFor = key => techDef.skills?.[key] ? { skill: techDef.skills[key], ...(techDef.skillChars?.includes(key) ? { char: key } : {}) } : { char: key };
  const baseVal     = sideValue(actor, sideFor(defaultChar))
                     + (defaultChar === "ws" ? stanceWsBonus : 0)
                     + extraBonus;

  // Строим опции для выбора характеристики. techDef.allowedChars (Повалить,
  // стр. 14, wdbc-x1nz.2.66.5: «Athletics(S)+0 vs Athletics(S)+0 или
  // Acrobatics(A)+0» — РОВНО эти два, не любая из 10) сужает список; без
  // этого поля поведение прежнее (любая характеристика — Финт/Давление/
  // Напролом/Обезоружить книгой не ограничены конкретным Навыком).
  // techDef.charLabels — подпись поверх общей (meta.label даёт «Ловкость»,
  // книге здесь нужно «Acrobatics(A)», не характеристика сама по себе).
  const charEntries = techDef.allowedChars
    ? Object.entries(CHARACTERISTICS).filter(([key]) => techDef.allowedChars.includes(key))
    : Object.entries(CHARACTERISTICS);
  // Отвлекающее, Оружие Наследия (стр. 427-428): «При Финте — тест на
  // Charm(Fel) или Int вместо WS». Список и так полный — подпись лишь
  // отличает разрешённую книгой подмену от самоуправства; живёт здесь, в
  // окне Финта, а не в окне обычной атаки (wdbc-t3c3t.3).
  const feintSwapWhy = techDef.label === "Финт"
    ? { fel: ruleFlagLabels(actor, "charSwap.fel.forWs"), int: ruleFlagLabels(actor, "charSwap.int.forWs") }
    : {};
  const charOptions = charEntries.map(([key, meta]) => {
    let val = sideValue(actor, sideFor(key));
    if (key === "ws" && stanceWsBonus) val += stanceWsBonus;
    val += extraBonus;
    const label = techDef.charLabels?.[key] ?? `${meta.abbr} — ${meta.label}`;
    const swap = feintSwapWhy[key]?.length ? ` — вместо WS: ${esc(feintSwapWhy[key].join(", "))}` : "";
    return `<option value="${key}" ${key === defaultChar ? "selected" : ""}>
      ${label} (${val})${swap}
    </option>`;
  }).join("");

  // Dance of Deception/Танец Обмана (wdbc-1rno, Слаанеш): у Финта — доп.
  // варианты Навыком вместо WS+0. Техника задаётся общим статичным объектом
  // MELEE_CONTESTS (constants/combat.mjs), актор-специфичные варианты в него
  // не положить — гейт по имени, тот же приём, что isKnock выше.
  const danceOfDeceptionActive = techDef.label === "Финт" && hasRuleFlag(actor, DANCE_OF_DECEPTION_CAPABILITY);
  const danceOptions = danceOfDeceptionActive ? danceOfDeceptionFeintOptions(actor) : [];
  // Ложный Клинок и Рычаг (Ворон), Вальс (Воин Ноты) — тот же приём: Навык вместо
  // голой Характеристики; вариант может нести свой «чем сопротивляются» (resist).
  danceOptions.push(...ravenContestOptions(actor, techDef), ...waltzContestOptions(actor, techDef));
  const danceOptionsHtml = danceOptions.map(o =>
    `<option value="${esc(o.key)}">${esc(o.label)} (${o.value})</option>`).join("");
  const danceFreeActionHtml = danceOfDeceptionActive
    ? `<div class="atk-dlg-row">
         <label><input type="checkbox" id="dance-free-action"/>
           💃 Танец Обмана: потратить Очко Бесчестия — Финт как свободное действие</label>
       </div>`
    : "";

  // Ускользнуть (Талант Избегания): раз в Раунд на тесте A в Борьбе — +30 (решается ДО броска, здесь) или
  // переброс (решается ПОСЛЕ броска — кнопка на карточке проваленного теста, slipAwayContestReroll ниже).
  const slipAwayReady = !!techDef.slipAway && isThrottleReady(actor, SLIP_AWAY_FLAG, "round");
  const slipAwayHtml = slipAwayReady
    ? `<div class="atk-dlg-row" style="flex-direction:column;align-items:flex-start;">
         <label>Ускользнуть (раз в Раунд):</label>
         <label><input type="radio" name="slip-away" value="none" checked/> нет</label>
         <label><input type="radio" name="slip-away" value="bonus"/> +30 на этот тест</label>
         <span style="font-size:0.85em;">Переброс — кнопкой на карточке, если тест провалится.</span>
       </div>`
    : "";

  const stanceBonusNote = stanceWsBonus
    ? `<div style="font-size:0.85em;color:#8fd0ff;margin-bottom:6px;">
         ${rollIcon("sword")}Стойка: ${MELEE_STANCES[stanceKey].label} (${stanceWsBonus >= 0 ? "+" : ""}${stanceWsBonus}), уже в WS выше
       </div>`
    : "";

  // Выделенная на сцене цель (game.user.targets) — тем же приёмом, что
  // диалоги атаки/навыка/Страха (module/sheets/attack-dialog.mjs,
  // actor-sheet.mjs::_showSkillRollDialog, tabs/disorders.mjs::openFearDialog):
  // нужна ДО сборки перебросов ниже, чтобы правила с when.target* (Angel
  // Hunters и подобные) могли сработать и здесь, не только в тех трёх местах
  // (angel-hunters-showcontestdialog-targetactor, живая проверка 21.10.2026).
  const target = [...(game.user?.targets ?? [])][0]?.actor ?? null;

  // Опциональные перебросы правил (wdbc-u0by, Truth-Seer/Defiance) — этот
  // диалог раньше вообще не читал реестр правил (та же дыра, что была у
  // Парирования до фикса, module/combat/defense.mjs). Список считается по
  // характеристике ПО УМОЛЧАНИЮ при открытии — тот же компромисс, что у
  // общего диалога теста Навыка (mods не пересчитываются реактивно при
  // смене дропдауна): честное самоподтверждение игрока всё равно решает,
  // применять ли галочку, форма Состязания не проверяет роль/условие сама.
  const rr = ruleRerollsHtml(actor, { ...sideContext(sideFor(defaultChar)), targetActor: target });

  const extraBonusNote = extraBonus
    ? `<div style="font-size:0.85em;color:#8fd0ff;margin-bottom:6px;">
         ${rollIcon("sword")}${techDef.extraBonusLabel ?? "Бонус"}: ${extraBonus >= 0 ? "+" : ""}${extraBonus}, уже учтён выше
       </div>`
    : "";

  // Иммунитет цели (wdbc-egll, напр. mutation.tentacle.suckerGrip у Щупальца
  // 4-5) — предупреждение, не блокировка: тот же принцип «галочка, не тихий
  // запрет», что и у прочих модификаторов (resolve-test.mjs). Бросок можно
  // всё равно сделать (цель может смениться, или стол решит иначе).
  const immune = techDef.targetImmunityFlag && target && hasRuleFlag(target, techDef.targetImmunityFlag);
  const immuneLabels = immune ? ruleFlagLabels(target, techDef.targetImmunityFlag).join(", ") : "";
  const immunityNote = immune
    ? `<div style="font-size:0.85em;color:#e08a3a;margin-bottom:6px;">
         ⚠️ ${esc(target.name)}: нельзя обезоружить${immuneLabels ? ` (${esc(immuneLabels)})` : ""} — бросок пройдёт, но эффект списывается вручную
       </div>`
    : "";
  const partial = !immune && techDef.targetPartialImmunityFlag && target && hasRuleFlag(target, techDef.targetPartialImmunityFlag);
  const partialNote = partial
    ? `<div style="font-size:0.85em;color:#e08a3a;margin-bottom:6px;">
         ⚠️ ${esc(target.name)}: ${esc(ruleFlagLabels(target, techDef.targetPartialImmunityFlag).join(", "))}
       </div>`
    : "";

  new Dialog({
    title: techDef.label,
    content: `
      <form class="wh-attack-form">
        <div class="atk-dlg-header">
          <span class="atk-weapon-name">${techDef.label}</span>
        </div>
        ${techDef.chatNote
          ? `<div class="atk-technique-chatnote" style="margin-bottom:6px;">
               ${techDef.chatNote}
             </div>`
          : ""}
        <div style="font-size:0.88em;color:#5a4a30;margin-bottom:8px;padding:4px 6px;
                    background:rgba(0,0,0,0.05);border-left:3px solid #7a5c2e;">
          ${techDef.note}
        </div>
        ${stanceBonusNote}
        ${extraBonusNote}
        ${immunityNote}
        ${partialNote}

        <div class="atk-dlg-row">
          <label>Характеристика:</label>
          <select id="contest-char">${charOptions}${danceOptionsHtml}</select>
        </div>

        <div class="atk-dlg-row">
          <label>Ваш бросок с:</label>
          <input id="contest-self" type="number" value="${baseVal}" readonly/>
        </div>

        <div class="atk-dlg-row">
          <label>Доп. модификатор:</label>
          <input id="contest-mod" type="number" value="${techDef.defaultMod ?? 0}"/>
        </div>

        <div class="atk-dlg-row atk-total-row">
          <label>Итоговый порог:</label>
          <span id="contest-total-display">${baseVal}</span>
        </div>
        ${rr.html}
        ${slipAwayHtml}
        ${danceFreeActionHtml}
      </form>`,
    buttons: {
      roll: {
        icon: '<i class="fas fa-dice-d10"></i>', label: "Бросок!",
        callback: async html => {
          const charKey  = html.find("#contest-char").val();
          // Dance of Deception (wdbc-1rno): выбранный пункт — не сырая
          // Характеристика, а один из вариантов danceOptions (Навык).
          const danceOpt = danceOptions.find(o => o.key === charKey);
          const charMeta = danceOpt ? null : CHARACTERISTICS[charKey];
          const selfVal  = parseInt(html.find("#contest-self").val()) || 0;
          const mod      = parseInt(html.find("#contest-mod").val())  || 0;
          // Общий сбор модификаторов (wdbc-ct65.3): встречный тест приёма
          // шёл мимо реестра правил — «Цель» в окне игрок правил руками.
          // Навыком (danceOpt) — ctx несёт и char (Ловкость), и сам Навык,
          // как у обычного броска Навыка (actor-sheet.mjs::_rollSkill).
          const side = danceOpt ? { skill: danceOpt.skillKey, ...(danceOpt.charKey ? { char: danceOpt.charKey } : {}) } : sideFor(charKey);
          // Вариант со своим сопротивлением/эффектом (Ложный Клинок, Рычаг, Вальс).
          const regDef = danceOpt?.resist
            ? { ...techDef, resist: danceOpt.resist, ...(danceOpt.techNote ? { note: danceOpt.techNote, onSuccess: danceOpt.key === WALTZ_KEY ? resolveWaltzSuccess : undefined } : {}) }
            : techDef;
          const ruleMods = collectTestMods(actor, danceOpt
            ? { kind: "skill", char: danceOpt.charKey, skill: danceOpt.skillKey, targetActor: target, contest: true }
            : { ...sideContext(side), targetActor: target, contest: true });
          let eff        = selfVal + mod + ruleMods.total;
          // Таланты Избегания: Освобождение от Пут и Ускользнуть.
          const talentParts = [];
          let talentAdvantage = "";
          let doubleSuccesses = false;
          if (techDef.escapeArtist) {
            const ab = Number(actor.system?.characteristics?.ag?.bonus) || 0;
            const { penalty, relief, reroll } = escapeArtistRelief(
              [Math.min(0, Number(techDef.extraBonus) || 0), mod, ...ruleMods.list.map(m => Number(m.value) || 0)], ab);
            if (relief > 0) { eff += relief; talentParts.push(`Освобождение от Пут: штраф ${-penalty} смягчён на ${relief}`); }
            doubleSuccesses = true;
            talentParts.push("Освобождение от Пут: Успехи ×2");
            if (reroll) talentAdvantage = `Освобождение от Пут (штраф меньше A.b×3): переброс, лучший из двух`;
          }
          const slipChoice = slipAwayReady ? (html.find('input[name="slip-away"]:checked').val() || "none") : "none";
          if (slipChoice === "bonus") { eff += 30; talentParts.push("Ускользнуть +30"); }
          if (slipChoice !== "none") await markThrottleUsed(actor, SLIP_AWAY_FLAG, "round");

          // Встречный тест (wdbc-x1nz.2.73): без противника сравнивать не с
          // чем — бросок не делается вовсе, ОД не тратятся.
          const opponents = contestOpponents(actor, techDef);
          if (!opponents.length) {
            ui.notifications?.warn(`${techDef.label}: нет противника — наведите цель (встречный тест).`);
            return;
          }
          // Цена действия (Борьба, стр. 12: Полудействие/Полное действие) —
          // у тех приёмов, что её несут; прочие Состязания ОД не списывают.
          // Тип «Атака» (Заломить, Пересилить — стр. 12) входит в Лимит Атак за Ход.
          if (techDef.isAttack && !canTakeAttackAction(actor)) {
            ui.notifications?.warn(`⚠️ ${techDef.label}: Атака в этом Ходу уже была (стр. 12).`);
            return;
          }
          if (techDef.apCost && !(await spendActionPoints(actor, techDef.apCost, { physical: true, attack: !!techDef.isAttack }))) {
            ui.notifications?.warn(`⚠️ ${techDef.label}: не хватает ОД (${techDef.apCost}).`);
            return;
          }
          if (techDef.isAttack) await takeAttackAction(actor);
          // Прочая цена приёма (Реакция «Повалить» с карточки атаки, hooks.mjs)
          // — здесь, а не до окна: «Отмена» ничего не должна съедать
          // (wdbc-t3c3t.7). pay сам предупреждает, чего не хватило.
          if (techDef.pay && !(await techDef.pay(actor))) return;

          // Dance of Deception — свободное действие за Очко Бесчестия
          // (wdbc-1rno): Состязания не списывают ОД программно вовсе (см.
          // заголовок rules/dance-of-deception.mjs) — механизируема только
          // цена, тем же путём, что обычная трата Бесчестия (_ipSpend).
          let freeActionNote = "";
          if (danceOfDeceptionActive && html.find("#dance-free-action").is(":checked")) {
            const poolPath = actor.sheet?._infamyPath ?? "system.fate.value";
            const curIp = Math.max(0, Number(foundry.utils.getProperty(actor, poolPath)) || 0);
            if (curIp < 1 && tempInfamyAmount(actor) < 1) {
              ui.notifications?.warn("Танец Обмана: нет Очков Бесчестия — Финт остаётся обычным действием.");
            } else {
              const spend = await spendFromInfamyPool(actor, 1, poolPath);
              if (spend) await actor.update({ [poolPath]: spend.poolValue });
              if (spend) freeActionNote = `<div class="roll-threshold">💃 Танец Обмана: потрачено 1 Очко Бесчестия — Финт проведён как свободное действие.</div>`;
            }
          }

          // Опциональный переброс правил (wdbc-u0by) — тот же приём чтения,
          // что actor-sheet.mjs::_showSkillRollDialog (.rule-reroll-opt:checked).
          const rerollEl = html.find(".rule-reroll-opt:checked");
          const rerollIdx = parseInt(rerollEl?.data?.("idx") ?? "-1");
          const useReroll = rerollIdx >= 0;
          if (useReroll && !techDef.forcedRerollMode) await commitRerollUse(actor, rerollEl[0]?.dataset);
          const mode = rerollEl?.data?.("mode") || "keepBest";
          // Лишние руки в Захвате (стр. 12, wdbc-x1nz.2.77): «за каждую
          // дополнительную руку он может бросать... дополнительный раз,
          // выбирая лучший» — techDef.rollCount; с перебросом правил не
          // складывается (оба — «выбрать лучший из нескольких»).
          const extraRolls = Math.max(1, Number(techDef.rollCount) || 1);
          const rolled = [];
          const forcedMode = techDef.forcedRerollMode || "";
          const nRolls = forcedMode ? 2 : (useReroll || talentAdvantage) ? Math.max(2, extraRolls) : extraRolls;
          for (let i = 0; i < nRolls; i++) rolled.push(await new Roll("1d100").evaluate());
          const picked = pickReroll(rolled.map(r => r.total), forcedMode || (useReroll ? mode : "keepBest"));
          const rv     = picked.value;
          // Логарифм Определённости (Логис): автоуспех с 3 Успехами за вложенный ЛД, цели −5 за ЛД.
          const logisSpend = target ? logisLogarithmSpend(actor, target.uuid) : 0;
          const { success: hit, deg: rolledDeg } = logisSpend ? { success: true, deg: 3 * logisSpend } : testOutcome(rv, eff);
          if (logisSpend) talentParts.push(`Логарифм Определённости: автоуспех, ${3 * logisSpend} Успех.`);
          // Бой Один На Один / Искусный: +1 Успех к успешному тесту приёма (wdbc-r3379).
          let deg = rolledDeg + extraSuccessDegrees(actor, { success: hit, charKey });
          if (doubleSuccesses && hit) deg *= 2;
          const outcome  = hit
            ? outcomeHtml(true,  `Успех — ${deg} ${_degWord(deg)}`)
            : outcomeHtml(false, `Провал — ${deg} ${_degWord(deg)}`);
          // Подписи модификаторов, а не только ручное число (wdbc-kuun):
          // Порог уже считался с Усталостью и Чертами, но в карточке этого
          // видно не было — тот же дефект, что живая проверка нашла в
          // Командовании и Ударе Ассасина.
          const modParts = [
            mod !== 0 ? `${mod >= 0 ? "+" : ""}${mod}` : "",
            ...ruleMods.parts,
            ...talentParts
          ];
          const rerollLabel = forcedMode ? techDef.forcedRerollLabel : useReroll ? rr.rerolls?.[rerollIdx]?.label
            : (extraRolls > 1 ? `Лишние руки в Захвате, лучший из ${extraRolls}` : talentAdvantage);
          const rerollNote = picked.dropped.length
            ? `<div class="roll-defense-note">${rerollLabel || "Переброс"}: отброшено ${picked.dropped.join(", ")}</div>`
            : "";

          // Карточка — общим сборщиком (wdbc-kuun). Блок «Приём: …» остался
          // над шапкой (prelude), слагаемые Порога перечисляются в скобках
          // через запятую вместо « · ».
          await postTestCard(actor, {
            prelude: `
              <div class="roll-technique-block">${rollIcon("sword")}Приём: <b>${techDef.label}</b>
                ${techDef.chatNote
                  ? `<div class="roll-technique-note">${techDef.chatNote}</div>`
                  : ""}
              </div>`,
            title: techDef.label,
            threshold: rollStatLine({
              label: danceOpt ? danceOpt.label : (charMeta?.abbr ?? charKey), base: selfVal, parts: modParts, threshold: eff, rv
            }),
            rerollNote, outcome,
            sections: [
              `<div class="roll-location" style="font-size:0.88em;margin-top:3px;">
                 ${rollIcon("spark","#8fd0ff")}При победе: ${techDef.note}
               </div>`,
              registerContest(actor, regDef, {
                success: hit, deg, threshold: eff, rv, side,
                // Переброс Ускользнуть после провала: всё, что нужно, чтобы повторить тот же бросок (slipAwayContestReroll).
                slipReroll: slipAwayReady && slipChoice === "none" && !hit,
                rerollCtx: { label: danceOpt ? danceOpt.label : (charMeta?.abbr ?? charKey), base: selfVal, parts: modParts, charKey, doubleSuccesses },
                resistMods: Object.fromEntries(opponents.map(o => [o.uuid, [...(techDef.resistMods?.(o, actor) ?? []),
                  ...(logisSpend && o.uuid === target.uuid ? [{ value: logisPenalty(logisSpend), label: "Логарифм Определённости" }] : [])]])),
                resistRolls: Object.fromEntries(opponents.map(o => [o.uuid, techDef.resistRolls?.(o, actor) ?? 1])),
                resistHindrance: Object.fromEntries(opponents.map(o => [o.uuid, techDef.resistHindrance?.(o, actor) ?? ""]))
              }, opponents),
              hit && immune
                ? `<div class="roll-location" style="font-size:0.88em;margin-top:3px;color:#e08a3a;">
                     ⚠️ ${esc(target.name)}: нельзя обезоружить${immuneLabels ? ` (${esc(immuneLabels)})` : ""} — эффект Приёма не применяется
                   </div>`
                : "",
              freeActionNote
            ]
          }, { rolls: rolled, flags: target?.uuid ? { "warhammer-dbc": { logisTarget: target.uuid } } : null });

          // Опциональный колбэк на успех (техника несёт реальный эффект, не
          // только прозу-заметку) — «Заломить» (grapple.mjs), «Финт»/«Давление»
          // (combat/feint-press.mjs, wdbc-x1nz.2.65). target — уже вычисленная
          // выше выцеленная цель (см. immune/target), тот же токен, что
          // получает эффект. Необязателен: у Повалить/Напролом его нет.
          // С wdbc-x1nz.2.73 он зовётся НЕ здесь, а после броска противника —
          // combat/opposed-contest.mjs::runContestOutcome, когда инициатор
          // выиграл встречный тест.
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "roll",
    render: html => {
      // При смене характеристики — обновляем базовое значение
      html.find("#contest-char").on("change", ev => {
        const key = ev.currentTarget.value;
        const danceOpt = danceOptions.find(o => o.key === key);
        let val;
        if (danceOpt) {
          val = danceOpt.value;
        } else {
          val = sideValue(actor, sideFor(key));
          if (key === "ws" && stanceWsBonus) val += stanceWsBonus;
          val += extraBonus;
        }
        html.find("#contest-self").val(val);
        _updateTotal(html);
      });
      html.find("#contest-mod").on("input", () => _updateTotal(html));

      function _updateTotal(html) {
        const base = parseInt(html.find("#contest-self").val()) || 0;
        const mod  = parseInt(html.find("#contest-mod").val())  || 0;
        html.find("#contest-total-display").text(base + mod);
      }

      _updateTotal(html);
    },
    close: () => {}
  }, { classes: ["dialog", "wh-attack-dialog"], width: 400 }).render(true);
}

/**
 * Ускользнуть (Талант Избегания): «перебросить его (можно решить после броска)», раз в Раунд — кнопка на
 * карточке проваленного теста A в Борьбе (Выкрутиться и прочие Состязания). Бросок повторяется против того же
 * Порога; ОД и Действие второй раз не тратятся (они списаны первым броском), старый приём снимается с ожидания,
 * а новая карточка получает свои кнопки «Сопротивляться».
 * @returns {Promise<boolean>} true — переброс состоялся
 */
export async function slipAwayContestReroll(contestId) {
  const entry = contestEntry(contestId);
  if (!entry) { ui.notifications?.warn("⚠️ Ожидание приёма потеряно (страница перезагружалась) — Ускользнуть перебросить нельзя."); return false; }
  const actor = await fromUuid(entry.actorUuid).catch(() => null);
  if (!actor) { ui.notifications?.warn("⚠️ Персонаж не найден."); return false; }
  if (!actor.isOwner && !game.user?.isGM) { ui.notifications?.warn(`⚠️ Нет прав на «${actor.name}».`); return false; }
  if (!hasDodgeTalent(actor, "slipAway") || !isThrottleReady(actor, SLIP_AWAY_FLAG, "round")) {
    ui.notifications?.warn("⚠️ Ускользнуть в этом Раунде уже использовано (или нет Таланта).");
    return false;
  }
  // Противник уже бросал сопротивление — приём разрешён (эффект применён/не применён), перебрасывать поздно:
  // новый бросок повторил бы onSuccess/onFail.
  if (entry.done?.size) { ui.notifications?.warn("⚠️ Противник уже ответил — перебрасывать поздно."); return false; }
  const { result, techDef, opponentUuids } = entry;
  const ctx = result.rerollCtx ?? {};
  await markThrottleUsed(actor, SLIP_AWAY_FLAG, "round");
  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const { success: hit, deg: rolledDeg } = testOutcome(rv, result.threshold);
  let deg = rolledDeg + extraSuccessDegrees(actor, { success: hit, charKey: ctx.charKey });
  if (ctx.doubleSuccesses && hit) deg *= 2;
  dropContest(contestId);
  const opponents = (await Promise.all((opponentUuids ?? []).map(u => fromUuid(u).catch(() => null)))).filter(Boolean);
  const parts = [...(ctx.parts ?? []), "Ускользнуть: переброс провала"];
  await postTestCard(actor, {
    icon: rollIcon("run"), title: `${techDef.label}: Ускользнуть — переброс`,
    threshold: rollStatLine({ label: ctx.label ?? "", base: ctx.base ?? 0, parts, threshold: result.threshold, rv }),
    outcome: hit ? outcomeHtml(true, `Успех — ${deg} ${_degWord(deg)}`) : outcomeHtml(false, `Провал — ${deg} ${_degWord(deg)}`),
    sections: [registerContest(actor, techDef, { ...result, success: hit, deg, rv, slipReroll: false }, opponents)]
  }, { rolls: [roll] });
  return true;
}
