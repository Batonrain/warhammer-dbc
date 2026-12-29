// module/sheets/roll-window/test-window.mjs
// Окно «Проверка» (Характеристика или Навык): справа чек, слева особые тесты, пока они включены.
// Отдаёт выбор игрока, сам бросок делает _runTest листа персонажа.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { commitRerollUse } from "../../combat/angel-hunters.mjs";
import { fullMoveHindranceActive } from "../../combat/action-economy.mjs";
import { infamyBoostOffer, readInfamyBoost, infamyBoostModOf } from "../../combat/infamy-boost.mjs";
import { hasTalentCapability } from "../../rules/ability-by-key.mjs";
import { WITCHFINDER_CAP, witchfinderTestKind } from "../../rules/defiance-talents.mjs";
import { showDelegateTestPicker, activeOwnerOf } from "../../rules/delegate-test.mjs";
import { extendedTestKey } from "../../rules/extended-test.mjs";
import { getFactionIndex } from "../../rules/factions.mjs";
import { hunterHindranceApplies } from "../../rules/master-of-executions.mjs";
import { resolveTest, isMoraleOpposedSkill } from "../../rules/resolve-test.mjs";
import { selfRerollsOffered } from "../../rules/roll-mods.mjs";
import { sensePickerShown } from "../../rules/awareness-talents.mjs";
import { socialFactionPickerShown, socialFactionOptions } from "../../rules/social-faction.mjs";
import { mergeReroll, readNamedReroll, readDiceChoice, readTestKind } from "../../rules/test-kind-widget.mjs";
import { signed, plain } from "../attack/fields.mjs";
import { rerollOptions } from "../attack/markup.mjs";
import { activateReceipt, linesHtml } from "../attack/receipt.mjs";
import { activateOptionPopups } from "../option-popup.mjs";
import { testCalc } from "./calc.mjs";
import { activateHelpers } from "./helpers.mjs";
import { answerOptions, buildTestContent, ownGroup, ownMenu } from "./markup.mjs";
import { ownMods } from "./sources.mjs";

/** Ширина чека и всего окна с левой частью. Разница уходит влево: чек стоит на месте. */
const NARROW = 340, WIDE = 720;
const TONES = { plus: "st-plus", minus: "st-minus" };
const toneOf = n => (n > 0 ? TONES.plus : n < 0 ? TONES.minus : "");

/**
 * @param {object} actor кто бросает
 * @param {object} p
 * @param {string} p.label имя теста
 * @param {number} p.baseTotal Цель: Характеристика вместе с Рангом Навыка
 * @param {string} p.charKey Характеристика, с которой окно открывается
 * @param {boolean} [p.hideCharSelect] Характеристику сменить нельзя
 * @param {?object} [p.rollContext] { skill | group+specialty, … } и теги теста для правил
 * @param {string} [p.defaultKind] особый тест, включённый сразу
 * @param {?object} [p.effectTargetActor] за кого бросают
 * @param {?object} [p.opposedRequest] окно открыто ответом на чужой встречный тест
 * @param {number} [p.presetModifier] готовая поправка от источника события
 * @param {?{label:string, goal:number}} [p.extendedPreset]
 * @param {boolean} [p.withSceneTarget] видят ли цель сцены автоматические поправки броска
 * @returns {Promise<object|null|false>} выбор игрока; пусто — окно закрыли или тест делегировали
 */
export function showTestWindow(actor, {
  label, baseTotal, charKey, hideCharSelect = false, rollContext = null, defaultKind = "base", effectTargetActor = null,
  opposedRequest = null, presetModifier = 0, extendedPreset = null, withSceneTarget = true
}) {
  const foe = [...(game.user?.targets ?? [])][0]?.actor ?? null;
  const patient = effectTargetActor && effectTargetActor.id !== actor.id ? effectTargetActor : null;
  const ctx = { kind: "skill", char: charKey, targetActor: foe, ...(rollContext || {}) };
  // Встречные Запугивание и Допрос по книге тесты Морали.
  if (isMoraleOpposedSkill(ctx.skill)) ctx.morale = true;

  const entry = ctx.skill ? actor.system.skills?.[ctx.skill] ?? {}
    : ctx.group ? actor.system.groupSkills?.[ctx.group]?.find?.(e => e.specialty === ctx.specialty) ?? {} : null;
  // Черты и Таланты того, за кого бросают, с областью «:recipient» меняют Порог исполнителя.
  const recipient = patient
    ? resolveTest({ actor: patient, kind: "skill", skill: rollContext?.skill, char: charKey, asRecipient: true }).mods
      .map(m => ({ label: `${plain(m.label)} (${patient.name})`, value: Number(m.value) || 0 })).filter(m => m.value)
    : [];
  const helpers = { a: [], b: [] };
  const calc = testCalc(actor, { ctx, autoTarget: withSceneTarget ? foe : null, charKey, fixedChar: hideCharSelect, entry, baseTotal, recipient, helpers });

  const fullMove = fullMoveHindranceActive(actor);
  const hindrances = [
    hunterHindranceApplies(actor, ctx.skill) && "Целеустремлённый Охотник: на этот тест Помеха.",
    fullMove && "Полудействие после Полного Движения: тест с Помехой."
  ].filter(Boolean);
  const witchKind = witchfinderTestKind(ctx) && hasTalentCapability(actor, WITCHFINDER_CAP) ? witchfinderTestKind(ctx) : null;
  const witch = witchKind && (witchKind === "detect" ? "засекаю проявление психосилы: переброс" : "распознаю психосилу: переброс");

  const content = buildTestContent({
    actor, charKey, hideCharSelect, presetModifier, patient, hindrances, foe, owner: activeOwnerOf(foe),
    baseLabel: CHARACTERISTICS[charKey]?.abbr ?? label, answering: opposedRequest,
    own: ownMods(actor, ctx, calc.resolved(ctx)), infamy: infamyBoostOffer(actor),
    witch,
    factions: socialFactionPickerShown(actor, ctx) ? socialFactionOptions(actor, getFactionIndex()) : null,
    senses: sensePickerShown(ctx), dice: hindrances.length ? "disadvantage" : "normal",
    kinds: new Set(defaultKind === "base" ? [] : [defaultKind]),
    extended: { label: extendedPreset?.label ?? label, goal: extendedPreset?.goal || 0 }
  });

  const read = form => {
    const val = sel => form.querySelector(sel)?.value ?? null, on = sel => !!form.querySelector(sel)?.checked;
    const a = calc.a(form), b = on("#kind-combined") ? calc.b(form) : null;
    const rerollEl = form.querySelector(".rule-reroll-opt:checked"), named = readNamedReroll(rerollEl);
    if (named) commitRerollUse(actor, rerollEl.dataset);
    // Помеха Полного Движения на один тест полудействия, как у Карабканья (movement-actions.mjs::_d100).
    if (fullMove) actor.unsetFlag("warhammer-dbc", "fullMoveDisadvantage");
    // «Выбрать самому»: два броска, а какой оставить, спросит окно выбора. Именной переброс второй бросок уже даёт.
    const dice = readDiceChoice(val), ask = dice === "ask";
    const { extended, opposed } = readTestKind(val, on, { label });
    if (opposed) opposed.unnatural = on("#opposed-their-unnatural");
    // Поля соперника остаются в форме и тогда, когда выбран не «Вписать числа».
    const rival = val("#opposed-foe") ?? "hand", isOpposed = on("#kind-opposed");
    return {
      charKey: a.char, target: a.target, modifier: a.modifier, difficulty: a.difficulty, extended,
      combined: b && { label: b.label, charKey: b.char, skillKey: b.skillKey, target: b.target, modifier: b.modifier,
        difficulty: b.difficulty, assistCount: helpers.b.length },
      opposed: rival === "hand" ? opposed : null,
      opposedAuto: isOpposed && rival === "target" && foe
        ? { targetActorUuid: foe.uuid, counterChar: val("#opposed-counter-char") || null, bySystem: val("#opposed-who") === "system" } : null,
      // Встречный тест и без соперника остаётся встречным: от этого зависят «после каждого встречного» и Уравнитель.
      opposedSelected: isOpposed, opposedSafeSelected: on("#kind-opposed-safe"),
      checkedRuleIds: a.picked.map(p => p.ruleId).filter(Boolean),
      socialFaction: val("#social-faction-select") || undefined, sense: val("#sense-select") || undefined,
      assistCount: helpers.a.length, infamyBoost: readInfamyBoost(form),
      reroll: mergeReroll(named, ask ? (named ? "normal" : "advantage") : dice), confirmPick: ask
    };
  };

  return foundry.applications.api.DialogV2.wait({
    window: { title: `Проверка: ${label}` },
    classes: ["warhammer-dbc", "wh-holo", "wh-atk-dialog", "wh-test-dialog"],
    position: { width: defaultKind === "base" ? NARROW : WIDE },
    content,
    rejectClose: false,
    buttons: [
      { action: "roll", label: "Бросок!", icon: "fas fa-dice-d10", class: "roll", default: true, callback: (event, button) => read(button.form) },
      // Делегированное и ответ соперника дальше не делегируются. Запрос уходит сразу, окно закрывается без броска:
      // false, а не null, иначе DialogV2 вернёт имя кнопки.
      ...(patient || opposedRequest ? [] : [{
        action: "delegate", label: "Делегировать", class: "delegate",
        callback: async (event, button) => {
          // Введённый модификатор и групповой навык («Запретные знания: Демоны») едут к исполнителю.
          const mod = Number(button?.form?.querySelector?.("#skill-modifier")?.value) || 0;
          const group = rollContext?.group ?? null;
          await showDelegateTestPicker(actor, {
            title: `Делегировать: ${label}`, kind: "genericTest", label, buttonLabel: "Открыть тест",
            extra: {
              testKind: group ? "groupSkill" : rollContext?.skill ? "skill" : "characteristic", skillKey: rollContext?.skill ?? null, charKey,
              group, specialty: rollContext?.specialty ?? null, label, hideCharSelect, presetModifier: mod
            }
          });
          return false;
        }
      }])
    ],
    render: (event, dialog) => activateTestWindow(dialog, { actor, bankActor: effectTargetActor ?? actor, calc, helpers, foe, ctx, witch })
  });
}

/** Живая часть: чек пересобирается на каждое изменение, левая часть раздвигает окно. */
function activateTestWindow(dialog, { actor, bankActor, calc, helpers, foe, ctx, witch }) {
  const form = dialog.element.querySelector("form"), $ = sel => form.querySelector(sel), on = sel => !!$(sel)?.checked;
  const root = $(".wh-test"), charSelect = $("#skill-char-select");
  $(".wa-act").append($("footer.form-footer"));
  activateOptionPopups(dialog.element);
  const showExtras = [activateReceipt(form, { menuId: "test-menu", addId: "test-add", tall: 640 }), activateReceipt(form, { menuId: "cmb-b-menu", addId: "cmb-b-add" })];

  // Окно растёт влево и возвращается туда, откуда раздвинулось.
  let shift = root.classList.contains("is-wide") ? WIDE - NARROW : 0;
  const widen = wide => {
    if (root.classList.contains("is-wide") === wide) return;
    root.classList.toggle("is-wide", wide);
    $(".wa-left").hidden = !wide;
    const left = dialog.position.left;
    if (wide) shift = Math.min(left, WIDE - NARROW);
    dialog.setPosition(wide ? { width: WIDE, left: left - shift } : { width: NARROW, left: left + shift });
  };
  // Строки прибавляются, и окно растёт вниз: Порог и «Бросок!» не должны уйти за край экрана.
  const keepOnScreen = () => {
    const { top, bottom } = dialog.element.getBoundingClientRect(), over = bottom - window.innerHeight;
    if (over > 0 && top > 0) dialog.setPosition({ top: Math.max(0, top - over) });
  };

  let a, b, rerolls = "", second = "", ownFor = JSON.stringify([undefined, undefined]);
  const paintSide = (side, ids) => {
    $(ids.num).textContent = side.base;
    $(ids.lines).innerHTML = linesHtml(side.lines);
    const step = $(ids.difficulty);
    step.classList.remove(...Object.values(TONES));
    if (side.difficulty) step.classList.add(toneOf(side.difficulty));
  };
  const paintRerolls = () => {
    const offered = selfRerollsOffered(actor, calc.resolved(a.ctx).rerolls), html = rerollOptions(offered), select = $("#test-reroll");
    if (html === rerolls) return;
    rerolls = html;
    select.innerHTML = html;
    select.hidden = !offered.length;
  };
  // Часть своих поправок живёт только с выбранным чувством или собеседником (Режим Охотника: +40 на Зрение).
  const paintOwn = () => {
    const key = JSON.stringify([a.ctx.socialFaction, a.ctx.sense]);
    if (key === ownFor) return;
    ownFor = key;
    const boxes = () => [...$("#test-own").querySelectorAll("input")], idOf = el => el.dataset.ruleId || el.id || el.dataset.name;
    const was = new Map(boxes().map(el => [idOf(el), el.checked]));
    // Характеристика — исходная: галочка вроде Аналитического Взгляда меняет её сама и пропала бы из списка.
    const c = { ...a.ctx, char: ctx.char };
    $("#test-own").innerHTML = ownMenu(ownMods(actor, c, calc.resolved(c)), witch);
    for (const el of boxes()) if (was.has(idOf(el))) el.checked = was.get(idOf(el));
    a = calc.a(form);
  };
  const paintSecond = () => {
    $("#cmb-b-check").hidden = !b;
    if (!b) return;
    // Свои бонусы у второго теста другие: зависят от его Навыка, Характеристики и собеседника.
    const key = JSON.stringify([b.char, b.skillKey, b.ctx.socialFaction, b.ctx.sense]);
    if (key !== second) {
      second = key;
      $("#cmb-b-own").innerHTML = ownGroup(ownMods(actor, b.ctx, calc.resolved(b.ctx)), "b:");
      b = calc.b(form);
    }
    paintSide(b, { num: "#cmb-b-char-num", lines: "#cmb-b-lines", difficulty: "#cmb-b-difficulty" });
    $("#cmb-b-total").textContent = b.total;
  };
  const paintFoe = () => {
    const rival = $("#opposed-foe").value;
    for (const box of form.querySelectorAll("[data-foe]")) box.hidden = box.dataset.foe !== rival;
    if (!foe) return;
    const select = $("#opposed-counter-char");
    // Характеристики соперника видит тот, кому открыт его лист.
    const numbers = !!game.user.isGM || !!foe.testUserPermission?.(game.user, "OBSERVER");
    select.innerHTML = answerOptions(ctx.skill, a.char, foe, { current: select.value, numbers });
  };
  const bankKey = () => `extendedTests.${extendedTestKey($("#extended-label").value || $("#extended-label").defaultValue)}`;
  const paintBank = () => {
    const bank = bankActor.getFlag("warhammer-dbc", bankKey()), goal = Number($("#extended-goal").value) || bank?.target || 0;
    $("#extended-progress").textContent = bank ? `Накоплено ${bank.accumulated}${goal ? ` из ${goal}` : ""}` : "Успехов пока нет";
    $("#extended-bar").style.setProperty("--k", goal ? Math.min(1, (bank?.accumulated ?? 0) / goal) : 0);
    $("#extended-reset").hidden = !bank || !bankActor.isOwner;
  };

  const refresh = () => {
    const opposed = on("#kind-opposed"), combined = on("#kind-combined"), extended = on("#kind-extended");
    for (const [kind, shown] of Object.entries({ opposed, combined, extended })) $(`#${kind}-block`).hidden = !shown;
    widen(opposed || combined || extended);
    a = calc.a(form);
    paintOwn();
    b = combined ? calc.b(form) : null;
    for (const show of showExtras) show();
    paintSecond();
    paintFoe();
    paintBank();
    paintRerolls();

    const lines = [...a.lines];
    if (on("#witchfinder-psychic")) lines.push({ label: "Ведьмоискатель", value: null, off: "witchfinder" });
    const aero = b ? null : calc.flight(a.total);
    if (aero !== null && aero < a.total) lines.push({ label: "В полёте меньше Вождение (Aeronautica)", value: aero - a.total });
    paintSide({ ...a, lines }, { num: "#test-char-num", lines: "#test-lines", difficulty: "#test-difficulty" });
    if ($("#infamy-boost-num")) $("#infamy-boost-num").textContent = signed(infamyBoostModOf(form));

    const total = Math.min(a.total, b?.total ?? a.total, aero ?? a.total), note = $("#test-sum-note"), tip = $("#test-tip");
    $("#test-total").textContent = total;
    note.textContent = !combined ? "" : b ? `меньший из ${a.total} и ${b.total}` : "второй тест не выбран";
    note.hidden = !combined;
    tip.textContent = total <= 0 ? "Порог 0 и ниже: Автопровал."
      : total >= 70 && !opposed && !extended ? "Порог 70 и выше: мастер может засчитать успех без броска." : "";
    tip.hidden = !tip.textContent;

    const unused = form.querySelectorAll("#test-menu .own-mod:not(:checked)").length;
    $("#test-add small").textContent = unused ? `ваших ${unused}` : "";
    for (const paint of paintHelpers) paint();
    // Число выбранного варианта справа в поле.
    for (const select of form.querySelectorAll(".wa-dd select")) select.nextElementSibling.textContent = select.selectedOptions[0]?.dataset.num ?? "";
    keepOnScreen();
  };

  const paintHelpers = [
    activateHelpers({ actor, pool: helpers.a, box: $("#test-helpers"), zone: $(".wa-check"), ctx: () => a.ctx, changed: refresh }),
    activateHelpers({ actor, pool: helpers.b, box: $("#cmb-b-helpers"), zone: $("#combined-block"), prefix: "b:", ctx: () => b?.ctx ?? a.ctx, changed: refresh })
  ];

  let charBefore = null;
  form.addEventListener("change", ev => {
    const el = ev.target;
    // Галочка меняет Характеристику теста (Аналитический Взгляд: I вместо P), снятая возвращает прежнюю.
    if (el.dataset.setChar && charSelect) {
      if (el.checked) [charBefore, charSelect.value] = [charSelect.value, el.dataset.setChar];
      else if (charBefore) charSelect.value = charBefore;
    }
    if (el.id === "cmb-b-target-select") {
      const second = calc.b(form);
      // Помощники нужны с этим же Навыком: у другого теста свои.
      helpers.b.length = 0;
      if (second) $("#cmb-b-char-select").value = second.bookChar;
    }
    refresh();
  });
  form.addEventListener("input", refresh);
  $("#extended-reset").addEventListener("click", async () => {
    await bankActor.unsetFlag("warhammer-dbc", bankKey());
    refresh();
  });
  refresh();
}
